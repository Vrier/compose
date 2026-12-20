# COMPOSE Mobile — architecture (current)

Mobile is **responsive, not a separate build**. The same four entry files
(`teacher*.html`, `student*.html`, plus `index.html`) render a phone layout
when the viewport is narrow — there is no `mobile.html` / `mobile-app.jsx` /
`mobile.css`. Editing any view or style updates desktop and mobile at once.

## How the switch works

`mobile.jsx` exports a `useIsMobile(breakpoint = 760)` hook. `app.jsx` calls it
and branches its render:

- **≤ 760px** (or `localStorage['lc2-force-layout'] === 'mobile'`) → mobile chrome
- **> 760px** (or `…=== 'desktop'`) → desktop 3-column chrome
- empty string / unset → automatic, based on `window.innerWidth`

The override is set by the `Layout` segment of the settings (Automatic,
Phone, Desktop; S98), the one settings body `renderSettingsBody` in `app.jsx`,
shown by the cog's pop-up and, on a phone, by Menu → Settings in a sheet. `setForceLayout()` in `mobile.jsx`
writes the key and dispatches a `resize` so the hook re-evaluates in-tab.

## Mobile UI pieces (all in `mobile.jsx` + `app.jsx`)

- **Derive header** (`mb-dhead`) — collection kicker + worksheet title (tap →
  the switch sheet) and ‹ / › steppers over `flatNav`.
- **Bottom tab bar** (`renderMobileFoot`, S55 slim four-tab bar) — Derive ⋔ ·
  Exercises ☰ · Reference 𝑓 · Menu ⋯. No chip row (retired in S55).
- **Switch-worksheet sheet** (`renderWsSheet`, S59) — a bottom `Sheet` that is
  the desktop worksheet browser at phone size: a `.mb-search` box on top
  (local `mbQuery` state, never the desktop `navQuery`; non-empty → flat
  filtered rows, desktop search semantics), else the sidebar hierarchy —
  textbook families (`mb-fam-head`, caret + total) containing chapter
  collections (`mb-coll-head`), loose collections, classes (with the Leave
  row + empty note) and own versions — driven by the SAME `openFam`/`openColl`
  state and activeCol/activeFam fallbacks as `renderSidebarBody`, so phone and
  desktop remember the same place. `↑ Open a file…` stays at the foot.
- **Exercises tab** (`renderMobileExercises`) — the exercise list over a
  pinned foot bar (`.mb-ex-foot`, S59) mirroring the desktop `colx-foot`
  rules: curated worksheet → `⌗ Code · XXXXXX` (tap copies, ✓ feedback) +
  `▦ QR & link` (CuratedCodeModal); an instructor's own hosted worksheet →
  one `⌗ Code & QR` row (VersionShareModal); class worksheets and /v builds →
  no code rows; `↺ Reset all derivations` below.
- **Menu tab** (`renderMobileMenu`, S56 order + S59 parity) — parallels the
  desktop sidebar: Worksheets (Switch worksheet / My classes / My versions —
  both expandable IN PLACE via `mbExpanded`, versions with an inline ⌗ share
  and an ✎ editor row / ⊕ Unlock / Unlocked with ✕ remove
  split-rows / instructor Full-library rows with ⌗) → Continue (two-line
  desktop-style recents) → Author (editor, scratchpad, ¶ Reading editor,
  import) → Assign & share → Settings (one row, Appearance and layout; the
  settings body in a sheet, S98) → Progress (Your progress, the page with
  saving and restoring a file, S99) → Guide & help (Student help first) →
  Account. The derivation switches are in the View menu of the tree's header
  (a sheet on a phone), beside ⧉, the PNG export (S99).
- **Focus view** (S92, redrawn S94; `TreeView` with `phone`, drawn by
  `FocusStage` and `TreeMap` in `mobile.jsx`) — the Derive tab shows one node
  and its daughters as a piece of the tree, with the tree's own classes
  (`.node-box`, `.node-meaning`, `.node-type-badge`, `.node-rule-tag`, the
  `hl-ready` look) at reading size. Faded and dashed round it (`.ft-ghost`):
  the mother and the nearest sister on each side above (`focusMother`), the
  granddaughters below (`focusInfo(...).kids`); a tap on one moves there. Over
  it, sticky, the **map strip**: the tree's own layout scaled into the strip,
  node labels coloured as in the tree, the words under them, the route from
  the root (`focusRoute`) in the accent colour and a frame round the node and
  its daughters. A crowded tree drops the words, then the labels (dots). The
  strip is one control: a tap goes to the nearest node (a word, to its mother),
  Enter or the corner button opens the whole tree, where a tapped node opens in
  the focus view. A move slides the piece in from the side the new node lies
  on (`focusMoveDir`; none under reduced motion) and is announced in a live
  region (`focusLocation`). A ready node in focus is selected for composing by
  itself, so the dock holds a `FocusPager` (the ready nodes, in reading order;
  swipe or the arrows) over compact rule buttons, and under the pager the
  composed node's own actions (`.focus-acts`: Type-shift or Undo shift, Raise,
  Reset this node). Composing a node moves the focus to its mother if she is
  ready, else to the next ready node. Keys: N and Shift+N step through the
  ready nodes, U goes to the mother. Every derivation opens in the focus view;
  Whole tree lasts for the derivation in hand. Below 760 px of height
  (`shortScreen`) the strip, stage and dock are tighter and the header's
  buttons fold into a ⋯ menu (`.ph-more`).
- **Answer tiles** (S92, reworked S93, the pieces of the formula since S95,
  the answer arranged in place since S96; `usePieces` and `PieceAnswer` in
  `mobile.jsx`, the models and editing in `tiles.js`). A step that asks for a
  result (β-reduction, Predicate Modification, Predicate Abstraction, an aps
  translation written out) makes the formula it starts from selectable where
  the compose line shows it: the unreduced term, the two sisters, the sentence
  to abstract over, the daughters. A tap or click selects the piece under it (a
  binder with its dot, a predicate with its brackets, a name, an operator, else
  the smallest stretch round the token); a tap on the selection widens it to
  the sub-term or bracketed group around it, up to the whole formula, and the
  next tap clears it; shift-click covers from the selection to the click.
  **The answer** is drawn as the formula is (`PieceAnswer`, `.pa-answer`), from
  the text of the answer field, which stays in the page out of sight
  (`.entry-row.pc-on > .entry`): the field is what the keyboard types into,
  what the screen reader reads and what is checked, and the drawing shows its
  cursor and selection. A piece of the formula is dragged to a place in the
  answer (the nearest token edge, by the drawn tokens' `data-s`/`data-e`), put
  in by a tap on its place, or put in at the cursor with **↓ put in**. In the
  answer a tap places the cursor or selects a piece (`LCTiles.loose`, the
  answer read by its shape since it need not parse yet; a tap on the selection
  widens it), and a piece is dragged to another place (`moveSpan`) or out of
  the answer to take it away (`removeSpan`, the ghost marked ✕). Empty
  brackets draw a slot (`.pa-slot`) to drop the argument in. Nothing comes
  from the result: what it adds (the ∧ of Predicate Modification, the new
  binder of Predicate Abstraction, the brackets of an aps quantifier) is typed
  at the cursor, and `& ~ -> \lambda` become their symbols as typed
  (`convertTyped`, once the next character is typed, so `\lambda` is not
  taken for `\l`); the symbol palette stays on a phone too. **⇥ out** steps
  past the next closing bracket and ⌫ deletes the selection or by pieces. On a
  touch screen the field has `inputmode="none"` until **⌨** asks for the
  keyboard, and ◀ ▶ move the cursor. Tokens without a space between them stay
  on one line (`.pc-word`). The keyboard: one tab stop per formula, ← → Home
  End move, Enter selects and widens, Escape clears a selection (and otherwise
  leaves the step, as before); in the answer, the field's own editing.
  `LCTiles.model` finds where each sub-term prints by printing the formula
  with the sub-term swapped for a placeholder; `LCTiles.names` maps a name the
  notation prints differently (hk's `w0` as `w`) back to the parser's. The
  **Answer tiles** setting (Display, both settings panels, and **▦ Tiles** in
  the dock) is kept per device in `localStorage['lc2-answer-tiles']`; unset,
  it is on for a phone and off elsewhere. `test/a11y.mjs` section C checks
  every composition step in the library: no piece brings anything the
  formulas lack, every sub-term piece reads back as itself, the result can be
  built from the pieces, ⇥ and typing, and every piece of every printed result
  keeps its brackets with their pairs when moved or removed.
- The derivation canvas (the whole tree), compose dock, and symbol palette are
  the **same** `views.jsx` components, restyled under `.app.is-mobile` in
  `themes.css` (44px touch targets, 16px input to stop iOS zoom, palette as an
  on-screen keyboard).

## Where to look

| Concern | File |
|---|---|
| `useIsMobile`, `Sheet`, `MobileTabBar`, `setForceLayout` | `mobile.jsx` |
| Focus view, map strip, pager, answer tiles (S92–S96) | `mobile.jsx`, state in `views.jsx` `TreeView` |
| Answer tiles: the piece models (formula and answer), widening, moving, insertion, ⇥, ⌫, typed symbols, spoken names | `tiles.js` |
| Layout branch, tab wiring, sheets, slim top bar | `app.jsx` |
| `.app.is-mobile …` responsive rules | `themes.css` (bottom section) |
