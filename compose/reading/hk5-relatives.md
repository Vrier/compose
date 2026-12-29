# Chapter 5 · Relative clauses, variables, and variable binding

A restrictive relative clause is an intersective modifier: following Quine,
*which is empty* denotes the same `⟨e,t⟩` property as *empty* and combines with
the head noun by PM. The chapter asks how a clause that contains a gap comes to
denote a property.

## 5.1 Relative clauses as predicates

PM gives *house which is empty* the value true of anything that is a house and
is empty, and ch. 4's partial *the* applies to that, defined iff there is
exactly one empty house. Non-restrictive relatives, as in *The house, which is
empty, is available*, presuppose a unique house and are set aside (§5.1).

## 5.2 Inside the relative clause: traces and variables

With an object gap the clause has to denote the property true of `x` iff John abandoned
`x`, and no subtree has that value. The trace cannot pick up a
referent (§5.2.1), since no individual-denoting constituent is available and
using the containing DP is circular. §5.2.2 makes the trace a variable,
interpreted relative to an assignment.

**Pronouns and Traces** (§5.3.4): relative to an assignment `g`, a trace `tᵢ` or
pronoun denotes `g(i)`, type `e`. The version of §5.2.2 has no index, and an assignment there
is a single individual.

## 5.2.3 Predicate Abstraction

**PA** (§7.3): if α is a branching node whose daughters are an index `i` and a
node β, then `⟦α⟧^g = λx . ⟦β⟧^{g[i→x]}`.

The relative pronoun passes the abstract up unchanged. In §5.2.3 the pronoun is
syncategorematic, "not simply vacuous". The vacuous pronoun and the rule stated above are
the revision of §7.3, used here so that both chapters have one set of rules. The version of
§5.2.3 has no index, and that of §5.3.4 abstracts over the index of the relative pronoun.

Group A: subject gaps compose the same way, with PA over the trace index.

Group B: the subject and verb compose around the trace, and PA abstracts over
the index afterwards.

## 5.3 Multiple variables and such-that relatives

PA also covers clauses with several variables and *such that* relatives, where *such* binds
the index inside the clause. Triggered by an index, the rule serves for every binder in the
grammar, and ch. 7 uses it for quantifier raising.

Group C: the quantified heads have `⟦every⟧` and `⟦no⟧` from §6.4. Where a
relative clause of ch. 5 is inside a DP that the chapter works out, the determiner is *the* or
the predicative *a*. It mentions *no movie that Mary saw* in §5.2.1.
