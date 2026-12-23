// Chibidex save data, ported from ChibidexStore.swift. Persists to localStorage.

import { BASEMENT_GUARDIANS, ROSTER } from './data';

export interface Entry {
  chibiID: string;
  befriended: boolean;
  befriendedDate: string | null; // ISO timestamp
  encounterCount: number;
  isBuddy: boolean;
  friendshipCount: number;
}

export interface Storage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const SAVE_KEY = 'axis-meadows.chibidex.v1';
/** A save that could not be read is moved here instead of being overwritten. */
export const DAMAGED_KEY = `${SAVE_KEY}.damaged`;

const blank = (id: string): Entry => ({
  chibiID: id, befriended: false, befriendedDate: null, encounterCount: 0, isBuddy: false, friendshipCount: 0,
});

export class Chibidex {
  entries: Record<string, Entry> = {};
  /** Something the player should know about their save, if anything. */
  saveWarning: string | null = null;
  private writesBlocked = false;
  private listeners = new Set<() => void>();

  constructor(private storage: Storage | null = safeLocalStorage()) {
    this.load();
    for (const c of ROSTER) if (!this.entries[c.id]) this.entries[c.id] = blank(c.id);
    this.save();
  }

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  entry(id: string): Entry {
    return this.entries[id] ?? blank(id);
  }

  markBefriended(id: string) {
    const e = this.entries[id] ?? blank(id);
    e.befriended = true;
    e.friendshipCount = Math.max(1, e.friendshipCount + 1);
    if (!e.befriendedDate) e.befriendedDate = new Date().toISOString();
    this.entries[id] = e;
    this.commit();
  }

  incrementEncounter(id: string) {
    const e = this.entries[id] ?? blank(id);
    e.encounterCount += 1;
    this.entries[id] = e;
    this.commit();
  }

  friendshipCount(id: string): number {
    return this.entry(id).friendshipCount;
  }

  unlockedStillCount(id: string): number {
    return Math.min(6, Math.floor(this.friendshipCount(id) / 100));
  }

  progressToNextStill(id: string): { current: number; target: number; percent: number } {
    const count = this.friendshipCount(id);
    const unlocked = this.unlockedStillCount(id);
    if (unlocked >= 6) return { current: 600, target: 600, percent: 1 };
    const current = count % 100;
    return { current, target: 100, percent: current / 100 };
  }

  giftBond(id: string, amount = 100) {
    const e = this.entries[id] ?? blank(id);
    e.befriended = true;
    e.friendshipCount = Math.max(1, e.friendshipCount + Math.max(1, amount));
    if (!e.befriendedDate) e.befriendedDate = new Date().toISOString();
    this.entries[id] = e;
    this.commit();
  }

  get totalFriendships(): number {
    return ROSTER.reduce((sum, c) => sum + this.friendshipCount(c.id), 0);
  }

  totalUnlockedStills(previewAll = false): number {
    if (previewAll) return ROSTER.length * 6;
    return ROSTER.reduce((sum, c) => sum + this.unlockedStillCount(c.id), 0);
  }

  setBuddy(id: string) {
    for (const e of Object.values(this.entries)) e.isBuddy = e.chibiID === id;
    this.commit();
  }

  get buddy(): Entry | undefined {
    return Object.values(this.entries).find((e) => e.isBuddy);
  }
  get befriendedCount() {
    return Object.values(this.entries).filter((e) => e.befriended).length;
  }
  get totalCount() {
    return Object.keys(this.entries).length;
  }
  get completion() {
    return this.totalCount ? this.befriendedCount / this.totalCount : 0;
  }
  get crestCount() {
    return BASEMENT_GUARDIANS.filter((id) => this.entry(id).befriended).length;
  }
  get starfallUnlocked() {
    return this.crestCount >= 4;
  }

  private commit() {
    this.save();
    for (const fn of this.listeners) fn();
  }

  private save() {
    if (this.writesBlocked) return;
    try {
      this.storage?.setItem(SAVE_KEY, JSON.stringify(this.entries));
    } catch {
      // Storage may be full or blocked; the game still runs.
      this.saveWarning = 'Progress could not be saved. Check your browser’s storage before closing this page.';
    }
  }

  private load() {
    let raw: string | null | undefined;
    try {
      raw = this.storage?.getItem(SAVE_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const data = JSON.parse(raw) as Record<string, Partial<Entry>>;
      if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('not a Chibidex');
      for (const [id, e] of Object.entries(data)) {
        const entry = { ...blank(id), ...e, chibiID: id };
        if (entry.befriended && entry.friendshipCount <= 0) entry.friendshipCount = 1;
        this.entries[id] = entry;
      }
    } catch {
      this.entries = {};
      this.protectDamagedSave(raw);
    }
  }

  /** The native game never writes over a save it cannot read. Here the old one is set aside and a new one begins. */
  private protectDamagedSave(raw: string) {
    try {
      // Keep the first damaged save: a later one can only hold less.
      if (!this.storage?.getItem(DAMAGED_KEY)) this.storage?.setItem(DAMAGED_KEY, raw);
      this.saveWarning = 'Your Chibidex could not be read, so a new one was started. The old one is kept safe in this browser.';
    } catch {
      this.writesBlocked = true;
      this.saveWarning = 'Your Chibidex could not be read. It is protected, so new progress won’t be saved.';
    }
  }
}

export function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
