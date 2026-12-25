# Krifka 1998 · The Origins of Telicity

Worksheet companion to Manfred Krifka, "The Origins of Telicity" (in S.
Rothstein (ed.), *Events and Grammar*, Kluwer, 1998). The paper derives the
telic/atelic distinction from the algebra of parts: the same ⊕ and ≤ as in the
§10 worksheets, applied to objects *and* events, linked by thematic relations.

## 1 Cumulative and quantized reference

Telicity talk starts on the nominal side. With respect to a part structure,
Krifka defines (his (3), (4)):

\begin{derivation}
CUM(X) ↔ Ex,y[X(x) & X(y) & ~x=y] & Ax,y[X(x) & X(y) -> X(x ⊕ y)]
QUA(X) ↔ Ax,y[X(x) & X(y) -> ~y < x]
\end{derivation}

Krifka's own illustration (§2): "Examples of cumulative predicates are
*water* or *apples*: If x and y fall under *apples*, then the sum of x and y
falls under *apples* as well. Examples of quantized predicates are *three
liters of water* or *three apples*: If x falls under *three apples*, then it
cannot have a proper part y that also falls under *three apples*.
Cumulativity of a predicate X implies that X applies to at least two
distinct elements." For measured predicates he shows quantization follows
from the properties of extensive measure functions (his (10) and the
remainder principle). Rendering note: the worksheet writes proper part
$y < x$ as $y \leq x \wedge \neg y = x$.

\ex Apples are cumulative.
\xe

\ex Two liters of water is quantized.
\xe

## 2 Verbs carry an event argument

Following Davidson, every n-place verbal predicate translates as an (n+1)-place
relation whose last argument is an event (Krifka's (40)): $sleep(x,e)$,
$eat(x,y,e)$. Uniqueness of participants (41) keeps events tied to their
participants. In these derivations you close the event argument at the top with
Existential Closure (EC over events), the same shift as in the ch10 worksheets.

\ex Mary sleeps.
\xe

## 3 Aspectual composition

The telicity of a VP is computed from its object: *eat apples* is atelic, *eat
two apples* is telic, with one verb. Krifka defines telicity for event
predicates (his (37), using initial/final parts (36)):

\begin{derivation}
TEL(X) ↔ Ae,e'[X(e) & X(e') & e' ≤ e -> INI(e',e) & FIN(e',e)]
\end{derivation}

and shows that quantized event predicates are telic, cumulative ones
(non-contemporaneous) atelic. What transmits the object's reference type to the
event predicate is the **thematic relation** and its homomorphism properties
(his (43)–(51)): mapping to subevents MSE (46): every proper part of the apples
is eaten in a proper part of the event; mapping to subobjects MSO (49): every
proper part of the event eats a proper part of the apples; with uniqueness of
events (47) and objects (50) these make θ a one-to-one correspondence between
object parts and event parts. The conjunction (plus non-atomicity) is **strict
incrementality**, SINC (51).

If the patient relation of *eat* is strictly incremental and the object
predicate is quantized, the VP's event predicate is quantized, hence telic; if
the object is cumulative (*apples*), the VP is cumulative, hence atelic. Compare
your three formulas below; they differ only in the object conjuncts:

\pex
\a Mary eats two apples. (telic: quantized object, incremental θ)
\a John drinks two liters of water. (telic, via the measure function)
\a John pushes a cart. (atelic: θ of push is not incremental: no part of the cart is pushed in a part of the pushing; MSE/MSO fail)
\xe

The *push a cart* case is the paper's warning against reading telicity off the
object alone: the object description is quantized, but without an incremental
thematic relation nothing transmits that to the event predicate. Krifka's
counter-cases to weaker definitions, namely *see a picture*, *touch a cup*
(satisfy mapping but not uniqueness) and *make a dot* (atomic on both sides),
are what force the full SINC package.

## 4 What is simplified or omitted

The worksheet stops where the engine's comfortable expressivity stops: Krifka's
extensive measure functions appear only as the $liter(x) = two$ conjunct (his
§2.3 develops the theory: additivity, commensurability, the remainder
principle); the paths-and-movement half of the paper (*walk from the university
to the capitol*, adjacency structures, §§4–5) and the property-change cases
(*bake the lobster*, §6) are not derived; and the homomorphism properties
(43)–(51) are stated and used in these notes instead of being composed in trees:
they quantify over the thematic relation itself, one level up from what tree
composition manipulates. The definitions quoted are Krifka's own, cited by his
numbering throughout.

## 5 After the paper

Filip's commentary covers this paper with that of 1989. Verbs such as *read* have every property in SINC except uniqueness
of events, since a book can be read twice. Krifka's term for these is an **incremental** relation without the *strictly*.

The definition of telicity by initial and final parts is weaker than quantization, and it is wanted
for paths. The commentary gives *walk to the post office* as a predicate that is telic and
not quantized.

Others put a scale in the place of the parts of the object (Hay, Kennedy & Levin 1999): the
temperature rises along a scale, and nothing is used up. How the two ideas are to be joined is open.
The worksheet on Krifka (1989) has more of the discussion.

## Credits

Krifka, M. (1998). The origins of telicity. In S. Rothstein (ed.), *Events and
Grammar*, 197–235. Kluwer. The mereological machinery follows the §10 (Coppock &
Champollion ch. 10) worksheets; the event argument and EC follow ch. 11. Filip, H. (2022). On Krifka's "Nominal reference, temporal constitution
and quantification in event semantics". In L. McNally & Z. G. Szabó (eds.), *A Reader's Guide to Classic Papers in Formal Semantics*, ch. 14. Springer. Notes
text: quotes and definitions with the paper's own numbering, plus flagged
rendering notes; remaining prose is signposting.
