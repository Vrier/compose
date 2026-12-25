# Kratzer 1981 · The Notional Category of Modality

Companion to Angelika Kratzer, "The Notional Category of Modality" (in H.-J. Eikmeyer
& H. Rieser (eds.), *Words, Worlds, and Contexts*, de Gruyter, 1981, 38–74). The
summary is in our words. The paper's examples are German, and the sentences here are
English versions of some of them, with a few of our own. The paper defines the modal
relations and gives no trees.

## 1 Backgrounds and modal relations

A modal has two ingredients. One is the force of the conclusion, necessity or
possibility. The other is a set of premises, which the context supplies or a phrase such as
*in view of what is known* names. What is known differs from world to world, so the
paper takes a **conversational background** to be a function from worlds to sets of
propositions.

- p **follows** from a set of propositions if p is true in every world where all of them
  are true.
- p is **compatible** with the set if some world makes all of them true and p as well.

Relative to a background f, p is a simple necessity in w if it follows from f(w), and a
simple possibility if it is compatible with f(w).

Rendering note: a background has the type `⟨s,⟨⟨s,t⟩,t⟩⟩`. It is a silent word in
the tree, next to the modal.

## 2 Kinds of background

*Must* and *can* are not many ways ambiguous. The kinds of modality that are usually told
apart come from the backgrounds: what is known, what is commanded, what is normal, what
somebody wants. A background is **realistic** if everything in f(w) is true in w. It is
**totally realistic** if w is the only world where all of f(w) is true, and **empty** if f(w) has
nothing in it.

Epistemic and circumstantial modals both have realistic backgrounds and differ in the
facts that count. Someone who speaks of what the soil and the climate allow leaves out
some things that are known, such as that no tree of the sort was ever planted. So *plum
trees can grow here* can be true where *it can be that plum trees grow here* is false.

## 3 The second background

An accessible world can be more or less far-fetched, and the modals of ordinary language take
notice. The paper adds a second background, the **ordering source**, which gives an ideal
for each world. The first is now called the **modal base**. For an ideal A, the
world v is at least as near to it as u if every proposition of A that is true in u is
true in v.

A proposition p is a **human necessity** if for every accessible world u there is an accessible
world v, at least as near to the ideal, such that p is true in v and in all the accessible
worlds that are at least as near as v. If there are always nearest worlds, this comes to saying that p
is true in those. The definition does without that assumption. With an empty ordering
source, human necessity is simple necessity.

This accounts for the weakness of *this must be the town hall*, which claims less than *this is the
town hall*. If *must* were simple necessity with a realistic background, it would
claim more. The speaker relies on something besides established facts, such as a guidebook or
a memory of the place, and that is in the ordering source.

Rendering note: `acc(X,u)` abbreviates `∀q[q ∈ X → q(u)]`, which group A
writes out, and `leq(X,v,u)` abbreviates `∀q[[q ∈ X ∧ q(u)] → q(v)]`. In the worksheet the ordering
source of the town hall sentence is NORMAL.

## 4 Grades of possibility

With an ordering there are more than two modal relations.

- p is a **human possibility** if its negation is not a human necessity.
- p is a **slight possibility** if it is compatible with the modal base and its negation is a human
  necessity.
- p is **at least as good a possibility** as q if for every accessible q-world there is an
  accessible p-world that is at least as near to the ideal. It is a better possibility if the converse
  does not hold.

*It is probable that* expresses human necessity in this paper, and *there is a good
possibility that* human possibility. The relations between the sentences are then as they
should be. What is probable is a good possibility, and it cannot be that p and its
negation are both probable. Both can be good possibilities.

## 5 Facts and ideals

Modals of permission, obligation and purpose have a circumstantial modal base, and an ordering
source from a law, a plan, a wish. Which ordering sources a modal accepts is part of
its meaning. German *dürfen* has to have one, and *können* can do without.

The reason for keeping the two backgrounds apart shows when they conflict. Suppose that I want to be
mayor and want to stay away from the pub, and that I become mayor only if I go to the pub. Then
it is possible, in view of the circumstances and of what I want, that I go, and it is
possible that I do not. It is not possible that I stay away and become mayor. The author's
earlier theory put facts and wishes in one set and looked at its largest consistent subsets.
The two wishes together are part of one of these, and the third sentence came out true.

## 6 If-clauses

A sentence *if p, then modal q* is a sentence with a modal, and the *if*-clause adds p to
the modal base. For each world w the new modal base is `f(w) ∪ {p}`. It is one rule for all modals,
where an operator for *if … then* would need another for each.

The paper applies this to a puzzle about duties. In an ideal world nobody is treated
unjustly. If the conditional duty were a duty with a material conditional in its scope, it
would then be true whatever followed *then*. On the present account the *if*-clause makes
the worlds with an injustice the accessible ones, and the sentence is about the best
of those.

Rendering note: *if* is `λp.λf.λw.λq.[f(w)(q) ∨ q = p]`, the union of the two sets, and it takes the
modal base as its second argument.

## 7 Kinds of conditional

A conditional without a modal has a silent necessity modal. The known kinds of
conditional differ in the backgrounds.

- Material implication: a totally realistic modal base and an empty ordering source. If p is
  false in w, no world is accessible and the conditional is true.
- Strict implication: both are empty.
- Counterfactual: an empty modal base and a totally realistic ordering source. The
  p-worlds are ordered by how much of what is the case in w is true in them.

A world can be described completely by many sets of propositions, and they give different
orderings. This is the source of the vagueness of counterfactuals. No such
vagueness arises for the material conditional, since a modal base matters only through
the worlds it leaves.

## 8 Supplement: the grades in 1991, and two if-clauses

Kratzer (1991) revises the grades. *Probably* expresses **weak necessity** there: p is a better possibility
than its negation. Every human necessity with accessible worlds is one, and the converse does not hold.

Since an *if*-clause only adds to the modal base, a modal can have several, and the order does
not matter. A conditional whose consequent is a conditional says the same as one with a conjunction as
its antecedent. For the theory of Stalnaker (1975) they differ: see section 7 of the notes on that paper.

## 9 After the paper

Condoravdi's commentary, on which this section draws, reports what has been debated since.

- **The strength of *must*.** Von Fintel & Gillies (2010) hold that epistemic *must* is simple
  necessity after all, and that it carries a condition on the evidence: what is known does not settle the
  matter directly.
- **Probability.** Yalcin (2010) and Lassiter (2017) show that the comparison of section 4 licenses
  wrong inferences. If p is at least as likely as q and at least as likely as r, it comes out at least as likely
  as *q or r*. Later versions change the definition of comparison or use a scale of probabilities.
- **Conditions on norms.** In a sentence such as *if smoking is illegal here, that man has to pay*, the
  antecedent changes what the law is, and adding it to the modal base has no effect on the
  ordering source. Frank (1997) proposes two modals for such sentences, and the *if*-clause
  restricts the outer one.
- **Epistemic or circumstantial.** Neither kind of background contains the other. A fact about the
  soil matters to *plum trees can grow here* even if nobody knows it. In her book of 2012
  Kratzer gives up looking for a formal property that separates the two kinds.

## Credits

Kratzer, A. (1981). The notional category of modality. In H.-J. Eikmeyer & H. Rieser (eds.),
*Words, Worlds, and Contexts*, 38–74. De Gruyter. Kratzer, A. (1991). Modality. In A. von
Stechow & D. Wunderlich (eds.), *Semantics: An International Handbook of Contemporary Research*,
639–650. Kratzer, A. (2012). *Modals and Conditionals*. Oxford University Press. Von Fintel,
K. & A. Gillies (2010). Must … stay … strong! *Natural Language Semantics* 18, 351–383. Yalcin, S. (2010).
Probability operators. *Philosophy Compass* 5, 916–937. Lassiter,
D. (2017). *Graded Modality*. Oxford University Press. For the commentary see C. Condoravdi in McNally &
Szabó (eds.), *A Reader's Guide to Classic Papers in Formal Semantics* (Springer, 2022), ch. 13.
