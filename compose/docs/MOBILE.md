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

- **Three levels** (S135, `renderMobileMain`), each inside the one before it:
  **Home** (`mtab` 'home', `renderMobileHome`), **a worksheet** ('sheet',
  `renderMobileSheet`) and **an exercise** ('derive', `renderCenter` under
  `renderMobileDeriveHead`). A visit starts at Home; a reload stays where it was
  (`sessionStorage`). A link to an exercise opens it, the code of a worksheet
  opens the worksheet, and the code of a chapter, a book or a class opens Home
  with its worksheets in view. No tree is on the screen before one is chosen.
- **The way back**: the arrow in the top left corner (`.mb-back`) names the place
  one level up. Each place is an entry of the browser's history, in its state
  only (the address stays clean), so the phone's own Back does the same and also
  closes what stands over a page (Reference, Settings, Unlock). `mbHere` is the
  place, `mbUps` the places above it; the effect beside them pushes an entry,
  replaces it, or steps back when the new place is the one before. Lists come
  back scrolled as they were left (`mbKeep`), and the focus goes to the heading
  of a new place (`.mb-h`).
- **Home**: the name of the site or of the class; the card for the exercise in
  hand (`mbContinue`: the last one visited while it is unsolved, else the next
  unsolved one of that worksheet), or Start here on a first visit; Unlock with a
  code; a search box (S138: always where there is a library to find, as on the
  site, and otherwise once there are more than eight worksheets; its results are
  the visitor's own worksheets and, under their own heading, the library's that
  are not on Home yet, `searchWorksheets`); then the
  worksheets, a card for each class or chapter under the name of its book, one
  open at a time (all of them with eight or fewer). A row has a ring for what is
  solved and says it in words (`mbWsRow`). Below: an instructor's Full library,
  Open a file, Codes you have used (page 'codes', where a set is taken off the
  list) and How it works.
- **A worksheet**: its collection, title and progress; one filled button, Start
  with exercise 1, Continue with exercise n, or the next worksheet once all is
  solved; Read the notes (page 'notes'); the exercises in cards, numbered
  through, ✓ when solved, "Started" or the readings found while in hand; at the
  end the code, QR & link and Reset all.
- **An exercise** has no tabs under it. Reference (`sheet` 'reference') brings
  `renderMobileReference` up over it in a `Sheet`, so the tree stays mounted and
  what is being written is kept. The arrows beside the exercise's number lead to the ones on either
  side (S184); the list has them all, and comes back with the one just left in view. A
  finished exercise ends in Next exercise, or in the way back to the worksheet after the
  last (`ExerciseOn` in views.jsx).
- **Tabs**: Home, Progress and Menu (`renderMobileFoot`), on every page but the
  exercise.
- **Held sideways** (S124, `sidewaysPhone` in mobile.jsx): a touch screen under
  500px high keeps the phone's layout, with the tree on the left, the dock on the
  right and the tabs down the left edge (the last block of themes.css). The header
  is hidden there. Turning the phone keeps what is being written.
- **The hints** (S201): one at a time (`.hint-one`), the newest once it is asked for, with
  arrows to those before it. Its heading folds it to one line, and Show answer folds it too.
  A computer and a tablet show the hints as a list.
- **A low and narrow window** (S138, the block before the buttons in themes.css):
  under 421px high and under 540px wide, which is a desk's page at 400% (some 360
  by 225). As when held sideways, the tabs, or an exercise's way back and
  reference, go down the left edge, here without their names; and the exercise is
  one column that scrolls, the tree at its own height and the dock under it. A
  phone held upright is taller than this with its bars showing. The stage is
  `position: relative` there, and so are `.mb-scroll` and `.mb-push-body`
  everywhere: a page that scrolls must hold the labels placed out of sight in it
  (`.sr-only`), or they make the app itself higher than the screen.
- **Exercise line** (`ExerciseLine` in views.jsx, S123, S135): `ExercisePlace` on
  one line, "Exercise 9 of 18" beside a bar for how many are solved, with the
  sentence under it as the heading of the page. An arrow on either side (`.ex-arrow`, S184) leads to the exercise
  before or after, and the one onwards is filled once this one is solved. S135 had taken
  the arrows out, since they looked like those of the ready nodes in the dock; these are
  smaller, and the dock's go once no node is ready. Under 316px of line the bar is left to
  screen readers.
- **The derivation's buttons** (`.deriv-bar`, S131): one bar, an icon over each
  name. Five stand in a row; with six or more the bar has rows of three with the
  icon beside the name. On a short screen they are in the ⋯ menu, as before. On
  wider layouts `.deriv-bar` is `display: contents`.
- **The answer's keys** (`.ak`, S183, on every touch screen with the tiles on): the
  formula, a refusal if there is one, the answer with **Check** beside it, then one
  bar with the switch **Tiles | Keyboard** (`.ak-switch`) and **Other rules** (the
  way back to the rules). Under it, with Tiles, the keys for pieces and the cursor,
  the symbols eight a row and the letters of the exercise
  (`LCFormat.answerLetters`: the variables, then the names in the sentence, none of
  them from an entry the student writes); with Keyboard, one row of symbols that
  scrolls (`.ak-strip`), brackets first, over the phone's keyboard, with ↓ put in or
  ⇥ out at its end. `panel` in `usePieces` draws it. With a mouse, or with the tiles
  off, the dock keeps `.dt-answer`, where Tiles turns them on. The tablet's
  app-bar and the desktop header show the same `ExercisePlace`.
- **Menu** (`renderMobileMenu`): the account card (signed out → the sign-in page;
  signed in → the Account page), For instructors (`instructors`; only when
  `showInstr`: a signed-in instructor on the site, always on the offline builds),
  Feedback received (`received`; the owner's only, S145), Help & about (`help`),
  Settings (the settings body in a sheet, S98) and Feedback and
  requests (the form of S121, where the page can send it; S145). Pushed
  pages (`mbPush(page, back)`) carry a back control named after where they came
  from (`mbBackTo`: a tab, or a parent page). `codes`, `notes`, `help`,
  `instructors` and `account` are phone pages; a wider layout falls back to the
  derivation. The derivation switches are in the View menu of the tree's header
  (a sheet on a phone, `sheet` 'view', so that Back closes it; S136), and Settings
  is its last row there.
- **A picture and the LaTeX** (S136, `derivationActions` in app.jsx) are in Settings,
  in every layout, and in ⌘K. They ask the tree on the screen (`stageApi`, set by
  `TreeView`): `latex` is null until the derivation is finished, and `whole` puts
  the whole tree in the place of the focus view while the picture is taken. From
  the Menu's Settings, with no tree on the screen, the exercise in hand is opened
  first. What was done is said for a moment (`.said`).
- **What goes with what** (S114, `useLinks` in views.jsx) — a tap lights a
  variable with its binder, or the step at the node in focus. The nearest
  variable within 26px of the finger is taken. A tap on another node goes there
  and lights nothing. What is lit is said in a card beside it (S139, `cards.js`),
  kept from the start: its terms open cards of their own, the ✕ or a tap
  elsewhere closes them. A tap on a type in the reason a rule is refused lights
  the daughter it belongs to (S146). A finger held down for 450ms opens the card
  of what a tap would choose, press or write (S151: a rule, a type shift, a key of
  the palette, a type in a refusal, a shift's tag), and what the lifting of the
  finger would have done is not done (`auto` in cards.js). In the focus view I opens
  the card of the node in focus, or of the daughter that holds the keyboard. Each switch of the View sheet has a line under it
  that says what it does.
- **Focus view** (S92, redrawn S94; `TreeView` with `phone`, drawn by
  `FocusStage` and `TreeMap` in `mobile.jsx`) — an exercise shows one node
  and its daughters as a piece of the tree, with the tree's own classes
  (`.node-box`, `.node-meaning`, `.node-type-badge`, `.node-rule-tag`, the
  `hl-ready` look) at reading size. Faded and dashed round it (`.ft-ghost`):
  the mother and the nearest sister on each side above (`focusMother`), the
  granddaughters below (`focusInfo(...).kids`); a tap on one moves there. Over
  it, sticky, the **map strip** (S181): the whole tree in miniature, laid out by
  `treeMapGeometry` from the widths of its own labels, with the category of every
  node and the word of every leaf at 10.5 to 13px, coloured as in the tree, the
  route from the root (`focusRoute`) in the accent colour, the node in focus
  filled, and a frame round it and its daughters. A tree too large for the strip
  (`.tmap-over`) keeps its type and the strip scrolls to the node in focus. The
  strip is one control: a tap goes to the nearest node (a word, to its mother),
  Enter or the corner button opens the whole tree, where a tapped node opens in
  the focus view. A move slides the piece in from the side the new node lies
  on (`focusMoveDir`; none under reduced motion) and is announced in a live
  region (`focusLocation`). A ready node in focus is selected for composing by
  itself, so the dock holds compact rule buttons, or a composed node's own
  actions (`.focus-acts`: Type-shift or Undo shift, Raise, Reset this node), over
  a `FocusPager` (the ready nodes, in reading order; swipe or the arrows). The
  pager is at the foot (S153): the rule buttons are what is pressed most, and the
  edge of the screen is hard to reach and belongs to the phone's own gestures. The
  dock ends clear of the home bar (`--dock-foot`, `env(safe-area-inset-bottom)`). Composing a node moves the focus to its mother if she is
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
  binder with its dot, a predicate with its brackets and a gap for each of its places
  (S185: `love(, )`, `Visited()()`), a name, an operator, else the smallest stretch round the token); a tap on the selection widens it to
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
  brackets draw a slot (`.pa-slot`) to drop the argument in, and so does each gap of a
  predicate of several places. A name, a predicate or a binder put in after a filled gap
  goes into the next one (`insert`), and a comma or bracket typed in front of the one that
  stands there moves past it (`typeOver`). Nothing comes
  from the result: what it adds (the ∧ of Predicate Modification, the new
  binder of Predicate Abstraction, the brackets of an aps quantifier) is typed
  at the cursor, and `& ~ -> \lambda` become their symbols as typed
  (`convertTyped`, once the next character is typed, so `\lambda` is not
  taken for `\l`); the symbol palette stays on a phone too. **⇥ out** steps
  to the next gap, or past the next closing bracket, and ⌫ deletes the selection or by
  pieces, going back from an empty gap to the one before. On a
  touch screen the field has `inputmode="none"` until the switch or a tap on the
  answer's free space asks for the keyboard (S106, S183, `showKeyboard` in
  `usePieces`); it then stays up while pieces are dragged, and goes when the field
  loses focus or the visual viewport grows back (the phone's own key). While it is
  up, `html.kb-up` fits the app to the visual viewport (`--vvh`, `--vvt`), at once to
  the height the keyboard had last (`localStorage['lc2-kb-height']`) and then to its
  real one. The header, the count, the sentence and the map stay over the dock while
  there is room; the buttons of the derivation and the node's own view step aside,
  and so do the map, where less than its height is left, and the rest, where the
  formula and the answer need all of it (`html.kb-tight`, `tighten`). A touch on the
  answer calls `preventDefault` on its pointerdown, so no mousedown lands beside the
  moved dock and takes the focus. An entry the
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
  **Answer tiles** setting (the View sheet, and **Tiles** in the dock with a
  mouse or while they are off) is kept per device in `localStorage['lc2-answer-tiles']`; unset,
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
| Layout branch, the three levels, the way back, sheets | `app.jsx` ("The phone") |
| `.app.is-mobile …` responsive rules | `themes.css` (bottom section) |
