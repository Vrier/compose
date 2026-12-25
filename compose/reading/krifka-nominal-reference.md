# Krifka 1989 · Nominal Reference, Temporal Constitution and Quantification

Companion to Manfred Krifka, "Nominal Reference, Temporal Constitution and
Quantification in Event Semantics" (in R. Bartsch, J. van Benthem & P. van Emde Boas
(eds.), *Semantics and Contextual Expression*, Foris, 1989, 75–115). This is a summary. The worksheet on Krifka 1998 has the later version of the theory.

## 1 Nouns, numbers and measures

A count noun is a relation between things and numbers: `cow(x,2)` says that x is two cows. The
relation comes from a function NU, which gives the number of natural units of a kind in an
individual. The bare plural leaves the number open, `λx.∃n.cow(x,n)`. A mass noun is a
plain predicate, and *five ounces of gold* adds a measure to it.

Two properties of predicates matter in what follows, with ≤ for part and ⊕ for sum.

- P is **cumulative** if the sum of any two things in P is in P: *gold*, *cows*.
- P is **quantized** if nothing in P has a proper part in P: *five ounces of gold*, *two girls*.

Quantized predicates need not have atoms. *Five ounces of gold* is quantized, and gold has no
smallest parts that the grammar knows of. In this the paper departs from Link and Bach, who have
one domain with atoms for things and another without for stuff.

Rendering note: *head of* in the paper's example has the entry
`λn.λP.λx.[P(x) ∧ NU(P)(x) = n]`. The paper adds the condition that a measure
applies only to a predicate that is not yet quantized, and the worksheet leaves it out here.

## 2 Combining noun phrases and verbs

A verb is a predicate of events, and its arguments are related to the event by thematic roles.
A noun phrase is a function from event predicates to event predicates. An operator closes the
event in a declarative sentence.

Rendering note: in the paper the verb comes with its roles and with free variables for its
arguments, and the noun phrase binds the variable. The trees here have no free
variables, so the role is a head, `ag` or `pat` in the formulas, that takes the noun phrase
first. The results are the paper's. *Two girls ate seven apples* comes out with one event, two
girls and seven apples. How the apples are divided among the girls is left open, and this is
the cumulative reading.

## 3 From the object to the verb phrase

Whether a verb phrase is telic depends on its object. The paper derives this from properties of the
patient role.

- If the role is summative, the sum of two events has the sum of their patients as its
  patient. A cumulative object then gives a cumulative verb phrase: *drink wine*, *eat apples*.
- Suppose that each event has one patient, that each patient has one event, and that every part of an
  event has a part of the patient as its patient. Then a quantized object gives a quantized verb
  phrase: *drink a glass of wine*, *eat an apple*.

The roles of verbs differ in which of these properties they have. In all of them the role is
summative and an event has one patient.

- *Eat, drink, write, build*: the parts correspond in both directions, and an object
  has one event. It is used up or comes about bit by bit. The paper speaks of a gradual patient, and since Dowty
  (1991) the usual term is **incremental theme**.
- *Read*: the parts correspond, and a book can be read twice, so an object can have many events.
- *See, touch, push*: the parts do not correspond. *Push a cart* is not quantized, though
  *a cart* is.

## 4 Adverbials

*For an hour* measures the event by the time it takes. A measure is of use only for a
predicate that is not quantized, as in the nominal domain, where *five ounces of* goes with *gold*
and not with *ring*. So *drank a glass of wine for an hour* is odd.

*In an hour* says that the event falls within an hour. For a cumulative predicate this
says little: any drinking of wine has parts that fall within an hour. The paper
explains the oddity of *drank wine in an hour* pragmatically.

Rendering note: τ gives the time of an event, `hr` measures a time in hours, and `CONV` says that a
time has no gaps. The condition on *for an hour* is under ∂ here. QUA
is the predicate of event predicates that says they are quantized.

## 5 Negation

If a negated sentence were a denial that there is an event, nothing would be left for an adverbial
to modify. The paper lets it denote events as well: *John did not laugh* is true of the maximal event
of a stretch of time, the sum of all that happens then, if no part of it is a laughing by John.
Quantifiers such as *less than three girls* are treated with maximal events too, and the worksheet
does not have them.

Rendering note: negation stands above the subject in the tree. For a name the result is the same as in
the paper, where the subject is added after it.

## 6 Supplement: the object decides

This group is an addition of the worksheet's. *Two girls* is quantized and it is the subject. The adverbial is joined to
the verb phrase before the subject, so the number of girls does not affect it.

## 7 After the paper

Filip's commentary has the later history. Some of the points bear on the worksheet.

- **Count nouns that are not quantized.** A part of a sequence can be a sequence, and a part of a twig a
  twig. *Write a sequence of numbers* is telic all the same. The usual answer is
  that the context fixes what counts as one.
- **Objects such as *at least three apples*.** They are not quantized, and the verb phrase is telic. In Krifka
  (1998) the noun phrase takes scope over the adverbial.
- **Quantized objects without telicity.** *She ate the sandwich for five minutes* is possible. The
  object makes a telic reading available and does not always force one.
- **Paths.** The commentary gives *walk to the post office* as a predicate that is telic and not
  quantized. The paper of 1998 has a weaker condition for telicity: any part of an event in P
  that is in P as well begins and ends with it. The worksheet on that paper has the definition.

## Credits

Krifka, M. (1989). Nominal reference, temporal constitution and quantification in event
semantics. Dowty, D. (1991). Thematic proto-roles and argument selection. *Language* 67, 547–619. Krifka, M.
(1998). The origins of telicity. For a commentary see H. Filip in McNally & Szabó (eds.), *A Reader's Guide to Classic
Papers in Formal Semantics* (Springer, 2022), ch. 14.
