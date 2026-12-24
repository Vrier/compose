# Chapter 6 · Function Application

Meanings combine in one way: a function meets its argument. Each word
translates into the typed lambda calculus, every node carries a type, and two
composition rules do the rest.

## 6.3 Combining verbs with arguments

Two basic types: `e` for individuals, `t` for truth values. A one-place
predicate is `⟨e,t⟩`.

**FA**: a branching node whose daughters are of type `⟨a,b⟩` and `a`
denotes the result of applying the first to the second, type `b`. **NN**: a
node with a single daughter inherits that daughter's denotation.

Group A: an intransitive verb `⟨e,t⟩` meets a subject name `e` directly.

A transitive verb is `⟨e,⟨e,t⟩⟩` and takes its object first. The object
saturates the inner λ, the subject the outer one. A ditransitive verb is
`⟨e,⟨e,⟨e,t⟩⟩⟩` and peels off three arguments in turn, innermost first. With
*introduce … to* the second comes in a PP, and *to* is `λx . x`, type `⟨e,e⟩`
(Exercise 4).

Group B: every argument is a name, type `e`. Definite descriptions arrive in
chapter 8.

## 6.4 Predicative sentences

*is* and the article *a* are each `λX . X`, type `⟨⟨e,t⟩,⟨e,t⟩⟩`. They pass a
predicate up the tree untouched, so the predicate applies to the subject.

Group C: a predicate adjective composes the same way. The trees label the
predicate *a hobbit* NP, where the book has DP; the meaning is the same.

A preposition is a relation between individuals, `⟨e,⟨e,t⟩⟩`, like a transitive
verb. It combines with its complement to form a predicate, which the copula
relays to the subject.

Group D: the group B shape with the copula on top. In *proud of Sam* the adjective
is the relation, and *of* ↝ `λx . x` hands it the individual.

## 6.5 Negation

Predicate negation is `⟨⟨e,t⟩,⟨e,t⟩⟩`: `λP . λx . ¬P(x)`, the complement of the
predicate it applies to.

Group E: *doesn't* negates a verb phrase; *not* after the copula negates a
predicate nominal or a PP.

## Type mismatches

A type mismatch is a node whose daughters are "not of the right types for any
composition rule to combine them" (§7.2). Section and exercise numbers in these
notes follow the draft of 2 September 2026. With Function Application alone,
two `⟨e,t⟩` sisters are one (§6.4, Exercise 10), and so is a relation meeting a
predicate: *proud* with an *of* typed like *with* (§6.4, Exercise 12), and a
relational *'s* with a sortal noun (chapter 6 appendix, Exercise 2).

Group F: compose bottom-up. The red X marks the node where composition stops and
completes the derivation. `of_rel` is the entry Exercise 12 asks about; group D has
the *of* that composes.
