# Chapter 9 · The plural

A plural noun is true of sums. The chapter defines it from the singular noun by
algebraic closure and then asks what *the* means before a plural.

## 9.3.1 Algebraic closure

**The star** (30): `∗P` is true of every sum of one or more things that P is true
of. It maps a predicate of type `⟨e,t⟩` to another.

**-s** (31): `λP . ∗P`. In a model with three singers *singers* is true of each
singer and of every sum of them. A single singer is included, since *No doctors
are in the room* is false when one doctor is there. *Maxine are singers* is ruled
out on other grounds, pragmatic or syntactic.

With sums in the domain a collective predicate applies to them directly:
*Maxine, LaVerne, and Patty met* is `meet(mx⊕l⊕p)` (32a), and *Some singers met*
is `∃x[∗singer(x) ∧ meet(x)]` (32b).

Group A: `-s` is a word of the tree and takes the singular noun by FA. The result is a
starred predicate, type `⟨e,t⟩` like the singular.

Group D: `-s` joins the noun as in group A, and the plural goes into a sentence. These
are (32) and (33b), from Exercise 9. *are* is the identity function.

## 9.3.2 Numerals

**two** (34): `λx . card(x) = 2`, joined to the plural noun by PM. **∅D** (37):
`λP . λQ . ∃x[P(x) ∧ Q(x)]`, the silent determiner.

Group F: Exercise 10. Include `∅D` in the tree.

## 9.3.3 Plural definite descriptions

`ιx . ∗singer(x)` is undefined in a model with more than one singer, since many
individuals satisfy `∗singer`. The book considers two other entries.

**The sum** (38): *the* ↝ `λP . ⊕P`, the sum of all the Ps. *The two singers* then
denotes the sum of every singer in a model with three, because `card(x) = 2`
restricts the things summed and puts no condition on their sum.

**The supremum** (41): *the* ↝ `λP . ιx[P(x) ∧ ∀y[P(y) → y ⊑ x]]`, the P of which
every P is a part. With three singers no pair contains the others, so *the two
singers* is undefined. With exactly one singer the entry picks
out that singer, and it serves for the singular too. The proposal is Sharvy's
(1980).

Engine note: `theSUPR` is the supremum entry, with `≤` for the book's `⊑`, and
`theSUM` the sum.

Groups B and C: the noun is one word here, entered as a starred predicate. The supremum
entry takes it and gives an individual, type e, which the verb takes by FA.

Group E: Exercise 11, with `theSUM`. Compare the two results in a model with
three singers.

Group G: Exercise 12, the same two phrases with `theSUPR`.
