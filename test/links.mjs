/* ===========================================================================
   COMPOSE — what goes with what (S114).

   compose/links.js says which parts of the formulas in a derivation belong
   together, from marks the engine hands on through substitution. A wrong link
   teaches something false, so this suite checks the marks on every node of
   every tree in the library, and the links themselves on chosen sentences,
   written out with the lit part in «» (and in ‹› for the second colour).

     node test/links.mjs
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..'), EX = path.join(ROOT, 'compose', 'exercises');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
['engine.js', 'tiles.js', 'lcformat.js', 'exercises.js', 'links.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'compose', f), 'utf8'), { filename: f }));
const F = window.LCFormat, L = window.ComposeLinks, E = window.LC, T = window.LCTiles;

let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + String(extra).slice(0, 700) : '')); return !!c; };
const eq = (a, b, name) => ok(a === b, name, 'got   ' + a + '\n      want  ' + b);

/* ---- reading the linked HTML ------------------------------------------------ */
const plain = (h) => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function tokens(html) {
  return html.split('<span class="lk"').slice(1).map((h) => {
    const at = h.indexOf('>'), a = h.slice(0, at), g = (k) => { const m = a.match(new RegExp(' data-' + k + '="([^"]*)"')); return m ? m[1] : null; };
    return { b: g('b'), n: g('n'), v: g('v'), o: g('o'), text: plain(h.slice(at + 1).replace(/><</g, '>&lt;<')) };
  });
}
// the linked printer's output with its spans, and its line breaks, taken out
function unlinked(html) {
  const out = [], open = [];
  html.replace(/<wbr>/g, '').replace(/><</g, '>&lt;<').replace(/<\/?[a-z]+[^>]*>|[^<]+/g, (t) => {
    if (/^<\//.test(t)) { if (open.pop() !== 'lk') out.push(t); } else if (t[0] === '<') { const lk = /^<span class="lk"/.test(t); open.push(lk ? 'lk' : 't'); if (!lk) out.push(t); } else out.push(t);
    return '';
  });
  return out.join('').replace(/<\/span><span class="lx-binder">λ/g, 'λ');
}
const usual = (html) => html.replace(/><</g, '>&lt;<').replace(/<\/span><span class="lx-binder">λ/g, 'λ');

/* ---- derivations -------------------------------------------------------------- */
const files = fs.readdirSync(EX).filter((f) => f.endsWith('.json')).sort();
const load = (f) => { const p = F.parseFile(fs.readFileSync(path.join(EX, f), 'utf8'), f); const set = p.set || p; E.setNotation(set.notation || 'cc'); return set; };
const items = (set) => (set.groups || []).flatMap((g) => g.problems || g.items || []).filter((p) => p.tree);
const solved = (set, root) => { const s = F.solveTree(root, set); return (x) => (s[x.id] && s[x.id].term ? s[x.id] : null); };
const leaf = (x) => !x.children || !x.children.length;
const words = (x) => (leaf(x) ? [String(x.word)] : x.children.flatMap(words));
const find = (r, w) => { let out = null; (function go(x) { if (!out && !leaf(x) && words(x).join(' ') === w) out = x; (x.children || []).forEach(go); })(r); return out; };

/* ---- A. The linked printer, over every term of the library */
let terms = 0, nodes = 0, trees = 0, tiles = 0, untiled = 0;
for (const f of files) {
  const set = load(f);
  for (const p of items(set)) {
    const root = F.parseTree(p.tree); let m; try { m = solved(set, root); } catch (e) { continue; }
    trees++;
    const M = L.model(set, root, m);
    eq(M.lost, 0, f + ': every shown formula takes its marks: ' + p.tree);
    for (const id in M.at) {
      const r = M.at[id], sol = m(r.node); if (!sol) continue;
      nodes++;
      for (const t of [sol.term, sol.raw].filter(Boolean)) {
        terms++;
        const html = E.toLinkedHTML(t), toks = tokens(html);
        eq(unlinked(html), usual(E.toHTML(t)), f + ': the same formula: ' + E.toStr(t));
        // a token bound by a binder has the binder's variable, and each group has one binder
        const heads = {}; toks.forEach((x) => { if (x.n) { ok(!heads[x.b], f + ': one binder to a number'); heads[x.b] = x.n; } });
        for (const x of toks) if (x.b && !x.n) ok(heads[x.b] === x.text || (heads[x.b] === 'w0' && x.text === 'w'), f + ': ' + x.text + ' is bound by ' + heads[x.b] + ' in ' + E.toStr(t));
        const free = E.freeVars(t);
        for (const x of toks) if (x.v) ok(free.has(x.v), f + ': ' + x.v + ' is free in ' + E.toStr(t));
      }
      // marks change nothing that is printed, or reduced
      const mk = r.parts[0].term;
      eq(E.toStr(mk), E.toStr(sol.term), f + ': the marked term prints as the term shown');
      if (sol.raw) eq(E.toStr(E.normalize(L.mark(sol.raw, 'q'))), E.toStr(E.normalize(sol.raw)), f + ': marks leave reduction as it was');
      ok(tokens(E.toLinkedHTML(mk)).every((x) => x.o !== null), f + ': every token of a marked formula has a mark: ' + E.toStr(mk));
      // a constant comes from a word whose entry has it
      for (const x of tokens(E.toLinkedHTML(mk))) {
        if (!/^[A-Za-z][A-Za-z_]{2,}/.test(x.text) || x.b || x.n || !M.at[x.o] || !M.at[x.o].leaf) continue;
        ok(plain(E.toHTML(M.at[x.o].parts[0].term)).includes(x.text), f + ': ' + x.text + ' comes from ' + M.at[x.o].node.word);
        ok(L.within(M, x.o, id), f + ': from a word under the node');
      }
      // the pieces of the answer panel are bound as the formula is
      const P = T.model(sol.term, E), named = tokens(E.toLinkedHTML(sol.term)).filter((x) => x.b);
      if (Object.keys(P.bound).length) { tiles++; eq(Object.values(P.bound).map((x) => x.b).join(), named.map((x) => x.b).join(), f + ': pieces bound as in ' + E.toStr(sol.term)); } else if (named.length) untiled++;
    }
  }
}
ok(trees > 400 && nodes > 5000, 'the library was read', trees + ' trees, ' + nodes + ' nodes');

/* ---- B. The student's own wording of a formula */
{
  E.setNotation('cc');
  const t = L.mark(E.parse('λx.[tall(x) ∧ hobbit(x) ∧ ∃y.[knows(x, y)]]'), 'q');
  const al = (s) => L.align(t, E.parse(s));
  ok(al('λz.[tall(z) ∧ hobbit(z) ∧ ∃x.[knows(z, x)]]'), 'other variables');
  ok(al('λx.[(∃y.[knows(x, y)]) ∧ hobbit(x) ∧ tall(x)]'), 'conjuncts in another order');
  ok(!al('λx.[tall(x) ∧ hobbit(x) ∧ ∃y.[knows(y, x)]]'), 'the arguments the other way round are another formula');
  ok(!al('λx.[tall(x) ∧ hobbit(x)]'), 'a conjunct missing');
  ok(!L.align(L.mark(E.parse('λx.λy.likes(x, y)'), 'q'), E.parse('λx.λy.likes(y, x)')), 'the variables swapped');
  ok(!L.align(L.mark(E.parse('λx.∃y.likes(x, y)'), 'q'), E.parse('λx.∃x.likes(x, x)')), 'a variable captured');
  // an answer the marks cannot be laid against claims nothing
  const set = load('ch7.4-objraise.compose.json'), root = F.parseTree('[.S [.DP Gandalf ] [.VP [.V loves ] [.DP Gandalf ] ] ]');
  const m = solved(set, root), odd = (x) => (x.label === 'S' ? Object.assign({}, m(x), { term: E.parse('¬¬loves(g, g)') }) : m(x));
  const M = L.model(set, root, odd);
  eq(M.lost, 1, 'an answer of another shape is noticed');
  ok(tokens(E.toLinkedHTML(L.termAt(M, root.id, 'm'))).every((x) => x.o === root.id), 'and its parts are not laid to any word');
}

/* ---- the links, written out ------------------------------------------------- */
function show(M, link) {
  if (!link) return null;
  const c2 = (s, c) => (c === 'a' ? '«' + s + '»' : '‹' + s + '›');
  const name = (id) => { const x = M.at[id].node; return x.word || x.label; };
  const out = {};
  for (const id in M.at) for (const p of M.at[id].parts) {
    const ks = link.marks.filter((k) => k.id === id && (k.part === '*' || k.part === p.part)); if (!ks.length) continue;
    const toks = tokens(E.toLinkedHTML(p.term)), c = toks.map(() => '');
    ks.forEach((k) => L.lit(M, k, toks).forEach((y, i) => { if (y && !c[i]) c[i] = k.c; }));
    if (!c.some(Boolean)) continue;
    let s = '', run = '', cur = '';
    toks.forEach((t, i) => { if (c[i] !== cur) { s += cur ? c2(run, cur) : run; run = ''; cur = c[i]; } run += t.text; });
    const k = name(id) + (p.part === 'm' ? '' : '/' + p.part);   // the highest node of that label
    if (!(k in out)) out[k] = s + (cur ? c2(run, cur) : run);
  }
  return { say: link.say, boxes: link.boxes.map((b) => c2(name(b.id), b.c)).join(' '), out };
}
function expect(name, got, want) {
  if (!ok(got, name + ': there is a link')) return;
  if (want.say) eq(got.say, want.say, name + ': what it says');
  if (want.boxes) eq(got.boxes, want.boxes, name + ': the nodes');
  for (const k in want.at || {}) eq(got.out[k], want.at[k], name + ': at ' + k);
  if (want.only) eq(Object.keys(got.out).sort().join(' '), want.only, name + ': nothing else is lit');
}
// the token of a formula as the page reads it (readToken)
function tok(M, id, part, pick) {
  const toks = tokens(E.toLinkedHTML(L.termAt(M, id, part))), t = toks.find(pick), g = t && t.b ? toks.filter((x) => x.b === t.b) : [];
  return { id, part, b: t && t.b ? Number(t.b) : 0, v: t && t.v, o: g.length ? g[0].o : t && t.o, text: g.length ? g[0].text.replace(/[.:]\s*$/, '').trim() : '', n: Math.max(0, g.length - 1) };
}
const derive = (file, tree, raise) => {
  const set = load(file + '.compose.json'); let root = F.parseTree(tree);
  for (const w of raise || []) { const dp = find(root, w), site = F.allSNodes(root).filter((s) => F.isDominatedBy(root, s.id, dp.id))[0]; root = F.applyQR(root, dp.id, site.id, F.raiseIndex(set, root, dp.id)); }
  return { set, root, M: L.model(set, root, solved(set, root)), at: (w) => find(root, w).id };
};

/* ---- C. A raised phrase */
{
  const d = derive('ch7.4-objraise', '[.S [.DP Gandalf ] [.VP [.V loves ] [.DP [.D every ] [.NP hobbit ] ] ] ]', ['every hobbit']), M = d.M;
  const whole = { say: '“every hobbit” left the trace t₁, which the index 1 binds. Its part of the formulas above is marked.', boxes: '«DP» «1» «t_1»',
    at: { S: '«∀x.hobbit(x)→»love(g, «x»)', LP: '«λx1».love(g, «x1»)', VP: 'λx.love(x, «x1»)', t_1: '«x1»' } };
  expect('the phrase', show(M, L.nodeLink(M, d.at('every hobbit'))), whole);
  expect('its trace', show(M, L.nodeLink(M, 'qrt-1')), whole);
  expect('its index', show(M, L.nodeLink(M, 'qridx-1')), whole);
  expect('the step at the λ', show(M, L.nodeLink(M, 'qrlp-1')), { say: 'Predicate Abstraction: λx₁ binds x₁ in the formula below.', boxes: '«1» «t_1»' });
  expect('the step at the sentence', show(M, L.nodeLink(M, 'qrs-1')), { say: 'Function Application: “Gandalf loves t₁” fills the slot λY of “every hobbit”.', boxes: '«LP»' });
  expect('a free variable', show(M, L.varLink(M, tok(M, d.at('loves t_1'), 'm', (x) => x.v === 'x1'))), { say: 'x₁ is free here, and λx₁ binds it higher up.', boxes: '«1» «t_1»', at: { VP: 'λx.love(x, «x1»)' } });
  expect('the quantifier', show(M, L.varLink(M, tok(M, 'qrs-1', 'm', (x) => x.n && x.text[0] === '∀'))), { say: '∀x binds 2 occurrences of x here, and comes from “every hobbit”.', boxes: '«DP»', only: 'S', at: { S: '«∀x».hobbit(«x»)→love(g, «x»)' } });
  ok((L.nodeLink(M, d.at('hobbit')) || {}).say === 'Non-branching Node: the meaning of “hobbit” passes up unchanged.', 'a node with one daughter says that the meaning passes up (S142)', (L.nodeLink(M, d.at('hobbit')) || {}).say);
}
{
  // before anything over the phrase is composed
  const set = load('ch7.4-objraise.compose.json'); let root = F.parseTree('[.S [.DP Gandalf ] [.VP [.V loves ] [.DP [.D every ] [.NP hobbit ] ] ] ]');
  const dp = find(root, 'every hobbit'); root = F.applyQR(root, dp.id, root.id, 1);
  const m = solved(set, root), M = L.model(set, root, (x) => (leaf(x) || x.id === dp.id ? m(x) : null));
  expect('a phrase just raised', show(M, L.nodeLink(M, dp.id)), { say: '“every hobbit” left the trace t₁, which the index 1 binds.', boxes: '«DP» «1» «t_1»', only: 't_1' });
  expect('its variable', show(M, L.varLink(M, { id: 'qrt-1', part: 'm', v: 'x1' })), { say: 'x₁ is free here, and the index 1 binds it higher up.' });
  ok(L.nodeLink(M, 'qrs-1') === null, 'a node with no meaning shows no step, so nothing is given away');
}

/* ---- D. A step */
{
  const d = derive('ch7.1-adj', '[.S [.DP Pippin ] [.VP [.V is ] [.NP [.D a ] [.NP [.AP mischievous ] [.NP hobbit ] ] ] ] ]'), M = d.M;
  expect('Predicate Modification', show(M, L.nodeLink(M, d.at('mischievous hobbit'))), { say: 'Predicate Modification: a part from “mischievous” and a part from “hobbit”.', boxes: '«AP» ‹NP›', at: { AP: '«λx.mischievous(x)»' } });
  const pm = L.nodeLink(M, d.at('mischievous hobbit')), t = tokens(E.toLinkedHTML(L.termAt(M, d.at('mischievous hobbit'), 'm')));
  const c = pm.marks.filter((k) => k.under).map((k) => L.lit(M, k, t).map((y, i) => (y ? t[i].text : '')).join(''));
  eq(c.join(' | '), 'mischievous(x) | hobbit(x)', 'each conjunct from its own sister');
  expect('the argument', show(M, L.nodeLink(M, d.root.id)), { say: 'Function Application: “Pippin” fills the slot λx of “is a mischievous hobbit”.', boxes: '«DP»', at: { S: 'mischievous(«pi»)∧hobbit(«pi»)', VP: '«λx».mischievous(«x»)∧hobbit(«x»)' } });
}
{
  // a type shift: the shifted meaning is what composes, and ∃ or ∀ keeps its word
  const set = load('ch7.5-objts.compose.json'), root = F.parseTree('[.S [.DP Gandalf ] [.VP [.V loves ] [.DP [.D every ] [.NP hobbit ] ] ] ]');
  const m0 = solved(set, root), v = find(root, 'loves'), op = F.SHIFTERS.find((s) => s.key === 'raiseO'), done = {};
  const base = m0(v), sh = F.applyShift(op, base.term, base.type); done[v.id] = { term: sh.term, type: sh.type, op: 'raiseO', rule: op.name, shifted: true, baseMeaning: base, shiftChain: [{ term: sh.term, type: sh.type, op: 'raiseO', rule: op.name }] };
  const get = (x) => done[x.id] || (leaf(x) ? m0(x) : null);
  (function go(x) { (x.children || []).forEach(go); if (leaf(x) || done[x.id]) return; const r = F.candidateRules(x.children.map(get)).find((y) => y.ok && y.key !== 'pm'); if (r) done[x.id] = { term: r.result.term, type: r.result.type, rule: r.abbr }; })(root);
  const M = L.model(set, root, get);
  eq(M.lost, 0, 'a shifted derivation takes its marks');
  expect('a phrase where it stands', show(M, L.nodeLink(M, find(root, 'every hobbit').id)), { say: '“every hobbit”: its part of the formulas above is marked.', boxes: '«DP»', only: 'S VP', at: { S: '«∀y.hobbit(y)→»love(g, «y»)' } });
  expect('the step with a shifted verb', show(M, L.nodeLink(M, find(root, 'loves every hobbit').id)), { boxes: '«DP»' });
  expect('the quantifier', show(M, L.varLink(M, tok(M, root.id, 'm', (x) => x.n))), { say: '∀y binds 2 occurrences of y here, and comes from “every hobbit”.' });
}

/* ---- E. Other trees */
{
  const d = derive('ch7.4-objraise', '[.S [.DP [.D every ] [.NP [.NP hobbit ] [.CP [.C who ] [.LP 1 [.S [.DP t1 ] [.VP travels ] ] ] ] ] ] [.VP travels ] ]'), M = d.M;
  expect('a trace in a relative clause', show(M, L.nodeLink(M, Object.keys(M.at).find((id) => M.at[id].node.word === 't1'))), { say: '“who” left the trace t₁, which the index 1 binds.', boxes: '«C» «1» «t1»' });
}
{
  const d = derive('aps3.2-quantifiers', '[.VP [.DP some_y person ] [.VP [.DP every_x dish ] [.VP y [.V′ liked x ] ] ] ]'), M = d.M;
  expect('the book\'s quantifier phrase', show(M, L.nodeLink(M, d.at('some_y person'))), { say: '“some person” binds y. Its part of the formulas above is marked.', boxes: '«DP» «some_y» «y»' });
  const top = tokens(E.toLinkedHTML(L.termAt(M, d.root.id, 'm'))), k = L.nodeLink(M, d.at('some_y person')).marks.find((x) => x.id === d.root.id), y = L.lit(M, k, top);
  eq(top.map((t, i) => (y[i] ? '«' + t.text + '»' : t.text)).join('').replace(/»«/g, ''), '«[∃y: Person(y)](»[∀x: Dish(x)](Liked(x)(«y»))«)»', 'its part of the sentence, and the variable in its scope');
  expect('the book\'s free variable', show(M, L.varLink(M, tok(M, d.at('liked x'), 'm', (t) => t.v === 'x'))), { say: 'x is free here, and is bound higher up.', boxes: '«x»' });
  expect('Merge', show(M, L.nodeLink(M, d.at('liked x'))), { say: 'Merge: “x” is the argument of “liked”.' });
}
{
  const set = load('ch7.4-objraise.compose.json'), root = F.parseTree('[.S [.DP t1 ] [.VP travels ] ]'), M = L.model(set, root, solved(set, root));
  expect('nothing binds it', show(M, L.varLink(M, tok(M, root.id, 'm', (x) => x.v === 'x1'))), { say: 'x₁ is free: nothing in the tree binds it.', boxes: '«t1»' });
  ok(L.varLink(M, { id: root.id, part: 'm', v: 'g' }) === null, 'a one-letter constant is not a variable');
}

/* ---- G. A word of the lexicon and where it stands (S156) */
let wordsSeen = 0, entriesSeen = 0;
{
  const d = derive('ch7.4-objraise', '[.S [.DP Gandalf ] [.VP [.V loves ] [.DP Gandalf ] ] ]'), M = d.M;
  const two = L.leavesOf(M, ['gandalf']);
  eq(two.length, 2, 'a word that stands twice has two leaves');
  expect('an entry of the Lexicon tab', show(M, L.wordLink(M, two, 'lexicon')),
    { say: '“Gandalf” stands at 2 places in the tree, and its part of the formulas above is marked.', boxes: '«Gandalf» «Gandalf»', at: { S: 'love(«g», «g»)', VP: 'λx.love(x, «g»)' } });
  expect('one of its leaves', show(M, L.nodeLink(M, two[0])),
    { say: '“Gandalf” takes its meaning from the lexicon, and its part of the formulas above is marked.', boxes: '«Gandalf»', at: { S: 'love(«g», g)' } });
  expect('a word that stands once', show(M, L.wordLink(M, L.leavesOf(M, ['loves', 'love']), 'lexicon')),
    { say: '“loves” stands at one place in the tree, and its part of the formulas above is marked.', boxes: '«loves»' });
  eq(JSON.stringify(L.nodeLink(M, two[0]).words), '["gandalf"]', 'the link of a leaf names its word');
  ok(L.wordLink(M, L.leavesOf(M, ['frodo']), 'lexicon') === null, 'a word that is not in the tree has no link');
  // before anything is composed the word still has its places, and nothing above is claimed
  const bare = L.model(d.set, d.root, (x) => (leaf(x) ? solved(d.set, d.root)(x) : null));
  eq(L.wordLink(bare, L.leavesOf(bare, ['Gandalf']), 'lexicon').say, '“Gandalf” stands at 2 places in the tree.', 'nothing composed, nothing above');
  // a raised phrase keeps the link it had, and its words still name their entries
  const r = derive('ch7.4-objraise', '[.S [.DP Gandalf ] [.VP [.V loves ] [.DP [.D every ] [.NP hobbit ] ] ] ]', ['every hobbit']);
  eq(L.nodeLink(r.M, 'qrt-1').words, undefined, 'a trace is no word of the lexicon');
  ok(!L.isWord(r.M, 'qridx-1') && !L.isWord(r.M, 'qrt-1'), 'nor is an index');
  // the rows of the tab: the one that holds a lit word is lit, and no other
  const row = (ws) => { const a = { 'data-lexrow': JSON.stringify(ws) }; return { getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = v; }, hasAttribute: (k) => k in a, removeAttribute: (k) => { delete a[k]; }, a }; };
  const rows = [row(['Gandalf']), row(['loves', 'love']), row(['Frodo'])], doc = { querySelectorAll: () => rows };
  eq(L.paintWords(doc, L.nodeLink(M, two[0]), null), 1, 'one entry is lit for a leaf');
  ok(rows[0].a['data-lk'] === 'a' && !rows[1].a['data-lk'] && !rows[2].a['data-lk'], 'and it is the word\'s own');
  L.paintWords(doc, null, null);
  ok(rows.every((x) => !('data-lk' in x.a)), 'and goes out again');
}
for (const f of files) {
  const set = load(f);
  for (const p of items(set)) {
    const root = F.parseTree(p.tree); let m; try { m = solved(set, root); } catch (e) { continue; }
    const M = L.model(set, root, m), here = f + ': ' + p.tree.slice(0, 60);
    const inTree = new Set(); (function go(x) { if (leaf(x) && x.word) inTree.add(String(x.word).toLowerCase()); (x.children || []).forEach(go); })(root);
    // every entry the Lexicon tab lists for this tree
    for (const e of (set.lexList || []).filter((x) => x.words.some((w) => inTree.has(w.toLowerCase())))) {
      const ids = L.leavesOf(M, e.words), link = L.wordLink(M, ids, 'lexicon');
      entriesSeen++;
      if (!ids.length) continue;                    // its word stands in the tree as a trace, an index or with an entry of its own
      if (!ok(!!link && link.kind === 'word', here + ': the entry ' + e.words[0] + ' has a link')) continue;
      eq(link.boxes.map((b) => b.id).join(' '), ids.join(' '), here + ': ' + e.words[0] + ' lights its leaves and no other node');
      ok(/^“[^”]+” stands at (one place|\d+ places) in the tree(, and its part of the formulas above is marked)?\.$/.test(link.say), here + ': the sentence of ' + e.words[0], link.say);
      ok(link.marks.every((k) => M.at[k.id] && M.at[k.id].parts.length && (k.all ? ids.indexOf(k.id) !== -1 : ids.indexOf(k.under) !== -1)), here + ': ' + e.words[0] + ' marks formulas that are there');
      // what it marks above came from the word: each lit token carries the id of one of its leaves, or is bound by one that does
      for (const k of link.marks.filter((x) => x.under)) for (const part of M.at[k.id].parts) {
        const toks = tokens(E.toLinkedHTML(part.term)), y = L.lit(M, k, toks), own = new Set(toks.filter((t) => t.n && t.o === k.under).map((t) => t.b));
        ok(toks.every((t, i) => !y[i] || t.o === k.under || own.has(t.b)), here + ': what ' + e.words[0] + ' lights at ' + k.id + ' came from it');
      }
    }
    for (const id in M.at) {
      if (!L.isWord(M, id)) continue;
      wordsSeen++;
      const link = L.nodeLink(M, id), ix = F.slIndexed(M.set, M.at[id].node.word), w = String(ix ? ix.word : M.at[id].node.word).toLowerCase();
      ok(!!link && Array.isArray(link.words) && link.words.indexOf(w) !== -1, here + ': the leaf ' + w + ' names its word');
    }
  }
}
ok(wordsSeen > 1500 && entriesSeen > 1500, 'the words of the library were read', wordsSeen + ' leaves, ' + entriesSeen + ' entries');

/* ---- G2. The indices of the book's trees (S159) */
{
  const bare = (key, src) => { const d = derive(key, src); return { d, M: L.model(d.set, d.root, (x) => (leaf(x) ? solved(d.set, d.root)(x) : null)) }; };
  const id = (M, w, n) => Object.keys(M.at).filter((k) => M.at[k].leaf && M.at[k].node.word === w)[n || 0];
  const see = (M, x) => { const l = L.nodeLink(M, x); return l && l.say + ' | ' + l.boxes.map((b) => M.at[b.id].node.word || M.at[b.id].node.label).join(' '); };
  const two = '[.VP [.DP some_y person ] [.VP [.DP every_x dish ] [.VP y [.V′ liked x ] ] ] ]';
  { const { d, M } = bare('aps3.2-quantifiers', two);
    const want = '“every dish” carries the index x, which binds x in “y liked x”. | every_x DP x';
    eq(see(M, id(M, 'every_x')), want, 'an index before anything is translated');
    eq(see(M, id(M, 'x')), want, 'and from the copy');
    eq(see(M, d.at('every_x dish')), want, 'and from the phrase');
    eq(JSON.stringify(L.nodeLink(M, id(M, 'every_x')).words), '["every"]', 'the determiner lights its entry');
    ok(!L.isWord(M, id(M, 'x')), 'a copy of an index is no word of the lexicon');
    ok(L.leavesOf(M, ['every']).length === 1, 'the entry of every finds every_x'); }
  { const M = derive('aps3.2-quantifiers', two).M, l = L.nodeLink(M, id(M, 'y'));
    eq(l.boxes.map((b) => M.at[b.id].node.word || M.at[b.id].node.label).join(' '), 'some_y DP y', 'composed, the same nodes');
    ok(l.marks.some((k) => k.bn === 'y' && k.id === M.root.id), 'and the binder in the formula of the sentence'); }
  { const { M } = bare('aps3.2-quantifiers', '[.VP [.DP some_x bottle ] fell ]'); eq(see(M, id(M, 'some_x')), '“some bottle” carries the index x. The node beside it holds no x to bind. | some_x DP', 'a phrase left in place binds nothing'); }
  { const { M } = bare('aps3.4-modifiers', '[.VP she_y smiled ]'); eq(see(M, id(M, 'she_y')), 'y is free: no index in this tree binds it. | she_y', 'a pronoun that nothing binds'); }
  { const { M } = bare('aps3.4-modifiers', '[.VP [.DP every_y musician ] [.VP y [.V′ nominated herself_y ] ] ]'); eq(see(M, id(M, 'every_y')).split(' | ')[1], 'every_y DP y herself_y', 'the reflexive is bound with the copy'); }
  { const { M } = bare('aps3.4-modifiers', '[.VP Jack [.V′ met [.DP every_z [.NP actor [.CP who_x [.VP Sue [.V′ likes x ] ] ] ] ] ] ]'); eq(see(M, id(M, 'x')), '“who” carries the index x, which binds x in “Sue likes x”. | who_x x', 'the index of a relative pronoun'); }
  { const { M } = bare('aps4.1-events', '[.EP ∃_e [.VP [.θP Agent Jill ] [.V′ called [.θP Patient Jack ] ] ] ]'); ok(!/carries the index/.test(see(M, id(M, '∃_e')) || ''), 'EvExist binds in the event phrase, and nothing is said of a sister'); }
}

/* ---- H. A target and the words its parts come from (S157) */
let laid = 0, unlaid = 0, reachedN = 0;
{
  const d = derive('ch7.4-objraise', '[.S [.DP Gandalf ] [.VP [.V loves ] [.DP [.D every ] [.NP hobbit ] ] ] ]', ['every hobbit']), M = d.M;
  const t = L.layOn(M, d.root.id, F.readTarget(d.set, '∀y[hobbit(y) → love(g, y)]').term);
  ok(!!t, 'a target with its variable renamed is laid against the root');
  const toks = tokens(E.toLinkedHTML(t)), word = (o) => (M.at[o] ? (M.at[o].node.word || M.at[o].node.label) : '?');
  eq(toks.map((x) => x.text.trim() + '‹' + word(x.o) + '›').join(' '), '∀y‹every› .‹every› hobbit‹hobbit› (‹hobbit› y‹every› )‹hobbit› →‹every› love‹loves› (‹loves› g‹Gandalf› ,‹loves› y‹every› )‹loves›', 'each part of the target names its word');
  // the word's link marks the root, which the target stands at
  const hob = L.leavesOf(M, ['hobbit'])[0], k = L.nodeLink(M, hob).marks.find((x) => x.id === d.root.id);
  eq(toks.map((x, i) => (L.lit(M, k, toks)[i] ? '«' + x.text + '»' : x.text)).join('').replace(/»«/g, ''), '∀y.«hobbit(»y«)»→love(g, y)', 'a leaf lights its part of the target');
  ok(L.layOn(M, d.root.id, F.readTarget(d.set, '∀y[hobbit(y) → love(y, g)]').term) === null, 'another formula is not laid');
  ok(L.layOn(M, d.at('loves t_1') || 'none', t) === null, 'nor a node without that formula');
}
for (const f of files) {
  const set = load(f);
  if (set.idiom) continue;
  for (const p of items(set)) {
    if (!p.targets || p.targets.length !== 1) continue;
    const root = F.parseTree(p.tree); let m; try { m = solved(set, root); } catch (e) { continue; }
    const top = m(root), tg = F.readTarget(set, p.targets[0]);
    if (!top || !tg.term || F.meetsTarget(top.term, tg.term) !== true) continue;      // reached by raising or a shift: not this tree
    reachedN++;
    const M = L.model(set, root, m), t = L.layOn(M, root.id, tg.term);
    if (!t) { unlaid++; continue; }
    laid++;
    const toks = tokens(E.toLinkedHTML(t)), here = f + ': ' + p.targets[0];
    ok(E.alphaEqual(t, tg.term), here + ': the target laid is the target');
    ok(toks.every((x) => x.o === null || !!M.at[x.o]), here + ': every part names a node of the tree');
    ok(toks.some((x) => x.o && M.at[x.o] && L.isWord(M, x.o)), here + ': some part names a word');
  }
}
ok(reachedN > 150 && laid > reachedN * 0.9, 'the targets the trees reach as they stand are laid against their roots', laid + ' of ' + reachedN + ', ' + unlaid + ' not');

if (fails.length) { console.error('✗ links suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.slice(0, 25).join('\n    - ')); process.exit(1); }
console.log('✓ links suite OK — ' + n + ' checks (' + nodes + ' nodes of ' + trees + ' library trees, ' + terms + ' terms; ' + tiles + ' formulas linked in their pieces, ' + untiled + ' without; ' + wordsSeen + ' words with their entries; ' + laid + ' targets laid against their roots, ' + unlaid + ' not)');
