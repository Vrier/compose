# COMPOSE Mobile — architecture (current)

Mobile is **responsive, not a separate build**. The same four entry files
(`teacher*.html`, `student*.html`, plus `index.html`) render a phone layout
when the viewport is narrow — there is no `mobile.html` / `mobile-app.jsx` /
`mobile.css`. Editing any view or style updates desktop and mobile at once.

## How the switch works

`mobile.jsx` has the hook `useLayoutMode(760, 1180)`. `app.jsx` calls it and
branches its render:

- **under 760px** (or `localStorage['lc2-force-layout'] === 'mobile'`) → the phone's layout
- **760 to 1180px** → the tablet's
- **1180px and over** (or `…=== 'desktop'`) → the desktop's three columns
- empty string / unset → automatic, based on `window.innerWidth`

The override is set by the `Layout` segment of the settings (Automatic,
Phone, Desktop; S98), the one settings body `renderSettingsBody` in `app.jsx`,
shown by the cog's pop-up and, on a phone, by Menu → Settings in a sheet. `setForceLayout()` in `mobile.jsx`
writes the key and dispatches a `resize` so the hook re-evaluates in-tab.
The same body has a Tree switch off the phone, **Mouse wheel zooms the tree**
(S105, `lc2-wheel-zoom`, off by default: a scroll moves the tree and a pinch or
⌘/Ctrl with the wheel zooms it); the phone's focus view has no wheel.

## Mobile UI pieces (all in `mobile.jsx` + `app.jsx`)

- **Derive header** (`mb-dhead`): collection kicker, then the worksheet title
  with a chevron, which is the switch (tap → the Worksheets page, back to Derive,
  S100).
- **Held sideways** (S124, `sidewaysPhone` in mobile.jsx): a touch screen under
  500px high keeps the phone's layout, with the tree on the left, the dock on the
  right and the tabs down the left edge (the last block of themes.css). The header
  is hidden there. Turning the phone keeps what is being written.
- **Exercise row** (`ExerciseTurn` in views.jsx, S123, S131): round 48px arrows
  over `flatNav` on either side of `ExercisePlace`, "Exercise 9 of 18" over a bar
  for how many are solved, with the sentence under them. On a short screen the
  sentence stands between the arrows. The next arrow is the filled one, and has
  a green ring once the exercise is solved.
- **The derivation's buttons** (`.deriv-bar`, S131): one bar, an icon over each
  name. Five stand in a row; with six or more the bar has rows of three with the
  icon beside the name. On a short screen they are in the ⋯ menu, as before. On
  wider layouts `.deriv-bar` is `display: contents`.
- **The answer's keys** (`.dt-answer`, S131): Tiles and Back are cells of the
  same grid as the symbols and stand at the end of the last row where there is
  room. The tablet's app-bar and the
  desktop header show the same `ExercisePlace`.
- **Bottom tab bar** (`renderMobileFoot`, S55 slim four-tab bar) — Derive ·
  Exercises · Reference · Menu, with the tree, list, open-book and three-dot
  icons of the navigation's one icon set (S102, `Icon` in `app.jsx`). No chip
  row (retired in S55).
- **Worksheets page** (`renderMbLibrary`, S100; the S59 switch sheet as a
  pushed page): the desktop worksheet browser at phone size. A `.mb-search`
  box (local `mbQuery` state, never the desktop `navQuery`; non-empty → flat
  filtered rows, desktop search semantics) and Unlock with a code on top,
  then the sidebar hierarchy: textbook families (`mb-fam-head`, caret +
  total) containing chapter collections (`mb-coll-head`), loose collections
  (a lone one lists its worksheets directly), classes (with the Leave row +
  empty note) and own versions (Code & QR, Edit in worksheet editor), driven
  by the SAME `openFam`/`openColl` state and activeCol/activeFam fallbacks as
  the sidebar's `renderLibrary`, so phone and desktop remember the same place.
  Below: Unlocked (✕ removes), an instructor's Full library rows with ⌗, and
  `↑ Open a file…`. A worksheet chosen here opens its Exercises tab; chosen
  from the Derive header, the derivation.
- **Exercises tab** (`renderMobileExercises`): `‹ All worksheets` (→ the
  Worksheets page, back to Exercises, S100) above the title, then the exercise list over a
  pinned foot bar (`.mb-ex-foot`, S59) mirroring the desktop `colx-foot`
  rules: curated worksheet → `⌗ Code · XXXXXX` (tap copies, ✓ feedback) +
  `▦ QR & link` (CuratedCodeModal); an instructor's own hosted worksheet →
  one `⌗ Code & QR` row (VersionShareModal); class worksheets and /v builds →
  no code rows; `↺ Reset all derivations` below.
- **Menu tab** (`renderMobileMenu`, S100): a short list. The account card on
  top (signed out → the sign-in page; signed in → the Account page with Sign
  out), the Resume card (`resumeTarget`, the most recent exercise; → Derive),
  then one row per page: Worksheets (`library`), Progress, For instructors
  (`instructors`; only when `showInstr`: a signed-in instructor on the site,
  always on the offline builds), Help & about (`help`) and Settings (the
  settings body in a sheet, S98). Pushed pages (`mbPush(page, back)`) carry a
  back control named after where they came from (`mbBackTo`: a tab, or a
  parent page, so a help page opened from Help & about goes back there) and
  the tab bar marks that tab. `help`, `instructors`, `account` and `library`
  are phone pages; a wider layout falls back to the derivation. The
  derivation switches are in the View menu of the tree's header (a sheet on
  a phone), beside Picture, the PNG export (S99).
- **What goes with what** (S114, `useLinks` in views.jsx) — a tap lights a
  variable with its binder, or the step at the node in focus. The nearest
  variable within 26px of the finger is taken. A tap on another node goes there
  and lights nothing. The caption stands at the foot, or over the map where the
  foot would cover what is lit.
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
  touch screen the field has `inputmode="none"` until a tap on the answer's
  free space or **⌨** asks for the keyboard (S106, `showKeyboard` in
  `usePieces`); it then stays up while pieces are dragged, and goes when the
  field loses focus or the visual viewport grows back (the phone's own key).
  While it is up, `html.kb-up` fits the app to the visual viewport (`--vvh`,
  `--vvt`), hides the phone's header, sentence, focus view and tab bar, and
  puts the palette in one row that scrolls. A touch on the answer calls
  `preventDefault` on its pointerdown, so no mousedown lands beside the moved
  dock and takes the focus. On a touch screen the palette also has x y z . , =
  (`TOUCH_KEYS` in components.jsx), seven keys a row on a phone. An entry the
  student writes (S109) uses the same drawn answer, keys and keyboard, with no
  formula to take pieces from (`usePieces({ free })`); the focus view offers it
  as a button in the dock, and Reference carries the count to write. ◀ ▶ move the
  cursor. Tokens without a space between them stay
  on one line (`.pc-word`). The keyboard: one tab stop per formula, ← → Home
  End move, Enter selects and widens, Escape clears a selection (and otherwise
  leaves the step, as before); in the answer, the field's own editing.
  `LCTiles.model` finds where each sub-term prints by printing the formula
  with the sub-term swapped for a placeholder; `LCTiles.names` maps a name the
  notation prints differently (hk's `w0` as `w`) back to the parser's. The
  **Answer tiles** setting (Display, both settings panels, and **Tiles** in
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
| `useLayoutMode`, `Sheet`, `MobileTabBar`, `setForceLayout` | `mobile.jsx` |
| Focus view, map strip, pager, answer tiles (S92–S96) | `mobile.jsx`, state in `views.jsx` `TreeView` |
| Answer tiles: the piece models (formula and answer), widening, moving, insertion, ⇥, ⌫, typed symbols, spoken names | `tiles.js` |
| Layout branch, tab wiring, sheets, slim top bar | `app.jsx` |
| `.app.is-mobile …` responsive rules | `themes.css` (bottom section) |
