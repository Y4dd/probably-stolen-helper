# Probably Stolen helper app — project handoff

Context carried over from a planning chat. Read this first.

## Goal

Build a companion app for the game *Probably Stolen* (pawnshop / overnight-machines sim).
Must-haves: inventory management and a chemicals/recipe calculator.
Standout feature: a Machine Bay layout optimizer that maximizes PowerBloc energy.

## Game mechanics we've confirmed (from community guides, Dec 2026)

- PowerBloc is a 2x2 item. Each night it adds **2 kJ** to every adjacent energy cell or machine battery
  (machines with a cell installed count). **4 kJ** with the Commercial Grade Power Supply Unit upgrade.
- Adjacency is **edge contact only**: the 8 cells along its 4 sides. Diagonal/corner contact does not count.
- Multiple PowerBlocs stack on the same target (2 blocs = 4 kJ, 3 = 6 kJ).
- An item touching the same bloc on several cells counts **once** per bloc (guides don't say; confirmed from the user's saves, Dec 18 2026:
  a cell touching two blocs over three contact cells went 16 to 24 kJ in one night with the PSU).
- Bloc and target must be in the same container (e.g. Machine Bay).
- Not charged: cells inside a Recharger, Disposable Batteries, Hypertech Power Cells, Current Converters.
- Requires store power (Power Service paid). Charging happens overnight. Batteries cap at max charge: the night's charge
  comes first, capped at max (the excess is lost), then the machine draws (a full Evaporator drawing 12 went 100 to 88).
  An idle machine draws 0.
- The PSU is in the save: `playerStore.value.networkUpgrade.COMMERCIAL_POWER.state === 2` means bought (the user's save has it,
  and its charge figures match 4 kJ per side). The importer sets `psu` on the bay; the Bay page has a toggle.
- Generator: powers store while integrity > 25, loses integrity nightly, explodes at 0; gives 1-4 kJ to adjacent cells by upgrade.
- Other systems mentioned in guides: ~30 machines (crops, water/chemical processing, rats, fish, selling, guarding),
  item "heat" when stolen, contraband legality, appraisal, ruined-machine salvage layouts, vendors (Dr. Jackson, Joe Wild).
  Verify specifics before hardcoding.

## Bay optimizer: what's done

- The app's optimizer is `src/features/bay/solver.ts` (simulated annealing with incremental scoring, 4 searches in parallel
  Web Workers, then a pass that sends moved parts back home where the score holds). About 0.5 s per auto-arrange on an
  11 x 14 bay (was about 10 s before Dec 18 2026). It supports pinned parts and two goals (machines' power first, or most kJ).
- `solver/` holds the original Python prototype for the user's Machine Bay (Expanded): **11 columns x 14 rows**.
- Items modeled (w x h): 2 Filters 3x4, 3 Grow tubes 3x4, Grey unit 3x3, Pink unit (2x3 + 1x2 canister on its right,
  lower two rows; L-shape), 4 loose cells 2x1, 6 PowerBlocs 2x2, plus clutter (1x2 cells/devices, 2x1 floppy, 4 seed packs 1x1).
- Score = number of (bloc, target) adjacency pairs x 2 kJ (x 4 kJ with the PSU).
- Prototype result on the screenshot layout (the app's built-in example): it scores **44 kJ/night** under the app's model
  (the prototype said 42); best found = **52 kJ/night**. CP-SAT and simulated annealing both plateaued at 52 (not proven optimal).
- User's real bay from `save_2.es3` (Dec 18 2026, with the PSU): 25 parts, 9 PowerBlocs, 8 machines drawing 67 kJ/night.
  As saved: **136 kJ/night**, machines fed 63 of 67. Best found: **156 kJ/night**, machines fed 67 of 67.
- Assumptions: machines ARE rotatable in-game (confirmed by the user, Dec 2026; the save stores a 0-3 rotation), cells rotatable, every machine has a cell, green-capped items and black spare cylinders not chargeable.
- Files:
  - `solve.py` — OR-Tools CP-SAT model. Flags: `<seconds>`, `--noclutter`, `--spares`, `--rot`, `--hint` (uses best_sa.json).
  - `sa.py` — simulated annealing: `python3 sa.py <seed> <iterations> [--spares] [--rot]` → JSON state.
  - `render.py` — text-grid layouts for current/optimized, verifies scores, writes layouts.json.
  - `svg.py` → `layout.svg` side-by-side comparison.
  - `bay_screenshot.png` — the user's in-game Machine Bay.

## Feature list (prioritized)

1. Inventory management (must)
2. Chemicals / recipe calculator (must)
3. Bay layout optimizer (drag items onto grid, auto-arrange for max kJ)
4. Overnight simulator (tonight's outputs, battery levels by morning, what runs dry)
5. Energy budget per machine + generator integrity countdown
6. Save-file import (auto-fill inventory/layout) — depends on save format; investigate early
7. Appraisal helper, heat/contraband tracker, profit-per-machine, upgrade advisor
8. Reference wiki (machines/items/vendors/salvage), morning checklist, shopping list from recipes
9. Community: shareable layouts with kJ score, patch-change tracker

## Open decisions

- Platform/stack (web app? desktop? mobile?). Solver in-browser would need a JS/WASM port of the annealer;
  CP-SAT would need a Python backend.
- Data source for items/recipes (manual dataset vs. scraping a wiki vs. save-file parsing).
- Need exact item footprints and power draw per machine for the energy budget.
