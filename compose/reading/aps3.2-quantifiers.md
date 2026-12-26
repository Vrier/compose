# Chapter 3 · Translation and quantificational determiner phrases

The book interprets English indirectly (§3.2). Rules of translation take a tree to a
formula of the symbolic logic SL, and the rules of SL give the formula its truth value.

## 3.2 Lexicon, Merge and the Wellformedness Filter

**Lexicon** (1): a word translates as a symbol of SL that has the same extension relative to
the lexicon *L*. A name translates as an individual constant, an intransitive verb or a noun as
a one-place predicate, and a transitive verb as a two-place predicate (table 3.1).

**Merge** (2): $\{α, β\}$ ⇝ $α′(β′)$. The sign ⇝ links a node to a potential translation, α and β
are its daughters, and a prime marks a translation. The rule does not fix which daughter is α,
so *visited Jill* has two potential translations, `Visited(Jill)` and `Jill(Visited)`.

**Wellformedness Filter** (3): a potential translation that is a well-formed expression of SL is
a translation. `Jill(Visited)` is not one.

The object is the first argument of the verb: *Jack visited Jill* ⇝ `Visited(Jill)(Jack)`
(figure 3.6).

Groups A and G: start at the lowest node. Strike out the potential translation that has the
name in front.

## 3.3 Quantifier Raising and IndexedDaughter

**Quantifier Indexing** (6): a quantificational determiner carries a variable as its index, as
in $\text{every}_x$. The trees have the indices already.

**Quantifier Raising**, QR (7): a phrase with an indexed daughter can be adjoined to a node that
dominates it, and a copy of the index stays in its old position. A structure that has a
translation, raised or not, is a *logical form* (LF).

**SpecificVocab** (9): *every*, *all* ⇝ `∀`; *a*, *at least one*, *some* ⇝ `∃`; *no* ⇝ `No`;
*the* ⇝ `The`.

**IndexedDaughter** (8): $\{α_u, β\}$ ⇝ $[α′u: β′(u)]$. $\text{every}_x$ *dish* translates as
`[∀x: Dish(x)]` (10).

**Variable** (12): the copy left by raising translates as the variable itself.

A quantifier takes a formula. In the base structure of *Some bottle fell* the phrase stands
beside the predicate `Fell`, and neither order is well-formed. After raising it stands beside
`Fell(x)`, a formula, and Merge gives `[∃x: Bottle(x)](Fell(x))`.

*Some person liked every dish* (4) has one base structure and two LFs (figures 3.14 and 3.15).
They translate as (14), with `∃` in front, and (13), with `∀` in front.

Groups B and C: IndexedDaughter at each DP, and Merge puts the quantifier in front of the formula
beside it.

Groups E and F: raise each phrase to VP, or to NegP where the tree has one. A phrase has what is
below it in its scope.

## 3.3.2 Negation and scope

*not* ⇝ `¬` joins SpecificVocab (18). Merge writes `¬` in front of a formula: *Jack didn't sing* ⇝
`¬(Sing(Jack))` (figure 3.21).

In `[Qu: φ](ψ)` the formula φ is the *restrictor* of the quantifier and ψ its *scope* (§3.3.1). In
`¬(φ)` the scope of `¬` is φ. *Every character didn't survive* has two readings, one with each in
the scope of the other.

Group D: in the second tree the phrase is adjoined to VP, under *not*. In the third it is
adjoined to NegP, above *not*.
