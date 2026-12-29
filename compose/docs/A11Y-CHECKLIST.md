# Assistive-technology checklist (S81)

A manual pass over the derive view with a screen reader. Automated testing
(axe-core, the keyboard walk, the contrast and reflow scripts) is run by hand
with `scripts/a11y-*.py`; this covers what only a person with a screen reader can
judge, which is whether the announcements make sense in sequence.

Worksheet throughout: **Quantifiers in Object Position**, code `RRJ87W`, item
*Gandalf loves every hobbit*. Allow 20 minutes per pass.

## Configurations

| # | Platform | Screen reader | Browser | Done | By | Date |
|---|----------|---------------|---------|------|----|------|
| 1 | macOS | VoiceOver | Safari | ☐ | | |
| 2 | macOS | VoiceOver | Chrome | ☐ | | |
| 3 | iOS | VoiceOver | Safari | ☐ | | |
| 4 | Windows | NVDA | Firefox | ☐ | | |
| 5 | Windows | NVDA | Chrome | ☐ | | |

Keys: VoiceOver VO = Control+Option; next item VO+→; activate VO+Space.
NVDA browse mode moves with ↓; Enter activates; Insert+Space toggles focus mode.
On iOS, swipe right for next item, double-tap to activate.

## Steps

Record what was actually heard next to each expectation. "As expected" is a
valid entry; anything else should be quoted.

| # | Action | Expected announcement | Heard |
|---|--------|----------------------|-------|
| 1 | Load `/?code=RRJ87W` | Page title "COMPOSE"; language English | |
| 2 | Reach the exercise list, open *Gandalf loves every hobbit* | The row is a button and reads the sentence | |
| 3 | Press T (or Tab to "Skip to the derivation" and press Enter) | "Derivation tree for: Gandalf loves every hobbit, group", the key hint ("Arrow keys move between nodes …"), then the first ready node | |
| 4 | Arrow up to an unresolved branch node | "Node VP. awaiting children, button, unavailable" (NVDA: "dimmed") | |
| 5 | Arrow down to a resolved leaf | "Leaf loves. denotation lambda y lambda x dot love of x and y, type e to e to t, button, unavailable" — the term as words, no glyph names | |
| 6 | Press N to reach a node that is ready | "Node DP. ready to compose, press Enter to choose a rule, button" | |
| 7 | Press Enter | The dialog is entered and named "Choose a composition rule for DP"; focus lands on the first rule | |
| 8 | Move through the rules | Each reads name, abbreviation, description | |
| 9 | Choose a rule that does not apply | The card reads "Does not apply." before its name, reports itself as disabled, and the reason is read: "Function Application combines exactly two sisters; this node has 1." | |
| 10 | Press Escape | The dialog closes and focus returns to the node it came from | |
| 11 | Re-open, choose Function Application | Focus moves to the term input, which reads its label "Enter the beta-reduced result" | |
| 12 | Type a wrong answer, press Enter | Interrupts with "Not accepted. This is not yet the formula the step gives. Check which variable each argument replaces." | |
| 13 | Type the right answer with ASCII only (`lambda Q.forall z.hobbit(z) -> Q(z)`) | Accepted, and politely announced "Correct. Node resolved by Function Application." | |
| 14 | Reach the raised DP and press R | "Choose a landing site for every hobbit. 1 site available, use the arrow keys and press Enter."; focus is on the first site | |
| 15 | Press Enter | "Raised every hobbit to S; trace t1 inserted. Focus is on the new lambda binder node, which Predicate Abstraction resolves." | |
| 16 | Confirm where focus landed | The new binder node | |
| 17 | Finish the derivation | On the last step: "Correct derivation. The meaning matches the target." | |
| 18 | Activate Undo raise | "Raise undone. The tree and the compositions you had before the raise are restored." | |
| 19 | Open Settings (the sidebar's foot; on a phone the header's cog), switch High contrast on | The switch reports its state both ways | |
| 20 | With the OS "reduce motion" setting on, repeat steps 6 to 15 | Nothing animates; no announcement is lost | |
| 21 | On a composed node press I (S151) | A dialog is announced with the rule's name; the keyboard is in it. Tab reaches its terms, the node's type and Rules; Enter on a term opens a second dialog over the first; Esc closes one at a time and the node has the keyboard again | |
| 22 | Refuse a rule, then press I on it; Tab to a word with a dotted line in a wrong answer's message and press Enter | The rule's dialog holds the reason it was refused, with its types as buttons. The word is announced as a button and opens its definition | |

## What counts as a failure

- A term or type read as glyph names, or skipped.
- An announcement that never arrives, or arrives so late it has been
  overtaken by the next one.
- Focus landing somewhere the step above does not name.
- A refusal reason reachable only by sight.
- Any step that cannot be completed without a pointer.

## Recording

Copy this table into a new dated section below per configuration, fill the
Heard column, and note the versions (macOS, iOS, Windows, NVDA, browser).
Failures become issues referencing the step number.

---

## Results
