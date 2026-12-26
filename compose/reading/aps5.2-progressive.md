# Chapter 5 · The progressive

*Henry opened the bottle* and *Henry was opening the bottle* both speak of an opening by Henry. The second
describes a state that the opening is in.

## 5.2.1 The meaning of the progressive

A progressive behaves as a stative. It does not move a narrative forward, it is good in the present tense for
what is happening now, and it is odd in *what X did was …*, (36) to (41).

An event is in an *in-progress state* from its beginning until it stops. *Henry was opening the bottle* (43)
then has the paraphrase (46), with an event of opening *e* and a past in-progress state that *e* was in.

**InProgress** (50): `InProgress(e)(s)` is true if *s* is a state that *e* is in when it is in progress.

## 5.2.2 Translating progressive *be*

$\text{be}_{[\text{PROG}]}$ ⇝ `InProgress` (55), and *falling* ⇝ `Fall`. The meaning of *-ing* is part of
`InProgress`.

*be* heads a VP inside an event phrase indexed *s*, and its complement is the event phrase of the main verb,
indexed *e* (figure 5.11). Two raisings give the LF.

- The phrase indexed *s* is adjoined to TP. Its copy stands beside the tense, as `Pres(s)`.
- The phrase indexed *e* is adjoined above it. Its copy stands beside *be*, as `InProgress(e)`.

*Jack is falling* ⇝ `[∃e: (Patient(Jack) ⊓ Fall)(e)]([∃s: InProgress(e)(s)](Pres(s)))` (52).

Group A: raise the outer phrase first, then the inner one out of it.

Group B: the determiner phrase is inside the phrase indexed *e* and is raised last. Each phrase ends above the
one that holds its copy.

Group C: the clause has two VPs. *on Thursday* in the higher one is a predicate of the state, and in the lower
one a predicate of the dancing. The sentences are those of exercise (5.24), in §5.3.1.

Group D: *own* is stative, so the inner phrase is indexed *s* and the outer one *s'*. The grammar gives the
sentence a translation, and exercise (5.17) asks whether what it says explains the `#`.

## 5.2.3 Aspectual classes

*Jack was writing a letter* does not entail *Jack wrote a letter*. *Jill was playing volleyball* entails *Jill
played volleyball*. Writing a letter is an *accomplishment*, with a culmination, and playing volleyball an
*activity*, without one. The book explains the difference by the nature of the events: a stretch of volleyball is
made of smaller ones.
