# Feature plan

Live site: https://y4dd.github.io/probably-stolen-helper/ (every push to `main` deploys).
Game mechanics and background: `CLAUDE.md`.

## Ground rules for every feature

- Each feature lives in its own folder `src/features/<id>/` with `index.tsx` as its tab. Stay inside it.
  Shared code: `src/lib/useLocalStorage.ts` (persist to the browser, keys prefixed `<id>:`).
- Game facts (recipes, footprints, prices, power draw) must come from a source: cite it in the data file.
  When a fact can't be verified, leave it out or mark it `unverified` and let the user edit it in the UI.
  Never invent game data.
- Non-trivial logic gets a Vitest test next to it (`*.test.ts`). `npm run build`, `npm run lint` and `npm test` must pass.
- No new dependencies unless the feature truly can't work without one.

## Wave 1 (independent, built in parallel)

| # | Feature | Folder | Done when |
|---|---------|--------|-----------|
| 1 | Inventory management | `inventory` | Add, edit, delete, search and sort items (name, category, qty, cost, value, location, notes); totals; CSV/JSON export and import; saved in browser. |
| 2 | Chemicals / recipe calculator | `chemicals` | Pick a recipe and target amount, see scaled ingredients; recipes are user-editable with a seeded, sourced starter set. |
| 3 | Machine Bay optimizer | `bay` | TypeScript port of `solver/sa.py`; grid view of current vs optimized layout with kJ/night; runs in a Web Worker so the page stays responsive; test reproduces 42 kJ for the current layout in `solver/layouts.json`. |
| 4 | Energy budget + generator | `energy` | Per-machine energy in/out per night, battery days-left, generator integrity countdown (powers store while > 25, explodes at 0). |
| 5 | Reference wiki | `reference` | Searchable list of machines, items, vendors and salvage with sourced data. |
| 6 | Save-file investigation | `docs/save-file.md` | Where the save lives, its format, and whether inventory and bay layout can be read from it. Research only. |

## Wave 2 (after wave 1, uses its data)

7. Overnight simulator: tonight's outputs, battery levels by morning, what runs dry (inventory + energy + bay).
8. Save-file import, if wave 1 research says it's feasible.
9. Bay editor: drag items onto the grid and enter your own bay, then auto-arrange.
10. Shopping list from recipes and inventory shortfalls.

## Later

Appraisal helper, heat/contraband tracker, profit per machine, upgrade advisor, morning checklist,
shareable layouts with kJ score, patch-change tracker.
