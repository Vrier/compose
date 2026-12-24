# Chapter 6 · Quantifiers

A name denotes an individual, type `e`. No single individual is *everyone*, so
quantifiers live one type up, as functions over predicates.

## 6.6.1 Quantifiers

A quantifier is a property of properties, type `⟨⟨e,t⟩,t⟩`: it takes a
verb-phrase meaning `⟨e,t⟩` and returns a truth value. *everything* ↝
`λP . ∀x[P(x)]`, *something* ↝ `λP . ∃x[P(x)]`, *nothing* ↝ `λP . ¬∃x[P(x)]`.

Group A: these are complete quantifiers, so each applies to the predicate
directly by FA.

## 6.6.2 Quantificational determiners

A determiner builds a quantifier out of a noun, type `⟨⟨e,t⟩,⟨⟨e,t⟩,t⟩⟩`,
taking the restrictor noun first and the scope predicate second: *every* ↝
`λX . λY . ∀x[X(x) → Y(x)]`, *some* ↝ `λX . λY . ∃x[X(x) ∧ Y(x)]`, *no* ↝
`λX . λY . ¬∃x[X(x) ∧ Y(x)]`. *every* joins restrictor to scope with →, *some*
and *no* with ∧. The restrictor-scope split is the core of generalised
quantifier theory: a determiner relates two sets.

Group B: the determiner combines with the noun to give a `⟨⟨e,t⟩,t⟩`
quantifier, which then takes the VP. `a_quant` is the article as a quantificational
determiner, which the book asks for in Exercise 14; group E has the predicative *a*
in the same position.

Group C: the same recipe with a transitive verb and with a predicate nominal.
Only the consumed VP changes.

## 6.6.3 Negation and quantifiers

A quantifier and negation can stand in either scope relation. Sentential
negation sits above the clause and gives `¬∀`; VP negation sits inside it and
gives `∀¬`. A scope ambiguity is one string with two logical forms.

Standard English is a double-negation language: in *Nobody is not a ranger* (group A)
the two negations both count, and everybody is a ranger (Exercise 18).

Group D: COMPOSE supplies a separate tree per reading, so derive the one the
item names. The inverse readings are given for *every*, as in the book. *some*
has the surface reading only: it resists scope under a negation in its own clause.

## Type mismatches

A type mismatch is a node whose daughters are "not of the right types for any
composition rule to combine them" (§7.2). Section numbers in these notes follow
the draft of 2 September 2026. The predicative *a* leaves a subject of type
`⟨e,t⟩` beside a VP of type `⟨e,t⟩` (§6.6.2), and a quantifier in object
position meets a transitive verb that expects an individual, the Problem of
Quantifiers in Object Position (§6.6.4).

Group E: compose bottom-up. The red X marks the node where composition stops and
completes the derivation.
