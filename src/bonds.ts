// Companion Bond & Keepsake Requests.
//
// Each befriended chibi has a bond that grows from Acquaintance to Trusted to Soulbound.
// Bonds grow two ways, both deliberately light so nothing turns into a grind:
//  - Bond moments ("resonance"): at most once per day per chibi, when that chibi walks with you
//    as your Buddy through their home biome or while you rest at a sanctuary shrine.
//    Each moment brings a heartfelt line and any keepsakes the bond has earned.
//  - Wishes: three one-time requests per chibi (visit a favorite landmark, rest at a shrine,
//    share a favorite treat). Each grants bond points and unlocks a lore memory note.
//
// Saved under its own localStorage key, so the existing Chibidex save is never touched.
// Pure logic, no DOM; the native game mirrors it (see HANDOFF-NATIVE-SWIFT.md).

import { ARCHIVE_BY_ID } from './archive';
import { BOND_LORE, type BondTier, type Keepsake, type WishKind } from './bond-lore';
import { BIOME, byID, ROSTER, type Biome } from './data';
import type { Storage } from './store';

export type { BondTier, Keepsake, WishKind } from './bond-lore';

export const BOND_TIERS: BondTier[] = ['acquaintance', 'trusted', 'soulbound'];
export const WISH_KINDS: WishKind[] = ['landmark', 'shrine', 'treat'];

export const TIER_INFO: Record<BondTier, { name: string; emoji: string; minPoints: number }> = {
  acquaintance: { name: 'Acquaintance', emoji: '🤝', minPoints: 0 },
  trusted: { name: 'Trusted', emoji: '💞', minPoints: 25 },
  soulbound: { name: 'Soulbound', emoji: '💜', minPoints: 60 },
};

export const RESONANCE_POINTS = 10;
export const WISH_POINTS = 15;
export const MAX_BOND_POINTS = 100;

/** Sanctuary Heart shrines (see SANCTUARY_SCENES); resting at one counts for any buddy. */
export const SHRINE_SPOT_IDS = ['shore-our-horizon', 'crystal-lotus-pond'];

export const BOND_SAVE_KEY = 'axis-meadows.bonds.v1';
export const BOND_SAVE_VERSION = 1;

export interface BondState {
  chibiID: string;
  points: number;
  /** Tiers whose keepsake has been given, in the order received. */
  keepsakes: BondTier[];
  /** Wishes granted, in the order granted. */
  wishesDone: WishKind[];
  /** Local calendar day (YYYY-MM-DD) of the last bond moment. */
  lastResonanceDay: string | null;
}

export interface BondSave {
  version: number;
  bonds: Record<string, BondState>;
}

export interface ResonanceResult {
  chibiID: string;
  where: 'home' | 'shrine';
  line: string;
  tier: BondTier;
  tierUp: boolean;
  points: number;
  newKeepsakes: Keepsake[];
}

export interface WishResult {
  chibiID: string;
  kind: WishKind;
  title: string;
  memory: string;
  tier: BondTier;
  tierUp: boolean;
  points: number;
}

export interface TreatResult {
  chibiID: string;
  treat: string;
  wish: WishResult | null;
  /** A line to show when the treat wish was already granted. */
  line: string;
}

// ---------- pure helpers ----------

export function tierFor(points: number): BondTier {
  if (points >= TIER_INFO.soulbound.minPoints) return 'soulbound';
  if (points >= TIER_INFO.trusted.minPoints) return 'trusted';
  return 'acquaintance';
}

export function nextTierProgress(points: number): { tier: BondTier; next: BondTier | null; current: number; target: number; percent: number } {
  const tier = tierFor(points);
  const i = BOND_TIERS.indexOf(tier);
  const next = BOND_TIERS[i + 1] ?? null;
  if (!next) return { tier, next: null, current: 1, target: 1, percent: 1 };
  const base = TIER_INFO[tier].minPoints;
  const target = TIER_INFO[next].minPoints - base;
  const current = Math.max(0, points - base);
  return { tier, next, current, target, percent: Math.min(1, current / target) };
}

/** Local calendar day as YYYY-MM-DD; bond moments reset at local midnight. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const blankBond = (id: string): BondState => ({
  chibiID: id, points: 0, keepsakes: [], wishesDone: [], lastResonanceDay: null,
});

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const KNOWN_IDS = new Set(ROSTER.map((c) => c.id));

function sanitizeBond(id: string, raw: unknown): BondState {
  const b = blankBond(id);
  if (!isRecord(raw)) return b;
  const pts = typeof raw.points === 'number' && Number.isFinite(raw.points) ? raw.points : 0;
  b.points = Math.min(MAX_BOND_POINTS, Math.max(0, Math.floor(pts)));
  if (Array.isArray(raw.keepsakes)) {
    b.keepsakes = BOND_TIERS.filter((t) => (raw.keepsakes as unknown[]).includes(t));
  }
  if (Array.isArray(raw.wishesDone)) {
    b.wishesDone = (raw.wishesDone as unknown[]).filter(
      (w, i, all): w is WishKind => WISH_KINDS.includes(w as WishKind) && all.indexOf(w) === i,
    );
  }
  if (typeof raw.lastResonanceDay === 'string' && DAY_RE.test(raw.lastResonanceDay)) b.lastResonanceDay = raw.lastResonanceDay;
  // Never let a hand-edited or older save hold points below what its granted wishes guarantee.
  b.points = Math.min(MAX_BOND_POINTS, Math.max(b.points, b.wishesDone.length * WISH_POINTS));
  return b;
}

/**
 * Turns whatever is in storage into a current BondSave. Never throws.
 * - Nothing saved yet (every save from before this feature): a fresh, empty book.
 * - Corrupt JSON or wrong shape: a fresh, empty book.
 * - An unversioned bare map of bond states (early development builds): wrapped and kept.
 * - Versioned saves, including newer versions: known fields are kept, bad values repaired,
 *   unknown chibi IDs dropped.
 */
export function migrateBondSave(raw: string | null | undefined): BondSave {
  const fresh: BondSave = { version: BOND_SAVE_VERSION, bonds: {} };
  if (!raw) return fresh;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return fresh;
  }
  if (!isRecord(data)) return fresh;
  const map = isRecord(data.bonds) ? data.bonds : 'version' in data ? {} : data;
  const bonds: Record<string, BondState> = {};
  for (const [id, b] of Object.entries(map)) {
    if (KNOWN_IDS.has(id)) bonds[id] = sanitizeBond(id, b);
  }
  return { version: BOND_SAVE_VERSION, bonds };
}

// ---------- the bond book ----------

export class BondBook {
  bonds: Record<string, BondState> = {};
  private listeners = new Set<() => void>();

  constructor(
    private isFriend: (id: string) => boolean,
    private storage: Storage | null = null,
    private now: () => Date = () => new Date(),
  ) {
    let raw: string | null = null;
    try {
      raw = this.storage?.getItem(BOND_SAVE_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.bonds = migrateBondSave(raw).bonds;
  }

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Today's local calendar day, from the book's clock. */
  today(): string {
    return dayKey(this.now());
  }

  state(id: string): BondState {
    return this.bonds[id] ?? blankBond(id);
  }

  tier(id: string): BondTier {
    return tierFor(this.state(id).points);
  }

  hasWish(id: string, kind: WishKind): boolean {
    return this.state(id).wishesDone.includes(kind);
  }

  /** True when this chibi could have a bond moment here today (used to hint, and by resonate()). */
  canResonate(id: string, at: { biome?: Biome | null; spotID?: string | null }): boolean {
    const c = byID(id);
    if (!c || !this.isFriend(id) || !BOND_LORE[id]) return false;
    const here = at.biome === c.biome || (at.spotID != null && SHRINE_SPOT_IDS.includes(at.spotID));
    return here && this.state(id).lastResonanceDay !== this.today();
  }

  /** A bond moment with the current Buddy, if one is due here today. */
  resonate(buddyID: string | null | undefined, at: { biome?: Biome | null; spotID?: string | null }): ResonanceResult | null {
    if (!buddyID || !this.canResonate(buddyID, at)) return null;
    const c = byID(buddyID)!;
    const b = this.edit(buddyID);
    const before = tierFor(b.points);
    b.points = Math.min(MAX_BOND_POINTS, b.points + RESONANCE_POINTS);
    b.lastResonanceDay = this.today();
    const tier = tierFor(b.points);
    const lore = BOND_LORE[buddyID];
    const newKeepsakes: Keepsake[] = [];
    for (const t of BOND_TIERS.slice(0, BOND_TIERS.indexOf(tier) + 1)) {
      if (!b.keepsakes.includes(t)) {
        b.keepsakes.push(t);
        newKeepsakes.push(lore.keepsakes[t]);
      }
    }
    this.commit();
    return {
      chibiID: buddyID,
      where: at.biome === c.biome ? 'home' : 'shrine',
      line: lore.dialogue[tier],
      tier,
      tierUp: tier !== before,
      points: b.points,
      newKeepsakes,
    };
  }

  /**
   * Interacting with an overworld spot while walking with your Buddy.
   * Grants the landmark wish at their favorite spot, or the shrine wish at a sanctuary shrine.
   */
  visitSpot(buddyID: string | null | undefined, spotID: string): WishResult | null {
    if (!buddyID || !this.isFriend(buddyID)) return null;
    const lore = BOND_LORE[buddyID];
    if (!lore) return null;
    if (spotID === lore.landmarkSpotID) return this.grantWish(buddyID, 'landmark');
    if (SHRINE_SPOT_IDS.includes(spotID)) return this.grantWish(buddyID, 'shrine');
    return null;
  }

  /** Share this chibi's favorite treat from the Chibidex. Grants the treat wish the first time. */
  shareTreat(id: string): TreatResult | null {
    if (!this.isFriend(id) || !BOND_LORE[id]) return null;
    const treat = ARCHIVE_BY_ID[id]?.favoriteTreat ?? 'a favorite treat';
    const wish = this.grantWish(id, 'treat');
    const name = byID(id)?.name ?? 'Your friend';
    return { chibiID: id, treat, wish, line: wish ? wish.memory : `${name} happily nibbles the treat with you.` };
  }

  /** Wishes for a chibi, with whether each is granted. */
  wishes(id: string) {
    const lore = BOND_LORE[id];
    if (!lore) return [];
    return WISH_KINDS.map((kind) => ({ kind, ...lore.wishes[kind], done: this.hasWish(id, kind) }));
  }

  private grantWish(id: string, kind: WishKind): WishResult | null {
    if (this.hasWish(id, kind)) return null;
    const b = this.edit(id);
    const before = tierFor(b.points);
    b.wishesDone.push(kind);
    b.points = Math.min(MAX_BOND_POINTS, b.points + WISH_POINTS);
    const tier = tierFor(b.points);
    this.commit();
    const w = BOND_LORE[id].wishes[kind];
    return { chibiID: id, kind, title: w.title, memory: w.memory, tier, tierUp: tier !== before, points: b.points };
  }

  private edit(id: string): BondState {
    const b = this.bonds[id] ?? blankBond(id);
    this.bonds[id] = b;
    return b;
  }

  private commit() {
    try {
      const save: BondSave = { version: BOND_SAVE_VERSION, bonds: this.bonds };
      this.storage?.setItem(BOND_SAVE_KEY, JSON.stringify(save));
    } catch {
      /* storage may be full or blocked; the game still runs */
    }
    for (const fn of this.listeners) fn();
  }
}

// ---------- UI state helpers ----------

export interface BondPanel {
  chibiID: string;
  tier: BondTier;
  tierLabel: string;
  points: number;
  nextLabel: string | null;
  progressPercent: number;
  progressText: string;
  keepsakes: (Keepsake & { tier: BondTier; owned: boolean })[];
  wishes: { kind: WishKind; title: string; done: boolean; hint: string }[];
  memories: { kind: WishKind; title: string; text: string | null }[];
  favoriteLandmark: string;
  /** True until the treat wish is granted (the treat can still be shared afterwards). */
  treatWishOpen: boolean;
  /** A gentle nudge toward the next bond moment. */
  resonanceHint: string;
}

/** Everything the Chibidex and Archive need to draw one chibi's bond, as plain data. */
export function bondPanel(book: BondBook, id: string, landmarkLabel: (spotID: string) => string = (s) => s): BondPanel | null {
  const c = byID(id);
  const lore = BOND_LORE[id];
  if (!c || !lore) return null;
  const s = book.state(id);
  const prog = nextTierProgress(s.points);
  const tierLabel = `${TIER_INFO[prog.tier].emoji} ${TIER_INFO[prog.tier].name}`;
  const landmark = landmarkLabel(lore.landmarkSpotID);
  const theLandmark = landmark.startsWith('The ') ? landmark : `the ${landmark}`;
  const hints: Record<WishKind, string> = {
    landmark: `Walk with ${c.name} as your Buddy and investigate ${theLandmark}.`,
    shrine: `Walk with ${c.name} as your Buddy and rest at a Sanctuary Heart shrine.`,
    treat: `Share ${c.name}'s favorite treat from this page.`,
  };
  return {
    chibiID: id,
    tier: prog.tier,
    tierLabel,
    points: s.points,
    nextLabel: prog.next ? TIER_INFO[prog.next].name : null,
    progressPercent: Math.round(prog.percent * 100),
    progressText: prog.next ? `${prog.current}/${prog.target} toward ${TIER_INFO[prog.next].name}` : 'The deepest bond there is.',
    keepsakes: BOND_TIERS.map((t) => ({ ...lore.keepsakes[t], tier: t, owned: s.keepsakes.includes(t) })),
    wishes: WISH_KINDS.map((k) => ({ kind: k, title: lore.wishes[k].title, done: s.wishesDone.includes(k), hint: hints[k] })),
    memories: WISH_KINDS.map((k) => ({
      kind: k,
      title: lore.wishes[k].title,
      text: s.wishesDone.includes(k) ? lore.wishes[k].memory : null,
    })),
    favoriteLandmark: landmark,
    treatWishOpen: !s.wishesDone.includes('treat'),
    resonanceHint: s.lastResonanceDay === book.today()
      ? `You already shared a bond moment with ${c.name} today.`
      : `Walk with ${c.name} through ${BIOME[c.biome].name} or rest at a shrine for a bond moment.`,
  };
}
