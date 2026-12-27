# Companion to von Fintel & Heim, *Intensional Semantics*

Seventeen worksheets and 127 derivations after:

> von Fintel, Kai & Irene Heim. 1997–2023. *Intensional semantics*. MIT.
> <https://github.com/fintelkai/fintel-heim-intensional-notes>

**Not on the site at present (S175, 24 December 2026).** The owner is to write to the
authors first. `HELD` in `build/curated-map.mjs` keeps the family out of the builds; take
`vfh` out of it to publish the worksheets again. The rule EFA is held with them (S218): it
is in no list of the editor, Help or the guide until then.

The worksheets are `compose/exercises/vfh*.compose.json`, in the library with the rest
(the owner's decision, 2026-12-23): family `vfh`, code `7CFQFB`. After editing one, run
`npm run bundle:vfh`, which writes `compose/bundles/von-fintel-heim.compose-bundle.json`.
`test/von-fintel-heim.mjs` (in `npm test`) works every derivation.

## What is the notes' and what is ours

The structures, the lexical entries, the rules, and the numbers of sections, examples and
exercises are those of the notes (the repository at commit 7f531f0, with numbers from the
PDF). The sentences and the instructions are written for this package, and no sentence of the
notes is repeated.

The notes are under copyright. Their front matter allows use in a course with full credit
and without commercial purposes, and asks for word of any use. Their repository has no
licence file, and COMPOSE is public under the MIT licence, which grants more than that.
The authors' own sentences could be put in the `sentence` fields with their permission.

## The 51 exercises of the notes

| Chapter | Built as derivations | Not built |
|---|---|---|
| 1 | 1.3, 1.5, 1.8 | 1.1 (collect data), 1.2 (state two rules), 1.4, 1.6, 1.7 (discussion) |
| 2 | 2.1, 2.3–2.7, 2.13 | 2.2, 2.9–2.12 (find attitudes, relations and examples), 2.8 (describe worlds), 2.14–2.17 (reasoning and proofs about sets of worlds and relations) |
| 3 | 3.1–3.5 | 3.6 (reading) |
| 4 | 4.1–4.5, 4.7 | 4.6 (proof about types), 4.8 (an argument from data) |
| 5 | 5.1, 5.2 | |
| 6 | 6.1, 6.2, 6.4–6.6 | 6.3 (discussion of an entry) |
| 8 | 8.1–8.4 | |

Chapter 7 of the notes is a stub. An exercise that asks for an analysis has the answer
built in, as with *alleged* in 2.3, save for two where the student writes the entry: *if*
in 3.1 and the possibility modal in 3.3. Where an exercise asks for an argument from truth
conditions, the derivation gives the truth conditions and the argument is left for class.

## How the notes' devices are written

| In the notes | Here |
|---|---|
| a trace or an operator's trace of type ⟨s,t⟩, ⟨⟨e,t⟩,t⟩, ⟨s,⟨⟨e,t⟩,t⟩⟩ | `t_1<s,t>` and so on, with the type after the trace |
| overt world variables (ch. 5) | `w_1<s>`, bound by the index `1` |
| a binder that binds nothing (ch. 5) | `2<s>`, an index with a type of its own |
| Extensionalizing Function Application (§4.2.3) | the rule EFA, which a file switches on |
| a pair of a world and a time (ch. 6) | `at(w,t)` for the pair, `time(w)` for its time |
| Generalization X, the Wh-Licensing Principle | in the instructions, for the student to apply |
