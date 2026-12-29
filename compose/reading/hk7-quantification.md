# Chapter 7 · Quantification and grammar

Subject quantifiers compose by FA. Object quantifiers do not. Chapter 7 gives
two solutions and compares them in §7.5.

## 7.1 The problem of quantifiers in object position

The verb is `⟨e,⟨e,t⟩⟩` and the object `⟨⟨e,t⟩,t⟩`. Neither sister has the other
in its domain, so FA yields no value for the VP.

## 7.2 Repair in situ: flexible types (RaiseO)

The quantifier stays in place and a type is changed. The book's illustrated variant retypes
the quantifier, giving a "type-shifted homonym" of *every*, and invites the
reader to try the other possibility. That other, verb-retyping variant is
endnote 7's exercise, credited to Montague, and is what RaiseO implements:
`⟨e,⟨e,t⟩⟩ → ⟨⟨⟨e,t⟩,t⟩,⟨e,t⟩⟩`, then FA twice, with no movement.

Group A: apply RaiseO to the verb, which then takes the quantifier in place.

## 7.3 Repair by movement: Quantifier Raising and PA

The object moves, adjoins above the clause and leaves a co-indexed trace. PA (ch. 5) turns
the rest of the clause into `⟨e,t⟩`, and the quantifier applies. The book's
LF is *[every linguist] 1 [John offended t₁]*, obtaining the correct result
without a type-shifted homonym of *every*. The truth conditions match RaiseO.

Group B: the quantifier is raised in the tree. PA over the index gives the predicate it
takes.

## 7.5.1 Scope ambiguity and inverse scope

*Somebody offended everybody* "has two readings, not just one": linear, with one
offender for all, and inverse, where each was offended and the offenders may
differ. Raising the quantifiers in either order gives both LFs, while the
in-situ proposals the book considers predict only the linear reading.

H&K do not call this decisive. Richer type regimes derive inverse
scope in situ (n. 24: Hendriks; Cooper storage), the §7.5 arguments' "ultimate
force is very difficult to assess", and pending independent motivation "the
choice seems to be just a matter of taste".

Engine note: the book's `⟦everybody⟧` and `⟦somebody⟧` quantify over persons;
these entries range over all of `Dₑ`.

Group C: each tree is the LF of one reading, with both quantifiers raised. Apply PA at
each index.

## 7.5.3 Quantifiers that bind pronouns

A raised quantifier binds a co-indexed pronoun, and PA abstracts over trace
and pronoun together, as in *[every publisher] 1 [t₁ offended himself₁]*.

Group D: the subject is raised in the tree, over a clause whose object pronoun carries
the same index. One application of PA binds both.
