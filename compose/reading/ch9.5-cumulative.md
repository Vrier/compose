# Chapter 9 · Cumulative readings

A two-place predicate can relate one sum to another without saying which part is
paired with which.

## 9.4 Cumulative readings

*Maxine, LaVerne and Patty (between them) own (a total of) four toothbrushes*
(42c) is true where the three own toothbrushes "in such a way that a total of
four toothbrushes are owned". This is the cumulative reading. On the distributive
reading each of the three owns four.

**The sum of a set of pairs** (43): the pair of the sum of the first members and
the sum of the second.

**The relational star** (44): `∗R` relates a to b when the pair of a and b is a
sum of pairs that R relates. If Maxine owns t₁, LaVerne t₂, and Patty t₃ and t₄,
then `∗own` relates the three singers to t₁⊕t₂⊕t₃⊕t₄.

**The definite** (§9.3.3): *the* ↝ `λX . ιx[X(x) ∧ ∀y[X(y) → y ⊑ x]]`, which gives
the largest sum the noun is true of.

Engine note: `∗carry(x,y)` is the star of the relation, type `⟨e,⟨e,t⟩⟩`, entered
in the lexicon as `carried_cum`, `read_cum` and `guarded_cum`. `theSUPR` is the
definite, with `≤` for `⊑`.

Group A: each definite is type e, so the verb takes the object and then the
subject by FA.

Group B: the first item has *every* twice and an unstarred verb, and its formula
relates each hobbit to each ring. Raise the object quantifier (§7.3.2). The second
item relates the two sums once.
