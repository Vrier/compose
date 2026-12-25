# Chapter 9 · Bound and referential pronouns

Referential pronouns get an individual from the context, and bound pronouns are bound by a
quantifier. Both are variables, interpreted relative to an assignment `g`. Officially every bracket
here is `⟦·⟧^g`, with the superscript suppressed where no confusion arises.

## 9.1 Referential pronouns as free variables

**Pronouns and Traces** (§9.1): relative to `g`, an indexed pronoun `αᵢ` denotes
`g(i)`. A free index leaves the denotation open, and the utterance context
supplies `g` (§9.1.2, the appropriateness condition).

Group A: writing `x` for `g(1)`, the result is the open term `smoke(x)=1`,
which has a truth value once the context gives `g`.

## 9.2 Co-reference and binding

The example of §9.2 is *John hates his father*. The possessive pronoun can be bound by
*John*, or free and co-referential with him under a context fixing `g = [1→John]`,
and both LFs are fine English. This fragment has no possessives, so the exercises
substitute *John blamed himself* to run the same two derivations. Condition A of ch. 10 requires reflexives to be bound,
and the exercises set it aside.

On the co-reference LF there is no movement and the pronoun is free, giving the
open term `blame(j,g(1))=1`, true given `g(1)=j`. On the binding LF *John*
raises and PA binds trace and pronoun together, giving the closed term
`blame(j,j)=1`, with no dependence on `g`.

Group B: compose the reflexive as a free pronoun, with the context mapping its
index to John.

Group C: with a name antecedent the two LFs are truth-conditionally equivalent.
A quantifier denotes no individual, so it cannot co-refer, and *Every woman
blamed herself* has only the binding LF.

Engine note: under VP-ellipsis the distinction between co-reference and binding
appears as the strict/sloppy ambiguity, which needs an LF-identity condition
this engine does not model (§9.3).
