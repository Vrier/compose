# Chapter 7 · Quantifiers in object position

A quantifier phrase is `⟨⟨e,t⟩,t⟩` and a transitive verb wants type `e`. In
object position neither can take the other as an argument. §7.3.2 repairs this
by movement; the in-situ type-shifting repair is the RaiseO/RaiseS set.

## 7.3.2 Quantifier raising

**QR** (§7.3.2): a syntactic transformation moving a `⟨⟨e,t⟩,t⟩` expression to a
position where it can be interpreted, leaving a DP trace in its previous
position. It maps Surface Structure to Logical Form, the level at which
each constituent sits in the position where the semantics interprets it.
Pronunciation is fixed at Surface Structure, so the movement is covert.

At the landing site the quantifier's sister is a binder node, and it triggers
Predicate Abstraction, playing the role a relative pronoun plays in a relative
clause.

Engine note: the book's λS node with its λ1 binder appears here as the LP node
with a numeral leaf, and PA resolves it as in the relative-clause set.

Group A: raise the object DP, leaving a type-`e` trace. PA at the LP node gives
an `⟨e,t⟩` predicate, which the quantifier then takes.

Group B: with quantifiers in both positions the order of raising fixes the
scope, and each QR step adds its own LP node. Raising the object alone, subject
in situ, puts the object on top and yields inverse scope; raising the subject
above the landed object yields surface scope. The book records a preference for
surface scope when both arguments are quantificational, while QR generates both
orders (§7.3.2, Exercise 8).

Group C: a ditransitive verb with two quantifiers as its objects, the book's (32) to
(34). Both raise, and the order of raising fixes the scope.

## 7.4.2 Inverse linking

*One apple in every basket is rotten* (49) says that every basket has its rotten
apple. The quantifier *every basket* stands inside the subject and has scope over it.
On the QR analysis it raises out of the subject to S, as in (50). The book notes the
tension: DP is generally taken to be a scope island.

**one** (51): `λP . λQ . ∃!x[P(x) ∧ Q(x)]`. Engine note: `∃!` is written out, as
`∃x[P(x) ∧ Q(x) ∧ ∀y[P(y) ∧ Q(y) → y=x]]`.

Group D: raise *every kingdom* and leave the subject where it is. For the reading with
the quantifier in place, see the worksheet on object type-shifting.

## 7.4.3 Antecedent-contained deletion

In *Mary read every novel that John did* (52) the elided VP stands inside the VP that
is its antecedent. After QR the antecedent is *read t₂*, which matches the elided
*read t₁* but for the index (54).

Group E: the elided VP is written out in the tree. *does* is the identity function.
