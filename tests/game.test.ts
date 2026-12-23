import { describe, expect, it } from 'vitest';
import { ARCHIVE_BY_ID, ARCHIVE_ENTRIES, SANCTUARY_SCENES, SANCTUARY_STILLS } from '../src/archive';
import { ALL_PATH_STATES, pathAutotileState } from '../src/assets';
import { ROSTER } from '../src/data';
import { EncounterEngine } from '../src/encounter';
import { Chibidex, type Storage } from '../src/store';
import { TILE, biomeAt, isWalkable } from '../src/world';

const memory = (): Storage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const seq = (...values: number[]) => () => values.shift() ?? 0.99;

describe('chibidex', () => {
  it('starts with all 18 chibis and saves befriending', () => {
    const storage = memory();
    const dex = new Chibidex(storage);
    expect(dex.totalCount).toBe(18);
    dex.markBefriended('luna-breeze');
    dex.setBuddy('luna-breeze');
    const reloaded = new Chibidex(storage);
    expect(reloaded.entry('luna-breeze').befriended).toBe(true);
    expect(reloaded.entry('luna-breeze').friendshipCount).toBe(1);
    expect(reloaded.buddy?.chibiID).toBe('luna-breeze');
    expect(reloaded.befriendedCount).toBe(1);
  });

  it('counts crests from the four guardians', () => {
    const dex = new Chibidex(memory());
    for (const id of ['koko-barrel', 'nami-tide', 'akane-crimson']) dex.markBefriended(id);
    expect(dex.crestCount).toBe(3);
    expect(dex.starfallUnlocked).toBe(false);
    dex.markBefriended('tsuki-moon');
    expect(dex.starfallUnlocked).toBe(true);
  });

  it('survives a corrupt save', () => {
    const storage = memory();
    storage.setItem('axis-meadows.chibidex.v1', '{not json');
    expect(new Chibidex(storage).totalCount).toBe(ROSTER.length);
  });
});

describe('encounters', () => {
  it('gives two safe grass steps, then rolls', () => {
    const dex = new Chibidex(memory());
    // step 3 roll 0.1 < 0.20 triggers; rarity roll 0.1 -> common; pick index 0
    const engine = new EncounterEngine(dex, seq(0.1, 0.1, 0));
    expect(engine.stepTaken('wildflowerFields')).toBe(false);
    expect(engine.stepTaken('wildflowerFields')).toBe(false);
    expect(engine.stepTaken('wildflowerFields')).toBe(true);
    expect(engine.active?.id).toBe('luna-breeze');
    expect(dex.entry('luna-breeze').encounterCount).toBe(1);
  });

  it('only offers wild-grass chibis from the biome', () => {
    const dex = new Chibidex(memory());
    for (let i = 0; i < 200; i++) {
      const engine = new EncounterEngine(dex);
      for (let s = 0; s < 40 && !engine.active; s++) engine.stepTaken('crystalHollow');
      if (engine.active) expect(['hikari-stardust', 'tsuki-moon']).toContain(engine.active.id);
    }
  });

  it('builds persistent warmth via talking, favorite treat, and matching buddy, and preserves warmth on shy', () => {
    const dex = new Chibidex(memory());
    dex.markBefriended('tsuki-moon');
    dex.setBuddy('tsuki-moon'); // Matches Hoshi's Crystal Hollow biome (+12%)

    const engine = new EncounterEngine(dex, seq(0.85, 0.70));
    engine.checkHiddenSpot('crystal-star-pool', 'crystalHollow'); // Hoshi, celestial 15% + 12% buddy = 27%
    expect(engine.active?.id).toBe('hoshi-star');
    expect(engine.buddyBoostName).toBe('Tsuki');
    expect(engine.currentBefriendChance).toBeCloseTo(0.27, 4);

    engine.sweetTalk(); // +15% -> 42%
    engine.shareFavoriteTreat(); // +20% -> 62%
    expect(engine.currentBefriendChance).toBeCloseTo(0.62, 4);

    // Early Star Candy invite rolls 0.85 > 0.62 -> shy, warmth MUST stay 0.62!
    expect(engine.attemptBefriend()).toBe(false);
    expect(engine.result).toBe('shy');
    expect(engine.currentBefriendChance).toBeCloseTo(0.62, 4);

    // Resume warming up & talk again (+15% -> 77%), then Star Candy invite succeeds (0.70 <= 0.77)
    engine.resumeWarmingUp();
    expect(engine.result).toBeNull();
    engine.sweetTalk();
    expect(engine.currentBefriendChance).toBeCloseTo(0.77, 4);
    expect(engine.attemptBefriend()).toBe(true);
    expect(engine.result).toBe('befriended');
    expect(dex.entry('hoshi-star').befriended).toBe(true);
  });

  it('caps total comfort chance at 95%', () => {
    const dex = new Chibidex(memory());
    const engine = new EncounterEngine(dex, seq(0.94));
    engine.triggerDirect('aoi-current'); // Rare 35%
    engine.sweetTalk();
    engine.sweetTalk();
    engine.sweetTalk(); // +45%
    engine.shareFavoriteTreat(); // +20% -> 100% uncapped -> clamped to 95%
    expect(engine.currentBefriendChance).toBeCloseTo(0.95, 4);
    expect(engine.canSweetTalk).toBe(false);
    expect(engine.canShareTreat).toBe(false);
    expect(engine.attemptBefriend()).toBe(true);
  });
});

describe('violet archive and sanctuary heart', () => {
  it('catalogues all 18 chibis with 6 memory stills each (108 total)', () => {
    expect(ARCHIVE_ENTRIES.length).toBe(18);
    let totalStills = 0;
    for (const entry of ARCHIVE_ENTRIES) {
      expect(ARCHIVE_BY_ID[entry.chibi.id]).toBe(entry);
      expect(entry.stills.length).toBe(6);
      expect(entry.keeperNotes.length).toBeGreaterThan(10);
      expect(entry.habitatSecrets.length).toBeGreaterThan(10);
      expect(entry.favoriteTreat.length).toBeGreaterThan(5);
      entry.stills.forEach((st, idx) => {
        expect(st.id).toBe(idx + 1);
        expect(st.requiredFriendship).toBe((idx + 1) * 100);
        expect(st.assetKey).toBe(`${entry.chibi.id}-still-${idx + 1}`);
        totalStills += 1;
      });
    }
    expect(totalStills).toBe(108);
    expect(SANCTUARY_STILLS.length).toBe(6);
  });

  it('tracks bond milestones, and friendships keep counting past the last still', () => {
    const dex = new Chibidex(memory());
    expect(dex.unlockedStillCount('tsuki-moon')).toBe(0);
    dex.giftBond('tsuki-moon', 250);
    expect(dex.friendshipCount('tsuki-moon')).toBe(250);
    expect(dex.unlockedStillCount('tsuki-moon')).toBe(2);
    expect(dex.progressToNextStill('tsuki-moon')).toEqual({ current: 50, target: 100, percent: 0.5 });
    dex.giftBond('tsuki-moon', 400);
    expect(dex.friendshipCount('tsuki-moon')).toBe(650);
    expect(dex.progressToNextStill('tsuki-moon')).toEqual({ current: 600, target: 600, percent: 1 });
    expect(dex.unlockedStillCount('tsuki-moon')).toBe(6);
    expect(dex.totalUnlockedStills(false)).toBe(6);
    expect(dex.totalUnlockedStills(true)).toBe(108);
  });

  it('places both TSUKI-AND-FOX sanctuary scenes on walkable tiles in their biomes', () => {
    expect(SANCTUARY_SCENES.length).toBe(2);
    for (const sc of SANCTUARY_SCENES) {
      const [col, row] = sc.tile;
      expect(biomeAt(col, row)).toBe(sc.biome);
      expect(isWalkable(col * TILE + TILE / 2, row * TILE + TILE / 2)).toBe(true);
    }
  });

  it('maps all 16 cardinal path neighbor combinations to unique autotile states', () => {
    const seen = new Set<string>();
    for (const n of [false, true]) {
      for (const e of [false, true]) {
        for (const s of [false, true]) {
          for (const w of [false, true]) {
            seen.add(pathAutotileState(n, e, s, w));
          }
        }
      }
    }
    expect(seen.size).toBe(16);
    for (const st of ALL_PATH_STATES) expect(seen.has(st)).toBe(true);
  });
});
