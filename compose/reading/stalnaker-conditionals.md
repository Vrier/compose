# Stalnaker 1975 · Indicative Conditionals

Companion to Robert Stalnaker, "Indicative Conditionals" (*Philosophia* 5, 1975,
269–286). This is a summary. The paper gives no compositional fragment:
the entries and trees are this worksheet's, on the truth clause the paper states.

## 1 The selection function

A selection function takes a proposition A and a world w and gives a world where A is
true, the one most like w in the respects that matter in the context. If A is true at w,
the world selected is w. The conditional *if A, B* is true at w when B is true at
the selected world.

Rendering note: the function is `sel`, of type `⟨⟨s,t⟩,⟨s,s⟩⟩`, and
*if* is `λp.λq.q(sel(p)(w0))`. Where A is impossible there is nothing to select. The
paper counts such conditionals as true, and the worksheet leaves the case out.

## 2 The direct argument

From a disjunction one passes without hesitation to a conditional: one of two people did
it, so if the first did not, the second did. If the inference is valid, the conditional is
entailed by the disjunction, and it is then no stronger than the material conditional.
The material conditional has well-known consequences that seem absurd, such as that a
false antecedent is enough to make it true.

The paper's answer is that the inference is reasonable and not valid. Section 4
has the difference.

## 3 Denying a conditional

A second difficulty for the material conditional comes from denials. Whoever denies *if
the butler didn't do it, the gardener did* does not thereby say that neither of them did
it, and that is what the negated material conditional says. With the selection
function the denial says that at the selected world the gardener did not do it.

## 4 Assertion, context and reasonable inference

The context of a conversation is a set of worlds, those compatible with what is taken for
granted. To assert P is to propose to keep only the worlds of the context where P is true.

An inference is **reasonable** when, in every context in which the premises can be
asserted, the context that results from asserting them entails the conclusion. An inference
is **valid** when the conclusion is true in every world in which the premises are.

Two constraints on contexts make the direct argument reasonable.

1. For an indicative conditional, the world selected from a world in the context is
   itself in the context, if it can be. The subjunctive is a sign that the constraint
   is given up.
2. A disjunction can be asserted only if the context leaves open each disjunct without the
   other.

After the disjunction is accepted, every world of the context is one where the butler or the
gardener did it, and by the second constraint there are some where the butler did not. By the
first, the world selected is one of these. There the gardener did it. So the
conditional is true throughout the context.

Rendering note: ASSERT is `λp.λC.λw.[C(w) ∧ p(w)]`. The constraints are on
contexts and are no part of any truth conditions, so they do not show in the formulas.

## 5 Contraposition and hypothetical syllogism

Neither is valid with a selection function. The contrapositive selects a world without an
ice pick, and the original conditional says nothing of it. In the syllogism the maid-world and
the butler-world can be different worlds. Both forms are reasonable, by the same
constraint on selection, when the conclusion can be asserted in the context. If the context has no world without an ice pick, the first constraint has no effect and the contrapositive
can be false there.

## 6 The argument for fatalism

Either I will be killed or I will not. Suppose I will. Then I will be even if I take
precautions, so precautions are useless. Suppose I will not. Then I will not be even if I
take none, so they are unnecessary. In either case there is no point in them.

The steps from each supposition to its conditional are not valid. They are reasonable with the proviso
of section 5: the context has to leave open that I take precautions, and that I do not. Reasoning
by cases is good for entailment. It does not carry over to reasonable
inference, for each conditional is acceptable only in a context where its supposition has been
accepted.

## 7 Supplement: negation, and conditionals in the consequent

This group is an addition of the worksheet's. Since one world is selected, negation passes through the
conditional, and for any A and B one of *if A, B* and *if A, not B* is true. This is
conditional excluded middle, a principle that separates this theory from Lewis's
(1973), where a conditional quantifies over worlds.

A conditional in the consequent is evaluated at the world the outer antecedent selects. That
world need not be one where both antecedents hold after the second selection: `sel` looks
for the world most like the first one in which the maid did not do it, and the first
antecedent plays no further part.

## 8 Supplement: reasonable inference is not transitive

This group follows Cariani's commentary. That the butler is innocent entails that he is innocent
or the gardener did it. The disjunction and the conditional *if the butler did it, the
gardener did* are related by the direct argument, which is reasonable. Yet the step from the
butler's innocence to the conditional is not reasonable. In a context where he is known to be
innocent the disjunction cannot be asserted, for it needs a world where he did it. So the two steps are never reasonable in one context.

If reasonable inference were transitive, the two steps would lead to the absurd consequence
of the material conditional in section 2. If the proviso of section 5 is added to the
definition, the absurd step becomes reasonable again, so the theory has to choose between it
and an account of contraposition.

## Credits

Stalnaker, R. (1975). Indicative conditionals. *Philosophia* 5, 269–286. Stalnaker, R. (1968). A
theory of conditionals. In N. Rescher (ed.), *Studies in Logical Theory*, 98–112.
Lewis, D. (1973). *Counterfactuals*. Blackwell. For a commentary see F. Cariani in McNally & Szabó (eds.),
*A Reader's Guide to Classic Papers in Formal Semantics* (Springer, 2022),
ch. 20.
