# Chapter 9 · Coordinated noun phrases

Two quantifiers are joined by an entry like the one for verb phrases. A name
has to be shifted to the type of a quantifier first.

## 9.1 Coordination

**Quantifiers** (14): *and* ↝ `λQ′ . λQ . λP . [Q(P) ∧ Q′(P)]` and *or* ↝
`λQ′ . λQ . λP . [Q(P) ∨ Q′(P)]`. The variables Q and Q′ are of type
`⟨⟨e,t⟩,t⟩`, and the result is of that type too.

Conjuncts of unequal type: in *John and every woman laughed* (15) *John* is type
e and *every woman* type `⟨⟨e,t⟩,t⟩`. The book adjusts the type of *John* "to make
it equal to that of *every woman*".

**Entity-to-quantifier shift**: if `α` translates as `α′` of type e, it can also
be translated as `λP . P(α′)`. The rule goes back to Montague and is also called
Montague-lift. The shifted name denotes the set of properties the individual
has, and "Any predicate that holds of John is within the characteristic set of
this function."

Group A: the determiner takes its noun, the coordinator takes the right DP and
then the left, and the coordinated quantifier takes the VP. Each determiner
keeps its own connective, `→` for *every* and `∧` for *some*.

Group B: apply Lift at the DP node of the name. The two conjuncts then have one
type and the entry for quantifiers applies.

Engine note: the lexicon writes the two quantifier variables T and U. In the
second item of group B the coordinated DP takes the VP *guard the ring* as it
takes an intransitive one.
