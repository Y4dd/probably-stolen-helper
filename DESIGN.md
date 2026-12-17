---
name: Probably Stolen Helper
description: Lit slate. The Machine Bay window, lit up, as a dark companion app for planning nights.
colors:
  backdrop: "#1d2023"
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
  battery-orange: "#f2a33a"
  battery-green: "#86e05f"
  trim-lavender: "#c9a7e8"
  bay-floor: "#16181b"
  bay-gridline: "#2b3035"
typography:
  brand:
    fontFamily: "Pixelify Sans, Barlow, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 700
    lineHeight: 1.15
  title-bar:
    fontFamily: "Pixelify Sans, Barlow, system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.03em"
  verdict:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "clamp(1.75rem, 1.2rem + 2.2vw, 2.9rem)"
    fontWeight: 700
    lineHeight: 1.05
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
  cell: "8px"
  cell-2: "16px"
  cell-3: "24px"
  cell-6: "48px"
  page: "1040px"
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
    padding: "6px 12px"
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
    padding: "6px 14px"
  tab-current:
    backgroundColor: "{colors.selection-grey}"
    textColor: "{colors.text}"
---

# Design System: Probably Stolen Helper

## Overview

**Creative North Star: "The Machine Bay, Lit Up"**

The app is the game's Machine Bay window with the lights on: slate panels floating on a near-black backdrop, each tool a rounded window with a grey title bar, bevelled buttons, and one lit teal control that says "do this next". It is a dark, dense, operational tool for a player with the game on the main screen and this on a second monitor or a phone in a dim room. Answers come first, explanation second, power options last and folded away.

Character comes from three places only: the pixel face on the app name and window title bars, the state colours borrowed from batteries and the close button, and the bright part colours on the bay grid. Everything else is plain Barlow on slate, tabular figures, 8px rhythm. Game-inspired, never copied: no game art, logos or branding. Dark only. The earlier "pharmacy label" look (Archivo, yellow stickers) is retired and is an anti-reference.

**Key Characteristics:**
- Slate windows with grey title bars are the one container for every tool.
- Teal is the primary action and focus, and nothing else.
- State is always colour plus words (stickers say "RUNS DRY", not just red).
- Numbers are Barlow, tabular, and big when they are the answer.
- Phone: tabs become a fixed bottom bar in the thumb zone.

## Colors

A cool slate neutral ramp, one teal accent, four battery-and-warning state colours, and a bright part palette reserved for the bay.

### Primary
- **Machine-Glass Teal** (machine-glass-teal): the primary action button of each tool, `accent-color` for checkboxes and ranges, the current-step highlight. Text on it is Ink.
- **Glass Link Teal** (glass-link): links, focus rings, caret, text selection, and the "info" state tone.

### Tertiary (state)
- **Close-Button Red** (close-button-red): runs dry tonight, errors, destructive buttons (outlined red, never filled).
- **Battery Orange** (battery-orange): soon, low, needs attention.
- **Battery Green** (battery-green): fine, enough, positive kJ figures in title bars.
- **Trim Lavender** (trim-lavender): unverified game data. Every unverified value carries it with the word "unverified".

### Neutral
- **Backdrop** (backdrop): page background behind windows.
- **Slate Panel** (slate-panel): window bodies, inputs, default buttons, the phone tab bar.
- **Slate Raised** (slate-raised): hover fill, dropdowns, nested rows.
- **Title-Bar Grey** (title-bar-grey): window title bars.
- **Hairline** (hairline): dividers and table rules inside panels.
- **Control Outline** (control-outline): input and button borders (3.5:1 on a panel), the phone tab bar's top edge.
- **Selection Grey** (selection-grey): current tab, selected search hit, pressed "all" chips; text on it is white.
- **Text** (text) and **Muted** (muted): primary and secondary text; muted passes 4.5:1 on slate.
- **Ink** (ink): text on any bright fill (teal buttons, filled stickers, bay parts, state title bars).
- **Bay Floor / Gridline** (bay-floor, bay-gridline): the bay grid's own darker floor and 1px cell lines.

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

**Character:** a pixel accent worn like a nameplate over a clean, slightly condensed grotesque that reads well small and dim. Tabular figures are on globally (`font-variant-numeric: tabular-nums` on :root).

### Hierarchy
- **Brand** (700, 1.5rem, 1.1; 1.15rem on phones): the app name in the header. Pixelify.
- **Headline** (700, 1.6rem h2 / 1.1rem h3, 1.15, -0.01em, balanced wrap): page and section headings. Barlow, never Pixelify.
- **Title bar** (700, 0.95rem, uppercase, 0.03em): window title bars. Pixelify.
- **Verdict** (700, fluid 1.75 to 2.9rem, 1.05): Tonight's one-line verdict. Barlow, coloured by state.
- **Big number** (700, 2.25rem, 1): headline figures (kJ, nights, totals), coloured by meaning. Title-bar figures are Barlow 700 1.25rem.
- **Body** (400, 1rem, 1.5): prose capped at 60ch inside main (not inside window lists).
- **Fine** (400, 0.85rem, 1.35, muted): hints, sources, footnotes.
- **Label** (700, 0.8rem, uppercase, 0.05em, muted): table column heads, tray group labels.
- **Sticker** (700, 0.75rem, uppercase, 0.05em): state stickers.

### Named Rules
**The Nameplate Rule.** Pixelify Sans appears only on the app name and window title bars. Never headings, body, buttons, inputs or tables.

**The Honest Digits Rule.** Any number, even inside a title bar, is set in Barlow: Pixelify's 2 reads as an 8 at small sizes.

## Layout

A single centred column, max 1040px, 16px side padding. Spacing is multiples of the 8px cell (8, 12, 16, 24, 48); window body padding is 10px 12px. The header is one wrapping row: app name pushed left, search (up to 16rem) and "Load my save" right; the save panel drops onto its own full-width row beneath. Tabs sit under the header on a hairline.

Tools lay out as grids of windows: one column by default, two at 900px+ where a tool has input and result sides (Chemicals, Inventory work area). The Machine Bay is a workbench: controls and a sideways-scrolling parts tray on top, the grid as large as fits (cells 22 to 52px, sized from the container width and 72vh), results beside it on wide screens and under it on narrow ones.

At 640px and below: compact header (name on its own line, search flexes), tabs become a fixed bottom bar with every tab visible using short labels, 10px vertical tap padding, safe-area inset, and main gets 72px bottom padding so nothing hides under it. Nothing may overflow horizontally at 375px; wide tables scroll inside their own wrapper.

## Elevation & Depth

Hybrid: tonal layering does most of the work (backdrop, slate, raised slate, title-bar grey), and windows get one soft drop shadow plus a 1px top highlight that reads as a bevel. Buttons get an inset bottom shade. State cards add a tone ring instead of more shadow.

### Shadow Vocabulary
- **Window** (`box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.05), 0 6px 18px rgb(0 0 0 / 0.35)`): every window.
- **Verdict ring** (`box-shadow: inset 0 0 0 2px var(--tone), 0 8px 24px rgb(0 0 0 / 0.4)`): the Tonight verdict and Energy verdict (1.5px, 55% tone).
- **Popover** (`box-shadow: 0 8px 24px rgb(0 0 0 / 0.45)`): search results and other dropdowns.
- **Bevel** (`box-shadow: inset 0 -2px 0 rgb(0 0 0 / 0.25)`): primary buttons.

### Named Rules
**The One Shadow Rule.** Windows share one shadow. Depth beyond that is tone and rings, not bigger shadows.

## Shapes

Gently rounded everywhere. Controls, tabs and inner panels use 8px; windows 10px with `overflow: hidden` so the title bar takes the top corners; stickers a tighter 5px; filter chips and segmented toggles are full pills. Borders are 1px for controls and hairlines, 1.5px for stickers, chips, tabs and state rows. Empty placeholders use a 1.5px dashed hairline. Bay parts are crisp cell-aligned blocks with 2px inner rounding on tray previews.

## Components

### Windows (cards with title bars)
The one container. Markup: `section.win > .win-title (span title, span.win-meta) + .win-body`.
- **Title bar:** title-bar grey, Pixelify uppercase title left, `.win-meta` right in Barlow 600 0.85rem; a key figure inside it is `<b>` at 1.25rem in green (recolour with `--tone`).
- **Body:** slate, 10px 12px padding.
- **State variant:** the title bar fills with the tone colour and Ink text; the body gets a 14% tone gradient and a tone ring (Tonight verdict).
- **Dropdown inside:** add `.is-open` so it can spill out.
- The Bay keeps a duplicate (`.bay-win`, `.bay-wt`); treat it as the same component.

### Buttons
- **Shape:** 8px radius, 1px control-outline border, slate fill, Barlow 600, padding 4px 10px.
- **Primary:** `button.primary`, `a.primary` or a submit button: teal fill and border, Ink text, 700, bevel. Hover mixes 15% white.
- **Hover:** default buttons go to raised slate with a text-coloured border.
- **Disabled:** 55% opacity, struck through, not-allowed cursor (strike = "not available now").
- **Destructive:** red outline and red text, never filled.
- **Focus:** 2px glass-link outline, 2px offset, on every focusable element.

### Inputs / Fields
- **Style:** slate fill, 1px control-outline border, 8px radius, muted placeholder, inherits font and colour.
- **Focus:** the global focus ring; caret is glass-link.
- **Error:** message in close-button red text next to the field.
- Number inputs are sized to their content (about 4.5 to 6em).

### Stickers (state labels)
Small uppercase tags: 1.5px border in the tone, 5px radius, Barlow 700 0.75rem. **Filled** (tone fill, Ink text) = active now; **outlined** = heads-up. Tones: danger, warn, ok, info, unverified, plain (muted). The text always says the state.

### Chips and segmented toggles
- **Filter chips** (Inventory categories): pills, 1.5px border in the category colour, 14% tint, count in bold; `aria-pressed="true"` fills with the colour and Ink text ("all"/"none" use selection grey and white).
- **Segmented toggles** (Modules modes, traits): pills on raised slate with a hairline border; the pressed one is filled.
- **Selected state:** one for all of them, a solid fill (`--chip` colour + `--chip-ink`, else selection grey + white). Shared `.chip` class and global `:where(button[aria-pressed="true"])`; see Consistency rule 11.

### Footer disclosure
`details.disclosure`: slate bar, muted 44px summary with a drawn chevron, hairline under it when open. See Consistency rule 10.

### Tables
Collapsed borders, 6px 8px cells, hairline under each row. Column heads use the Label style in muted. Expandable rows open a details row on a darker 45% backdrop tint with a small definition grid. Wide tables scroll inside a wrapper.

### Navigation
- **Desktop tabs:** text links, 8px radius, 6px 14px, Barlow 600 0.95rem; hover shows a control-outline border; the current tab (`aria-current="page"`) fills selection grey with white text.
- **Phone bottom bar:** fixed, slate, control-outline top edge, equal-width tabs with short whole-word labels at 0.75rem (Tonight, Items, Recipes, Bay, Modules, Energy, Wiki; checked at 375px). Never clipped abbreviations like "Chem" or "Ref".
- **Header search:** combobox; results float in a raised-slate popover, selected hit in selection grey.

### Machine Bay grid (signature)
A darker floor with 1px gridlines at the cell size, cells 22 to 52px. Parts fill with their PART_HUES colour, a 2px top highlight, and Ink labels; the selected part gets a white ring. The parts tray scrolls sideways under tiny uppercase group labels. Results list where each kJ comes from, with the total in the title bar in green.

### Status rows and verdicts
- **Verdict card:** one per tool at most, tinted and ringed in its state tone (red tonight, orange soon, green ok, teal unknown), with a big Barlow statement.
- **Status rows** (Energy machines): 1.5px tone border at 70%, 8% tone tint on raised slate, a big coloured figure left, name and gauge centre.

## Consistency rules

Every page designer follows these, so seven tools read as one app.

1. **One primary action per tool.** Exactly one teal button visible per tool view (Bay: arrange, then Apply on a proposal; Energy: Use my bay; Modules shop: run; Tonight: the verdict's next-step link). Everything else is a default slate button or a link. The header's "Load my save" is app chrome and does not count. Caution: every `type="submit"` button is teal by default, so a secondary add/save form shown beside the tool's primary action (for example "Add to bay") must be styled as a default button or kept inside a collapsed section.
2. **Intro, then tool. No visible page heading.** Every tab opens with `<h2 className="visually-hidden">Tab name</h2>` (the tab bar already names the page, highlighted), then at most one lead sentence as `<p className="page-lead">` (muted body text, 16px below) saying what the tool answers. No paragraphs above the controls. Tabs whose first window already says it (Tonight's verdict, Energy's verdict) skip the lead. Any h2/h3 that is shown is Barlow 700 from the global style; never set Pixelify on a heading.
3. **Help is fine print or folded.** Hints and sources use the Fine style (0.85rem, muted) next to the thing they explain. Longer "how this works" goes in the footer disclosure (rule 10).
4. **Advanced options are collapsed.** Settings beyond the defaults live in a `<details>` ("More options", "Advanced") below the main controls, closed by default.
5. **Status is a sticker or a tinted row.** Use the six sticker tones for inline state; use the verdict card or tone-bordered rows for whole-item state. Never colour alone, never a new state colour.
6. **Unverified is lavender, always labelled.** Any value not confirmed from a source gets the unverified sticker or tone and stays editable.
7. **Empty states teach the next step.** Centred in the window body, one bold line saying what's missing, one muted line, and the tool's primary action (usually Load my save or add an item). Placeholders for missing content use a dashed hairline box.
8. **Containers are windows.** New groups go in `.win` with a title bar; don't invent new card styles or reach for bare bordered divs.
9. **Numbers that answer are big.** The headline figure of a tool uses Big number and its state colour; the same figure may also ride in the title bar meta.
10. **One footer disclosure.** "How this works / sources", "Edit recipes", "Edit categories", "Import / export", "Notes and corrections", "Reset / example" and other page-level folds below the tool's windows are `<details className="disclosure"><summary>Label</summary>…</details>`: a slate bar, 44px tall summary in muted Barlow 600 with a drawn chevron (rotates on open), a hairline under the summary when open, 16px above the first and 8px between stacked ones. Delete the page's own margin, background, `win`/`win-title` classes, chevron icons and summary rules for these. Small folds inside a window ("Why?", "Where's my save?", "Generator settings", "Space limit and money", "How this is worked out") stay plain `<details>` with the default muted summary. Never a Pixelify title bar as a disclosure.
11. **One selected state for toggles.** Every `aria-pressed` chip, pill or segmented button shows "on" as a solid fill. Neutral toggles fill selection grey with white text; coloured chips (category, stat, machine) set `--chip: <their colour>; --chip-ink: var(--ink)` and fill with that colour. The global `:where(button[aria-pressed='true'])` rule does it: delete the page's own `[aria-pressed='true']` rule (and any outline-only or inset-ring variant) to adopt it. New chips use `class="chip"` (pill, 1.5px border in `--chip`, 14% tint, 30% on hover). Unpressed never looks filled.
12. **One verb pair for power.** A link that takes the player to Energy says **"Check power"**. The Energy button that reads the Machine Bay says **"Use my bay"**, and its refresh says **"Use my bay again"**. A machine without a known draw: **"Set power use"**. Don't coin new phrasings for these.
13. **Money.** Item worth and profit stay plain numbers until a source confirms they share the in-game price unit; Reference prices keep their sourced wording ("200 Credits"). Don't add a currency word on a guess.
14. **Save loading.** The header "Load my save" / "Load a newer save" is the app's one loader; on Tonight it renders quiet (`.save-loader-toggle.is-quiet`, muted text button) because the hero offers it. Pages open it with `openSaveLoader()` and never add a second loader panel.

## Do's and Don'ts

### Do:
- **Do** use the `:root` tokens in `src/index.css` for every colour, radius and spacing value; they are the user's chosen theme and are law.
- **Do** space in multiples of the 8px cell.
- **Do** put Ink (#13161a) text on any bright fill and check 4.5:1 for all text.
- **Do** keep the 2px teal focus ring visible on everything keyboard-reachable, with a keyboard path for every drag.
- **Do** set numbers in Barlow with tabular figures, including inside title bars.
- **Do** test at 375px: bottom tab bar, no horizontal overflow, wide tables scroll in their own box.

### Don't:
- **Don't** use Pixelify Sans for body, buttons, inputs, tables or numbers.
- **Don't** add a second teal-filled button to a tool, or use teal for state.
- **Don't** swap fonts, palette or world, add a light theme, or bring back the pharmacy-label look (Archivo, yellow stickers).
- **Don't** copy game art, logos or branding.
- **Don't** use part hues outside the bay and machine swatches.
- **Don't** show state by colour alone.
- **Don't** fill destructive buttons red; outline them.
