# Chapter 6 · Writing lexical entries

Here some of the entries are left to write. An entry has to give the right truth
conditions by Function Application, from the tree as it stands.

## 6.3 Combining verbs with arguments

A transitive verb is `⟨e,⟨e,t⟩⟩` and takes the noun phrase next to it first: *loves* ↝
`λy . λx . love(x,y)`. In `love(x,y)` the first place is the one who loves.

**The passive** (Exercise 5). *is liked by* counts as one word, of the same type as
*likes*. The book requires that with this entry *Blake is liked by Casey* is true only if
Casey likes Blake.

Group A: the active is given for comparison. In the passive the noun phrase after the verb is
the first argument, and it names the one who loves.

**Reflexive morphemes** (Exercise 6, due to Maribel Romero). Some languages have a
morpheme on the verb stem that "reduces its arity by one". It takes the verb and returns a
function with one argument fewer, which fills two places with the same individual.

A ditransitive verb is `⟨e,⟨e,⟨e,t⟩⟩⟩`: *introduce* ↝ `λy . λz . λx . introduce(x,y,z)`,
where `x` introduces `y` to `z`.

Group B: SELF1 is for a transitive verb. SELF2 and SELF3 are for a ditransitive one, and
differ in which place is filled twice. The entry has to work for any
names, so it has variables only.

Engine note: `R` and `S` are the variables for the two types of verb. An entry is right
when it is equivalent to the key.
