# COMPOSE exercise file format

COMPOSE exercise sets are plain **JSON** files (`.compose.json`). Every exercise
is a syntax tree to compose — there is no "exercise type" to specify.

You can author a set by hand in any text editor, or build one in the in-app
**Exercise editor** (teacher mode) and click **Export**. Loading a file back
(drag-and-drop or the file picker) restores everything below, including the rule
configuration.

**Version policy.** `"compose": 1` is required. Additive format changes keep the
number at `1`; a breaking change bumps it to `2` and ships a migration in the
app. Files with a missing or unknown version load with a console warning today
and are rejected by hosted validation.

**JSON Schemas.** `schemas/compose.schema.json` and
`schemas/compose-bundle.schema.json` in the repo describe the canonical format
(deprecated aliases are marked). Add
`"$schema": "https://raw.githubusercontent.com/Vrier/compose/main/schemas/compose.schema.json"`
to a worksheet file to get editor autocomplete and validation in VS Code.

```json
{
  "compose": 1,
  "title": "My Exercise Set",
  "subtitle": "optional one-line description",

  "domain": {
    "multiLetterNames": true,
    "constants": { "e": "a b c f g s n" },
    "variables": { "e": "x y z", "t": "p q", "v": "v" }
  },

  "lexicon": [
    { "words": ["Frodo"],         "denotation": "f" },
    { "words": ["runs", "run"],   "denotation": "Lx.run(x)" },
    { "words": ["every"],         "denotation": "LX.LY.Ax[X(x) -> Y(x)]" },
    { "words": ["the"],           "denotation": "LP.ιx[P(x)]", "displayAs": "ι" }
  ],

  "rules": {
    "composition": {
      "functionApplication": true,
      "predicateModification": true,
      "nonBranchingNodes": true,
      "predicateAbstraction": false
    },
    "typeShifts": ["raiseO", "raiseS", "ec"],
    "quantifierRaising": false,
    "autoResolveNonBranching": false
  },

  "exercises": [
    {
      "id": "intrans",
      "title": "A. Intransitive verbs",
      "instructions": "optional; shown under the title of a derivation marked \"composes\": false",
      "items": [
        {
          "id": "frodo-runs",
          "sentence": "Frodo runs.",
          "tree": "[.S [.DP Frodo ] [.VP runs ] ]",
          "targets": ["run(f)"]
        }
      ]
    }
  ]
}
```

## Fields

| Field | Meaning |
|---|---|
| `title`, `subtitle` | Display name and optional blurb. |
| `domain.constants` / `domain.variables` | Maps a type (`e`, `t`, `v`, or a function type like `<e,t>`) to a space-separated list of symbols of that type. Ranges like `a-s` expand. |
| `domain.multiLetterNames` | Allow identifiers longer than one letter (default `true`). |
| `lexicon[]` | Each entry lists the surface `words` that share a `denotation` (a λ-term). `displayAs` optionally overrides how a symbol renders in the tree. ASCII `L`→λ, `A`→∀, `E`→∃, `i`/`ι`→ι are accepted in denotations. |
| `lexicon[].studentWrites` | `true` leaves the entry for the student to write (S109). Its words have no meaning in the tree until an entry is accepted, and the `denotation` is the answer key: an entry passes when it is equivalent to it and has the same type. Equivalence here goes beyond what a step accepts (S244): `LP.LQ.Ax[P(x) -> ¬Q(x)]` passes for the key `LP.LQ.¬Ex[P(x) & Q(x)]`. One accepted entry serves every tree of the worksheet and every word in `words`. The default idiom only; the aps idiom gives the entry and reports a warning. |
| `lexicon[].alternative` | `true` makes the entry one of several for its words (S187). Where a word has more than one entry and one of them is marked, all of them stand beside each other, in the order of the file, and the student chooses one at each leaf that has the word. Without the mark the last entry of a word is the one used. Two entries can give one sentence two readings: write a target for each. An entry among several is not left to the student (`studentWrites` is ignored, with a warning). The default idiom only. |
| `rules.composition` | Which composition rules are offered. `functionApplication` and `nonBranchingNodes` default on; `predicateModification`, `predicateAbstraction`, `intensionalFunctionApplication` and `extensionalizingFunctionApplication` (S148: a sister of type ⟨s,⟨σ,τ⟩⟩ applies to `w0` and then to its sister of type σ) default off. |
| `rules.typeShifts` | Array of enabled type-shifter keys: `lift`, `ident`, `iota`, `aop`, `be`, `lower`, `mod`, `modpred`, `ec-e` (EC over individuals), `ec-v` (EC over events), `ec-i` (EC over times), `ec` (polymorphic EC), `qc` (Quantifier Closure), `raiseO`, `raiseS`, `raiseTheta`, and, for Coppock & Champollion's draft of 2026 (S155), `ind` and `indPlus` (a θ-head ⟨v,e⟩ takes an individual), `pred` and `predPlus` (it takes a predicate ⟨e,t⟩, S174), `freeR` (a sortal noun becomes relational; its free variable is `R`) and `rel` (a modifier of sortal nouns becomes one of relational nouns, S174) and `eq` (Event Quantification: a quantifier over events ⟨⟨v,t⟩,t⟩ becomes a property of times and worlds ⟨i,⟨s,t⟩⟩, S178; it uses the constants `τ` of type ⟨v,i⟩ and `χ` of type ⟨v,s⟩, typed `\tau` and `\chi`, which the worksheet declares in its `domain`). |
| `rules.ownShifts` | Type shifts the worksheet defines itself (S188), offered beside those of `typeShifts`: a list of `{ id, name, from, to, denotation, says, off }`. See **Type shifts of the worksheet's own** below. The default idiom only. |
| `rules.quantifierRaising` | Enable raising, by dragging or from a list of landing sites. In the `aps` idiom it is the book's: a phrase with an indexed determiner (`every_x`) goes to any node over it and leaves `x` behind, with no binder node, and it can go before it is translated. A phrase whose sister holds a copy of its index is raised already and gets no handle, so a worksheet can hold LFs and base structures together. |
| `rules.autoResolveNonBranching` | Resolve non-branching nodes for the student as soon as their daughter is resolved. Absent or false leaves the choice to the student's View menu. |
| `rules.operators` | Per-key gating of the domain-operator palette: `{ "star": true, "oplus": true, "leq": true, "partial": false, "top": false, "bot": false }`. Authoritative when present; the legacy grouped flags `mereologyOperators` / `presuppositionOperators` are honoured when explicitly set. When neither is present, availability is **inferred from the worksheet content** — a group is enabled only if its symbols (∗ ⊕ ≤ / ∂ ⊤ ⊥, Unicode or command forms) appear in the lexicon, exercises, or domain, so students only see palette keys their worksheet actually uses (S14.2). |
| `exercises[].items[]` | Each item is one tree (a **derivation**; `derivations` is the forward-looking spelling of the list and is accepted today). `tree` uses bracket notation `[.Label child child]`; a leaf is a lexicon word, a trace is `t_1`, an index leaf is a bare number. A trace is of type e unless a type is written after it (`t_1<s>`); see **Typed traces** below. `sentence` is the title shown to the student; `targets` (optional) are the accepted goal denotations; give several for a sentence with several readings, and the student derives each. A target may carry a name before its first colon, `"every > some (linear): ∀x[…]"`; the student sees the readings by name, so name each when there is more than one. In the H&K notation a formula may hold a colon of its own (`∃x[cat(x)] : ιx.cat(x)`, a presupposition and a value): a left half that is itself a formula with a binder or ∂ is read as part of the meaning. `LCFormat.readTarget` reads a target and `LCFormat.meetsTarget` compares an answer with it, in the app and in the editor. |
| `id` (on exercises and items) | Optional **stable id** (1–32 chars of `A–Z a–z 0–9 _ -`). Student progress is keyed by these ids. An item's key is its id after `i-`; an id in the form of a key by place in its own exercise (`g0p2` in the exercise `g0`) is the key as it stands, so an item that had no id can be given the key it always had (S134). An id used twice is reported. **Without stable ids, inserting or reordering content silently re-attaches every student's saved progress to the wrong derivations** — critical for hosted worksheets, where links are live. The editor gives an id to everything it adds or moves, and leaves an exercise or derivation without one as it is while it keeps its place; one that is moved is given the key it had as its id, so that saved work stays attached. |
| `notation` | `"cc"` (Coppock & Champollion, default) or `"hk"` (Heim & Kratzer) rendering conventions. |
| `idiom` | Which rules compose the trees and which logic is read and printed. Absent: the default idiom described above. `"aps"`: the rules of translation of Altshuler, Parsons & Schwarzschild; see **Idioms** below. An idiom sets its own notation. |
| `reading` | Optional embedded reading companion: `{ "format": "latex", "markdown": "…" }` — a Markdown skeleton with LaTeX linguistics content (expex/linguex/gb4e examples, qtree/forest trees, `\llbracket…\rrbracket`, `$…$` math, tipa; see `docs/SKILL-chapters-to-notes.md` §3). `"lingdown"` is accepted as a legacy format value. Items anchor to its `##` sections via `"reading": { "section": "…" }`. |
| `hints` | Per-derivation staged hints (array of strings). Students reveal them one at a time via a 💡 button; after the last hint, a final "Show answer" stage fills in the worked solution (practice mode only — in assessment mode the button is absent entirely). |
| `targetsMode` | Whether every target is asked for (`"all"`, default) or **any one suffices** (`"any"` — for equivalent formulations that don't normalize together, or either-scope-acceptable items). |
| `targetsShown` | With several targets, all asked for (S113): `"names"` (default) lists the readings by name at the start, `"count"` shows only how many there are, and a name appears once its reading is found. |
| `targetsRoutes` | With several targets, all asked for (S113): `"any"` (default) accepts any derivation of a reading. `"both"` asks for each reading twice, once by raising and once by type shifting (the Argument raising shifts, RaiseO and RaiseS); a derivation that uses both or neither fills no line. The worksheet's rules have to allow both. |
| `equivalents` | Further formulas accepted at the end of the derivation (S197): each has the meaning of a target in another form, `[No x: …]([∃y: …](φ & ψ))` for `[No x: …](φ & [∃y: …](ψ))`, which the comparison of formulas does not see. They are not shown, and they are not readings to find. In the default idiom most such forms are accepted without being listed (S244): a finished derivation is right where its result is equivalent to a target by the duality of the quantifiers, contraposition, like quantifiers in another order and the other laws of `equivByLogic` (engine.js). The aps idiom accepts what is listed and no more. |
| `crossesIsland` | aps idiom only (S197): `true` for a reading that only a raising out of a relative clause or out of a conjunction gives. Elsewhere such a raising is named when the derivation is finished and does not meet the target. |
| `composes` | `false` marks a structure designed not to compose (S91). Whether or not it is marked, a tree that no rule, type shift or raising the worksheet allows can compose shows a red X with "This does not compose" at the lowest node where composition stops, once that node's daughters are resolved; the derivation then counts as done, and the exercise turns red in the workspace and the exercise list. The mark lets the editor check the author's intent: it warns when a marked tree composes and when an unmarked one does not. A marked derivation is headed **Type mismatch** in the workspace and shows its exercise group's `instructions` under the title (S97), so write them for the student; the worked solution (Show answer, the LaTeX copy) stops at the X, whatever rules the solver could use beyond the worksheet's. `test/no-composition.mjs` requires every library tree to agree with its mark. |
| `meta` | Optional provenance block, ignored by the app: `{author, source, license, tags, difficulty}`. Use `source` like `"after Coppock & Champollion §7"` — it records the paraphrase-only posture in the data itself. Valid on worksheets and bundles. |

**Deep links.** Every derivation is addressable as `#<exerciseId>.<derivationId>`
(e.g. `https://…/v/ab3k9x2m#g2.i-d3`), using the stable ids above — "do
derivation 3 tonight" can be a hyperlink. An optional worksheet prefix
`#<worksheetKey>/<exerciseId>.<derivationId>` also switches worksheet. In
readings, `\href{#g2.i-d3}{derivation 3}` renders a same-page
link.

**Typed traces (S147).** A trace takes another type when the tree writes the type
after it, with no space: `t_1<s>` for a trace of a world, `t_1<s,t>` for one of a
proposition, `t_2<<e,t>,t>` for one of a quantifier. `w_1<s>` is a world pronoun, a
variable of type s where no phrase has moved. The bare index takes the type of its
traces, so `[.CP 1 [.TP … t_1<s> … ] ]` abstracts over worlds and is of type ⟨s,t⟩. One
written type is enough for every trace of that index in the tree; an index with two
types, or a type that cannot be read, is an error. An index that binds nothing with a type
written on it carries the type itself (S148): `2<s>`.

- The variable of index 1 is `x1`; for type s it is `w1` and for ⟨s,t⟩ it is `p1`. These
  are the names to use in a target that leaves one free. Index 0 of a world is `x0`,
  since `w0` is the world of evaluation.
- With overt world variables a predicate takes its world as an argument
  (`Lw.Lx.leave(w,x)`, type ⟨s,⟨e,t⟩⟩). With Intensional Function Application it holds
  `w0` free (`Lx.leave(w0,x)`). A worksheet uses one or the other.
- A phrase the student raises leaves a trace of type e. A trace of another type is
  written in the tree.
- Not read in the aps idiom. Lambda Calculator files have their own conventions, below.

**Type shifts of the worksheet's own (S188).** Each has a name, the type it applies to,
the type it gives and a function from the meaning of the node:

```json
"ownShifts": [
  { "id": "refl",  "name": "Reflexive", "from": "<e,<e,t>>", "to": "<e,t>", "denotation": "LR.Lx.R(x)(x)",
    "says": "both arguments of the verb are the same" },
  { "id": "geach", "name": "Geach", "from": "<σ,τ>", "to": "<<e,σ>,<e,τ>>", "denotation": "Lf.Lg.Lx.f(g(x))" }
]
```

- A Greek letter in `from` or `to` stands for any type, the same one throughout; `\sigma`
  is read as σ. A letter in `to` has to be in `from`.
- `to` may be left out where the function settles it, as it does for Reflexive.
- The function has to have the types stated, or the shift is refused, by the editor and by
  the check a hosted save goes through. Its bound letters have the types the function gives
  them, whatever the worksheet declares for those letters.
- `says` is a line in words for students. `off: true` keeps a shift in the file without
  offering it.
- `id` is 1–24 characters of `A–Z a–z 0–9 _ -` and stays as it is: students' work is saved
  under it.

**LaTeX export.** Settings → Copy as LaTeX, for a finished derivation, emits a
`forest` tree with denotation, type and rule at every node. Each export
carries its own requires-block; in short: `\usepackage{forest}` plus
`\newcommand{\cnode}[1]{{\sffamily #1}}` and
`\newcommand{\crule}[1]{{\tiny\sffamily [#1]}}`.

**Deprecated aliases.** These load for backwards compatibility but should not be
written by new tools (the parser's diagnostics mode flags them): `den` → use
`denotation`, `display` → `displayAs`, `word` → `words`, `trees` → `derivations`
(or `items`), `target` → `targets`, `directions` → `instructions`, item-level
`section` → `reading.section`.

> Lambda Calculator `.txt` exercise files also load (a leading `{` means JSON;
> anything else is read as a Lambda Calculator file). See § Lambda Calculator
> files below.

**Hosted limits.** When a companion bundle is saved to the hosted service it
must pass full validation (every denotation type-checked, every tree and
target parsed) and stay within: **2 MB** total, **40 worksheets** per bundle,
**400 derivations** in total, unique worksheet keys. Violations are rejected
with structured diagnostics naming the offending path. Hosted uploads accept
the JSON formats only (not the legacy DSL).

---

## Idioms

An idiom is a textbook's own system: its rules, and the logic its translations
are written in. A worksheet names one with the top-level `idiom` field. The
default idiom needs no field.

### `"idiom": "aps"`

Altshuler, Parsons & Schwarzschild, *A Course in Semantics* (2019), chapters
3–5. An LF tree is translated into the symbolic logic SL by Lexicon, Merge,
PredCon, IndexedDaughter and Conjunction, with RelPro (§3.5) and EvExist
(chapter 4). The Wellformedness Filter keeps the results that are expressions
of SL.

```json
{
  "compose": 1,
  "idiom": "aps",
  "title": "Quantificational determiner phrases (§3.3)",
  "domain": {
    "constants": { "e": "Jack", "<e,t>": "Person Dish", "<e,<e,t>>": "Liked" },
    "variables": { "e": "x y z" }
  },
  "lexicon": [
    { "words": ["Jack"],        "denotation": "Jack" },
    { "words": ["liked"],       "denotation": "Liked" },
    { "words": ["every"],       "denotation": "∀" },
    { "words": ["some", "a"],   "denotation": "∃" },
    { "words": ["not"],         "denotation": "¬" },
    { "words": ["she", "herself"], "kind": "pronoun" },
    { "words": ["who"],         "kind": "relative" },
    { "words": ["and"],         "kind": "conjunction" }
  ],
  "rules": { "composition": { "merge": true, "indexedDaughter": true, "predCon": false } },
  "exercises": [
    { "id": "A", "derivations": [
      { "id": "d1", "sentence": "Some person liked every dish.",
        "tree": "[.VP [.DP some_y person ] [.VP [.DP every_x dish ] [.VP y [.V′ liked x ] ] ] ]",
        "targets": ["some > every: [∃y: Person(y)]([∀x: Dish(x)](Liked(x)(y)))"] }
    ] }
  ]
}
```

| Part | In this idiom |
|---|---|
| `domain` | Every symbol of SL is declared. Its type gives its category: `e` an individual constant or variable, `<e,t>` a one-place predicate, `<e,<e,t>>` a two-place predicate. Events and states are entities, so one sort serves. |
| `lexicon[].denotation` | The SL symbol that translates the word: a declared constant, a quantifier symbol (`∀`, `∃`, `No`, `The`), or `¬`. |
| `lexicon[].kind` | `pronoun`, `relative` or `conjunction`: a word with no translation of its own. The entry has no denotation. |
| Leaves | `every_x` is the word `every` indexed `x`. A declared variable alone, `x`, is the copy of an index that Quantifier Raising leaves behind. `she_x` is an indexed pronoun and translates as `x`. No node binds a variable and there are no numeral leaves. |
| `rules.composition` | `merge`, `predCon`, `indexedDaughter` and `conjunction` default on; `relPro` and `evExist` default off. |
| `rules.writeOut` | `true`, or a list of the ids of exercise groups. The student then writes the translation at every step by Merge, PredCon and Conjunction. Default off: those steps resolve when the rule is chosen, except the Merge that gives a quantifier its scope, which is always written, as IndexedDaughter, RelPro and EvExist are (S168). Where `wellformednessFilter` has the student strike out one order of Merge, the order left is the answer. |
| `rules.stateIndices` | The variables that index states, `["s"]`. With `evExist` on, `∃_s` and its sister give `[∃s: State(s)](α′(s))`, as in (47)–(49) of the book. `State` is declared with the other predicates. Default none (S166). |
| `rules.wellformednessFilter` | `true`, or a list of the ids of exercise groups. A step by Merge then shows both potential translations, `α′(β′)` and `β′(α′)`, and the student strikes out what the filter discards. The step where a quantifier takes its scope is written out as before. Default off (S165). |
| `lexicon[].inWords` | How the predicate reads in a sentence, with `{1}` for the argument written first and `{2}` for the second: `"{2} visited {1}"` for `Visited`. A formula whose predicates all have one is also given in words (S165). On the entry of a name it is the words for the name: `"Montana Avenue"` for `MontanaAvenue` (S197). |
| Targets and answers | Written in SL: `π(α)`, `(π ⊓ π′)`, `¬(φ)`, `(φ & ψ)`, `[∀x: φ](ψ)`, `[No x: φ](ψ)`, `λx.φ`. `^` and `∩` type `⊓`; `~` types `¬`; `forall` and `exists` type `∀` and `∃`. The ASCII binder letters `L A E I` are off, so `In`, `At` and `Is` are names. A label ends at the first colon outside square brackets. |
| Grading | By meaning, as everywhere. The quantifier symbols and `⊓` are unfolded into the default notation inside the comparison only, so `[No x: φ](ψ)` matches `¬[∃x: φ](ψ)` and `(π ⊓ π′)(α)` matches `(π(α) & π′(α))`. What is shown is never unfolded. |
| A derivation with no target | A structure the book gives no translation. The solver must find none. |

**Written-out steps.** A student writes out the steps whose rule does more than
set the translations of the daughters side by side. In the book's rule table
(§3.10, table 4.1) those are the three rules that put the index of a daughter
into the translation: IndexedDaughter `[α′u: β′(u)]`, RelPro `λu.α′` and EvExist
`[∃u: Event(u)](α′(u))`. The Merge that writes a quantifier in front of its
scope is written out as well, since it fixes the scope. Merge elsewhere, PredCon
and Conjunction resolve on choosing the rule. The chooser marks a written-out
step with `typed: true`.

**The filter and the quantifier.** The book's text gives `[Q u: φ]` no category:
exercise (3.9) says IndexedDaughter "creates a string that is not an expression
of SL". The same exercise and table 3.4 offer the revision in which it is a
quantifier, and a quantifier with a formula is a formula. The Wellformedness
Filter here works with that revision, so that a determiner phrase is judged at
its own node.

**EvExist.** The book calls it a temporary rule: chapter 4 introduces it and
§5.4 eliminates it. A sheet on chapter 4 sets `evExist: true`. A sheet on
chapter 5 leaves it off, and the event phrase is translated by IndexedDaughter
and raised.

**The textbook bundle.** `compose/bundles/altshuler-parsons-schwarzschild.compose-bundle.json`
holds the `aps*` worksheets of `compose/exercises/` under the book's chapters
3 to 5, and is published on the `/files/` page with the other two. It is generated
by `npm run bundle:aps` (`scripts/make-aps-bundle.mjs`), and `test/idiom.mjs`
fails when it differs from its sources.

**In the app.** At a node the chooser offers the book's rules, each with its
translation or the reason the Wellformedness Filter refuses it. A plain step
resolves on choosing the rule; a written-out step is typed in SL, with the
index as the quantifier's variable. Where EvExist is on and applies, it is the
rule for the event phrase, and IndexedDaughter is refused there. A derivation
with no target is done once every rule at the node where the translation stops
has been tried and refused. The structures are given: the app raises nothing
in this idiom yet.

---

## Textbook bundles (`.compose-bundle.json`)

A bundle groups multiple exercise sets under a different textbook. Drop a `.compose-bundle.json` onto the **Load exercise files** drop zone
(or use the file picker) to load it.

```json
{
  "compose_bundle": 1,
  "title": "Heim & Kratzer — Semantics in Generative Grammar",
  "authors": "Irene Heim & Angelika Kratzer",
  "chapters": [
    { "prefix": "hk2", "label": "§2", "title": "Semantic Value" },
    { "prefix": "hk3", "label": "§3", "title": "Functional Application" }
  ],
  "exercises": [
    {
      "key": "hk2-values",
      "title": "Semantic Values (§2)",
      "content": {
        "compose": 1,
        "title": "Semantic Values (§2)",
        "domain": { "constants": { "e": "a b c" }, "variables": { "e": "x y z" } },
        "lexicon": [
          { "words": ["Alice"], "denotation": "a" },
          { "words": ["runs", "run"], "denotation": "Lx.run(x)" }
        ],
        "rules": { "composition": { "functionApplication": true, "nonBranchingNodes": true } },
        "exercises": [
          {
            "title": "A. Intransitive verbs",
            "items": [
              { "sentence": "Alice runs.", "tree": "[.S [.DP Alice ] [.VP runs ] ]" }
            ]
          }
        ]
      }
    }
  ]
}
```

### Bundle fields

| Field | Meaning |
|---|---|
| `compose_bundle` | Must be `1` — marks the file as a bundle. Same version policy as worksheets: additive changes keep `1`, breaking changes bump it with a migration. |
| `title` | Textbook name shown in the exercise picker. |
| `authors` | Author line shown under the title (optional). |
| `chapters` | Array of `{prefix, label, title}` groupings for the exercise picker. Same structure as built-in chapters. |
| `exercises[]` | One entry per worksheet (parallel to `.compose.json` files). Each must have a `key` (string), a `title`, and either `content` (an inline `.compose.json` object, preferred) or `text` (a JSON string — legacy double-encoding). `worksheets[]` is the forward-looking canonical spelling and is accepted today. |

> **Tip:** Use the built-in Exercise Editor (teacher mode → File picker → ✎ Create a new exercise) to draft individual exercise sets, then export them as `.compose.json` and embed them as the `content` field of each `exercises[]` entry.

---

## Lambda Calculator files

COMPOSE opens the plain-text exercise files of the Lambda Calculator
(Champollion, Tauberer & Romero 2007) and reads them by that program's own
conventions, as its wiki states them (github.com/nyusemantics/LambdaCalculatorPublic,
"Exercise File Format", "Special Symbols", "A Note on Operator Precedence").
`parseFile` hands any text that is not JSON to `parseDSL` (`lcformat.js`),
which returns a set with `syntax: 'lc'`. The format is read only: the editor
imports a file's trees and entries as before, and hosted versions take JSON.

**Directives.** The first line is the title. `constants of type T : …` and
`variables of type T : …` declare types; until the first of them the default
conventions hold (constants `a-e` e, `P-Q` ⟨e,t⟩, `R-S` ⟨e×e,t⟩; variables
`u-z` e, `U-Z` ⟨e,t⟩), and the first clears the defaults. A type is written
`<e,t>`, `<et>`, `<e*e,t>` (a product, read curried: ⟨e,⟨e,t⟩⟩) or with
type variables `'a` (`<'a'r,'r>` is ⟨⟨α,r⟩,r⟩). `define w, w2 : …` gives one
or more words an entry; a word defined more than once keeps every entry
(`set.lexAlts`), and the student chooses one at the leaf. `use rule …` names
the rules a tree may use (all but Function Composition when the file names
none; `use rule function composition` adds it). `multiple letter identifiers`,
`single letter identifiers`, `points per exercise N` (kept on each problem as
`points`), `exercise semantic types | lambda conversion | tree`, `title`,
`directions` and `instructions` (both may run over several lines, and an
expression in `{…}` is shown in the notation) are read; a `target` line is a
COMPOSE addition giving the next tree a target. Lines may end in LF, CRLF or
a bare CR.

**Expressions** are read by the engine's Lambda Calculator reader
(`E.tryParse(src, notation, { syntax: 'lc', single })`; in the views
`LCFormat.parseIn(set, src)`, which also reads the student's answers):
identifiers have several letters and stop at an unescaped capital A, E, I or
L, the binders (`\A \E \I \L \V` write the letters); a binder's variable is a
whole identifier; `x_e`, `X_<e,t>`, `k_'a` give an identifier a type; brackets
only group, so a binder's scope runs as far right as it can; `f[a]` and `X x`
are application; `{x | φ}` is a set (its characteristic function);
`<< <<< !<< >> >>> !>> ^^ VV != >= <= <: + ^` are ⊆ ⊊ ⊄ ⊇ ⊋ ⊅ ∩ ∪ ≠ ≥ ≤ ≤ ⊕
∧, `*` between two operands is multiplication (type n), `card` is an ordinary
constant, and `\alpha` … `\Omega` and `\emptyset` are Greek letters and ∅. A
declared type variable is polymorphic within an entry, and an untyped bound
variable is polymorphic too.

**Trees.** A trace or indexed pronoun (`t_1`, `he_1`, `him_2`, …) is the
variable of its index, of type e unless it carries a type (`t_1<et>`,
`t<n>_1`); a relative pronoun with an index (`who_1`, `which<e>_3`) or a bare
index (`1`, `1<n>`) binds it by Predicate Abstraction over the index's type;
a word in round brackets, `(is)`, is vacuous; `word=entry;` gives a word an
entry in that tree; a label's `_1` and `^0` show as subscript and superscript.
A tree is done when its root has a meaning, of any type. Where a node
satisfies more than one rule (polymorphic sisters), the solver tries the
others when the first leaves the root without a meaning.

**Exercises.** A semantic-types exercise (`kind: 'types'`, with `answerType`)
asks for the type; the answer is read by `readType` (`<e,t>`, `et`, `<'a,t>`)
and checked up to a renaming of type variables. A lambda-conversion exercise
(`kind: 'conversion'`) is reduced one conversion at a time, and where a
conversion would capture a variable the student first gives an alphabetic
variant (`conversionStep`). Both have views in `views.jsx` (`TypesView`,
`ConversionView`).

**Not read.** The Lambda Calculator's saved-work files (`.lbd`, a binary
format beginning `LAMBDA-UPENN`) are refused with a message. Lexical entries
that the student writes for a word the file leaves undefined are not offered
yet. `tools/lambda-calculator/compat.mjs <dir>` reports how the program's
public files fare; `test/lambda-calculator.mjs` holds the checks.

