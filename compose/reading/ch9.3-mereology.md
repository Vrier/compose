# Chapter 9 · Sums and parts

Some predicates hold of two people together and of neither alone. The book adds
sums of individuals to the domain, following Link (1983).

## 9.2 Collective predication and mereology

*John and Mary are a happy couple* (21) entails neither that John is a happy
couple nor that Mary is. Predicates like *be a couple* are collective: they
"apply to collections of individuals directly, without applying to those
individuals". Here *and* forms a collection, and logical conjunction plays no
part.

**Sum**: `x⊕y` is type e. It is "that individual *k*" of which x and y are parts
and no proper part of which has both as parts (27).

**Part**: the relation is reflexive (23), transitive (25) and antisymmetric (26),
a partial order. Everything is part of itself, and a proper part of a thing is a
part distinct from it (24).

**Atom** (22): an individual with no proper parts. An individual that a singular
count noun describes is taken to be an atom.

Exercise 7 asks for an entry for *and* that returns the sum of two individuals.
The set uses `λy . λz . z⊕y`, type `⟨e,⟨e,e⟩⟩`.

Engine note: the book writes the part relation `⊑` and COMPOSE prints `≤`. The
collective verb `carry_coll` is this worksheet's.

Group A: FA twice builds the sum, an individual, which fills an argument of the
verb like any other.

Group B: *is part of* relates the subject to a sum. The formula can be false:
derive it as it stands.

## 9.3.2 Numerals

**Numerals** (34): *two* ↝ `λx . card(x) = 2`, type `⟨e,t⟩`, where `card(x)`
"returns the count of atomic parts of x". A numeral and a plural noun compose by
PM (35).

**∅D** (37): `λP . λQ . ∃x[P(x) ∧ Q(x)]`, "a silent existential determiner" for
noun phrases with no overt one, as in *Two monkeys arrived*.

Engine note: this worksheet writes `|x|` for `card(x)`.

Group C: *are* is the identity function, so the numeral applies to the sum.

Group D: PM joins numeral and noun, `∅D` makes the phrase a quantifier, and the
quantifier takes the VP.
