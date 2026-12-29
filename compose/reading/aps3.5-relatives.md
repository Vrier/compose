# Chapter 3 · Relative clauses

A *restrictive* relative clause restricts the noun it modifies. *Every actor who Aparajita likes
performs well* makes a claim about the actors she likes and about no others. Nonrestrictive
clauses, set off by commas, are left aside.

## 3.5.1 Movement of the relative pronoun

A relative clause is a sentence with a gap where a DP would stand. The relative pronoun is
generated in the gap and carries an index. Quantifier Raising moves it to the front of its clause
and leaves a copy of the index (figure 3.34).

In the trees of this worksheet the pronoun has been moved. The copy shows the position it left,
which is the object in *who Sue hired x* and the subject in *who z knew every answer*.

## 3.5.2 The λ operator

A clause such as *Sue likes x* translates as a formula, and PredCon needs a predicate.

By (48), if φ is a formula and *u* a variable, `λu.φ` is a one-place predicate. Its extension is
the set of things that make φ true as the value of *u* (49): `λx.Likes(x)(Sue)` is true of whatever
Sue likes (58).

## 3.5.3 RelPro

**RelPro** (59): $\{\text{who}_u, α\}$ ↝ $λu.α′$.

*actor who Sue likes* ↝ `(Actor ⊓ λx.Likes(x)(Sue))`, by RelPro and then PredCon (figure 3.37).
IndexedDaughter takes the whole predicate into the restrictor, as in (60).

Group A: raise the determiner phrase to the VP of the sentence. The clause goes up with it.

Group D: each clause has a phrase of its own to raise. Adjoin *the boy* inside the inner clause,
the phrase headed by *woman* inside the outer clause and the phrase headed by *doctor* to the VP of
the sentence. Each clause then translates as `λ` over a formula with a quantifier in front. Exercise (3.24)
asks for the position each pronoun has left.

## 3.3.3 Raising and relative clauses

No movement takes a phrase out of a relative clause. *\*Which problem was a student who solved
included in our survey?* (28) is ungrammatical. QR is a movement, so a quantifier inside the clause
has no scope outside it.

*A student who solved every problem was included in our survey* (29) says that some student solved
them all. It does not have the reading (30), on which each problem may have a solver of its own.

Group B: adjoin the inner phrase to the VP beside *who*, then raise the larger phrase. *any* stays in
the scope of *not*.

Group C: the first tree has the reading of the sentence. The second asks for the missing one, so
*every problem* leaves the clause and stands above *a student*. It translates with `λz.Solved(x)(z)`
where (30) has the equivalent `Solved(x)`.
