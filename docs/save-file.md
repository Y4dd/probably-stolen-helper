# Save-file investigation

Research notes for wave 2 feature 8 (save-file import). No app code here.

**How this was found:** I inspected a real local install read-only in December 2026, on game build
`VERSION 100-Rev13` (the `saveVersion` field). A search engine snippet confirmed the save folder against
PCGamingWiki (the page itself returned 403 when fetched). I found no public documentation of the file's internal
structure: searches of Steam discussions and Workshop, PCGamingWiki and general modding sites turned up nothing
(Reddit couldn't be searched from this tool). So the structure facts below come from the local check, not from a
citable source. Anything I inferred rather than read directly is marked **(inferred)**.
This doc describes field names and structure only. It holds no save contents.

## The game

- *Probably Stolen*, developed by Questing Goose Studio and published by tinyBuild. Steam app id 4348910.
  Sources: <https://store.steampowered.com/app/4348910>,
  <https://www.gamedeveloper.com/press-release/tinybuild-announces-probably-stolen-a-cyberpunk-pixel-art-shop-simulator-where-the-goods-aren-t-purely-legal>
- Engine: **Unity 2021.3** (the game's `Player.log` reports its engine version).
- Saves use **Easy Save 3 (ES3)**, a Unity asset. The files have the `.es3` extension, and every value is
  wrapped as `{"__type": "...", "value": ...}`, which is ES3's JSON layout. Its docs: <https://docs.moodkie.com/easy-save-3/>

## Where saves live

```
%USERPROFILE%\AppData\LocalLow\Questing Goose Studio\Probably Stolen\
```

That is Unity's `Application.persistentDataPath` for company "Questing Goose Studio" and product "Probably Stolen"
(<https://docs.unity3d.com/ScriptReference/Application-persistentDataPath.html>). PCGamingWiki lists the same Windows path
(<https://www.pcgamingwiki.com/wiki/Probably_Stolen>, seen via search snippet). `LocalLow` is hidden by default.
The quickest way there is to paste the path above into Explorer's address bar.

| File | What it is |
|------|------------|
| `save_<slot>.es3` | The current save for a slot (slots 0, 1, 2, ...). About 1-3 MB each. |
| `save_<slot>_day<N>_<yyyymmdd-hhmmss>.es3` | Rolling backups taken on earlier days. Same format. |
| `saves_index.es3` | The slot list. Each `preview_<slot>` has slotId, credit, dayCount, lastSaveDateTime, version, start scenario and customName. Each `history_<slot>` lists that slot's backups. `activeSaveSlotId` is the last slot played. |
| `SaveFile.es3` | Options and keybinds. Not game state. |
| `Player.log`, `Player-prev.log`, `GameLog_*.txt` | Unity and game logs. |
| `mod-trust-list.json`, `mod-audit.log` | Probably mod bookkeeping, judging by the names (the game has a Steam Workshop). Not opened, not needed. |

On Linux or Steam Deck, PCGamingWiki (seen via search snippet) puts it inside the Proton prefix under
`steamapps/compatdata/4348910/pfx/`. Not checked locally. A Steam discussion thread suggests turning off Steam Cloud
for the game before touching saves by hand. That doesn't matter for a read-only importer.

## Format

- **Plain UTF-8 text, not encrypted or compressed.** The file starts with `{`.
  ES3 can encrypt or gzip files, but this game doesn't.
- **Almost JSON, but not quite.** ES3 writes dictionary keys that aren't strings with no quotes, for example
  `"SomeDict":{1234:{...}}` (placeholder key), so a plain `JSON.parse` fails. After quoting those bare numeric keys,
  the whole file parses.
- The file has two top-level keys, each holding an ES3 wrapper `{"__type": "<Class>,Assembly-CSharp", "value": {...}}`:
  - `playerStore` (class `PlayerStore`, ~180 fields): cash, rent and loan timers, markups, run stats,
    client trackers, reputations and **all inventories**. It also holds `storeName` and `playerName`,
    which the player typed in. An importer should ignore both and never show or store them.
  - `storeStation` (class `StoreStation`): station state, such as day counter, events, traffic and water purity.

### Inventories

Each inventory is a field named `*InvJSON` on `playerStore.value`, and its value is a **string that holds JSON**
(parse it a second time). These inner strings are strict JSON. Fields seen:
`mainInvJSON` (the store floor and everything on it, by far the biggest), `backInvJSON`, `showcaseInvJSON`,
`docInvJSON`, `cassettePlayerInvJSON`, `trashcanInvJSON`, `soldInvJSON` (items already sold),
`hirelingInvJSON`, `hiddenInvJSON`, `vendingMachineInvJSON`, `vendingFountainInvJSON`.

Each one parses to `{ "saveItems": [ item, ... ] }`. That is a **flat list**. Nesting is stored as references:

| Item field | Meaning |
|------------|---------|
| `identifier` | Stable internal id, e.g. `powerblock`, `hydroponic`, `machine_bay_ext`. Use this as the key. |
| `name`, `shortDescription`, `flavorText` | Display text (English in the checked install). |
| `uuid` | This item's id within the save. |
| `childItems` | Array of child `uuid`s: the items inside this container or machine. |
| `childItemInventoryNode` | One entry per child, a small integer (values 1-11 seen across all inventories of three saves). It was `1` for every child of the bays checked. **Meaning unknown, probably which sub-grid or slot area of the parent.** |
| `unitCount` | Stack size. |
| `unitBaseValue`, `unitValue`, `lateUnitValue`, `backupUnitValue` | Value numbers. Which one matches the in-game price is **unverified**. |
| `itemShape` | Footprint in its own unrotated frame: `<width>k__BackingField`, `<height>k__BackingField`, and `data`, a width x height 1/0 mask for non-rectangular items (e.g. some system modules are L-shaped). |
| `itemModifiedShape` | The same, but **as placed**: `<minX>k__BackingField`, `<minY>k__BackingField` = top-left grid cell inside the parent container, and `<orientation>k__BackingField` 0-3 = quarter turns. `<flipped>k__BackingField` was false on every item in all inventories of three saves. |
| `_keys` / `_values` | Parallel arrays of item properties ("features"). Each value has `<identifier>k__BackingField`, `valueEnabled`, and one typed slot in use (`valueInt`, `valueFloat`, `valueBool`, `internalValueString`, ...). Examples: `MACHINE`, `CONTAINER_TAG`, `ENERGY_CELL`, `power_source_item_energy`, `power_source_item_max_energy`, `CONTRABAND_LEVEL`, `BOUGHT_PRICE_TAG`, `DURABILITY_TAG`, plant traits and chemical `CURRENT_PART_*` amounts. |

The root of `mainInvJSON` is a single `save_bag` item. Every other item is reachable from it through `childItems`.

### Machine Bay

- A Machine Bay is just an item in `mainInvJSON`: `identifier` is `machine_bay` or `machine_bay_ext` (displayed as "Machine Bay (Expanded)").
  Its `itemShape` (4x4) is its footprint on the store floor, **not** its inner grid size.
- Its `childItems` are the items in the bay. For each child, `itemModifiedShape.minX/minY` gives the top-left cell.
  When `orientation` is odd (1 or 3), width and height are swapped.
  **(inferred, cross-checked)** With that rule, the children of one Expanded bay fill an 11 x 14 area with zero overlaps,
  which matches the in-game bay size in `CLAUDE.md`. Without the swap, 19 cells overlap. (A standard bay checked
  filled 6 x 6 cells either way, so it doesn't test the rule.)
- The inner grid size isn't stored on the bay item (its `_keys` are only tags like `CONTAINER_TAG`, `STORAGE`).
  An importer needs a small lookup table, `machine_bay_ext` -> 11 x 14, plus the standard bay's size once someone confirms it.
  As a fallback it can use the children's extent as a lower bound.
- Cells installed in a machine show up as that machine's own `childItems` (e.g. an `energy_credit` inside a `hydroponic`).
  So the optimizer can tell "machine with a cell" from the save **(inferred)**. `energy_credit` carries the `ENERGY_CELL` key.
- Machine power: machines carry `MACHINERY_DRAWN_POWER_BASE` (kJ a night with no modules), `machinery_drawn_power`
  (what it draws with its modules) and `TOTAL_PERCENTAGE_POWER_BONUS_INT` (the summed Efficiency %). Checked on five machines:
  drawn = base − trunc(base × Efficiency ÷ 100), truncated toward zero for penalties too. Also present, meaning unchecked:
  `machinery_received_power`, `is_machinery_powered`.
- Energy: cells and current converters both carry `power_source_item_energy` and `power_source_item_max_energy` as `valueInt`.
  Their unit (kJ?) is **unverified**. Converters aren't charged by PowerBlocs (`CLAUDE.md`). They have `CURRENT_CONVERTER_TAG` and no
  `ENERGY_CELL`, so classify charge targets by tag or identifier, not by whether energy fields are present.
- Machines are saved rotated too: in the checked bay, purifiers and hydroponics have `orientation` 3. `CLAUDE.md` assumes
  machines can't rotate, so the bay feature owner should check this in-game.
- One save had more than one `machine_bay*` item, so the importer should list every bay and let the user pick.
- Store upgrades live in `playerStore.value.networkUpgrade`, keyed by id, each with a `state` (2 = bought, 1 = offered, by
  comparing ids with what the shop has). `COMMERCIAL_POWER` is the Commercial Grade PSU: with it bought, one save's cell charge
  figures match 4 kJ per PowerBloc side. The importer reads it into the bay's `psu` flag.
- How the `data` mask rotates for non-rectangular items is **unverified**: no L-shaped item was in a bay checked.

## Feasibility verdict

**Feasible, and fairly easy.** A static page can read everything it needs with `<input type="file">` and
`File.text()`, with no server and no dependency:

- **Inventory:** yes. Every item has an id, name, count, values and parent container.
- **Machine Bay layout:** yes. It has the bay type, every item's position and rotation, and which machines hold cells. The only missing
  piece is the bay's inner size, which needs a small sourced lookup table.

Risks: the format is undocumented and can change with game patches. Check `saveVersion` and fail with a clear message on
unknown shapes. Files are 1-3 MB, which is fine to parse on the main thread (a Web Worker isn't needed).

## Proposed parsing approach (wave 2)

1. **Pick:** `<input type="file" accept=".es3">`, with a note giving the `%USERPROFILE%\AppData\LocalLow\...` path above. Read it with `await file.text()`.
   The file stays in the browser. Never upload it.
2. **Detect:** the first non-space character must be `{`. Otherwise report "encrypted/compressed or not a save".
   Check that `playerStore` exists, and show `saveVersion`.
3. **Fix ES3 keys:** write a small scanner that walks the text, tracks whether it is inside a string (handling `\"` escapes), and outside strings
   quotes a bare key matching `-?\d+` when it follows `{` or `,` and comes before `:`. A blind regex mostly works, but it could
   corrupt text inside strings such as `flavorText`. Then call `JSON.parse`.
4. **Inventories:** for each `playerStore.value.*InvJSON` string, `JSON.parse` it and index `saveItems` by `uuid`.
   Build a parent map from `childItems`. Skip `soldInvJSON` and `trashcanInvJSON` for "what I own".
5. **Map to app types:**
   - Inventory rows: `identifier`, `name`, `unitCount`, value field(s), and location = chain of parent container names.
     Let the user choose which value field to use until one is verified.
   - Bay: find items whose `identifier` starts with `machine_bay`. Map each child to `{identifier, x: minX, y: minY,
     w, h (swapped when orientation is odd), mask, hasCell: childItems has an item with the ENERGY_CELL key}`. Look up the grid size by bay identifier,
     then hand the result to the `bay` optimizer.
6. **Privacy:** never read or display `playerName` or `storeName`. Never persist the raw file. Only the mapped rows go in localStorage.
7. **Tests:** use a tiny hand-written fixture (a few fake items in the same shape), never a real save,
   covering bare-key quoting (including a digit-colon inside a string), nested JSON parsing, parent chains and the orientation swap.

Not checked or left out: how `childItemInventoryNode` works; the standard Machine Bay's full inner size (6 x 6 is only
what one bay's contents filled); whether machines really rotate in-game; the unit of the energy values; which value field is the shop price; the Proton path;
whether older game builds used another layout.

### Machine modules

Checked in December 2026 against three local saves (build `VERSION 100-Rev13`). Field names only.

- A machine is an item with the `MACHINE` key. Its `childItems` are the modules and nodes installed in its module bay,
  placed with `itemModifiedShape` like any item. **Orientation turns anticlockwise** (row-major mask, then quarter turns
  counter-clockwise; this is the only reading under which no bay has overlapping modules).
- The machine's `MODULE_UPGRADE_STAGE_INT` is the number of expansion kits fitted (absent = none). With none, no module
  ever covers the corners or the plus in the middle of the 7 × 5 bay; with two, corners are used.
- A module has `MODULE_TYPE` (`MODULE_TYPE_UNIVERSAL` for system modules and nodes; machine-only types such as
  `MODULE_TYPE_EVAPORATOR`, `MODULE_TYPE_DNA_MANIPULATOR`, `MODULE_TYPE_FURNACE`; `MODULE_TYPE_CHEM` for the chemistry
  machines' stuck modules).
- `BONUS_PERCENTAGE_{PERFORMANCE,EFFICIENCY,QUALITY}_INT` = the module's own stats, with shape strength and the
  multiplying traits already applied (Premium, Inferior, Overvolted, Degrading, Negative Feedback).
- `TEMP_PERCENTAGE_*_INT` = the game's result for that module as placed, with adjacency (Receiver, mounts, Support Node,
  Negative Feedback penalties). The helper's layout maths reproduces these values for every working machine checked.
- `MODULE_EFFECT1_TAG`, `MODULE_EFFECT2_TAG` = traits, e.g. `MODULE_EFFECT_RECEIVER`, `MODULE_EFFECT_OVERVOLTED`
  (the guides' "Overcharged"), `NODE_EFFECT_SUPPORT`.
- Game ids: `system_module_performance`, `_efficiancy` (sic), `_quality`, `_overclock`, `_eco`, `_fineness`
  (Refinement), `_corrupt`, `_ruined` (no stats), `node_medium` (2 × 1).
