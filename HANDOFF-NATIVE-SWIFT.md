# Handoff: Companion Bonds, Keepsakes & Wishes → native `axis-meadows`

This note describes everything the web branch `duet/companion-bond-quests` adds, so the native macOS/iOS game can mirror
it 1:1. Nothing in the existing Chibidex, encounter, basement or archive rules changed.

## Files on the web side

| Web file | What it holds | Suggested Swift home |
|---|---|---|
| `src/bond-lore.ts` | All text: per-chibi dialogue, keepsakes, wishes, favorite landmark | `BondLore.swift` (static data) |
| `src/bonds.ts` | Rules, save format, migration, `BondBook`, `bondPanel()` view model | `BondModels.swift` + `BondStore.swift` |
| `tests/bonds.test.ts` | 31 Vitest cases | `BondTests.swift` (port case by case) |
| `src/main.ts` | Bond moment card, Chibidex bond panel, Archive "Bond Memories" box, hooks | SwiftUI views + scene hooks |

## Types

```swift
enum BondTier: String, Codable, CaseIterable { case acquaintance, trusted, soulbound }
enum WishKind: String, Codable, CaseIterable { case landmark, shrine, treat }

struct Keepsake { let emoji: String; let name: String; let blessing: String }
struct WishLore { let title: String; let memory: String }
struct CompanionBondLore {
    let landmarkSpotID: String                 // a non-portal Spot id
    let dialogue: [BondTier: String]
    let keepsakes: [BondTier: Keepsake]
    let wishes: [WishKind: WishLore]
}

struct BondState: Codable, Equatable {
    var chibiID: String
    var points: Int = 0
    var keepsakes: [BondTier] = []        // tiers whose keepsake was given, in order
    var wishesDone: [WishKind] = []       // wishes granted, in order
    var lastResonanceDay: String? = nil   // local "YYYY-MM-DD"
}

struct BondSave: Codable { var version: Int = 1; var bonds: [String: BondState] }
```

Copy the 18 `CompanionBondLore` entries from `src/bond-lore.ts` verbatim (keys are the roster ids).

## Constants

| Name | Value |
|---|---|
| Tier thresholds | Acquaintance 0, Trusted 25, Soulbound 60 (`TIER_INFO`) |
| Tier labels | 🤝 Acquaintance, 💞 Trusted, 💜 Soulbound |
| `RESONANCE_POINTS` | 10 |
| `WISH_POINTS` | 15 |
| `MAX_BOND_POINTS` | 100 (cap) |
| `SHRINE_SPOT_IDS` | `shore-our-horizon`, `crystal-lotus-pond` (the two Sanctuary Heart spots) |
| Save key | `axis-meadows.bonds.v1` (UserDefaults key on native), `version: 1` |

## Rules

**Tier:** `tierFor(points)` = highest tier whose threshold ≤ points.

**Bond moment (`resonate(buddyID, at:)`)** returns a result or nil. It fires only when all hold:
1. There is a Buddy, it is befriended, and it has lore.
2. Either the current overworld biome equals the chibi's home `biome`, or the interacted spot id is in `SHRINE_SPOT_IDS`.
3. `lastResonanceDay != today` (local calendar day; resets at local midnight).
4. The player is on the overworld map (web checks `scene.map === 'overworld'`).

Effects, in order: `points = min(100, points + 10)`; `lastResonanceDay = today`; new tier computed; every tier from
Acquaintance up to the new tier whose keepsake is not yet in `keepsakes` is appended (and returned as `newKeepsakes`).
The line shown is `dialogue[newTier]`. `where` is `home` when the biome matched, else `shrine`. `tierUp` is true if the
tier changed.

**Wishes** (each granted once, `+15`, capped at 100, appended to `wishesDone`, unlocks the wish's `memory`):
- `landmark`: interact with the chibi's `landmarkSpotID` while it is your Buddy.
- `shrine`: interact with either shrine spot while it is your Buddy.
- `treat`: press "Share favorite treat" on the chibi's Chibidex page (any befriended chibi, not only the Buddy).
  Sharing again later is allowed and only shows `"<Name> happily nibbles the treat with you."` (no points).

Not-befriended chibis never gain bond, keepsakes or wishes.

**When the web game checks** (mirror these hooks):
- On entering a biome (`onBiome`) → `resonate(buddy, biome:)`.
- On interacting with any non-portal spot (`onSpot`), before the existing routing → `visitSpot(buddy, spotID)`, then
  `resonate(buddy, spotID:)`. The existing behavior of that spot (hidden encounter, archive, sanctuary modal) still runs.
- On returning to the World tab → `resonate(buddy, biome: currentBiome)`, so picking a Buddy while standing in their
  biome still gives the moment.

## Save & migration (`migrateBondSave`)

Bonds live under their own key. The Chibidex save (`axis-meadows.chibidex.v1` / ChibidexStore) is not changed in any
way, so old saves load exactly as before and older builds can still read new saves.

Loading never throws:
- Missing key, empty string, invalid JSON, or a non-object (array, string): fresh `{version: 1, bonds: {}}`.
- `{version, bonds: {...}}`: use `bonds`. Any version number is accepted; newer ones keep the fields we know.
- An object with no `version` and no `bonds` key (early development builds): treat the object itself as the bonds map.
- An object with `version` but no valid `bonds`: fresh.

Per entry: unknown chibi ids are dropped. Then for each entry:
- `points`: a finite number, floored, clamped 0…100; otherwise 0.
- `keepsakes`: only valid tiers, de-duplicated, re-ordered acquaintance → trusted → soulbound.
- `wishesDone`: only valid kinds, de-duplicated, original order kept.
- `lastResonanceDay`: kept only if it matches `^\d{4}-\d{2}-\d{2}$`, else nil.
- Finally `points = min(100, max(points, wishesDone.count * 15))` so granted wishes always keep their points.
- A non-object entry becomes a blank `BondState`.

Saves are written as `{"version":1,"bonds":{...}}` after every change. Write failures are ignored (the game keeps running).

## UI the web build shows

- **Bond moment card** (top of screen, above all tabs, auto-hides after 9 s, ✕ to close, queued one at a time):
  portrait, name, tier (or "Now <Tier>!" in gold on tier up), then either
  - moment: "Bond moment with <Name> in <Biome> · +10 bond" / "at the shrine", the line in quotes, and one row per new keepsake;
  - wish: "<Name>'s wish granted · +15 bond", the wish title, the memory, "New memory saved in <Name>'s lorebook."
- **Chibidex detail** (befriended only), above the Buddy button: tier label and points, progress bar with
  "x/y toward <Next>" (or "The deepest bond there is."), three keepsake slots (🔒 + tier name until earned),
  the three wishes (✅ when done, otherwise a hint), a hint about today's bond moment, and "🍯 Share <Name>'s favorite treat".
- **Violet Archive lorebook tab:** a "💞 Bond Memories · <tier>" box listing the three wish memories, locked ones shown as
  "🔒 <wish title> — Grant this wish to unlock the memory."

`bondPanel(book, id, landmarkLabel)` in `src/bonds.ts` produces exactly the data both views need; mirroring it as a
SwiftUI view model keeps the two games in step.

## Tests to port

See `tests/bonds.test.ts`: lore coverage for all 18 chibis, landmark spots exist and are not portals, tier math,
once-a-day moments, shrine moments, keepsakes owed on tier up, all three wishes, not-befriended guards, the 100 cap,
save round-trip, pre-bond saves left untouched, corrupt/unversioned/newer/bad-value saves, blocked storage, listeners,
and the panel view model.
