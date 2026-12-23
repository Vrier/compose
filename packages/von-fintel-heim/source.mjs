/* The worksheets of the companion to von Fintel & Heim, Intensional Semantics
   (S148). `npm run bundle:vfh` writes them out as a bundle.

   Each derivation has the structure, the lexical entry and the rules of a place
   in the notes, which its title names: (16c) is example 16c of the chapter, and
   Ex. 4.2 an exercise. The sentences and the instructions are written for this
   package. The notes ask for credit, for no commercial use and to be told of
   their use; see README.md here before any of their own wording is added. */

const FA = { functionApplication: true, nonBranchingNodes: true };
const IFA = { ...FA, intensionalFunctionApplication: true };
const names = { Nora: 'nora', Idris: 'idris', Petra: 'petra', Tomas: 'tomas', Greta: 'greta', Rosa: 'rosa' };
const E = 'nora idris petra tomas greta rosa hill_house';
const VARS = { e: 'x y z', s: "w w' w'' w'''", st: 'p q r', et: 'P Q X Y' };
const W0 = { constants: { e: E, s: 'w0' } };

// entries: 'word word2': 'denotation'; a leading ! leaves the entry to the student
const lexicon = (o) => Object.entries(o).map(([k, d]) => { const mine = k[0] === '!'; return Object.assign({ words: (mine ? k.slice(1) : k).split(' ') }, { denotation: d }, mine ? { studentWrites: true } : {}); });
const sheet = (id, title, subtitle, o) => ({
  compose: 1, id, title, subtitle, notation: 'hk',
  domain: { multiLetterNames: true, constants: { ...(o.overt ? { e: E } : W0.constants), ...(o.constants || {}) }, variables: { ...VARS, ...(o.overt ? { s: VARS.s + ' w0' } : {}), ...(o.variables || {}) } },
  lexicon: lexicon(o.lexicon),
  rules: { composition: o.rules, ...(o.qr ? { quantifierRaising: true } : {}) },
  exercises: o.groups.map(([gid, gtitle, instructions, items], i) => ({ id: gid, title: 'ABCDEFGH'[i] + '. ' + gtitle, instructions,
    derivations: items.map(([iid, sentence, tree, targets, more]) => ({ id: iid, sentence, tree, targets: [].concat(targets), ...(more || {}) })) })),
  meta: { source: 'after von Fintel & Heim, Intensional Semantics (MIT lecture notes, 1997-2023), ' + o.source, tags: ['intensional-semantics'] },
});

/* ---- shared entries ------------------------------------------------------- */
const DET = { a: 'LX.LY.Ex[X(x) & Y(x)]', every: 'LX.LY.Ax[X(x) -> Y(x)]', the: 'LX.Ix.X(x)', no: 'LX.LY.~Ex[X(x) & Y(x)]' };
const only = (o, ks) => Object.fromEntries(ks.split(' ').map((k) => [k, o[k]]));
const nm = (ks) => only(names, ks), det = (ks) => only(DET, ks);
const pred = (...ws) => Object.fromEntries(ws.map((w) => { const [word, c] = w.split(':'); return [word, 'Lx.' + (c || word) + '(w0,x)']; }));
const tv = (...ws) => Object.fromEntries(ws.map((w) => { const [word, c] = w.split(':'); return [word, 'Ly.Lx.' + (c || word) + '(w0,x,y)']; }));
const BELIEVE = "Lp.Lx.Aw'[dox(w0,x,w') -> p(w')]", WANT = "Lp.Lx.Aw'[des(w0,x,w') -> p(w')]";

export const SHEETS = [];
const add = (...a) => SHEETS.push(sheet(...a));

/* ==== Chapter 1 ============================================================ */
add('vfh1-intensions', 'Worlds, Intensions and a First Operator (§1.2–1.3)', 'Extensions at a world, and an operator that takes an intension', {
  source: '§1.2-1.3', rules: { ...IFA, predicateModification: true },
  lexicon: { ...nm('Nora Idris'), 'Hill-House': 'hill_house', ...det('a every the'), is: 'LX.X', ...pred('patient', 'quick', 'gardener'), 'lives-at': 'Ly.Lx.live_at(w0,x,y)',
    and: 'Lu.Lv.[v & u]', 'and-int': 'Lp.Lq.[q(w0) & p(w0)]',
    'in-the-novel-1': "Lp.p(Iw'.told(w'))", 'in-the-novel-2': "Lp.p(Iw'.told(w0,w'))", 'in-the-novel': "Lp.Aw'[told(w0,w') -> p(w')]" },
  variables: { t: 'u v' },
  groups: [
    ['extensions', 'Extensions at a world (§1.2.1)', 'Every predicate is evaluated at the world w. Determiners, names and “and” have entries in which w does not occur. Compose by Function Application and Predicate Modification.', [
      ['ex13', 'A patient gardener lives at Hill House. (Ex. 1.3)', '[.S [.DP a [.NP patient gardener ] ] [.VP lives-at Hill-House ] ]', 'Ex[patient(w0,x) & gardener(w0,x) & live_at(w0,x,hill_house)]'],
      ['the', 'The gardener is patient.', '[.S [.DP the gardener ] [.VP is patient ] ]', 'patient(w0,Ix.gardener(w0,x))'],
      ['every', 'Every gardener is quick.', '[.S [.DP every gardener ] [.VP is quick ] ]', 'Ax[gardener(w0,x) -> quick(w0,x)]'],
    ]],
    ['operator', 'Intensional Function Application (§1.2.2, §1.3.2–1.3.3)', 'The operator takes a proposition, of type ⟨s,t⟩, and its sister is of type t. Intensional Function Application gives it the sister’s intension. The three entries are the three stages of the analysis: one world described by the novel, the world it describes as it is written in w, and all the worlds compatible with it in w.', [
      ['ex15', 'In the world of the novel, a patient gardener lives at Hill House. (Ex. 1.5: one world)', '[.S in-the-novel-1 [.S [.DP a [.NP patient gardener ] ] [.VP lives-at Hill-House ] ] ]', "Ex[patient(Iw'.told(w'),x) & gardener(Iw'.told(w'),x) & live_at(Iw'.told(w'),x,hill_house)]"],
      ['contingent', 'In the world of the novel, Nora is quick. (§1.3.2: tied to w)', '[.S in-the-novel-2 [.S Nora [.VP is quick ] ] ]', "quick(Iw'.told(w0,w'),nora)"],
      ['compatible', 'In the world of the novel, a patient gardener lives at Hill House. (§1.3.3: all compatible worlds)', '[.S in-the-novel [.S [.DP a [.NP patient gardener ] ] [.VP lives-at Hill-House ] ] ]', "Aw'[told(w0,w') -> Ex[patient(w',x) & gardener(w',x) & live_at(w',x,hill_house)]]"],
    ]],
    ['and', 'Two entries for “and” (§1.3.1)', 'The first tree has the extensional “and”, of type ⟨t,⟨t,t⟩⟩, and the second one that takes the intensions of both conjuncts. Compare the results.', [
      ['ext', 'In the world of the novel, Nora is quick and Idris is patient. (Ex. 1.8, extensional)', '[.S in-the-novel [.S [.S Nora [.VP is quick ] ] [.ConjP and [.S Idris [.VP is patient ] ] ] ] ]', "Aw'[told(w0,w') -> [quick(w',nora) & patient(w',idris)]]"],
      ['int', 'In the world of the novel, Nora is quick and Idris is patient. (Ex. 1.8, intensional)', '[.S in-the-novel [.S [.S Nora [.VP is quick ] ] [.ConjP and-int [.S Idris [.VP is patient ] ] ] ] ]', "Aw'[told(w0,w') -> [quick(w',nora) & patient(w',idris)]]"],
    ]],
  ],
});

/* ==== Chapter 2 ============================================================ */
add('vfh2.1-attitudes', 'Attitudes (§2.1)', 'Belief as quantification over the worlds compatible with what someone believes', {
  source: '§2.1', rules: IFA,
  lexicon: { ...nm('Nora Idris Petra Rosa'), is: 'LX.X', a: 'LX.X', that: 'Lt.t', ...pred('forger', 'courier'), 'is-from-Cork': 'Lx.from_cork(w0,x)', believes: BELIEVE,
    'believes-1': "Lp.Lx.(p = Lw'.dox(w0,x,w'))", 'believes-2': "Lp.Lx.Ew'[dox(w0,x,w') & p(w')]",
    alleged: "LR.Lx.Ey.Aw'[allege(w0,y,w') -> R(w')(x)]", alleges: "Lp.Lx.Aw'[allege(w0,x,w') -> p(w')]" },
  variables: { '<s,et>': 'R', t: 't' },
  groups: [
    ['believe', 'Hintikka’s entry (§2.1.1)', 'The verb takes the intension of its complement. dox(w,x,w′) holds of the worlds w′ compatible with what x believes in w.', [
      ['spy', 'Nora believes that Rosa is a courier. (5)', '[.S Nora [.VP believes [.CP that [.S Rosa [.VP is [.DP a courier ] ] ] ] ] ]', "Aw'[dox(w0,nora,w') -> courier(w',rosa)]"],
    ]],
    ['attempts', 'Two entries that fail (Ex. 2.1)', 'The first entry identifies the proposition with the set of belief worlds. The second asks for one belief world in which it is true. Derive what each predicts, then describe a situation in which the prediction and the sentence come apart.', [
      ['identity', 'Nora believes Rosa is a courier. (attempt 1)', '[.S Nora [.VP believes-1 [.S Rosa [.VP is [.DP a courier ] ] ] ] ]', "(Lw'.courier(w',rosa)) = (Lw'.dox(w0,nora,w'))"],
      ['overlap', 'Nora believes Rosa is a courier. (attempt 2)', '[.S Nora [.VP believes-2 [.S Rosa [.VP is [.DP a courier ] ] ] ] ]', "Ew'[dox(w0,nora,w') & courier(w',rosa)]"],
    ]],
    ['alleged', 'An intensional adjective (Ex. 2.3)', 'The adjective takes the intension of its noun, of type ⟨s,⟨e,t⟩⟩. The entry given here is one answer to the exercise: someone alleges it. The second sentence has the verb.', [
      ['adj', 'Rosa is an alleged forger.', '[.S Rosa [.VP is [.DP a [.NP alleged forger ] ] ] ]', "Ey.Aw'[allege(w0,y,w') -> forger(w',rosa)]"],
      ['verb', 'Petra alleges that Rosa is a forger.', '[.S Petra [.VP alleges [.CP that [.S Rosa [.VP is [.DP a forger ] ] ] ] ] ]', "Aw'[allege(w0,petra,w') -> forger(w',rosa)]"],
    ]],
    ['iterated', 'Iterated attitudes (Ex. 2.4)', 'The lower belief is ascribed in the worlds of the higher one, so its own belief worlds are those of the subject in w′.', [
      ['ex24', 'Nora believes that Idris believes that Petra is from Cork.', '[.S Nora [.VP believes [.CP that [.S Idris [.VP believes [.CP that [.S Petra is-from-Cork ] ] ] ] ] ] ]', "Aw'[dox(w0,nora,w') -> Aw''[dox(w',idris,w'') -> from_cork(w'',petra)]]"],
    ]],
  ],
});

add('vfh2.2-conditionals', 'Conditionals (§2.2)', 'A first entry for “if”, with the relevant worlds fixed by the entry and then by a silent variable', {
  source: '§2.2', rules: IFA,
  lexicon: { ...nm('Nora'), 'the-river-floods': 'flood(w0)', 'the-bridge-closes': 'close(w0)', believes: BELIEVE, that: 'Lt.t',
    'if-1': "Lp.Lq.Aw'[[p(w') & like(w0,w')] -> q(w')]", if: "LR.Lp.Lq.Aw'[[R(w0)(w') & p(w')] -> q(w')]", 'if-c': "Lr.Lp.Lq.Aw'[[r(w') & p(w')] -> q(w')]", f3: 'f3', c4: 'c4' },
  variables: { '<s,st>': 'R f3', st: 'p q r c4', t: 't' },
  groups: [
    ['draft', 'First draft', 'The entry names the relation itself: like(w,w′) holds when w′ is relevantly like w.', [
      ['strict', 'If the river floods, the bridge closes.', '[.S [.CP if-1 the-river-floods ] the-bridge-closes ]', "Aw'[[flood(w') & like(w0,w')] -> close(w')]"],
    ]],
    ['flavour', 'A flavour variable', 'The variable f₃, of type ⟨s,⟨s,t⟩⟩, is a free pronoun whose value the context gives. It is the first argument of “if”.', [
      ['f', 'If the river floods, the bridge closes.', '[.S [.CP [.C if f3 ] the-river-floods ] the-bridge-closes ]', "Aw'[[f3(w0)(w') & flood(w')] -> close(w')]"],
      ['ex25', 'Nora believes that if the river floods, the bridge closes. (Ex. 2.5)', '[.S Nora [.VP believes [.CP that [.S [.CP [.C if f3 ] the-river-floods ] the-bridge-closes ] ] ] ]', "Aw'[dox(w0,nora,w') -> Aw''[[f3(w')(w'') & flood(w'')] -> close(w'')]]"],
    ]],
    ['set', 'A set of worlds in its place (Ex. 2.6)', 'Here the silent variable c₄ is of type ⟨s,t⟩, a set of worlds. Compare the second result with the last one above: look for the world the restriction depends on.', [
      ['simple', 'If the river floods, the bridge closes.', '[.S [.CP [.C if-c c4 ] the-river-floods ] the-bridge-closes ]', "Aw'[[c4(w') & flood(w')] -> close(w')]"],
      ['embedded', 'Nora believes that if the river floods, the bridge closes.', '[.S Nora [.VP believes [.CP that [.S [.CP [.C if-c c4 ] the-river-floods ] the-bridge-closes ] ] ] ]', "Aw'[dox(w0,nora,w') -> Aw''[[c4(w'') & flood(w'')] -> close(w'')]]"],
    ]],
  ],
});

add('vfh2.3-modals', 'Modals (§2.3)', 'Quantifiers over worlds, and a silent variable for the flavour', {
  source: '§2.3', rules: { ...IFA, predicateAbstraction: true },
  lexicon: { ...nm('Nora Idris'), ...pred('smart', 'stay', 'wait'), 'be-quiet': 'Lx.quiet(w0,x)', be: 'LX.X', not: 'Lt.~t',
    'must-0': "Lp.Aw'.p(w')", 'may-0': "Lp.Ew'.p(w')", 'may-ev': "Lp.Ew'[evid(w0,w') & p(w')]", 'must-ev': "Lp.Aw'[evid(w0,w') -> p(w')]", 'have-to-rule': "Lp.Aw'[rules(w0,w') -> p(w')]",
    must: "LR.Lq.Aw'[R(w0)(w') -> q(w')]", may: "LR.Lq.Ew'[R(w0)(w') & q(w')]", 'have-to': "LR.Lq.Aw'[R(w0)(w') -> q(w')]", might: "LR.Lq.Ew'[R(w0)(w') & q(w')]", f1: 'f1', f2: 'f2', f17: 'f17' },
  variables: { '<s,st>': 'R f1 f2 f17', t: 't' },
  groups: [
    ['syntax', 'Raised and reconstructed subjects (§2.3.1)', 'In the first tree the subject has raised over the modal and left a trace. In the second it is in its lower position. For a name the two come to the same thing.', [
      ['raised', 'Nora may be smart. (raised subject)', '[.S Nora [.LP 1 [.S may-0 [.S t_1 [.VP be smart ] ] ] ] ]', "Ew'.smart(w',nora)"],
      ['low', 'Nora may be smart. (reconstructed subject)', '[.S may-0 [.S Nora [.VP be smart ] ] ]', "Ew'.smart(w',nora)"],
    ]],
    ['duals', '“must” and “may” with negation (§2.3.2)', 'The entries quantify over all worlds. “must” with a clause is equivalent to “not may not” with it: derive both and compare them by the duality of ∀ and ∃.', [
      ['must', 'Nora must stay.', '[.S must-0 [.S Nora stay ] ]', "Aw'.stay(w',nora)"],
      ['notmaynot', 'It is not the case that Nora may not stay.', '[.S not [.S may-0 [.S not [.S Nora stay ] ] ] ]', "~Ew'.~stay(w',nora)"],
      ['may', 'Nora may stay.', '[.S may-0 [.S Nora stay ] ]', "Ew'.stay(w',nora)"],
      ['notmustnot', 'It is not the case that Nora must not stay.', '[.S not [.S must-0 [.S not [.S Nora stay ] ] ] ]', "~Aw'.~stay(w',nora)"],
    ]],
    ['contingent', 'Evidence and rules (§2.3.3)', 'Each entry now mentions w: the worlds compatible with the evidence in w, or with the rules in w.', [
      ['evidence', 'Idris may stay. (given the evidence)', '[.S may-ev [.S Idris stay ] ]', "Ew'[evid(w0,w') & stay(w',idris)]"],
      ['must-evidence', 'Idris must stay. (given the evidence)', '[.S must-ev [.S Idris stay ] ]', "Aw'[evid(w0,w') -> stay(w',idris)]"],
      ['rules', 'Idris has to be quiet. (given the rules)', '[.S have-to-rule [.S Idris be-quiet ] ]', "Aw'[rules(w0,w') -> quiet(w',idris)]"],
    ]],
    ['flavour', 'The flavour as an argument (§2.3.5)', 'The modal takes a silent variable of type ⟨s,⟨s,t⟩⟩ and then the proposition. The context assigns the variable its value, such as the rules in force in each world.', [
      ['ex27', 'Idris must be quiet. (Ex. 2.7)', '[.S [.M must f17 ] [.S Idris be-quiet ] ]', "Aw'[f17(w0)(w') -> quiet(w',idris)]"],
      ['may', 'Idris may be quiet.', '[.S [.M may f17 ] [.S Idris be-quiet ] ]', "Ew'[f17(w0)(w') & quiet(w',idris)]"],
      ['ex213', 'Nora might have to wait. (Ex. 2.13)', '[.S [.M might f1 ] [.S [.M have-to f2 ] [.S Nora wait ] ] ]', "Ew'[f1(w0)(w') & Aw''[f2(w')(w'') -> wait(w'',nora)]]"],
    ]],
  ],
});

add('vfh2.4-backgrounds', 'Conversational Backgrounds (§2.4.2)', 'Modals restricted by a set of propositions', {
  source: '§2.4.2', rules: IFA,
  lexicon: { ...nm('Idris'), ...pred('win'), 'must-K': "LM.Lp.Aw'[Aq[M(w0)(q) -> q(w')] -> p(w')]", must: "LR.Lp.Aw'[R(w0)(w') -> p(w')]", ACC: "LM.Lw.Lw'.Ap[M(w)(p) -> p(w')]", m1: 'm1' },
  variables: { '<s,<st,t>>': 'M m1', '<s,st>': 'R' },
  groups: [
    ['premises', 'A set of propositions', 'The variable m₁ assigns to each world a set of propositions, such as what is known there. “must-K” quantifies over the worlds in which all of them are true.', [
      ['kratzer', 'Idris must win. (in view of what is known)', '[.S [.M must-K m1 ] [.S Idris win ] ]', "Aw'[Aq[m1(w0)(q) -> q(w')] -> win(w',idris)]"],
    ]],
    ['corresponding', 'The corresponding accessibility relation (57)', 'ACC turns a conversational background into the relation it corresponds to, for the “must” that takes a relation. Compare the result with the one above.', [
      ['acc', 'Idris must win. (by the relation)', '[.S [.M must [.F ACC m1 ] ] [.S Idris win ] ]', "Aw'[Ap[m1(w0)(p) -> p(w')] -> win(w',idris)]"],
    ]],
  ],
});

/* ==== Chapter 3 ============================================================ */
add('vfh3.1-if-and-modals', 'Conditionals with Modals: The Problem (§3.1.1–3.1.2)', '“if” as an operator of its own beside a modal', {
  source: '§3.1.1-3.1.2', rules: IFA,
  lexicon: { ...nm('Idris'), 'we-are-on-the-coast-road': 'coast_road(w0)', 'we-are-in-Arran': 'arran(w0)', ...pred('broke'), be: 'LX.X', 'pay-the-toll': 'Lx.pay(w0,x)',
    if: "LR.Lp.Lq.Aw'[[R(w0)(w') & p(w')] -> q(w')]", 'have-to': "LR.Lq.Aw'[R(w0)(w') -> q(w')]", must: "LR.Lq.Aw'[R(w0)(w') -> q(w')]", might: "LR.Lq.Ew'[R(w0)(w') & q(w')]", f1: 'f1', f2: 'f2' },
  variables: { '<s,st>': 'R f1 f2' },
  groups: [
    ['antecedent', 'A modal in the antecedent (§3.1.1)', 'The conditional leads to worlds in which the modal claim holds. The modal’s own worlds are those f₂ gives for each of them.', [
      ['pay', 'If Idris has to pay the toll, he is broke. (2)', '[.S [.CP [.C if f1 ] [.S [.M have-to f2 ] [.S Idris pay-the-toll ] ] ] [.S Idris [.VP be broke ] ] ]', "Aw'[[f1(w0)(w') & Aw''[f2(w')(w'') -> pay(w'',idris)]] -> broke(w',idris)]"],
    ]],
    ['consequent', 'A modal in the consequent (§3.1.2)', 'Take f₁ and f₂ to give the worlds compatible with the travellers’ evidence. In each result the antecedent restricts w′, and the modal quantifies over the worlds f₂ gives for w′, whether or not the antecedent is true in them.', [
      ['bare', 'If we are on the coast road, we are in Arran. (8)', '[.S [.CP [.C if f1 ] we-are-on-the-coast-road ] we-are-in-Arran ]', "Aw'[[f1(w0)(w') & coast_road(w')] -> arran(w')]"],
      ['might', 'If we are on the coast road, we might be in Arran. (9a)', '[.S [.CP [.C if f1 ] we-are-on-the-coast-road ] [.S [.M might f2 ] we-are-in-Arran ] ]', "Aw'[[f1(w0)(w') & coast_road(w')] -> Ew''[f2(w')(w'') & arran(w'')]]"],
      ['must', 'If we are on the coast road, we must be in Arran. (9c)', '[.S [.CP [.C if f1 ] we-are-on-the-coast-road ] [.S [.M must f2 ] we-are-in-Arran ] ]', "Aw'[[f1(w0)(w') & coast_road(w')] -> Aw''[f2(w')(w'') -> arran(w'')]]"],
      ['wide', 'If we are on the coast road, we must be in Arran. (the modal over the conditional)', '[.S [.M must f2 ] [.S [.CP [.C if f1 ] we-are-on-the-coast-road ] we-are-in-Arran ] ]', "Aw'[f2(w0)(w') -> Aw''[[f1(w')(w'') & coast_road(w'')] -> arran(w'')]]"],
    ]],
  ],
});

add('vfh3.2-restrictors', 'If-Clauses as Restrictors (§3.1.3)', 'The entry for “if” is for you to write', {
  source: '§3.1.3', rules: IFA,
  lexicon: { 'we-are-on-the-coast-road': 'coast_road(w0)', 'we-are-in-Arran': 'arran(w0)', 'we-are-near-the-pier': 'pier(w0)', 'Nora-left-early': 'leave_early(w0,nora)', 'Nora-caught-the-ferry': 'catch_ferry(w0,nora)', and: 'Lu.Lv.[v & u]',
    '!if': "Lp.LR.Lw.Lw'.[R(w)(w') & p(w')]", must: "LR.Lq.Aw'[R(w0)(w') -> q(w')]", might: "LR.Lq.Ew'[R(w0)(w') & q(w')]", NEC: "LR.Lq.Aw'[R(w0)(w') -> q(w')]", f3: 'f3' },
  variables: { '<s,st>': 'R f3', t: 'u v' },
  groups: [
    ['restrict', 'The if-clause beside the flavour variable (Ex. 3.1)', '“if” takes the antecedent, a proposition of type ⟨s,t⟩, and then the relation f₃, of type ⟨s,⟨s,t⟩⟩. It gives back a relation: a world w′ stands in it to w when f₃ relates w to w′ and the antecedent is true in w′. Write the entry, then compose.', [
      ['must', 'If we are on the coast road, we must be in Arran. (17)', '[.S [.M must [.F f3 [.CP if we-are-on-the-coast-road ] ] ] we-are-in-Arran ]', "Aw'[[f3(w0)(w') & coast_road(w')] -> arran(w')]"],
      ['might', 'If we are on the coast road, we might be in Arran. (9a)', '[.S [.M might [.F f3 [.CP if we-are-on-the-coast-road ] ] ] we-are-in-Arran ]', "Ew'[[f3(w0)(w') & coast_road(w')] & arran(w')]"],
    ]],
    ['covert', 'A silent necessity operator', 'A conditional with no modal has the silent operator NEC, with the meaning of “must”.', [
      ['bare', 'If Nora left early, she caught the ferry.', '[.S [.M NEC [.F f3 [.CP if Nora-left-early ] ] ] Nora-caught-the-ferry ]', "Aw'[[f3(w0)(w') & leave_early(w',nora)] -> catch_ferry(w',nora)]"],
    ]],
    ['two', 'Two modals in the consequent (Ex. 3.2)', 'On this structure, one answer to the exercise, each modal has the if-clause as its restrictor.', [
      ['both', 'If we are on the coast road, we must be in Arran and might be near the pier. (15)', '[.S [.S [.M must [.F f3 [.CP if we-are-on-the-coast-road ] ] ] we-are-in-Arran ] [.ConjP and [.S [.M might [.F f3 [.CP if we-are-on-the-coast-road ] ] ] we-are-near-the-pier ] ] ]', "Aw'[[f3(w0)(w') & coast_road(w')] -> arran(w')] & Ew'[[f3(w0)(w') & coast_road(w')] & pier(w')]"],
    ]],
  ],
});

add('vfh3.3-ordering', 'Ordering (§3.2–3.3)', 'Modals with a modal base and an ordering source', {
  source: '§3.2-3.3', rules: IFA,
  constants: { '<<s,st>,<st,st>>': 'best', '<<st,t>,<st,st>>': 'opt' },
  lexicon: { ...nm('Nora Idris'), ...pred('leave'), 'pay-a-fine': 'Lx.pay_fine(w0,x)', 'the-rent-is-late': 'late(w0)', 'Petra-sings-in-public': 'sing(w0,petra)',
    'must-pre': "LR.LS.Lp.Aw'[best(S(w0))(R(w0))(w') -> p(w')]", '!may-pre': "LR.LS.Lp.Ew'[best(S(w0))(R(w0))(w') & p(w')]",
    must: "LR.LO.Lp.Aw'[opt(O(w0))(R(w0))(w') -> p(w')]", 'has-to': "LR.LO.Lp.Aw'[opt(O(w0))(R(w0))(w') -> p(w')]", NEC: "LR.LO.Lp.Aw'[opt(O(w0))(R(w0))(w') -> p(w')]",
    if: "Lp.LR.Lw.Lw'.[R(w)(w') & p(w')]", 'if-op': "LR.LO.Lp.Lq.Aw'[opt(O(w0))(Lw''.[R(w0)(w'') & p(w'')])(w') -> q(w')]", 'I-struck-the-match': 'strike(w0)', 'it-lit': 'light(w0)', f1: 'f1', f2: 'f2', f3: 'f3', g4: 'g4', o1: 'o1', o2: 'o2', o5: 'o5' },
  variables: { '<s,st>': 'R f1 f2 f3', '<s,<s,st>>': 'S g4', '<s,<st,t>>': 'O o1 o2 o5' },
  groups: [
    ['preorder', 'An ordering of worlds (§3.2.3)', 'g₄ gives for each world a preorder on worlds, and best(≤)(A) is the set of the best worlds in A by it. The entry for “may-pre” is for you to write (Ex. 3.3): it has the arguments of “must-pre”, in the same order, and the force of “may”.', [
      ['must', 'Idris must pay a fine.', '[.S [.M [.M must-pre f3 ] g4 ] [.S Idris pay-a-fine ] ]', "Aw'[best(g4(w0))(f3(w0))(w') -> pay_fine(w',idris)]"],
      ['ex33', 'Idris may pay a fine. (Ex. 3.3)', '[.S [.M [.M may-pre f3 ] g4 ] [.S Idris pay-a-fine ] ]', "Ew'[best(g4(w0))(f3(w0))(w') & pay_fine(w',idris)]"],
    ]],
    ['kratzer', 'An ordering source of propositions (§3.2.4)', 'o₅ gives for each world a set of propositions, and opt(P)(A) is the set of the worlds in A that come closest to making all of P true.', [
      ['ex34', 'Nora must leave. (Ex. 3.4)', '[.S [.M [.M must f3 ] o5 ] [.S Nora leave ] ]', "Aw'[opt(o5(w0))(f3(w0))(w') -> leave(w',nora)]"],
    ]],
    ['if-op', '“if” with an ordering (§3.2.6)', 'The antecedent is added to the modal base first, and the ordering picks out the best of the worlds that are left.', [
      ['match', 'If I struck the match, it lit. (32a)', '[.S [.CP [.C [.C if-op f3 ] o5 ] I-struck-the-match ] it-lit ]', "Aw'[opt(o5(w0))(Lw''.[f3(w0)(w'') & strike(w'')])(w') -> light(w')]"],
    ]],
    ['interplay', 'Restricting before ordering (§3.3)', 'The if-clause restricts f₃, and the modal orders what is left. In the last tree the if-clause restricts a silent operator, and the overt modal has a base and an ordering of its own.', [
      ['ex35', 'If the rent is late, Idris has to pay a fine. (Ex. 3.5)', '[.S [.M [.M has-to [.F f3 [.CP if the-rent-is-late ] ] ] o5 ] [.S Idris pay-a-fine ] ]', "Aw'[opt(o5(w0))(Lw''.[f3(w0)(w'') & late(w'')])(w') -> pay_fine(w',idris)]"],
      ['nested', 'If Petra sings in public, she must sing in public. (37)', '[.S [.M [.M NEC [.F f1 [.CP if Petra-sings-in-public ] ] ] o1 ] [.S [.M [.M must f2 ] o2 ] Petra-sings-in-public ] ]', "Aw'[opt(o1(w0))(Lw''.[f1(w0)(w'') & sing(w'',petra)])(w') -> Aw'''[opt(o2(w'))(f2(w'))(w''') -> sing(w''',petra)]]"],
    ]],
  ],
});

/* ==== Chapter 4 ============================================================ */
add('vfh4.1-specificity', 'Specific and Non-Specific Readings (§4.1)', 'The scope of an indefinite with respect to a verb of wanting', {
  source: '§4.1', rules: { ...IFA, predicateAbstraction: true }, qr: true,
  lexicon: { ...nm('Nora Idris'), PRO2: 'x2', ...det('a the'), 'book-about-bees': 'Lx.bee_book(w0,x)', pilot: 'Lx.pilot(w0,x)', 'essay-by-you': 'Lx.your_essay(w0,x)', 'win-a-prize': 'Lx.win_prize(w0,x)', ...tv('buy', 'marry'), wants: WANT, believes: BELIEVE, must: "LR.Lq.Aw'[R(w0)(w') -> q(w')]", f1: 'f1' },
  variables: { '<s,st>': 'R f1', e: 'x y z x2' },
  groups: [
    ['two', 'Two landing sites (Ex. 4.1, (3))', 'A quantifier phrase in object position has to raise. Raise it to the embedded clause for the non-specific reading and to the main clause for the specific one. In the results, look at the world of the noun and at the order of ∀w′ and ∃x.', [
      ['want', 'Nora wants Idris to buy a book about bees. (1)', '[.S Nora [.VP wants [.S Idris [.VP buy [.DP a book-about-bees ] ] ] ] ]', ["non-specific: Aw'[des(w0,nora,w') -> Ex[bee_book(w',x) & buy(w',idris,x)]]", "specific: Ex[bee_book(w0,x) & Aw'[des(w0,nora,w') -> buy(w',idris,x)]]"]],
    ]],
    ['three', 'An intermediate landing site (Ex. 4.2)', 'With a modal over the verb there are three clauses to raise to. The exercise asks for the reading on which the book is specific for Nora’s wishes and left open by the evidence.', [
      ['must', 'Nora must want Idris to buy a book about bees.', '[.S [.M must f1 ] [.S Nora [.VP wants [.S Idris [.VP buy [.DP a book-about-bees ] ] ] ] ] ]', ["intermediate: Aw'[f1(w0)(w') -> Ex[bee_book(w',x) & Aw''[des(w',nora,w'') -> buy(w'',idris,x)]]]", "narrow: Aw'[f1(w0)(w') -> Aw''[des(w',nora,w'') -> Ex[bee_book(w'',x) & buy(w'',idris,x)]]]", "wide: Ex[bee_book(w0,x) & Aw'[f1(w0)(w') -> Aw''[des(w',nora,w'') -> buy(w'',idris,x)]]]"]],
    ]],
    ['four', 'Four structures (Ex. 4.3)', 'PRO₂ is a free pronoun, x₂, which the context maps to Idris. “the” with its noun is of type e. In the second and fourth trees the phrase has already moved.', [
      ['s7', 'Idris wants to marry a pilot. (7), non-specific', '[.S Idris [.VP wants [.S [.DP a pilot ] [.LP 1 [.S PRO2 [.VP marry t_1 ] ] ] ] ] ]', "Aw'[des(w0,idris,w') -> Ex[pilot(w',x) & marry(w',x2,x)]]"],
      ['s9', 'Idris wants to marry a pilot. (9), specific', '[.S [.DP a pilot ] [.LP 1 [.S Idris [.VP wants [.S PRO2 [.VP marry t_1 ] ] ] ] ] ]', "Ex[pilot(w0,x) & Aw'[des(w0,idris,w') -> marry(w',x2,x)]]"],
      ['s8', 'Nora believes that your essay will win a prize. (8), non-specific', '[.S Nora [.VP believes [.S [.DP the essay-by-you ] win-a-prize ] ] ]', "Aw'[dox(w0,nora,w') -> win_prize(w',Ix.your_essay(w',x))]"],
      ['s10', 'Nora believes that your essay will win a prize. (10), specific', '[.S [.DP the essay-by-you ] [.LP 1 [.S Nora [.VP believes [.S t_1 win-a-prize ] ] ] ] ]', "Aw'[dox(w0,nora,w') -> win_prize(w',Ix.your_essay(w0,x))]"],
    ]],
  ],
});

add('vfh4.2-raised-subjects', 'Raised Subjects (§4.2)', 'Where a subject over a modal is interpreted, and what its trace can be', {
  source: '§4.2', rules: { ...IFA, predicateAbstraction: true, extensionalizingFunctionApplication: true },
  lexicon: { somebody: 'LY.Ex[person(w0,x) & Y(x)]', 'two-poets': 'LY.Ex.Ey[~(x = y) & poet(w0,x) & poet(w0,y) & Y(x) & Y(y)]', ...det('a every no'), ...pred('student', 'perfectionist'), 'one-from-Cork': 'Lx.from_cork(w0,x)', 'thing-that-shines': 'Lx.shine(w0,x)',
    'have-slept-here': 'Lx.sleep_here(w0,x)', 'have-passed': 'Lx.pass(w0,x)', 'be-invited': 'Lx.invited(w0,x)', 'miss-the-ferry': 'Lx.miss_ferry(w0,x)', 'be-gold': 'Lx.gold(w0,x)', not: 'Lt.~t',
    must: "LR.Lq.Aw'[R(w0)(w') -> q(w')]", may: "LR.Lq.Ew'[R(w0)(w') & q(w')]", likely: "Lp.Aw'[prob(w0,w') -> p(w')]", f1: 'f1' },
  variables: { '<s,st>': 'R f1', t: 't' },
  groups: [
    ['surface', 'The surface structure and the lower position (§4.2.1–4.2.2)', 'In the first tree the subject has raised and its trace is of type e. In the second it is interpreted where it started. The second is the reading one normally has in mind.', [
      ['s12', 'Somebody must have slept here. (12), specific', '[.S somebody [.LP 2 [.S [.M must f1 ] [.S t_2 have-slept-here ] ] ] ]', "Ex[person(w0,x) & Aw'[f1(w0)(w') -> sleep_here(w',x)]]"],
      ['s15', 'Somebody must have slept here. (15), non-specific', '[.S [.M must f1 ] [.S somebody have-slept-here ] ]', "Aw'[f1(w0)(w') -> Ex[person(w',x) & sleep_here(w',x)]]"],
    ]],
    ['more', 'Further non-specific subjects (16)–(22)', 'Each subject is in its lower position, except the last, which has only the reading with the subject over the operator.', [
      ['s16', 'Every student may have passed. (16)', '[.S [.M may f1 ] [.S [.DP every student ] have-passed ] ]', "Ew'[f1(w0)(w') & Ax[student(w',x) -> pass(w',x)]]"],
      ['s17', 'At least two poets have to be invited. (17)', '[.S [.M must f1 ] [.S two-poets be-invited ] ]', "Aw'[f1(w0)(w') -> Ex.Ey[~(x = y) & poet(w',x) & poet(w',y) & invited(w',x) & invited(w',y)]]"],
      ['s19', 'Someone from Cork is likely to miss the ferry. (19)', '[.S likely [.S [.DP a one-from-Cork ] miss-the-ferry ] ]', "Aw'[prob(w0,w') -> Ex[from_cork(w',x) & miss_ferry(w',x)]]"],
      ['s22', 'No one from Cork is likely to miss the ferry. (22)', '[.S [.DP no one-from-Cork ] [.LP 1 [.S likely [.S t_1 miss-the-ferry ] ] ] ]', "~Ex[from_cork(w0,x) & Aw'[prob(w0,w') -> miss_ferry(w',x)]]"],
    ]],
    ['modal', 'Raising the modal (Ex. 4.4)', 'In the first tree “must f₁” has raised over the subject and left a trace of its own type, ⟨⟨s,t⟩,t⟩. In the second it has left no trace. Compare the results with the two readings of group A.', [
      ['trace', 'Somebody must have slept here. (trace of the modal’s type)', '[.S [.M must f1 ] [.LP 3 [.S somebody [.LP 2 [.S t_3<<s,t>,t> [.S t_2 have-slept-here ] ] ] ] ] ]', "Ex[person(w0,x) & Aw'[f1(w0)(w') -> sleep_here(w',x)]]"],
      ['none', 'Somebody must have slept here. (no trace)', '[.S [.M must f1 ] [.S somebody [.LP 2 [.S t_2 have-slept-here ] ] ] ]', "Aw'[f1(w0)(w') -> Ex[person(w',x) & sleep_here(w',x)]]"],
    ]],
    ['high', 'A trace of type ⟨⟨e,t⟩,t⟩ (Ex. 4.5, (25))', 'The subject stays high, and its trace is of the type of a quantifier phrase. The determiner then takes its scope below, and the noun is still evaluated above: look at the world of the noun.', [
      ['s25', 'Somebody must have slept here. (25)', '[.S somebody [.LP 2 [.S [.M must f1 ] [.S t_2<<e,t>,t> have-slept-here ] ] ] ]', "Aw'[f1(w0)(w') -> Ex[person(w0,x) & sleep_here(w',x)]]"],
      ['s26a', 'Everything that shines is not gold. (26a), surface scope', '[.S [.DP every thing-that-shines ] [.LP 1 [.S not [.S t_1 be-gold ] ] ] ]', 'Ax[shine(w0,x) -> ~gold(w0,x)]'],
      ['s26b', 'Everything that shines is not gold. (26b), inverse scope', '[.S [.DP every thing-that-shines ] [.LP 1 [.S not [.S t_1<<e,t>,t> be-gold ] ] ] ]', '~Ax[shine(w0,x) -> gold(w0,x)]'],
    ]],
    ['efa', 'A trace of type ⟨s,⟨⟨e,t⟩,t⟩⟩ (Ex. 4.7)', 'The trace is of the type of the subject’s intension. Its sister is of type ⟨e,t⟩, and neither Function Application nor IFA applies. Extensionalizing Function Application applies the trace to w first. Above, IFA gives the abstract the subject’s intension.', [
      ['ex47', 'Somebody must have slept here. (semantic reconstruction)', '[.S somebody [.LP 2 [.S [.M must f1 ] [.S t_2<s,<<e,t>,t>> have-slept-here ] ] ] ]', "Aw'[f1(w0)(w') -> Ex[person(w',x) & sleep_here(w',x)]]"],
      ['s28', 'A perfectionist must have slept here. (28)', '[.S [.DP a perfectionist ] [.LP 2 [.S [.M must f1 ] [.S t_2<s,<<e,t>,t>> have-slept-here ] ] ] ]', "Aw'[f1(w0)(w') -> Ex[perfectionist(w',x) & sleep_here(w',x)]]"],
    ]],
  ],
});

/* ==== Chapter 5 ============================================================ */
// predicates take their world as an argument, and no rule makes an intension
const wpred = (...ws) => Object.fromEntries(ws.map((w) => { const [word, c] = w.split(':'); return [word, 'Lw.Lx.' + (c || word) + '(w,x)']; }));
const WB = "Lw.Lp.Lx.Aw'[dox(w,x,w') -> p(w')]", WW = "Lw.Lp.Lx.Aw'[des(w,x,w') -> p(w')]";
const OVERT = { ...FA, predicateAbstraction: true, predicateModification: true };

add('vfh5.1-world-variables', 'Overt World Variables (§5.2)', 'Predicates that take a world, world pronouns, and an operator that leaves a trace of type s', {
  source: '§5.2', rules: OVERT, overt: true,
  lexicon: { ...nm('Nora Idris Petra'), PRO: 'idris', ...det('a the'), ...wpred('leaves:leave', 'leave', 'baker', 'left:leave', 'win', 'cousin-of-mine:my_cousin', 'essay-by-you:your_essay'), wants: WW, believes: WB },
  groups: [
    ['simple', 'One operator', 'The index at the top of the clause is that of the operator OP, which has moved from beside the verb and left a trace of type s. Predicate Abstraction over it gives a proposition. A noun has a world pronoun, w₁, bound by the same index.', [
      ['s11', 'Nora leaves. (11)', '[.S 1 [.S Nora [.VP leaves t_1<s> ] ] ]', 'Lw.leave(w,nora)'],
      ['s14', 'The baker left. (14)', '[.S 1 [.S [.DP the [.NP baker w_1<s> ] ] [.VP left t_1<s> ] ] ]', 'Lw.leave(w,Ix.baker(w,x))'],
    ]],
    ['embedded', 'An operator in each clause (Ex. 5.1)', 'The verb takes its world, then the proposition the lower clause denotes, then the subject. Function Application does all of it. PRO refers to Idris here.', [
      ['s13', 'Idris wants to leave. (13)', '[.S 1 [.S Idris [.VP [.V wants t_1<s> ] [.S 2 [.S PRO [.VP leave t_2<s> ] ] ] ] ] ]', "Lw.Aw'[des(w,idris,w') -> leave(w',idris)]"],
    ]],
    ['three', 'Three readings (16)', 'The trees differ in where the indefinite is and in the index on its noun. On the third reading the indefinite has narrow scope and its noun is evaluated in the world of the main clause.', [
      ['s16a', 'Petra wants a cousin of mine to win. (16a), non-specific opaque', '[.S 1 [.S Petra [.VP [.V wants t_1<s> ] [.S 2 [.S [.DP a [.NP cousin-of-mine w_2<s> ] ] [.VP win t_2<s> ] ] ] ] ] ]', "Lw.Aw'[des(w,petra,w') -> Ex[my_cousin(w',x) & win(w',x)]]"],
      ['s16b', 'Petra wants a cousin of mine to win. (16b), specific transparent', '[.S 1 [.S [.DP a [.NP cousin-of-mine w_1<s> ] ] [.LP 3 [.S Petra [.VP [.V wants t_1<s> ] [.S 2 [.S t_3 [.VP win t_2<s> ] ] ] ] ] ] ] ]', "Lw.Ex[my_cousin(w,x) & Aw'[des(w,petra,w') -> win(w',x)]]"],
      ['s16c', 'Petra wants a cousin of mine to win. (16c), non-specific transparent', '[.S 1 [.S Petra [.VP [.V wants t_1<s> ] [.S 2 [.S [.DP a [.NP cousin-of-mine w_1<s> ] ] [.VP win t_2<s> ] ] ] ] ] ]', "Lw.Aw'[des(w,petra,w') -> Ex[my_cousin(w,x) & win(w',x)]]"],
    ]],
    ['definite', 'Definites (Ex. 5.2)', '“the” with its noun is of type e. Derive the wide-scope and the transparent narrow-scope structures and compare the two results.', [
      ['opaque', 'Petra believes that your essay will win. (opaque)', '[.S 1 [.S Petra [.VP [.V believes t_1<s> ] [.S 2 [.S [.DP the [.NP essay-by-you w_2<s> ] ] [.VP win t_2<s> ] ] ] ] ] ]', "Lw.Aw'[dox(w,petra,w') -> win(w',Ix.your_essay(w',x))]"],
      ['wide', 'Petra believes that your essay will win. (wide scope)', '[.S 1 [.S [.DP the [.NP essay-by-you w_1<s> ] ] [.LP 3 [.S Petra [.VP [.V believes t_1<s> ] [.S 2 [.S t_3 [.VP win t_2<s> ] ] ] ] ] ] ] ]', "Lw.Aw'[dox(w,petra,w') -> win(w',Ix.your_essay(w,x))]"],
      ['transparent', 'Petra believes that your essay will win. (narrow scope, transparent)', '[.S 1 [.S Petra [.VP [.V believes t_1<s> ] [.S 2 [.S [.DP the [.NP essay-by-you w_1<s> ] ] [.VP win t_2<s> ] ] ] ] ] ]', "Lw.Aw'[dox(w,petra,w') -> win(w',Ix.your_essay(w,x))]"],
    ]],
  ],
});

add('vfh5.2-more-variables', 'Conditionals, Modals and Indexing (§5.3–5.5)', 'The third reading beyond attitudes, and indexings that are not readings', {
  source: '§5.3-5.5', rules: OVERT, overt: true,
  lexicon: { ...nm('Nora Idris'), PRO: 'idris', ...det('a every the'), ...wpred('singer', 'retired:retire', 'indoors:indoors', 'be-outdoors:outdoors', 'neighbour-of-mine:my_neighbour', 'is-Danish:danish', 'leave', 'poet', 'have-slept-here:sleep_here'), 'things-differ': 'Lw.differ(w)', wants: WW, thinks: WB,
    if: "Lw.LR.Lp.Lq.Aw'[[R(w)(w') & p(w')] -> q(w')]", may: "Lw.LR.Lp.Ew'[R(w)(w') & p(w')]", must: "Lw.LR.Lp.Aw'[R(w)(w') -> p(w')]", f1: 'f1' },
  variables: { '<s,st>': 'R f1' },
  groups: [
    ['conditional', 'In a conditional (§5.3)', 'An if-clause is an island, so its quantifier stays inside. The index on the noun alone decides where the noun is evaluated.', [
      ['transparent', 'If every singer retired, things would be different. (18), transparent', '[.S 1 [.S [.CP [.C [.C if t_1<s> ] f1 ] [.S 2 [.S [.DP every [.NP singer w_1<s> ] ] [.VP retired t_2<s> ] ] ] ] [.S 3 [.S things-differ t_3<s> ] ] ] ]', "Lw.Aw'[[f1(w)(w') & Ax[singer(w,x) -> retire(w',x)]] -> differ(w')]"],
      ['opaque', 'If every singer retired, things would be different. (18), opaque', '[.S 1 [.S [.CP [.C [.C if t_1<s> ] f1 ] [.S 2 [.S [.DP every [.NP singer w_2<s> ] ] [.VP retired t_2<s> ] ] ] ] [.S 3 [.S things-differ t_3<s> ] ] ] ]', "Lw.Aw'[[f1(w)(w') & Ax[singer(w',x) -> retire(w',x)]] -> differ(w')]"],
    ]],
    ['modal', 'Under a modal (§5.3)', 'The noun is evaluated in the world of the main clause, so the sentence says of the drivers there are that they may all be elsewhere in one world.', [
      ['s20', 'Everyone indoors may be outdoors. (20b), transparent', '[.S 1 [.S [.M [.M may t_1<s> ] f1 ] [.S 2 [.S [.DP every [.NP indoors w_1<s> ] ] [.VP be-outdoors t_2<s> ] ] ] ] ]', "Lw.Ew'[f1(w)(w') & Ax[indoors(w,x) -> outdoors(w',x)]]"],
    ]],
    ['indexing', 'Indexings (§5.4)', 'The last two structures compose, and neither gives a reading the sentence has. In (24) the verb of the lower clause has the index of the main clause. In (21) nothing in the lower clause depends on the worlds the verb quantifies over.', [
      ['s23a', 'Nora thinks that my neighbour is Danish. (23a), opaque', '[.S 1 [.S Nora [.VP [.V thinks t_1<s> ] [.S 2 [.S [.DP the [.NP neighbour-of-mine w_2<s> ] ] [.VP is-Danish t_2<s> ] ] ] ] ] ]', "Lw.Aw'[dox(w,nora,w') -> danish(w',Ix.my_neighbour(w',x))]"],
      ['s23b', 'Nora thinks that my neighbour is Danish. (23b), transparent', '[.S 1 [.S Nora [.VP [.V thinks t_1<s> ] [.S 2 [.S [.DP the [.NP neighbour-of-mine w_1<s> ] ] [.VP is-Danish t_2<s> ] ] ] ] ] ]', "Lw.Aw'[dox(w,nora,w') -> danish(w',Ix.my_neighbour(w,x))]"],
      ['s24', 'Nora thinks that my neighbour is Danish. (24), ruled out by Generalization X', '[.S 1 [.S Nora [.VP [.V thinks t_1<s> ] [.S 2 [.S [.DP the [.NP neighbour-of-mine w_2<s> ] ] [.VP is-Danish w_1<s> ] ] ] ] ] ]', "Lw.Aw'[dox(w,nora,w') -> danish(w,Ix.my_neighbour(w',x))]"],
      ['s21', 'Idris wants to leave. (21), a pathological indexing', '[.S 1 [.S Idris [.VP [.V wants t_1<s> ] [.S 2<s> [.S PRO [.VP leave w_1<s> ] ] ] ] ] ]', "Lw.Aw'[des(w,idris,w') -> leave(w,idris)]"],
    ]],
    ['reconstruction', 'Semantic reconstruction again (§5.5)', 'The subject’s trace is of type ⟨s,⟨⟨e,t⟩,t⟩⟩ and takes a world pronoun by Function Application, so no further rule is needed. For the subject to be of that type an operator would have to move to the edge of the phrase, as it has here.', [
      ['s5', 'A poet must have slept here.', '[.S 1 [.S [.DP 4 [.DP a [.NP poet t_4<s> ] ] ] [.LP 5 [.S [.M [.M must t_1<s> ] f1 ] [.S 2 [.S [.DP t_5<s,<<e,t>,t>> w_2<s> ] [.VP have-slept-here t_2<s> ] ] ] ] ] ] ]', "Lw.Aw'[f1(w)(w') -> Ex[poet(w',x) & sleep_here(w',x)]]"],
    ]],
  ],
});

/* ==== Chapter 6 ============================================================ */
/* Type s is that of indices, pairs of a world and a time. The notes write a pair
   as <w_i,t>; here at(i,t) is the index with the world of i and the time t, and
   time(i) the time of i. The index of evaluation prints as w. */
const TIMEVARS = { i: 't', v: 'e', vt: 'V', '<s,st>': 'R' }, TIME = { '<s,i>': 'time', '<s,<i,s>>': 'at' };
add('vfh6.1-tense', 'Tenses as Quantifiers over Times (§6.1–6.3)', 'Indices with a world and a time, frame adverbials, and scope', {
  source: '§6.1-6.3', rules: { ...IFA, predicateAbstraction: true }, constants: { ...TIME, e: 'greta speaker', i: 'may_day nineties' },
  lexicon: { ...nm('Greta'), I: 'speaker', ...det('every'), ...pred('professor'), 'be-tired': 'Lx.tired(w0,x)', 'be-a-novice': 'Lx.novice(w0,x)', 'lock-the-gate': 'Lx.lock(w0,x)', NEG: 'Lu.~u',
    PRES: 'Lu.u', PAST: 'Lp.Et[t < time(w0) & p(at(w0,t))]', woll: 'Lp.Et[time(w0) < t & p(at(w0,t))]',
    'on-May-Day-mod': 'Lp.[p(w0) & time(w0) ⊆ may_day]', 'on-May-Day': 'time(w0) ⊆ may_day', 'in-the-Nineties': 'time(w0) ⊆ nineties', C: 'c(w0)',
    'PAST-2': 'Lp : Et[t < time(w0) & p(at(w0,t))] . Lq.Et[t < time(w0) & [p(at(w0,t)) & q(at(w0,t))]]', 'woll-2': 'Lp : Et[time(w0) < t & p(at(w0,t))] . Lq.Et[time(w0) < t & [p(at(w0,t)) & q(at(w0,t))]]' },
  variables: { ...TIMEVARS, t: 'u' },
  groups: [
    ['simple', 'PRES, PAST and woll (§6.1)', 'w stands for the index of evaluation, a world with a time. time(w) is its time, and at(w,t) is the index with the same world and the time t. PAST and woll take the intension of the clause.', [
      ['s2', 'Greta is tired. (2)', '[.TP PRES [.VP Greta be-tired ] ]', 'tired(w0,greta)'],
      ['s3', 'Greta was tired. (3)', '[.TP PAST [.VP Greta be-tired ] ]', 'Et[t < time(w0) & tired(at(w0,t),greta)]'],
      ['s4', 'Greta will be tired. (4)', '[.TP PRES [.MP woll [.VP Greta be-tired ] ] ]', 'Et[time(w0) < t & tired(at(w0,t),greta)]'],
    ]],
    ['modifier', 'A frame adverbial as a modifier (§6.2)', 'The adverbial adds a condition on the time of its index. In the second tree it is outside the tense (Ex. 6.1): work out which time it is then a condition on.', [
      ['s11', 'Greta was tired on May Day. (11)', '[.TP PAST [.VP [.VP Greta be-tired ] on-May-Day-mod ] ]', 'Et[t < time(w0) & [tired(at(w0,t),greta) & time(at(w0,t)) ⊆ may_day]]'],
      ['ex61', 'Greta was tired on May Day. (Ex. 6.1)', '[.TP [.TP PAST [.VP Greta be-tired ] ] on-May-Day-mod ]', 'Et[t < time(w0) & tired(at(w0,t),greta)] & time(w0) ⊆ may_day'],
    ]],
    ['restrictor', 'A frame adverbial as a restrictor (§6.2)', 'The tense takes the adverbial first and presupposes that some past time satisfies it. The presupposition stands to the left of the colon.', [
      ['s16', 'Greta was tired on May Day. (16)', '[.TP [.T PAST-2 on-May-Day ] [.VP Greta be-tired ] ]', 'Et[t < time(w0) & time(at(w0,t)) ⊆ may_day] : Et[t < time(w0) & [time(at(w0,t)) ⊆ may_day & tired(at(w0,t),greta)]]'],
      ['future', 'Greta will be tired on May Day.', '[.TP [.T woll-2 on-May-Day ] [.VP Greta be-tired ] ]', 'Et[time(w0) < t & time(at(w0,t)) ⊆ may_day] : Et[time(w0) < t & [time(at(w0,t)) ⊆ may_day & tired(at(w0,t),greta)]]'],
    ]],
    ['scope', 'A quantifier and a tense (Ex. 6.2)', 'In the first tree “every professor” is under the tense and in the second over it. Compare the index at which “professor” is evaluated.', [
      ['s18', 'Every professor was a novice in the Nineties. (18)', '[.TP [.T PAST-2 in-the-Nineties ] [.VP [.DP every professor ] be-a-novice ] ]', 'Et[t < time(w0) & time(at(w0,t)) ⊆ nineties] : Et[t < time(w0) & [time(at(w0,t)) ⊆ nineties & Ax[professor(at(w0,t),x) -> novice(at(w0,t),x)]]]'],
      ['s18b', 'Every professor was a novice in the Nineties. (18), subject over the tense', '[.TP [.DP every professor ] [.LP 7 [.TP [.T PAST-2 in-the-Nineties ] [.VP t_7 be-a-novice ] ] ] ]', 'Et[t < time(w0) & time(at(w0,t)) ⊆ nineties] : Ax[professor(w0,x) -> Et[t < time(w0) & [time(at(w0,t)) ⊆ nineties & novice(at(w0,t),x)]]]'],
    ]],
    ['gate', 'Tense and negation (§6.3)', 'The first two trees have the unrestricted PAST in its two scopes (Ex. 6.4). The last two have the restricted one with a silent restrictor C, a set of indices the context gives (Ex. 6.5).', [
      ['s26a', 'I didn’t lock the gate. (26a)', '[.TP PAST [.NegP NEG [.VP I lock-the-gate ] ] ]', 'Et[t < time(w0) & ~lock(at(w0,t),speaker)]'],
      ['s26b', 'I didn’t lock the gate. (26b)', '[.NegP NEG [.TP PAST [.VP I lock-the-gate ] ] ]', '~Et[t < time(w0) & lock(at(w0,t),speaker)]'],
      ['r26a', 'I didn’t lock the gate. (26a), restricted', '[.TP [.T PAST-2 C ] [.NegP NEG [.VP I lock-the-gate ] ] ]', 'Et[t < time(w0) & c(at(w0,t))] : Et[t < time(w0) & [c(at(w0,t)) & ~lock(at(w0,t),speaker)]]'],
      ['r26b', 'I didn’t lock the gate. (26b), restricted', '[.NegP NEG [.TP [.T PAST-2 C ] [.VP I lock-the-gate ] ] ]', 'Et[t < time(w0) & c(at(w0,t))] : ~Et[t < time(w0) & [c(at(w0,t)) & lock(at(w0,t),speaker)]]'],
    ]],
  ],
});

add('vfh6.2-aspect', 'Referential Tense and Aspect (§6.4–6.5)', 'Events, perfective and progressive aspect, and a tense that refers to a time', {
  source: '§6.4-6.5', rules: IFA, constants: { ...TIME, e: 'greta tomas gate', i: 'may_day', '<v,i>': 'run' },
  lexicon: { ...nm('Greta Tomas'), 'the-gate': 'gate', 'lock': 'Ly.Lx.Le.lock(e,x,y)', laugh: 'Lx.Le.laugh(e,x)', 'go-to-the-pier': 'Lx.Le.go_to_pier(e,x)', 'be-tired': 'Lx.Le.tired(e,x)', NEG: 'Lu.~u', PRES: 'Lu.u',
    PFV: 'LV.Ee[V(e) & [run(e) ⊆ time(w0) & occur(e,w0)]]', 'PROG-1': 'LV.Ee[V(e) & [time(w0) ⊆ run(e) & occur(e,w0)]]', PROG: "LV.Aw'[inert(w0,w') -> Ee[V(e) & [within(time(w0),run(e)) & occur(e,w')]]]",
    PAST7: 'Lp : t7 < time(w0) . p(at(w0,t7))', 'PAST7-2': 'Lp : [t7 < time(w0) & p(at(w0,t7))] . Lq.q(at(w0,t7))', 'on-May-Day': 'time(w0) ⊆ may_day' },
  variables: { ...TIMEVARS, i: 't t7', t: 'u' },
  groups: [
    ['pfv', 'The perfective (§6.4.2, §6.5)', 'A verb phrase is a predicate of events, of type ⟨v,t⟩. PFV binds the event and places its run time inside the time of the index. PAST₇ refers to the time t₇, which it presupposes to be past.', [
      ['s58', 'Greta locked the gate. (58)', '[.TP PAST7 [.AspP PFV [.VP Greta [.V lock the-gate ] ] ] ]', '∂(t7 < time(w0)) & Ee[lock(e,greta,gate) & [run(e) ⊆ time(at(w0,t7)) & occur(e,at(w0,t7))]]'],
      ['ex66', 'Greta didn’t lock the gate. (Ex. 6.6)', '[.TP PAST7 [.NegP NEG [.AspP PFV [.VP Greta [.V lock the-gate ] ] ] ] ]', '∂(t7 < time(w0)) & ~Ee[lock(e,greta,gate) & [run(e) ⊆ time(at(w0,t7)) & occur(e,at(w0,t7))]]'],
      ['ex66b', 'Greta didn’t lock the gate. (Ex. 6.6, negation over the tense)', '[.NegP NEG [.TP PAST7 [.AspP PFV [.VP Greta [.V lock the-gate ] ] ] ] ]', '∂(t7 < time(w0)) & ~Ee[lock(e,greta,gate) & [run(e) ⊆ time(at(w0,t7)) & occur(e,at(w0,t7))]]'],
    ]],
    ['prog', 'The progressive (§6.4.3)', 'The first entry reverses the inclusion of the perfective. The second quantifies over the inertia worlds of the index, and within(t,t′) holds when t is a non-final subinterval of t′.', [
      ['first', 'Tomas is going to the pier. (first attempt)', '[.TP PRES [.AspP PROG-1 [.VP Tomas go-to-the-pier ] ] ]', 'Ee[go_to_pier(e,tomas) & [time(w0) ⊆ run(e) & occur(e,w0)]]'],
      ['laugh', 'Greta is laughing.', '[.TP PRES [.AspP PROG [.VP Greta laugh ] ] ]', "Aw'[inert(w0,w') -> Ee[laugh(e,greta) & [within(time(w0),run(e)) & occur(e,w')]]]"],
      ['go', 'Tomas was going to the pier.', '[.TP PAST7 [.AspP PROG [.VP Tomas go-to-the-pier ] ] ]', "∂(t7 < time(w0)) & Aw'[inert(at(w0,t7),w') -> Ee[go_to_pier(e,tomas) & [within(time(at(w0,t7)),run(e)) & occur(e,w')]]]"],
    ]],
    ['stative', 'Statives in the present (§6.4.4)', 'Both sentences have the perfective under a vacuous PRES. The difference in acceptability comes from the events: a state of being tired can last a single instant.', [
      ['go', '#Tomas goes to the pier.', '[.TP PRES [.AspP PFV [.VP Tomas go-to-the-pier ] ] ]', 'Ee[go_to_pier(e,tomas) & [run(e) ⊆ time(w0) & occur(e,w0)]]'],
      ['tired', 'Tomas is tired.', '[.TP PRES [.AspP PFV [.VP Tomas be-tired ] ] ]', 'Ee[tired(e,tomas) & [run(e) ⊆ time(w0) & occur(e,w0)]]'],
    ]],
    ['adverb', 'A frame adverbial with the referential tense (§6.5)', 'The adverbial adds to what the tense presupposes about t₇.', [
      ['adv', 'Greta locked the gate on May Day.', '[.TP [.T PAST7-2 on-May-Day ] [.AspP PFV [.VP Greta [.V lock the-gate ] ] ] ]', '∂(t7 < time(w0) & time(at(w0,t7)) ⊆ may_day) & Ee[lock(e,greta,gate) & [run(e) ⊆ time(at(w0,t7)) & occur(e,at(w0,t7))]]'],
    ]],
  ],
});

/* ==== Chapter 8 ============================================================ */
const Q = { '?': 'Lp.Lq.(p = q)', who: 'LX.Ex[human(w0,x) & X(x)]' };
const QR_ = { ...IFA, predicateAbstraction: true };
add('vfh8.1-interrogatives', 'Interrogative Clauses (§8.2)', 'Questions as sets of propositions, built with an operator of type ⟨s,t⟩', {
  source: '§8.2', rules: QR_, constants: { e: 'nora idris petra addressee' },
  lexicon: { ...nm('Nora Idris Petra'), you: 'addressee', ...Q, somebody: 'LX.Ex[human(w0,x) & X(x)]', 'which-poet': 'LX.Ex[poet(w0,x) & X(x)]', ...tv('see', 'admire', 'talk-to:talk_to'), called: 'Lx.call(w0,x)', or: 'Lu.Lv.[v V u]' },
  variables: { t: 'u v' },
  groups: [
    ['basic', 'Three kinds of question (§8.2.1)', '“?” with the trace of a silent operator says of a proposition that it is the one its sister expresses. The trace is of type ⟨s,t⟩, and abstraction over it at the top gives a set of propositions, of type ⟨⟨s,t⟩,t⟩.', [
      ['s9', 'Who did Nora see? (9)', '[.CP 1 [.CP who [.LP 2 [.CP [.C ? t_1<s,t> ] [.S Nora [.VP see t_2 ] ] ] ] ] ]', "Lp.Ex[human(w0,x) & (p = Lw'.see(w',nora,x))]"],
      ['s11', 'Did Nora see Petra? (11)', '[.CP 1 [.CP [.C ? t_1<s,t> ] [.S Nora [.VP see Petra ] ] ] ]', "Lp.(p = Lw'.see(w',nora,petra))"],
      ['s13', 'Did Nora see Petra, or did she see Idris? (13)', '[.CP 1 [.CP [.CP [.C ? t_1<s,t> ] [.S Nora [.VP see Petra ] ] ] [.ConjP or [.CP [.C ? t_1<s,t> ] [.S Nora [.VP see Idris ] ] ] ] ] ]', "Lp.[(p = Lw'.see(w',nora,petra)) V (p = Lw'.see(w',nora,idris))]"],
      ['s16', 'Which poet called? (16)', '[.CP 1 [.CP which-poet [.LP 2 [.CP [.C ? t_1<s,t> ] [.S t_2 called ] ] ] ] ]', "Lp.Ex[poet(w0,x) & (p = Lw'.call(w',x))]"],
    ]],
    ['height', 'High and low quantifiers (§8.2.3)', '“who” and “somebody” have the same entry. Each tree composes. The Wh-Licensing Principle (21) keeps “who” above “?” and “somebody” below it, so the second and third structures are ruled out by the syntax.', [
      ['s20b', 'Did Nora see somebody? (20b)', '[.CP 1 [.CP [.C ? t_1<s,t> ] [.S somebody [.LP 2 [.S Nora [.VP see t_2 ] ] ] ] ] ]', "Lp.(p = Lw'.Ex[human(w',x) & see(w',nora,x)])"],
      ['s19b', 'Who did Nora see? (19b), ruled out', '[.CP 1 [.CP [.C ? t_1<s,t> ] [.S who [.LP 2 [.S Nora [.VP see t_2 ] ] ] ] ] ]', "Lp.(p = Lw'.Ex[human(w',x) & see(w',nora,x)])"],
      ['s20a', 'Did Nora see somebody? (20a), ruled out', '[.CP 1 [.CP somebody [.LP 2 [.CP [.C ? t_1<s,t> ] [.S Nora [.VP see t_2 ] ] ] ] ] ]', "Lp.Ex[human(w0,x) & (p = Lw'.see(w',nora,x))]"],
    ]],
    ['exercises', 'Two wh-phrases, and “or” (Ex. 8.1, 8.2)', 'Both wh-phrases are above “?”. The question with “or” has two structures: “or” joins two interrogatives on the alternative reading and two clauses under one “?” on the polar reading, with the repeated words unpronounced.', [
      ['ex81', 'Who admires who? (22)', '[.CP 1 [.CP who [.LP 2 [.CP who [.LP 3 [.CP [.C ? t_1<s,t> ] [.S t_2 [.VP admire t_3 ] ] ] ] ] ] ] ]', "Lp.Ex[human(w0,x) & Ey[human(w0,y) & (p = Lw'.admire(w',x,y))]]"],
      ['ex82alt', 'Did you talk to Idris or Petra? (23), alternative reading', '[.CP 1 [.CP [.CP [.C ? t_1<s,t> ] [.S you [.VP talk-to Idris ] ] ] [.ConjP or [.CP [.C ? t_1<s,t> ] [.S you [.VP talk-to Petra ] ] ] ] ] ]', "Lp.[(p = Lw'.talk_to(w',addressee,idris)) V (p = Lw'.talk_to(w',addressee,petra))]"],
      ['ex82pol', 'Did you talk to Idris or Petra? (23), polar reading', '[.CP 1 [.CP [.C ? t_1<s,t> ] [.S [.S you [.VP talk-to Idris ] ] [.ConjP or [.S you [.VP talk-to Petra ] ] ] ] ] ]', "Lp.(p = Lw'.[talk_to(w',addressee,idris) V talk_to(w',addressee,petra)])"],
    ]],
  ],
});

add('vfh8.2-embedded-questions', 'Embedded Questions (§8.3)', 'An answer operator between a question and the verb that embeds it', {
  source: '§8.3', rules: QR_,
  lexicon: { ...nm('Nora Petra'), ...Q, that: 'Lu.u', called: 'Lx.call(w0,x)', knows: "Lp : p(w0) . Lx.Aw'[dox(w0,x,w') -> p(w')]",
    'ANS-K': "LK.Lw'.Ap[[K(p) & p(w0)] -> p(w')]", ANS: "LK.Lw'.Ap[K(p) -> [p(w0) <-> p(w')]]", wonders: "LR.Lx.Aw'[des(w0,x,w') -> Aw''[dox(w',x,w'') -> R(w')(w'')]]" },
  variables: { t: 'u v', '<st,t>': 'K', '<s,st>': 'R' },
  groups: [
    ['that', '“know” with a that-clause (27)', 'The entry presupposes that the complement is true at w. The presupposition stands to the left of the colon.', [
      ['s25', 'Nora knows that Petra called. (25a)', '[.S Nora [.VP knows [.CP that [.S Petra called ] ] ] ]', "∂(call(w0,petra)) & Aw'[dox(w0,nora,w') -> call(w',petra)]"],
    ]],
    ['karttunen', 'The answer operator after Karttunen (§8.3.2)', 'ANS-K takes the set of propositions and gives one proposition, the conjunction of those in it that are true at w. It has moved from beside “?” and binds the trace of type ⟨s,t⟩.', [
      ['s28', 'Nora knows who called. (28)', '[.S Nora [.VP knows [.CP ANS-K [.LP 1 [.CP who [.LP 2 [.CP [.C ? t_1<s,t> ] [.S t_2 called ] ] ] ] ] ] ] ]', "Ap[[Ex[human(w0,x) & (p = Lw''.call(w'',x))] & p(w0)] -> p(w0)] : Aw'[dox(w0,nora,w') -> Ap[[Ex[human(w0,x) & (p = Lw''.call(w'',x))] & p(w0)] -> p(w')]]"],
      ['s31', 'Nora knows whether Petra called. (31)', '[.S Nora [.VP knows [.CP ANS-K [.LP 1 [.CP [.C ? t_1<s,t> ] [.S Petra called ] ] ] ] ] ]', "Ap[[(p = Lw''.call(w'',petra)) & p(w0)] -> p(w0)] : Aw'[dox(w0,nora,w') -> Ap[[(p = Lw''.call(w'',petra)) & p(w0)] -> p(w')]]"],
    ]],
    ['strong', 'Strongly exhaustive answers (§8.3.3, Ex. 8.3)', 'ANS maps w to the worlds that agree with it on every proposition in the set. Compare the second result with the one “ANS-K” gave when Petra did not call.', [
      ['who', 'Nora knows who called.', '[.S Nora [.VP knows [.CP ANS [.LP 1 [.CP who [.LP 2 [.CP [.C ? t_1<s,t> ] [.S t_2 called ] ] ] ] ] ] ] ]', "Ap[Ex[human(w0,x) & (p = Lw''.call(w'',x))] -> [p(w0) <-> p(w0)]] : Aw'[dox(w0,nora,w') -> Ap[Ex[human(w0,x) & (p = Lw''.call(w'',x))] -> [p(w0) <-> p(w')]]]"],
      ['whether', 'Nora knows whether Petra called.', '[.S Nora [.VP knows [.CP ANS [.LP 1 [.CP [.C ? t_1<s,t> ] [.S Petra called ] ] ] ] ] ]', "Ap[(p = Lw''.call(w'',petra)) -> [p(w0) <-> p(w0)]] : Aw'[dox(w0,nora,w') -> Ap[(p = Lw''.call(w'',petra)) -> [p(w0) <-> p(w')]]]"],
    ]],
    ['rogative', '“wonder” (§8.3.5, Ex. 8.4)', 'The verb takes an argument of type ⟨s,⟨s,t⟩⟩, the intension of a clause headed by ANS. Intensional Function Application gives it that.', [
      ['ex84', 'Nora wonders whether Petra called.', '[.S Nora [.VP wonders [.CP ANS [.LP 1 [.CP [.C ? t_1<s,t> ] [.S Petra called ] ] ] ] ] ]', "Aw'[des(w0,nora,w') -> Aw''[dox(w',nora,w'') -> [call(w',petra) <-> call(w'',petra)]]]"],
      ['that', '*Nora wonders that Petra called.', '[.S Nora [.VP wonders [.CP that [.S Petra called ] ] ] ]', [], { composes: false }],
    ]],
  ],
});

add('vfh8.3-how-many', 'How-Many Questions (§8.4)', 'Plurals, a number argument for “many”, and reconstruction', {
  source: '§8.4', rules: QR_, constants: { e: 'addressee' },
  lexicon: { you: 'addressee', '?': 'Lp.Lq.(p = q)', that7: 'n7', three: '3', many: 'Ln.LX.LY.Ex[(|x| = n) & [X(x) & Y(x)]]', how: 'LN.En[number(n) & N(n)]', goats: 'Lx.Ay[atom(y,x) -> goat(w0,y)]', geese: 'Lx.Ay[atom(y,x) -> goose(w0,y)]', bleated: 'Lx.Ay[atom(y,x) -> bleat(w0,y)]', hissed: 'Lx.Ay[atom(y,x) -> hiss(w0,y)]', buy: 'Ly.Lx.buy(w0,x,y)' },
  variables: { n: 'n n7', nt: 'N' },
  groups: [
    ['many', '“many” with a number (40)', 'A plural noun is true of an individual when every atomic part of it is of the kind named. |x| is the number of atomic parts of x. “many” takes a number, of type n, before the noun and the predicate.', [
      ['s40a', 'That many goats bleated. (40a)', '[.S [.DP [.D that7 many ] goats ] bleated ]', 'Ex[(|x| = n7) & [Ay[atom(y,x) -> goat(w0,y)] & Ay[atom(y,x) -> bleat(w0,y)]]]'],
      ['s40b', 'Three geese hissed. (40b)', '[.S [.DP [.D three many ] geese ] hissed ]', 'Ex[(|x| = 3) & [Ay[atom(y,x) -> goose(w0,y)] & Ay[atom(y,x) -> hiss(w0,y)]]]'],
    ]],
    ['question', 'Two structures for the question (§8.4.2)', '“how” leaves a trace of type n. In the first tree the rest of the phrase is above “?”, which the Wh-Licensing Principle rules out, and the result is the meaning of a which-question. In the second it is back below “?”.', [
      ['s44d', 'How many goats did you buy? (44d), ruled out', '[.CP 5 [.CP how [.LP 2 [.CP [.DP [.D t_2<n> many ] goats ] [.LP 1 [.CP [.C ? t_5<s,t> ] [.S you [.VP buy t_1 ] ] ] ] ] ] ] ]', "Lp.En[number(n) & Ex[(|x| = n) & [Ay[atom(y,x) -> goat(w0,y)] & (p = Lw'.buy(w',addressee,x))]]]"],
      ['s49', 'How many goats did you buy? (49)', '[.CP 5 [.CP how [.LP 2 [.CP [.C ? t_5<s,t> ] [.S [.DP [.D t_2<n> many ] goats ] [.LP 1 [.S you [.VP buy t_1 ] ] ] ] ] ] ] ]', "Lp.En[number(n) & (p = Lw'.Ex[(|x| = n) & [Ay[atom(y,x) -> goat(w',y)] & buy(w',addressee,x)]])]"],
    ]],
  ],
});
