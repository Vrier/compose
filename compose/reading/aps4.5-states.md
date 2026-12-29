# Chapter 4 · States

An event happens, and a state holds of something. The section gives states their own role heads and the
translation used for verbs, adjectives and prepositional phrases that describe them.

## 4.5 Stative predicates

A *stative* verb describes a state: *own*, *know*, *like*. Adjectives and prepositional phrases do too.
Statives and eventives differ in five ways (table 4.2). Two of them return in chapter 5: a stative
is odd in the progressive, *#Akna is owning a bike*, and in the simple present it describes what holds at
the time of utterance.

An agent acts and a patient has something done to it, and neither fits the owner of a bike. Two new role
heads take their place.

- *Hold*: `Hold(Natchaya)` is true of the states that hold of Natchaya.
- *Theme*: `Theme(Fido)` is true of the states whose theme is Fido.

*Natchaya is nervous* ↝ `[∃s: State(s)]((Hold(Natchaya) ⊓ Nervous)(s))` (47).

Engine note: EvExist (24) has `Event`, and the translations (47) to (49) have `State`. In this worksheet the
rule writes `State` for the index *s*.

Group A: the copula is left out of the tree. Merge at ΘP, PredCon at VP, EvExist at EP.

Group B: the object stands beside *Theme*, and PredCon joins it to the verb first.

## 4.6 States of events

A noun can describe events. *closing* ↝ `Closing`, and *of UCLA* and *by Nixon* add its participants
(figure 4.18). Exercise (4.17) uses such nouns to speak of an event in progress and of an event completed,
which is how chapter 5 analyses *be* and *have*.

The event is then what the state holds of. In `Hold(x)` the variable *x* stands for an event.

Group C: raise *the closing of UCLA by Nixon* to EP. In the second sentence nothing is raised. The pronoun
*it* translates as `x`, free, and the context lexicon gives its value (§3.7.2).
