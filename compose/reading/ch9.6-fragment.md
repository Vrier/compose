# Chapter 9 · The fragment with plurals

The summary of chapter 9 puts the entries together. Its verbs are starred, since
the domain now has sums.

## 9.5.4 Translations

**Verbs**: *smokes* ↝ `λx . ∗smoke(x)`, *caught* ↝ `λy . λx . ∗catch(y)(x)`, *own*
↝ `λy . λx . ∗own(y)(x)`. A starred verb is true of a sum when the sum can be
built from things, or pairs, that the plain verb is true of. For an individual
that is an atom the star adds nothing.

**Plural and determiners**: *-s* ↝ `λP . ∗P`. *the* ↝ `λP . ιz[P(z) ∧ ∀x[P(x) → x ⊑
z]]`, the supremum entry of §9.3.3 for singular and plural alike. `∅D` ↝
`λP . λQ . ∃x[P(x) ∧ Q(x)]`.

**Numerals**: *two* ↝ `λx . card(x) = 2`.

Group A: `λy . λz . z⊕y` sums the names and the starred verb takes the sum.
`∗smoke` is true of a sum of two people when both smoke, so the reading is
distributive with no further operator.

Group B: the object fills the verb first. The formulas are written
`∗catch(x,y)`, the catcher first.

Group C: `-s` stars the noun, the determiner makes a quantifier, and the
quantifier takes the VP.

## 9.4 Cumulative readings

**The relational star** (44): `∗own` relates two sums when they are the sums of
the first and of the second members of some pairs that *own* relates.

Group D: sentence (45), whose translation is
`∃x[∗toothbrush(x) ∧ card(x) = 4 ∧ ∗own(mx⊕l⊕p,x)]`. The object is a quantifier,
so either shift the verb with RaiseO or raise the object.
