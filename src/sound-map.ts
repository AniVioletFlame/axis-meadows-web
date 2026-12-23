// Which sound plays where, ported from GameAudio.swift. Pure data and rules, no audio hardware.
// Files are `public/assets/audio/<name>.m4a`, copied as they are from the native game.

import type { ActiveMap } from './basement';
import type { Biome } from './data';
import { TILE, biomeAt } from './world';

/** Looping music, one per place. */
export type MusicTrack = 'meadow' | 'grove' | 'shore' | 'ember' | 'crystal' | 'home' | 'sanctum';
export const MUSIC_TRACKS: MusicTrack[] = ['meadow', 'grove', 'shore', 'ember', 'crystal', 'home', 'sanctum'];

const BIOME_TRACK: Record<Biome, MusicTrack> = {
  wildflowerFields: 'meadow',
  whisperingGrove: 'grove',
  stardustShore: 'shore',
  emberglade: 'ember',
  crystalHollow: 'crystal',
};

/** Guardian homes share the lullaby. Bridges have no biome, so the last island's music carries over them. */
export function trackFor(map: ActiveMap, biome: Biome): MusicTrack {
  if (map === 'overworld') return BIOME_TRACK[biome];
  return map === 'starfall' ? 'sanctum' : 'home';
}

export const musicFile = (t: MusicTrack) => `music-${t}`;

export type Footing = 'grass' | 'wood' | 'stone';
export const STEP_VARIANTS = 3;
/** World points walked between two footsteps. */
export const STRIDE = 62;

/** Islands are grass, bridges are wood, and everything indoors is stone. */
export function footingAt(x: number, y: number, map: ActiveMap): Footing {
  if (map !== 'overworld') return 'stone';
  return biomeAt(Math.floor(x / TILE), Math.floor(y / TILE)) === null ? 'wood' : 'grass';
}

export type Sound =
  | `step-${Footing}-${1 | 2 | 3}`
  /** Pitched so that Koko's correct order rises. */
  | `rune-${0 | 1 | 2 | 3}`
  /** 0 is low, 1 is middle, 2 is high. */
  | `chime-${0 | 1 | 2}`
  | 'valve' | 'brazier' | 'dim' | 'solved'
  | 'appear' | 'talk' | 'treat' | 'shy' | 'befriend'
  | 'bond' | 'bond-up'
  | 'door' | 'tap';

export const SOUNDS: Sound[] = [
  // The ones a new player hears first are fetched first.
  'step-grass-1', 'step-grass-2', 'step-grass-3', 'tap', 'appear', 'talk', 'treat', 'shy', 'befriend', 'door',
  'step-wood-1', 'step-wood-2', 'step-wood-3', 'step-stone-1', 'step-stone-2', 'step-stone-3', 'bond', 'bond-up',
  'rune-0', 'rune-1', 'rune-2', 'rune-3', 'chime-0', 'chime-1', 'chime-2', 'valve', 'brazier', 'dim', 'solved',
];

export const stepSound = (f: Footing, variant: number) => `step-${f}-${(variant % STEP_VARIANTS) + 1}` as Sound;
export const runeSound = (i: number) => `rune-${i}` as Sound;
export const chimeSound = (i: number) => `chime-${i}` as Sound;
