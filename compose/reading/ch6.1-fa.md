# Chapter 6 · Function Application

Each word translates into an expression of the typed lambda calculus, and every node
has a type. Two rules compose the nodes: Function Application and Non-branching Node.

**FA** (§6.2): a branching node whose daughters are of type `⟨a,b⟩` and `a`
denotes the result of applying the first to the second, type `b`. **NN** (§6.2): a
node with a single daughter inherits that daughter's denotation.

## 6.3 Combining verbs with arguments

Two basic types: `e` for individuals, `t` for truth values. A one-place
predicate is `⟨e,t⟩`.

Group A: the intransitive verb, type `⟨e,t⟩`, applies to the subject, a name of type
`e`.

A transitive verb is `⟨e,⟨e,t⟩⟩` and takes its object first. The object goes in for the
variable of the first λ and the subject for that of the second. A ditransitive verb is
`⟨e,⟨e,⟨e,t⟩⟩⟩` and takes three arguments, one at a time. With
*introduce … to* the second comes in a PP, and *to* is `λx . x`, type `⟨e,e⟩`
(Exercise 4).

Group B: every argument is a name, type `e`. Definite descriptions are in
chapter 8.

## 6.4 Predicative sentences

*is* and the article *a* are each `λX . X`, type `⟨⟨e,t⟩,⟨e,t⟩⟩`. The predicate
passes up the tree unchanged and applies to the subject.

Group C: a predicate adjective composes in the same way. The trees label the
predicate *a hobbit* NP, where the book has DP, with the same meaning.

A preposition is a relation between individuals, `⟨e,⟨e,t⟩⟩`, like a transitive
verb. With its complement it forms a predicate, which passes through the copula and
applies to the subject.

Group D: the predicate is built as in group B, and the copula applies to it. In *proud
of Sam* the adjective is the relation, and with *of* ↝ `λx . x` its PP denotes an
individual.

## 6.5 Negation

Predicate negation is `⟨⟨e,t⟩,⟨e,t⟩⟩`: `λP . λx . ¬P(x)`, the complement of the
predicate it applies to.

Group E: *doesn't* negates a verb phrase, and *not* after the copula negates a
predicate nominal or a PP.

## Type mismatches

A type mismatch is a node whose daughters are "not of the right types for any
composition rule to combine them" (§7.2). Section and exercise numbers in these
notes follow the draft of 2 September 2026. With Function Application alone,
two `⟨e,t⟩` sisters are one (§6.4, Exercise 10), and so is a relation with a predicate for its sister: *proud* with an *of* typed like *with* (§6.4, Exercise 12), and a
relational *'s* with a sortal noun (chapter 6 appendix, Exercise 2).

Group F: compose bottom-up. The red X marks the node where composition stops and
completes the derivation. `of_rel` is the entry Exercise 12 asks about; group D has
the *of* that composes.
