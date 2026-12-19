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

The override is set from the **Display** section (desktop sidebar and the
phone Menu tab, `Layout` segment). `setForceLayout()` in `mobile.jsx`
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
  and an ✎ editor row / Your progress / ⊕ Unlock / Unlocked with ✕ remove
  split-rows / instructor Full-library rows with ⌗) → Continue (two-line
  desktop-style recents) → Author (editor, scratchpad, 📝 Notes, import) →
  Assign & share → Display (toggles + save/restore progress + ⧉ Export PNG,
  which returns to Derive before exporting) → Guide & help → Account.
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
- **Answer tiles** (S92, reworked S93; `TileTray` in `mobile.jsx`, editing in
  `tiles.js`) — a step that asks for a result (β-reduction, Predicate
  Modification, Predicate Abstraction, an aps translation written out) shows
  the pieces of the unreduced term and of the result under the answer field,
  which stays an ordinary text field. A tile is tapped or clicked to go in at
  the cursor, or dragged (pointer events, so touch and mouse alike) to a place
  in the field. A predicate tile inserts `name()` with the cursor between the
  brackets, a binder tile `λx.` (in the aps notation `∃x: `); **⇥ out** steps
  past the next closing bracket and ⌫ deletes by pieces. On a touch screen the
  field has `inputmode="none"` until **⌨** asks for the keyboard, and ◀ ▶
  move the cursor; the symbol palette gives way to the tiles on a phone.
  `LCTiles.names` maps a name the notation prints differently (hk's `w0` as
  `w`) back to the parser's. The **Answer tiles** setting (Display, both
  settings panels, and **▦ Tiles** in the dock) is kept per device in
  `localStorage['lc2-answer-tiles']`; unset, it is on for a phone and off
  elsewhere. `test/a11y.mjs` section C builds every solved meaning in the
  library from its tiles by taps and ⇥ alone.
- The derivation canvas (the whole tree), compose dock, and symbol palette are
  the **same** `views.jsx` components, restyled under `.app.is-mobile` in
  `themes.css` (44px touch targets, 16px input to stop iOS zoom, palette as an
  on-screen keyboard).

## Where to look

| Concern | File |
|---|---|
| `useIsMobile`, `Sheet`, `MobileTabBar`, `setForceLayout` | `mobile.jsx` |
| Focus view, map strip, pager, answer tiles (S92–S94) | `mobile.jsx`, state in `views.jsx` `TreeView` |
| Answer tiles: pieces, insertion, ⇥, ⌫, spoken names | `tiles.js` |
| Layout branch, tab wiring, sheets, slim top bar | `app.jsx` |
| `.app.is-mobile …` responsive rules | `themes.css` (bottom section) |
