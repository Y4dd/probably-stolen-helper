# Redesign plan: Probably Stolen Helper

Lead: design director, **round 3 of up to 4** (the lead's third pass), Dec 2026. Mode: Operate. Identity kept: "Lit slate" (DESIGN.md).
The user asked for big changes and a top-5% result. The independent judge scored the last build **29/40 (70th percentile)**:
Tonight 29, Inventory 27, Chemicals 28, Machine Bay 31, Modules 28, Energy 26, Reference 30.
Seven designers build section 6 in parallel, one tab each, without talking to each other. Every judge fix is ruled on in section 3.

## 1. Where it stands

Last round made each tab answer first. The judge's verdict is now about **the app disagreeing with itself**, not about any one page:

- **Two kJ stories.** The nav and Tonight's bay card say "66 kJ a night"; Tonight's verdict and the Bay's results say "46 of 74".
  Both are right: the bay makes 66 kJ, 46 of it reaches machines (capped at what each draws) and 20 charges cells. No screen says so.
- **Two names for one machine.** The Bay says "Water Purifier 1/2/3"; Energy lists "Water Purifier" three times.
- **Two looks for one action.** "How sharing works" is a bare chevron on the backdrop; "Module guide" is a slate bar. Rows end in
  "+ Add" on desktop and "+" on phones; steppers on some Inventory rows, a chevron on others.
- **Two weights for one first step.** "Load my save" is teal on Tonight and an outline on Inventory and Modules.
- **Broken captures.** Inventory's list scrolls inside a viewport-high box and comes out seamed in the 1280 full-page capture the
  judge reads (reproduced: `scratchpad/opus/r4-full-inventory/full`). The same list scrolling with the page captures clean at 375
  (`r4-full-inventory/b1`). Reference's split captures clean at 1280 (`r4-full-reference/b3`) and repeats only at 1000 x 800 (`a1`).

The direction for this round: **one story, one name, one look**. The rest of the score comes from consistency.

## 2. Direction

### 2.1 Three rules, added to "answer first, one of each, no dead canvas"

1. **One power story.** The bay's figures always use the same words, and every screen that shows the total also shows how it splits:
   - **Total:** "{kj} kJ a night". It is what the bay makes: the nav figure, the Bay's title bar, Tonight's bay card title bar.
     It is **text colour on pages**. Only the nav badge carries the tool's state colour (orange while machines are short; test-pinned).
   - **Machines:** "{fed} of {need} kJ to machines". This is the state figure: orange while short, green when fed. It is the Bay's hero.
   - **Shortfall:** "{short} kJ short a night". It is Tonight's verdict, and the Bay's SHORT sticker ("SHORT 28 kJ").
   - **The split:** `powerSplit()` gives "66 kJ a night: 46 to machines, 20 to cells and other parts". Wherever total and machines
     figures share a screen, this line (or its numbers) appears once, so the reader sees 46 + 20 = 66.
   - All numbers come from **`bayPower(items)`** (`src/lib/bayPower.ts`). Never recompute them in a page.
2. **One name per machine.** The Bay's numbered names ("Water Purifier 2", from `partNo`) are the names everywhere a machine is listed:
   Bay, Tonight, Energy. Energy gets them from **`machineNames(rows, bayItems)`** (`src/lib/machineNames.ts`), display only.
3. **One look per job.** The shared layer now has one ending per row type, one empty state, one page-level mode bar and one fold rule
   (section 2.4). A page that draws its own version of any of these fails review.

### 2.2 Frame and navigation (built, `App.tsx`, `index.css`)

| Viewport | Frame | Content width |
|---|---|---|
| Wide, 1180px and up | Fixed side panel 224px: nameplate, search, tools (icon, name, live figure), key hint, save row at the foot | `min(viewport - 272px, 1120px)`; **1008px at 1280** |
| Compact, 641 to 1179px | 72px rail: icon over the name; search and save are 44px icon buttons | `viewport - 120px` |
| Phone, 640px and below | Top row (name, search, save). Bottom bar 60px + safe area: Tonight, Inventory, Chemicals, Machine Bay, More | `viewport - 32px`; **343px at 375** |

Changed this pass:
- **More always reads as More.** It keeps its three-dot icon. While Modules, Energy or Reference is open it is lit and its label
  names that tool ("··· Energy"); screen readers hear "Energy, more tools". The sheet is unchanged.
- **No unexplained dots.** The rail and the phone bar show no per-tool alert dots. Only Tonight carries a mark there: its count of
  warnings as a small pill on its icon, in the warning's tone. Tonight's page explains every warning. The wide panel keeps all figures.
- **Link buttons centre their label** (`a.primary` is now inline-flex). This fixes Energy's top-aligned "Lay out my Machine Bay".
- **A verdict's action is 44px on phones however deep it is nested** (Energy patched this locally; delete the patch).
- **Windows clip with `overflow: clip`**, not `hidden`. (The save dialog is a `.win`: never give `.win` a base `display`, or closed dialogs and `hidden` windows show.) A `.win` is no longer a scroll box, so a sticky head inside a window sticks to
  the screen. If something inside a window now sticks that shouldn't, give it `position: static` locally and say so in your report.

### 2.3 Breakpoints, tokens, type, spacing (unchanged)

- Phone `max-width: 640px`. Two regions from `min-width: 960px` (`.split`). Three regions (Bay) from 1180px.
- Check at 1280 x 900, 1000 x 800 and 375 x 812. Never put `transform`, `filter` or `contain` on a page root.
- Type: `--text-xs` 0.75, `-sm` 0.85, `-md` 1, `-lg` 1.125, `-xl` 1.375, `-2xl` 1.75, `-3xl` 2.25. The answer is `-2xl`;
  a tool's one hero figure is `-3xl`; a figure in a row is `-xl`. **One `-3xl` figure per screen at most.**
- Spacing `--s-1`..`--s-7` (4, 8, 12, 16, 24, 32, 48): 16 between blocks, 8 to 12 inside a group, 24 gutter (16 on phones).
- Colour roles: teal = the one action, focus, and the "add" plate lighting under the pointer. Green, orange, red, lavender = state only.
  Steel (`--info`) = "not known yet", on stickers only.

### 2.4 Component system: what's new, and the rules it enforces

All in `src/index.css` ("Shared parts (lead pass 3)") and listed in DESIGN.md "Primitives". Everything from earlier rounds stays.

| Part | Job | Replaces |
|---|---|---|
| **Row ends** | A row that opens something ends in a `.fig` (optional) and `<Icon name="arrow" className="row-go" />` (Icon now takes `className`; the mark may sit anywhere inside the row, `.row-end` included; it nudges 2px on hover/focus). A row you pick to add ends in `.row-add` (a quiet 28px plus plate that lights teal on row hover/focus; the row's `aria-label` says "Add …"). A row with a count ends in a `.stepper`. **The same on every breakpoint**; no words in the end slot except a figure | Chemicals' "+ Add", Tonight's local arrows, Inventory's stepper/chevron mix |
| **`.empty` + `.empty-actions`** | Empty state: bold line, muted line, then `.empty-actions`: the lit `button.primary` "Load my save" (when nothing on the page works without a save) and one `button.link` for the by-hand path | Outline "Load my save" on Inventory and Modules |
| **`.unlit`** | A submit or lit button that is not this view's one action, drawn as a default button (Inventory's Add while empty; Bay's Auto-arrange while the example banner shows) | Ad-hoc overrides |
| **`.page-bar`** (+ `.page-bar-meta`) | A page-level mode switch above the first window: a `.seg` at `min(100%, 22rem)` on every breakpoint, its buttons equal width, context text at the right | Modules' tiny desktop / full-width phone toggle |
| **`.win-sticky`** | A list head (find, chips, column heads) that stays on screen while a long list scrolls **with the page**. First child after the title bar | Inner viewport-high scroll boxes |
| **`.has-key-col`** | A wide table on a phone keeps its first column while the rest scrolls; add `.scroll-row` to the wrapper for the edge fade | Energy's local sticky column |
| **`.undo-line.is-toast`** | On phones the undo line floats above the tab bar (set `--toast-lift` when the page has an action bar); in place on wider screens | Inventory's `.inv-toast` |
| **`bayPower()`, `powerSplit()`** | The power story (2.1) | Pages calling `fedKj` and `scoreBay` themselves |
| **`machineNames()`** | Energy rows named like the bay's tiles | Plain repeated names |
| **`useMedia(q)`, `usePhone()`** | One media hook (`src/lib/useWide.ts`); `useWide()` stays | Inventory's and Reference's copies |

Rules that go with them (also in DESIGN.md "Consistency rules" 27 to 31):
- **Folds.** On the backdrop, a fold is `details.disclosure` (the slate bar). Inside a window body, it is `details.fold`. A bare
  `.fold` on the backdrop is a bug. Help about one window lives inside that window.
- **Primary lists scroll with the page.** A list that can outgrow the screen (Inventory items, Energy machines)
  scrolls with the page under a `.win-sticky` head. **Exception: Reference** keeps its screen-high split from 960px (list and card each
  scroll in their own window): it captures clean at 1280, and none of the judge's Reference fixes ask for a rebuild. `.scroll-pane` is only for a secondary pane in a sticky side column (Bay parts,
  Reference's card, Modules' spare modules). **Acceptance for every tab: the `--full` capture at 1280 x 900 and 1000 x 800 shows each
  row once, with no seam, repeat or cut window edge.**
- **Dense table cells use one empty marker:** "—" (muted), with `title` saying "None (sourced)" or "Not known". Cards and prose say the
  words. (Replaces last round's "None" vs "—" in cells.)

### 2.5 Motion

- State changes only. Colour and opacity 120ms; size and position 200 to 320ms on `--ease`. 200ms page fade on a tab switch.
- The one authored moment stays **the verdict changing state** (320ms cross-fade of title bar, ring and title text).
- New shared micro-interactions: the row arrow nudges 2px toward where it goes; the add plate lights teal; the undo toast rises 8px.
  All drop movement under reduced motion and keep colour.
- Pages may add: a bay part settling after a drop, a row sliding when re-ranked (Modules, built). Nothing else.

## 3. Rulings

### 3.1 The judge's app-level fixes

| Fix | Ruling |
|---|---|
| kJ numbers disagree | **Accepted**, rule 2.1.1. The nav keeps "66 kJ" (test-pinned text and tone); pages show the split |
| Instance names differ in Energy | **Accepted**, `machineNames()` built; Energy adopts it |
| Two disclosure looks | **Accepted**, fold rule in 2.4. Modules moves "How sharing works" into the Spare modules window |
| Phone bar: More replaced; unexplained Bay dot | **Done** in the frame (2.2) |
| Rows end differently | **Accepted**, row ends in 2.4 |
| Empty states differ | **Accepted.** "Load my save" is the lit button in an empty state wherever nothing works without a save. This **overrides** last round's rule 8 ("default button") |

### 3.2 Designer requests from last round

| Request | Ruling |
|---|---|
| Tonight: promote `.verdict.is-wide` | **Already shared**; keep |
| Tonight: aside 380px, not sticky, picture stretches | **Accepted** (in DESIGN.md "Layout") |
| Tonight: generator icon | **Already shared** (`generator`) |
| Inventory: export game-id → category map | **Declined** (parse logic). Exact-name matching stays; report the count |
| Inventory / Reference: shared media hook | **Done**: `useMedia`, `usePhone`, `useWide` |
| Inventory: toast placement for undo | **Done**: `.undo-line.is-toast` |
| Chemicals: 960px wide/narrow switch | **Already shared**: `.when-split` / `.when-stacked` |
| Chemicals: shared source names | **Already shared**: `src/lib/sources.tsx` |
| Chemicals: row-end Add affordance | **Done**: `.row-add` |
| Chemicals: "How to make" as a full-width band | **Accepted**; the calculator moves into the right column (Chemicals spec) |
| Bay: `.unit` for kJ in stickers | **Already shared** |
| Bay: scroll-pane shadow under sticky labels | **Declined**; give the sticky labels a transparent top 10px or accept it |
| Bay: promote the battery glyph | **Declined** this round (one page uses it) |
| Modules: shared reorder helper, BayThumb | **Declined** (one page) |
| Modules: remove `_mod-*.html` harnesses | **Next round** (polish) |
| Energy: promote the popover picker | **Declined** this round (one page) |
| Energy: verdict action + tags on one line | Keep it local (`.energy-verdict-end`) |
| Energy: phone `.primary` 34px | **Done** in shared; delete the local patch |
| Energy: generator as a sticky column | Its two level columns stand (DESIGN.md "Layout") |
| Reference: 1000 x 800 broken capture | **Reproduced at 1000 x 800 only**; 1280 is clean. Keep the split; make the 1000 x 800 page exactly one screen tall (`scrollHeight === innerHeight`) so the capture has nothing to stitch. The rail's save row is not the cause (the rail has room at 800px) |
| Reference: record its patterns | Done in DESIGN.md |
| Reference: power sort order | **Declined** (sort logic) |

### 3.3 For the user (not ours to change)

- The Bay says the DNA Manipulator needs 15 kJ a night and the Evaporator 12; Energy's presets say 12 and 6. Pages show each tab's
  own figure, labelled with its source. Which is right is the user's call.
- The whole-shop planner can lower a machine's result (Water Purifier 2: +96% to +8% Quality with the owner's save). Modules shows it in orange.

## 4. Rules for all seven page designers

1. Edit only your own `src/features/<tab>/` view files (`index.tsx`, other `.tsx` views, the `.css`). Never edit `src/index.css`,
   `src/App.tsx`, `src/lib/**`, another feature, or any calc, solver, model, simulate, projection, summary, parse, apply, data or
   recipes file, or any test. You may import and call exported functions from any feature and from `src/lib`.
2. Build from the shared classes (DESIGN.md "Primitives"). Delete any local copy of a shared part. If something is missing, build it
   under your prefix and list it under "requests".
3. **One story, one name, one look** (2.1), on top of answer first, one of each, no dead canvas.
4. Window titles in sentence case, as typed. Units as written (kJ, ml).
5. Sticky things use `top: var(--sticky-top)` (or 0 for a `.win-sticky` head). Fixed things on phones sit above `var(--tabbar-h)`.
6. One teal button per tool view. Every `type="submit"` is teal unless it has `.unlit`.
7. Open with `<h2 className="visually-hidden">Tab name</h2>`. At most one `p.page-lead`.
8. No save file name and no "Load a newer save" on a page. **An empty state that can't work without a save offers "Load my save" as
   the lit button** (`button.primary`, `openSaveLoader()`), with the by-hand path as a `button.link`.
9. State is a sticker or a tone plus words. Unverified is lavender and labelled.
10. Keys: never bind `1` to `7`, `/` or Ctrl/Cmd + K. Every drag has a key path. Focus is visible everywhere.
11. Phone at 375: no horizontal overflow, 44px targets, nothing under the tab bar or the action bar (`.has-action-bar` on the last block).
12. Contrast 4.5:1; `--ink` on bright fills; `--danger-text` for small red text on tinted rows.
13. Bay parts are coloured with `colorOfPart(item)`; repeated machines are named with `partNo` / `machineNames`.
14. Read DESIGN.md in full and `reference/craft-floor.md` before editing. Run `npx vitest run` and `npx tsc -b --noEmit`.
15. Shoot `full` and `empty` at 1280 x 900 and 375 x 812, **with `--full` as well as the first screen**, plus 1000 x 800 `--full`.
    Open every PNG. A seam, a repeated block or a cut window in a `--full` capture is a failure.
16. Don't reconcile data that disagrees (3.3).

## 5. What "done" means for a tab

- Its section 6 checks pass, measured in the browser.
- No page-local copy of a shared part remains.
- At 1280 x 900 the first screen shows the answer and the working surface; no more than 160px of empty backdrop under a short column.
- Empty and populated both read as finished; every empty state names one next step, once, in the shared pattern.
- The `--full` captures are clean (rule 15).

## 6. Page specs

"Fits" means visible at 1280 x 900 without scrolling. Unless a spec says otherwise, last round's build stays.

### Tonight

**Job:** in five seconds, know whether tonight is safe and what to fix first.
**Seed state:** bay short 28 kJ (46 of 74 to machines, 20 to cells; 66 in all); Energy knows 7 of 8 draws; DNA Manipulator is first dry, in 10 nights.

1. **One verdict, one power story.**
   - `.verdict-say`: as now ("28 kJ short a night" when the bay is short; a danger or warn summary title wins as before).
   - `.verdict-sub` (at most two short sentences, from `bayPower` and Energy's `nightsUntilEmpty` on the worst known machine):
     "Your bay makes {kj} kJ a night: {fed} reach your machines, which draw {need}, and {toParts} charge cells.
     {Name} is first to run dry, in {N} nights." Drop the second sentence when Energy knows no machine that runs dry, or when the
     answer already names that machine; never say "can't count" in the verdict.
   - **When a danger or warn title wins** (e.g. "DNA Manipulator runs dry tonight" in `energy-mixed`), the sub is the summary's own
     detail line, then the split sentence if the bay is short. It never repeats the title's machine or figure.
   - Action: the summary's next step, as now ("Set power use"). Its `.fine` hint names the machine: "Old Hydroponic System has no power use yet".
2. **The Power row repeats the verdict, never contradicts it.** Build its fine line in the view:
   "{Name} first to run dry, in {N} nights" when Energy knows one, else "No machine runs dry this week". End figure: "{known} of {all}
   counted" as now. **Drop the CAN'T TELL sticker** (the count says it). On phones the row is: icon, title, end figure, arrow on line 1;
   the fine line on line 2. No sticker crowding.
3. **Row ends** use `.fig` + `.row-go`; "Pick what to make" etc. stay as the action word only where the row has no figure (rule from last round).
4. **Bay card:** title meta "{kj} kJ a night" in **text colour**. The foot row "Open Machine Bay" keeps the colour key as its fine line,
   with no figures ("46 of 74" already shows in the verdict and in What runs short). Remove "13 charged".
5. **What runs short:** title meta "{fed} of {need} kJ to machines". Every row has the same shape: swatch, name, meter, "{fed} of {need} kJ",
   and a fixed right column for nights: "dry in {N} nights" or a muted "—" with `title="Energy doesn't know this one"`.
   **Pairing rule:** pair a bay tile with an Energy row through `machineNames(storedRows, bayItems)` (Energy's *stored* list order,
   never a sorted copy), and show nights only when, for that name, Energy's row count equals the bay's tile count **and** the row's
   `received` equals that tile's kJ from the bay. Otherwise (rows removed by hand, bay rearranged since the fill) show "—". Every row is one line at 1280 (no sub-line); at 375, two lines for every row
   (name and figure; meter and nights).
6. **Empty:** verdict as now (one lit "Load my save"). The bay placeholder says "Your bay appears here" with a `button.link`
   "or lay it out by hand". No second lit button.

**Accept:** at 1280 x 900 everything fits; one teal; the total appears exactly twice on the page (the verdict's split sentence and the
bay card title, both text colour), and every orange kJ figure is a machines or shortfall figure; all "What runs short" rows the same
height; columns end within 80px (the bay picture is the one element that stretches); 375 rows align, no sticker on the Power row.

### Inventory

**Job:** "do I have it, how many, where?", then change a count fast.

1. **The list scrolls with the page** (no inner scroll box). The Items window's find field, chips and column heads sit in one
   `.win-sticky` head **that includes the column heads** (lay them out as a header row on the same grid as the rows; a `thead th`
   inside any `overflow-x` wrapper sticks to that wrapper, not the screen, so from 960px the table has no `.table-wrap`).
   The lead checked live that a `.win-sticky` head stays at the top of the screen. The aside (Add item, Storage, Places) is the sticky `.split-aside`. Delete `.inv-scroll`'s max-height and any
   per-chunk wrapper styling. **The 1280 `--full` capture shows one continuous table with no seams.**
2. **Chips wrap** to a second line from 960px (no clipping). Phones keep the `.scroll-row` with the fade.
3. **One Qty structure on every row:** a quiet `.stepper` in the Qty column for single-place rows. A grouped row (several places) shows its
   total `<b>` in the same column position as a stepper's count (pad with the stepper's button width so the numbers line up) and no
   buttons; its expand chevron is the one at the **start of the name**. Opening it lists each place with its own stepper. Raise the
   steppers' minus/plus to `--muted` at full opacity (no fainter grey).
4. **Phone rows:** name (up to two lines), then one fine line "{place} · {category}" (category as words, no lone dot). Stepper at the end.
5. **Empty first run:** `.empty` in the Items window: "Storage is empty" / "Load your save to bring in everything you own in the game." /
   `.empty-actions`: lit "Load my save" + `button.link` "or add an item by hand" (focuses the Item field). The Add form's submit gets
   `.unlit` while the inventory is empty.
6. Use `.undo-line.is-toast` for undo on phones; delete `.inv-toast`. Use `useMedia` / `usePhone`; delete the local hook.

**Accept:** 1280 populated: 17 or more rows on the first screen, sticky head visible after scrolling 2000px, no seams in `--full`;
Qty numbers form one straight column; every row changes count within one click; empty: exactly one teal ("Load my save").
375: no overflow, steppers 44px, sticky head visible while scrolling.

### Chemicals

**Job:** "I want N of X: what do I buy, what do I cook, in what order?"

1. **Rows end in `.row-add`** on every breakpoint. The whole row is the `button.row` (`aria-label="Add {recipe}"`). Delete the "+ Add" word.
   Once on the list, the boxed stepper replaces the plate, as built.
2. **The save matters here.** Under each recipe's name, when the inventory holds its product, its sub-line adds "· you have {n}"
   (from `inventoryAmounts`, the same read the shopping list's "Already have" uses). No "can make N" unless an existing export returns it.
3. **Layout at 1280:** `.split.is-left`, `--aside: 380px`: "What to make" on the left. Right column: Shopping list, then the **alcohol
   calculator** under it, compact (mush input and answer on one row, heat and expected extract on the next). Empty, the columns end
   within 80px; with a long list, within 160px.
   "How to make {extract}" stays a full-width band under the split when an extract is on the list.
4. **The calculator says what it is for:** title "Dream Dust: alcohol for your mush". The Dream Dust recipe row gets a `button.link`
   "Work out the alcohol" (both breakpoints) that `jumpTo`s the mush input. Delete the phone-only entry point.
5. **One heat figure, the disagreement named once.** Heat: "45–50 °C". Under it, a `.sticker.tone-unverified` "SOURCES DIFFER" and
   one muted line giving each source's own threshold with its source link, as the data has them today (one says 60 °C destroys it,
   one says leftover mush degrades above 50 °C). Never merge them into a range no source states. No red sticker in the calculator.
6. **Phone:** a sticker sits on its own line under its title (UNVERIFIED on the Tip and Gunpowder rows); sources wrap as a list of short links.

**Accept:** 1280 empty and with 3 recipes: recipes, shopping list and the 500 ml answer fit; columns end within 80px (empty); no "+ Add" text;
one teal only when the list has items. 375: one-line recipe row 56px or less; no sticker pushed to the far edge.

### Machine Bay

**Job:** arrange the bay for the most kJ and see where each kJ comes from.

1. **One hero.** Results window headline: big "{fed} of {need} kJ" + "to machines", orange when short, green when fed, with the
   "SHORT {short} kJ" sticker. Under it, one `.fine` line: `powerSplit()`. The title bar meta: "{kj} kJ a night", **text colour**.
   The phone action bar (about 190px beside Auto-arrange): two lines, "{fed} of {need} kJ" in its tone over a fine "to machines · {kj} in all".
   Use `bayPower()`; delete the page's own `fedKj` arithmetic.
2. **Parts list:** counts leave the glyph. Each row: glyph, name, then a right-aligned column "have {n}" (muted) before the footprint.
3. **Legend:** two lines under the board: "States" (Charged, +2 kJ it gets, PowerBloc contact, Never charged) and "On this board"
   (the abbreviations present). Phone: the last block gets `.has-action-bar` so the sticky bar never covers the legend.
4. **Small tiles:** a tile narrower than 40px or shorter than 28px drops its text label and keeps its badge; the name stays in `title`/`aria-label`.
5. **"Find improvements"** becomes a `button.link` "Look for a better set of parts" inside "Changes worth making". Its result shows in that section as now.
6. **Example banner (empty):** "Load my save" lit; "Start empty" and "Keep it" default buttons. Auto-arrange gets `.unlit` while the banner shows.

**Accept:** at 1280 the total appears exactly twice on the page (title bar and the split line, both text colour) and only machines and
shortfall figures are orange; one `-3xl` figure; one teal;
parts counts never overlap glyphs; 375: legend fully visible above the action bar; no tile label clipped.

### Modules

**Job:** "where should my modules go to hit my targets?", for one machine or the whole shop.

1. **Page bar:** the One machine / Whole shop `.seg` moves into a `.page-bar` (same width on desktop and phone), with
   `.page-bar-meta` "{n} machines · {m} spare modules" (Whole shop) or the machine's name (One machine).
2. **Rows say what they mean.** Sub-line: "{n} modules · gets spares" or "· keeps its own" (from the row's existing setting). A row at
   0% shows its next threshold on **every breakpoint** as one fine line ("Next: first 1% yield bonus at 2").
3. **Ranking is explained** in the list's title meta: "Drag to set who gets modules first" (from 960px; "Top gets modules first" on phones).
   "Edit all" stays a quiet title-bar button.
4. **"How sharing works"** becomes a `details.fold` inside the Spare modules window, under "Plan my shop".
5. **Phone:** the list's last block gets `.has-action-bar`, so "Plan my shop" never covers the last spare module.
6. **Empty:** `.empty` + `.empty-actions`: lit "Load my save" + `button.link` "or plan one machine".

**Accept:** 1280 Whole shop: page bar, 7 rows and the aside fit; every row has a sub-line and a figure; no bare fold on the backdrop.
375: Next lines visible; last spare module reachable above the action bar; seg the same proportions as desktop.

### Energy

**Job:** "will my batteries last the night, which runs dry first, when does the generator stop?"

1. **Names:** every machine row and every Night by night row shows `machineNames(rows, bayItems).get(id)`, where `rows` is the
   **stored** machine list (the order Energy's bay fill wrote it), never the worst-first copy the page displays; read the bay items with
   Energy's own `readBay(raw)` from `energy/bay.ts`. With the owner's save, Water Purifier 1/2/3 must read "gets 4 / 6 / 8 a night" and
   Hydroponic System 1/2 "gets 4 / 6", exactly as the Bay's results list them.
2. **Verdict:** `.verdict-say` as now. On desktop the tags sit at the end of the answer's line (not under the button). Action "Set power use"
   with its fine hint "Old Hydroponic System has no power use yet". Delete the local 44px patch.
3. **Generator, folded until used.** Until the player enters integrity (the existing not-checked state), the Generator window body is one
   line "Running a generator? Add it to see when it stops powering the store." and a default button "Add my generator", which opens the
   full card. No nights, no bar, and no generator rows in Night by night until then.
4. **Night by night:** a cell that is full and unchanged from the night before is muted; changes are bold; empty is red as now.
   Phones: `.table-wrap.scroll-row.has-key-col` (machine names stay put, the right edge fades).
5. **Rows:** remove the × from the closed row. Remove is a `.danger` button inside the opened row. Undo uses `.undo-line.is-toast`.
6. **Ways to charge** stays in the right column.

**Accept:** no repeated machine name anywhere on the page; each numbered name's "gets" figure matches the Bay's row of the same name; one teal; the empty phone button's label is centred; generator figures never
shown before integrity is entered; Night by night readable at 375 with the name column fixed.

### Reference

**Job:** "what does X cost, how big is it, how much power, where do I get it?"

1. **Keep the screen-high split** from 960px (the exception in 2.4). At 1000 x 800 make the page exactly one screen tall, so the
   `--full` capture shows every row once and the card once (today it repeats). Windows now clip with `overflow: clip`, so your phone
   `.ref-head` really sticks to the screen now (the lead saw it hold at the top while scrolling); check it reads well.
2. **"Also 3 × 3":** at most 8 links, then a `button.link` "Show all {n}". No half-visible line.
3. **Power column:** a kJ figure, or "—". The Current Converter's per-use cost moves to the Cost cell as a `.fine` second line in the
   source's own wording. One empty marker in cells: "—" with a `title` ("None (sourced)" / "Not known") (rule 2.4).
4. **Unverified rows:** the shared dot (now 10px) after the name, with `title="Unverified"`; the title-bar legend stays.
5. **Footprint glyphs** draw in one fixed 24 x 24 box, scaled to fit, so the column is even.
6. **The save matters here:** an "In my inventory" chip filters to owned entries; the owned count shows with the inventory icon and a legend
   line ("In your inventory") on phones too. Phone chips keep their counts.

**Accept:** "All" at 1280 x 900: 16 or more rows beside the full card; clean `--full` captures at 1280 x 900 and 1000 x 800; no glyph wider than 24px;
375: no overflow, counts on chips, the owned icon explained.

## 7. Rounds

- Round 1: audit, plan, shared layer, pages built.
- Round 2: adoption of the small parts; Bay, Modules and Reference rebuilt.
- Round 3 (lead pass 2): answer first; the save fills Energy; four tools + More on phones.
- **Round 3 of 4, now (lead pass 3):** one story, one name, one look. Shared layer built (2.2, 2.4). Designers build section 6.
- Round 4 (last): polish. Focus order, motion review, contrast sweep, 320px and 200% zoom; delete the screenshot harnesses
  (`_energy-state.html`, `_mod-*.html`, `chem-list.html`, `energy-*.html`).
