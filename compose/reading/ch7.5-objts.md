# Chapter 7 · Object and subject type-shifting

An alternative to QR interprets the quantifier phrase where it is pronounced and shifts
the type of the verb. It is associated with Direct Compositionality (§7.4.1). RaiseO and RaiseS
instantiate Hendriks's (1993) Argument Raising schema.

## 6.6.4 RaiseO: object raising

**RaiseO** (§6.6.4 for a transitive verb, and in this general form §7.4.1): if `α` translates as `α′` of type
`⟨e,⟨a,t⟩⟩`, for any type `a`, then `α` also has a translation of type
`⟨⟨⟨e,t⟩,t⟩,⟨a,t⟩⟩`, namely `λQ . λx . Q(λy . α′(y)(x))`.

The shifted verb takes the object quantifier by FA, and the subject
applies to the result.

Engine note: the shift applies at the V node and the bracketing does not
change.

Group A: apply RaiseO to the verb, then FA with the object quantifier. With *doesn't*
in the VP, or with sentential *Not* over the clause, the negation has scope over the
object (§6.6.4, Exercise 19).

## 7.4.1 RaiseS and inverse scope

**RaiseS** (§7.4.1): if `α` translates as `α′` of type `⟨a,⟨e,t⟩⟩`, for any type
`a`, then `α` also has a translation of type `⟨a,⟨⟨⟨e,t⟩,t⟩,t⟩⟩`, namely
`λy . λQ . Q(λx . α′(y)(x))`.

RaiseO alone gives surface scope when both arguments are quantificational.
Applying RaiseS first and RaiseO second produces a doubly lifted verb that
combines with a quantificational subject and a quantificational object, and
yields inverse scope. RaiseO shifts the object argument and
RaiseS the subject argument.

Group B: RaiseO alone derives surface scope, and RaiseS followed by RaiseO derives
inverse scope. Shifting in the other order gives surface scope again (§7.4.1, Exercise 13).

## 7.4.2 In place inside the subject

*One apple in every basket is rotten* (49) also composes with nothing raised, if *in*
undergoes RaiseO. The book paraphrases the result as "One apple that is in every basket
is rotten", and the sentence does not intuitively convey that.

Group C: RaiseO applies at the P node.
