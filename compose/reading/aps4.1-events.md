# Chapter 4 · Events and thematic roles

In chapter 3 a verb is a predicate of individuals. Here it is a predicate of events, and the
noun phrases around it say who took part and how.

## 4.1 Events and thematic roles

A verb translates as a one-place predicate of events. `Called` is true of the events of calling
(16).

**Thematic role heads**: a silent preposition stands beside each argument of the verb, written with
a capital. *Agent* and *Patient* translate as two-place predicates. `Agent(Jill)` is true of the
events whose agent is Jill (17), and `Patient(Jack)` of those whose patient is Jack (18). An agent
acts, and a patient is affected.

Every part is a one-place predicate of events, so the VP is put together by PredCon. *Jill called
Jack* ↝ `(Agent(Jill) ⊓ (Called ⊓ Patient(Jack)))` (figure 4.3).

The single argument of *run* is an agent and that of *fall* a patient. The book leaves open whether
the verb or the syntax decides this.

Group F: the trees are those of chapter 3, with no role heads (figure 4.4), and the verbs are
predicates of events. Translate as far as the rules allow and read what the result says.

## 4.2 The event phrase

A VP is a predicate, and a sentence needs a formula. The VP stands in an *event phrase*, EP, headed by
an indexed `∃` (figure 4.5).

IndexedDaughter gives `[∃e: (Agent(Jill) ⊓ (Called ⊓ Patient(Jack)))(e)]` at EP (23), a quantifier with
no scope. A special rule gives a formula.

**EvExist** (24): $\{∃_u, α\}$ ↝ $[∃u: Event(u)](α′(u))$. The book keeps it until chapter 5, where the
tense supplies a scope.

*Jill called Jack* ↝ `[∃e: Event(e)]((Agent(Jill) ⊓ (Called ⊓ Patient(Jack)))(e))` (26): there is an event
of calling with Jill as its agent and Jack as its patient. By (27) the inner brackets of a repeated `⊓`
can be left out. The order of its parts makes no difference to the meaning.

Group A: Merge at each ΘP, PredCon at V′ and VP, EvExist at EP.

Groups C and D: a raised determiner phrase needs a formula beside it. EP translates as a formula,
and VP as a predicate.

Group E: the PP *into Hollywood* is a predicate of events like the ΘPs. Its three positions are those of
figures 4.6 and 4.7.

Group G: *not* is above EP. The determiner phrase can be adjoined to EP or to NegP (figure 4.9).

Group H: the verb of a double object stands in the tree twice (figure 4.12), and *Goal* is the role head of
*Jill*. Both copies translate as `Sent`.

## 4.6 Adverbial modifiers

*in Boston* attached to V′ describes the discussion: `In(Boston)` is a predicate of events, and PredCon joins
it to the verb. In chapter 3 the same structure put Jack in Boston (§3.4).

*a wedding* is adjoined to EP (figure 4.17). Its translation has the event quantifier in its scope.

Group B, and the second tree of group D: PredCon twice at V′, first with the object and then with the PP.
