# Redesign plan: Probably Stolen Helper

Lead: design director pass, round 2 of up to 4 (Dec 2026). Mode: Operate. Identity kept: "Lit slate" (DESIGN.md).
This plan supersedes the surface brief's FIRST VIEWPORT line ("compact header over tabs"): the app has a side panel.
Direction was inferred from the user's brief ("big changes welcome, iterate to top 5%"); no decision probe was run.
The judge returned no score for round 1, so this round's brief is the lead's own reshoot.

## 1. Where it stands (lead's reshoot, round 2)

Shots: every tab, populated and empty, at 1280 x 900, 1000 x 800 and 375 x 812, first screen and full page
(`scratchpad/fable/<seed>-<tab>/r3-lead`, `r3-full`, `r3-final`). The blank `--full` shots reported last round did not reproduce.
In a `--full` phone shot the bottom tab bar lands mid-page: that is the capture, not a bug.

All seven pages are built on the round 1 plan: side panel, one-screen workbenches, rows instead of cards.
Before the redesign the app scored about 28/40 on the heuristics. The lead's estimate now, not a judge's score:

| Tab | Now | What holds it back |
|---|---|---|
| Tonight | 34 | The verdict says "No warnings yet" and never mentions that the bay feeds 46 of 74 kJ; the bay picture uses other colours than the Bay |
| Inventory | 36 | Its own find field, stepper and undo line; wide screens stretch the Qty column away from the name |
| Chemicals | 36 | Page-local stepper, folds and flash; boxed plus buttons are heavy on a phone |
| Machine Bay | 37 | Toolbar wraps at 1000px; three stacked footer strips with a dead band; its own find field |
| Modules | 32 | Whole shop is still a wall: 21 control groups for 7 machines, 300px a machine on a phone; the answer is far down on a phone |
| Energy | 36 | Small red text at 4.1:1; page-local facts, fold and undo line |
| Reference | 35 | Three-letter stubs in table cells ("4 x 4 (ite..."); its own find field |
| Frame | 35 | Title bars in all caps were misread (below); three find fields, three steppers, five fold styles across pages |

Two defects the lead found that no page report mentioned:

- **Title bars misread.** Pixelify's capital C closes into an O, so all-caps title bars read "MAOHINE BAY", "ALOOHOL",
  "WHERE YOUR KJ OOMES FROM" (and "KJ" is not a unit). Fixed in the shared layer: title bars are shown as typed, in
  sentence case, 1rem / 600. A capital C at the start of a word still reads soft ("Dream Cap"); it is the font.
- **Full-page captures cut the side panel off** at the first screen. Fixed: the page paints the panel's column too.

Kept as strengths: verdict sentences, stickers that say the state, the bay grid, Auto-arrange's propose and apply,
sourced and unverified marks, undo everywhere, live figures in the tool list.

## 2. Direction (unchanged)

**The Machine Bay's control desk.** A fixed side panel holds the name, search, the seven tools with live figures from
the player's own save, and the save status. The page beside it is a workbench: the answer and the working surface fit
one screen at 1280 x 900, lists are dense rows, inputs sit beside their results, everything else folds away.
Craft target: Linear / Things / Figma-panel density and calm, wearing the Lit slate skin.

This pass adds one idea to it: **one of each small part.** A find field, a stepper, a fold, an undo line and a part
colour look and behave the same on every tab. The page designers' pass that follows this plan is adoption plus the
per-tab changes in section 6.

### Frame and navigation (`src/App.tsx` + `src/index.css`)

| Viewport | Frame | Content width |
|---|---|---|
| Wide, 1180px and up | Fixed side panel 224px: nameplate, search, tools (icon, name, live figure), key hint, save status at the foot | `min(viewport - 272px, 1120px)`; **1008px at 1280** |
| Compact, 641 to 1179px | The panel folds to a 72px rail: icon over short label; search and save are 44px icon buttons | `viewport - 120px` |
| Phone, 640px and below | One top row (name, search, save); tools in a fixed bottom bar, 56px + safe area, all seven visible | `viewport - 32px`; **343px at 375** |

- Live figures come from `src/lib/navStatus.ts` (read-only). In the rail and on phones only warnings show, as a dot.
- Search: `/` or Ctrl/Cmd + K. **New:** `1` to `7` open a tool from anywhere outside a field (hint under the tool list
  on the wide panel). Pages must not bind digit keys.
- **New:** a "Skip to <tool>" link is the first Tab stop; the browser tab is titled "<Tool> · Probably Stolen Helper".
- Save: the status block opens the one loader, a modal `<dialog>`. Pages call `openSaveLoader()`.
- No top bar, no visible page heading. Pages render inside `.app-page` and never set outer margins or a max-width.

### Breakpoints every page uses

- Phone: `@media (max-width: 640px)`. Two regions: `@media (min-width: 960px)` (`.split`). Three regions (Bay, Modules): `@media (min-width: 1180px)`.
- Check at 1280 x 900 (content 1008), 1000 x 800 (content 880, rail), 375 x 812 (content 343).
- Never put `transform`, `filter` or `contain` on a page root.

### Tokens (`:root`, `src/index.css`)

- Colour: the palette, plus `--bg-side`, `--floor`, `--gridline`. **New:** `--danger-text` (#ff9c94) for red text under 14px on a tinted or raised row.
- Spacing `--s-1` to `--s-7` (4, 8, 12, 16, 24, 32, 48). 16px between a page's blocks, 8 to 12px inside a group.
- Type `--text-xs` 0.75, `-sm` 0.85, `-md` 1, `-lg` 1.125, `-xl` 1.375, `-2xl` 1.75, `-3xl` 2.25. No clamp().
- Radius `--radius-sm` 5, `--radius` 8, `--radius-lg` 10. Elevation `--shadow-win`, `--shadow-pop`.
- Motion `--dur-fast` 120ms, `--dur` 200ms, `--dur-slow` 320ms, `--ease`.
- Frame `--side-w`, `--rail-w`, `--tabbar-h` 56px, `--gutter`, `--sticky-top` 16px, `--page`. **New:** `--action-bar-h` 52px.

### Component system (all in `src/index.css`, markup in the comments there)

Round 1 classes, unchanged: `.win` family, `.win.verdict`, `.split`, `.stack`, `.toolbar`, `.seg`, `.chip`, `.scroll-row`,
`.rows` / `.row`, `.stats`, `.meter`, `.callout`, `.empty`, `.field`, button variants, `.sticker`, `.swatch`, `.kbd`,
`.label`, `.fine`, `.action-bar`, `.table-wrap`, `details.disclosure`, `<Icon>`.

**New in round 2 (all opt-in; nothing a page uses today changed shape):**

| Class or function | Job | Replaces (delete the page copy) |
|---|---|---|
| `label.find` | "Filter what is on this page" field: icon, search input, clear button. 36px, 44px on phones | `.inv-find`, `.bay-find`, `.ref-search` |
| `.stepper` (+ `.is-boxed`) | minus, count, plus. 28px buttons, 44px on phones. Quiet in long lists; boxed when it is the row's one control | `.inv-step`, `.chem-stepper`, `.mod-stepper` |
| `details.fold` | A fold inside a window, with a drawn chevron | browser-marker `<details>` in windows, `.chem-tip`, `.chem-step-why`, the Bay's "Custom item" chevron icon |
| `p.undo-line` + `button.link` | "Removed X. Undo": mounted empty, announced, Undo takes focus | `.chem-undo`, `.energy-undo`, Inventory's undo note |
| `button.link` | A button that reads as a link (in-page jumps) | `.chem-link` |
| `.flash` | A value that just changed (colour only) | `.chem-flash`, the shop's moved-row flash |
| `dl.facts` | Label and value pairs in a side column | `.energy-gen-facts` |
| `.icon-plate`, `.fig`, `.row.is-flagged` | Icon at the head of a link row; figure with its unit; a row the verdict is about | `.tonight-icon`, `.tonight-fig`, Tonight's row wash |
| `mark` (global) | The matched part of a name while finding | `.inv-name mark` |
| `.sticker.is-wrap` | A long sticker may wrap in a narrow column | Chemicals' phone grids for step rows |
| `var(--action-bar-h)` | The phone action bar's height | Chemicals' hard-coded 130px observer margin: use `calc(var(--tabbar-h) + var(--action-bar-h) + 24px)` |
| `colorOfPart(item)` from `src/lib/partColor.ts` | One colour per bay part everywhere (matches save ids to the catalog by name) | the Bay's local `catalogIdOf` / `colorOf`; Tonight's `partColor(it.catalogId)` |
| `.table-wrap:focus-visible` | Inset ring when a wide table is scrolled from the keyboard | give wide ones `tabIndex={0} role="region" aria-label` |

Changed for everyone, no page work needed: title bars in sentence case; quiet buttons and fine print in a title bar take
the bar's text colour (4.5:1); the verdict body is 12px shorter; inner panes get thin scrollbars; `.has-action-bar`
reads the token.

### Motion

- State changes only. Colour and opacity 120ms; size and position 200 to 320ms on `--ease`. No entrance per section.
- Shared: page fade on tab switch, control colours, the lit button pressing in, disclosures and folds, dialog and
  popover arriving, `.meter` easing, `.flash` on a changed value.
- Pages may add the bay part settling after a drop and a count ticking, each with a reduced-motion path.

## 3. Rulings on round 1 requests

| Request | Ruling |
|---|---|
| Tonight: Power row is 75px (113px phone) with a generator set | **Change.** One fine line in the row. The generator fact becomes a second sticker beside the state sticker ("Store off in 3 nights"). Target 64px, 88px on phones |
| Tonight: verdict 220px against 200px | **Accepted as built**, new target 220px. Shared padding trimmed |
| Tonight: verdict and bay disagree | **Display fix, no logic change.** `summary.ts` stays. They do not contradict: a short bay drains batteries over nights, and "Check power" is how the player learns when. The verdict's tag list gains the bay's figures as a neutral fact (section 6). The side panel's count stays as tested |
| Tonight: shortfall list belongs in `bay/results.ts` | **Declined.** That file is logic with tests; the list stays derived in the view |
| Tonight: promote icon plate, row figure, arrow, bay picture | **Promoted:** `.icon-plate`, `.fig`, `.row.is-flagged`. The arrow is `<Icon name="arrow">`. The picture stays in Tonight (one user) |
| Inventory: `--full` shots blank | **Not reproduced**; `--full` works on every tab. The side panel being cut off at the first screen in those shots is fixed |
| Inventory: `.kbd` variant for title bars | **Declined**: `.kbd` works there as is |
| Inventory: promote the match highlight | **Promoted:** global `mark` |
| Inventory: "by place" breakdown | **Accepted** (section 6): it answers "where?" from the player's own data |
| Inventory: Qty far from the name above 1500px | **Change** in the page's column template (section 6) |
| Chemicals: stickers never wrap | **Added** `.sticker.is-wrap` |
| Chemicals: quiet button on a title bar is 4.4:1 | **Fixed** in the shared layer |
| Chemicals: shared in-window fold | **Added** `details.fold` |
| Chemicals: token for the action bar height | **Added** `--action-bar-h` |
| Chemicals: shared stepper, flash, link button, undo line | **Added** all four |
| Energy: verdict 241px against 180px | **Accepted**, new target 240px. No inline variant: one verdict shape on every tab |
| Energy: inset label and value rows | **Added** `dl.facts` |
| Energy: small red text at 4.1:1 on tinted rows | **Added** `--danger-text`; use it for red text under 14px on a tinted or raised row |
| Energy: focusable `.table-wrap` | **Adopted** as the convention, with a shared focus ring |
| Energy: screenshot harness `_energy-state.html` | **Keep** for round 3; delete before the last round |
| Energy: "no draw set" against "Set power use" | **Keep both.** The sentence is tested text; the sticker "Draw unknown" matches it and the button names the action |

## 4. Rules for all seven page designers

1. Edit only your own `src/features/<tab>/` view files (`index.tsx`, other `.tsx` views, the `.css`). Never `src/index.css`, `src/App.tsx`, `src/lib/**`, another feature, or any calc / solver / model / simulate / projection / summary / parse / apply / data / recipes file or test. You may import and call exported functions from any feature and from `src/lib` to show figures that already exist.
2. **Adopt first.** For every row of the "New in round 2" table that names your page, switch to the shared class and delete your copy. Your CSS file should get shorter this round.
3. Build from the shared classes. If something is missing, build it under your prefix and list it under "requests".
4. Window titles are written in sentence case and shown as typed ("Where your kJ comes from"). Never all caps; units as written (kJ, ml).
5. Sticky things use `top: var(--sticky-top)`. Fixed things on phones sit above `var(--tabbar-h)` (use `.action-bar`). No hard-coded copies of the frame's sizes.
6. One teal button per tool view (DESIGN.md rule 1). Every `type="submit"` is teal by default.
7. Open with `<h2 className="visually-hidden">Tab name</h2>`. At most one `p.page-lead`.
8. No save file name and no "Load a newer save" on a page. An empty state may offer "Load my save" (default button, `openSaveLoader()`).
9. State is a sticker or a tone plus words. Unverified is lavender and labelled. Money stays plain numbers.
10. Keys: do not bind `1` to `7`, `/` or Ctrl/Cmd + K. Every drag has a key path. Focus is visible everywhere.
11. Phone at 375: no horizontal overflow, 44px targets, nothing under the tab bar.
12. Contrast 4.5:1; `--ink` on bright fills; `--danger-text` for small red text on tinted rows.
13. Bay parts are coloured with `colorOfPart(item)` wherever they are drawn.
14. Read DESIGN.md in full and `reference/craft-floor.md` before editing. Run `npx vitest run` and `npx tsc -b --noEmit` before reporting. Shoot first screen and `--full` at 1280 x 900 and 375 x 812, plus 1000 x 800.

## 5. What "done" means for a tab

- Its section 6 checks pass, measured in the browser.
- No page-local copy of a shared part remains.
- First screen at 1280 x 900 shows the answer and the working surface; nothing is cut mid-row by the fold on a phone's first screen where a row boundary could fall instead.
- Empty and populated both read as finished; every empty state names the next step.

## 6. Page specs

Each spec: the job, what is built, what changes this round, the checks. "Fits" means visible at 1280 x 900 without scrolling.

### Tonight

**Job:** in five seconds, know whether the night is safe and what to fix first.
**Built:** `.split` (`--aside: 340px`): verdict, "Your night" (four link rows: Power, To buy, Inventory, Modules, fixed order), aside with the bay picture, fed / need line, the three machines furthest short, key. Phone: verdict, rows, bay.

**Change:**
1. **Bay colours.** Draw parts with `colorOfPart(it)`. Today the picture shows PowerBlocs blue and cells tan; the Bay shows them teal and orange.
2. **The verdict names the bay's figures.** When the aside's own figures say the bay is short, append one sticker to `ul.verdict-tags`: "Bay feeds 46 of 74 kJ" (`tone-info`, outlined: a fact, not a warning), from the same `results()` / `fedKj` call the aside makes. It gives "Check power" its reason without contradicting "No warnings yet". The sentence and `summary.ts` are untouched. No sticker for an example bay or a bay that meets its need.
3. **Power row is one height.** One `.fine` line. With a generator set, its fact is a second sticker after the state sticker. On a phone the stickers wrap under the name.
4. **Adopt** `.icon-plate`, `.fig`, `.row.is-flagged tone-*`; delete `.tonight-icon`, `.tonight-fig` and the wash rule.
5. **Shortfall list is a link list.** Each short machine is a row of the aside's list with its `.swatch` in `colorOfPart`; keep the hover dim. "and 3 more" links to `#bay`.

**Accept:**
- Populated at 1280 x 900: everything fits; exactly one teal; no save file name.
- The same part has the same colour on Tonight and on the Bay.
- Bay short: the verdict tags and the aside show the same two numbers (fed and need).
- Rows 56 to 64px at 1280 (Power included, generator set), 88px or less at 375; whole-row hit area; visible focus.
- Verdict 220px or less at 1280.
- Empty: "Nothing planned yet. Load your save to start." with the teal "Load my save"; four rows show their next step; dashed bay empty state.

### Inventory

**Job:** "do I have it, how many, where?", then change a count fast.
**Built:** `.split` (`--aside: 300px`): "Items" window (find, chips, sortable table that scrolls inside itself, quiet steppers, expanding rows), aside "Add item" and "Storage". Phone: Add, Items, Storage.

**Change:**
1. **Adopt** `label.find`, `.stepper`, `p.undo-line` + `button.link`, `details.fold` ("Space limit and money"), global `mark`.
2. **Columns hold together on wide screens.** Table template: Item `minmax(220px, 2fr)`, Qty 112px, Worth 88px, Where `minmax(160px, 1.5fr)`. Qty never sits more than 2fr from the name; Where takes the slack.
3. **Places.** In "Storage", under the category legend, a `.label` "Places" and up to five `button.row`s (36px): place name, item count at `.row-end`, most items first, then "and N more" as `.fine`. Pressing one fills the find field with that place (the find already matches places) and moves focus to the list; pressing it again, or Clear, empties it. Counts come from the items already loaded. Hidden when fewer than two places.
4. The undo line sits at the foot of the list (as built).

**Accept:**
- Populated at 1280 x 900: 17 or more rows, the find field, the Add form, totals and Places all visible; no page scroll; Add is the only teal.
- At 1600 x 1000 the Qty column starts within 480px of the row's left edge.
- Find filters without a layout jump; "Nothing matches" offers Clear and Add.
- 375: 6 or more rows in the first screen; no overflow; steppers 44px.
- Empty: "Storage is empty", one muted line, "Load my save" as a default button; Add form visible.
- `inventory.css` no longer defines a find field, a stepper or a mark.

### Chemicals

**Job:** "I want N of X: what do I buy, what do I cook, in what order?"
**Built:** `.split.is-left` (`--aside: 380px`): "What to make" (one row per recipe with a stepper), "Shopping list" (To buy / To make / Already have, with why each is needed), "How to make" steps, the alcohol calculator band, footer folds. Phone action bar.

**Change:**
1. **Adopt** `.stepper.is-boxed` (on the list), `button.icon.quiet` for the lone plus (not on the list: no box), `details.fold` (player tip, each step's "Why"), `button.link`, `p.undo-line`, `.flash`, `.sticker.is-wrap`, `--action-bar-h`.
2. **Phone rows are lighter.** The lone plus has no box (its 44px hit area stays); the stepper appears boxed only once the recipe is on the list. A one-line recipe row is 56px or less on a phone.
3. **Empty shopping list is shorter.** The dashed empty box is as tall as its content plus 32px padding, not the height of the recipe list; the calculator rises into the first screen.

**Accept:**
- At 1280 x 900 tapping a recipe updates the shopping list with no scroll; both windows top-aligned; all eight recipes fit.
- Empty at 1280 x 900: the calculator's answer ("500 ml of alcohol") is fully visible.
- One teal when the list has items (Copy shopping list); none when empty.
- 375: action bar 8px above the tab bar, covering nothing at the end of the page; no overlapping stickers.
- `chemicals.css` no longer defines a stepper, a link button, a flash or fold chevrons.

### Machine Bay

**Job:** arrange the bay for the most kJ and see where each kJ comes from.
**Built:** three regions at 1180px and up (`208px minmax(0, 1fr) 288px`): Parts (find, grouped tiles, own scroll), the bay window (toolbar, board at 42px cells, status, key), "Where your kJ comes from" (total, fed / need, charged list, improvements). Rail: same three regions, tighter. Phone: board first, action bar with Auto-arrange. The whole 11 x 14 grid, the total, Auto-arrange and 13 result rows fit at 1280 x 900.

**Change:**
1. **Adopt** `label.find`, `details.fold` ("Custom item"), `colorOfPart` (delete the local `catalogIdOf` / `colorOf`).
2. **One toolbar row at every width.** At 1000px the toolbar wraps to two rows. Under 1180px drop the word "Size" from the select's face (keep it as the `aria-label`) and shorten "Search longer" to a checkbox labelled "Longer" with the full words in `title` and `aria-label`.
3. **One footer strip.** Today: a status block (count, key hints), a dead band, "Tap a part to add it", then the key. Make it two lines with no band: line 1 = count and free cells at the left, the selection's actions or the key hints at the right; line 2 = the key as one `.fine` row. "Tap a part to add it, or drag it onto the bay" moves to the Parts window as its `.fine` first line under the find field.
4. **Result rows never wrap.** A long name ("Old Hydroponic System") truncates with an ellipsis and keeps the full name in `title`; every row is 36px.

**Accept:**
- Populated at 1280 x 900: full grid, kJ total, Auto-arrange, 13 result rows; cells 40px or larger; no dead band under the board.
- 1000 x 800: toolbar is one row; full grid visible; cells 28px or larger.
- Drag, tap to add, arrows, R, Del and the proposal flow all unchanged.
- 375: board starts within the first 200px; action bar present; palette tiles 44px or taller.
- One teal at any time (Auto-arrange, or Apply during a proposal).

### Modules

**Job:** "where should my modules go to hit my targets?", for one machine or the whole shop.
**Built:** `.seg` "One machine | Whole shop". One machine: machines list, "Your modules", "Best layout", "What you need". Whole shop: a ranked list, each machine two lines of segmented controls.

**Change, Whole shop (the biggest change this round):**
1. **Rows are summaries; controls open on demand.** A closed row is one 48px line:
   rank number, name in 600 with "4 modules" in `.fine`, then the current settings as text: "Plan" / "Keep as is" / "Empty it"; when Plan, a goal `.swatch` and word and the share word ("Quality, shares" / "Quality, max" / "Quality, up to 60%"); then the two rank `button.icon.quiet`s, then a `chevron`.
   The name-and-summary part is one `button.row` with `aria-expanded`; the rank buttons are siblings, not inside it.
2. **Open row:** under the line, on raised slate, three `.field`s in one row: What to do `.seg`, Goal `.seg` (only when Plan), Share `.seg` with its % input (only when Plan). Any number of rows may be open.
3. **"Edit all" toggle** in the page toolbar (`button[aria-pressed]`, the same idea as Energy's "Edit all numbers") opens or closes every row.
4. A changed setting updates the summary text with `.flash`. Results after planning sit under each row as now.
5. Phone: closed rows are two lines (name; summary) at 64px or less; open rows stack the three fields full width.

**Change, One machine:**
6. **Adopt** `.stepper`, `details.fold` ("How this is worked out").
7. **Phone order:** machine chips, **Best layout** (the answer), Your modules, What you need. With nothing in the machine, Best layout shows its empty state and a `button.link` "Add modules" that scrolls to Your modules.
8. The in-machine list's "Use it anyway" stays a default button; the left-out note is `.fine`.

**Accept:**
- Whole shop at 1280 x 900, 7 machines, before planning: all 7 rows fit in 400px or less; at most 3 control groups visible with one row open; 21 with "Edit all" on.
- Whole shop at 375: 7 closed rows fit in the first screen above the action bar.
- Every setting is readable without opening a row; the tone of the goal is shown by swatch plus word.
- One machine at 1280 x 900: machine list, add tray and layout grid with totals all fit.
- One machine at 375: the layout grid starts within the first 400px.
- One teal per view ("Plan my shop" in Whole shop).
- 375: no overflow; segmented buttons 40px or taller; rank buttons 44px.

### Energy

**Job:** "will my batteries last the night, which runs dry first, when does the generator stop?"
**Built:** `.split` (`--aside: 320px`): verdict, "Power monitor" (toolbar, tone-bordered status rows worst first, inline edit), "Night by night" band table, aside "Store generator". All 8 rows fit at 1280 x 900.

**Change:**
1. **Adopt** `dl.facts` (the generator's two answers), `details.fold` ("Generator settings"), `p.undo-line` + `button.link`, `--danger-text` for red text under 14px on tinted rows and in the night table ("runs dry", "store off", "exploded").
2. **Remove sits apart from open.** Today the remove `close` button is 6px from the row's chevron. Keep both, put 8px between and give remove the `button.icon.quiet` look with a red hover (`.danger` colours on hover only). Undo already covers a slip.
3. **Phone verdict button.** "Set power use for Old Hydroponic System" wraps to two lines. On phones the button reads "Set power use" and the machine is named in the `.fine` line beside it.

**Accept:**
- 8 machines at 1280 x 900: verdict (240px or less) plus all 8 rows fit; the generator stays in view while the list scrolls.
- Every red text under 14px measures 4.5:1 or more on its row.
- Empty: verdict offers "Use my bay" (or "Lay out my Machine Bay"); the monitor shows the dashed empty state with the add select. One teal.
- A machine with no draw never reads as fine.
- 375: rows two lines, no overflow; icon buttons 44px; the verdict button is one line.

### Reference

**Job:** "what does X cost, how big is it, how much power, where do I get it?" Look up and compare, fast.
**Built:** `.split` (`--aside: clamp(300px, 31%, 380px)`): "Entries" window (find, category `.seg` with counts, grouped sortable table, 40px rows, footprint drawings), sticky detail card for the selected entry with corrections. Phone: rows open their card inline. 17 rows fit beside the card; the page is 2,312px.

**Change:**
1. **Adopt** `label.find` (keep the placeholder "Try PowerBloc or 3 x 3").
2. **No stubs in cells.** Footprint and Cost cells show the figure only ("4 x 4", "1,200 Credits", plus "each" where it applies). Their qualifiers ("(item ...)", "(Joe Wild ...)", "base ...") live in the detail card, which already has them. The Power column may still truncate prose with an ellipsis when prose is the whole value, never after a figure: a figure's qualifier ("per smelt") shows whole or not at all.
3. **Inventory mark has words.** The small box icon and number beside a name ("PowerBloc, 8") gets `title` and screen-reader text "8 in your inventory".
4. **Detail card foot.** The arrow-key hint uses `.kbd` with the words "Up" and "Down" read out; hide the hint on touch (`@media (pointer: coarse)`).

**Accept:**
- "All" at 1280 x 900: 16 or more rows beside one full card; no cell ends in a cut word of fewer than 6 letters; figures line up in columns.
- Corrections, undo, unverified and "sourced value" marks all still work.
- Arriving from the app search shows that entry selected and in view.
- 375: no overflow; inline card readable; categories scroll in one row.
- `reference.css` no longer defines a find field.

## 7. Rounds

- Round 1: audit, plan, shared layer (frame, tokens, primitives, motion, save dialog, search, live tool list). Pages built on it.
- Round 2, lead (this pass): reshoot, rulings, title-bar legibility fix, promoted small parts, skip link and number keys, this plan.
- Round 2, designers (now, in parallel): adopt the shared parts and make the section 6 changes.
- Next lead pass: reshoot, score against the checks, fix drift, fold any new page-local pieces into the shared layer.
- Last round: polish (focus order, motion review, contrast sweep, 320px and 200% zoom); delete the screenshot harnesses.
