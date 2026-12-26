/* ===========================================================================
   COMPOSE — sentences with more than one reading (S113).

   compose/readings.js takes a finished derivation to the reading it gives,
   says how it was reached, and keeps what the next one can use. This suite
   derives every reading in the library, in both orders, the way a student
   does (raising a phrase to a clause, shifting a node, composing the rest),
   and checks the slots, the count, the wording and the work stored before
   S113.

     node test/readings.mjs
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..'), EX = path.join(ROOT, 'compose', 'exercises');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
['engine.js', 'lcformat.js', 'exercises.js', 'readings.js', 'links.js', 'authoring.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'compose', f), 'utf8'), { filename: f }));
const F = window.LCFormat, R = window.ComposeReadings, A = window.ComposeAuthoring, E = window.LC;
const L = window.ComposeLinks;
let laidOn = 0, notLaid = 0;

let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + String(extra).slice(0, 400) : '')); return !!c; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const leaf = (x) => !x.children || !x.children.length;
const find = (r, w) => { let out = null; (function go(x) { if (!out && !leaf(x) && x.children.length && (function ws(y) { return leaf(y) ? [y.word] : y.children.reduce((a, c) => a.concat(ws(c)), []); })(x).join(' ') === w) out = x; (x.children || []).forEach(go); })(r); return out; };

/* A derivation as the workspace makes it: `raise` moves a phrase, `shift`
   shifts the type of a word, `finish` composes what is left bottom-up. */
function begin(set, problem, kept) {
  const d = { set, base: F.parseTree(problem.tree), tree: null, meanings: Object.assign({}, kept) };
  // S155: a θ-head takes an individual after the IND shift, whichever reading is wanted
  if (A.allowedOn(set).shift.ind) { const all = []; (function go(x) { if (leaf(x)) all.push(x); (x.children || []).forEach(go); })(d.base); for (const x of all) if (/^(AGENT|THEME)$/.test(x.word || '') && !d.meanings[x.id]) shift(d, x.word, 'ind'); }
  return d;
}
const rootOf = (d) => d.tree || d.base;
const meaning = (d, x, sol) => d.meanings[x.id] || (leaf(x) ? sol[x.id] || null : null);
function raise(d, words, clause) {
  if (d.set.idiom) {          // S161: the book's raising, to any node over the phrase
    const root = rootOf(d), dp = find(root, words), tree = F.applyQRSL(root, dp.id, F.landingSitesSL(root, dp.id)[clause || 0].id, d.set);
    d.meanings = R.afterRaise(root, tree, d.meanings); d.tree = tree;
    return d;
  }
  const root = rootOf(d), dp = find(root, words), sites = F.allSNodes(root).filter((s) => F.isDominatedBy(root, s.id, dp.id));
  const tree = F.applyQR(root, dp.id, (clause ? sites[clause] : sites[0]).id, F.raiseIndex(d.set, root, dp.id));
  d.meanings = R.afterRaise(root, tree, d.meanings); d.tree = tree;
  return d;
}
function shift(d, word, key) {
  const sol = F.solveTree(rootOf(d), d.set); let at = null;
  (function go(x) { if (leaf(x) && x.word === word) at = x; (x.children || []).forEach(go); })(rootOf(d));
  const m = meaning(d, at, sol), op = F.SHIFTERS.find((s) => s.key === key), r = F.applyShift(op, m.term, m.type), chain = (m.shifted ? m.shiftChain : []).concat([{ term: r.term, type: r.type, rule: op.name, op: key }]);
  (function clear(x) { const hit = x === at || (x.children || []).map(clear).some(Boolean); if (hit) { d.meanings = Object.assign({}, d.meanings); delete d.meanings[x.id]; } return hit; })(rootOf(d));
  d.meanings = Object.assign({}, d.meanings, { [at.id]: { term: r.term, type: r.type, rule: op.name, shifted: true, op: key, baseMeaning: m.shifted ? m.baseMeaning : m, shiftChain: chain } });
  return d;
}
// Composes every node with a meaning to give; a clause of events is closed as it is in chapter 11.
function finish(d) {
  const root = rootOf(d), sol = F.solveTree(root, d.set);
  if (d.set.idiom) { (function go(x) { if (leaf(x)) return; x.children.forEach(go); if (!d.meanings[x.id] && sol[x.id]) d.meanings = Object.assign({}, d.meanings, { [x.id]: sol[x.id] }); })(root); return d; }
  (function go(x) {
    if (leaf(x)) return;
    x.children.forEach(go);
    if (d.meanings[x.id]) return;
    const idx = x.children.find((c) => F.treeIndexOf(d.set, c) !== null), kids = x.children.filter((c) => F.treeIndexOf(d.set, c) === null).map((c) => meaning(d, c, sol));
    if (kids.some((k) => !k)) return;
    let m = null;
    if (idx) m = { term: E.normalize(E.Lam('x' + F.treeIndexOf(d.set, idx), kids[0].term)), type: { from: 'e', to: kids[0].type }, rule: 'PA' };
    else { const r = F.candidateRules(kids).find((c) => c.ok); if (r) m = { term: r.result.term, type: r.result.type, rule: r.abbr }; }
    if (m && E.typeToStr(m.type) === '⟨v,t⟩' && F.allSNodes(root).some((s) => s.id === x.id)) { const op = F.SHIFTERS.find((s) => s.key === 'ec'), c = F.applyShift(op, m.term, m.type); m = { term: c.term, type: c.type, rule: op.name, shifted: true, op: 'ec', baseMeaning: m, shiftChain: [{ term: c.term, type: c.type, rule: op.name, op: 'ec' }] }; }
    if (m) d.meanings = Object.assign({}, d.meanings, { [x.id]: m });
  })(root);
  return d;
}
const top = (d) => d.meanings[rootOf(d).id];
// Enters a finished derivation as TreeView does.
function enter(problem, set, found, d) {
  const w = R.wayOf(d.base, d.tree, d.meanings), v = top(d) ? R.judge(problem, set, found, top(d).term, w.route) : { kind: 'open' };
  return { v, w, found: v.kind === 'new' ? found.concat([{ t: v.t, route: w.route, tree: d.tree, meanings: d.meanings }]) : found };
}

/* ---- A. every reading in the library -------------------------------------- */
const library = fs.readdirSync(EX).filter((f) => f.endsWith('.compose.json')).sort().map((f) => ({ key: f.replace('.compose.json', ''), set: F.parseJSON(JSON.parse(fs.readFileSync(path.join(EX, f), 'utf8'))) }));
let items = 0, readings = 0;
for (const { key, set } of library) for (const g of set.groups) for (const p of g.problems) {
  if (!R.has(p)) { ok(R.tally(p, {}) === null, key + ': only readings are counted'); continue; }
  items++;
  const name = key + ' | ' + p.gloss, base = F.parseTree(p.tree), allow = A.allowedOn(set), sol = F.solveTree(base, set), gqs = [];
  (function go(x) { const ty = sol[x.id] && sol[x.id].type; if (/^(DP|T)$/.test(x.label) && ty && E.isFun(ty) && ty.to === 't' && E.isFun(ty.from) && ty.from.to === 't') { gqs.push(x); return; } (x.children || []).forEach(go); })(base);
  const say = (x) => (leaf(x) ? [x.word] : x.children.reduce((a, c) => a.concat(say(c)), [])).join(' ');
  if (!gqs.length) { ok(false, name + ': has a quantifier', p.tree); continue; }
  const plans = [];
  if (allow.shift && allow.shift.raiseO && !allow.qr) { const v = ['trusts', 'councils', 'fears', 'loves', 'helps'].find((w) => p.tree.indexOf(w) !== -1); plans.push((d) => shift(d, v, 'raiseO'), (d) => shift(shift(d, v, 'raiseS'), v, 'raiseO')); }
  else if (key === 'montague-ptq-int') plans.push((d) => d, (d) => { raise(d, say(gqs[0])); return shift(d, 't_1', 'lift'); });      // a term phrase is lifted to stand where a verb takes one
  else if (gqs.length === 2) {
    // S204: beside a tense the event phrases are raised first, from the outermost in
    const eps = []; if (set.idiom && /\[\.TP /.test(p.tree)) (function go(x) { if (x.label === 'EP') eps.push(say(x)); (x.children || []).forEach(go); })(base);
    const ready = (d) => eps.reduce((a, w) => raise(a, w), d);
    plans.push((d) => raise(raise(ready(d), say(gqs[1])), say(gqs[0])), (d) => raise(raise(ready(d), say(gqs[0])), say(gqs[1])));
  }
  else for (let c = p.targets.length - 1; c >= 0; c--) plans.push((d) => raise(d, say(gqs[0]), c));      // one landing site to a reading (three in vfh4.1, S148)
  const inTurn = plans.map((_, i) => i);
  for (const order of [inTurn, inTurn.slice().reverse()]) {
    let found = [], kept = {}; const seen = [];
    for (const i of order) {
      const d = finish(plans[i](finish(begin(set, p, kept)))), r = enter(p, set, found, d);
      if (!ok(r.v.kind === 'new', name + ': plan ' + i + ' gives a reading', r.v.kind + ' ' + (top(d) ? E.toStr(top(d).term) : 'not finished'))) break;
      const again = R.judge(p, set, r.found, top(d).term, r.w.route);
      ok(again.kind === 'again' && again.t === r.v.t && r.found[again.at].t === r.v.t, name + ': and is known the second time');
      ok(r.w.how && !/undefined|qr/.test(r.w.how), name + ': and says how', r.w.how);
      found = r.found; seen.push(r.v.t); readings++;
      // S157: the reading just found is the one target the root meets, and it is laid against the root so that its parts name their words
      {
        const here = rootOf(d), solved = F.solveTree(here, set), M = L.model(set, here, (x) => meaning(d, x, solved));
        const met = R.slots(p, set, found).filter((x) => x.term && F.meetsTarget(top(d).term, x.term) === true);
        ok(met.length === 1, name + ': the root meets one reading and no other', met.length);
        const t = met.length ? L.layOn(M, here.id, met[0].term) : null;
        if (t) { laidOn++; ok(E.alphaEqual(t, met[0].term), name + ': the reading laid is the reading'); } else notLaid++;
      }
      kept = R.keptOf(d.base, d.tree, d.meanings);
      ok(Object.keys(kept).length > 0 && Object.keys(kept).every((id) => (!kept[id].shifted || kept[id].op === 'ind') && !!F.findNodeById(d.base, id)), name + ': something is kept, and nothing raised or shifted but a θ-head');
      ok(same(R.tally(p, { meanings: R.pack({}, found, null) }), { got: found.length, of: p.targets.length }), name + ': the list counts it');
    }
    ok(new Set(seen).size === p.targets.length, name + ': every reading is found', seen.join());
    ok(R.slots(p, set, found).every((s) => s.done && s.name), name + ': and every slot is filled');
  }
}
ok(items === 41 && readings === 166, 'the library has its readings', items + ' ' + readings);

/* ---- B. one sentence by every route --------------------------------------- */
{
  const src = JSON.parse(fs.readFileSync(path.join(EX, 'ch7.4-objraise.compose.json'), 'utf8')), set = F.parseJSON(src);
  const p = set.groups[1].problems[0], T = p.targets, NO = 0, EV = 1;
  ok(p.gloss === 'No elf trusts every human.' && /^no > every/.test(T[NO]) && /^every > no/.test(T[EV]), 'the sentence is the one expected');
  const go = (steps, kept) => finish(steps.reduce((d, s) => (s.length === 1 ? raise(d, s[0]) : shift(d, s[0], s[1])), begin(set, p, kept)));
  const E1 = ['every human'], N1 = ['no elf'], O = ['trusts', 'raiseO'], S = ['trusts', 'raiseS'];
  const table = [
    [[E1], EV, 'raise', 'every human raised'], [[E1, N1], NO, 'raise', 'every human raised, then no elf over it'], [[N1, E1], EV, 'raise', 'no elf raised, then every human over it'],
    [[O], NO, 'shift', 'RaiseO on trusts'], [[S, O], EV, 'shift', 'RaiseS, then RaiseO on trusts'], [[O, S], NO, 'shift', 'RaiseO, then RaiseS on trusts'],
    [[N1, O], NO, 'mixed', 'no elf raised, RaiseO on trusts'],
  ];
  for (const [steps, t, route, how] of table) { const d = go(steps), r = enter(p, set, [], d); ok(r.v.kind === 'new' && r.v.t === t && r.w.route === route && r.w.how === how, 'by ' + how, r.v.kind + ' ' + r.v.t + ' ' + r.w.route + ' | ' + r.w.how); }
  ok(!top(go([])) && !top(go([N1])), 'and with the object in place it does not compose');

  // both routes asked for
  const q = Object.assign({}, p, { targetsRoutes: 'both' }); let found = [];
  ok(R.total(q) === 4 && R.total(p) === 2 && R.slots(q, set, []).every((s) => s.lines.length === 2 && !s.done && s.at === null), 'four lines, two to a reading');
  let r = enter(q, set, found, go([E1])); found = r.found; r = enter(q, set, found, go([N1, E1]));
  ok(r.v.kind === 'again' && r.v.at === 0 && r.v.t === EV, 'the same line is not filled twice');
  r = enter(q, set, found, go([N1, O])); ok(r.v.kind === 'route' && r.v.t === NO, 'raising and shifting together fill neither line');
  r = enter(q, set, found, go([S, O])); found = r.found; ok(r.v.kind === 'new' && R.count(q, found) === 2, 'and the other route is another line');
  let sl = R.slots(q, set, found); ok(sl[EV].done && !sl[NO].done && sl[EV].lines.map((l) => l.at).join() === '0,1' && sl[NO].at === null, 'a reading is done when both its lines are');
  found = enter(q, set, enter(q, set, found, go([O])).found, go([E1, N1])).found; ok(R.count(q, found) === 4, 'all four');

  // only the number given
  const c = Object.assign({}, p, { targetsShown: 'count' });
  ok(same(R.slots(c, set, []).map((s) => [s.name, s.t, s.formula]), [['Reading 1', null, ''], ['Reading 2', null, '']]), 'an open slot gives nothing away');
  sl = R.slots(c, set, enter(c, set, [], go([E1])).found); ok(sl[0].name === 'every > no' && sl[0].done && sl[1].name === 'Reading 2' && sl[1].t === null, 'a reading found takes the first slot and its name');

  // what is none of the readings, and a target that cannot be read
  const one = Object.assign({}, p, { targets: [T[NO], 'other: Ax[human(x) -> elf(x)]'] }); ok(enter(one, set, [], go([E1])).v.kind === 'none', 'another meaning is none of the readings');
  const bad = Object.assign({}, p, { targets: [T[NO], 'broken: Ax[human('] }); r = enter(bad, set, [], go([E1])); ok(r.v.kind === 'new' && r.v.t === 1 && r.v.unchecked === true, 'a target that cannot be read is passed with a warning');
  ok(enter(bad, set, [], go([O])).v.t === 0 && !enter(bad, set, [], go([O])).v.unchecked, 'and never in place of one that can');

  // three readings and more
  const three = Object.assign({}, p, { targets: T.concat('neither: Ax[human(x) -> elf(x)]') }); found = enter(three, set, enter(three, set, [], go([O])).found, go([E1])).found;
  ok(R.count(three, found) === 2 && R.total(three) === 3 && R.slots(three, set, found)[2].at === null, 'a third reading has a slot of its own');

  // what is kept
  const d = go([E1]), kept = R.keptOf(d.base, d.tree, d.meanings), names = Object.keys(kept).map((id) => F.findNodeById(d.base, id).label).sort().join();
  ok(names === 'D,D,DP,DP,NP,NP,V', 'the phrases stay, the clause and the verb phrase go', names);
  const e = go([O]); ok(Object.keys(R.keptOf(e.base, null, e.meanings)).map((id) => F.findNodeById(e.base, id).label).sort().join() === 'D,D,DP,DP,NP,NP', 'and a shifted verb goes with what is over it');
  ok(top(go([E1, N1], kept)) && E.toStr(top(go([E1, N1], kept)).term) === E.toStr(top(go([E1, N1])).term), 'and the next derivation comes out the same');

  // a raise after the clause is composed: nothing over the trace is left as it was
  const f = go([O]), before = Object.keys(f.meanings).length; raise(f, 'every human');
  const over = (function go2(x) { const t = String(x.id).indexOf('qrt-') === 0; const k = (x.children || []).map(go2); const has = t || k.some(Boolean); if (has && !leaf(x) && f.meanings[x.id]) fails.push('a node over the trace keeps its meaning: ' + x.label); return has; })(f.tree);
  ok(over && Object.keys(f.meanings).length < before, 'raising clears what was composed with the phrase in place');
}
{ // S161: the same store, slots and words for the book's raising, which adds no binder
  const { set } = library.find((w) => w.key === 'aps3.2-quantifiers'), g = set.groups.find((x) => /^F\./.test(x.title)), [p, q] = g.problems;
  const a = finish(raise(raise(begin(set, p), 'every_x dish'), 'some_y person')), b = finish(raise(raise(begin(set, p), 'some_y person'), 'every_x dish'));
  const ra = enter(p, set, [], a), rb = enter(p, set, ra.found, b);
  ok(ra.v.t === 0 && ra.w.route === 'raise' && ra.w.how === 'every dish raised over ⟨_ liked _⟩, then some person over it', 'aps: some > every, in words', ra.w.how);
  ok(rb.v.t === 1 && R.count(p, rb.found) === 2, 'aps: and every > some');
  const low = finish(raise(begin(set, q), 'every_x character', 1)), high = finish(raise(begin(set, q), 'every_x character', 0));
  ok(enter(q, set, [], low).v.t === 0 && enter(q, set, [], high).v.t === 1 && /raised over ⟨/.test(enter(q, set, [], low).w.how), 'aps: the landing site is told', enter(q, set, [], low).w.how);
  const kept = R.keptOf(a.base, a.tree, a.meanings);
  ok(Object.keys(kept).some((id) => E.toStr(kept[id].term, -1, 'aps') === '[∀x: Dish(x)]') && !kept[a.base.id], 'aps: the quantifiers stay for the next reading');
  const e = begin(set, p); raise(e, 'every_x dish'); ok(!Object.keys(e.meanings).length && String(e.tree.id).indexOf('qradj-') === 0, 'aps: a phrase is raised before anything is translated');
  const whole = finish(begin(set, p)), n = Object.keys(whole.meanings).length; raise(whole, 'every_x dish'); ok(Object.keys(whole.meanings).length <= n && Object.keys(whole.meanings).length > 0, 'aps: and after, with the phrases kept');
}
{ // more than one clause: the landing site is told
  const { set } = library.find((w) => w.key === 'ch12.6-dere'), p = set.groups[2].problems[0], low = finish(raise(begin(set, p), 'a dragon', 1)), high = finish(raise(begin(set, p), 'a dragon', 0)), flat = finish(begin(set, p));
  const w = (d) => R.wayOf(d.base, d.tree, d.meanings);
  ok(w(high).how === 'a dragon raised over ⟨Gandalf believes _ rides⟩' && w(low).how === 'a dragon raised over ⟨_ rides⟩', 'a raise says which clause it went over', w(high).how + ' | ' + w(low).how);
  const kept = R.keptOf(flat.base, null, flat.meanings), left = Object.keys(kept).map((id) => F.findNodeById(flat.base, id).label).sort().join();
  ok(left === 'D,DP,DP,NP,V,VP' && !kept[flat.base.id], 'a derivation that raised nothing keeps its phrases, and is not done again', left);
  ok(w(flat).how === 'composed as it stands' && w(flat).route === 'plain' && enter(p, set, [], flat).v.t === 0 && enter(p, set, [], high).v.t === 1 && enter(p, set, [], low).v.t === 0, 'and de dicto needs none', w(flat).how);
}

/* ---- C. the store --------------------------------------------------------- */
{
  const { set } = library.find((w) => w.key === 'ch7.4-objraise'), p = set.groups[1].problems[0];
  const a = finish(raise(begin(set, p), 'every human')), b = raise(begin(set, p), 'every human');
  const old = { __scopes: [b.meanings, a.meanings], __done: [1] }, lf = { trees: { 0: b.tree, 1: a.tree }, history: { 0: [{ tree: null, meanings: {} }] } };
  const o = R.open(p, old, lf);
  ok(o.upgraded && o.found.length === 1 && o.found[0].t === 1 && o.found[0].route === 'raise' && o.found[0].tree === a.tree && same(o.now, b.meanings) && o.lf.trees.single === b.tree && o.lf.history.single.length === 1 && o.at === null, 'work from before S113: a reading confirmed is found, and the other goes on');
  const again = R.open(p, R.pack(o.now, o.found, null), o.lf); ok(!again.upgraded && same(again.now, o.now) && same(again.found, o.found), 'once');
  ok(same(R.tally(p, { meanings: old, lf }), { got: 1, of: 2 }), 'and the lists count it before it is opened');
  const c = finish(raise(raise(begin(set, p), 'every human'), 'no elf')), both = R.open(p, { __scopes: [c.meanings, a.meanings], __done: [0, 1] }, { trees: { 0: c.tree, 1: a.tree } }); ok(both.found.length === 2 && same(both.now, {}) && same(both.lf, {}), 'two confirmed leave nothing in hand');
  ok(R.open(p, {}, {}).found.length === 0 && !R.open(p, undefined, undefined).upgraded && same(R.open(p, { __scopes: [{}, {}] }, {}).now, {}), 'an empty store opens');
  const st = R.pack(a.meanings, [{ t: 1, route: 'raise', tree: a.tree, meanings: a.meanings }], 0), back = R.open(p, JSON.parse(JSON.stringify(st)), {});
  ok(back.at === 0 && same(back.now, a.meanings) && !('__found' in back.now), 'a derivation entered is known as the one in hand after a reload');
  ok(R.open(p, { __found: [{ t: 7, meanings: {} }], __now: 0 }, {}).at === null, 'a reading the worksheet no longer has is dropped');
}

/* ---- D. the editor -------------------------------------------------------- */
{
  const text = fs.readFileSync(path.join(EX, 'ch7.4-objraise.compose.json'), 'utf8'), st = A.openWorksheet(text).state, t = st.groups[1].trees[0];
  t.targetsRoutes = 'both'; t.targetsShown = 'count';
  const w = A.writeWorksheet(st), p = F.parseJSON(w).groups[1].problems[0], it = w.exercises[1].items[0];
  ok(it.targetsRoutes === 'both' && it.targetsShown === 'count' && p.targetsRoutes === 'both' && p.targetsShown === 'count' && R.total(p) === 4, 'the two settings are written and read');
  ok(A.openWorksheet(JSON.stringify(w)).state.groups[1].trees[0].targetsRoutes === 'both', 'and opened again');
  const set = A.worksheetSet({ ...st, groups: [] }), allow = A.allowedOn(set), o = { targets: ['a', 'b'] };
  const by = (x) => A.routeIssues(t.tree, set, { ...allow, ...x }, t.targets, o).map((i) => i.kind + ': ' + i.msg + ' [' + (i.fixes || []).map((f) => f.label) + ']');
  ok(same(by({ shift: { raiseO: true, raiseS: true } }), []), 'both routes reach both readings', by({ shift: { raiseO: true, raiseS: true } }).join(' / '));
  ok(same(by({ shift: { raiseO: true } }), ['noshift: Type shifting on its own does not reach “every > no”. [Switch RaiseS on]']), 'RaiseO alone does not', by({ shift: { raiseO: true } }).join(' / '));
  ok(by({ shift: {} })[0].indexOf('switched off') !== -1 && by({ qr: false, shift: { raiseO: true, raiseS: true } })[0].indexOf('noraise') === 0, 'and a route switched off is named');
  const { diagnostics } = F.parseFile(JSON.stringify({ ...w, exercises: [{ ...w.exercises[1], items: [{ ...it, targetsRoutes: 'each', targetsShown: 'all' }] }] }), 'x', { collect: true });
  ok(diagnostics.filter((x) => /targetsRoutes|targetsShown/.test(x.path || JSON.stringify(x))).length === 2, 'a value that is neither is reported', JSON.stringify(diagnostics).slice(0, 300));
}

/* ---- a shown answer (S119) --------------------------------------------------- */
{
  const m = (x) => ({ term: E.tryParse(x).ast, type: 't', rule: 'FA' }), sol = { leaf: m('f'), vp: m('run'), s: m('run(f)') };
  const given = R.give(sol, (id) => id !== 'leaf');
  ok(given.vp.given && given.s.given && !given.leaf.given && !sol.s.given, 'the steps are marked, a word is not, and the solution is left as it was');
  ok(R.hasGiven(given) && !R.hasGiven(sol) && !R.hasGiven({}) && !R.hasGiven(null), 'a derivation with a shown step is told from the student’s own');
  ok(R.hasGiven({ ...given, s: sol.s }) && !R.hasGiven({ ...given, s: sol.s, vp: sol.vp }), 'it is the student’s own once every step is worked');
  ok(R.hasGiven({ vp: { ...sol.vp, shifted: true, baseMeaning: given.vp } }), 'a shift put on a shown step does not make it the student’s');
  ok(R.hasGiven(JSON.parse(JSON.stringify(given))), 'the mark is saved with the work');
  ok(!R.hasGiven(R.pack(sol, [{ t: 0, meanings: given }], 0)), 'a reading found before is not looked into');
}

ok(laidOn > (laidOn + notLaid) * 0.8, 'the readings found are laid against the roots that gave them', laidOn + ' laid, ' + notLaid + ' not');
if (fails.length) { console.error('✗ readings suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.slice(0, 40).join('\n    - ')); process.exit(1); }
console.log('✓ readings suite OK — ' + n + ' checks (' + items + ' library sentences with two readings, derived in both orders; the routes, the slots, the store and the settings; ' + laidOn + ' readings laid against their roots, ' + notLaid + ' not)');
