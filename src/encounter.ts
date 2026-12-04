// Encounter rules, ported from EncounterEngine.swift (persistent-warmth edition).

import { ARCHIVE_BY_ID } from './archive';
import { befriendRate, byID, forBiome, hidden, wildGrass, type Biome, type Chibi, type Rarity } from './data';
import type { Chibidex } from './store';

export type Result = 'befriended' | 'shy' | null;

const SPOT_TO_CHIBI: Record<string, string> = {
  'grove-barrel': 'koko-barrel',
  'grove-mushroom': 'kaede-leaf',
  'crystal-shrine': 'tsuki-moon',
  'crystal-bell': 'suzu-bell',
  'crystal-star-pool': 'hoshi-star',
  'ember-lantern': 'hotaru-firefly',
  'ember-hollow-tree': 'tsubaki-ember',
  'shore-tidepool': 'nami-tide',
  'shore-driftwood': 'aoi-current',
  'meadow-old-well': 'hana-petal',
};

export class EncounterEngine {
  readonly safeSteps = 2;
  readonly baseChance = 0.18;
  readonly sweetTalkStep = 0.15;
  readonly maxTalkCount = 3;
  readonly favoriteTreatBonus = 0.20;
  readonly matchingBuddyBonus = 0.12;
  readonly maxBefriendChance = 0.95;

  active: Chibi | null = null;
  result: Result = null;
  warmth = 0;
  talkCount = 0;
  treatShared = false;
  buddyBoostName: string | null = null;
  statusNote: string | null = null;

  private stepsSince = 0;
  private listeners = new Set<() => void>();

  constructor(private dex: Chibidex, private rng: () => number = Math.random) {}

  onChange(fn: () => void) {
    this.listeners.add(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  get currentBefriendChance(): number {
    if (!this.active) return 0;
    return Math.min(befriendRate(this.active) + this.warmth, this.maxBefriendChance);
  }

  get canSweetTalk(): boolean {
    return this.active !== null && this.talkCount < this.maxTalkCount && this.currentBefriendChance < this.maxBefriendChance;
  }

  get canShareTreat(): boolean {
    return this.active !== null && !this.treatShared && this.currentBefriendChance < this.maxBefriendChance;
  }

  get favoriteTreatName(): string {
    if (!this.active) return 'Sweet Meadow Honey';
    return ARCHIVE_BY_ID[this.active.id]?.favoriteTreat ?? 'Wild mountain honey and sweet rice dumplings.';
  }

  /** Called once per new tall-grass tile. Returns true if an encounter starts. */
  stepTaken(biome: Biome): boolean {
    this.stepsSince += 1;
    if (this.stepsSince <= this.safeSteps) return false;
    const ramp = (this.stepsSince - this.safeSteps) * 0.02;
    const chance = Math.min(this.baseChance + ramp, 0.4);
    if (this.rng() < chance) {
      this.trigger(biome);
      return this.active !== null;
    }
    return false;
  }

  private trigger(biome: Biome) {
    this.stepsSince = 0;
    const pool = wildGrass(biome);
    if (!pool.length) return;
    const roll = this.rng();
    const rarity: Rarity = roll < 0.5 ? 'common' : roll < 0.8 ? 'uncommon' : roll < 0.95 ? 'rare' : 'celestial';
    const filtered = pool.filter((c) => c.rarity === rarity);
    const list = filtered.length ? filtered : pool;
    this.begin(list[Math.floor(this.rng() * list.length)]);
  }

  checkHiddenSpot(spotID: string, biome: Biome): boolean {
    const mapped = SPOT_TO_CHIBI[spotID];
    let target = mapped ? byID(mapped) : undefined;
    if (!target) {
      const list = hidden(biome);
      const all = forBiome(biome);
      target = list[0] ?? all[Math.floor(this.rng() * all.length)];
    }
    if (!target) return false;
    this.begin(target);
    return true;
  }

  /** Direct encounter for puzzle guardians and the Starfall altar. */
  triggerDirect(chibiID: string) {
    const chibi = byID(chibiID);
    if (chibi) this.begin(chibi);
  }

  private begin(chibi: Chibi) {
    this.active = chibi;
    this.result = null;
    this.talkCount = 0;
    this.treatShared = false;
    this.statusNote = null;

    const buddyID = this.dex.buddy?.chibiID;
    const buddy = buddyID ? byID(buddyID) : undefined;
    if (buddy && (buddy.element === chibi.element || buddy.biome === chibi.biome || buddy.id === chibi.id)) {
      this.warmth = this.matchingBuddyBonus;
      this.buddyBoostName = buddy.name;
    } else {
      this.warmth = 0;
      this.buddyBoostName = null;
    }

    this.dex.incrementEncounter(chibi.id);
    this.emit();
  }

  /** Gentle conversation builds persistent comfort during the encounter without risking failure. */
  sweetTalk(): number {
    const chibi = this.active;
    if (!chibi) return 0;
    this.result = null;
    if (this.talkCount >= this.maxTalkCount) {
      this.statusNote = `${chibi.name} is already smiling warmly at your words.`;
      this.emit();
      return this.currentBefriendChance;
    }
    this.talkCount += 1;
    this.warmth = Math.min(this.warmth + this.sweetTalkStep, this.maxBefriendChance - befriendRate(chibi));
    if (this.talkCount === 1) {
      this.statusNote = `${chibi.name}’s shoulders relax as she listens to your gentle voice.`;
    } else if (this.talkCount === 2) {
      this.statusNote = `${chibi.name} steps a little closer, her eyes brightening with trust!`;
    } else {
      this.statusNote = `${chibi.name} is beaming happily—she feels completely safe with you!`;
    }
    this.emit();
    return this.currentBefriendChance;
  }

  /** Offering her favorite treat from the Violet Archive grants a one-time comfort boost. */
  shareFavoriteTreat(): number {
    const chibi = this.active;
    if (!chibi || this.treatShared) return this.currentBefriendChance;
    this.result = null;
    this.treatShared = true;
    this.warmth = Math.min(this.warmth + this.favoriteTreatBonus, this.maxBefriendChance - befriendRate(chibi));
    this.statusNote = `${chibi.name} lights up happily at the sight of her favorite treat!`;
    this.emit();
    return this.currentBefriendChance;
  }

  /** Return from a shy hesitation back to comfort-building actions, keeping all warmth intact. */
  resumeWarmingUp() {
    if (!this.active || this.result !== 'shy') return;
    this.result = null;
    this.emit();
  }

  /** Offer Star Candy as the invitation to join, using all persistent warmth built so far. */
  attemptBefriend(sweetTalked = false): boolean {
    const chibi = this.active;
    if (!chibi) return false;
    if (sweetTalked && this.talkCount === 0) {
      this.sweetTalk();
    }
    const chance = this.currentBefriendChance;
    const ok = this.rng() <= chance;
    this.result = ok ? 'befriended' : 'shy';
    if (ok) {
      this.statusNote = null;
      this.dex.markBefriended(chibi.id);
    } else {
      this.statusNote = `${chibi.name} hesitated gently, but your warmth stayed with her.`;
    }
    this.emit();
    return ok;
  }

  /** Wave goodbye, or close after befriending. */
  clear() {
    this.active = null;
    this.result = null;
    this.warmth = 0;
    this.talkCount = 0;
    this.treatShared = false;
    this.buddyBoostName = null;
    this.statusNote = null;
    this.emit();
  }
}
