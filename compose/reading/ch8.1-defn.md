# Chapter 8 · Presupposition: definites and possessives

Chapter 8 extends undefinedness past type t, asking whether expressions of type
e can be undefined too, with the definite determiner and possessives as the
primary cases (§8.3).

## 8.3.1 The definite determiner

A definite description conveys existence and uniqueness. Russell (1905) makes
both entailed content: *The princess smokes* is
`∃x[princess(x) ∧ ∀y[princess(y) → x=y] ∧ smokes(x)]`. Strawson (1950), after
Frege, holds that with no king of France the question of truth or falsity does
not arise. The book formalises the Frege/Strawson view, on which a successful
description denotes an individual, like a proper name, and is type e.

**the** (§8.3.1): `λP . ιx.P(x)`, type `⟨⟨e,t⟩,e⟩`. The iota operator `ιx.P(x)`
is a type-e expression denoting the unique satisfier of P where there is
exactly one, and the undefined individual `m_e` otherwise.

Group A: *the ring* is `ιx.ring(x)`, and the description fills the verb's
individual argument. *rightful* is non-intersective, type `⟨⟨e,t⟩,⟨e,t⟩⟩`, and
composes with the noun by FA before ι applies (§7.1). In the third item a
relative clause joins the noun by PM, and *the* applies to the assembled
predicate.

## 8.3.3 Possessives

Possessives trigger presuppositions: *Blake loves Alex's sister* presupposes
that Alex has a sister, and the inference survives the projection test under
negation.

The book treats *sister* as a relational noun of type `⟨e,⟨e,t⟩⟩` with
`'s ↝ λy . λR . λx . R(y)(x)`, and shifts a possessive in argument position by a
silent iota type-shift, so the uniqueness presupposition comes from that shift.

A sortal noun such as *sword* is type `⟨e,t⟩` and has no place for a possessor.
The type shift **FREE-R** (chapter 6, appendix on possessives) makes it
relational: `λP . λy . λx . [P(x) ∧ R(y)(x)]`. The variable R is free, and the
context gives it a value such as ownership.

Group B: *brother* is relational, so *Boromir's brother* needs IOTA alone. In
*Boromir's sword* FREE-R applies to the noun first. A pronominal possessor is a
free variable, `his₁` and `my₁` ↝ `x₁`, its value supplied by the context; the
book's analysis of *his* also has a presupposition of gender (§8.3.2), left out
here.

Group C: *will* and *shall* are identity functions in this worksheet and *until* adds
a conjunct `until(q)`. Tense and aspect are chapter 11, intensionality
chapter 12.

### Free and bound readings

Pronouns, like logical variables, are either free or bound, and the two
readings differ in truth conditions.

Group D: on the free reading the possessor index comes from the assignment, so
`her₁` assigned to Galadriel gives the reflexive reading and any other salient
individual gives the non-reflexive one. In the last two items *him₁* is Boromir. *he*
with the same index has the same value, and *he₂* is free to be the king. By the
Pronouns and Traces Rule (§7.3.1) the formulas have `x₁` and `x₂`; which individuals
those are is a matter of the assignment.

### More on the article

Groups E, F and G go with §8.3.1. *The negative square root of 4* is Frege's example of
a description built on a relation: `λx . sqrt(x,4)` is a predicate, and *the* applies to
it (Exercise 9; *the king of France*, Exercise 15).

Group E: *of* is the identity function, and the relational noun takes its PP by FA.

Group F: with the PP in the NP the phrase is type e. With the PP outside, the DP *the
ring* fills the argument of the preposition, and the phrase is type t (Exercise 10).

Group G: `the_Q` is to be written. In the book's (28), `∃x . [princess(x) ∧
∀y . [princess(y) → x = y] ∧ smokes(x)]`, the sentence is false where there is no
princess, or more than one. With `ιx` it is undefined there.
