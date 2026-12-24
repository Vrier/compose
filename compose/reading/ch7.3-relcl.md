# Chapter 7 · Relative Clauses

A relative clause denotes an `⟨e,t⟩` predicate and joins its head noun by PM
(§7.2).

## 7.3 Variable binding at LF

Three assumptions (§7.3.1): a relative clause is formed by movement that leaves a
trace; a trace translates as a variable, `tᵢ` ↝ `xᵢ`; and a lambda operator binds
that variable. **PA** (§7.3.1): if the only two subtrees of a node are an index `i`
and `β`, and `β` ↝ `β′`, the node translates as `λxᵢ . β′`.

Engine note: in the book the relative pronoun carries the index and has no
translation of its own. Here the index has a node of its own, LP, and *who* is the
identity function `λX . X`, so the abstract passes up unchanged.

## 7.3.1 Relative clauses

Subject gaps (Group A): the trace sits in subject position, so the movement is
string-vacuous, and PA turns the clause into the predicate the noun needs.

Object gaps (Group B): the subject composes with the verb first and the trace
fills the object slot; PA over the index yields the predicate, and PM conjoins
it with the head noun.

Full sentences (Group C): compose the clause, then PM with the noun, then the
article or determiner, then the sentence. *a* is the identity function; *every* and
*some* take the noun with its clause as their restrictor, and *the* ↝ `λP . ιx.P(x)`
(21) gives the one individual that satisfies both.

One clause inside another (Group D): index 2 binds the trace of the inner clause, and
index 1 binds the outer trace and the pronoun *him₁* (Exercise 4).
