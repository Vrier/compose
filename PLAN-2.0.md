# COMPOSE 2.0: exercises in models

The plan of record for 2.0 and its session log. It lives on the branch `v2` and is not for the current stable release. PLAN.md stays the plan and the log of the stable release, and no 2.0 session writes to its §8: an entry there on both branches would conflict at every merge.

Written on 24 December 2026 against `main` at `94efdf1` (S169, version 1.5.0, 78 worksheets, 693 derivations). `main` was at `fa6113b` (S171) when the first session ended.

## 1. What 2.0 adds

Every exercise in COMPOSE 1.x is a tree to compose. The student reaches truth conditions and stops there. 2.0 adds the step after that: what a formula is worth in a small situation the student can see and touch.

One new part of the engine carries all of it, an evaluator that gives a formula its value in a finite model (`compose/model.js`, stage 1). On top of it sit four kinds of exercise:

| Kind | The student | Screens |
|---|---|---|
| `judge` | says whether a formula is true, false or undefined in a situation | 1, 2, 6, 8 |
| `members` | taps everything a predicate is true of | 2, 5 |
| `denote` | taps what a term picks out, or says it is undefined | 5 |
| `arrange` | changes a situation until formulas have the values asked for, or says it cannot be done | 3, 7 |

and five ways of drawing a model: shapes around a line, people and their relations, a lattice of sums, worlds, and a timeline.

This opens chapters 1 and 2 of Altshuler, Parsons & Schwarzschild (*A Course in Semantics*) and the exercises of Coppock & Champollion (*Invitation to Formal Semantics*) that are not derivations. PLAN.md §10a also has Chierchia & McConnell-Ginet, Gamut, de Swart and Kearns waiting on the same module.

The eight screens are working mock-ups, kept outside the repository: on one canvas in Claude (https://claude.ai/artifact/1DbZ6RWUNCFbxb3Abs3Bbi, private to the owner) and in the package `compose-2.0.zip` the plan was handed over in. §6 says what they settle.

## 2. Decided by the owner

- This is COMPOSE 2.0. It stays out of the current stable release.
- The situations exercises (screens 1 to 4) were parked on 24 December 2026 for future implementation, and are part of this.

Answered on 24 December 2026, before anything was built (S172):

1. **A situation with no squares** makes *every square is above the line* true in the chapter 1 exercises of Altshuler, Parsons & Schwarzschild, as the book's rule for ∀ in chapter 2 says. Screen 3, part [B], is solved by a situation with no squares.
2. **The sets step** appears from §1.5 on, where the book introduces sets. The situations exercises of §1.4 go without it.
3. **Models** are the books' own, with their names and individuals and a § pointer. The mock-ups use names of ours, so their models are replaced when the worksheets are written (stage 7). To settle then, book by book: how much of a model may be taken. The figures are not copied, and the terms of von Fintel & Heim's notes (`compose/docs/VON-FINTEL-HEIM.md`) hold for anything of theirs.
4. **Also in 2.0**, all three of the things set aside earlier: assessment mode and marking for accounts, hints for individual steps, and the collection of data for the *Language* article. They are stages A, H and D in §4 and have yet to be planned in detail. Nothing is recorded before the School's Research Ethics Committee has approved the study and the owner has opened it (CLAUDE.md, "The attempt log").

## 3. Keeping it out of the stable release

`main` deploys to compose.tstephen.com on every push, so nothing of this goes to `main` until the owner says that 2.0 is to be released.

- `v2` is one long-lived branch, made from `main` at `94efdf1`. `test.yml` runs the suites on every branch but `main` and deploys nothing.
- Each session works on its own branch, `s<n>-topic`, taken with `node scripts/next-session.mjs <topic>` and pushed at once, and goes into `v2` when the owner approves that merge by name.
- The script reads the numbers in PLAN.md on `main` and in the names of the branches on GitHub. A 2.0 session has no entry in PLAN.md, so its branch is what holds its number: leave the branch on GitHub after it has gone into `v2`.
- Bring `main` into `v2` at the start of each session, so that fixes to the stable release arrive early.
- No migration of the live database, and no change to published codes or worksheet keys.
- Fixes that the stable release also needs are made on `main` first.

## 4. Stages

Each stage is one or two sessions and leaves every suite green.

| | Stage | Done when | State |
|---|---|---|---|
| 0 | Branch `v2`, this file, the owner's answers recorded | the suites pass on `v2` unchanged | S172, waiting for the merge into `v2` |
| 1 | The evaluator, `compose/model.js`, from the prototype, with functions such as AGENT | a suite `test/model.mjs` holds the 92 checks and more; no page changes | S172, waiting for the merge into `v2` |
| 2 | The format: a `models` block and the new kinds, in the parser, the schema, the server's validator and FORMAT.md | a sample file of each kind loads and is validated; the golden files of the present library are unchanged | |
| 3 | `judge`, with shapes and people | screens 1 and 8 work on phone and desktop, by keyboard and with a screen reader | |
| 4 | `members` and `denote`, with sets and the lattice | screens 2 and 5 work | |
| 5 | Worlds | screen 6 works, and the truth table for □ and ◇ | |
| 6 | `arrange`, with the timeline and then the shapes | screens 7 and 3 work | |
| 7 | The worksheets, one book at a time | each has been checked against the book's own text and figures | |
| 8 | The editor, so that instructors can write models; the lecture view (screen 4) | a worksheet of each kind can be made without touching JSON | |
| A | Assessment mode and marking for accounts | to be planned with the owner | |
| H | Hints for individual steps | to be planned with the owner | |
| D | The collection of data: stage 4 of the attempt log, and the new kinds in its lists | the committee has approved the study and the owner has opened it | |
| 9 | Release: the guide, About, help pictures, version 2.0.0 | the owner asks for `v2` to go to `main` | |

**Work that needs no model** can go in at any stage after 2, and is listed in §7: chapter 5 of Coppock & Champollion (types and λ-conversion), lexical entries for students to write, and some missing trees.

## 5. Technical design

Line numbers are for `main` at `fa6113b` (S171). Find them again by name before relying on them.

### The evaluator (stage 1, done in S172)

`compose/model.js` is an IIFE that sets `window.ComposeModel`, with the CommonJS footer `engine.js` and `lcformat.js` have. It reads the terms the engine builds and changes nothing in the engine.

```
evaluate(term, model, { g, types, constants, idiom })  -> true, false, UNDEF, an entity, a number or a function
extension(term, model, type?, opts)   -> the values a one-place function is true of
because(term, model, opts)            -> the counterexample or witness that settles a quantifier
domain(model, type)                   -> the values a variable of that type ranges over
signature(model)                      -> the type of every constant the model fixes
issues(model, { types, constants })   -> what is wrong with a model: level, path, message
LIMITS                                -> what a model may hold
```

| | |
|---|---|
| Individuals | strings; with `sums: true` the domain holds every sum, written `a+b`. `sums: ['e', 'v']` closes events too |
| Times | intervals of a finite line, written `1..3` |
| Worlds and events | listed by name |
| Predicates | lists of tuples in the engine's order, `likes(x,y)` being `likes(x)(y)` |
| Functions | `funcs`: a table from argument to value (`agent: { e1: 'a' }`), or tuples that end in the value. Where there is no row the function has no value |
| Undefined | functions and connectives are strict; a quantifier is undefined if its scope is undefined for some value; `∂φ` is undefined unless φ is true; ι is undefined unless exactly one value fits |
| `*P` | closure under sum, for one-place and two-place predicates (§9.4), over the sort P ranges over, found once for each predicate |
| Types | the model gives each constant its type (`signature`); a bound variable's type is inferred from its scope by `LCFormat.inferType` under that and the worksheet's `typeEnv`; `x′` and `x₁` take the type declared for `x` |
| `⊆`, `⊑`, `≤` | inclusion of times, inclusion of sets or parthood, by what is related. The engine reads `⊑` and `⊆` as one operator |
| The aps idiom | `idiom: 'aps'` unfolds the logic SL first, and a formula with a free variable is undefined (§2.3.3 of that book) where elsewhere it is an error |
| Limits | 12 individuals, or 4 atoms with their sums (15 individuals); 8 worlds; 8 events; a time line of 9 points (45 intervals). Proposed in S172, for the validator of stage 2 |

Left out, as planned: **quantifiers over functions**. Five targets of the library have them (barwise-cooper, montague-ptq-int, vfh2.4-backgrounds), and the evaluator says so by name.

`test/model.mjs` (in `npm test`) holds the 92 values of the prototype, the types, the functions, the relations, the limits and the reach over the library. `node test/model.mjs --show` lists the targets with no value.

**Not yet in any page.** `model.js` is not in the two script lists of `build/assemble.mjs` (`PLAIN` at line 55 and `ORDER` at line 58), so no built page changes. Register it after `lcformat.js` in the stage that first needs it in a page. `server/pb_hooks/vendor/` is not in the repository: `build/server.mjs` (line 393) copies `version.js`, `engine.js` and `lcformat.js` there, and `model.js` joins that list when the server's validator reads models (stage 2).

### The format (a proposal, to be settled in stage 2)

```json
{
  "compose": 2,
  "title": "Plural definites (§9.3)",
  "notation": "cc",
  "domain": { "constants": { "<e,t>": "singer" }, "variables": { "e": "x y z" } },
  "models": [
    { "id": "m1", "scene": "lattice", "sums": true,
      "individuals": [ { "id": "a", "name": "Ann" }, { "id": "b", "name": "Ben" }, { "id": "c", "name": "Cal" } ],
      "predicates": { "singer": ["a", "b", "c"] } }
  ],
  "exercises": [
    { "id": "g0", "kind": "members", "title": "A. The plural",
      "items": [ { "id": "g0p0", "phrase": "singers", "formula": "*singer", "models": ["m1"] } ] },
    { "id": "g1", "kind": "denote", "title": "B. Three theories of the",
      "items": [ { "id": "g1p0", "phrase": "the singers", "formula": "⊕*singer", "models": ["m1"] } ] }
  ]
}
```

- **Answers are never written in the file.** The evaluator works them out, so a wrong key cannot be published. A golden file of every answer shows a change in review.
- `models` holds what is true. `scene` and any positions say how it is drawn. A scene may give predicates of its own: in `shapes`, `Square` and `Above` follow from the drawing.
- `arrange` items give `wanted`, a list of formula and value, and a starting model. An item with no solution says `"possible": false`, and the suite confirms it by trying every model up to the size of the scene.
- `judge` items may name a list of models, a list of worlds or a list of assignments.
- Allow `kind: "types"` and `kind: "conversion"` in JSON at the same time. The app has both, but only the Lambda Calculator's text format can carry them.
- An older copy of the app reads a new file wrongly: the JSON parser sets every group's kind to `tree`, so a downloaded 1.5 page would show the new exercises as broken trees. Suggested: files with the new kinds say `compose: 2`.

### What to change

| Where | What |
|---|---|
| `compose/lcformat.js`, `parseJSON` (1698; 1705 checks the version, 1824 and 1856 set every kind to `tree`) | read `models` and `kind`; name what is wrong in collect mode, with `ComposeModel.issues` |
| `schemas/`, `compose/FORMAT.md`, `test/schema-check.mjs` | the new fields |
| `server/pb_hooks/compose_validate_lib.js` | limits on the size of models; it counts every problem as a derivation (line 49) |
| `compose/app.jsx` | `SHOWN_EXERCISE_KINDS` (5376) and the choice of view (2957), where the types and conversion views show the pattern; the reference panel for an exercise with no tree; `composeTreeMark` (515), which marks a tick by its tree |
| `compose/views.jsx` | a `ModelView` beside `TypesView` (3054): head, scene, dock. Put the scenes in a file of their own |
| `compose/mobile.jsx` | the same view, with the dock in the thumb's reach as in the mock-ups |
| `compose/readings.js`, `links.js`, `cards.js`, `authoring.js`, `editor.jsx`, `reading-editor.jsx` | each reads `problem.tree`; make each pass over the new kinds, then add what helps |
| `compose/studylog.js` and `server/pb_hooks/study_lib.js` | new names in both lists (`ACTS`, `TRIES`, `KINDS`), which a suite compares |
| `build/server.mjs` (401), `build/assemble.mjs` (269) | the counts of derivations on the site: say exercises where they are not trees |
| `test/` | the new kinds in `a11y.mjs` and `browser.mjs` |

## 6. The designs

| | Screen | What it does |
|---|---|---|
| 1 | True or false | One sentence and its formula, three situations. A wrong answer says what to check. A right one gives the reason. One situation has no squares. |
| 2 | The same situation in sets | Tap shapes to fill ⟦Square⟧ and ⟦Above(Line)⟧, while a diagram of two circles follows. Then choose the relation that ∀ expresses, then judge the sentence. |
| 3 | Draw a situation | Add, move and remove shapes until (i) is true and (ii) false, or say it is not possible. Part [B] asks for the reverse. |
| 4 | Side by side, for a lecture | Click a shape to move it across the line. The sets, the calculation and the value follow. Every, some, no and the. |
| 5 | Plurals on a lattice | Tap what *\*singer* is true of, then what each of three theories of *the* picks out, in two situations. A table shows which theory is right. Then *the two singers*. |
| 6 | De dicto and de re | Four worlds, each with its pianist and whom Ada hires. Tap a world to evaluate there; its desire worlds light up. |
| 7 | Tense and aspect | Move and stretch E and R around now for five forms of the verb. Each part of the meaning has its own line and is marked on its own. |
| 8 | True, false or undefined | Three cases, a sentence and its negation, with T, F or # for each. |

**Settled by them.** The scene stays still and the dock changes, as in the derivation view on a phone. A wrong answer points to the place to look and holds the answer back; a right answer always gives its reason. Falsity and undefinedness are kept apart in words. Colour is never alone: the first set has a solid edge and the second a dashed one, desire worlds are dashed and labelled, marks are ✓ and ✕. Everything is a button, so nothing depends on dragging.

**Left open.** Desktop (only screen 4 is drawn wide). Large situations: four atoms give 15 nodes, too many for a phone at the size drawn. Assignments have no screen (suggested: screen 8's layout, with a small table for g above the cases). Hints, Show answer, Reset and the way to the next exercise should be the ones the app has. Dark and high-contrast themes: use the app's tokens. Wording: some lines are questions, which the house style rules out for students' text. What a screen reader announces when the lattice or a world changes.

## 7. The exercises

Coppock & Champollion was read in the authors' online draft, as extracted text in a copy fetched on 24 December 2026. The library follows the draft of 2 September 2026, so check section and exercise numbers against the draft in hand. Altshuler, Parsons & Schwarzschild was read from the owner's PDF, which stays out of the repository. The figures were read as descriptions: check them on the page before writing a worksheet from them.

### Coppock & Champollion

| Chapter | Exercises | What the student does | Kind |
|---|---|---|---|
| 2 Sets | 5, 6 | says which statements about sets hold; lists the members of unions, intersections and differences | `judge`, `members` |
| | 10, 12, 13 | asks whether a relation is symmetric or transitive; applies a function given as pairs | `judge`, `denote` |
| | 2A | three cases with people, siblings and fans; which nouns are symmetric | `judge`, `members` |
| 3 Propositional logic | 6 to 8, 11 to 15 | fills truth tables; decides equivalence, entailment and tautology | a truth table: later |
| 4 Predicate logic | 11 | judges ten formulas in one model | `judge` with people |
| | 12, 13 | judges formulas under an assignment | `judge` with assignments |
| | 14 | judges one formula in five models | `judge` with people |
| | 8 to 10 | matches sentences to formulas | not covered |
| 5 Typed λ-calculus | 3 | reduces about twenty terms | `conversion` |
| | 4 | gives the types of forty terms | `types` |
| | 5 to 7 | writes a term for *aunt*, *eat* and *shave* | entries |
| 6 Function Application | 4 to 6 | writes entries for *introduce*, *is liked by* and three reflexives | entries, then trees |
| 8 Presupposition | 1, table 8.1 | gives the values of the four corners of the square, with an empty restrictor | `judge` with three values |
| | 6 | gives T, F or # for a sentence and its negation in three cases | `judge` with people, screen 8 |
| | 15, 16, 18 | values where ι or ∂ is undefined | `judge`, `denote` |
| 9 Plurals | 1 | finds a situation that separates *somebody smokes and drinks* from *somebody smokes and somebody drinks* | `arrange` |
| | 13 to 15 | compares ι, SUM and SUPR for *the boys* and *the two boys* in two models | `members`, `denote`, screen 5 |
| | 16 | tells a distributive from a cumulative reading | `judge` with people |
| 11 Tense and aspect | 2, 4, 5, 7 | explains what the timelines show for the perfect, the perfective and the progressive | `arrange`, screen 7 |
| 12 Intensional semantics | 4 | gives p, □p and ◇p at four worlds | `judge` with worlds |
| | 7, 8, table 12.1 | tells the de dicto from the de re reading at four worlds | `judge` with worlds, screen 6 |

The timeline exercise is an addition of ours. The book draws the timelines and asks for explanations; it does not ask students to arrange anything.

**Work that needs no model**

- **Chapter 5 worksheets.** COMPOSE has views for types and for λ-conversion. The JSON format has to allow them first (stage 2).
- **Entries for students to write.** `studentWrites: true` on a lexicon entry has worked since S109, and no worksheet for this book uses it. Chapter 6, exercises 4 to 6, and *possibly* in chapter 12 (exercise 5) ask for it.
- **Missing trees.** Inverse linking (*One apple in every basket is rotten*, chapter 7, exercises 15 and 16), antecedent-contained deletion (exercise 17), and the appendix to chapter 6 on negative concord in Swedish, Russian and Spanish. The last needs features on words, so look at the engine before promising it.

### Altshuler, Parsons & Schwarzschild, chapters 1 and 2

| Section | Exercises | What the student does | Kind |
|---|---|---|---|
| §1.4 | (1.10) to (1.13) | chooses the situation in which a sentence is true; circles, squares and triangles that touch | `judge` with shapes, screen 1 |
| §1.4 | (1.14), (1.15) | draws a situation in which (i) is true and (ii) false, or writes (i) ⊨ (ii) | `arrange` with shapes, screen 3 |
| §1.5 | (1.17), (1.18) | says what follows from A ⊆ B and b ∈ (A ∩ D) | `judge`, `members`, screen 2 |
| §2.2 | (2.6) | judges formulas with a two-place predicate, a negation and a conjunction in figure 2.1 | `judge` with shapes |
| §2.3 | (2.7) to (2.19) | translates, calculates and judges quantified formulas; says which are undefined | `judge` with shapes |

- `Above(Cyrus)(Dave)` says that Dave is above Cyrus. The first argument is the lower one.
- The logic is SL, read with the `aps` idiom. ∀, ∃, No and The are restricted quantifiers.
- *The* requires exactly one object that fits, so *the square is above the line* is false where there are two squares.

### Suggested first worksheets

1. **ch4-models**: chapter 4, exercises 11, 13 and 14. It has the simplest scene and the most items.
2. **ch8-values**: T, F or #.
3. **ch9-definites**: the lattice.
4. **ch12-worlds**: modal tables, then de dicto and de re.
5. **ch11-timelines**.
6. **aps1-situations**, **aps1.5-sets** and **aps2-models**.

Keys are permanent once published, so settle them with the owner before release.

## 8. Risks and open questions

- **"Every exercise is a tree" is assumed widely.** Search, progress, the phone's exercise list, readings, the editor and the attempt log all meet a new kind for the first time. §5 lists the places.
- **Undefined values differ between books.** The evaluator follows Coppock & Champollion, chapter 8. In Altshuler, Parsons & Schwarzschild a sentence is true or false, and a formula is undefined only when it has a free variable (§2.3.3). The rule belongs to the worksheet's family: `idiom: 'aps'` has the second.
- **A function with no value** (open, for the owner). Where a model gives `theme` no value for an event, `theme(e) = s` is undefined for that event, and so is any quantifier over events whose scope holds it. *Fido loves Sam* is then undefined in a model with a running that has no theme. The other choices: require every function to have a value everywhere, or make every atomic formula about a missing value false. `issues` warns of the gap today and refuses nothing.
- **`model.js` in PocketBase's VM.** The server's validator will load it as it loads `lcformat.js`. It has run in Node only, so run it there first thing in stage 2.
- **The limits on a model** (§5) are a proposal.
- **The books' own models** (decision 3): what may be taken, book by book, is settled at stage 7.

## 9. Session log

- **2026-12-24 — S172 (stages 0 and 1: the branch `v2`, this file, and the evaluator; on branch `s172-model-evaluator`).** OWNER ASK: start 2.0 from the package `compose-2.0.zip`; check the plan against the repository first, ask the four questions, then do stages 0 and 1 with no visible change to the site, and show the results before stage 2. FOUND: at the start `main` had not moved from `94efdf1`, and every count and line number of the plan held. Not in `main`: `s170-release-tidy` (one commit: 23 lines of `app.jsx`, a browser journey, the guide's pictures) and `s171-reading-cc9-12`, which had taken its number and held the same commit. `server/pb_hooks/vendor/` is made by the build and is not in the repository. HANDOFF.md was not read: it is local, and the computer linked to the session held no working copy. The session pushed from the cloud, without the deploy key. S170 and S171 reached `main` while it worked (`fa6113b`): the branch was rebased onto that and every suite and both builds were run again there. `v2` is still at `94efdf1`, so the merge of this branch brings S170 and S171 into `v2` with it. ANSWERS: §2. DONE: (a) **`v2`** made from `main` at `94efdf1`, and this file. (b) **`compose/model.js`**, from the prototype, in the repository's form. (c) **Constants that are functions**: `funcs` in a model, read as a table; `agent` comes out of type ⟨v,e⟩, and the targets of `ch11.3-neodav` with AGENT and THEME are given values in a model with two events. (d) **Types from the model and from `inferType`**: the model's tuples give each constant its type, so most formulas need no declaration, and the four targets with `u` that the prototype could not type now have values. `inferType` reads ⊆ as inclusion of times or of sets and would make an undeclared `x` in `y ⊑ x` a time, so for typing each ⊆ is tried as parthood first. (e) **Parthood and inclusion by what is related**, with the relations and operations on sets (⊊ ⊄ ⊇ ⊋ ⊅ ∩ ∪), sets compared by their members, and an error where a time meets an individual. (f) **Limits and `issues`**: what is wrong with a model, in the form of the parser's diagnostics. (g) **`∗P` is worked out once** for each predicate in an evaluation, and each constant is read from the model once. (h) **The aps idiom** as an option. (i) **`test/model.mjs`**, in `npm test`: 258 checks, the 92 of the prototype among them unchanged. TESTED: every suite of `npm test` green, the server suite with PocketBase 0.39.5; `npm run build` and `npm run build:server` give the pages they give on `main` at `fa6113b`, byte for byte. Against the prototype, on the 639 sentences of the library in its own made-up models: 607 the same; 1 differs, where the prototype compared two sets as objects and the evaluator compares their members; 22 the prototype valued only because its models answer every constant with a truth value (`time(w0) < t`), which the evaluator refuses by name; 4 are new. In models made to the declared types the reach is 634 of 639, the 5 that quantify over functions aside. NOT DONE, on purpose: `model.js` is in no page and not in the server's vendor list (§5). OPEN: the three questions of §8; stages A, H and D are in the table and not planned. NEXT: stage 2, the format.
