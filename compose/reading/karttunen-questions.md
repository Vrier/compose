# Karttunen 1977 · Syntax and Semantics of Questions

Companion to Lauri Karttunen, "Syntax and Semantics of Questions" (*Linguistics
and Philosophy* 1, 1977, 3–44). The paper works in the framework of Montague's
PTQ. What follows is a summary in our words, with notes on how the worksheet
renders the rules.

## 1 The proto-question

The paper reduces direct questions to indirect ones, as if *who called?* were a request to be told
who called, and asks what an indirect
question denotes. The answer is a set of propositions: those that are true and
that jointly answer the question. In Hamblin's earlier account the set held every
possible answer.

The first rule turns a sentence φ into a proto-question ?φ, whose set holds the
proposition that φ expresses, provided that it is true.

Rendering note: the rule is the silent word "?" here, `λq.λp.[p(w0) ∧ p = q]`.
It takes the intension of the sentence by IFA. The conjunct `p(w0)` is the paper's
ˇp, true at the world of evaluation.

## 2 Whether

There are two rules, for yes/no questions and for alternative questions.

In a yes/no question the set holds the proposition or its negation, whichever is
true, so it never lacks a member. In an alternative question the sentences joined by
*or* are proto-questions first, and the set holds those of the alternatives that
are true. It can have no member, one, or two.

A sentence with *or* under *whether* has both derivations. As a yes/no question it
asks whether the disjunction is true. As an alternative question it asks which of
the two is.

Nothing in the second rule says that exactly one of the alternatives is true, which
such questions seem to take for granted. The paper points this out itself.

Rendering note: the paper's yes/no rule starts from the intension of a proto-question. It
keeps the member of the set if there is one, and if there is none it gives the proposition that
the set is empty, which is the negation of the sentence. The worksheet's *whether* takes the
sentence itself and has the same result.

## 3 Wh-phrases

A wh-phrase has the category and the meaning of a noun phrase with *some*: *who* is
`λP.∃x.P(x)`, and *which girl* adds the condition that x is a girl. It is quantified
into a proto-question that has a variable in it, and the existential quantifier ends
up inside the set: `λp.∃x[p(w0) ∧ p = λw.date(w,x,m)]`. There is one member for
each person who dates Mary. Together the members say who does, though the quantifier is
existential.

For a question with two wh-phrases the rule applies twice.

Rendering note: the rule is the silent word WHQ here,
`λT.λK.λp.T(λx.K(x)(p))`. It is what the paper's rule does: the wh-phrase T
applies to the property of being an x such that p is in the question K for x. The
condition from *which girl* is evaluated at w0, outside the propositions.
Later accounts often do without a rule of this kind: the wh-phrase itself has the meaning
that the rule and the quantifier have together here.

## 4 A quantifier inside a question

In *what grade every student deserves* the noun phrase *every student* belongs to
the sentence under "?". Each proposition in the set is about all students and one
grade. Embedded under *know*, the sentence has another reading, with a grade for each
student. On the paper's account the noun phrase is then quantified in above the
verb: the rules give no way to quantify it into the question itself.

## 5 Verbs that embed questions

Question-embedding verbs form one category. The verb is a relation between an
individual and the intension of a question.

- *Know* is tied to the *know* of that-clauses by a meaning postulate. Whoever knows
  the question knows each proposition in the set, and where the set is empty knows that it
  is.
- *Tell* reduces to telling each member of the set.
- *Wonder*, *ask* and *depend on* have no such reduction.

Rendering note: the last two items of group E have the postulate for *know* as a lexical
entry. `know_that` is the relation to a proposition. For *whether John sleeps* the
second conjunct is idle, since that set always has a member.

## 6 Two questions, one inside the other

When a question with two wh-phrases is embedded in another question, a wh-phrase
can be quantified into the lower question or into the higher one. The syntax of
English puts the first wh-phrase at the front and leaves the others in place, so the
string is the same. The meanings differ in what an answer names.

## 7 Supplement: Hamblin's sets

This group is ours. Without the conjunct `p(w0)` the set of *who dates Mary*
has a proposition for every individual, true or false. The choice matters for the verbs
of section 5. What someone knows or tells is the true answers, and Karttunen's sets give
those directly. With Hamblin's sets the verb has to pick them out, and it can: the true members
of Hamblin's set are Karttunen's set. Beck & Rullmann (1999) take this as a reason to start from
Hamblin, since two people can agree on who was elected and both be wrong.

## 8 Supplement: weak and strong knowledge

This group is later work. By the postulate of section 5, to know who sleeps is to know of each
sleeper that they sleep. From *Mary knows who sleeps* and *Bill does not sleep* it does not follow
that Mary knows that Bill does not. Groenendijk & Stokhof hold that it should, and the two notions
are called weakly and strongly exhaustive.

*Which girl* has a similar gap. If Mary knows who sleeps, then by the postulate she knows which girl
sleeps, since each proposition about a sleeping girl is among those that she knows. On another
reading she also has to know which of the sleepers are girls.

Heim (1994) gets the stronger notions from Karttunen's sets. The strong answer to a question in w0 is
the proposition that its set of true answers is the one it has in w0, `λw.(H(w) = H(w0))`. A
set with one proposition for each sleeper settles who does not sleep as well. With *which girl* the
condition `girl(w,x)` is inside the proposition known, and this gives the second reading.
The weak notion is still of use. It can surprise Ann who called when those people did and she
had not expected them. That someone else did not call is no part of the surprise.

Rendering note: Heim defines the strong answer by the conjunction of the true answers. With
Karttunen's sets the conjunction is the same in two worlds if and only if the sets are.

## Credits

Karttunen, L. (1977). Syntax and semantics of questions. *Linguistics and
Philosophy* 1, 3–44. Hamblin, C. L. (1973). Questions in Montague English.
*Foundations of Language* 10, 41–53. Beck, S. & H. Rullmann (1999). A flexible approach to
exhaustivity in questions. *Natural Language Semantics* 7, 249–298. Groenendijk, J. & M. Stokhof (1982).
Semantic analysis of wh-complements. *Linguistics and Philosophy* 5, 175–233. Heim, I. (1994). Interrogative
semantics and Karttunen's semantics for *know*. *IATL* 1, 128–144. For a commentary see E. Guerzoni in McNally
& Szabó (eds.), *A Reader's Guide to Classic Papers in Formal Semantics*
(Springer, 2022), ch. 12.
