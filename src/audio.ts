// The game's sound, ported from GameAudio.swift to Web Audio.
//
// Browsers only allow sound after a tap or a key press, so until `unlock()` this just remembers which song
// belongs here. Nothing is downloaded before that, or while muted. Sound is never required: with a missing
// file, no output device or no Web Audio, the game simply stays silent.

import { SOUNDS, musicFile, type MusicTrack, type Sound } from './sound-map';
import type { Storage } from './store';

export const MUTED_KEY = 'axis-meadows.audio.muted.v1';
/** Music sits under footsteps and chimes. */
const MUSIC_LEVEL = 0.6;
/** Seconds to cross from one island's song to the next. */
const CROSSFADE = 1.6;
const MAX_VOICES = 8;
const RETRY_AFTER = 10_000;

/** Equal-power curves, so the two songs never dip or bulge in the middle of a crossfade. */
const CURVE = 41;
const fadeIn = Float32Array.from({ length: CURVE }, (_, i) => Math.sin(((i / (CURVE - 1)) * Math.PI) / 2));
const fadeOut = Float32Array.from({ length: CURVE }, (_, i) => Math.cos(((i / (CURVE - 1)) * Math.PI) / 2));

export interface Gapless { delay: number; padding: number; frames: number }

/**
 * AAC files carry a little silence before and after the real sound. The encoder writes how much into an
 * "iTunSMPB" tag, which is what lets a song loop without a gap.
 */
export function gaplessInfo(bytes: Uint8Array): Gapless | null {
  const tag = [...'iTunSMPB'].map((c) => c.charCodeAt(0));
  const hit = bytes.findIndex((b, i) => b === tag[0] && tag.every((t, j) => bytes[i + j] === t));
  if (hit < 0) return null;
  const text = String.fromCharCode(...bytes.subarray(hit + tag.length, hit + tag.length + 120));
  const m = / [0-9A-F]{8} ([0-9A-F]{8}) ([0-9A-F]{8}) ([0-9A-F]{16})/i.exec(text);
  if (!m) return null;
  const [delay, padding, frames] = [m[1], m[2], m[3]].map((h) => Number.parseInt(h, 16));
  return frames > 0 ? { delay, padding, frames } : null;
}

/** Where the loop starts and ends, in seconds. Some browsers trim the extra silence when decoding, some do not. */
export function loopRange(duration: number, info: Gapless | null, fileRate = 44_100): { start: number; end: number } {
  if (!info) return { start: 0, end: duration };
  const whole = (info.delay + info.frames + info.padding) / fileRate;
  const start = duration > whole - info.delay / 2 / fileRate ? info.delay / fileRate : 0;
  return { start, end: Math.min(duration, start + info.frames / fileRate) };
}

interface Song { buffer: AudioBuffer; start: number; end: number }

export interface AudioDeps {
  storage: Storage | null;
  url: (name: string) => string;
  /** Returns null where Web Audio is missing. */
  createContext?: () => AudioContext | null;
  fetchFile?: (url: string) => Promise<ArrayBuffer>;
  clock?: () => number;
}

function defaultContext(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  // Like the iPhone app: respect the silent switch and mix with the player's own music.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'ambient';
  return new AudioContext();
}

async function defaultFetch(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return r.arrayBuffer();
}

export class GameAudio {
  muted: boolean;
  track: MusicTrack | null = null;

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private broken = false;
  private unlocked = false;
  private away = false;
  private effects = new Map<Sound, AudioBuffer>();
  private loadingEffects = false;
  private voices: AudioBufferSourceNode[] = [];
  /** The last two songs stay decoded, so walking back over a bridge is instant without filling a phone's memory. */
  private songs = new Map<MusicTrack, Song>();
  private deck: { track: MusicTrack; source: AudioBufferSourceNode; out: GainNode } | null = null;
  private loadingTrack: MusicTrack | null = null;
  private failed = new Map<string, number>();
  private listeners = new Set<() => void>();

  constructor(private deps: AudioDeps) {
    let saved: string | null = null;
    try {
      saved = deps.storage?.getItem(MUTED_KEY) ?? null;
    } catch {
      /* storage blocked: start with sound on */
    }
    this.muted = saved === 'true';
  }

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ---------- controls ----------

  /** Call on every tap and key press. Only the first one, or one after the browser paused the sound, does any work. */
  unlock() {
    this.unlocked = true;
    this.away = false;
    this.refresh();
  }

  toggleMuted() {
    this.muted = !this.muted;
    try {
      this.deps.storage?.setItem(MUTED_KEY, String(this.muted));
    } catch {
      /* the choice still holds until the page closes */
    }
    this.refresh();
    for (const fn of this.listeners) fn();
  }

  /** Quiet while the player is in another app or tab. */
  setAway(away: boolean) {
    this.away = away;
    this.refresh();
  }

  /** Crossfades to a song. Asking for the current one changes nothing. */
  setMusic(next: MusicTrack) {
    if (next === this.track) return;
    this.track = next;
    this.updateMusic();
  }

  play(sound: Sound) {
    const ctx = this.ctx;
    const buffer = this.effects.get(sound);
    // While the context is still waking up, clocks stand still and every sound would pile up on one moment.
    if (!this.active || !ctx || ctx.state !== 'running' || !buffer) return;
    if (this.voices.length >= MAX_VOICES) this.voices.shift()!.stop();
    const voice = ctx.createBufferSource();
    voice.buffer = buffer;
    voice.connect(this.master!);
    voice.onended = () => {
      voice.disconnect();
      this.voices = this.voices.filter((v) => v !== voice);
    };
    this.voices.push(voice);
    voice.start();
  }

  // ---------- playback ----------

  private get active() {
    return this.unlocked && !this.muted && !this.away && !this.broken;
  }

  private refresh() {
    if (!this.active) {
      if (this.master) this.master.gain.value = 0;
      if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {});
      return;
    }
    if (!this.ctx) {
      try {
        this.ctx = (this.deps.createContext ?? defaultContext)();
      } catch {
        this.ctx = null;
      }
      if (!this.ctx) {
        this.broken = true;
        return;
      }
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
    }
    this.master!.gain.value = 1;
    // Safari also has an "interrupted" state, after a phone call for example.
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().then(() => {
        // The player may have left or muted while the sound was waking up.
        if (!this.active) this.refresh();
      }).catch(() => {});
    }
    void this.loadEffects();
    this.updateMusic();
  }

  private async decode(name: string): Promise<{ buffer: AudioBuffer; info: Gapless | null }> {
    const url = this.deps.url(name);
    const data = await (this.deps.fetchFile ?? defaultFetch)(url);
    // Decoding empties the original bytes, so read the loop points first.
    const info = gaplessInfo(new Uint8Array(data));
    return { buffer: await this.ctx!.decodeAudioData(data), info };
  }

  private now() {
    return (this.deps.clock ?? Date.now)();
  }
  private recentlyFailed(name: string) {
    return this.now() - (this.failed.get(name) ?? -Infinity) < RETRY_AFTER;
  }

  private async loadEffects() {
    if (this.loadingEffects || this.effects.size === SOUNDS.length) return;
    this.loadingEffects = true;
    const queue = SOUNDS.filter((s) => !this.effects.has(s) && !this.recentlyFailed(s));
    const worker = async () => {
      for (let s = queue.shift(); s && this.active; s = queue.shift()) {
        try {
          this.effects.set(s, (await this.decode(s)).buffer);
        } catch {
          this.failed.set(s, this.now());
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    this.loadingEffects = false;
    // Came back while the last files were still arriving: pick up the ones that were skipped.
    if (this.active && SOUNDS.some((s) => !this.effects.has(s) && !this.recentlyFailed(s))) void this.loadEffects();
  }

  private updateMusic() {
    const wanted = this.track;
    if (!this.active || !this.ctx || !wanted || wanted === this.deck?.track) return;
    const ready = this.songs.get(wanted);
    if (ready) {
      this.crossfade(wanted, ready);
      return;
    }
    const name = musicFile(wanted);
    if (this.loadingTrack === wanted || this.recentlyFailed(name)) return;
    this.loadingTrack = wanted;
    this.decode(name).then(({ buffer, info }) => {
      this.songs.set(wanted, { buffer, ...loopRange(buffer.duration, info) });
      while (this.songs.size > 2) {
        const old = [...this.songs.keys()].find((t) => t !== wanted && t !== this.deck?.track);
        if (!old) break;
        this.songs.delete(old);
      }
    }).catch(() => {
      this.failed.set(name, this.now());
    }).finally(() => {
      if (this.loadingTrack === wanted) this.loadingTrack = null;
      // Plays it, unless the player has walked on to another island by now.
      this.updateMusic();
    });
  }

  private crossfade(track: MusicTrack, song: Song) {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const old = this.deck;
    if (old) {
      // Fades in and out live on separate gains, so turning back halfway over a bridge stays smooth.
      old.out.gain.setValueCurveAtTime(fadeOut, t, CROSSFADE);
      old.source.stop(t + CROSSFADE + 0.05);
      old.source.onended = () => {
        old.source.disconnect();
        old.out.disconnect();
      };
    }
    const source = ctx.createBufferSource();
    source.buffer = song.buffer;
    source.loop = true;
    source.loopStart = song.start;
    source.loopEnd = song.end;
    const level = ctx.createGain();
    level.gain.setValueCurveAtTime(fadeIn.map((v) => v * MUSIC_LEVEL), t, CROSSFADE);
    const out = ctx.createGain();
    source.connect(level).connect(out).connect(this.master!);
    source.start(t, song.start);
    this.deck = { track, source, out };
  }
}
