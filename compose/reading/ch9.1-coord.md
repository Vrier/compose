# Chapter 9 · Coordination

*and* and *or* join sentences, verb phrases, verbs and noun phrases. Chapter 9
first gives an entry for each case and then one operator that covers them all.

## 9.1 Coordination

The syntax is one pair of schemas (9): `XP → XP &XP` and `&XP → & XP`. The
coordinator takes the right conjunct first and the left conjunct second, each
by FA.

**Sentences** (3): *and* ↝ `λq . λp . [p ∧ q]`, *or* ↝ `λq . λp . [p ∨ q]`, type
`⟨t,⟨t,t⟩⟩`.

**Verb phrases** (10): *and* ↝ `λP′ . λP . λx . [P(x) ∧ P′(x)]`, type
`⟨⟨e,t⟩,⟨⟨e,t⟩,⟨e,t⟩⟩⟩`. An early analysis took VP coordination to be sentence
coordination with a deleted subject. The two differ with quantified subjects: *Somebody smokes and drinks* is `∃x[smokes(x) ∧ drinks(x)]`, which *Somebody
smokes and somebody drinks* does not entail.

**Transitive verbs** (12): *and* ↝ `λR′ . λR . λy . λx . [R(y)(x) ∧ R′(y)(x)]`.
It takes two binary relations and returns a third.

**The general case** (16): *and* translates as `⊓`, defined by recursion on
types that end in t. At type t it is `λq . λp . p ∧ q`. At a type `⟨σ₁,σ₂⟩` it is
`λX . λY . λZ . ⊓(X(Z))(Y(Z))`, with the `⊓` inside at type `σ₂`. *or* translates
as `⊔` in the same way (17). The book refers to Partee & Rooth (1983).

**Entity-to-quantifier shift**, or Montague-lift: an expression that translates
as `α′` of type e also translates as `λP . P(α′)`, type `⟨⟨e,t⟩,t⟩`.

Group A: each clause composes to type t before the coordinator applies.

Group B: the coordinated VP is type `⟨e,t⟩` and takes the subject once.

Group C: the coordinated verb is type `⟨e,⟨e,t⟩⟩` and takes the object and then
the subject.

Group D: the first item is Exercise 5. Lift each name, then join the two
quantifiers with `λT . λU . λP . [U(P) ∧ T(P)]`, the entry in (14). The second is
Exercise 6: `genAnd` is `⊓` at type `⟨e,t⟩`, and β-reduction gives the VP entry.
