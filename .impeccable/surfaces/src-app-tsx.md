---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

## Scope

Whole app (shell + Tonight + Inventory, Chemicals, Machine Bay, Energy, Reference). Mode: Operate. Replacement world (old look is anti-reference). Code-led.

## Audience and job

A Probably Stolen player between in-game nights, game on the main screen, this app on a second monitor or phone in a dim room. Job: know what to buy, how to lay out the bay, and what runs dry tonight, in a few clicks.

## Constraints

Static site, no accounts, sourced facts with visible "unverified" marks, keyboard and screen-reader access, 375 px phone without overflow, standard web controls.

## Direction contract

THEME: "Lit slate", chosen by the user (Dec 2026). It supersedes the earlier "pharmacy label" contract (Archivo, yellow stickers), which is no longer in force. The game's Machine Bay window, lit up. The tokens in src/index.css :root are law.

OWN-WORLD: Slate panels (--surface) on a near-black backdrop (--bg), grey title bars (--titlebar) on cards, rounded corners (--radius), light bevelled buttons. Pixelify Sans only for the app name and card title bars (pixel accent, never body); Barlow for everything else; tabular figures for amounts. Teal machine glass (--accent) is the primary action and current focus. State colours: --danger red (runs dry, errors), --warn orange (soon), --ok green (fine), --unverified lavender (unverified data). Bright part colours in the bay grid (PART_HUES). Spacing in multiples of --cell (8px). Game-inspired; no game art or branding copied. Dark only.

STORY: Open the app, see Tonight: one dominant card with the night's verdict, then smaller cards for bay, inventory, power and to-buy, each opening its tool. Load a save once from the header. Every tool keeps one obvious primary action; advanced options collapsed.

FIRST VIEWPORT: Compact header (name, search, Load my save) over tabs (bottom bar on phones).

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions

The user tries the preview before anything reaches the live site. Re-roll stays available if the look misses.
