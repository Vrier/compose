# Chapter 3 · Adjectives and prepositional phrases

A modifier of a noun translates as a one-place predicate, as the noun does. The section adds one
rule that joins the two, and then tries the rule on modifiers of a verb.

## 3.4 Predicate conjunction

A preposition translates as a two-place predicate, so *in Boston* ↝ `In(Boston)` by Merge, a
one-place predicate. An adjective is a one-place predicate by Lexicon.

Merge cannot join a noun and its modifier. `Wedding(In(Boston))` and `In(Boston)(Wedding)` are both
ill-formed, since a one-place predicate takes a variable or an individual constant.

**PredCon** (38): $\{α, β\}$ ↝ $(α′ ⊓ β′)$. *wedding in Boston* ↝ `(Wedding ⊓ In(Boston))`.

`(π ⊓ π′)(a)` is equivalent to `(π(a) & π′(a))`, the *conjunction equivalence* of §2.4. The
translation is the first of the two.

IndexedDaughter takes the whole predicate into the restrictor: *a wedding in Boston*, with index
*x*, ↝ `[∃x: (Wedding ⊓ In(Boston))(x)]`.

Groups A and B: PredCon at each NP that has a modifier, then IndexedDaughter at the DP. *is* does
not stand in the tree of *Every round coin is silver*, and *silver* is the predicate.

Group C: raise the two phrases in either order. Part (iv) of exercise (3.19) has *no candidate*
with wide scope.

Group D: PredCon at the lower NP and again at the higher one.

Group E: *every city* stands inside the phrase headed by *some*. Its copy stays in the restrictor
of that phrase, `[∃x: (Bridge ⊓ In(y))(x)]`, so *every city* has to end above it to bind *y*.

### Modifiers of a verb

*Jack discussed a wedding in Boston* has a second base structure, with *in Boston* attached to V′
(figure 3.30). PredCon applies there too and gives `(Discussed(x) ⊓ In(Boston))(Jack)`, which
puts Jack in Boston.

The book finds fault with this. The formula does not say that Jack was in Boston when he discussed
the wedding. With an adverb, `(Sang ⊓ Quiet)(Jack)` and `(Walked ⊓ Noisy)(Jack)` together entail
`(Sang ⊓ Noisy)(Jack)`, so a man who sings quietly as he walks noisily is predicted to sing noisily,
(40) to (42). Chapter 4 returns to verbs and their modifiers with events.

Group F: raise *a wedding*, *the door* or *the bathroom* alone, and leave the preposition in
place. PredCon applies at V′, and Merge then adds *Jack*.
