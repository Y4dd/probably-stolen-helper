# Redesign plan: Probably Stolen Helper

Lead: design director pass, round 1 of up to 4 (Dec 2026). Mode: Operate. Identity kept: "Lit slate" (DESIGN.md).
This plan supersedes the surface brief's FIRST VIEWPORT line ("compact header over tabs"): the app now has a side panel.
Direction was inferred from the user's brief ("big changes welcome, iterate to top 5%"); no decision probe was run.

## 1. Audit (before this round)

Shots: every tab, populated and empty, 1280 and 375 (`scratchpad/fable/<seed>-<tab>/r1-before`).

Heuristic score before: about 28/40. Consistent and honest, but it reads as a web page of stacked cards, not a tool.

| Problem | Where | Why it costs |
|---|---|---|
| Centred 1040px column under a tab row: a website frame | shell | Wasted width, nav scrolls away, no status outside Tonight |
| Five same-size stat cards under a tall, near-empty hero | Tonight | The "hero metric" template; half the viewport is dead |
| Save status and "Load a newer save" repeated three times | header, Tonight | Chrome noise |
| 119 rows each with an outlined stepper pill; add form above the list | Inventory | The list (the job) starts at y=330 and is 4,200px long; phone is 8,600px |
| Recipe tiles plus a second "Your list" of the same recipes | Chemicals | Two controls for one choice |
| Grid floats in dead space, parts tray steals the top, page needs scrolling to see results | Machine Bay | The signature tool does not fit one screen |
| 63 pills for 7 machines (9 per row) | Modules, Whole shop | Wall of options |
| 43 cards, 6,400px, no way to compare two machines | Reference | A wiki to scroll, not a lookup |
| Each page rolls its own verdict, split, segmented control, empty state | all | Seven dialects |
| No motion language, hard state changes | all | Feels assembled |

Kept as strengths: verdict sentences, stickers that say the state, the bay grid and its colours, Auto-arrange's propose/apply, sourced and unverified marks, undo everywhere.

## 2. Direction

**The Machine Bay's control desk.** A fixed side panel holds the name, search, the seven tools with live figures from the player's own save, and the save status. The page beside it is a workbench: the answer and the working surface fit one screen at 1280 x 900, lists are dense rows instead of cards, inputs sit beside their results, and everything else folds away. Craft target: Linear / Things / Figma-panel density and calm, wearing the Lit slate skin.

### Frame and navigation (built, in `src/App.tsx` + `src/index.css`)

| Viewport | Frame | Content width |
|---|---|---|
| Wide, 1180px and up | Fixed side panel 224px: nameplate, search, tools (icon, name, live figure), save status at the foot | `min(viewport - 272px, 1120px)`; **1008px at 1280** |
| Compact, 641 to 1179px | The panel folds to a 72px rail: icon over short label; search and save become 44px icon buttons | `viewport - 120px` (521 to 1059px) |
| Phone, 640px and below | One top row (name, search, save); tools in a fixed bottom bar, 56px + safe area, all seven visible | `viewport - 32px`; **343px at 375** |

- Live figures in the tool list come from `src/lib/navStatus.ts` (read-only, from Tonight's `summarize`): warnings count on Tonight, item count, things to buy, bay kJ, spare modules, power state. They refresh 150ms after any tool saves (`useLocalStorage` fires `psh:stored`). In the rail and on phones only warnings show, as a dot on the icon.
- Search: one field, `/` or Ctrl/Cmd + K. In the rail and on phones it is an icon that opens over the page when focused.
- Save: the status block at the foot of the panel opens the one loader, now a modal `<dialog>` (loading a save rewrites several tools at once, so it earns protected focus; Escape, backdrop click and Close dismiss it; focus returns to the opener). Pages still call `openSaveLoader()`.
- No top bar and no visible page heading: the panel names the page. A page starts with its tool.
- Pages are wrapped in `.app-page` (max-width, centred). A page never sets outer margins or its own max-width.

### Breakpoints every page uses

- Phone: `@media (max-width: 640px)`.
- Two regions side by side: `@media (min-width: 960px)` (content is 840px or more). `.split` already does this.
- Three regions (Bay, Modules): `@media (min-width: 1180px)` (content is 908px or more).
- Design targets to check: 1280 x 900 (content 1008), 1000 x 800 (content 880, rail), 375 x 812 (content 343).
- Do not put `transform`, `filter` or `contain` on a page root: it re-anchors fixed and sticky children.

### Tokens (all in `:root`, `src/index.css`)

- Colour: unchanged palette, plus `--bg-side` (panel), `--floor`, `--gridline`.
- Spacing: `--s-1` 4, `--s-2` 8, `--s-3` 12, `--s-4` 16, `--s-5` 24, `--s-6` 32, `--s-7` 48. Rhythm: 16px between a page's blocks, 8 to 12px inside a group, 24px page gutter (`--gutter`).
- Type (fixed rem, Barlow): `--text-xs` 0.75 sticker, `--text-sm` 0.85 fine, `--text-md` 1 body, `--text-lg` 1.125 lead, `--text-xl` 1.375 figure, `--text-2xl` 1.75 verdict, `--text-3xl` 2.25 big number. No clamp() on new type. Pixelify stays on the nameplate and window title bars only.
- Radius: `--radius-sm` 5, `--radius` 8, `--radius-lg` 10.
- Elevation: `--shadow-win` (every window), `--shadow-pop` (popovers, dialogs, the phone action bar).
- Motion: `--dur-fast` 120ms, `--dur` 200ms, `--dur-slow` 320ms, `--ease` (exponential ease-out).
- Frame: `--side-w`, `--rail-w`, `--tabbar-h` (56px), `--gutter`, `--sticky-top` (16px), `--page`.
- Window padding: set `--win-pad` on a window to change its body padding (default 10px 12px).

### Component system (shared classes, all in `src/index.css`; markup in the comments there)

| Class | Job | Used by |
|---|---|---|
| `.win`, `.win-title`, `.win-meta`, `.win-body`, `.win-body.is-flush` | The one container | all |
| `.win.verdict` + `.verdict-say`, `.verdict-tags`, `.verdict-actions` | The one state verdict per tool; add `tone-danger / tone-warn / tone-ok / tone-info` | Tonight, Energy |
| `.split`, `.split-aside`, `.split.is-left`, `--aside` | Work area plus sticky side column, one column under 960px | Tonight, Inventory, Chemicals, Energy, Reference |
| `.stack`, `.stack.is-tight` | Vertical rhythm (16 / 8px) | all |
| `.toolbar`, `.toolbar-end` | Row of controls, wraps | Inventory, Bay, Modules, Energy, Reference |
| `.seg` | Segmented control, pick one (`button[aria-pressed]`) | Modules, Bay, Reference |
| `.chip`, `.scroll-row` | Filter chips, swipeable row | Inventory, Reference, Modules |
| `.rows`, `.row`, `.row-main`, `.row-end` | Dense list rows; `a.row` / `button.row` when the row acts | Tonight, Chemicals, Bay, Modules, Reference |
| `.stats`, `.stat` | Label over figure | Inventory, Chemicals, Modules, Energy |
| `.meter` (`--value`, tone class) | How full / how covered | Tonight, Bay, Energy |
| `.callout` + tone class | A note that must be read (full border and tint) | Chemicals, Bay, Energy |
| `.empty`, `.empty.is-dashed` | Empty state | all |
| `.field` | Label over a control | Inventory, Chemicals, Bay, Energy |
| `button.primary`, `button.quiet`, `button.danger`, `button.icon` | Lit action, text button, destructive outline, square icon button | all |
| `.sticker` + tones, `.swatch`, `.kbd`, `.label`, `.fine`, `.muted`, `.big-num`, `.price` | Small parts | all |
| `.action-bar`, `.has-action-bar` | Phone only: the page's primary action pinned above the tab bar | Chemicals, Bay, Modules |
| `.table-wrap` | Wide table scrolls in its own box | Energy, Modules, Reference |
| `details.disclosure` | Footer folds; animates open | all |
| `<Icon name>` from `src/lib/Icon.tsx` | tonight, inventory, chemicals, bay, modules, energy, reference, search, save, arrow, chevron, plus, minus, close, check | all |

### Motion

- State changes only. Colour and opacity 120ms; size and position 200 to 320ms on `--ease`. No entrance animation per section, no stagger.
- Built in the shared layer: page fade on tab switch, control colour transitions, the lit button pressing in, disclosures growing open, dialog and popover arriving, `.meter` fill easing to its value.
- Pages may add: a row tint flash when a value changes, the bay part settling after a drop, a count ticking. Each must have a `prefers-reduced-motion` path (keep colour and opacity, drop movement).

## 3. Rules for all seven page designers

1. Edit only your own `src/features/<tab>/` view files (`index.tsx`, other `.tsx` views, the `.css`). Never `src/index.css`, `src/App.tsx`, `src/lib/**`, another feature, or any calc / solver / model / simulate / projection / summary / parse / apply / data / recipes file or test. You may import and call exported functions from any feature to show figures that already exist.
2. Build from the shared classes above. If something is missing, build it inside your feature with your prefix and list it under "requests" in your report; do not fork a shared class.
3. Delete your page's own copies of what is now shared: verdict chrome, two-column grids, segmented pills, empty-state boxes, `[aria-pressed]` fills, chevron and x glyphs (use `<Icon>`; no Unicode `×`, `+`, `▸` as icons).
4. Sticky things use `top: var(--sticky-top)`. Fixed things on phones sit above `var(--tabbar-h)` (use `.action-bar`). No hard-coded 60px.
5. One teal button per tool view (DESIGN.md rule 1). Every `type="submit"` is teal by default, so secondary forms need `type="button"` handlers or a collapsed fold.
6. Open with `<h2 className="visually-hidden">Tab name</h2>`. At most one `p.page-lead`, and only if the first window does not already say what the tool answers.
7. Pages show no save file name and no "Load a newer save": the panel has it. An empty state may offer "Load my save" (default button, `openSaveLoader()`).
8. State is a sticker or a tone plus words, never colour alone. Unverified is lavender and labelled. Money stays plain numbers (DESIGN.md rules 5, 6, 13).
9. Phone at 375: no horizontal overflow, tap targets 44px, nothing hidden under the tab bar. Keyboard: visible focus on everything, a key path for every drag.
10. Text contrast 4.5:1; `--ink` on any bright fill; muted text only on slate or darker.
11. Read DESIGN.md (the full file, including "Consistency rules" and "Primitives") and `reference/craft-floor.md` before editing. Run `npx vitest run` and `npx tsc -b --noEmit` before reporting.

## 4. Page specs

Each spec: the job, what shows first, layout by region, what to remove, acceptance checks. "Fits" means visible at 1280 x 900 without scrolling.

### Tonight

**Job:** in five seconds, know whether the night is safe and what to fix first.
**First:** the verdict sentence and its one next step; beside it, the player's own bay.

Wide (`.split`, `--aside: 340px`):
- Main, top: `section.win.verdict.tone-*`. Title bar "Before tonight" (no save meta). `h3.verdict-say`, `ul.verdict-tags` (stickers from `headline()`), `.verdict-actions` with the one primary link, or "Load my save" plus its one-line hint when no save is loaded. Target height 200px or less.
- Main, below: window "Your night", `.win-body.is-flush`, `ul.rows` with four `a.row` links: Power, To buy, Inventory, Modules, in that fixed order in every state (spatial memory, as the current code notes). Each row: a sticker with the state word (for example "Runs dry", "Soon", "OK", "Buy 3", "Not checked"), `.row-main` = name in 600 plus one `.fine` line of facts, `.row-end` = the figure (700, `--text-xl`, tone colour) with its unit in `.fine`, then `<Icon name="arrow">`. The whole row is the link; its accessible name includes the action ("Check power", "Open the shopping list"). Every state the current `cards` array covers must survive as a row state with the same figures, units and wording.
- To buy row: the fine line lists up to three items with amounts ("Alcohol 500 ml, ...") and "and N more".
- Aside (sticky): window "Machine Bay", `.win-meta` `<b>66</b> kJ a night`. Body: a small picture of the active bay drawn from the stored layout (`normalizeStore`, `cellsOf` / `dims`, `partColor`): `--floor` background, `--gridline` lines, each part a block in its hue, charged parts ringed green as on the Bay. Not interactive; the whole picture is one link to `#bay`. Under it: the fed / need line with a sticker ("Short 28 kJ" / "All fed") and a `.meter`, using the same functions the Bay results use (`results`, `fedKj`). Example bay: sticker "Example" and link "Lay out your own". No bay: `.empty.is-dashed` with "Lay out your bay".

Phone: verdict, "Your night" rows, bay picture (max 280px tall).

Remove: the five stat cards, `.tonight-save` (file line and second load button), the "Save loaded" title-bar meta, the page's own verdict CSS.

Accept:
- Populated at 1280 x 900: everything fits; exactly one teal; no save file name on the page.
- Rows 56 to 64px, whole-row hit area, visible focus, tone and word agree.
- Empty (no save): verdict "Nothing planned yet. Load your save to start." with the teal "Load my save"; four rows show their next step; bay aside shows the dashed empty state.
- 375: no overflow; rows 56px or taller.

### Inventory

**Job:** "do I have it, how many, where?", then change a count fast.
**First:** the list with its find field; add and totals beside it.

Wide (`.split`, `--aside: 300px`):
- Main: one window "Items", `.win-meta` "212 items, 119 kinds". `.win-body.is-flush`:
  - `.toolbar` (12px padding): find field that grows (search icon, "Find an item"), the category `.chip` row, `.toolbar-end` "Group same items" toggle. The undo status line sits here.
  - Table: header row sticky at `top: 0` on slate; 36 to 40px rows; columns Item (name + category tag), Qty, Worth, Where. Sorting stays on the column heads.
  - Qty: the number in 700 with two quiet 28px icon buttons (`minus`, `plus`) beside it, no outlined pill; they brighten on row hover and focus. Grouped rows show the total only.
  - Expand uses `<Icon name="chevron">`; the detail row keeps its fields; Delete is `button.danger`.
- Aside (sticky): window "Add item" first (item combobox full width; Qty and the teal Add on one line; paid / worth fields only when money is tracked; the hint as `.fine`). Then window "Storage": big number, category bar, read-only legend with counts, `.stats` for Worth / Paid / Profit, the "Space limit and money" fold.
- Footer: Import / export, Edit categories (`details.disclosure`).

Phone: "Add item" as a compact window (item field; Qty + Add on one row), then Items, then Storage. Chips in `.scroll-row`. Rows are two lines (name + tag; where in `.fine`) with the count and 44px steppers at the right; 64px or less per row. Sort control stays as chips.

Remove: the full-width "Add to storage" window above the list, outlined stepper pills, the title-bar filter field, duplicate count lines.

Accept:
- Populated at 1280 x 900: 17 or more item rows fit; the find field, Add form and totals are all visible.
- Typing in the find field filters without layout jump; "Nothing matches" offers Clear.
- 375: 6 or more rows in the first screen; no overflow; steppers 44px.
- Empty: `.empty` in the list ("Storage is empty", one muted line, "Load my save" as a default button); the Add form still visible; one teal (Add).

### Chemicals

**Job:** "I want N of X: what do I buy, what do I cook, in what order?"
**First:** the recipe list and the live shopping list side by side.

Wide (`.split.is-left`, `--aside: 380px`):
- Aside (sticky): window "What to make", `.win-meta` "N on the list" plus a quiet "Clear". `.win-body.is-flush`, `ul.rows`: one row per recipe: `.swatch`, name in 600 with the ingredients in `.fine` (and "2 runs, makes 4" when on the list), unverified sticker, then at the right either a quiet `plus` icon button (not on the list) or the stepper `minus` count `plus` (on the list). Rows on the list get the raised slate tint. This one list replaces the tiles and the separate "Your list".
  Under the rows: a `.fine` link "Already have mush? Work out the alcohol" (moves focus to the calculator).
- Main: window "Shopping list", `.win-meta` `<b>3</b> to buy, <b>1</b> to make`. Groups To buy / To make / Already have as now, each row on one grid: name + need, the amount short in 700, the "have" field. "Copy shopping list" is the tool's teal button. Below it, the "How to make it" steps window when an extract is on the list.
  Nothing picked: `.empty.is-dashed` keeping the three-sticker legend.
- Full width below the split: window "Already have mush? Work out the alcohol": one band of three columns: `.field` (mush in the bottle, ml), the answer (`.big-num` ml of alcohol + `.fine` range), `.stats` (Heat with its "Destroyed above 60 C" filled danger sticker, Expect about). Then `.callout.tone-warn` for "5x the mush, not the bottle", the player-tip fold, sources in `.fine`.
- Footer: Edit recipes, How this works / sources.

Phone: What to make, Shopping list, calculator. Replace `.chem-jump` with `.action-bar` ("3 to buy, 1 to make" + "See list"); give the last block `.has-action-bar`.

Remove: `p.page-lead`, the "1." / "2." numbers in title bars, recipe tiles, the second queue list, `.chem-jump` and its hard-coded offset.

Accept:
- At 1280 x 900 tapping a recipe updates the shopping list with no scroll; both windows top-aligned; all eight recipes fit in the aside.
- A recipe appears once on screen as a control. Stepper buttons 28px desktop, 44px phone.
- One teal when the list has items (Copy shopping list); none when it is empty.
- 375: action bar sits 8px above the tab bar and covers nothing at the end of the page.

### Machine Bay

**Job:** arrange the bay for the most kJ and see where each kJ comes from.
**First:** the whole grid, its kJ total, and Auto-arrange. This is the signature screen: it must fit one viewport.

Wide (1180px and up), three regions in one row, top-aligned (grid `208px minmax(0, 1fr) 288px`, gap 16px):
- Left, window "Parts" (sticky, its body scrolls: `max-height: calc(100dvh - 2 * var(--gutter))`): find field on top; groups stacked with `.label` heads; tiles in two columns. Tap to add, drag to place, as now.
- Centre, window with the bay name: `.win-meta` `<b>66</b> kJ per night`. A `.toolbar` under the title bar: bay size select, Undo (`button.quiet`, when available), `.toolbar-end`: "Search longer" checkbox and the teal "Auto-arrange" (Stop while running). The board sits on `--floor`, centred; cell size = the largest that fits both the column width and `100dvh - 230px` for the bay's rows, clamped 22 to 52px (view code only; do not touch the solver). Under the board: the selection strip (name, size, Turn, Remove), the status line, and the key as one `.fine` row.
  Proposal: a `.callout.tone-ok` between toolbar and board: "Found 70 kJ (yours: 66)" with the teal "Apply" and "Keep mine"; Auto-arrange drops to a default button while it shows.
- Right, window "Where your kJ comes from" (sticky): total, fed / need sticker + `.meter`, the charged list as dense 36px `button.row`s (pips, `.swatch`, name, `+kJ`), "Could do more", "Changes worth making".
- Example bay: a `.callout` above the row with "Start empty" and "Keep it".
- Footer: Custom item, Reset / example, How this works.

Compact (641 to 1179): Parts becomes the horizontal tray above the board (as today); results beside the board from 960px, under it below that.

Phone: bay window first (toolbar: size select only), board full width, selection strip, then the parts tray as a horizontal scroller, then results. `.action-bar`: "66 kJ a night" at the left, teal "Auto-arrange" at the right (Stop while running; Apply / Keep mine during a proposal).

Remove: `.bay-win / .bay-wt / .bay-wb` (use `.win / .win-title / .win-body`), the full-width Parts bench above everything on wide screens, dead margins either side of the board.

Accept:
- Populated at 1280 x 900: the full 11 x 14 grid, the kJ total, Auto-arrange and the first 10 result rows all fit; cells 38px or larger.
- Drag from Parts to the board, tap to add, arrow keys, R and Del all still work; the proposal flow is unchanged.
- 375: board starts within the first 200px; no overflow; action bar present; palette tiles 44px or taller.
- One teal at any time (Auto-arrange, or Apply during a proposal).

### Modules

**Job:** "where should my modules go to hit my targets?", for one machine or the whole shop.
**First:** the mode switch, then the answer for that mode.

Top of page: `.toolbar` with `.seg` "One machine | Whole shop"; in Whole shop, `.toolbar-end` holds the teal "Plan my shop".

One machine, wide (1180px and up), grid `208px minmax(0, 1fr) 380px`:
- Left, window "Machines" (sticky), `.rows` of `button.row[aria-pressed]`: `.swatch`, name, modules owned at `.row-end`.
- Centre: window "Your modules" (spares from the save, the add tray as compact tiles, the owned list with `minus` / `plus` / `close` icon buttons and the shape / strength / traits editor using `.seg` and `.chip`); below it, window "What you need on the <machine>" (targets with `.meter` bars).
- Right (sticky), window "Best layout": Goal `.seg` (Performance / Efficiency / Quality, coloured with `--chip`), Bay size `.seg`, the layout grid, totals as `.stats`, notes, the "How this is worked out" fold.
- 960 to 1179: machines become a `.scroll-row` of chips on top; two columns (modules | layout). Phone: chips, Your modules, Best layout, What you need.

Whole shop: one window, a ranked list. A `.label` header row (Machine / What to do / Goal / Share). Per machine:
- Line 1: rank number, name in 600 with "4 modules" in `.fine`, `.seg` "Plan | Keep as is | Empty it", two quiet `button.icon`s to move up / down (`chevron`, rotated for up).
- Line 2, only when Plan: Goal `.seg` and Share `.seg` ("Share | Max it | Up to [n] %").
- After planning: that machine's result (totals, modules in, modules out) under its row on a raised slate tint.
- The three-line explainer becomes a "How sharing works" fold beside the button.
- Phone: each `.seg` full width under a `.label`; `.action-bar` with "Plan my shop".
- Footer: Module guide (`details.disclosure`, table in `.table-wrap`).

Remove: `p.page-lead`, the `.mod-seg` pill groups, the two rows of machine chips on wide screens, per-row repeated pills.

Accept:
- Whole shop at 1280 x 900 with 7 machines before planning: all 7 fit; a Plan row is 88px or less, a Keep / Empty row 48px or less; at most three control groups per row.
- One machine at 1280 x 900: machine list, the add tray and the layout grid with its totals all fit.
- One teal per view ("Plan my shop" in Whole shop; none in One machine unless it offers the shop plan).
- 375: no overflow; segmented buttons 40px or taller; reorder buttons 44px.

### Energy

**Job:** "will my batteries last the night, which runs dry first, when does the generator stop?"
**First:** the verdict, then machines worst first.

Wide (`.split`, `--aside: 320px`):
- Main, top: `section.win.verdict.tone-*`: `h3.verdict-say` (aria-live as now), `ul.verdict-tags` (the tally stickers), `.verdict-actions` ("Use my bay" teal + its hint in `.fine`; or "Set power use for X"). 180px or less.
- Main: window "Power monitor", `.win-meta` "7 machines, worst first". A `.toolbar`: add-a-machine select, "Use my bay again", "Edit all numbers" toggle, undo status. Machine rows keep the tone-bordered status row, on fixed columns: figure (nights, `.big-num`) 72px | swatch, name, sticker | battery pips | detail in `.fine` | edit and remove as quiet `button.icon`s. 64px or less closed; the edit fieldset opens under the row.
- Main: window "Night by night" (controls in a `.toolbar`, table in `.table-wrap`).
- Aside (sticky): window "Store generator": integrity `.field` beside the `.big-num`, the bar with its 25 mark, the two facts as `.stats` (Stops powering the store / Explodes), the hint in `.fine`, the "Generator settings" fold.
- Footer: How this works / sources.

Phone: verdict, monitor, generator, night by night.

Remove: `.energy-verdict` chrome (use `.verdict`), the page's own grid and sticky offset (use `.split`), hand-drawn icon buttons (use `<Icon>`).

Accept:
- 7 machines at 1280 x 900: verdict plus all 7 rows fit; the generator stays in view while the list scrolls.
- Empty: verdict offers "Use my bay" (or "Lay out my Machine Bay"); the monitor shows `.empty.is-dashed` with the add select. One teal.
- A machine with no draw never reads as fine: it keeps "Set power use" and the info tone.
- 375: rows wrap to two lines without overflow; icon buttons 44px.

### Reference

**Job:** "what does X cost, how big is it, how much power, where do I get it?" Look up and compare, fast.
**First:** the find field and a table you can scan; the chosen entry's full card beside it.

Wide (`.split`, `--aside: 380px`):
- Above the split: the finder: large find field (kept sticky with `top: var(--sticky-top)`), category `.chip`s in one `.scroll-row`, the count line. No window chrome needed beyond one `.win`.
- Main: window "Entries", `.win-body.is-flush`: a table grouped by category. Group header rows carry the category `.swatch`, name and count in `.label` style. Entry rows 40px: Name (swatch + name, unverified sticker if any value is), Footprint (the cell drawing + "3 x 3"), Cost, Power / night (green figure as now). The row is a button; the selected row takes the raised slate fill and `aria-current="true"`. Up / Down move the selection when focus is in the table.
- Aside (sticky, `max-height: calc(100dvh - 2 * var(--gutter))`, own scroll): the selected entry as the existing card: title bar with swatch and name, description, stats, "Does", "Notes and corrections", where to get, sources. The first visible entry is selected by default; a search that leaves one hit selects it; `#reference?q=` from the app search selects the top hit.
- The "guides on the Chemicals tab" block stays above the table when the search matches it.
- Footer: How this works / sources.

Compact and phone (under 960px): no aside. Rows are 48px or taller and open their card inline beneath (one open at a time). Columns on phone: Name, then Cost and Power in `.fine` under it; footprint drawing at the right.

Remove: `p.page-lead`, the 3-column card grid, per-card repeated title bars in the list.

Accept:
- "All" at 1280 x 900: 14 or more entry rows fit beside one full detail card; the page is 2,400px or shorter (was 6,390).
- Footprint, cost and power line up in columns across rows.
- Corrections, undo, unverified and "sourced value" marks all still work in the detail card.
- Arriving from the app search shows that entry selected and in view.
- 375: no overflow; inline card readable; chips scroll in one row.

## 5. Rounds

- Round 1 (this one): audit, plan, shared layer (frame, tokens, primitives, motion, save dialog, search, live tool list), DESIGN.md.
- Round 2: seven page designers implement section 4 in parallel.
- Round 3: lead re-shoots everything, scores against the acceptance checks, fixes cross-page drift, folds repeated page-local pieces into the shared layer.
- Round 4: polish (states, focus order, motion review, contrast sweep, 320px and 200% zoom).
