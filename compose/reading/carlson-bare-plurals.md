# Carlson 1977 · A Unified Analysis of the English Bare Plural

Companion to Greg N. Carlson, "A Unified Analysis of the English Bare Plural"
(*Linguistics and Philosophy* 1, 1977, 413–457). The summary is in our words. The
paper sketches a treatment in Montague's framework at its end, and the worksheet
follows that sketch.

## 1 Kinds and individuals

A bare plural has two uses that look like two meanings. In *dogs are intelligent* it is
about dogs in general. In *dogs are running* it is about some dogs. The paper argues that
the noun phrase has one meaning in both: it is the name of a kind of thing. A kind is an
individual, and it differs from other individuals in that it can be in many places
at once.

A predicate in the simple present applies to the kind as it applies to a person. The paper
does not reduce *dogs run* to a quantifier over dogs, since how many dogs have to run, and how
often, varies with the predicate and is settled by what we know of the world. Some predicates, such as
*widespread* and *extinct*, fit nothing except kinds, and *dogs are widespread* says nothing
about any one dog.

Rendering note: names denote individuals of type e here. The paper has the
generalised quantifier `λP.P(d)`, which comes to the same after conversion. Every predicate has
the world w0 as its first argument.

## 2 Stages

Being sick, being available or being in the next room are states, and they hold of
someone for a time. The paper takes them to be predicated of a stage of the individual. R relates a
stage to what it realises, a person or a kind, and `R(y,d)` amounts to y being some dog or dogs
at a time and place.

The quantifier over stages comes with the predicate. This is where the sense of
*some* in *dogs are sick* comes from. The progressive is an operator that makes a predicate of
this sort from a verb.

Rendering note: *-ing* is `λP.λx.∃y[R(y,x) ∧ P(y)]`, and the copula is the identity function.

## 3 One noun phrase, two uses

If bare plurals were ambiguous, one occurrence could not have both uses. Conjoined
predicates and pronouns show that it can. On this account nothing special has to be said.

Where a sentence with a bare plural has both uses, the predicate is ambiguous. *Dinosaurs ate kelp* reports
an event or tells of their habits, and *Maxwell ate kelp* has the same two readings.

## 4 Scope with negation

The indefinite article and *some* take scope over negation or under it. The existential
use of a bare plural takes the narrowest scope there is. This follows if the noun phrase
is a name, for names do not take scope, and the quantifier is inside the predicate. So
*cats are here and cats are not here* is contradictory, and *some cats are here and some
cats are not here* is not.

## 5 Attitude verbs

The same contrast appears under *believe*. *Some dogs* has a transparent reading. *Dogs* does not,
and the belief is about dogs in general being represented here by some stage or other.

Rendering note: raising *dogs* out of the clause is possible in the tree, and gives the same
formula.

## 6 Everywhere

*Everywhere* puts a universal quantifier over places above the one over stages. A kind has
enough stages for it. One dog does not, and one person does not. The paper
calls this differentiated scope: the existential quantifier of the bare plural is under
another quantifier of the same predicate.

## 7 Supplement: objects and quantified subjects

The paper notes that *everyone saw movies* has no reading with *movies* over *everyone*. It gives
no entry for the verb. The one here, `λy.λx.∃z[R(z,y) ∧ see(w0,x,z)]`, is ours and
puts the stages of the object inside the verb.

The same entry has something to say about pronouns. In *Harriet caught a rabbit and Ozzie caught it*
there is one rabbit. In *Harriet caught rabbits and Ozzie caught them* there can be different ones,
and so there should be if *them* takes up a kind. Mass nouns behave alike.

## 8 After the paper

- **Two sorts of predicate.** The division between predicates of individuals and predicates of stages has
  become common property. Kratzer (1995) puts the difference in the verb's arguments: stage-level
  predicates have one for an event.
- **Generic sentences.** The paper leaves open how many dogs have to be intelligent if *dogs are
  intelligent* is to be true. Carlson's dissertation has an operator that turns a predicate of
  objects into a predicate of kinds. Later accounts have a silent adverb of quantification with scope
  over the sentence, like *generally*. It also serves *a dog barks*, which is generic without
  naming a kind: *a dog is widespread* is out.
- **Other languages.** The unified analysis is suggested by English, where both uses have one form. In
  Romanian and French the generic use has the definite article and the existential use does not.

In Chierchia (1998) the existential quantifier comes from
a type shift that applies when a predicate of objects meets a kind.

## Credits

Carlson, G. N. (1977). A unified analysis of the English bare plural. *Linguistics
and Philosophy* 1, 413–457. Chierchia, G. (1998). Reference to kinds across languages.
*Natural Language Semantics* 6, 339–405. Kratzer, A. (1995).
Stage-level and individual-level predicates. In G. N. Carlson & F. J. Pelletier (eds.), *The Generic Book*,
125–175. For a commentary see D. Farkas in McNally & Szabó
(eds.), *A Reader's Guide to Classic Papers in Formal Semantics* (Springer,
2022), ch. 4.
