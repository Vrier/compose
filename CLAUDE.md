# Project instructions — COMPOSE

This project authors COMPOSE exercise sets (`compose/exercises/*.compose.json`)
and their reading companions (`compose/reading/*.md` — Markdown + LaTeX notes,
S14) for Coppock &
Champollion's *Invitation to Formal Semantics*.

## Skills

- **Converting chapters → reading notes.** When asked to turn a textbook chapter into a
  reading, or to author/revise the `reading` attached to a `chX.*.compose.json`
  set, follow `compose/docs/SKILL-chapters-to-notes.md` in full. It is the canonical
  procedure: the chapter/exercise pairing contract, the notes syntax reference
  (Markdown skeleton + LaTeX: expex, forest/qtree, stmaryrd, S14), faithfulness
  rules, the embed-via-`run_script` step, and the QA checklist. Read it before
  starting that kind of work.

## Conventions

- Readings must stay faithful to the chapter (same section numbers, example
  sentences, types, rule names) AND locked to the exercises (every λ-term, tree
  bracketing, and type α-equivalent and same-typed to the set's `lexicon`/`domain`).
- Keep the standalone `.md` in `compose/reading/` as the source of truth; after a change run
  `node scripts/embed-readings.mjs`, then `npm run bundle:cc`, `bundle:hk` and `bundle:aps`.
  `test/notes.mjs` fails on a copy that is out of date (S184).
- **Sourcing — quote where the wording carries the content.** All shelves follow
  the S22 standard: rule statements, lexical entries, definitions and the
  load-bearing claims of an argument are quoted verbatim and attributed; what is
  not quoted is condensed signposting plus explicitly flagged rendering/engine
  notes (the PTQ-B TY2 §0 pattern). The governing rule is **no unsourced
  paraphrase presented as fact**. Copying prose IS correct when it is relevant;
  the textbook being copyrighted means quotes stay short and attributed, not that
  quoting is avoided. Cite with `§` pointers, not page numbers (S69–S74).
- **Density — definitions plus brief guidance** (the sparse template, S69–S74;
  the owner-approved pilots are `compose/reading/hk4-definites.md` and
  `ch7.3-relcl.md`). Around 30–60 lines: terse entries with `§` pointers, one to
  three guidance lines per exercise group named by group, engine notes as single
  sentences. No `derivation`/`forest`/`\ex` blocks, footnotes or Beyond-notes in a
  reading; the exercise set carries the derivations.
- **House style for the prose that is ours** (worksheet titles, instructions,
  subtitles, item notes, and a reading's own connective prose): no em-dashes, no
  "X, not Y" or "rather than" contrasts, no caps-for-emphasis, no first person, no
  rhetorical nudges ("Notice", "Note that", "Crucially"), no evaluatives
  ("wrongly", "merely", "simply"), no payoff or summary lines; titles name their
  subject rather than commenting on it; statements and imperatives over questions;
  British spelling. Verbatim quotes keep the source's wording and spelling, and
  code identifiers and the papers' defined terms are untouched. Lint with
  `node scripts/claudism-grep.mjs [--readings] [<key> …]` before committing.
  `test/schema-check.mjs` fails on an em-dash in any text the site shows (S190).

## Architecture (hosted V1.2 — LIVE at compose.tstephen.com)

One Hetzner VPS (167.233.233.109) runs PocketBase (pinned, `server/get-pocketbase.sh`)
behind Caddy (auto-TLS). v1.2.0 (S44) is the FULL CONSOLIDATION on top of the
§11 navigation & accounts redesign (N0–N7): ONE app entry at `/` — left
sidebar in two zones (S100: Resume, search and the library on top; a pinned
foot of Progress, For instructors (a signed-in instructor's only, `showInstr`),
Feedback received (the owner's only, S145), Help, Settings and the account, the last three opening pop-ups beside the
sidebar; S102, S104: the interface draws one icon set, `ICONS`/`Icon`/`ico()`/
`icoL()` in components.jsx, Feather outlines and ⟦ ⟧ for truth conditions, and test/a11y.mjs checks every
name the app uses is in it and that no pictographic emoji is left) with drill-in exercises column, right
reference panel (Lexicon/Rules/Notes), the derivation switches in a View menu
in the tree's header (S99); the tree (S105, `layoutTree` in views.jsx) is laid
out from each node's measured width with formulas wrapped at 220px, its rows as
close as what they hold allows (S141: the tallest node of a row and a run of 30px,
so 122px from row to row for one-line formulas; a line starts behind its node's
label and the formula and type cover it, on `--tree-bg`; a shifted node pushes the
rows under it down by its chain; S144: a formula's height is measured in a node out
of sight, `treeFormulaHeight` and `.tree-probe`, since its width as text says too
little of how it wraps), opens at
80% or more and scrolls (a small tree grows to 125%, S107), glides to the node being worked on and the next one
(S108: a raise shows every landing site with a dotted slot and, over one,
draws the tree as the raise would leave it, `qrPreview`),
and zooms on a pinch or ⌘/Ctrl+wheel (Settings → Mouse wheel zooms the tree,
`lc2-wheel-zoom`), ⌘K
palette; three responsive bands (S55/v1.3.0, `useLayoutMode(760,1180)` in
mobile.jsx): DESKTOP (>=1180) the three-column shell UNCHANGED; TABLET
(760–1180) a full-width stage under a slim app-bar (.tb-bar) with a left NAV
drawer (renderSidebarBody + the drill-in renderExColumn) and a right REFERENCE
drawer (renderMobileReference), both `Sheet side=left|right` slide-overs with a
backdrop, never narrowing the stage; PHONE (<760) three levels, each inside the one before (S135): Home, where a
visit starts (the exercise in hand, Unlock, the worksheets by class and
chapter), a worksheet (its numbered exercises), an exercise (the whole screen,
Reference in a sheet over it); a back arrow top left and the phone's own Back,
through the history's state, lead one level up; tabs Home · Progress · Menu
(mb-* classes, "The phone" in app.jsx, compose/docs/MOBILE.md). Since S92 an
exercise on a phone is a focus view of one node and its daughters as a piece of
the tree under a map strip of the whole tree (S94), and an Answer tiles setting,
on by default on a phone, makes the formula a step starts from selectable in any
layout, its pieces dragged into an answer drawn as a formula and arranged in
place there, the rest typed (S95, S96; S106: a tap on the answer's free
space brings up the keyboard, which stays up while pieces are dragged, and the
page fits the space above it). Help rows render the doc pages IN-APP
(page:'doc' fetches the standalone page's <main>). The curated
library is loaded ON DEMAND by the root app: build/assemble.mjs embeds a
manifest (`window.COMPOSE_LIBRARY`, families→chapters→worksheet keys+titles,
derived from build/curated-map.mjs) next to the S43 code registry
(`window.COMPOSE_CURATED`, compose/curated-codes.json, deterministic
sha256-derived codes, regenerate with scripts/gen-curated-codes.mjs — codes
never change, urls are /?code=CODE app links); unlocking (dialog, /?code=
link/QR, instructor Full-library rows) fetches each worksheet from
`/files/worksheets/<key>.compose.json` (byte-identical to compose/exercises,
sw.js runtime-caches them) through the same LCData.loadText path as user
files, opens it in place, and records it in localStorage `lc2-unlocked`
(un-namespaced, ✕ to remove). Progress: one root island
(`build-hosted-root:`) for everything opened in the app; a one-time
client-side migration (app.jsx, flag `lc2-migrated-islands`) copies the old
lib-cc/lib-hk/lib-papers island stores in without overwriting. Accounts:
open student registration (`/api/compose/register-student`, no email ever
sent), instructor registration by a code that the form fills in (S214: the row of
`invite_codes` with `published`, `GET /api/compose/instructor-code`; unticking it closes
sign-up with no deploy; an account holds 50 versions); instructors manage versions on
the in-app My versions + Assign & share pages and hand out per-version
six-char **unlock codes** (`/api/compose/redeem` → enrollment; progress
syncs per account); curated codes are checked client-side BEFORE the server
redeem (curated shadows instructor codes). A class code entered while
signed out is kept through registering or logging in (S118: `classCode`,
`signedIn`, `redeemClass` in app.jsx; sessionStorage `lc2-class-code`), then
redeemed, and the first worksheet of the class opens. Role is a server-pinned privilege
flag (S47: users_guard.pb.js re-asserts `role` from the stored record on every
users update unless the caller is a superuser — no student self-promotion) and
version HOSTING is instructor-only (versions.createRule requires
`@request.auth.role = 'instructor'`, migration 1751700007); students may only
register + redeem + sync progress, never publish `/v/:slug` pages. A worksheet's drill-in footer
shows "⌗ Code · XXXXXX" + "▦ QR & link"; chapter collections and the
instructor Full-library rows carry ⌗ code buttons.

**DACE shares this PocketBase.** The Judge at https://dace.tstephen.com/judge/
(repo Vrier/dace, a static site on another origin) signs its judges in here
with the SDK. `server/pb_hooks/dace.pb.js` + migration 1751700008 add
`users.judge` / `users.dace_admin` (pinned by users_guard like `role`),
`invite_codes.judge` (a judge code: accepted only by `/api/dace/register`,
refused by `/api/compose/register`) and the `dace_judgements` collection
(owner-only, judges only). `GET /api/dace/judges`, the per-judge
`judgements.csv` / `annotations.json` routes and `GET /api/dace/agreement[.csv]`
(cells judged by ≥2 judges, pairwise agreement, disagreements) need `dace_admin`. To add a judge:
admin dashboard → invite_codes → new record with `judge` ticked; to let an
account download the CSVs: tick `dace_admin` on it. The Judge's UI and the
plan live in Vrier/dace (PLAN.md, "Judge accounts" and "Judgement data").
Since migration 1751700009 the Judge **appends events** to `dace_events`
(append-only: no update/delete rules; `at` stamped by the server; validated
in `dace.pb.js`) and only READS `dace_judgements`, which the
`onRecordAfterCreateSuccess` hook keeps as a per-(judge, verb) cache in
format v2 (`r` = current responses; repeats never touch it). Judges get
codes J01, J02 … (`users.judge_code`, pinned by users_guard) and a
self-editable profile (`variety`, `linguist`, `consent_publish`,
`profile_done`). `GET /api/dace/events.csv` / `judges.csv` export by code
only, never email. Shared helpers: `pb_hooks/dace_lib.js`.
Since migration 1751700013 a `response` may be a rating, `1` to `7`, and there
are two more kinds, `reading` / `unreading` (the sentence is better on another
reading; cached as `alt`). Agreement counts ratings within one point and never
compares a rating with a three-point answer. Verb keys may end in a sense
suffix (`worry.oe`).
Since migration 1751700023 (S225) a judge is on the panel (`users.dace_tier` empty, J01 …)
or a volunteer (`volunteer`, V001 …; `pb_hooks/dace_volunteers.pb.js`): an account with no
email, made by `/api/dace/volunteer/join` with an `invite_codes` row that has `volunteer`
ticked, which no other sign-up accepts. A volunteer writes `judge` events only. The routes
for judges, `events.csv` and the agreement are the panel's alone; `PANEL`, `VOLUNTEERS`,
`PANEL_EVENTS` and `VOLUNTEER_EVENTS` in `dace_lib.js` are the filters, and a new route
uses one of them. In a hook `e.json()` answers null, so a helper that refuses returns the
refusal for the route to send (`refusal`).

Routes: `/` = THE app (demo worksheet + on-demand library, S13/S44);
`/cc` `/hk` `/aps` `/vfh` `/papers` + 39 chapter pages + `/editor` = tiny REDIRECT STUBS
(S44, `<!--compose-stub-->` marker, noindex) → `/?code=<fixed code>` and
`/?editor=1` (the in-app editor is open to ANON as the sandbox at that
address; since S100 the authoring rows show only to a signed-in instructor,
and hosting stays instructor-only);
`/v/:slug` = per-version student pages, kept as the no-account path
(server-side template substitution, isolated localStorage via `island`);
`/dash/` = a stub to My versions, `/?versions=1` (S192); `/edit/:id` =
retired (S40): serves a "moved" page linking to `/?edit=<id>`; `/files/` =
worksheet downloads + site map AND the app's content source; `/help/`
(+`/help/guides/`, video walkthroughs) = student help (S23/S24); `/guide/`
= instructor guide (lists all curated codes; screenshots regenerate via
scripts/capture-guide.mjs + capture-dash.mjs; videos via
scripts/capture-walkthroughs.mjs); `/about/` = citation page; `/_/` = PB
admin. Worksheets are shared through unlock codes or `.compose.json` files
only. Instructor content lives in the `versions` collection (bundle JSON),
validated on save by the real engine running inside PB's goja VM. Deploys:
push to `main` → GitHub Actions runs every suite of `npm test` and the browser
suite → SSH → `deploy/deploy.sh` with the commit tested (S149: that commit goes up and
no other, and never over a later one; fetch, build, restart, `deploy/health.sh`) →
a comparison of the live page with the build. A server that does not answer
turns the run red (S122). `deploy.sh --back <commit>` puts an earlier commit up by hand
(S219, DEPLOY.md §9). PB data lives in
`/srv/compose-data`, never touched by deploys; nightly PB zips + Hetzner
Backups (restore drill passed 2026-07-11, `deploy/restore-drill.sh`), looked at every
morning by `.github/workflows/watch.yml`, which opens an issue when the site does not
answer or the night's backup is bad (S133, `deploy/backup-check.sh`). See
DEPLOY.md for operations.

Key gotchas (hard-won; see PLAN.md §8 session log for details): PB hook
handlers run in isolated VMs (require() shared code INSIDE handlers); goja
returns raw bytes for json fields (`parseBundle()`) and struct copies for
nested settings (assign whole objects); always pass explicit
`--hooksDir/--migrationsDir/--publicDir`; fill the tokens of a template in
one pass over it (`compose_serve_lib.js`), never with String.replace; an address is
compared without regard to capitals (`email:lower`), in every hook that looks one up (S205).

## What a page may load, and an address with nothing at it (S208)

- Every page the build writes states a content policy (`policed`, build/server.mjs): its
  own scripts by their hashes, everything else from this site. So a script goes into a page
  through the build, as an inline `<script>` with no attribute; an `onclick="…"`, a script
  made in the page or anything from another site does not load, and the browser suite fails
  on the error. The two scripts of `/v/` that the server fills carry a number made for each
  page. `dist/` and an exported reading have no policy.
- `not_found.pb.js` serves `pb_public` in PocketBase's place and answers 404 with a page
  where there is nothing. A new folder of large files goes into its list, which hands them
  to PocketBase's own handler.
- Progress that does not reach the account is sent again by itself (`syncTry`, app.jsx); a
  notice and the account's row say so meanwhile.
- The worker (`swJs`, build/server.mjs) asks the server for the app and a worksheet each time
  (`cache: 'no-cache'`, S219): the pages say nothing of how long they hold, and a browser
  left to itself shows the app from before a release for a tenth of its age. It keeps a copy
  once the whole of it is here (`keep`). The copy answers with no connection, and where the
  server is away as it restarts (502 to 504, S220). What the page had loaded before the worker took
  over, or had on its way, is asked for again (`controllerchange`, app.jsx): a chapter's or
  a book's code is no file.

## Hosted V1 build (multi-session)

The repo is being taken to a hosted service across multiple sessions:

- **PLAN.md is the plan of record** — product spec, terminology (§1.4), locked
  architecture (§3), work items, and the §8 progress tracker + session log (the
  only memory between sessions; update and commit it every session).
- **IMPLEMENTATION.md contains binding per-session briefs** (§3) and the verified
  interface contracts (§2, C1–C8). If the repo disagrees with the docs, the repo
  wins: verify, then fix the doc in the same commit.
- **The session protocol in IMPLEMENTATION.md §0 is mandatory**: start green
  (`npm test`), stay in scope, end green, update PLAN.md §8, commit.
- PROMPTS.md holds the bootstrap/session/resume prompts used to run each session.

## Idioms

A worksheet with `"idiom": "aps"` (S86) is composed by the rules of translation
of Altshuler, Parsons & Schwarzschild, *A Course in Semantics* (2019): Merge,
PredCon, IndexedDaughter, Conjunction, RelPro and EvExist, into the book's
symbolic logic SL. `compose/FORMAT.md` § Idioms has the format. The design is
in the Claude project as `claude/aps-idiom-design.md`.
S159: such a sheet shows categories and no types. Give `TypeBadge` the meaning as well (`m`),
draw a leaf with `LeafWord`, and read an indexed word with `slIndexed`; `every_x` as it stands
in the tree is for the engine only. S161: raising in such a sheet goes through `applyQRSL` and
`toRaiseSL` (lcformat.js), never `applyQR`; the ids are `qradj-n` and `qrv-n`. S165: `slOrders` gives both orders of Merge
for the filter's step (`rules.wellformednessFilter`), and `slWords` a formula in words, from the entries' `inWords`. S166: `rules.stateIndices` makes EvExist write State. S168: `rules.writeOut` has the student write what Merge, PredCon and Conjunction give; `slWhyNot` explains a wrong answer. Definitions for these sheets are `SL_TERMS` and `CATS` (cards.js). S229: a rule of the book is stated once, by `slRule` in lcformat.js: `from` ↝ `to` as the book prints it, drawn by `RuleSchema`, and `line` in words; `desc` is both, for a text that stands alone.

- An SL expression is an ordinary engine term (`engine.js`, "SL" section). The
  quantifier symbols and ⊓ stay primitive in every stored term and are unfolded
  inside `equivACη` only. Never unfold for display.
- `lcformat.js`, "the aps idiom": `solveTree` dispatches on `set.idiom`;
  `candidateRulesFor(set, node, meaningOf)` is the chooser for any idiom.
- The worksheets are `compose/exercises/aps*.compose.json`, in the library with
  the rest: keys `aps<chapter>.<section>-<topic>`, family `aps` in
  `build/curated-map.mjs`, chapters in `compose/exercises.js`. A worksheet that
  declares an idiom is skipped by `test/regression.mjs` and
  `test/linglib-rules.mjs`, and snapshotted in its own notation by
  `test/latex.mjs`.
- `test/idiom.mjs` (in `npm test`) solves every aps worksheet by the book's
  rules, converts each tree to the default idiom and requires `solveTree` to
  agree, and snapshots the chooser in `test/golden-idiom.txt`. Regenerate with
  `node test/idiom.mjs --update`, for intended changes only.
- The textbook bundle is `compose/bundles/altshuler-parsons-schwarzschild.compose-bundle.json`,
  generated from those worksheets: run `npm run bundle:aps` after editing one.
  `test/idiom.mjs` fails on a stale bundle.
- `test/altshuler-readings.mjs` (in `npm test`) tries every LF of every aps
  derivation. A finished one equivalent to a target has to be accepted (list its
  formula under `equivalents`) or to have left an island.
- The views play the idiom (S86). In `views.jsx`, `rulesFor` asks
  `candidateRulesFor`; a plain step resolves on choosing the rule, and a step
  marked `typed` is written out and checked in SL by `checkIdiom` (the
  quantifier's variable has to be the index). Marker leaves (`who_x`, `and`)
  do not count as daughters for readiness. Raising is off, since the
  structures are given. A derivation with no target is done once every rule
  at the node where the translation stops has been refused. The palette
  (`SL_PALETTE_GROUPS`), the Rules tab (`modals.jsx`), Entering symbols
  (`app.jsx`) and speech (`speech.js`) follow the book. Not yet: raising in
  the book's form, categories in place of types on the badges.

## Lambda Calculator files

COMPOSE opens the plain-text exercise files of the Lambda Calculator (S91):
`parseFile` hands anything that is not JSON to `parseDSL`, which returns a set
with `syntax: 'lc'`. `compose/FORMAT.md` § Lambda Calculator files has the
conventions.

- The engine's Lambda Calculator reader (`engine.js`, "the Lambda Calculator
  reader") runs only when `tryParse` is called with `{ syntax: 'lc' }`; every
  other reading is unchanged. In `lcformat.js` and the views, read and print
  through `parseIn(set, src)` and `printIn(set, term)`, so a student's answer
  in such a worksheet is read the same way.
- The tree conventions (`traceOf`, `treeIndexOf`, `isVacuous`, `indexTypes`,
  `leafMeaning`) are shared by `solveTree` and `TreeView`, and fall back to the
  default conventions for every other worksheet. A word defined more than once
  keeps every entry in `set.lexAlts`; the student chooses one at the leaf.
- Type and conversion exercises have their own views (`TypesView`,
  `ConversionView` in `views.jsx`); the app shows the groups `isShownGroup`
  admits (`app.jsx`). Worksheets in JSON still have tree exercises only.
- `test/lambda-calculator.mjs` (in `npm test`) checks the reader, the file,
  the trees and the two exercise checkers on fixtures written for it in
  `test/fixtures/lambda-calculator/`. The program's own files are not in the
  repository: `node tools/lambda-calculator/compat.mjs <dir>` measures a
  checkout of github.com/nyusemantics/LambdaCalculatorPublic (its wiki holds
  the files).

## The von Fintel & Heim worksheets

**Held (S175):** `HELD` in `build/curated-map.mjs` lists the families that the site does
not publish; `vfh` is held until the owner has written to the authors. Files, codes,
bundle and suites stay as they are. Text about a held family in the page bodies goes
between `<!--if:vfh-->` and `<!--end:vfh-->`, and in the app's scripts between `/*if:vfh*/`
and `/*end:vfh*/` (S218, `publishedScript`). The rule EFA comes from the notes and is held
with them: the editor, Help and the guide leave it out, and a worksheet that has it
switched on is still composed by it. The suites read the files as they are and work both.

`compose/exercises/vfh*.compose.json` (S148) are a companion to the lecture notes
*Intensional Semantics*: family `vfh` in `build/curated-map.mjs`, chapters in
`compose/exercises.js`. Run `npm run bundle:vfh` after editing one; the suite fails on a
stale bundle. `compose/docs/VON-FINTEL-HEIM.md` has the terms of the notes: no sentence or
instruction of theirs goes in without the authors' permission.

A new textbook family is named in `build/curated-map.mjs`, `build/assemble.mjs`,
`build/server.mjs` (about, files and the bundles it copies), `compose/exercises.js`,
`compose/exercise-files.js`, four lists in `compose/app.jsx`, the guide, the help page,
`README.md` and `test/server.mjs`; then run `node scripts/gen-curated-codes.mjs`.

## Traces with a type

A trace is of type e unless the tree writes another after it (S147): `t_1<s>`,
`t_1<s,t>`, and `w_1<s>` for a world pronoun. `compose/FORMAT.md` § Typed traces has the
format.

- `LCFormat.traceOf` reads the leaf, `indexTypes(set, root)` gives each index its type,
  and `indexVar(set, idx, type)` names its variable (x₁, w₁, p₁). Never write `'x' + idx`:
  a trace, its binder, the links and the feedback have to agree on the name.
- `plainLeaf(word)` is the word as shown, without the type. Anything that prints a leaf
  goes through it.
- `typedLeafIssues` puts what is wrong with a written type into words, for the editor and
  for the check a hosted save goes through.
- An index may carry a type too, `2<s>` (S148), for a binder that has no trace. `treeIndexOf`
  and `indexTypes` read it; never test an index with a pattern of your own.
- Raising leaves a trace of type e, whatever is raised.
- `test/typed-traces.mjs` (in `npm test`) works overt world variables, interrogatives and
  a high trace; `test/browser.mjs` has a journey.

## The colours of the books (S181)

`COMPOSE_BOOKS` in `app.jsx` has the name and the short name of each textbook and of the
classic papers; `--bk-cc`, `--bk-hk`, `--bk-aps`, `--bk-vfh` and `--bk-papers`, with `--on-bk`
for text on them, are in the last block of `themes.css`, for every theme, 4.5:1 or better
(7:1 in high contrast). The library's list has a spine (`.bk-spine`) and the rule and dots of
an open book; a search has the short name (`BookTag`). A new book needs an entry in both.

A version may have a colour of its instructor's choosing (S216): `versions.colour` holds a name
of `COMPOSE_COLOURS` (app.jsx), `composeColourClass` turns it into a class, and its shades are
`--own-*` beside the books'. A name that is not on the list is no colour. In a class the colour
of the class goes before that of the book (`bookTint`). A new one has to be apart from the
others and from the books in all four themes.

**Unofficial (S224).** The worksheets on books and papers are companions that nobody has
endorsed, and the site says so: under the books in the sidebar and on the phone's Home
(`COMPOSE_UNOFFICIAL`, app.jsx), on /about, /files and in the guide, in the README, and in the
`authors` line of each bundle. A new book or paper is covered by the same words; its bundle
says "Exercises after …".

## The Getting Started worksheet (S181)

`compose/sample-exercise.js`, a script outside `compose/exercises`. `test/getting-started.mjs`
works it and checks its notes. Its ids carry visitors' work (`d` and `d1` are gone and not used
again, S195). `r1` has the first relative clause (S200), and the last exercise, `e1`, is a long
tree with a type shift; the help page
`build/help-guides-body.html` and its two videos follow the first and the third item. The
notes show no web links (`\href{#…}` goes to an exercise only), so other worksheets are named
by their codes.

## The syntax of the notes

`compose/lingdown.js` typesets the notes, and the guide's Notes input reference
(`build/guide-body.html`) says what may be written (S191). `test/notes.mjs` reads that
reference and requires the renderer to do what it says, so a new command goes in both.

- A symbol goes into `COMMANDS`, by its whole name. One that is not there stays as written.
- `inlineMd` holds aside what it has typeset, with its source beside it (`hold(html, src)`):
  a footnote is typeset later, from the source.
- What opens or closes a block gets a line of its own (`onOwnLines`), and prose is cut into
  blocks by `proseBlocks`; both work without a page, so the suite can read them.
- A section is `## …` or `\subsection{…}`, for the list of contents and for the exercises
  made from notes alike (`sectionTitle`, reading-editor.jsx).
- After a change, compare the library's readings before and after: they hold cases no one
  thinks of.

## Coppock & Champollion: which draft

The worksheets ch6–ch13 follow the authors' draft of 2 September 2026
(https://eecoppock.info/bootcamp/semantics-boot-camp.pdf), S155. Since S177 the
chapter in a key is the draft's too (`ch10.2-neodav` is of Chapter 10); the number
after the dot is the worksheet's place in its chapter, and its title has the section.

- **A key that changes** goes into `RENAMED` in `build/curated-map.mjs`, new → old, and
  the old one is never used again. From that table the code stays what it was
  (`codeSeed`), the registry carries the old key as `was`, saved work, unlocked
  chapters, highlights and `/?ws=` are read under the new one (`composeKeyNow`,
  `composeKeysNow` in app.jsx), the Assign page recognises the copy a version has, and
  `/files/worksheets/` serves the file under both names. A hosted version keeps the
  keys it was saved with. The `id` in a file does not change: `defaultAllowed` goes by
  it, and it still has the older chapter numbers.
- `lc2-unlocked` holds codes (S177): `cc/ch10` was one chapter and is another.

- AGENT and THEME are of type ⟨v,e⟩ and take an individual after IND (`ind`) or
  IND⁺ (`indPlus`); FREE-R (`freeR`) makes a sortal noun relational, with `R` free.
  A phrase of type ⟨e,t⟩, such as *two hobbits*, goes with PRED (`pred`) or PRED⁺
  (`predPlus`), and REL (`rel`) puts *former* on a relational noun (S174).
- Chapter 13 (S178) puts tense, aspect and modals over events. EQ (`eq`) turns a quantifier
  over events into a property of times and worlds with the constants `τ` ⟨v,i⟩ and `χ` ⟨v,s⟩
  (typed `\tau`, `\chi`; the palette has them where the worksheet does), and a TP is of type
  ⟨s,t⟩. What a tense requires stands before it, `t1 < now : λw.φ`, once however often the
  time occurs (`andCond`, engine.js), and a target may be written so: `readTarget` takes a
  comparison of the worksheet's own names for no label.
- Labels are the book's (S173): `&` and `&VP` for a coordinator, AspOrdP over WOLL, *is*
  over *not*, an adverb after its verb. Predicative *a hobbit* stays NP, as the owner decided.
- What a file states under `rules` is what `defaultAllowed` has for it (S173): change both.
- A tense is `[.TENSE PAST T₁ ]`, of type i. `T1` with a plain digit is read as a trace.
- A definedness condition prints as φ : ψ on anything that is not a formula and as
  ∂(φ) ∧ ψ on a formula (`colonDef`, engine.js). What a student types is a conjunction
  until `E.presupposed` makes it one again; store no typed answer without it.
- `test/event-shifts.mjs` (in `npm test`) holds these.

## When a derivation is finished

A tree is done when every node has a meaning and its root has type t or the type
of the answer (S115): `LCFormat.rootTypes(set, problem, allow)` gives the types,
read off the targets, or off the tree where nothing is targeted. Phrases (*the
cats*, *wizard who drinks*) end in e or ⟨e,t⟩; a clause that still wants a closure
shift is not done without it. Formulas are compared by `alphaEqual` and
`alphaEqualAC` (engine.js), which match a variable with its binder in both terms
(`sameVar`); ∧, ∨ and ⊕ are read in any order, and =, ≠ and ↔ from either side (S237).
A step and a target are compared by one function, `sameMeaning` (lcformat.js, S237): a
definedness condition may stand under a connective or outside it, as ∂(φ) or as φ : ψ,
since both notations assume Weak Kleene. A new check of an answer goes through it, or steps
that are accepted can add up to a target that is missed. `LCFormat.judgeAnswer`
(S116) sends back an answer that is right and still has a β-redex in it.
`E.equivByLogic` (engine.js, S244) knows further laws: duality, contraposition, like
quantifiers exchanged, one-point laws within a block. It is a second question, asked where
`sameMeaning` says no, and never part of `normalize`, so no formula is rewritten by it. At
a step it gives the verdict `equivalent`, which is sent back and told what it is; an entry
the student writes and a finished derivation are right by it (`checkEntry`,
`LCFormat.reachesTarget`). Compare a finished derivation with a target through
`reachesTarget`, which leaves the aps idiom to `meetsTarget` and `equivalents`, since an
equivalent form there may come of a raising out of an island. `true` is always right, `false` is not
a claim that two formulas differ: say nothing of the kind to a student.
`test/equivalence.mjs` (in `npm test`) tries what it says in finite models; run it after any change to it.
`test/grading.mjs` (in `npm test`) finishes every library derivation
and compares the grader with a second one written there: run it after any change
to either.

Reset keeps what it took in `beforeReset` (S129, `TreeView`) until the student takes
a step, so that Undo can put it back. A step goes through `effectiveSetMeanings`, which
forgets it; what resolves on its own goes through `putMeanings`, which does not.

Show answer works a derivation by `solveTree`, and by `solveShifted` (S195) where the rules
alone do not reach the root and the worksheet has type shifts. Raising it does not do.

A step filled in by Show answer is marked `given` (S119: `give` and `hasGiven` in
readings.js). A derivation that holds one solves nothing and finds no reading.

Assign & share saves a hosted version through `assignedRows` and `assignedBundle`
(authoring.js): a worksheet already in the version is the version's own copy, and
the library's worksheet of the same key never stands in for it. The page lists the
whole library from the manifest (S129, `assignCatalogue`); a worksheet not yet loaded
has `text: null` and is fetched when it is ticked.

## What is wrong with an answer

`compose/feedback.js` (S120, plain JS, after `exercises.js`) puts a refusal into
words, with nothing written per exercise. `unreadable(set, src)` walks the tokens as
the reader does and names the first that cannot come next. `diagnose(set, answer,
wanted, step)` first looks for a step left half done (the function on its own, the
variable still free, the argument in the wrong λ), then for one change to the
student's own formula that makes it right, and then at names, numbers of arguments
and types. It is null when it finds nothing, and the caller has a general message.

- A message has to be true of the formula in front of it, and points at the place
  without giving the repair. The type message is left out where the right answer
  itself does not come out at the node's type (`typeOf`).
- `x_1` and `x1` are one name (S212, `plainName` in engine.js): the readers and the names a
  worksheet declares go through it, so compare names only as they come out of a reader.
- LaTeX, and what a phone or a paste makes of a symbol, is read by `commands` and `plainInput`
  in engine.js (S213), ahead of every reader. A new command goes into `LATEX_IN`, one with two
  meanings stays out, and what `toLaTeX` prints has to be read back: `test/latex-entry.mjs`.
- A change to the reader (`tokenize`, `parseCore`) has to be made in `walk` too:
  `test/feedback.mjs` (in `npm test`) requires the two to agree on every library
  answer with a symbol taken out or put in. `node test/feedback.mjs --show` prints
  what is said for each kind of mistake.
- `unmatched(set, term, targets, allow)` (S137) is the line for a finished
  derivation that means none of the targets: it names raising or a shift only where
  the worksheet allows it, and a pronoun or trace left free.
- Not covered: wrong answers in SL (the aps worksheets), and entries the student
  writes, which have messages of their own (`entryRefusal`).

## Structures that do not compose

`LCFormat.compositionReach(root, set, allow)` (S91) finds the nodes no
derivation the rules in `allow` admit can compose although their daughters
can be: it tries every allowed rule, up to two allowed type shifts at any
node, raising where allowed (at the level of types: a ⟨⟨σ,t⟩,t⟩ node may leave
a trace of type σ) and every entry of a word, and keeps types only. `TreeView`
shows a red X with "This does not compose" at such a node once its daughters
are resolved, marks the derivation done and turns the stage red; the exercise
lists mark it red; the editor checks the `composes: false` mark against it.
`test/no-composition.mjs` (in `npm test`) requires every library tree to
compose under its worksheet's own rules unless marked `composes: false`, and
tests the search. Keep it green: a false X tells a student that a correct
derivation fails. A derivation marked `composes: false` is headed "Type
mismatch" with its group's instructions under the title, and the worked
solution stops at the X (S97, `shownSolution` in `TreeView`: `solveTree` tries
every rule whatever the worksheet allows). The C&C chapter 6 worksheets carry
such groups from the book's own cases: ch6.1-fa group F, ch6.2-quant group E.

## The way on when every rule is refused

Once a student has tried every rule at a node and each is refused, the dock names
what the worksheet allows that helps there (S117): a phrase to raise, a node to
shift, or a shift to undo, each with a button (`wayOn` in `TreeView`).
`LCFormat.waysOn(set, root, node, at, allow)` finds them, on types only, among the
daughters first and then further down. It names nothing where the worksheet allows
neither raising nor a shift, and a node that cannot compose keeps the red X.
`test/no-composition.mjs` part C works every library derivation by the rules and
these pointers alone, and requires each to be finished.

## Which exercise, and how many solved

`ExercisePlace` (views.jsx, S123) says which exercise is open over a bar for how
many are solved, in all three layouts; a bare count such as 1/10 reads as the place
one is at, so none stands beside the arrows. On a phone `ExerciseLine` puts it on one
line over the sentence (`exNav` in app.jsx), between arrows to the exercises on either
side (S184; S135 had left them out); the bar goes where the line is too short. A solved
exercise ends in Next exercise (`ExerciseOn`), a type mismatch and the type and conversion
exercises too, and the arrows between ready nodes (`FocusPager`) go once no node is ready.

The sentence stands whole over its derivation and in the lists of exercises (S223), since the reading to derive is in brackets
at its end (S221): on a computer five lines at most, and in smaller letters from 60
characters on. A page has one heading of the first level and leaves out no level under it,
in every layout; a box over the page starts at the second. On a phone the bar's title is
the heading of a pushed page that has none itself. `test/browser.mjs` lists them.

## The codes used, and the pages of Help

A code adds worksheets to the library, where they stand once. The codes themselves are
one closed row under it, Codes you have used (S170: `codesOpen`; on a phone a page of
its own), with a ✕ to take one off. A page of Help comes into the app as a box and never
as a `<main>`, since the app has its own (`openDoc`).

## The exercises column

On a computer the list of a worksheet's exercises stands beside the sidebar, 228px
wide (S160). The « at its head folds it to a strip 46px wide with the exercises by
number, counted as `ExercisePlace` counts them, and » opens it again; the choice is
kept (`lc2-ex-slim`). `renderExColumn(folds)` in app.jsx draws both; the list in a
tablet's drawer is drawn without `folds` and does not fold, and a phone has the
worksheet's own page.

## Lists that fold (S215)

`folds` in app.jsx (`lc2-folds`) has what was folded (`true`) or opened (`false`) by hand: a
textbook (`bk:cc`), in the sidebar and on the phone's Home, and a group of exercises
(`<worksheet>/<group>`), in the column, the drawer and the phone's worksheet page. What is
not in it stands as `isFolded(id, first)` is told. Moving to an exercise opens the group and
the textbook it is in, so nothing one goes on to is out of sight. A folded group still counts
in the numbers of the exercises after it. `.bk-tint` is the faint colour of a book's headings.

## Buttons

One family (S131, the last block of themes.css): rounded, 14 to 15px, semibold. Round
buttons lead from one thing to the next: exercises on a computer and a tablet, where the
way on is the filled one, and ready nodes on a phone. On a phone the derivation's
buttons are one bar (`.deriv-bar`), so a button added to the row in `TreeView` needs an
icon (`icoL`) and a short name. Labels are in ordinary letters
where they can hold notation: capitals turn the β of β-reduction into a B.

The row holds what a student needs while composing. What is wanted now and then goes in
Settings, under This derivation (S136: Save as a picture, Copy as LaTeX;
`derivationActions` in app.jsx, which asks the tree through `stageApi`).

## Light or dark, and the first moment

`lookJS` (build/assemble.mjs, S133) runs in the head of every page the build makes and
sets `data-dark` before anything is drawn: as chosen in Settings (`lc2-look`: device,
light or dark), and otherwise as the device has it. `window.composeLook()` paints again
after a choice; nothing else sets the attribute.

- The dark palettes stand in `@media screen`, so paper stays light. A new
  `[data-dark="true"]` rule goes in there too.
- `lightColours` (app.jsx) lends the tree the light palette while the PNG is made.
- `BOOT` is what stands in `#root` until React draws: a line that it is opening, and
  another when the scripts fail. Both scripts there are in old JavaScript on purpose.

## The picture beside a link (S223)

`build/preview.png`, 1200 by 630, is what Slack and the rest show with a link to the site
(`og:image` in `metaFor`, build/server.mjs). `scripts/capture-preview.mjs <address>` makes it
again from a derivation it works in the app: run it when the look of the tree changes.

## The pictures and videos of the guide and Help (S226)

`server/guide-assets/` holds them; `scripts/capture-guide.mjs`, `capture-dash.mjs` and
`capture-walkthroughs.mjs` make them again from a local build with a throwaway database.
The pages are opened at the site's own address, so that a link or a QR code in a picture is a
real one, and `scripts/capture-site.mjs` answers every request from the local copy: nothing
reaches the site. Look at each picture and at frames of each video afterwards, and read its
caption against it.

## Releases

The version is stated in `compose/version.js`, `package.json` and `CITATION.cff`, and
`test/schema-check.mjs` compares them (S123). Zenodo reads `CITATION.cff` when a
GitHub release is published, so set `date-released` to that day first.

## Raising

A phrase raises to any clause above it: `allSNodes` goes by label
(`CLAUSE_LABELS`: S, IP, TP, t, CP and the tense and aspect projections), so a
clause with another label has no landing site. `LCFormat.landingSites(root, id)` is the
one statement of which they are (S220): a clause beside the phrase, such as the relative
clause of the subject, is none. The raised phrase takes the index
`LCFormat.raiseIndex` gives it (S111): that of a pronoun it c-commands where it
stands, which it then binds, and otherwise one nothing in the tree uses, since
Predicate Abstraction binds every variable of its index under the landing site.

A raise clears the meaning of every node over the new trace
(`ComposeReadings.afterRaise`, S113): it was worked out with the phrase in place.

## The ids of exercises

Saved work is stored under `<worksheet>/<exercise id>/<derivation key>`, and every
exercise and derivation of the library has an id (S134). Something new goes in
wherever it belongs, with an id of its own that nothing else in the worksheet has
had; an id in the file is never changed, reused or handed to another sentence.

- Those that had no id were given the key they had by place (`g0`, `g0p2`), which
  `parseJSON` reads as that key; any other id of a derivation is read as `i-<id>`.
  So `g0p2` need not stand third.
- `test/golden-ids.txt` lists every key with its sentence, and `test/authoring.mjs`
  compares the library with it. `node test/authoring.mjs --update` enters what is new
  or reworded, and names any key that is gone. Read the diff before committing it:
  a key whose sentence is now another sentence would show students' work under the
  wrong one.
- `composePlaceKeys` (app.jsx) puts right what a page left open from before S134
  saved. It can go once no such page can be open.
- The steps on a tree go when the tree is edited (S150). They are saved under the
  ids of the tree's nodes, so on an edited tree they would stand on the wrong
  nodes. `ComposeTicks.treeMark` (ticks.js) makes a short mark from the bracketed
  tree, spacing left out, and the saved work of an exercise carries it as `treeMark`.
  Work with no mark takes the mark of the tree it meets; work with another mark is
  left out by `composeWorkOnTrees`, and a line says so once.
- The tick goes with the tree too (S196, `compose/ticks.js`). What `lc2-progress`, the
  account's record and a class's store hold for an exercise is a string of the marks of
  the trees it was solved on, or `true` where no tree is known. Whatever joins two of
  them goes through `joinAll`: a tick on another tree is kept and does not count, so an
  edit undone brings it back.
- A reset is kept too (S198): `r1 t…` is an exercise reset once and solved since. The
  side with more resets holds in a joining. So never delete a tick or write one by hand:
  `reset` and `solve` do it, or another browser brings the old one back. Steps carry the
  number as `resets` (`updWork`), and `composeWorkOnTrees` leaves out those from before a
  reset, since a finished tree that is opened counts as solved.
- The server joins as well (`limits.pb.js`, with `vendor/ticks.js`, in one transaction):
  a browser's save never writes over another's, and the answer is the record as joined,
  which the browser takes in (`takeSynced`, app.jsx).
- In app.jsx `ticks` and `savedWork` are what is kept: save, send and join those.
  `progress` and `work` are what is shown, those of the trees as they are now: every
  view reads these. A tick that is kept and does not count shows as "Changed since you
  solved it" (`nav.changed`, `ExercisePlace`).
- `test/ticks.mjs` (in `npm test`) holds the joining; `test/browser.mjs` has two
  browsers on one account, open at once too, a class and its `/v/` page.

## Saves, storage and what is kept

- A save of a hosted worksheet checks the copy on the server against the one the
  editor opened (S124: `hosted.base`, `contentStamp` in authoring.js) and asks when
  they differ. The request says which state of the version it was made from
  (`basedOn`, the record's `updated`), and `versions.pb.js` answers 409 when that has
  been replaced; a save that leaves it out goes through.
- Sign-ins are counted for each visitor's address (S152, migration 1751700016). The
  `users` collection has 40 password sign-ins a minute and 120 of the session checks
  a signed-in page makes as it loads; every other sign-in, the administrator's among
  them, is under `*:auth` at 8 a minute, since PocketBase takes the most particular
  rule that fits. The address is the last entry of Caddy's `X-Forwarded-For`
  (`trustedProxy` in the settings): without that setting every visitor counts as
  one address and each limit is a limit on the whole site. The sign-in form waits and
  tries again by itself when it is turned away (`patient` and `SIGNIN_WAITS` in app.jsx, a
  minute in all), for making the account too.
- A class makes its accounts and enters its code together (S223, migration 1751700022):
  40 student accounts and 40 codes a minute from one address, and an instructor's account
  at 5. What fills the disk is held back: 40 versions and 120 progress records in ten
  minutes from one address, and for one account 50 versions of 25 million characters in
  all (`versions_lib.js`), counted and saved in one transaction. `test/server.mjs` gives
  each version it makes an address of its own.
- `limits.pb.js` holds an account to twelve progress records and keeps each with its
  owner. `drafts` is closed (migration 1751700011): nothing used it.
- The hosted pages serve their own fonts from `/fonts/` (`ownFonts` in
  build/assemble.mjs, from the @fontsource packages; a page that stands by itself needs
  `fonts.head` in its head, S224); only `dist/` and an exported
  reading still link Google's. /about, under Accounts, says what the server keeps: a
  new thing stored goes there too, and into the note under the sign-up form.

## One's own account

`server/pb_hooks/own_account.pb.js` (S132) changes a password and deletes an account;
both ask for the password. `AccountDialog` in app.jsx is the form for each, opened from
the account menu, the phone's Account page and ⌘K.

- `users.deleteRule` is null (migration 1751700014): PocketBase's own rule let an
  account delete itself with no password, taking an instructor's versions and a judge's
  DACE data with it. Everything that belongs to an account hangs on it by a relation with
  `cascadeDelete`, so a new collection of that kind needs one too.
- An instructor's account is refused while it owns versions, and one with DACE
  judgements (or the `judge` or `dace_admin` flag) always: those are deleted by hand in
  the dashboard.
- A changed password ends every session, so the route answers with a new token.
- /about says that a deleted account is out of the nightly backups within two weeks
  (seven kept by PocketBase, seven by Hetzner). A copy kept longer has to be said there.

## Feedback from anyone

The Send feedback form (S121: `FeedbackDialog` in app.jsx, `/feedback/` and
`/?feedback=1`) posts to `/api/compose/feedback` (`server/pb_hooks/feedback.pb.js`),
which needs no account and records none. Messages are in the `feedback` collection,
which has no API rule. The form lists every detail it sends, so a new
one goes in four places: the form, the list of keys the hook keeps, the
Feedback paragraph of /about (`build/server.mjs`), and the page below. The form shows only on pages the
server serves (`canSendFeedback`). A migration that touches the rate limits adds to
the rules in force and assigns the whole object.

**Feedback received** (S145: `FeedbackPage` in app.jsx, `/?received=1`) is where the
owner reads the messages: a row in the sidebar's foot and in the phone's Menu, with how
many are new. A message is new, planned or done, and may have a note.

- It is for accounts with `users.feedback_admin` (`seesFeedback`), which only the admin
  dashboard sets: `users_guard.pb.js` pins it, and migration 1751700015 set it for the
  owner's account. Every route behind the page asks `mayRead` (`feedback_lib.js`).
- `seen` is a thing apart from the state: a message has been on that account's screen.
  Every morning `watch.yml` counts those that have not (`deploy/feedback-count.sh`, on
  the server) and `deploy/feedback-nudge.sh` opens an issue with the number, which
  GitHub sends on by email, and closes it when none is left. The repository is public:
  the issue and the log may hold the number and nothing else.
- The server sends no email, and the site says so.

## The attempt log

A record of what participants in a study do on the exercises, for the *Language*
article. The design and its stages are in the Claude project,
`claude/attempt-log-design.md`. Nothing is recorded before the School's Research
Ethics Committee has approved the study and the owner has opened it.

- **The server (S163, stage 2).** `server/pb_hooks/study.pb.js` has the routes and
  `study_lib.js` the one statement of what a record may hold (`checkEvent`): it
  refuses any key it does not know, so a new field of a record is added there, to
  `TOP` or `DATA`, and to the leaflet. Migration 1751700017 has `study_settings`,
  `study_cohorts`, `study_participants` and `study_events`, every API rule null, and
  `users.study_admin`, pinned by `users_guard.pb.js`.
- **Dark.** While `study_settings.state` is `dark` every route answers 404. `open`
  takes records; `closed` takes none and still deletes and exports. DEPLOY.md §7c
  has the steps to open it.
- **No account, no address.** A record holds a random study number (`pid`) and no
  account: a request that carries a token is refused, and no collection of the log
  relates to `users`. No record is taken while PocketBase's request log keeps
  addresses (`logsAddresses`). Keep both: the consent text promises them.
- **By code.** The exports name a participant P001 onwards (`study_participants`)
  and never by study number, which is what deletes a record
  (`POST /api/compose/study/withdraw`). A cohort with a release date to come is left
  out of every export.
- `test/server.mjs` reads `study_lib.js` as PocketBase's VM does and works the
  routes: dark, open, closed, the refusals by name, the exports and the deletion.
- **The recorder (S164, stage 3).** `compose/studylog.js` (plain JS, after
  `cards.js`) is `window.StudyLog` on a page the server serves. It records nothing and
  asks the server nothing until the browser holds a study number that is switched on
  (`lc2-study`), and nothing in the interface sets one yet: `StudyLog.join(1)` by hand.
  `record(kind, f)` takes an act, `at(node)` the node the dock is on, and
  `context(ctx)` the exercise from app.jsx, which makes `open` and `leave`. Records
  wait in `lc2-study-q:<page load>` and go at twenty or after thirty seconds, and with
  `sendBeacon` when the page is put away; one is dropped from the queue only when the
  server has answered for it.
- **In the views.** `study(kind, f)` in `TreeView` is the one call, beside the act it
  records; it is silent while a reading that was found is on the stage. A new act of
  the student's gets a call there, and its kind goes in `KINDS` (`study_lib.js`).
  What is not recorded: Test, a worksheet of one's own, teacher mode, an instructor's
  account and an assessment version (`studyOff` in app.jsx), and how an answer was
  entered (`ui.how`).
- `test/studylog.mjs` (in `npm test`) runs the recorder in a made-up browser against
  the server's own `checkEvent`: silence without a number, the queue, the page put
  away, a server that is down, dark or closed, two tabs, deletion. `test/browser.mjs`
  has a journey that reads the records back from the server.
- Not yet: the consent card, the Settings row, the leaflet in the app and the paragraph
  of /about (stage 4). The stable release comes first and the collection of data later.
- **Drafts for the committee (S169).** `compose/docs/study/` holds the participant leaflet
  and the consent form as PDFs, not submitted and not approved; what is in brackets is
  open. They are made from a doc of the owner's, named in the design, so a change is made
  there and the PDFs are made again. The build serves neither.

## Games shared from Who's on my head?

The game at https://www.tstephen.com/whos-on-my-head/ (repo Vrier/vrier.github.io,
another origin) posts a finished game to `/api/whos/games` (S125:
`server/pb_hooks/whos_games.pb.js`) when the player has switched on Share my games
there, which is off by default. The hook keeps numbers and fixed words only, in the
`whos_games` collection, which the admin dashboard alone reads.
`node tools/whos-games/export.mjs` writes them to a file with the names filled in.
The page offers the switch only while `GET /api/whos/games` says games are being
taken. Something new kept goes in the hook, in the page's Shared games section and in
the export.

The daily game there is counted (S222: `server/pb_hooks/whos_daily.pb.js`): the page
posts to `/api/whos/daily` when a first question is asked, when a game first ends and
(`found`, S227) when a player gets there after the program, since a daily game goes on
after it; the hook adds one to that day's record in `whos_daily`. A player can look at who
the program thinks they are at any time, and one who did sends `help: true` when they get
there (S239), which is counted within `won` and `found` and apart, in `helped`, `helps` and
`found_helped`; one who only took hints sends `hint: true`, counted the same way in
`hinted`, `hints` and `found_hinted` (S240); `wins` has the questions of the unaided wins.
`took` (S243) has the questions of everybody who got there, whoever was first and with hints
or without, and `GET /api/whos/daily/{day}` gives it to anyone once twenty have: the page
shows it under a finished daily game.
A question the game can't answer can be suggested (S240: `whos_asks.pb.js`, collection
`whos_asks`): the text and how often it came, nothing of who sent it, listed at `/whos/`. The
daily count keeps totals only, and
the page says so under Daily totals, so nothing about a single game may be added.
`/whos/` (`server/whos-daily.html`) shows them to the account with `feedback_admin`.
Its top (`overview`, S241) sums up both kinds of game and how many ordinary ones were shared.
The names there come from the page's own `daily.json` (`WHOS_PAGE` points a test
elsewhere).

Two to four people can play each other there (S230, S238: `server/pb_hooks/whos_rooms.pb.js`,
with `whos_rooms_lib.js`): one record per game in `whos_rooms`, opened by a six-character
code, with a key for each player that is stored hashed. The page asks for the game every
few seconds and answers the questions from its own database; the hook keeps the turns
and settles whether a guess is right. It holds numbers and fixed words, and the hourly
cron `whos_rooms` deletes a game two days after its last move. The page says both under
Games with a friend, so a change to either goes there too. A player can take a game off
their screen (S233, `/drop`): one nobody has joined is deleted, and in one that has begun
they give up. Games made, joined, finished and deleted are counted by the day in
`whos_friends`, totals only, and `/whos/` shows them under Games with friends.

The page sends `v: 2` with every request since S238 and is told about the whole table
(`lib.table`); without it the hook answers as before S238 (`lib.view`), for pages still
open from then, whose games have `seats` 0. A game begins (`lib.begin`) when its last seat
is taken or whoever made it says so. In a race everybody has one footballer and nobody
waits. Whoever took the fewest questions has won (`lib.won`), and `begin` carries the score
and who asks first over from the game before (`old`, `prev`). Somebody skipped twice
running is passed over until their page looks in again.

Whoever makes a game says how many hints each player may have (S242, `hints`: none unless
chosen, 1 to 3, or -1 for no limit). The page works a hint out by itself, a clue or the
players of a team, and sends `kind: 'hint'` first: the hook keeps who took one, which kind
and how far the game had got (`used`), and tells everybody. What the hint said and which
team it was stay in the browser. `GET /api/whos/rooms` says that the server knows of hints,
and the page offers the choice only then.

Visits to that page are logged by Caddy (S126: the www block of `deploy/Caddyfile`,
applied by hand with `deploy/apply-caddyfile.sh`) and counted by
`deploy/visits.mjs`; DEPLOY.md §9 has both. The page says what a line holds and that
it goes after 90 days, so a change to the log goes there too.

## Sentences with more than one reading

A derivation with several targets, all wanted, has readings to find (S113). The
student chooses none beforehand: a finished derivation fills the slot of the
reading it gives. `compose/readings.js` (plain JS, after `exercises.js`) holds
the logic: `open`/`pack` read and write the work, `judge` says which reading a
derivation gives, `wayOf` how it was reached (a route and a sentence), `keptOf`
what the next derivation starts from, `slots` and `tally` what is shown.

- The readings found are kept in the derivation's `meanings` under `__found`,
  each with its own tree and meanings; `__now` marks the derivation in hand once
  it is entered there. Work stored before S113 (`__scopes`, `__done`) is read by
  `open` and written back in the new form.
- `showing` in `TreeView` puts a reading that was found on the stage, to look at
  only: `effectiveSetMeanings` does nothing, and nothing can be raised, shifted
  or reset.
- `targetsShown: "count"` gives only the number of readings; `targetsRoutes:
  "both"` asks for each by raising and by the Argument raising shifts
  (`Authoring.routeIssues` tells the author when a route is missing).
- `onComplete` runs when every slot is filled, so the exercise is solved then.
- `test/readings.mjs` (in `npm test`) derives both readings of every such
  sentence in the library, in both orders.

## What goes with what

Pointing at a part of the tree lights what belongs with it (S114): a variable and
its binder, a quantifier phrase with its trace, its index and its part of the
formulas above, or a composition step. Nothing is lit until then.

- `compose/links.js` (plain JS, after `readings.js`) holds the logic. `model` runs
  the derivation again with every node of a word's term marked `o`, the id of its
  leaf, and lays the result against the formula shown (`align`), which may be the
  student's own wording. `nodeLink` and `varLink` say what to light and put it in
  words; `paint` lights it by setting `data-lk`.
- The engine hands `o` on through `subst`, the simplifiers and `floatDef`
  (`keepO`). A new rewriting function has to do the same, or its formulas lose
  their links; `test/links.mjs` requires that none in the library does.
- `E.toLinkedHTML` prints what `toHTML` prints with each token in a
  `<span class="lk">` that says what it is bound by (`data-b`, `data-n`), whether
  it is free (`data-v`) and where it came from (`data-o`). A change to `render`
  or `slPrint` has to keep the two in step, which the suite checks.
- `Notation` uses it, so binders light in every formula it draws (the readings in
  the Notes tab are typeset separately). In the tree
  `useLinks` (views.jsx) does the lighting: a formula there carries `data-fn` (the
  node) and `data-part` (`m`, or `b`, `s0`, `s1` … round a type shift), a node box
  `data-lkbox`.
- Two colours, `--link-a` (solid underline) and `--link-b` (dashed), used for
  nothing else. The switch is in the View menu (`lc2-links`).

## The card on what is pointed at

What `links.js` says of a part of the tree is shown in a card beside it (S139):
the sentence, the step written out, the rule's definition, and the terms in it as
links to definitions of their own. The type under a node has a card too.

- `compose/cards.js` (plain JS, after `links.js`) has two halves. `cardOf`,
  `typeCard` and `termCard` say what a card holds, from `TERMS` and `RULES`, where
  `[[words|key]]` is a link to a term; `sentence` finds the terms in a sentence of
  `links.js` (`WORDS`). `host` draws the cards in a layer over the page and keeps
  them: a card the pointer opened is kept once its ring has closed (`HOLD`), and
  goes when the pointer has left it, what it belongs to and the cards over it.
- `useLinks` (views.jsx) shows the card: by hover after a rest, by a tap at once.
  From the keyboard the line (`.link-note`) stays and I opens the card
  (`linkKeys.more`). While a card is kept the pointer lights nothing else.
- A definition is ours to word, in the house style; `test/cards.mjs` (in
  `npm test`) checks that, that every link leads to a definition, and makes the
  card of every node in the library: the step it writes out has to come to the
  node's meaning. A new rule of composition needs an entry in `RULE_SAYS`.
- One wording for each rule (S154): `RULE_SAYS` in `lcformat.js`, in our own words.
  `line` states the rule in one sentence and `more` says what the node then means.
  The rule chooser and the instructor's list show the line (`ruleLine`); the Rules
  tab, the card and Help's table show both (`ruleText`, `ruleSays` with its links).
  `RULES` in cards.js and the definition of raising are made from it, and
  build/server.mjs fills Help's table (`<!--rules-->`). A rule is stated nowhere
  else: `test/cards.mjs` holds that. The reason a rule is refused, and the Rules
  tab's How to use, are other texts. To do (PLAN.md §14 D2): the textbook's own
  statement of each rule, quoted with a § pointer, by worksheet.
- Outside the tree anything may carry a card (S142). An element with `data-card`
  has one, opened by `auto` in cards.js: the key of a term, `rule:FA`, `type:⟨e,t⟩`,
  `shift:lift`, or a card as JSON (`{ k, t, s, d }`). `data-card-key` gives a button a
  card for I alone, so that resting on the button to choose it opens nothing.
  `<Glossed text>` (components.jsx) prints a text of the app's with its types,
  rules and terms marked (`gloss`, `.gl`): the reason a rule is refused, the type
  shifts, the pointer when every rule is refused, what is said of an answer, the
  hints, the editor's messages. `useLinks` leaves anything with `data-card` alone.
  One host serves both (`ComposeCards.the()`), and each card has an owner.
- A card made on the spot is held by its element (S146): `data-card="*"` (or
  `data-card-key="*"`) and `ref={holdCard(card)}`, where `card` is the card or a
  function that makes it. The shift chooser's cards are such (`shiftCard` in
  cards.js): the shift, and the type and the meaning the node would have with it.
- `<Glossed text sisters>` takes the two daughters where the text is the reason a
  rule is refused (S146). `gloss` marks the two types the reason ends in with
  their places, the element carries `data-lit` (`<node>:a` or `:b`), and `useLinks`
  lights that daughter's box and the type; a refused rule that holds the keyboard
  lights both. A reason of `candidateRules` that names the daughters' types has to
  end in them, in their order, joined by "and": `test/cards.mjs` holds that.
- Every key of the palette has a card (`SYMS`; `SL_SYMS` for the aps idiom), the
  variables and the punctuation of a touch screen aside. A new key needs a name
  and a sentence there, or the suite fails. The tags of a reading are in `TAGS`.
- Auto-apply composition rules (S182) is an instructor's: `mayAutoCompose` in app.jsx
  admits one signed in on the site and the offline builds of an instructor, and never
  Test. The choice is kept in the browser (`lc2-auto-compose`), so whatever reads it
  goes through `allowed`, or it would act for a student on the same computer.
- A switch of the View menu has a line that says what it does (`says` in
  `viewSwitches`, app.jsx); the menu moves left where the stage would cut it off.
- Reach (S151). **Keyboard:** I opens the card of what holds the keyboard. On a
  node `more` adds the node's type and its shifts as links (`alsoOf` in `TreeView`),
  and a node with no meaning opens the card of its label; on a refused rule the
  card holds the reason (`refusedCard`). `<Glossed>` prints a marked word as a
  button of its own (`button.gl`), and as a span where the text stands inside a
  button (`plain`); what else carries a card outside any button gets `{...cardStop}`.
  Nothing inside a button or a node's box may be a tab stop. Enter and Space open
  such a card, and Escape closes any card. **Touch:** a finger held for `PRESS`
  opens the card of what a tap would choose, and the press, the click and the menu
  that follow are swallowed (`auto`). **Switches:** `lc2-cards` (the View menu;
  `data-cards` on the root) stops the pointer and the tap and leaves I and the held
  finger; the lighting has its own (`lc2-links`), and `useLinks` takes `light` and
  `cards` apart. **Times:** cards.js reads `data-card-wait`, `-hold` and `-grace` off
  the root (`times`); Settings sets the first (`lc2-card-wait`) and, with Keep a
  card open at once (`lc2-card-keep`), the second to 0; `?cardtimes=350,1200,450`
  states all three for one visit, to try them.
- A card is a dialog that is not modal. One that holds the keyboard is not closed
  by a scroll, and one too tall for the window scrolls inside itself under its head.
- The glossary of /help is made from `TERMS` by `glossaryHTML` (build/server.mjs).
- A word and its entry (S156). `wordLink(M, ids, from)` in links.js is the link of a
  word of the lexicon: its leaves (`leavesOf(M, words)`), their formulas, and its
  part of the formulas above. A leaf with no other link has it, and every link of
  such a leaf carries `words`, which `paintWords` lights in the Lexicon tab: a row
  there says whose entry it is in `data-lexrow`, a JSON list of its words. The tab
  stands outside the stage, so `useLinks` listens on the document for it (`rowAt`):
  an entry pointed at, or holding the keyboard, lights its places and opens no card.
  A leaf's card (`Word`) opens for the pointer only when something above is marked.
- A target and its words (S157). `layOn(M, id, term)` in links.js lays a target
  against the formula of the root, and `reachedTarget` in `TreeView` asks for it
  only when the root's meaning meets that target: an unfinished derivation is not
  told which word gives which part. The line (`.prob-target-line.reached`), and the
  formula of the reading the tree on the stage gives (`ReadingSlots`), then carry
  `data-fn` of the root and `data-part="t"`, so `paint` lights them with the root's
  own formula, and a part pointed at leads to the node it came from (`at` in
  `useLinks`). Where the two cannot be laid together the target stays as it was.
- Prose (S158). `glossDOM(root, { abbrs })` marks the terms, types and rules in a
  page of prose, once in each section, as stops of the keyboard: the reader calls it
  on a reading after `Lingdown.renderInto` and before it puts the highlights back,
  and `glossDoc` in app.jsx on Help and the guide where the app shows them
  (`GLOSSED_DOCS`; the pages about the site are left alone). It wraps a word where
  it stands and adds no text, which is what keeps a highlight in place: the reader
  stores one as a quote and the number of times the quote comes before it. In prose
  "free" is a term only when said of a variable (`proseNames`), and a reading's
  rules go by their letters too (`ABBRS`). A name that stands a second time is left
  alone and nothing is looked for inside it. `ReaderPanel` takes the key of its
  worksheet (`readerKey`), since it reads its highlights once, when it mounts.

## Entries the student writes

A lexicon entry marked `"studentWrites": true` (S109) is left for the student:
its words have no meaning in the tree until an entry is accepted, and the
worksheet's denotation is the key. The logic is in `lcformat.js`
(`studentEntryOf`, `readEntry`, `checkEntry`, `entryOutline`); `solveTree` and
`compositionReach` still read the key. In `views.jsx`, `useStudentEntries`
(called in `app.jsx`) holds the draft, the feedback and the hints, so the dock
(`mode: 'write'` in `TreeView`) and the row in the Lexicon tab
(`LexiconWriteRow`) edit one draft. Accepted sources are kept in the work store
under `<worksheet>/__lex` and checked again on loading. In the views a leaf's
meaning comes from `getMeaning`, never from `solution`, or an unwritten entry
leaks. `test/student-entries.mjs` (in `npm test`) checks the mark, the refusals
and that every library entry accepts itself. Not yet: words a Lambda Calculator
file leaves undefined, which have no key.

## Words with several entries

An entry marked `"alternative": true` stands beside the other entries of its words
(S187), and the student chooses one at the leaf, as in a Lambda Calculator file. Both
come to `set.lexAlts`, which holds only words that have a choice in a JSON worksheet, so
test `set.lexAlts` before asking for a word. Without the mark the last entry holds, as it
always did: no worksheet made before S187 reads differently.

- A leaf's meaning carries `alt`, its place among the readable entries, also in
  `baseMeaning` under a type shift. `solveTree(root, set, want)` takes the choice that
  gives one of the terms in `want`; `TreeView` passes the targets still to find, so Show
  answer fills in a reading that is wanted.
- `chooseEntry` (views.jsx) opens the choice, for the first time or again. Another entry
  clears what was composed over the word.
- `waysOn` names in `entry` the words another entry of which lets a node compose, and
  `unmatched` (feedback.js) the words chosen for in a derivation that misses its target.
- Two entries can give two readings: `wayOf` says "him as k", and `keptOf` leaves such a
  word out, so that it asks again for the next reading.
- `data-lexalt` on a row of the Lexicon tab says which entry of a word it is
  (`rowAlts`, `leavesOf`, links.js): it lights only the leaves that have that one.
- In the editor `offerChoice` marks a word's rows and `entryOf` finds the entry a row
  became: never look a row's entry up by its word. `meaningsOf` gives `picks`, the entry
  taken at each leaf, and `pickNames` names readings by them.
- `test/several-entries.mjs` (in `npm test`) holds these. No library worksheet has a
  choice: it tells the senses of a word apart in the tree, `must_EPIST` and `might_CIRC`,
  and pronouns by their index.

## Type shifts an author defines

`rules.ownShifts` (S188) gives a worksheet type shifts of its own. `readOwnShift(set, d)`
(lcformat.js) reads one and checks its function against the types stated; `parseJSON` puts
those that hold into `set.ownShifts`, as shifts like those of `SHIFTERS`, with keys
`own-<id>`, and switches them on in `set.config.shift`.

- Ask `shiftersOf(set)` or `shifterOf(set, key)` for the shifts there are, and
  `applicableShifts(type, set)` for those of a type. `SHIFTERS` alone is the built-in ones:
  a list made from it leaves out the worksheet's own.
- A type is read by `readShiftType` and compared by `matchType`; its Greek letters are type
  variables (`{ var: 'σ' }`). `inferType` with `{ poly: true }` gives the most general type
  of the function and grounds nothing.
- Such a shift is in no table of cards. `shiftKey(set, key)` (cards.js) gives the card for
  its name, and `shiftCard` takes the shift itself.
- One over any type can make more types than `compositionReach` keeps. A node over such a
  one (`cut`) is never reported as failing, since a false X is worse than none.
- They count as scope shifts for the way a reading was reached (`wayOf`), since what they do
  is not known.
- In the editor they are `state.own`; `ShiftDialog` writes one, `ownIssues` says what is
  wrong, and the check of the worksheet has it.
- `test/own-shifts.mjs` (in `npm test`) defines the built-in shifts again as an author would
  and compares the two on every entry of the library.

## The worksheet editor

`compose/authoring.js` (S110, plain JS, loaded after `exercises.js`) is the
editor's model; `editor.jsx` is its views.

- `openWorksheet(text)` → the editor's state, `writeWorksheet(state)` → the
  file. Each lexicon row, exercise and derivation keeps its source object
  (`src`) and the rest of the file is kept as `base`; an untouched part is
  written back as it was read, and a touched part is its source with the edited
  fields replaced. A new field of the format therefore survives editing before
  the editor knows of it. To make the editor edit a field, add it to `rowOf` /
  `itemOf` / `groupOf`, to the matching `…Fields`, and to the matching `write…`.
- An exercise or derivation with no id is keyed by its place (`g0`, `g0p1`), so
  it goes without an id until it is moved, and then takes the key it had as its
  id (S134): an edit must not detach saved work.
- `worksheetSet(state)` is `parseJSON` of the written file. The previews, the
  messages and Test all read it; there is no second reading of a worksheet. The
  rules shown are the rules in force: `LCData.defaultAllowed` fixes those of the
  library's worksheets by id, and a worksheet whose rules are changed drops such
  an id so that its own rules hold.
- `diagnoseTree(src, set, allow, { composes, targets, lex })` says what is wrong
  with a tree, and `diagnoseRow` with a lexicon entry. A message is a sentence
  with notation in backticks, a level (`error`, `warn`, `info`) and its `fixes`;
  `applyFix` in `editor.jsx` carries out the ones that are not a new tree.
- `meaningsOf(src, set, allow, { targets })` (S111) finds every meaning a
  student can derive for a tree: it raises any quantifier to any clause and
  shifts any node up to twice, where the worksheet allows it, with terms where
  `compositionReach` keeps types. The editor offers these as targets, and
  `checkTargets` reports a target none of them meets. `test/authoring.mjs` runs
  it on the library: every target is reached (`KNOWN` is empty since S112).
- A target is read and compared in one place, `LCFormat.readTarget` and
  `meetsTarget`, by the workspace, the editor and the server's validator.
- The tree is drawn under its text (S112: `TreeDrawing` in `editor.jsx`). The
  text stays the only copy: `treeSpans` reads it as `parseTree` does and keeps
  where each node stands, an edit (`joinNodes`, `renameNode`, `liftNode`,
  `dropNodes`) replaces those characters and no others, and the drawing is read
  back from the result. `treePicture` gives each node its type and state from
  `compositionReach`, `treePlaces` its position. Half-typed text is a list of
  pieces, never an error. `test/authoring.mjs` compares `treeSpans` with
  `parseTree` and runs every edit on every library tree; keep the two in step.
- `useDraft` holds the draft, its undo steps and the one draft put aside
  (`lc2-fe-state`, `lc2-fe-saved`, `lc2-fe-aside`). What the draft is tied to is
  kept beside it in `lc2-fe-link` (S137: its id, the key it is saved under, the
  hosted version and the account), and `FileEditor` hands the hosted version back
  to the app when the same draft is opened again. A new way of opening a hosted
  worksheet needs nothing more; a new way of replacing the draft has to give it a
  new id, as `replace` does. Anything that replaces the
  draft goes through `replace`, or through `openInEditor` in `app.jsx`, which
  gives the editor a new key.
- Test (`launchCustom` in `app.jsx`) opens the whole worksheet as a custom set
  with `test: true`: the student's view even in teacher mode (`asTeacher`), keys
  under `custom<n>/`, dropped at the next launch and never counted.
- **The layout** (S207, `FileEditor`): one header row, the rules as a line (`RulesLine`) whose
  switches open under it (`RulesPanel`), and the lexicon and the exercises side by side. On a
  phone (`asPage` false) the editor is the whole screen: `paneOf` gives each panel its tab, a
  tab not shown is `.is-off` (it keeps its width and its place), and the symbols come with the
  fields in `SYM_FIELDS`. A new button goes into the File menu (`fileItems`), which both have.
  Save has one meaning at a time: a worksheet of a class goes back to it, and any other to My
  worksheets. A copy taken of a class's worksheet never gives the draft its key (`keepCopy`,
  `stay`). `savedAs` compares the draft with what was saved by `contentStamp`, so the line by
  the title is true. The arrow is the one way out (`leave`); the draft waits in the sidebar's
  foot, the rail or the tablet's bar (`waiting`, app.jsx). The Share button over a derivation
  goes by `shareVid`: the worksheet that is open, never the draft that waits.
- **A worksheet in a link** (S210): `/?editor=1#ws=…` opens one as a draft; the demo on the
  owner's homepage makes such links (`Authoring.toLink`, `fromLink`). Anyone can write one, so
  `plainWorksheet` builds it anew from named fields of bounded length: add no field there that
  is ever drawn as markup, notes least of all.
  A worksheet is somebody else's text: whatever goes into the page as markup is escaped where
  it is made, and the journey 'a worksheet with markup in every field' holds that. A new place
  that shows a field of a worksheet gets a line there.
- **Starting a worksheet** (S209): while a draft has no content `starts` offers the example
  (`Authoring.starterText`, which the check has to find right), a copy (`CopyWorksheet`, with
  the list of `BringEntries`; `Authoring.copyText`) and a file. ⌘S is Save (`saveKey`), and
  Enter in the lexicon goes on to the next field or makes an entry (`onEnter`).
- **The exercises column** (S206): a derivation folds to a line (`DerivationRow`, `open`),
  which has how it stands and the worst of its messages, so nothing wrong is hidden. A
  worksheet of more than `FOLD_OVER` derivations opens folded. `fePlace` keeps the folds,
  the scrolling and the derivation tested, by the id of the draft, for the next time the
  editor opens. What leads to a derivation opens it first (`goToPlace`, which acts once it
  is drawn). `Authoring.moveTree` takes a derivation one place up or down, over the end of
  an exercise into the next: there its key is new, and students' work on it stays behind.
  What removes something says so through `onRemoved`, with its Undo.
- **Entries from another worksheet** (S186): `entriesOffered(state, from)` says for each
  entry of another worksheet whether it is new, here already, another entry for a word
  that has one, or stopped, with the reason; `takeEntries` brings the chosen ones in with
  the names they need. The one rule is that an entry means here what it meant there:
  `alone` reads it in this worksheet and compares, whatever the steps before it decided.
  A letter this worksheet uses nowhere is declared again (`instead`), a bound one that is
  in use takes another of its type, and a constant that is another word's gets a new name.
  `BringEntries` in `editor.jsx` is the box, and `editorSources` in `app.jsx` its list.
- **The check of a worksheet** (S186): `checkSteps(state, { budget, sections })` gives the
  work in pieces and `checkWorksheet` does it at once. It says nothing of its own about an
  entry or a tree: it collects what `diagnoseRow`, `diagnoseTree`, `checkTargets` and
  `routeIssues` say, leaves out `info`, and adds what belongs to no single place. A new
  message of theirs is in it at once. It has to find nothing in the library, or an
  instructor would be stopped for no reason. Host & get code and Save on a hosted worksheet go through
  `checked` (`FileEditor`); findings let go once do not stop the next save (`letGo`).
- `test/authoring.mjs` (in `npm test`) round-trips every library worksheet,
  compares the switches with the rules the app applies, and checks every message
  and that its repair repairs.
- **The letters added with one press** (S220) are `Authoring.VAR_PRESETS`, and `addLetters`
  declares them: a letter that no entry and no target uses changes its type, and one in use
  stays, so that the new type has it with a prime. A letter never stands in two rows.
- **Nothing goes by the order of a file's keys** (S219). Host & get code, the editor's save
  and the bundles of /files send a worksheet as an object, and PocketBase stores an object
  with its keys in alphabetical order. A letter declared at two types was read by whichever
  came last, so the server refused what the app had read. `LCFormat.twiceDeclared` finds
  such a letter: `parseJSON` reports it as an error, the editor's check says so
  (`twotypes`), and `test/server.mjs` hosts every published worksheet and bundle as an object.

## The notes of a version (S192)

A hosted version has notes of its own (`versions.notes`), which its students read in the
Notes tab of the worksheets that have no reading. `VersionNotes` in app.jsx edits them from
My versions, in `ReadingEditor` with `version` set: nothing there makes exercises, and
`foot` holds what saves them. Saving fetches the record first and asks when its notes are
others than those opened. It compares the notes and nothing else, since a student who joins
changes the record's `updated`. The old dashboard at `/dash` (dash.jsx) is gone with it;
all it did is on My versions, renaming too.

## Finding a worksheet (S138)

The library is public: its codes are on About and its titles are in the page's
manifest (`window.COMPOSE_LIBRARY`). So the search of the sidebar, the palette and the
phone's Home find its worksheets for anyone, under **Library**, whether they
are in the list or not, and opening one does what its code does (`applyCuratedEntry`).
`searchWorksheets(q)` in app.jsx gives `{ mine, library }`: `mine` is what `LIB` holds,
matched on title, collection and, for a library worksheet, chapter and book; `library`
is the rest of the manifest, title matches first. A class and an instructor's version
reach the search through `LIB` alone, so only those who have them find them. Keep it
so: nothing that is not in the manifest or in `LIB` may be listed.

## The Share box (S138)

`VersionShareModal` gives one link and its QR code, of two: **With an account**, shown
first, is `/?code=CODE`, which signs the student in and puts the class on the account;
**Without an account** is `/v/<slug>`. A new code stops the first, and the box says
so. The canvas is drawn at 300px for the PNG and shown smaller by CSS on a low screen;
the box scrolls when the window is lower than it.

## The site in a browser

`npm run test:browser` (S122, `test/browser.mjs`, outside `npm test`; GitHub runs
both) opens the built site in the engines behind Chrome, Firefox and Safari and does
what a visitor does. Each entry of `JOURNEYS` is a title, a size (`desk`, `tablet`,
`phone`, `sideways`, or `low` for a desk's page at 400%) and a function; an error in
the page fails it.

- Once: `npx playwright install chromium firefox webkit`, and `server/pocketbase`.
  Build first: it tests `server/pb_public`. `node test/browser.mjs webkit --only phone`
  runs some of it, and `COMPOSE_SHOTS=<dir>` keeps a picture of what failed.
- The answers typed come from the engine (`stepsOf`), so a new worksheet needs
  nothing here. Wait for something to appear, never for a time; the tree glides after
  a step, so take a position with `still`. `until` asks an async condition again until it
  holds (S219): `waitForFunction` by itself takes the promise for true and goes on at once.
- WebKit on Linux is not Safari on a phone: that is still checked by hand.
- The paper on arXiv describes 1.6.0 and quotes `npm run stress` (`scripts/equivalence-stress.mjs`, the whole of its Table 6 since S244,
  published worksheets of the default idiom only). It is run by hand and is not one of the suites. (S235)
- The Accessibility page quotes `scripts/a11y-*.py` with a date and a browser. After a
  change to the derive view run them (`python scripts/a11y-audit.py <address>/cc/`) and
  bring the page up to date.

## Linglib cross-check

`test/linglib-rules.mjs` (in `npm test`) compares the rule chooser with the
composition rules of [Linglib](https://linglib.io), the Lean library of formal
linguistics: for every pair of sister types up to size five over t, e, s, v, n,
and every sister pair in the library, `candidateRules` and `applicable` must
offer the rules Linglib's definitions admit, with the same mother type and
direction. The expected answers live in `test/fixtures/linglib-rules.json`,
generated by `node tools/linglib/regenerate.mjs`, which needs elan and about
11 GB for Lean and Mathlib (`tools/linglib/README.md`). Regenerate after a
change to the composition rules, or when the suite warns that the library has
sister types the fixture lacks; Lean is never needed to run the suite itself.
`node tools/linglib/derivations.mjs` (outside `npm test`, needs the same Lean
set-up) proves in Lean that each derivation in its fragment means what COMPOSE
computes and what its targets state; `tools/linglib/known-failures.txt` lists
the failures already understood.

## The number of a session

Several sessions run at once, so a session takes its number before it starts (S146):
`node scripts/next-session.mjs <topic>` gives one more than the highest number in
PLAN.md §8 on `origin/main` and in the names of the branches on GitHub (`s<n>-…`),
and prints the push that takes it. Push that branch at once, before any work, and
name the commits and the PLAN.md entry after it. A session that finds its number
taken at the merge takes the next one, and says so in its entry.

## Commits and attribution

Commits are authored and committed as Thomas Stephen, with the name and
address the repository's other commits carry (`git log -1 --format='%an <%ae>'`
on `main`). A cloud session's git identity defaults to Claude, so pass both with
`-c user.name=… -c user.email=…` on every commit. Commits and pull requests carry
no Claude attribution: no `Co-Authored-By: Claude` or `Claude-Session:` trailer
in a commit message, and no "Generated with Claude Code" line or session link
in a pull request description. This overrides the attribution a Claude session
adds by default; `.claude/settings.json` turns Claude Code's off. S88 rewrote
the history from 6 October to take out what was there; its PLAN.md §8 entry maps
the old commit IDs to the new.

## Pushing to GitHub (Cowork sessions)

Remote: `git@github.com:Vrier/compose.git` (repo is public; pushes authenticate
with the write deploy key `.github-deploy-key` in the repo root — gitignored,
added to GitHub 2026-07-09).

Since S83, work reaches `main` through a pull request: commit on a branch,
push the branch, open a pull request, and merge it when Thomas says so. Push a
branch with:

    GIT_SSH_COMMAND="ssh -i .github-deploy-key -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new" git push git@github.com:Vrier/compose.git HEAD:refs/heads/<branch>

The SSH URL is spelled out because a working copy's `origin` may be the HTTPS
URL, which the deploy key cannot authenticate. Nor can the key open a pull
request: open it at `https://github.com/Vrier/compose/compare/main...<branch>`
in a browser signed in as Thomas. To merge, rebase the branch onto
`origin/main` if `main` has moved and rerun the suites, then either push the
branch head with `HEAD:main` in place of `HEAD:refs/heads/<branch>` (GitHub
records the fast-forward as the pull request's merge) or use GitHub's merge
button.

Every push to `main` triggers `.github/workflows/deploy.yml`: full test suite,
then SSH deploy to the VPS (167.233.233.109 → compose.tstephen.com). Do not
push red: CI failing means no deploy, but keep main green regardless.
Pushes to any other branch, and pull requests, run
`.github/workflows/test.yml`: the same suites, with no deploy.

On a Linux mount of the Windows working copy, git cannot remove its own lock
files unless the session is allowed to delete files in that folder, so ask for
that permission before the first git write. HANDOFF.md (local, gitignored)
has the details, and the workarounds for a session without it.
