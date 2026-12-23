import { describe, expect, it } from 'vitest';
import { ARCHIVE_BY_ID } from '../src/archive';
import { BOND_LORE } from '../src/bond-lore';
import {
  BOND_SAVE_KEY, BOND_TIERS, BondBook, MAX_BOND_POINTS, RESONANCE_POINTS, SHRINE_SPOT_IDS, TIER_INFO, WISH_KINDS,
  WISH_POINTS, bondPanel, dayKey, migrateBondSave, nextTierProgress, tierFor,
} from '../src/bonds';
import { ROSTER } from '../src/data';
import { Chibidex, type Storage } from '../src/store';
import { SPOTS } from '../src/world';

const memory = (): Storage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

/** A clock the test can move forward a day at a time. */
const clock = (start = new Date(2026, 11, 15, 10, 0, 0)) => {
  let t = start.getTime();
  return { now: () => new Date(t), nextDay: () => void (t += 24 * 3600 * 1000) };
};

const setup = (friends: string[] = ['luna-breeze']) => {
  const storage = memory();
  const dex = new Chibidex(storage);
  for (const id of friends) dex.markBefriended(id);
  const c = clock();
  const book = new BondBook((id) => dex.entry(id).befriended, storage, c.now);
  return { storage, dex, book, clock: c };
};

describe('bond lore covers the whole roster', () => {
  it('has dialogue, keepsakes and wishes for every chibi', () => {
    for (const c of ROSTER) {
      const lore = BOND_LORE[c.id];
      expect(lore, c.id).toBeDefined();
      for (const t of BOND_TIERS) {
        expect(lore.dialogue[t].length, `${c.id} ${t} line`).toBeGreaterThan(0);
        expect(lore.keepsakes[t].name.length).toBeGreaterThan(0);
        expect(lore.keepsakes[t].emoji.length).toBeGreaterThan(0);
        expect(lore.keepsakes[t].blessing.length).toBeGreaterThan(0);
      }
      for (const k of WISH_KINDS) {
        expect(lore.wishes[k].title.length).toBeGreaterThan(0);
        expect(lore.wishes[k].memory.length).toBeGreaterThan(0);
      }
    }
    expect(Object.keys(BOND_LORE).sort()).toEqual(ROSTER.map((c) => c.id).sort());
  });

  it('gives each chibi three different lines and keepsakes', () => {
    for (const c of ROSTER) {
      const lore = BOND_LORE[c.id];
      expect(new Set(BOND_TIERS.map((t) => lore.dialogue[t])).size).toBe(3);
      expect(new Set(BOND_TIERS.map((t) => lore.keepsakes[t].name)).size).toBe(3);
      expect(new Set(WISH_KINDS.map((k) => lore.wishes[k].memory)).size).toBe(3);
    }
  });

  it('points every favorite landmark at a real spot you can interact with', () => {
    for (const c of ROSTER) {
      const spot = SPOTS.find((s) => s.id === BOND_LORE[c.id].landmarkSpotID);
      expect(spot, c.id).toBeDefined();
      // Portals change maps instead of reporting the spot, so a landmark must not be one.
      expect(spot!.portal, c.id).toBeNull();
      expect(SHRINE_SPOT_IDS).not.toContain(spot!.id);
    }
  });

  it('uses real Sanctuary Heart spots as shrines', () => {
    for (const id of SHRINE_SPOT_IDS) expect(SPOTS.find((s) => s.id === id)?.portal).toBeNull();
  });
});

describe('bond tiers', () => {
  it('climbs from Acquaintance to Trusted to Soulbound', () => {
    expect(tierFor(0)).toBe('acquaintance');
    expect(tierFor(TIER_INFO.trusted.minPoints - 1)).toBe('acquaintance');
    expect(tierFor(TIER_INFO.trusted.minPoints)).toBe('trusted');
    expect(tierFor(TIER_INFO.soulbound.minPoints)).toBe('soulbound');
    expect(tierFor(MAX_BOND_POINTS)).toBe('soulbound');
  });

  it('reports progress toward the next tier', () => {
    expect(nextTierProgress(0)).toMatchObject({ tier: 'acquaintance', next: 'trusted', current: 0, target: 25, percent: 0 });
    expect(nextTierProgress(35)).toMatchObject({ tier: 'trusted', next: 'soulbound', current: 10, target: 35 });
    expect(nextTierProgress(80)).toMatchObject({ tier: 'soulbound', next: null, percent: 1 });
  });

  it('stays light: all three wishes plus two bond moments reach Soulbound', () => {
    expect(WISH_KINDS.length * WISH_POINTS + 2 * RESONANCE_POINTS).toBeGreaterThanOrEqual(TIER_INFO.soulbound.minPoints);
  });
});

describe('bond moments (resonance)', () => {
  it('happens when your Buddy walks their home biome, once per day', () => {
    const { book, clock } = setup();
    const r = book.resonate('luna-breeze', { biome: 'wildflowerFields' });
    expect(r).not.toBeNull();
    expect(r!.where).toBe('home');
    expect(r!.points).toBe(RESONANCE_POINTS);
    expect(r!.line).toBe(BOND_LORE['luna-breeze'].dialogue.acquaintance);
    expect(r!.newKeepsakes.map((k) => k.name)).toEqual([BOND_LORE['luna-breeze'].keepsakes.acquaintance.name]);

    expect(book.resonate('luna-breeze', { biome: 'wildflowerFields' })).toBeNull();
    clock.nextDay();
    const again = book.resonate('luna-breeze', { biome: 'wildflowerFields' });
    expect(again?.points).toBe(2 * RESONANCE_POINTS);
    expect(again?.newKeepsakes).toEqual([]);
  });

  it('does not happen in another biome', () => {
    const { book } = setup();
    expect(book.resonate('luna-breeze', { biome: 'emberglade' })).toBeNull();
    expect(book.state('luna-breeze').points).toBe(0);
  });

  it('happens at a sanctuary shrine for any buddy', () => {
    const { book } = setup(['akane-crimson']);
    const r = book.resonate('akane-crimson', { spotID: 'crystal-lotus-pond' });
    expect(r?.where).toBe('shrine');
    expect(book.resonate('akane-crimson', { spotID: 'grove-mushroom' })).toBeNull();
  });

  it('needs a befriended buddy', () => {
    const { book } = setup([]);
    expect(book.resonate('luna-breeze', { biome: 'wildflowerFields' })).toBeNull();
    expect(book.resonate(null, { biome: 'wildflowerFields' })).toBeNull();
    expect(book.resonate(undefined, { biome: 'wildflowerFields' })).toBeNull();
    expect(book.resonate('not-a-chibi', { biome: 'wildflowerFields' })).toBeNull();
  });

  it('speaks the line for the tier reached and hands over owed keepsakes on tier up', () => {
    const { book } = setup(['hana-petal']);
    book.visitSpot('hana-petal', 'meadow-violet-archive'); // +15
    expect(book.tier('hana-petal')).toBe('acquaintance');
    const r = book.resonate('hana-petal', { biome: 'wildflowerFields' }); // 25 -> Trusted
    expect(r?.tier).toBe('trusted');
    expect(r?.tierUp).toBe(true);
    expect(r?.line).toBe(BOND_LORE['hana-petal'].dialogue.trusted);
    expect(r?.newKeepsakes.map((k) => k.name)).toEqual([
      BOND_LORE['hana-petal'].keepsakes.acquaintance.name,
      BOND_LORE['hana-petal'].keepsakes.trusted.name,
    ]);
    expect(book.state('hana-petal').keepsakes).toEqual(['acquaintance', 'trusted']);
  });

  it('works for every chibi in the roster at home', () => {
    const { book } = setup(ROSTER.map((c) => c.id));
    for (const c of ROSTER) {
      const r = book.resonate(c.id, { biome: c.biome });
      expect(r?.line, c.id).toBe(BOND_LORE[c.id].dialogue.acquaintance);
    }
  });

  it('resets at local midnight', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 0, 6, 0, 0))).toBe('2026-01-06');
  });
});

describe('wishes', () => {
  it('grants the landmark wish at the favorite spot with your Buddy, once', () => {
    const { book } = setup(['koko-barrel']);
    expect(book.visitSpot('koko-barrel', 'crystal-bell')).toBeNull();
    const w = book.visitSpot('koko-barrel', 'grove-mushroom');
    expect(w).toMatchObject({ kind: 'landmark', points: WISH_POINTS, memory: BOND_LORE['koko-barrel'].wishes.landmark.memory });
    expect(book.visitSpot('koko-barrel', 'grove-mushroom')).toBeNull();
    expect(book.state('koko-barrel').points).toBe(WISH_POINTS);
  });

  it('grants the shrine wish at either Sanctuary Heart shrine', () => {
    const { book } = setup(['nami-tide', 'suzu-bell']);
    expect(book.visitSpot('nami-tide', 'shore-our-horizon')?.kind).toBe('shrine');
    expect(book.visitSpot('suzu-bell', 'crystal-lotus-pond')?.kind).toBe('shrine');
    expect(book.visitSpot('nami-tide', 'crystal-lotus-pond')).toBeNull();
  });

  it('shares the favorite treat from the Chibidex', () => {
    const { book } = setup(['mochi-cozy']);
    const first = book.shareTreat('mochi-cozy');
    expect(first?.treat).toBe(ARCHIVE_BY_ID['mochi-cozy'].favoriteTreat);
    expect(first?.wish?.kind).toBe('treat');
    const second = book.shareTreat('mochi-cozy');
    expect(second?.wish).toBeNull();
    expect(second?.line).toContain('Mochi');
    expect(book.state('mochi-cozy').points).toBe(WISH_POINTS);
  });

  it('ignores chibis that are not befriended', () => {
    const { book } = setup([]);
    expect(book.visitSpot('luna-breeze', 'meadow-violet-archive')).toBeNull();
    expect(book.shareTreat('luna-breeze')).toBeNull();
    expect(book.visitSpot(null, 'meadow-violet-archive')).toBeNull();
  });

  it('can reach Soulbound in a few days and never goes past the cap', () => {
    const { book, clock } = setup(['hoshi-star']);
    book.visitSpot('hoshi-star', 'crystal-star-pool');
    book.visitSpot('hoshi-star', 'shore-our-horizon');
    book.shareTreat('hoshi-star');
    expect(book.tier('hoshi-star')).toBe('trusted');
    book.resonate('hoshi-star', { biome: 'crystalHollow' });
    clock.nextDay();
    const r = book.resonate('hoshi-star', { biome: 'crystalHollow' });
    expect(r?.tier).toBe('soulbound');
    expect(book.state('hoshi-star').keepsakes).toEqual(['acquaintance', 'trusted', 'soulbound']);
    for (let d = 0; d < 20; d++) {
      clock.nextDay();
      book.resonate('hoshi-star', { biome: 'crystalHollow' });
    }
    expect(book.state('hoshi-star').points).toBe(MAX_BOND_POINTS);
  });
});

describe('bond saves and migration', () => {
  it('persists bonds and reloads them', () => {
    const { storage, dex, book } = setup(['rin-frost']);
    book.visitSpot('rin-frost', 'shore-driftwood');
    book.resonate('rin-frost', { biome: 'stardustShore' });
    const reloaded = new BondBook((id) => dex.entry(id).befriended, storage);
    expect(reloaded.state('rin-frost')).toMatchObject({ points: 25, keepsakes: ['acquaintance', 'trusted'], wishesDone: ['landmark'] });
    expect(reloaded.state('rin-frost').lastResonanceDay).toBe('2026-12-15');
    expect(JSON.parse(storage.data.get(BOND_SAVE_KEY)!).version).toBe(1);
  });

  it('loads a save from before bonds existed without touching it', () => {
    const storage = memory();
    const oldSave = JSON.stringify({
      'luna-breeze': { chibiID: 'luna-breeze', befriended: true, befriendedDate: '2026-08-01T10:00:00.000Z', encounterCount: 3, isBuddy: true, friendshipCount: 240 },
    });
    storage.setItem('axis-meadows.chibidex.v1', oldSave);
    const dex = new Chibidex(storage);
    const book = new BondBook((id) => dex.entry(id).befriended, storage);
    expect(book.state('luna-breeze')).toMatchObject({ points: 0, keepsakes: [], wishesDone: [] });
    expect(dex.entry('luna-breeze')).toMatchObject({ befriended: true, isBuddy: true, friendshipCount: 240 });
    // Bonds live under their own key: the Chibidex save keeps its exact shape.
    book.resonate('luna-breeze', { biome: 'wildflowerFields' });
    const dexSave = JSON.parse(storage.data.get('axis-meadows.chibidex.v1')!);
    expect(Object.keys(dexSave['luna-breeze']).sort()).toEqual(
      ['befriended', 'befriendedDate', 'chibiID', 'encounterCount', 'friendshipCount', 'isBuddy'],
    );
    expect(new Chibidex(storage).entry('luna-breeze').friendshipCount).toBe(240);
  });

  it('starts fresh from a missing or corrupt bond save', () => {
    expect(migrateBondSave(null)).toEqual({ version: 1, bonds: {} });
    expect(migrateBondSave('')).toEqual({ version: 1, bonds: {} });
    expect(migrateBondSave('{not json')).toEqual({ version: 1, bonds: {} });
    expect(migrateBondSave('[1,2]')).toEqual({ version: 1, bonds: {} });
    expect(migrateBondSave('"hi"')).toEqual({ version: 1, bonds: {} });
    const storage = memory();
    storage.setItem(BOND_SAVE_KEY, '{oops');
    expect(new BondBook(() => true, storage).state('luna-breeze').points).toBe(0);
  });

  it('keeps an unversioned early save', () => {
    const raw = JSON.stringify({ 'tsuki-moon': { points: 30, keepsakes: ['acquaintance'], wishesDone: ['shrine'], lastResonanceDay: '2026-12-01' } });
    expect(migrateBondSave(raw).bonds['tsuki-moon']).toEqual({
      chibiID: 'tsuki-moon', points: 30, keepsakes: ['acquaintance'], wishesDone: ['shrine'], lastResonanceDay: '2026-12-01',
    });
  });

  it('repairs bad values and drops unknown chibis', () => {
    const raw = JSON.stringify({
      version: 1,
      bonds: {
        'luna-breeze': { points: 9999, keepsakes: ['soulbound', 'bogus', 'acquaintance', 'acquaintance'], wishesDone: ['treat', 'treat', 'fly'], lastResonanceDay: 'yesterday' },
        'hana-petal': { points: -4 },
        'kumo-cloud': { points: 'lots', wishesDone: ['landmark', 'shrine'] },
        'ghost-chibi': { points: 50 },
        'sora-sky': 'nope',
      },
    });
    const save = migrateBondSave(raw);
    expect(save.bonds['luna-breeze']).toEqual({
      chibiID: 'luna-breeze', points: MAX_BOND_POINTS, keepsakes: ['acquaintance', 'soulbound'], wishesDone: ['treat'], lastResonanceDay: null,
    });
    expect(save.bonds['hana-petal'].points).toBe(0);
    // Granted wishes always keep the points they earned.
    expect(save.bonds['kumo-cloud'].points).toBe(2 * WISH_POINTS);
    expect(save.bonds['ghost-chibi']).toBeUndefined();
    expect(save.bonds['sora-sky']).toEqual({ chibiID: 'sora-sky', points: 0, keepsakes: [], wishesDone: [], lastResonanceDay: null });
  });

  it('reads a newer save version without losing known fields', () => {
    const raw = JSON.stringify({ version: 2, extra: true, bonds: { 'aoi-current': { points: 40, wishesDone: ['landmark'], mood: 'happy' } } });
    const save = migrateBondSave(raw);
    expect(save.version).toBe(1);
    expect(save.bonds['aoi-current']).toMatchObject({ points: 40, wishesDone: ['landmark'] });
  });

  it('keeps the game running when storage is blocked', () => {
    const broken: Storage = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('full'); },
    };
    const book = new BondBook(() => true, broken);
    expect(book.resonate('luna-breeze', { biome: 'wildflowerFields' })?.points).toBe(RESONANCE_POINTS);
  });

  it('notifies listeners on change', () => {
    const { book } = setup();
    let calls = 0;
    const off = book.onChange(() => calls++);
    book.shareTreat('luna-breeze');
    off();
    book.resonate('luna-breeze', { biome: 'wildflowerFields' });
    expect(calls).toBe(1);
  });
});

describe('bond panel (UI state)', () => {
  const label = (id: string) => SPOTS.find((s) => s.id === id)!.label;

  it('describes a brand new bond', () => {
    const { book } = setup(['luna-breeze']);
    const p = bondPanel(book, 'luna-breeze', label)!;
    expect(p.tier).toBe('acquaintance');
    expect(p.tierLabel).toBe('🤝 Acquaintance');
    expect(p.nextLabel).toBe('Trusted');
    expect(p.progressPercent).toBe(0);
    expect(p.progressText).toBe('0/25 toward Trusted');
    expect(p.keepsakes.every((k) => !k.owned)).toBe(true);
    expect(p.wishes.map((w) => w.kind)).toEqual(['landmark', 'shrine', 'treat']);
    expect(p.wishes[0].hint).toContain('The Violet Archive');
    expect(p.memories.every((m) => m.text === null)).toBe(true);
    expect(p.treatWishOpen).toBe(true);
    expect(p.resonanceHint).toContain('Wildflower Fields');
  });

  it('shows granted wishes, memories, keepsakes and today’s moment', () => {
    const { book } = setup(['luna-breeze']);
    book.shareTreat('luna-breeze');
    book.resonate('luna-breeze', { biome: 'wildflowerFields' });
    const p = bondPanel(book, 'luna-breeze', label)!;
    expect(p.points).toBe(25);
    expect(p.tier).toBe('trusted');
    expect(p.progressText).toBe('0/35 toward Soulbound');
    expect(p.keepsakes.filter((k) => k.owned).map((k) => k.tier)).toEqual(['acquaintance', 'trusted']);
    expect(p.wishes.find((w) => w.kind === 'treat')?.done).toBe(true);
    expect(p.memories.find((m) => m.kind === 'treat')?.text).toBe(BOND_LORE['luna-breeze'].wishes.treat.memory);
    expect(p.treatWishOpen).toBe(false);
    expect(p.resonanceHint).toContain('already');
  });

  it('marks the top tier as complete', () => {
    const storage = memory();
    storage.setItem(BOND_SAVE_KEY, JSON.stringify({ version: 1, bonds: { 'tsuki-moon': { points: 70 } } }));
    const p = bondPanel(new BondBook(() => true, storage), 'tsuki-moon')!;
    expect(p.tier).toBe('soulbound');
    expect(p.nextLabel).toBeNull();
    expect(p.progressPercent).toBe(100);
  });

  it('builds a panel for every chibi and none for unknown ids', () => {
    const { book } = setup(ROSTER.map((c) => c.id));
    for (const c of ROSTER) expect(bondPanel(book, c.id, label)?.chibiID).toBe(c.id);
    expect(bondPanel(book, 'nobody')).toBeNull();
  });
});
