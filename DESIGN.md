---
name: Probably Stolen Helper
description: Lit slate. The Machine Bay window, lit up, as a dark companion app for planning nights.
colors:
  backdrop: "#1d2023"
  side-panel: "#17191c"
  slate-panel: "#2a2e32"
  slate-raised: "#353a3f"
  title-bar-grey: "#41474d"
  hairline: "#454c52"
  control-outline: "#80888d"
  selection-grey: "#5b6266"
  text: "#eef0f2"
  muted: "#aab2b8"
  ink: "#13161a"
  machine-glass-teal: "#4fd8c8"
  glass-link: "#7fd6cc"
  close-button-red: "#ff7b70"
  close-button-red-small-text: "#ff9c94"
  battery-orange: "#f2a33a"
  battery-green: "#86e05f"
  trim-lavender: "#c9a7e8"
  bay-floor: "#16181b"
  bay-gridline: "#2b3035"
typography:
  brand:
    fontFamily: "Pixelify Sans, Barlow, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 700
    lineHeight: 1.15
  title-bar:
    fontFamily: "Pixelify Sans, Barlow, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.02em"
  verdict:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.01em"
  big-number:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  fine:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.05em"
  sticker:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0.05em"
rounded:
  sticker: "5px"
  control: "8px"
  window: "10px"
  pill: "999px"
spacing:
  s-1: "4px"
  s-2: "8px"
  s-3: "12px"
  s-4: "16px"
  s-5: "24px"
  s-6: "32px"
  s-7: "48px"
  gutter: "24px"
  side-panel: "224px"
  rail: "72px"
  tab-bar: "60px"
  page: "1120px"
components:
  button:
    backgroundColor: "{colors.slate-panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "4px 10px"
  button-hover:
    backgroundColor: "{colors.slate-raised}"
  button-primary:
    backgroundColor: "{colors.machine-glass-teal}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "6px 14px"
  input:
    backgroundColor: "{colors.slate-panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "4px 10px"
  window:
    backgroundColor: "{colors.slate-panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.window}"
    padding: "10px 12px"
  window-title:
    backgroundColor: "{colors.title-bar-grey}"
    textColor: "{colors.text}"
    typography: "{typography.title-bar}"
    padding: "5px 12px"
  sticker:
    textColor: "{colors.muted}"
    typography: "{typography.sticker}"
    rounded: "{rounded.sticker}"
    padding: "1px 7px"
  chip:
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "3px 10px"
  chip-selected:
    backgroundColor: "{colors.selection-grey}"
    textColor: "{colors.ink}"
  tab:
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "6px 10px"
  tab-current:
    backgroundColor: "{colors.selection-grey}"
    textColor: "{colors.text}"
---

# Design System: Probably Stolen Helper

## Overview

**Creative North Star: "The Machine Bay, Lit Up"**

The app is the game's Machine Bay window with the lights on, run from a control desk: a fixed side panel lists the tools with live figures from the player's own save, and the page beside it is a workbench of slate windows with grey title bars, bevelled buttons, and one lit teal control that says "do this next". It is a dark, dense, operational tool for a player with the game on the main screen and this on a second monitor or a phone in a dim room. Answers come first, explanation second, power options last and folded away.

Character comes from three places only: the pixel face on the app name and window title bars, the state colours borrowed from batteries and the close button, and the bright part colours on the bay grid. Everything else is plain Barlow on slate, tabular figures, 8px rhythm. Game-inspired, never copied: no game art, logos or branding. Dark only. The earlier "pharmacy label" look (Archivo, yellow stickers) is retired and is an anti-reference.

**Key Characteristics:**
- Slate windows with grey title bars are the one container for every tool; the title is in the pixel face, written in sentence case.
- Teal is the primary action and focus, and nothing else.
- State is always colour plus words (stickers say "RUNS DRY", not just red).
- Numbers are Barlow, tabular, and big when they are the answer.
- A side panel names the tools and shows each one's live figure; it folds to an icon rail, then to a bottom bar of four tools and More on phones. Every layout uses the same seven names.
- Answer first, one of each, no dead canvas: a tool opens on its answer, each control, figure and name appears once per screen, and columns end level.
- The answer and the working surface fit one screen at 1280 x 900; lists are dense rows, not cards.
- One of each small part: one find field, one stepper, one fold, one undo line, one colour per bay part, on every tab.
- One story, one name, one look: the bay's kJ always split the same way, a machine has one name on every page, and each kind of row, fold and empty state has one look.

## Colors

A cool slate neutral ramp, one teal accent, four battery-and-warning state colours, and a bright part palette reserved for the bay.

### Primary
- **Machine-Glass Teal** (machine-glass-teal): the primary action button of each tool, `accent-color` for checkboxes and ranges, the current-step highlight. Text on it is Ink.
- **Glass Link Teal** (glass-link): links, focus rings, caret, text selection, and the "info" state tone.

### Tertiary (state)
- **Close-Button Red** (close-button-red): runs dry tonight, errors, destructive buttons (outlined red, never filled). Red text under 14px on a tinted or raised row uses the lighter `--danger-text` (close-button-red-small-text), which holds 4.5:1 there.
- **Battery Orange** (battery-orange): soon, low, needs attention.
- **Battery Green** (battery-green): fine, enough; a kJ figure only when it means charged or enough.
- **Trim Lavender** (trim-lavender): unverified game data. Every unverified value carries it with the word "unverified".
- **Steel** (`--info`, #b4c6d4): "not known yet" (power not checked, draw unknown, example bay). Stickers and fine marks only; it never fills a title bar.

State colours mean state and nothing else. A figure that is not a state (a price, a power draw in a table, a footprint) is text colour, even when it is a kJ figure.

### Neutral
- **Backdrop** (backdrop): page background behind windows.
- **Side Panel** (side-panel): the side panel, the rail and the phone tab bar; one step darker than the backdrop.
- **Slate Panel** (slate-panel): window bodies, inputs, default buttons, the save status block, tool-list hover.
- **Slate Raised** (slate-raised): hover fill, dropdowns, nested rows.
- **Title-Bar Grey** (title-bar-grey): window title bars.
- **Hairline** (hairline): dividers and table rules inside panels.
- **Control Outline** (control-outline): input and button borders (3.5:1 on a panel).
- **Selection Grey** (selection-grey): current tab, selected search hit, pressed "all" chips; text on it is white.
- **Text** (text) and **Muted** (muted): primary and secondary text; muted passes 4.5:1 on slate.
- **Ink** (ink): text on any bright fill (teal buttons, filled stickers, bay parts, state title bars).
- **Bay Floor / Gridline** (bay-floor, bay-gridline; `--floor`, `--gridline`): the bay grid's own darker floor and 1px cell lines; the gridline also edges the side panel.

### Bay part colours
Bright hues in `src/features/bay/parts.ts` (PART_HUES: blue, mustard, pink, lavender, periwinkle, coral, sky, orchid, tan, steel, amber, plus fixed PowerBloc and energy-cell colours). A test keeps each at 4.5:1 against Ink. They appear only on bay parts and as small swatches naming a machine elsewhere (energy rows, tables).

### Named Rules
**The One Lit Button Rule.** Teal fill marks the single primary action in a tool. A second teal-filled button on the same screen is a bug.

**The Say-It-Too Rule.** A state colour never stands alone: it rides with a sticker word, a label or a number with units.

**The Parts-Stay-In-The-Bay Rule.** Part hues are for identifying machines, never for UI state or decoration.

## Typography

**Display Font:** Pixelify Sans (with Barlow, system-ui)
**Body Font:** Barlow 400/600/700 (with system-ui), self-hosted woff2
**Label Font:** Barlow, uppercase, tracked

**Scale:** fixed rem steps, never fluid: `--text-xs` 0.75, `--text-sm` 0.85, `--text-md` 1, `--text-lg` 1.125, `--text-xl` 1.375, `--text-2xl` 1.75, `--text-3xl` 2.25. Kept exceptions: 0.95rem for tool-list rows, 0.8rem for stickers and labels, 0.7rem for rail labels (phone tabs use `--text-xs`).

**Character:** a pixel accent worn like a nameplate over a clean, slightly condensed grotesque that reads well small and dim. Tabular figures are on globally (`font-variant-numeric: tabular-nums` on :root).

### Hierarchy
- **Brand** (700, 1.25rem, 1.1; 1.1rem on phones): the app name at the top of the side panel, two lines with "Helper" muted; "PS" in the rail. Pixelify.
- **Headline** (700, 1.6rem h2 / 1.1rem h3, 1.15, -0.01em, balanced wrap): page and section headings. Barlow, never Pixelify.
- **Title bar** (600, 1rem, 1.25, 0.02em, sentence case as typed): window title bars. Pixelify.
- **Verdict** (700, 1.75rem, 1.1; 1.375rem on phones): a tool's one-line verdict (`.verdict-say`). Barlow.
- **Figure** (700, 1.375rem, 1.1): a figure in a row or a `.stat`, coloured by meaning.
- **Big number** (700, 2.25rem, 1): headline figures (kJ, nights, totals), coloured by meaning. Title-bar figures are Barlow 700 1.25rem.
- **Body** (400, 1rem, 1.5): prose capped at 60ch inside main (not inside window lists).
- **Fine** (400, 0.85rem, 1.35, muted): hints, sources, footnotes.
- **Label** (700, 0.8rem, uppercase, 0.05em, muted): table column heads, tray group labels.
- **Sticker** (700, 0.75rem, uppercase, 0.05em): state stickers.

### Named Rules
**The Nameplate Rule.** Pixelify Sans appears only on the app name and window title bars. Never headings, body, buttons, inputs or tables.

**The As-Typed Rule.** Title bars are never set in capitals. Pixelify's capital C closes into an O ("MAOHINE BAY", "ALOOHOL") and capitals turn kJ into KJ. Write titles in sentence case and let them show as written.

**The Honest Digits Rule.** Any number, even inside a title bar, is set in Barlow: Pixelify's 2 reads as an 8 at small sizes. A title bar that names one game entry (Reference's card: "3D Printer") sets the name in Barlow too, since entry names carry digits.

## Layout

**The frame.** Three states, set in `src/index.css` and `src/App.tsx`:

| Viewport | Frame | Content width |
|---|---|---|
| Wide, 1180px and up | Fixed side panel, 224px, on Side Panel grey: nameplate, search, tools (icon, name, live figure), a one-line key hint, save status at the foot | `min(viewport - 272px, 1120px)`; 1008px at 1280 |
| Compact, 641 to 1179px | The panel folds to a 72px rail: icon over short label; search and save are 44px icon buttons | viewport - 120px |
| Phone, 640px and below | One top row (name, search, save); a fixed bottom bar, 60px plus the safe-area inset: Tonight, Inventory, Chemicals, Machine Bay, More (Modules, Energy, Reference in a sheet) | viewport - 32px |

There is no top bar and no visible page heading: the panel names the page, and the page starts with its tool. The page background paints the panel's column as well, so overscroll and full-page captures show one unbroken panel. The first Tab stop is a "Skip to <tool>" link, and the browser tab is titled with the open tool. Pages render inside `.app-page` (max-width `--page`, centred) and never set outer margins.

**Spacing.** Steps of 4: `--s-1` 4, `--s-2` 8, `--s-3` 12, `--s-4` 16, `--s-5` 24, `--s-6` 32, `--s-7` 48. 16px between a page's blocks, 8 to 12px inside a group, 24px page gutter (16px on phones). Window body padding is 10px 12px (`--win-pad` overrides it).

**Pages are workbenches.** The answer and the working surface fit one screen at 1280 x 900. Inputs sit beside their result (`.split`: work area plus a sticky side column from 960px). The Machine Bay and Modules use three regions from 1180px (list or palette, work surface, result). Long content is dense rows in one window, not a grid of cards. Anything a page makes sticky uses `top: var(--sticky-top)`; anything it fixes on a phone sits above `var(--tabbar-h)` (use `.action-bar`).

**No dead canvas.** At 1280 x 900 a short column never leaves more than 160px of empty backdrop under it while the other column runs on: move the second answer up beside the first rather than stretch a window. A column may stretch one flexible element (Tonight's bay picture) to end level, down to a floor that keeps it readable.

Nothing may overflow horizontally at 375px; wide tables scroll inside `.table-wrap`. Per-page layouts are in `.impeccable/redesign-plan.md`. Where a page departed from it, these rulings stand (lead, round 3):

- **Tonight:** the verdict spans the page (`.verdict.is-wide`); the bay aside is 380px from 1180px, not sticky, and its picture stretches to the left column's height.
- **Chemicals:** "What to make" on the left; the shopping list and, under it, the compact alcohol calculator on the right. "How to make" is a full-width band under both when an extract is on the list.
- **Energy:** the verdict spans the page (`.verdict.is-wide`, as on Tonight): the answer with its tags at the end of its line, the meaning, and the action with its hint at the end of the line from 960px (stacked on phones). Under it, Power monitor on the left, Generator and Ways to charge on the right, ending level; Night by night runs full width below. Ways to charge opens with a "Your Machine Bay" row that gives the bay's split (`powerSplit`) and links to the Bay. The Generator window stays folded to one line and "Add my generator" until the player enters integrity.
- **Reference:** follows "primary lists scroll with the page": the list scrolls with the page under a `.win-sticky` head (find, type buttons, column heads), and the entry card is the sticky side column, its body a `.scroll-pane` that fades at its foot so no line shows cut in half. (A viewport-high split was tried and dropped: full-page captures stitch any inner scroller about half the screen wide or more.) A power cell shows a draw ("8 kJ"), a supply ("+2 kJ per target") or "—"; a value in another unit (the Current Converter's per-use credits) moves to the Cost cell as a fine second line.

**Primary lists scroll with the page** (lead, pass 3; Reference joined in round 3). A list that can outgrow the screen (Inventory, Energy) scrolls with the page under a `.win-sticky` head; it never scrolls inside a viewport-high box. `.scroll-pane` is only for a secondary pane in a sticky side column (Bay parts, Reference's card, Modules' spare modules). Full-page captures of every tab show each row once, with no seam or repeat. On phones, `--full` captures paint the fixed tab bar and action bar at the first screen's position, mid-page, over the rows: that is the capture tool, not the layout. Judge phones from the first-screen capture plus a scrolled one.

## Elevation & Depth

Hybrid: tonal layering does most of the work (backdrop, slate, raised slate, title-bar grey), and windows get one soft drop shadow plus a 1px top highlight that reads as a bevel. Buttons get an inset bottom shade. State cards add a tone ring instead of more shadow.

### Shadow Vocabulary
- **Window** (`--shadow-win`: `inset 0 1px 0 rgb(255 255 255 / 0.05), 0 6px 18px rgb(0 0 0 / 0.35)`): every window.
- **Verdict ring** (`inset 0 0 0 1.5px` in 60% of the tone, plus `0 8px 24px rgb(0 0 0 / 0.4)`): `.win.verdict`.
- **Side panel**: no shadow. It is one step darker than the backdrop with a 1px gridline edge.
- **Popover** (`--shadow-pop`: `0 12px 32px rgb(0 0 0 / 0.5)`): search results, dropdowns, the save dialog (over a 65% dark backdrop), the phone action bar.
- **Bevel** (`box-shadow: inset 0 -2px 0 rgb(0 0 0 / 0.25)`): primary buttons.

### Named Rules
**The One Shadow Rule.** Windows share one shadow. Depth beyond that is tone and rings, not bigger shadows.

## Motion

State changes only; nothing plays on page load beyond the 200ms page fade on a tab switch. The one authored moment is **the verdict changing state**: its title bar, title text and ring cross-fade over 320ms (colour only, so it stays under reduced motion); the body tint swaps.

- **Tokens:** `--dur-fast` 120ms (colour, opacity), `--dur` 200ms and `--dur-slow` 320ms (size, position), `--ease` `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Micro-interactions (shared):** a row's arrow nudges 2px toward where it goes; a row's add plate lights teal; the phone undo toast rises 8px. Movement drops under reduced motion; colour stays.
- **Built in:** controls ease their colours; the lit button presses in 1px; footer disclosures grow open and fold chevrons turn; a changed value flashes its tint (`.flash`, colour only); the save dialog and search results arrive with a short fade (the dialog and the phone's More sheet also rise 8px); `.meter` fills ease to their value; verdicts cross-fade their tone.
- **Pages may add** feedback for a changed value (a row tint, a part settling in the bay). No entrance animation per section, no stagger, no hover lift.
- **Reduced motion:** colour and opacity stay; movement and size changes are dropped.
- Never animate `transform` or `filter` on `.app-main`, `.app-page` or a page root: it re-anchors fixed and sticky children.

## Shapes

Gently rounded everywhere. Controls, tabs and inner panels use 8px; windows 10px with `overflow: clip` so the title bar takes the top corners (clip, not hidden: a window is no scroll box, so sticky heads inside it stick to the screen). Never give `.win` a base `display`: the save dialog is a window, and closed dialogs and `hidden` windows rely on the browser's own display: none; stickers a tighter 5px; filter chips and segmented toggles are full pills. Borders are 1px for controls and hairlines, 1.5px for stickers, chips, tabs and state rows. Empty placeholders use a 1.5px dashed hairline. Bay parts are crisp cell-aligned blocks with 2px inner rounding on tray previews.

## Components

### Windows (cards with title bars)
The one container. Markup: `section.win > .win-title (span title, span.win-meta) + .win-body`.
- **Title bar:** title-bar grey, 32px, Pixelify title in sentence case left, `.win-meta` right in Barlow 600 0.85rem; a key figure inside it is `<b>` at 1.25rem in text colour; give the `<b>` a tone class (`tone-ok`, `tone-warn`) only when the figure is a state (rule 26). A quiet button there ("Edit all", "Clear") takes the shared `.win-title button.quiet` size: it never stretches the 32px bar, and it is 44px to tap on phones. Quiet buttons and fine print in a title bar take the bar's text colour, since muted grey is 4.4:1 there.
- **Body:** slate, 10px 12px padding.
- **State variant:** the title bar fills with the tone colour and Ink text; the body gets a 14% tone gradient and a tone ring (Tonight verdict).
- **Dropdown inside:** add `.is-open` so it can spill out.

### Buttons
- **Shape:** 8px radius, 1px control-outline border, slate fill, Barlow 600, padding 4px 10px.
- **Primary:** `button.primary`, `a.primary` or a submit button: teal fill and border, Ink text, 700, bevel. Hover mixes 15% white.
- **Hover:** default buttons go to raised slate with a text-coloured border.
- **Disabled:** 55% opacity, struck through, not-allowed cursor (strike = "not available now"). A disabled lit button goes unlit instead: raised slate, hairline border, muted text, no strike, so no teal shows that does nothing.
- **Destructive:** red outline and red text, never filled.
- **Quiet:** `button.quiet`: no border or fill, muted text; hover fills raised slate. For secondary actions next to a primary.
- **Icon:** `button.icon`: a 32px square (44px on phones) holding one `<Icon>`; always with an `aria-label`.
- **Pressed:** the lit button moves down 1px and its bevel thins.
- **Focus:** 2px glass-link outline, 2px offset, on every focusable element. On a `.row` inside `.win-body.is-flush` the ring sits inside (-2px), since the window clips its edges.

### Inputs / Fields
- **Style:** slate fill, 1px control-outline border, 8px radius, muted placeholder, inherits font and colour.
- **Focus:** the global focus ring; caret is glass-link.
- **Error:** message in close-button red text next to the field.
- Number inputs are sized to their content (about 4.5 to 6em).

### Stickers (state labels)
Small uppercase tags: 1.5px border in the tone, 5px radius, Barlow 700 0.75rem. **Filled** (tone fill, Ink text) = active now; **outlined** = heads-up. Tones: danger, warn, ok, info, unverified, plain (muted). The text always says the state.

### Chips and segmented toggles
- **Filter chips** (Inventory categories): pills, 1.5px border in the category colour, 14% tint, count in bold; `aria-pressed="true"` fills with the colour and Ink text ("all"/"none" use selection grey and white).
- **Segmented control** (`.seg`: Modules modes and goals, pick-one settings): buttons in one hairline-bordered tray on the backdrop colour; the pressed one is filled.
- **Selected state:** one for all of them, a solid fill (`--chip` colour + `--chip-ink`, else selection grey + white). Shared `.chip` class and global `:where(button[aria-pressed="true"])`; see Consistency rule 11.

### Footer disclosure
`details.disclosure`: slate bar, muted 44px summary with a drawn chevron, hairline under it when open. See Consistency rule 10. A fold inside a window is `details.fold`: the same drawn chevron, smaller, no bar.

### Tables
Collapsed borders, 6px 8px cells, hairline under each row. Column heads use the Label style in muted. Expandable rows open a details row on a darker 45% backdrop tint with a small definition grid. Wide tables scroll inside a wrapper.

### Navigation
- **Tool list** (`nav.app-tabs` of `a.app-tab`): icon, name, live figure. Rows are 36px, 8px radius, Barlow 600 0.95rem; hover fills slate; the current tool (`aria-current="page"`) fills selection grey with white text and icon.
- **Live figures** (`.app-tab-badge`, from `src/lib/navStatus.ts`): warnings on Tonight, item count, things to buy, bay kJ, spare modules, power state. Muted by default, a state tone when it is a warning or an all-clear; white on the current row. The full words ride in a tooltip and for screen readers. The figures never contradict a page: Tonight's count is every warning its verdict and tags carry, the bay's shortfall included; Energy shows "Runs dry" (red) or "Soon" (orange) from its own verdict, and "OK" (green) only while the bay feeds its machines in full. While the bay is short and no battery runs dry within a week, Energy shows when the first one does ("8 nights") as a plain figure, since a green OK beside an orange shortfall reads as a contradiction.
- **One name per tool, everywhere:** Tonight, Inventory, Chemicals, Machine Bay, Modules, Energy, Reference. Copy never calls them Items, Recipes, Bay or Wiki.
- **Rail:** icon over the name at 0.7rem; a long name takes two lines ("Machine / Bay"). Figures hide. Only Tonight keeps a mark: its count of warnings as a small pill on its icon, in the warning's tone (Ink text), because Tonight's page explains every warning. No other tool shows a dot.
- **Phone bar:** 60px, four tools and **More** (52px tabs, names at 0.75rem). More opens a sheet over the bar's right end with Modules, Energy and Reference as full rows with their figures; it closes on a pick, Escape or a tap outside. More always keeps its three-dot icon; while one of those three is open it is lit in the current fill and its label names that tool ("Energy"), and screen readers hear "Energy, more tools". Tonight's count pill is the bar's only mark.
- **Bay figure:** the nav shows the bay's total ("66 kJ"), orange while the bay leaves machines short (the tooltip says by how much), green otherwise. That tone is the tool's state; on the pages the total is text colour and the state rides on the machines figure (see "Power words").
- **Number keys:** `1` to `7` open a tool, in list order, from anywhere outside a field or the save dialog. Pages never bind digits.
- **Search** (`src/lib/HeaderSearch.tsx`): combobox, `/` or Ctrl/Cmd + K. Full field in the panel with a `.kbd` hint; a 44px icon in the rail and on phones that opens over the page when focused. Results float in a raised-slate popover, the kind in small caps at the right, selected hit in selection grey.
- **Save status** (`src/lib/save/SaveLoader.tsx`): one quiet row at the foot of the panel, under a gridline: the save icon, "Load my save" / "Load a newer save" in 600, and under it the loaded file and how long ago (or "No save loaded yet"). Quiet on purpose, so an empty page's own "Load my save" is the loud one. Icon only in the rail and on phones. It opens the loader as a modal `<dialog>` styled as a window.
- **Loading a save's bay** writes the Machine Bay and fills Energy's Power monitor from it (the same rule as Energy's "Use my bay"); one Undo in the dialog reverts both.
- **Icons:** `<Icon name>` from `src/lib/Icon.tsx`: one set, 20px grid, 1.75 stroke, round joins (`generator` is the casing with a bolt). No emoji or Unicode glyphs as icons.

### Primitives (shared classes in `src/index.css`)
Pages build from these and do not redefine them.
- **`.split`** (+ `.split-aside`, `.is-left`, `--aside`): work area plus a sticky side column from 960px.
- **`.stack`**: 16px vertical rhythm.
- **`.toolbar`** (+ `.toolbar-end`): a wrapping row of controls above a tool.
- **`.seg`**: segmented control, pick one; buttons carry `aria-pressed`. Filter chips stay `.chip`.
- **`.rows` / `.row`** (+ `.row-main`, `.row-end`): dense list rows, 44px minimum, hairline between; `a.row` or `button.row` when the whole row acts. Use inside `.win-body.is-flush`.
- **`.stats` / `.stat`**: a Label over a Figure.
- **`.meter`**: an 8px bar; `--value` sets the fill, a tone class its colour; the numbers are always said in text beside it.
- **`.callout`** + tone: a note that must be read: full 1.5px border and 10% tint. Never a side stripe.
- **`.empty`** (+ `.is-dashed`): the empty state of rule 7.
- **`.field`**: a label over a control.
- **`.win.verdict`** (+ `.verdict-say`, `.verdict-sub`, `.verdict-tags`, `.verdict-actions`): the one verdict per tool.
- **`.scroll-pane`**: an inner scroll area (give it a `max-height`) whose top and bottom shadows show only while there is more that way. `--pane-bg` if it sits on something other than slate.
- **`.when-wide` / `.when-narrow`**: the long and short face of a label, switching at 1180px; the full words stay in `aria-label` or `title`. **`.when-split` / `.when-stacked`** switch at 960px, where `.split` goes side by side ("Pick a recipe on the left" / "above"). **`useWide()`** (`src/lib/useWide.ts`) is the same 960px test for a page that changes markup there.
- **`.sticker.is-dot`**: a 10px dot in the tone for dense table rows, with the word in `title` and visually-hidden text; a legend or column head names it.
- **`.find.is-block`**: a find field stacked in a column (no flex growth).
- **`jumpTo(el, focus?)`** (`src/lib/jump.ts`): scroll an element into view (smooth unless reduced motion) and focus it without a second jump. **`noBreak(s)`** (`src/lib/format.ts`): keeps "1-4 kJ" and "45 °C" on one line.
- **Buttons:** `.primary` (lit), `.quiet` (text button), `.danger` (red outline), `.icon` (32px square, 44px on phones, needs an `aria-label`).
- **`.action-bar`** (+ `.has-action-bar`): phones only, the page's primary action pinned above the tab bar.
- **Small parts:** `.sticker`, `.chip`, `.swatch`, `.kbd`, `.label`, `.fine`, `.muted`, `.big-num`, `.price`, `.table-wrap` (give a wide one `tabIndex={0} role="region"` and a label), `.scroll-row`, `details.disclosure`.
- **`label.find`**: the "filter what is on this page" field: search icon, `input[type=search]` with a placeholder, a quiet clear button that shows once something is typed. 36px, 44px on phones. The app search in the side panel is a different thing and keeps its own style.
- **`.stepper`** (+ `.is-boxed`): minus, count, plus. 28px buttons, 44px on phones, where a typed count is 44px wide padding included. Quiet in long lists; boxed when it is the row's one control. The count is a `<b>`, or an input when it can be typed.
- **`details.fold`**: a fold inside a window ("Why", "Generator settings", "Space limit and money", "How this is worked out"): muted 0.85rem summary with a small drawn chevron.
- **`p.undo-line`** + **`button.link`**: what just happened and its way back ("Removed Blender. Undo"). Kept mounted and empty so it is announced; Undo takes focus. `button.link` is also the in-page jump. On phones its 44px target is an invisible pseudo-element, so a link never stretches the title bar, heading or line it sits in; pages add no offsets for it.
- **`dl.facts`**: label and value pairs in a side column, hairline between.
- **`.icon-plate`**, **`.fig`**: the icon at the head of a link row (a 14% wash of the row's tone, 24% on hover; Tonight's rows), and a figure with its unit at the end (Chemicals' steps).
- **`.flash`**: a value that just changed; colour only, 900ms. **`mark`**: the matched part of a name while finding.
- **`colorOfPart(item)`** (`src/lib/partColor.ts`): the colour of a bay part, wherever it is drawn. **`partNo(items, item)`** (`src/lib/partNo.ts`): " 2" for the second part of a repeated name in reading order, so "Hydroponic System 2" is the same tile on the Bay, its results, Tonight's list and Tonight's picture.
- **`.unit`**: a unit inside an uppercase sticker or label keeps its case ("SHORT 28 kJ").
- **Row ends** (one per row type, the same on every breakpoint): a row that opens something ends in an optional `.fig` and `<Icon name="arrow" className="row-go" />` (anywhere inside the row) (it nudges 2px on hover and focus); a row you pick to add ends in `.row-add`, a quiet 28px plus plate that lights teal while the row is pointed at or focused (the row's `aria-label` says "Add …"); a row with a count ends in a `.stepper`. No words in the end slot except a figure. One exception: Tonight's "Your night" rows link to a tool, and a row with no figure yet shows its step there in muted words ("Pick what to make", "Add items") before the arrow, because the row is the step. A listbox option row (`li[role=option].row` under a combobox, Energy's machine picker) lights its plate under the pointer and while it is the keyboard's pick.
- **`.empty-actions`**: the ways forward in an `.empty`: the lit "Load my save" (when nothing works without a save), then one `button.link` for the by-hand path.
- **`.unlit`**: a submit or lit button that is not this view's one action, drawn as a default button.
- **`.page-bar`** (+ `.page-bar-meta`): a page-level mode switch above the first window (no margin of its own inside a `.stack`); its `.seg` is `min(100%, 22rem)` wide with equal buttons on every breakpoint, context text at the right.
- **`.win-sticky`**: a list head (find, chips, column heads) inside a window that stays on screen while the list scrolls with the page. Windows clip with `overflow: clip`, so this sticks to the screen.
- **`.has-key-col`**: a wide table whose first column stays put while the rest scrolls sideways (add `.scroll-row` to the wrapper for the fade).
- **`.undo-line.is-toast`**: on phones the undo line floats above the tab bar (`--toast-lift` raises it over an action bar); in place on wider screens, except under a list long enough to scroll the deleted row far from the window's foot: Inventory keeps it in a zero-height sticky foot (`.inv-float`, page-local until a second list needs it) that floats it near the bottom of the screen.
- **`bayPower()` / `powerSplit()`**, **`machineNames()`**: see "Power words". **`useMedia(query)`**, **`useWide()`** (960px), **`usePhone()`** (640px) in `src/lib/useWide.ts`: the one media hook.
- **`<SourceLinks urls>` / `<SourceLink url>` / `siteName(url)`** (`src/lib/sources.tsx`): a source reads as its site's one name ("Bloxodes wiki", "Whisper of the House"), the full address in the title; several pages of one site link by topic. Reference, Chemicals and Energy all use it; add a site to its map, never a local copy.

### Machine Bay grid (signature)
A darker floor with 1px gridlines at the cell size, cells 22 to 52px. Parts fill with their PART_HUES colour, a 2px top highlight, and Ink labels (a tile with a +N badge drops its label under 40 x 28px; one without a badge keeps it down to 24 x 20px; the key's "On this board" line lists only initials a tile actually shows, and says "Contact" for PowerBloc contact, the full meaning in its tooltip and "How this works"); the selected part gets a white ring. Results list where each kJ comes from, under the machines figure (the page's one hero).

### Power words
The bay's figures use the same words on every page, from `bayPower(items)` (`src/lib/bayPower.ts`); pages never recompute them.
- **Total:** "{kj} kJ a night", what the bay makes. The nav figure, the Bay's title bar, Tonight's bay card title bar. Text colour on pages.
- **Machines:** "{fed} of {need} kJ to machines", each machine capped at what it draws. The state figure: orange while short, green when fed. The Bay's hero.
- **Shortfall:** "{short} kJ short a night" (Tonight's verdict); "SHORT {short} kJ" as a sticker.
- **The split:** `powerSplit()` = "66 kJ a night: 46 to machines, 20 to cells and other parts". Wherever the total and the machines figure share a screen, the split appears once, so the numbers visibly add up.
- A machine's own "+2 kJ of 15" is orange while it gets less than it draws, on the Bay as on Tonight ("2 of 15 kJ").
- **Machine names:** repeated machines are numbered in the bay's reading order ("Water Purifier 2", `partNo`). Energy shows the same names through `machineNames(rows, bayItems)` (display only; stored names stay plain, because Energy matches by them).

### Status rows and verdicts
- **Verdict card** (`.win.verdict`): one per tool at most. Anatomy: `.verdict-say` (the answer, short: "28 kJ short a night"), `.verdict-sub` (one muted line on what it means, never an instruction), `.verdict-tags` (at most three stickers, none repeating the action), `.verdict-actions` (the one teal action and a fine hint; 44px on phones). **`.verdict.is-wide`**: a verdict that spans the page (Tonight, Energy) puts the answer and meaning on the left and the action at the end of the line from 960px; a verdict inside a column (Modules' plan) stays stacked. Red, orange and green fill the title bar, tint the body and ring the window; any other state (can't tell yet, nothing loaded) is neutral: grey title bar, plain body, the window shadow.
- **Status rows** (Energy machines): 1.5px tone border at 70%, 8% tone tint on raised slate, a big coloured figure left, name and gauge centre.

## Consistency rules

Every page designer follows these, so seven tools read as one app.

1. **One primary action per tool.** Exactly one teal button visible per tool view (Bay: arrange, then Apply on a proposal; Energy: Set power use while a draw is unknown, Use my bay while the list is empty and a bay exists, Load my save while both are empty; Modules shop: Plan my shop; Tonight: the verdict's next-step link; when the bay is short and nothing else needs doing it is "Arrange my bay", even though the bay card's "Open Machine Bay" row goes to the same tab: the verdict names the job, the row opens the tool). Everything else is a default slate button or a link. The side panel's "Load my save" is app chrome and does not count. Caution: every `type="submit"` button is teal by default, so a secondary add/save form shown beside the tool's primary action (for example "Add to bay") must be styled as a default button or kept inside a collapsed section.
2. **Intro, then tool. No visible page heading.** Every tab opens with `<h2 className="visually-hidden">Tab name</h2>` (the side panel already names the page, highlighted), then its first window: no lead sentence and no paragraphs above the controls, because every tool's first window says what it answers (a verdict, a list title, an empty state). Any h2/h3 that is shown is Barlow 700 from the global style; never set Pixelify on a heading.
3. **Help is fine print or folded.** Hints and sources use the Fine style (0.85rem, muted) next to the thing they explain. Longer "how this works" goes in the footer disclosure (rule 10).
4. **Advanced options are collapsed.** Settings beyond the defaults live in a `<details>` ("More options", "Advanced") below the main controls, closed by default.
5. **Status is a sticker or a tinted row.** Use the six sticker tones for inline state; use the verdict card or tone-bordered rows for whole-item state. Never colour alone, never a new state colour.
6. **Unverified is lavender, always labelled.** Any value not confirmed from a source gets the unverified sticker or tone and stays editable.
7. **Empty states teach the next step, one way.** `.empty` centred in the window body: one bold line saying what's missing, one muted line, then `.empty-actions`. When nothing on the page works without a save, "Load my save" is the view's lit button (`button.primary`, `openSaveLoader()`) and the by-hand path is one `button.link` ("or add an item by hand"); any other submit on the view takes `.unlit`. Placeholders for missing content use a dashed hairline box.
8. **Containers are windows.** New groups go in `.win` with a title bar; don't invent new card styles or reach for bare bordered divs.
9. **Numbers that answer are big.** The headline figure of a tool uses Big number and its state colour; the same figure may also ride in the title bar meta.
10. **One footer disclosure.** "How this works / sources", "Edit recipes", "Edit categories", "Import / export", "Notes and corrections", "Reset / example" and other page-level folds below the tool's windows are `<details className="disclosure"><summary>Label</summary>…</details>`: a slate bar, 44px tall summary in muted Barlow 600 with a drawn chevron (rotates on open), a hairline under the summary when open, 16px above the first and 8px between stacked ones. Delete the page's own margin, background, `win`/`win-title` classes, chevron icons and summary rules for these. Small folds inside a window ("Why?", "Where's my save?", "Generator settings", "Space limit and money", "How this is worked out") are `<details className="fold">`: the muted summary with a small drawn chevron, never the browser's marker. Never a Pixelify title bar as a disclosure.
11. **One selected state for toggles.** Every `aria-pressed` chip, pill or segmented button shows "on" as a solid fill. Neutral toggles fill selection grey with white text; coloured chips (category, stat, machine) set `--chip: <their colour>; --chip-ink: var(--ink)` and fill with that colour. The global `:where(button[aria-pressed='true'])` rule does it: delete the page's own `[aria-pressed='true']` rule (and any outline-only or inset-ring variant) to adopt it. New chips use `class="chip"` (pill, 1.5px border in `--chip`, 14% tint, 30% on hover). Unpressed never looks filled.
12. **One verb pair for power.** A link that takes the player to Energy says **"Check power"**. Loading a save fills Energy from the bay by itself; the Energy button that reads the Machine Bay says **"Use my bay"** (teal, only while the list is empty), and its refresh says **"Use my bay again"** (a default button). A machine without a known draw: **"Set power use"**. Don't coin new phrasings for these.
13. **Money.** Item worth and profit stay plain numbers until a source confirms they share the in-game price unit; Reference prices keep their sourced wording ("200 Credits"). Don't add a currency word on a guess.
14. **Save loading.** The side panel's save row is the app's one loader and the only place the loaded file is named. Pages open it with `openSaveLoader()` (an empty state offers "Load my save" as its lit button, rule 7) and never add a second loader, a save file line, or "Load a newer save".
15. **Primitives first.** Layout and components come from the shared classes (see Primitives). A page that needs something new builds it under its own prefix and reports it, so it can be promoted; it never forks a shared class or edits `src/index.css`.
16. **Read the frame's sizes from tokens.** `--sticky-top` for sticky offsets, `--tabbar-h` for anything fixed on a phone, `--gutter` for page padding. No hard-coded copies of the shell's numbers.
17. **One icon set.** `<Icon name>`; a missing icon is drawn in the same 20px grid and 1.75 stroke.
18. **One screen first.** At 1280 x 900 each tool shows its answer and its working surface without scrolling; rows over cards for anything listed.
19. **One of each small part.** Find fields are `label.find`, count controls are `.stepper`, folds in a window are `details.fold`, undo is `p.undo-line` with a `button.link`, a changed value uses `.flash`. A page never keeps its own copy.
20. **One colour per part.** The Bay and Tonight colour every drawn part and its swatch with `colorOfPart(item)`, so a PowerBloc is the same teal on both. Energy's swatch is the bay part's own colour when that machine sits in the player's bay, and its module's colour otherwise; Reference keeps the colours its module works out.
21. **Titles as typed.** Window titles are sentence case, never capitals; units keep their case (kJ, ml).
22. **Summaries before controls.** When a list repeats the same controls on every row (Modules, Whole shop; Energy's numbers), a row shows its current settings as text and opens its controls on demand, with one "Edit all" toggle for the whole list.
23. **Answer first.** A tool opens on its answer in a few words ("28 kJ short a night", "DNA Manipulator runs dry in 10 nights"), then one line on what it means, then one action. An instruction never shares the answer's sentence.
24. **One of each per screen.** One instance of each action, figure and name on a screen: no sticker that repeats its button ("Power not checked" beside "Check power"), no total shown three times, no second loader. Empty values: in a dense table cell, one marker, "—" (muted) with a `title` saying "None (sourced)" or "Not known"; in cards and prose, the words "None" or "Not known". Never blank.
25. **No dead canvas.** See Layout.
26. **State colours are for state.** Green, orange, red and lavender colour a figure only when the figure is that state. Prices, draws, footprints and the bay's total are text colour.
27. **One power story.** The bay's figures use the "Power words" everywhere, from `bayPower()`; where the total and the machines figure share a screen, the split line shows once.
28. **One name per machine.** A repeated machine carries its bay number ("Water Purifier 2") on every page that lists it.
29. **One fold per place.** On the backdrop a fold is `details.disclosure`; inside a window body it is `details.fold`. A bare fold on the backdrop is a bug; help about one window lives inside it.
30. **One ending per row type.** See "Row ends" in Primitives; the same ending on every breakpoint.
31. **Primary lists scroll with the page.** See Layout. Check each tab's `--full` capture at 1280 x 900 and 1000 x 800.

## Do's and Don'ts

### Do:
- **Do** use the `:root` tokens in `src/index.css` for every colour, radius and spacing value; they are the user's chosen theme and are law.
- **Do** space in multiples of the 8px cell.
- **Do** put Ink (#13161a) text on any bright fill and check 4.5:1 for all text.
- **Do** keep the 2px teal focus ring visible on everything keyboard-reachable, with a keyboard path for every drag.
- **Do** set numbers in Barlow with tabular figures, including inside title bars.
- **Do** test at 1280 x 900 (side panel), 1000 x 800 (rail) and 375 x 812 (bottom bar): no horizontal overflow, wide tables scroll in their own box.
- **Do** keep motion to state changes, with a reduced-motion path.

### Don't:
- **Don't** use Pixelify Sans for body, buttons, inputs, tables or numbers.
- **Don't** add a second teal-filled button to a tool, or use teal for state.
- **Don't** swap fonts, palette or world, add a light theme, or bring back the pharmacy-label look (Archivo, yellow stickers).
- **Don't** copy game art, logos or branding.
- **Don't** use part hues outside the bay and machine swatches.
- **Don't** show state by colour alone.
- **Don't** fill destructive buttons red; outline them.
- **Don't** lay a list out as a grid of same-size cards, or mark a box with a stripe down one side.
- **Don't** put `transform`, `filter` or `contain` on a page root.
