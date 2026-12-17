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

Wave 1 shipped 2026-12-17.

## Wave 2: simpler to use, plus editor, import, simulator, shopping list

User feedback: too many buttons and settings. The app should feel like the game: drag pre-made items, set a container size, done.

Usability rules for every tab:
- One obvious primary action per screen. Sensible defaults so a new user can get a result without configuring anything.
- Pick from pre-made game items instead of typing names and numbers. Free-form entry stays available but secondary.
- Advanced options (seeds, iterations, raw import/export, source lists) go behind a collapsed "More" / `<details>`.
- Spatial things are edited spatially: drag and drop on a grid, rotate with R or a right-click.
- Confirm only destructive actions. Prefer undo where cheap.
- Plain words, no solver jargon (`--rot`, `--spares`, "iterations").

| # | Work | Folder |
|---|------|--------|
| 7 | Bay editor: palette of pre-made items, drag onto a grid whose size you set (Machine Bay presets or custom), rotate, remove; one "Auto-arrange" button. Machines rotate (confirmed in-game). | `bay` |
| 8 | Save-file parser and import panel (inventory + bay layouts), per `docs/save-file.md`. | `src/lib/save/` |
| 9 | Inventory: simpler, quick-add from a pre-made item catalog. | `inventory` |
| 10 | Chemicals: simpler, plus a shopping list from recipes vs inventory on hand. | `chemicals` |
| 11 | Energy: simpler, plus an overnight simulator (battery by morning, what runs dry). | `energy` |
| 12 | App shell and Reference: cleaner navigation and layout, lighter Reference page. | `App.tsx`, `index.css`, `reference` |

## Later

Appraisal helper, heat/contraband tracker, profit per machine, upgrade advisor, morning checklist,
shareable layouts with kJ score, patch-change tracker.
