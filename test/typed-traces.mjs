/* ===========================================================================
   COMPOSE — traces with a type of their own (S147)

   A trace is of type e unless the tree writes another after it: t_1<s> for a
   world, t_1<s,t> for a proposition, and w_1<s> for a world pronoun. These
   checks hold:

     A. THE LEAF — what is read as a typed trace, and what is refused.
     B. THE VARIABLE — each index has one variable and one type in a tree.
     C. DERIVATIONS — overt world variables (three readings of an indefinite
        under an attitude verb), interrogatives and a high trace, each worked
        by the solver, the editor's search and the red X's search alike.
     D. ROUND THE TREE — links, cards, feedback, the editor's messages, LaTeX.

   The sentences and entries are written for this file. No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '..', 'compose');
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { getElementById: () => null, createElement: () => ({ style: {}, appendChild() {} }), querySelector: () => null, addEventListener() {} };
window.LC_FILES = {}; window.LC_ORDER = [];
for (const f of ['engine.js', 'lcformat.js', 'exercises.js', 'links.js', 'cards.js', 'feedback.js', 'readings.js', 'authoring.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat, L = window.ComposeLinks, C = window.ComposeCards, B = window.ComposeFeedback, A = window.ComposeAuthoring;

let n = 0; const fails = [];
const ok = (name, cond, extra) => { n++; if (!cond) fails.push(name + (extra ? ' — ' + extra : '')); return cond; };
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), 'got ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want));
const ty = (t) => (t == null ? null : E.typeToStr(t));
E.setNotation('hk');

const sheet = (over) => Object.assign({
  compose: 1, id: 'typed-traces', title: 'T', notation: 'hk',
  domain: { multiLetterNames: true, constants: { e: 'nora ida' }, variables: { e: 'x y z', s: "w0 w w' w''", st: 'p q', et: 'P Q X Y', '<<s,t>,t>': 'K' } },
  lexicon: [
    { words: ['Nora'], denotation: 'nora' }, { words: ['Ida'], denotation: 'ida' },
    { words: ['a'], denotation: 'LX.LY.Ex[X(x) & Y(x)]' },
    // predicates that take a world as their first argument
    { words: ['rival'], denotation: 'Lw.Lx.rival(w,x)' }, { words: ['resign'], denotation: 'Lw.Lx.resign(w,x)' },
    { words: ['wants'], denotation: "Lw.Lp.Lx.Aw'[bul(w,x,w') -> p(w')]" },
    // predicates evaluated at w0, for Intensional Function Application
    { words: ['resigned'], denotation: 'Lx.resign(w0,x)' }, { words: ['met'], denotation: 'Ly.Lx.meet(w0,x,y)' }, { words: ['judge'], denotation: 'Lx.judge(w0,x)' },
    { words: ['must'], denotation: "Lp.Aw'[acc(w0,w') -> p(w')]" },
    { words: ['who'], denotation: 'LX.Ex[human(w0,x) & X(x)]' }, { words: ['Q'], denotation: 'Lp.Lq.[p = q]' },
    { words: ['ANS'], denotation: "LK.Lw'.Ap[K(p) -> [p(w0) <-> p(w')]]" },
    { words: ['knows'], denotation: "Lp.Lx.Aw'[dox(w0,x,w') -> p(w')]" },
  ],
  rules: { composition: { functionApplication: true, nonBranchingNodes: true, predicateModification: true, predicateAbstraction: true, intensionalFunctionApplication: true } },
  exercises: [{ id: 'a', title: 'A', items: [{ id: 'one', tree: '[.S Nora resigned ]' }] }],
}, over || {});
const set = F.parseJSON(sheet());
for (const l of set.lexList) ok('the entry of ' + l.words[0] + ' reads', !l.err, l.err);
const allow = { fa: true, nn: true, pm: true, pa: true, ifa: true, qr: false, shift: {} };

/* ---- A. the leaf --------------------------------------------------------- */
const read = (w, s) => { const t = F.traceOf(s || set, w); return t ? t.idx + ' ' + ty(t.type) : null; };
eq('a plain trace', [read('t_1'), read('t12')], ['1 null', '12 null']);
eq('typed traces', [read('t_1<s>'), read('t2<s>'), read('t_1<s,t>'), read('t_1<st>'), read('t_3<<e,t>,t>'), read('t_3<s,<<e,t>,t>>')], ['1 s', '2 s', '1 ⟨s,t⟩', '1 ⟨s,t⟩', '3 ⟨⟨e,t⟩,t⟩', '3 ⟨s,⟨⟨e,t⟩,t⟩⟩']);
eq('a world pronoun', [read('w_1<s>'), read('w_1<e>'), read('w_1'), read('w1')], ['1 s', null, null, null]);
eq('types that cannot be read', ['t_1<>', 't_1<e,>', 't_1<<e,t>', 't_1<e>>', 't_1<1>'].map((w) => read(w)), [null, null, null, null, null]);
eq('the aps idiom has none', read('t_1<s>', { idiom: 'aps' }), null);
eq('as shown', ['t_1<s>', 't2<s,t>', 'w_12<s>', 't_1', 'Nora', 'w_1'].map(F.plainLeaf), ['t_1', 't_2', 'w₁₂', 't_1', 'Nora', 'w_1']);

/* ---- B. the variable ----------------------------------------------------- */
eq('its letter', ['e', 's', E.parseType('<s,t>'), E.parseType('<<e,t>,t>'), 'v', null].map((t) => F.indexVar(set, '1', t)), ['x1', 'w1', 'p1', 'x1', 'x1', 'x1']);
eq('index 0 of a world is not the world of evaluation', F.indexVar(set, '0', 's'), 'x0');
eq('a declared constant keeps its name', F.indexVar({ constEnv: { p1: 'e' } }, '1', E.parseType('<s,t>')), 'x1');
eq('a Lambda Calculator file keeps x', F.indexVar({ syntax: 'lc' }, '1', 's'), 'x1');
const oneType = F.parseTree('[.S 1 [.S [.VP resign t_1 ] [.VP resign w_1<s> ] ] ]');
eq('one written type serves the index', Object.entries(F.indexTypes(set, oneType)).map(([k, t]) => k + ' ' + ty(t)), ['1 s']);

/* ---- C. derivations ------------------------------------------------------ */
const D = [
  ['indefinite under wants: narrow scope, embedded world', '[.TP 1 [.TP Nora [.VP [.V wants t_1<s> ] [.CP 2 [.TP [.DP a [.NP rival w_2<s> ] ] [.VP resign t_2<s> ] ] ] ] ] ]', "Lw.Aw'[bul(w,nora,w') -> Ex[rival(w',x) & resign(w',x)]]"],
  ['the third reading: narrow scope, matrix world', '[.TP 1 [.TP Nora [.VP [.V wants t_1<s> ] [.CP 2 [.TP [.DP a [.NP rival w_1<s> ] ] [.VP resign t_2<s> ] ] ] ] ] ]', "Lw.Aw'[bul(w,nora,w') -> Ex[rival(w,x) & resign(w',x)]]"],
  ['wide scope, matrix world', '[.TP 1 [.TP [.DP a [.NP rival w_1<s> ] ] [.LP 3 [.TP Nora [.VP [.V wants t_1<s> ] [.CP 2 [.TP t_3 [.VP resign t_2<s> ] ] ] ] ] ] ] ]', "Lw.Ex[rival(w,x) & Aw'[bul(w,nora,w') -> resign(w',x)]]"],
  ['a constituent question', '[.CP 1 [.CP who [.CP 2 [.CP [.C Q t_1<s,t> ] [.TP Ida [.VP met t_2 ] ] ] ] ] ]', "Lp.Ex[human(w0,x) & p = Lw'.meet(w',ida,x)]"],
  ['a polar question', '[.CP 1 [.CP [.C Q t_1<s,t> ] [.TP Ida resigned ] ] ]', "Lp.[p = Lw'.resign(w',ida)]"],
  ['an embedded question', '[.TP Nora [.VP knows [.CP ANS [.CP 1 [.CP [.C Q t_1<s,t> ] [.TP Ida resigned ] ] ] ] ] ]', "Aw'[dox(w0,nora,w') -> Ap[(p = Lw''.resign(w'',ida)) -> [p(w0) <-> p(w')]]]"],
  ['a subject with a high trace', '[.TP [.DP a judge ] [.LP 1 [.TP must [.VP t_1<<e,t>,t> resigned ] ] ] ]', "Aw'[acc(w0,w') -> Ex[judge(w0,x) & resign(w',x)]]"],
];
for (const [name, src, goal] of D) {
  const tree = F.parseTree(src), sol = F.solveTree(tree, set), root = sol[tree.id], t = E.tryParse(goal, 'hk');
  if (!ok(name + ': its goal reads', t.ok, t.error) || !ok(name + ': it composes', !!root)) continue;
  ok(name + ': it means what it should', E.equivACη(root.term, E.normalize(t.ast)), E.toStr(root.term));
  ok(name + ': no step is left to reduce', Object.values(sol).every((m) => !m || E.isNormal(m.term)));
  eq(name + ': nothing fails', F.compositionReach(tree, set, allow).failures, []);
  const all = A.meaningsOf(src, set, allow);
  ok(name + ': the editor finds the same meaning', all.list.some((m) => E.equivACη(m.term, root.term) && ty(m.type) === ty(root.type)), all.list.map((m) => E.toStr(m.term)).join(' | '));
  const d = A.diagnoseTree(src, set, allow);
  ok(name + ': the editor has no complaint', d.ok && !d.issues.length, JSON.stringify(d.issues));
  // every step, as a student meets it: the answer as printed is read back and accepted, with its type
  const types = F.indexTypes(set, tree), M = L.model(set, tree, (x) => sol[x.id] || null);
  eq(name + ': every formula is linked', M.lost, 0);
  (function go(x) {
    x.children.forEach(go);
    const m = sol[x.id]; if (!m) return;
    const back = E.tryParse(E.toStr(m.term), 'hk'), at = name + ' at ' + (x.label || x.word);
    ok(at + ': the formula shown can be typed', back.ok && F.judgeAnswer(back.ast, m.term) === 'ok', E.toStr(m.term));
    const g = B.typeOf(set, E.normalize(m.term), E.normalize(m.term), m.type, types);
    ok(at + ': its type is never doubted', !g || (!g.clash && E.typeEqual(g.type, m.type)), JSON.stringify(g));
    for (const step of [false, true]) { const spec = { node: x.id, step }, link = L.nodeLink(M, x.id, step); if (link) { const c = C.cardOf(M, link, spec, true); ok(at + ': a card', !!c && !!c.title && !/<|x₁ .*type s/.test(c.title), JSON.stringify(c && c.title)); } }
  })(tree);
}
// S148: an index that binds nothing carries its type itself
{ const src = '[.TP 1 [.TP Nora [.VP [.V wants t_1<s> ] [.CP 2<s> [.TP Ida [.VP resign w_1<s> ] ] ] ] ] ]', tree = F.parseTree(src), m = F.solveTree(tree, set)[tree.id];
  ok('a typed index over nothing', !!m && E.equivACη(m.term, E.parse("Lw.Aw'[bul(w,nora,w') -> resign(w,ida)]")), m && E.toStr(m.term));
  ok('the editor composes it too', A.meaningsOf(src, set, allow).list.length === 1 && !A.diagnoseTree(src, set, allow).issues.length, JSON.stringify(A.diagnoseTree(src, set, allow).issues));
  eq('shown as the index', [F.plainLeaf('2<s>'), F.treeIndexOf(set, { word: '2<s>', children: [] }), F.treeIndexOf(set, { word: '2<s,>', children: [] })], ['2', '2', null]);
  eq('its type is compared with its trace\'s', F.typedLeafIssues(set, F.parseTree('[.S 1<s,t> [.S Nora [.VP resign t_1<s> ] ] ]')).length, 1); }
// S148: Extensionalizing Function Application, where the worksheet asks for it
{ const on = F.parseJSON(sheet({ rules: { composition: Object.assign({ extensionalizingFunctionApplication: true }, sheet().rules.composition) } })), src = '[.TP [.DP a judge ] [.LP 1 [.TP must [.VP t_1<s,<<e,t>,t>> resigned ] ] ] ]', tree = F.parseTree(src);
  const goal = E.parse("Aw'[acc(w0,w') -> Ex[judge(w',x) & resign(w',x)]]"), m = F.solveTree(tree, on)[tree.id];
  ok('EFA composes a trace of an intensional type', !!m && E.equivACη(m.term, goal), m && E.toStr(m.term));
  ok('and not where it is off', !F.solveTree(tree, set)[tree.id] && F.compositionReach(tree, set, allow).failures.length === 1);
  ok('the editor names the rule that is missing', A.diagnoseTree(src, set, allow).issues.some((i) => /Extensionalizing Function Application/.test(i.msg)), JSON.stringify(A.diagnoseTree(src, set, allow).issues));
  ok('the editor finds the meaning', A.meaningsOf(src, on, Object.assign({}, allow, { efa: true })).list.some((x) => E.equivACη(x.term, goal)));
  ok('the file keeps it', on.config.efa === true && A.openWorksheet(JSON.stringify(sheet({ rules: { composition: { extensionalizingFunctionApplication: true } } }))).state.rules.efa === true);
  const sol = F.solveTree(tree, on), M = L.model(on, tree, (x) => sol[x.id] || null); eq('and its formulas are linked', M.lost, 0);
  const vp = (function find(x) { return x.label === 'VP' ? x : x.children.map(find).find(Boolean); })(tree); ok('with a card for the rule', C.cardOf(M, L.nodeLink(M, vp.id, true), { node: vp.id, step: true }, true).title === 'Extensionalizing Function Application');
  ok('refused with the types named', /⟨s,⟨σ,τ⟩⟩/.test(F.candidateEFA([{ term: E.Sym('a'), type: 'e' }, { term: E.Sym('b'), type: 'e' }]).reason)); }
// without the types the first of these stops, as it did before S147
{ const t = F.parseTree(D[0][1].replace(/w_(\d)<s>/g, 't_$1').replace(/<s>/g, '')); ok('traces of type e do not stand in for worlds', !F.solveTree(t, set)[t.id]); }
// a raise in a tree with a world index takes a new index of type e
{ const t = F.parseTree(D[0][1]), dp = (function find(x) { return x.label === 'DP' ? x : x.children.map(find).find(Boolean); })(t), i = F.raiseIndex(set, t, dp.id);
  eq('a raised phrase takes an index of its own', i, 3);
  const top = t.children[1], raised = F.applyQR(t, dp.id, top.id, i), m = F.solveTree(raised, set)[raised.id];
  ok('raised out of the clause its world pronoun is bound in, the pronoun is left free', !!m && E.freeVars(m.term).has('w2'), m && E.toStr(m.term)); }

// the engine under them: a proposition put in for a variable is applied and
// reduced, and the H&K notation writes a bound w0 as it writes its occurrences
eq('the one-point laws leave nothing to reduce', E.toStr(E.normalize(E.parse("Ap[(p = Lw'.resign(w',ida)) -> p(w'')]")), 0, 'hk'), "resign(w'', ida)");
{ const t = E.parse('Lp.[p = Lw0.resign(w0,ida)]'), plain = (s) => s.replace(/<[^>]+>/g, '').replace(/\s/g, '');
  eq('a bound w0, in text', E.toStr(t, 0, 'hk'), 'λp.p = (λw.resign(w, ida))');
  eq('a bound w0, on the page', plain(E.toHTML(t, -1, 'hk')), 'λp.p=(λw.resign(w,ida))');
  eq('a bound w0 in the other notation', E.toStr(t, 0, 'cc'), 'λp.p = (λw0.resign(w0, ida))'); }

/* ---- D. round the tree --------------------------------------------------- */
{ const src = D[1][1], tree = F.parseTree(src), sol = F.solveTree(tree, set), M = L.model(set, tree, (x) => sol[x.id] || null);
  const leaf = (w) => (function find(x) { return x.word === w ? x : x.children.map(find).find(Boolean); })(tree);
  eq('the world pronoun is bound by the matrix index', L.varLink(M, { id: leaf('w_1<s>').id, part: 'm', v: 'w1' }).say, 'w₁ is free here, and λw₁ binds it higher up.');
  const card = (w) => { const id = leaf(w).id; return C.cardOf(M, L.nodeLink(M, id), { node: id }, false); };
  eq('the card of a world pronoun', [card('w_1<s>').kicker, card('w_1<s>').title].map(String).includes('w₁'), true);
  eq('the card of a typed trace', card('t_2<s>').title, 't₂');
  ok('LaTeX leaves the type off the word', !/t\\_1<s>/.test(F.derivationToLaTeX(tree, sol)) && /t\\_1\}/.test(F.derivationToLaTeX(tree, sol))); }
{ const un = B.unmatched(set, E.parse('resign(w1,ida)'), ['resign(w0,ida)'], {}); ok('a free world is named as it is shown', /“w₁” is free/.test(un), un); }
{ const at = (tree) => F.parseJSON(sheet({ exercises: [{ id: 'a', title: 'A', items: [{ id: 'one', tree }] }] }), 'T', { collect: true }).diagnostics.filter((d) => d.level === 'error').map((d) => d.message);
  eq('a tree with typed traces is valid', at(D[0][1]), []);
  const twice = '[.S 1 [.S [.VP resign t_1<s> ] [.VP Q t_1<s,t> ] ] ]', bad = '[.S 1 [.S Nora [.VP resign t_1<s,> ] ] ]';
  ok('an index with two types is an error', at(twice).some((m) => /index 1 has two types/.test(m)), JSON.stringify(at(twice)));
  ok('an unreadable type is an error', at(bad).some((m) => /cannot be read/.test(m)), JSON.stringify(at(bad)));
  const says = A.diagnoseTree(bad, set, allow).issues;
  ok('the editor says so once, and not that a word is missing', says.length === 1 && /cannot be read/.test(says[0].msg), JSON.stringify(says)); }

if (fails.length) { console.error('✗ typed traces suite FAILED — ' + fails.length + ' of ' + n + ' checks:\n  ' + fails.slice(0, 40).join('\n  ')); process.exit(1); }
console.log('✓ typed traces suite OK — ' + n + ' checks (' + D.length + ' derivations: world variables, interrogatives, a high trace)');
