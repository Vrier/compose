# Chapter 7 · Pronouns and binding

**Pronouns and Traces** (§7.3): if `α` is an indexed trace or pronoun, `αᵢ` ↝
`xᵢ`. §7.3.3 gives the two ways in which that variable is interpreted. It can be free,
with a value supplied by the discourse context, or bound by a lambda operator.

## 7.3.3.1 Referential uses of pronouns

Pointing at someone and saying *She is suspicious* makes *she* refer to that
person, a deictic use. With a linguistic antecedent the use is anaphoric. In both the
pronoun is a free variable whose value the discourse
context supplies, by pointing, visual salience or prior mention, and it
composes by FA like a name.

Group A: the variable stays free, so the truth of the result depends on what
the assignment supplies.

## 7.3.3.2 Bound pronouns

In *No woman blamed herself* the pronoun refers to no individual, so it is not
coreferential with *no woman*. It is a bound variable, and the sentence translates as `¬∃x.[woman(x) ∧ blamed(x,x)]`.

The pronoun is bound by QR and PA. A reflexive carries an index like any other pronoun.
Its antecedent undergoes QR, and the trace is co-indexed with the reflexive. Trace and reflexive both translate as `xᵢ` by Pronouns and
Traces, so one PA step binds both occurrences.

Group B: raise the subject QP, whose trace shares its index with the reflexive,
and apply PA once. Reflexives inside relative clauses are bound in the same way, by
PA inside the CP.

*Such that* relatives have a pronoun where other relatives have a trace: *any book such
that Alex bought it* (43). *such* carries the index of the pronoun, and PA binds the
pronoun as it binds a trace (44). A pronoun can stand inside another relative
clause, where a trace is ruled out.

Group C: LP carries the index, as in the worksheet on relative clauses.

## 7.4.4 Reflexives without variables

**herself** (55): `λR . λx . R(x)(x)`, a reflexive that takes a relation and
fills both of its arguments with one individual. *Every sailor likes herself* gets the right truth conditions without QR. In *No sailor bought the book about herself* (56) the reflexive
combines with the preposition, and the object is a book about itself. With a variable and QR the
subject binds it. The book adds that the difficulty is one for this entry, and that later
directly compositional treatments avoid it.

Group D: `himself_R` is the entry (55), with S for its relation, and `himself₁` is the
variable.
