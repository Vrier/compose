# Bach 1986 · The Algebra of Events

Companion to Emmon Bach, "The Algebra of Events" (*Linguistics and Philosophy* 9, 1986,
5–16). The summary is in our words. The paper describes a structure for events and has no
compositional fragment: the trees and most entries are this worksheet's.

## 1 Things and stuff

The paper starts from a proportion: events stand to processes as things stand to stuff. It takes
over Link's structure for nouns. There are individuals, with sums, and there are portions of
matter, which are ordered by a part relation of their own. A function h gives for each
individual the matter it is made of. The matter is another individual than the thing, so a ring and
its gold can differ in age.

Rendering note: *making up* is `λy.λx.(x = h(y))`. One sign ≤ stands here for the paper's
several part relations.

## 2 A problem for h

A snowman is made of snow, and it is made of water. If h is a function, the snow is the water, and
they cannot differ in age either. The paper considers two ways out: to read *make up* as
something looser than h, so that a thing can be made of stuff that is made of other stuff,
or to deny that stuff as such has any properties.

## 3 Events

Events have sums as things do, and some events are atoms. A second function, h with the subscript e,
gives the process that an event is made of, and it respects sums and the order in time. A sentence without
tense denotes the set of eventualities it is true of. *John kiss Mary* is true of atomic events. A
conjunction or a plural subject gives plural events.

Rendering note: the function is written `he`. *And* is
`λW.λV.λe.∃e′∃e″[e = e′⊕e″ ∧ V(e′) ∧ W(e″)]`, and the silent determiner is existential. Both are
the worksheet's.

## 4 Counting and packaging

The parallel shows in what can be counted. *Three times* goes with predicates of events as
numerals go with count nouns, and *a lot* goes with processes as *much* goes with mass nouns.
There are ways across. A count noun can be used for stuff, as if put through a
grinder, and a mass noun can be used for portions or for kinds, as if packaged. A process verb in a
place for an event verb is understood as some bounded event of that process.

Rendering note: the paper has no operator for packaging. PACK is `λV.λe.V(he(e))`: an event of
sleep is one that is made of sleep.

## 5 The partitive puzzle and the progressive

If stuff is got from things by h, there is apple in the salad only if there is a whole apple that it
is part of. For apples this seems harmless. For *part of a Roman aqueduct* it is wrong, since the
aqueduct may never have been finished, and part of a paper can exist when the paper will never be. The
progressive has the same problem, known from Dowty's work as the imperfective paradox: someone
was crossing the street, and the crossing never took place.

The paper suggests that the connection is less direct, by way of kinds or properties,
and leaves the solution open.

Rendering note: the paper gives no truth conditions for the progressive. *Be -ing* here is the
operator that the parallel with *part of* leads to, and the exercise is to see what is wrong with
its result.

## Credits

Bach, E. (1986). The algebra of events. *Linguistics and Philosophy* 9, 5–16. Link, G. (1983). The
logical analysis of plurals and mass terms. Dowty, D. (1979). *Word Meaning and Montague
Grammar*. For a commentary see S. Rothstein in McNally & Szabó (eds.), *A Reader's Guide to
Classic Papers in Formal Semantics* (Springer, 2022), ch. 2.
