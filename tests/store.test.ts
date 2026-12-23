import { describe, expect, it } from 'vitest';
import { Chibidex, DAMAGED_KEY } from '../src/store';

const KEY = 'axis-meadows.chibidex.v1';
const memory = (start: Record<string, string> = {}, full = false) => {
  const m = new Map(Object.entries(start));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceededError');
      m.set(k, v);
    },
  };
};

describe('chibidex saves', () => {
  it('loads a save from the December 3 version unchanged', () => {
    const old = { 'luna-breeze': { chibiID: 'luna-breeze', befriended: true, befriendedDate: '2026-12-01T10:00:00.000Z', encounterCount: 4, isBuddy: true, friendshipCount: 212 } };
    const s = memory({ [KEY]: JSON.stringify(old) });
    const dex = new Chibidex(s);
    expect(dex.entry('luna-breeze')).toEqual(old['luna-breeze']);
    expect(dex.buddy?.chibiID).toBe('luna-breeze');
    expect(dex.totalCount).toBe(18);
    expect(dex.saveWarning).toBeNull();
    expect(s.getItem(DAMAGED_KEY)).toBeNull();
  });

  it('sets a damaged save aside instead of overwriting it', () => {
    for (const bad of ['{"luna-breeze":{"befr', 'null', '[]', '"hi"']) {
      const s = memory({ [KEY]: bad });
      const dex = new Chibidex(s);
      expect(s.getItem(DAMAGED_KEY)).toBe(bad);
      expect(dex.saveWarning).toMatch(/kept safe/);
      dex.markBefriended('hana-petal');
      expect(new Chibidex(s).entry('hana-petal').befriended).toBe(true);
      expect(s.getItem(DAMAGED_KEY)).toBe(bad);
    }
  });

  it('writes nothing over a damaged save it cannot set aside', () => {
    const s = memory({ [KEY]: 'broken{' }, true);
    const dex = new Chibidex(s);
    dex.markBefriended('hana-petal');
    expect(s.getItem(KEY)).toBe('broken{');
    expect(dex.saveWarning).toMatch(/protected/);
  });

  it('says so when progress cannot be saved', () => {
    const dex = new Chibidex(memory({}, true));
    expect(dex.saveWarning).toMatch(/could not be saved/);
  });
});
