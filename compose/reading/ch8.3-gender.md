# Chapter 8 · Gender as a presupposition

*She is bald* conveys that the person is female, and so does its negation. The chapter treats
that as a presupposition, in two ways: with ∂ on a predicate, and with a feature on a pronoun.

## 8.2.2 Definedness conditions

The operator ∂ turns a formula into a condition of definedness. In the entry of *neither*
the condition is on number. Exercises 5 and 6 ask for entries where it is on gender.

**Russian** (Exercise 5): *Sasha uchitel'nitsa* says that Sasha is a teacher and implies
that Sasha is female. Under *ne* the implication stays, so it is a presupposition:
`λx . [∂(female(x)) ∧ teacher(x)]`.

Group A: *ne* is predicate negation. The ∂ conjunct ends up under ¬, and in Weak Kleene the
negation of an undefined formula is undefined.

**sister** (Exercise 6): a relation of type `⟨e,⟨e,t⟩⟩` with a condition on the one who is
the sister. The relation itself, `sibling`, is symmetric.

Group B: the possessive marker is that of §8.3.3.

## 8.3.2 Gender and animacy on pronouns

A pronoun is of type e, and ∂ goes with formulas. The book writes `x|φ`, read "x, presupposing
φ", for `ιy[y = x ∧ φ]`: the individual x if φ holds, and undefined otherwise.

**MASC** ↝ `λx . x|male(x)`. FEM has `female(x)`, and INAN the condition that `x` is not
animate (Exercise 11).

Group C: the feature applies to the pronoun, and the predicate to the result. Under *not*
the condition is still a condition on the whole.

Engine note: `x|φ` is written out with `ι`.

## 8.3.3 Possessives

*his* is a pronoun with its feature and *'s*. The whole phrase needs IOTA in argument
position. A free pronoun has one value, and one presupposition of gender goes with it
(Exercise 13).

A pronoun can also be bound: *Everyone loves her teacher* (Exercise 14). The book asks how
many individuals are then presupposed to be female, and how many to have exactly one
teacher. *A fat man was riding his bicycle* (Exercise 17, after Heim 1983) raises the same
question with an indefinite: the system predicts that every fat man has a bicycle, which
the sentence does not seem to presuppose.

Group D: in the last two items raise the subject. Its trace has the index of the pronoun.
