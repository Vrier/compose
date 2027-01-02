/* ===========================================================================
   COMPOSE — the ONE canonical version string (S8/W9).
   1.6.0 (S124-S244, 2026-12-31): the stable release, and the version of the
   arXiv paper.
     Library: Coppock & Champollion on the authors' draft of September 2026, to
       chapter 13; Altshuler, Parsons & Schwarzschild for chapters 3 to 5 in the
       book's own system; six more classic papers; reading notes for every
       worksheet; 74 worksheets, 809 derivations. The site says that no author or
       publisher has endorsed the companions.
     Deriving: a card that explains what is pointed at, a word lit with its entry
       and a target with its words, raising on a phone and only to the clauses over
       a phrase, a long sentence shown whole over its tree and in the lists, a gap for each place of a
       predicate, a word with several entries, hints that fold away; LaTeX and
       x_1 are read in an answer; a formula
       equivalent to the one of a step is told so, and is right as an entry and at the end; the rules of Altshuler, Parsons & Schwarzschild
       are set out as in their tables.
     Phone: three levels (Home, a worksheet, an exercise), and arrows from one
       exercise to the next.
     Lists: textbooks and groups of exercises fold, each book has a colour, and an
       instructor may give a class one.
     Authoring: the editor laid out anew, with tabs on a phone and derivations that
       fold; a worksheet in a link; a check of the whole worksheet,
       entries brought from another one, type shifts of the author's own, traces
       with a type, notes for a class; the book bundles can be hosted as they are.
     Accounts: anyone who teaches can make an instructor account; a password
       can be changed and an account deleted; a tick belongs to its tree, and two
       browsers on one account are put together, and work that does not reach the
       account is sent again; a class can make its accounts and
       sign in at once; an address is the same with capitals or without; an account
       holds 50 versions, of a size in all.
     Site: light or dark as the device has it, a privacy page, a policy for what a
       page may load, a page for an address with nothing at it, a daily check of
       the site and its backup; a new version is shown at the next visit, an
       earlier one can be put back by hand, and the app opens from the browser's
       copy while the server restarts; one main heading on every page;
       a picture beside a link to the site; every page in the site's own type;
       the pictures and videos of the guide and Help are of this version.
     Checks: twenty-eight suites, and the site in three browser engines.
   1.5.0 (S83-S123, 2026-12-22).
     Library: a companion to Altshuler, Parsons & Schwarzschild in the book's
       own rules of translation and logic; type mismatches and sentences with
       several readings to find; 50 worksheets, 429 derivations.
     Deriving: a phone view of one node at a time with the formula's pieces to
       drag, a tree laid out from its measured width, raising with a preview,
       lexical entries the student writes, and binders, traces and quantifier
       phrases that light up together.
     Feedback: a refused answer says what is wrong with it, a node no rule
       composes says so, and one that needs a raise or a shift points to it. A
       shown answer solves nothing.
     Authoring: an editor that keeps the whole file, draws the tree, finds the
       meanings a tree can have and says what is wrong.
     Files: the Lambda Calculator's exercise files open and run.
     Checks: composition rules against Linglib's Lean definitions; sixteen
       suites, and the site in the engines of Chrome, Firefox and Safari.
     Site: feedback from anyone, a class code kept through sign-up, offline
       use from the first visit.
   1.4.0 (S81, 2026-11-03): WCAG 2.2 AA pass over the derive view.
     a11y-1 Quantifier Raising without a pointer: a Raise entry in the chooser
       and R on a focused node open a landing-site list driven by the arrow
       keys and Enter; the result is announced and focus moves to the new
       binder. The drag handle leaves the node box (it was a button nested in
       a role="button") and is sized to render at 24px at any tree zoom.
     a11y-2 Contrast: zero axe colour-contrast violations in all five audited
       states, and every measured derive-view style clears 4.5:1 in all four
       reachable palettes. The dark palettes had never been given the soft
       tokens, so a resolved node's denotation sat at 1.06:1. New
       high-contrast theme in Display, following prefers-contrast.
     a11y-3 Reduced motion: every transition and animation is cut to an
       instant under prefers-reduced-motion, inline node and edge fades
       included; 0 elements still animating under the setting.
     a11y-4 The rule chooser is a named, non-modal dialog that takes focus and
       closes on Escape; a refused rule is marked aria-disabled and describes
       itself with its reason, so the cross and the red are not the only
       carriers of the refusal.
     a11y-5 Spoken forms: compose/speech.js renders a term and a type as a
       sentence ("lambda x dot love of x and y", "type e to e to t") for the
       label of every denotation and type chip, which carry role="img".
     a11y-6 Feedback announcements: a refusal goes to role="alert", everything
       else to role="status", both regions always present, and the completion
       and hint messages are announced too.
     a11y-7 ASCII aliases: bare lambda, forall, exists and iota, and a spaced
       pipe for disjunction, are accepted in the term input and shown under
       each palette symbol. Fixes a live bug: <-> never became the
       biconditional, because -> was substituted first.
     a11y-8 A node that cannot be clicked is role="group" rather than a bare
       div carrying aria-label: zero aria-prohibited-attr results.
     a11y-9 Zoom and reflow: no page-level horizontal scrolling and nothing
       clipped in the four derive states at 320px or at 200% zoom.
     a11y-10 /accessibility, linked from Guide & help: conformance target,
       what is tested with which tools and when, known gaps, and a contact.
     a11y-11 compose/docs/A11Y-CHECKLIST.md: a 20-step manual screen-reader
       pass for VoiceOver and NVDA, expected announcements against heard.
   1.3.0 (S55, 2026-08-01): responsive layout overhaul — a new tablet
   breakpoint (760–1180) with an adaptive-drawer layout (full-width stage +
   slim app-bar + slide-over nav/reference drawers), plus a holistic phone
   rework (bottom-tab bar de-cluttered, no duplicate Derive control).
   1.2.0 (S44): full consolidation — the root app loads the curated library
   on demand; /cc /hk /papers /editor are redirect stubs into the app.
   Loaded first in every page's script chain; required by the build scripts
   and (via the vendored copy) by the PocketBase serving hooks. Bump here, in
   package.json and in CITATION.cff (test/schema-check.mjs compares them).
   =========================================================================== */
const COMPOSE_VERSION = '1.6.0';
const COMPOSE_DATE = '2026';
if (typeof window !== 'undefined') { window.COMPOSE_VERSION = COMPOSE_VERSION; window.COMPOSE_DATE = COMPOSE_DATE; }
if (typeof module !== 'undefined' && module.exports) module.exports = { COMPOSE_VERSION, COMPOSE_DATE };
