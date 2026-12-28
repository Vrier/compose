/* ===========================================================================
   COMPOSE — structures that do not compose (S91)

   LCFormat.compositionReach finds the nodes of a tree that no derivation the
   worksheet allows can compose although their daughters can be composed;
   the workspace shows a red X there and counts the derivation done. These
   checks hold it to that:

     A. THE LIBRARY — under each worksheet's own rules, a tree has such a node
        exactly when the worksheet marks it "composes": false. A false X in a
        curated worksheet would tell a student that a correct derivation fails.
     B. THE SEARCH — failures are found at the lowest node; raising, type
        shifts and the choice between a word's entries are credited; a rule
        that is switched off is not.
     C. THE WAY ON (S117) — where every rule is refused and the structure can
        still compose, LCFormat.waysOn names nodes to raise or shift. Every
        library derivation is worked by the rules, and by nothing but those
        pointers where the rules stop: each one has to be finished so. Where
        the worksheet allows neither, nothing is ever named.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'compose');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
load('engine.js');
load('lcformat.js');
load('exercises.js');
load('authoring.js');
const E = window.LC, F = window.LCFormat, D = window.LCData;

let pass = 0;
const fails = [];
function eq(what, got, want) {
  if (got === want) { pass++; return; }
  fails.push(`${what}\n    got:  ${got}\n    want: ${want}`);
}
const nodeName = (root, id) => { let found = null; (function w(n) { if (n.id === id) found = n; (n.children || []).forEach(w); })(root); return found ? (found.label || found.word || '•') : '?'; };
const failuresAt = (tree, set, allow) => { const root = F.parseTree(tree); return F.compositionReach(root, set, allow).failures.map((id) => nodeName(root, id)).join(','); };

/* ---- where a phrase can raise to: the clauses over it, and no other (S220) */
{
  const root = F.parseTree('[.S [.DP every [.NP hobbit [.CP who [.S t_1 travels ] ] ] ] [.VP fears [.DP some creature ] ] ]');
  const at = (words) => { let hit = null; (function w(n) { const kids = n.children || []; if (!hit && n.label === 'DP' && kids[0] && kids[0].word === words) hit = n; kids.forEach(w); })(root); return hit; };
  const trav = (function w(n) { return n.word === 'travels' ? n : (n.children || []).map(w).find(Boolean); })(root);
  const sites = (n) => F.landingSites(root, n.id).map((x) => x.label).join(' ');
  eq('the object lands at the sentence and not in the relative clause beside it', sites(at('some')), 'S');
  eq('the subject lands at the sentence and not inside itself', sites(at('every')), 'S');
  eq('what stands in the relative clause has all three clauses over it', sites(trav), 'S CP S');
}

/* ---- A. the library ------------------------------------------------------ */
let derivations = 0, marked = 0;
for (const f of fs.readdirSync(path.join(SRC, 'exercises')).filter((x) => x.endsWith('.compose.json')).sort()) {
  const key = f.replace(/\.compose\.json$/, '');
  const set = F.parseFile(fs.readFileSync(path.join(SRC, 'exercises', f), 'utf8'), key);
  set.key = key;
  if (set.idiom) continue;      // the aps idiom has its own account of a structure without a translation
  const allow = D.defaultAllowed(set);
  for (const g of set.groups) for (const p of g.problems) {
    derivations++;
    if (p.composes === false) marked++;
    const got = failuresAt(p.tree, set, allow);
    eq(key + ' ' + p.id + (p.composes === false ? ' (marked as not composing)' : ''), got ? 'does not compose at ' + got : 'composes', p.composes === false ? 'does not compose at ' + got : 'composes');
  }
}
if (derivations < 300) fails.push('library: only ' + derivations + ' derivations read');

/* ---- B. the search -------------------------------------------------------- */
const lc = F.parseFile([
  'Structures that do not compose',
  'constants of type e : ann jan',
  'constants of type <e,t> : laugh dog',
  'constants of type <e,<e,t>> : like',
  'variables of type e : x-z',
  'variables of type <e,t> : P Q R',
  'define Ann : ann',
  'define Jan : jan',
  'define laughed : Lx.laugh(x)',
  'define likes : Ly.Lx.like(x)(y)',
  'define dog : Lx.dog(x)',
  'define every : LP.LQ.Ax[P(x) -> Q(x)]',
  'define odd : LP.LQ.Ax[P(x) -> Q(x)]',
  'define odd : Lx.laugh(x)',
].join('\n'), 'inline');
const all = { fa: true, pm: true, nn: true, pa: true, ifa: false, shift: {}, qr: false };
eq('an argument with no slot', failuresAt('[Ann [laughed Jan]]', lc, all), '•');
eq('only the lowest node', failuresAt('[.Top [.S Ann [.VP laughed Jan]] [.X Jan]]', lc, all), 'S');
eq('a tree that composes', failuresAt('[Ann laughed]', lc, all), '');
eq('an object quantifier without raising', failuresAt('[.S Ann [.VP likes [.DP every dog]]]', lc, all), 'VP');
eq('an object quantifier with raising', failuresAt('[.S Ann [.VP likes [.DP every dog]]]', lc, Object.assign({}, all, { qr: true })), '');
eq('an object quantifier with RaiseO', failuresAt('[.S Ann [.VP likes [.DP every dog]]]', lc, Object.assign({}, all, { shift: { raiseO: true } })), '');
eq('Function Application switched off', failuresAt('[Ann laughed]', lc, Object.assign({}, all, { fa: false })), '•');
eq('the other entry of a word', failuresAt('[Ann odd]', lc, all), '');
eq('a leaf with no entry is no failure', failuresAt('[Ann sings]', lc, all), '');
eq('three daughters', failuresAt('[Ann laughed Jan]', lc, all), '•');
const json = F.parseFile(JSON.stringify({ compose: 1, title: 'x', lexicon: [{ words: ['Ann'], denotation: 'a' }],
  exercises: [{ title: 'g', items: [{ tree: '[Ann Ann]', composes: false }, { tree: '[Ann]' }] }] }), 'x');
eq('the worksheet field', json.groups[0].problems.map((p) => String(p.composes)).join(), 'false,undefined');

/* ---- C. the way on (S117) --------------------------------------------------- */
const isGQ = (t) => E.typeToStr(t).startsWith('⟨⟨e,t⟩,') && t.to === 't';
const kidsOf = (set, n) => n.children.filter((c) => F.treeIndexOf(set, c) === null && !F.isVacuous(set, c));
const binds = (set, n) => { const i = n.children.find((c) => F.treeIndexOf(set, c) !== null); return i ? F.treeIndexOf(set, i) : null; };
// work the tree bottom-up by the rules; `shifts` has the shifts put on each node
function work(set, root, shifts, allow) {
  const got = {}, before = {}, idx = F.indexTypes(set, root); let stop = null;
  (function go(n) {
    const kids = kidsOf(set, n); kids.forEach(go);
    if (stop) return;
    let m;
    if (!n.children.length) { m = F.leafMeaning(set, n, idx); if (m && m.alts) m = m.alts[0]; } else {
      const ms = kids.map((k) => got[k.id]), b = binds(set, n);
      if (ms.some((x) => !x)) return;
      if (b && ms.length === 1) m = { term: E.Lam(F.indexVar(set, b, idx[b] || 'e'), ms[0].term), type: { from: idx[b] || 'e', to: ms[0].type } };
      else { const r = F.candidateRules(ms).find((x) => x.ok && allow[x.key] !== false) || (allow.efa && [F.candidateEFA(ms)].find((x) => x && x.ok)); if (!r) { stop = n; return; } m = r.result; }
    }
    if (!m) return;
    for (const key of shifts[n.id] || []) { before[n.id] = before[n.id] || m.type; const r = F.applyShift(F.SHIFTERS.find((o) => o.key === key), m.term, m.type, set.constEnv || {}); m = { term: E.normalize(r.term), type: r.type }; }
    got[n.id] = m;
  })(root);
  return { got, before, stop };
}
let stops = 0, silent = 0;
for (const f of fs.readdirSync(path.join(SRC, 'exercises')).filter((x) => x.endsWith('.compose.json')).sort()) {
  const set = F.parseFile(fs.readFileSync(path.join(SRC, 'exercises', f), 'utf8'), f);
  if (set.idiom) continue;
  E.setNotation(set.notation || 'cc');
  const allow = window.ComposeAuthoring.allowedOn(set), ops = F.SHIFTERS.filter((o) => allow.shift && allow.shift[o.key]);
  for (const p of set.groups.flatMap((g) => g.problems)) {
    if (!p.tree) continue;
    const name = f.replace('.compose.json', '') + ' ' + p.id + ' ' + (p.gloss || ''), goal = F.rootTypes(set, p, allow), seen = new Set();
    let done = false, stopped = false, bad = '';
    const shiftsFor = (t) => F.applicableShifts(t).filter((o) => ops.includes(o)).map((o) => o.key);
    (function follow(root, shifts, raised) {
      const key = JSON.stringify([root, shifts]);
      if (done || bad || raised > 4 || seen.has(key)) return;
      seen.add(key);
      const { got, before, stop } = work(set, root, shifts, allow), put = (id, k) => follow(root, Object.assign({}, shifts, { [id]: k }), raised);
      if (!stop) {
        if (!got[root.id]) return;
        if (goal.includes(E.typeToStr(got[root.id].type))) { done = true; return; }
        if (!shifts[root.id]) shiftsFor(got[root.id].type).forEach((k) => put(root.id, [k]));
        return;
      }
      const sites = (id) => F.landingSites(root, id);
      const landed = (n) => { const up = F.findParentOf(root, n.id); return !!up && up.children.some((c) => c.id !== n.id && binds(set, c)); };
      const way = F.waysOn(set, root, stop, { typeOf: (n) => got[n.id] && got[n.id].type, before: (n) => before[n.id],
        raises: (n) => isGQ(got[n.id].type) && !landed(n) && sites(n.id).length > 0 }, allow);
      const all = way.shift.concat(way.raise, way.undo);
      if (F.compositionReach(root, set, allow).failures.includes(stop.id)) { if (!allow.qr && !ops.length && all.length) bad = 'a way on where nothing is allowed'; if (!allow.qr && !ops.length) silent++; return; }
      stopped = true;
      if (!all.length) bad = 'nothing is said at ' + stop.label;
      if (way.raise.length && !allow.qr) bad = 'raising is offered and not allowed';
      if (way.shift.some((id) => !shiftsFor(got[id].type).length)) bad = 'a shift is offered and none allowed fits';
      for (const id of way.raise) for (const x of sites(id)) follow(F.applyQR(root, id, x.id, F.raiseIndex(set, root, id)), shifts, raised + 1);
      for (const id of way.shift) if ((shifts[id] || []).length < 2) shiftsFor(got[id].type).forEach((k) => put(id, (shifts[id] || []).concat(k)));
      for (const id of way.undo) put(id, []);
    })(F.parseTree(p.tree), {}, 0);
    if (stopped) stops++;
    if (stopped || bad) eq(name + ': the pointers lead to the end', bad || (done ? 'done' : 'not finished'), 'done');
  }
}
eq('the library stops where raising or shifting is wanted', stops >= 60, true);
eq('and where neither is allowed nothing is said', silent > 0, true);
{
  const root = F.parseTree('[.S Ann [.VP likes [.DP every dog]]]'), vp = root.children[1];
  const ways = (allow, shifts) => { const a = Object.assign({}, all, allow), w = work(lc, root, shifts || {}, a);
    const r = F.waysOn(lc, root, w.stop, { typeOf: (n) => w.got[n.id] && w.got[n.id].type, before: (n) => w.before[n.id], raises: () => true }, a);
    return ['raise', 'shift', 'undo'].map((k) => r[k].map((id) => k + ' ' + nodeName(root, id)).join()).filter(Boolean).join('; '); };
  const likes = vp.children[0].id;
  eq('neither allowed', ways({}), '');
  eq('raising only', ways({ qr: true }), 'raise DP');
  eq('a shift only', ways({ shift: { raiseO: true } }), 'shift likes');
  eq('both', ways({ qr: true, shift: { raiseO: true } }), 'raise DP; shift likes');
  eq('a shift that does not help is not offered', ways({ shift: { raiseTheta: true } }), '');
  eq('a shift in the way', ways({ shift: { raiseO: true, raiseS: true } }, { [likes]: ['raiseO', 'raiseS'] }), 'undo likes');
}

if (fails.length) {
  console.log(`✗ no-composition suite: ${fails.length} failed, ${pass} passed\n`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log(`✓ no-composition suite OK — ${pass} checks (${derivations} library derivations, ${marked} marked as not composing; the search; ${stops} derivations finished by the pointers where every rule is refused)`);
