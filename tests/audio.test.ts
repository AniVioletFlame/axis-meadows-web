import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GameAudio, MUTED_KEY, gaplessInfo, loopRange } from '../src/audio';
import { BASEMENT_TYPES, BasementEngine } from '../src/basement';
import { BIOMES } from '../src/data';
import { MUSIC_TRACKS, SOUNDS, footingAt, musicFile, stepSound, trackFor } from '../src/sound-map';
import { BRIDGE_TILES, TILE, unkey } from '../src/world';

const FOLDER = new URL('../public/assets/audio/', import.meta.url);
const bytes = (name: string) => new Uint8Array(readFileSync(new URL(`${name}.m4a`, FOLDER)));
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('sound map', () => {
  it('has a file for every sound and no unused file', () => {
    const wanted = [...MUSIC_TRACKS.map(musicFile), ...SOUNDS];
    expect(new Set(wanted).size).toBe(36);
    expect(readdirSync(FOLDER).sort()).toEqual(wanted.map((n) => `${n}.m4a`).sort());
  });

  it('gives each island its own music, homes a lullaby and the Sanctum its theme', () => {
    expect(new Set(BIOMES.map((b) => trackFor('overworld', b))).size).toBe(BIOMES.length);
    for (const home of BASEMENT_TYPES) expect(trackFor(home, 'emberglade')).toBe('home');
    expect(trackFor('starfall', 'emberglade')).toBe('sanctum');
  });

  it('takes footsteps from the ground', () => {
    const [x, y] = [8 * TILE + 24, 42 * TILE + 24];
    const [c, r] = unkey([...BRIDGE_TILES][0]);
    expect(footingAt(x, y, 'overworld')).toBe('grass');
    expect(footingAt(c * TILE + 24, r * TILE + 24, 'overworld')).toBe('wood');
    expect(footingAt(x, y, 'starfall')).toBe('stone');
    for (let v = 0; v < 7; v++) expect(SOUNDS).toContain(stepSound('stone', v));
  });

  it("names Koko's runes and Tsuki's chimes by their puzzle index", () => {
    const b = new BasementEngine(memory());
    for (const i of b.targetRunes) expect(SOUNDS).toContain(`rune-${i}`);
    for (const i of b.targetChimes) expect(SOUNDS).toContain(`chime-${i}`);
  });
});

describe('gapless loops', () => {
  // Beats and tempo from tools/generate_sounds.swift.
  const SCORES: Record<string, [number, number]> = {
    meadow: [48, 92], grove: [48, 72], shore: [48, 66], ember: [48, 80], crystal: [40, 58], home: [48, 80], sanctum: [32, 50],
  };
  it('reads the exact length of each song from its file', () => {
    for (const t of MUSIC_TRACKS) {
      const info = gaplessInfo(bytes(musicFile(t)))!;
      const [beats, bpm] = SCORES[t];
      expect(info.delay).toBe(2112);
      expect(Math.abs(info.frames - (beats * 60 * 44_100) / bpm)).toBeLessThan(2);
    }
  });

  it('loops the music only, whether or not the browser trims the silence', () => {
    const info = { delay: 2112, padding: 900, frames: 441_000 };
    const s = (n: number) => n / 44_100;
    expect(loopRange(s(441_000), info)).toEqual({ start: 0, end: s(441_000) });
    expect(loopRange(s(441_900), info)).toEqual({ start: 0, end: s(441_000) });
    const raw = loopRange(s(444_012), info);
    expect(raw.start).toBeCloseTo(s(2112), 9);
    expect(raw.end).toBeCloseTo(s(443_112), 9);
    expect(loopRange(3, null)).toEqual({ start: 0, end: 3 });
  });

  it('copes with a file that has no loop notes', () => {
    expect(gaplessInfo(new Uint8Array(64))).toBeNull();
  });
});

// ---------- player ----------

class FakeParam {
  value = 1;
  curves: { at: number; to: number }[] = [];
  setValueCurveAtTime(c: Float32Array, at: number) {
    this.curves.push({ at, to: c[c.length - 1] });
  }
}
class FakeNode {
  gain = new FakeParam();
  buffer: { duration: number; name: string } | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  started = false;
  stoppedAt: number | null = null;
  onended: (() => void) | null = null;
  connect(n: FakeNode) { return n; }
  disconnect() {}
  start() { this.started = true; }
  stop(at = 0) { this.stoppedAt = at; }
}
class FakeContext {
  state = 'suspended';
  currentTime = 0;
  destination = new FakeNode();
  sources: FakeNode[] = [];
  gains: FakeNode[] = [];
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  createGain() { const n = new FakeNode(); this.gains.push(n); return n; }
  createBufferSource() { const n = new FakeNode(); this.sources.push(n); return n; }
  async decodeAudioData(d: ArrayBuffer) { return { duration: 10, name: new TextDecoder().decode(d) }; }
  playing() { return this.sources.filter((s) => s.started && s.stoppedAt === null).map((s) => s.buffer!.name); }
}
const settle = () => new Promise((r) => setTimeout(r, 5));

function rig(opts: { storage?: ReturnType<typeof memory>; fail?: (name: string) => boolean } = {}) {
  const ctx = new FakeContext();
  const fetched: string[] = [];
  let contexts = 0;
  const time = { now: 0 };
  const audio = new GameAudio({
    storage: opts.storage ?? memory(),
    url: (n) => n,
    createContext: () => { contexts += 1; return ctx as unknown as AudioContext; },
    fetchFile: async (n) => {
      fetched.push(n);
      if (opts.fail?.(n)) throw new Error('offline');
      return new TextEncoder().encode(n).buffer as ArrayBuffer;
    },
    clock: () => time.now,
  });
  return { audio, ctx, fetched, time, contexts: () => contexts };
}

describe('game audio', () => {
  it('stays silent and downloads nothing until the first tap', async () => {
    const { audio, ctx, fetched, contexts } = rig();
    audio.setMusic('meadow');
    audio.play('tap');
    await settle();
    expect(contexts()).toBe(0);
    expect(fetched).toEqual([]);
    audio.unlock();
    audio.unlock();
    await settle();
    expect(contexts()).toBe(1);
    expect(ctx.playing()).toEqual(['music-meadow']);
    expect(ctx.sources[0].loop).toBe(true);
    expect(fetched.length).toBe(SOUNDS.length + 1);
    audio.play('tap');
    expect(ctx.playing()).toEqual(['music-meadow', 'tap']);
  });

  it('crossfades between islands, and turning back mid-bridge keeps one song', async () => {
    const { audio, ctx } = rig();
    audio.setMusic('meadow');
    audio.unlock();
    await settle();
    audio.setMusic('grove');
    await settle();
    audio.setMusic('meadow');
    await settle();
    audio.setMusic('meadow');
    expect(ctx.playing()).toEqual(['music-meadow']);
    expect(ctx.sources.length).toBe(3);
  });

  it('ends on the island the player is on, even when songs arrive late', async () => {
    const { audio, ctx } = rig();
    audio.setMusic('meadow');
    audio.unlock();
    audio.setMusic('grove');
    audio.setMusic('shore');
    await settle();
    expect(ctx.playing()).toEqual(['music-shore']);
  });

  it('remembers mute, and downloads nothing while muted', async () => {
    const storage = memory();
    const first = rig({ storage });
    first.audio.toggleMuted();
    expect(storage.getItem(MUTED_KEY)).toBe('true');
    const { audio, ctx, fetched } = rig({ storage });
    expect(audio.muted).toBe(true);
    audio.setMusic('ember');
    audio.unlock();
    await settle();
    expect(fetched).toEqual([]);
    audio.toggleMuted();
    await settle();
    expect(ctx.playing()).toEqual(['music-ember']);
    expect(storage.getItem(MUTED_KEY)).toBe('false');
    audio.toggleMuted();
    await settle();
    expect(ctx.state).toBe('suspended');
  });

  it('pauses while the player is away and picks the same song back up', async () => {
    const { audio, ctx } = rig();
    audio.setMusic('crystal');
    audio.unlock();
    await settle();
    audio.setAway(true);
    await settle();
    expect(ctx.state).toBe('suspended');
    audio.play('door');
    expect(ctx.playing()).toEqual(['music-crystal']);
    audio.setAway(false);
    await settle();
    expect(ctx.state).toBe('running');
    expect(ctx.sources.length).toBe(1);
  });

  it('keeps playing without a missing file, and tries again later', async () => {
    let offline = true;
    const { audio, ctx, fetched, time } = rig({ fail: (n) => offline && (n === 'music-home' || n === 'tap') });
    audio.setMusic('home');
    audio.unlock();
    await settle();
    audio.play('door');
    audio.play('tap');
    expect(ctx.playing()).toEqual(['door']);
    const tries = fetched.length;
    audio.unlock();
    await settle();
    expect(fetched.length).toBe(tries);
    offline = false;
    time.now += 11_000;
    audio.unlock();
    await settle();
    expect(ctx.playing()).toEqual(['door', 'music-home']);
  });

  it('never plays more than eight effects at once', async () => {
    const { audio, ctx } = rig();
    audio.unlock();
    await settle();
    for (let i = 0; i < 12; i++) audio.play('step-grass-1');
    expect(ctx.playing().length).toBe(8);
  });

  it('survives a browser without Web Audio', () => {
    const audio = new GameAudio({ storage: null, url: (n) => n, createContext: () => null });
    audio.setMusic('meadow');
    audio.unlock();
    audio.unlock();
    audio.play('tap');
    audio.toggleMuted();
    expect(audio.muted).toBe(true);
  });
});
