# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: the owner, a *Probably Stolen* player, using it alongside the game to plan nights, check stock and look things up.
Secondary: the wider player community, once published. Expect players on a second monitor or a phone while the game runs (inferred).

## Product Purpose

A free companion web app of utilities for *Probably Stolen* (a pawnshop / overnight-machines sim): inventory, chemicals and recipes,
Machine Bay layout optimizer, energy and generator planning, a sourced reference, and import from the player's own save file.
Success: a player gets a useful answer (what to buy, how to lay out the bay, what runs dry tonight) in a few clicks without reading docs.

## Positioning

The game is new; its wiki is tedious to search and Steam guides are long and disorganized. This app puts the hard-won, practical
know-how in one organized place and turns it into answers: instead of reading a guide to learn that alcohol should be 5x the dream cap
*in the bottle* (not the bottle's total volume), or that cooking in small batches needs far less alcohol, the player enters what they have
and gets the amounts, steps and reasons. It also works on the player's own game (save import, their bay, their inventory),
which wikis and guides can't. Explain the "why" behind mechanics in plain words where sources allow.

## Operating Context

Used during play sessions, between in-game nights. Data stays in the browser (localStorage); saves are read from
`%USERPROFILE%\AppData\LocalLow\Questing Goose Studio\Probably Stolen\` via a file picker. Hosted on GitHub Pages.

## Capabilities and Constraints

- Static site: Vite + React + TypeScript, no backend, no accounts. Free.
- Feature rich, but every tool must stay easy: one obvious primary action, sensible defaults, pre-made game items instead of typing,
  drag and drop for spatial tools, advanced options collapsed (see PLAN.md "Wave 2").
- Game facts must be sourced; unverified values are labelled and editable. Never invent game data.
- Terms from the game: Machine Bay (Expanded, 11 x 14), PowerBloc, energy cell, kJ, generator / Makeshift Micro Nuclear Reactor, Chem Finisher.

## Brand Commitments

Name: Probably Stolen Helper. Unofficial fan tool; must not imitate the game's or its publisher's branding.

## Evidence on Hand

- `solver/bay_screenshot.png`: the owner's in-game Machine Bay.
- `docs/save-file.md`: save format notes.
- Sourced game data in `src/features/*/data.ts` and `recipes.ts`. No testimonials or usage numbers exist; don't fabricate any.

## Product Principles

1. Useful for the player's own game, not generic trivia.
2. Feature rich, simple on the surface: power is there when needed, hidden when not.
3. Free, no account, data stays on the player's device.
4. Honest data: sourced or clearly marked unverified.

## Accessibility & Inclusion

Keyboard alternatives for drag and drop, labelled controls, visible focus, dark only (the use scene is a dim room, 4.5:1 text contrast). No formal standard set.
