# Chapter 6 · Possessives

*Blake's sister* and *Blake's car* have the same form. *sister* already names a relation to
someone, and *car* does not. The appendix asks what the possessive marker means in each.

## Relational nouns

*sister* is of type `⟨e,⟨e,t⟩⟩`, like a transitive verb. The marker takes the possessor and
then the noun: *'s* ↝ `λy . λR . λx . R(y)(x)` (Exercise 1; §8.3.3 (33)). *Blake's sister*
is the property of being a sister of Blake.

Group A: FA alone. After *is* the phrase is a predicate, and it applies to the subject.

## Sortal nouns

*car* is of type `⟨e,t⟩` (62), and the marker above cannot take it (Exercise 2; the
worksheet on Function Application has that tree). The meaning wanted is
`λx . car(x) ∧ R(b)(x)` (63), where R is a free variable and the context gives its value:
ownership, a loan.

**Ambiguity**: *'s* has a second entry for sortal nouns, which brings in R.

**Type shift**: there is one *'s*, and **FREE-R** (64), `λP . λy . λx . [P(x) ∧ R(y)(x)]`,
makes the noun relational.

Group B: Exercise 3, one item for each strategy. The engine's variable for a relational
noun is S, since `R` is the relation the context gives.

## former

*former* ↝ `λP . λx . formerly(P(x))` (65), type `⟨⟨e,t⟩,⟨e,t⟩⟩`. *Mary's former mansion*
does not entail that anything is a mansion now. The book calls a truth-functional
`formerly` a simplification and leaves the proper treatment to chapter 12.

The question is whether *former* applies before or after R comes in. **REL**,
`λf . λR . λy . f(R(y))`, lifts *former* to take a relational noun. FREE-R can then apply
to *mansion* first, and the relation falls under *former*.

Group C: Exercise 4. In the second item FREE-R goes on *former sword*: a former sword
that stands in R to Boromir. In the third it goes on *sword*, and REL on *former*:
something that was formerly a sword in that relation to him.

Engine note: *former* is `λF . λx . former(F)(x)`, as in the worksheets on adjectives.
