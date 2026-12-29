/* ===========================================================================
   COMPOSE — grading: what finishes a derivation, and what counts as the same
   formula (S115)

     A. FINISHING — a derivation is done when its root has type t or the type
        its answer has (LCFormat.rootTypes). Every library derivation that
        composes has a meaning that finishes it, phrases included, and a tree
        that still wants a closure step is not done without it.
     B. THE SAME FORMULA — E.equivACη is compared with a second opinion written
        here (variables as distances to their binders, conjuncts sorted) on
        every step of the library: the answer with its binders renamed has to
        pass, and with one variable put under another binder it has to pass
        exactly when the second opinion says so.
     C. REDUCED — LCFormat.judgeAnswer accepts every step's answer as the app
        prints it, and sends the formula the step starts from back to be
        reduced wherever there is something to reduce (S116).
     D. THE WORKED ANSWER — Show answer works a derivation that needs type shifts
        too (LCFormat.solveShifted, S195), and never to another meaning.
     E. STEP AND TARGET AGREE — LCFormat.judgeAnswer and LCFormat.meetsTarget give
        one verdict, wherever a definedness condition stands and however it is
        written (S237): steps that are accepted never add up to a target missed.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'compose'), EX = path.join(SRC, 'exercises');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
['engine.js', 'lcformat.js', 'exercises.js', 'authoring.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f }));
const E = window.LC, F = window.LCFormat, A = window.ComposeAuthoring;

let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + String(extra).slice(0, 400) : '')); };
const ty = (t) => E.typeToStr(t);

/* ---- the second opinion on two formulas ------------------------------------ */
const PARTS = ['fn', 'arg', 'dom', 'body', 'l', 'r', 'cond', 'e'];
function canon(e, env = []) {
  const sorted = (op, xs) => '<' + op + xs.sort().join(',') + '>';
  switch (e.t) {
    case 'sym': { const i = env.lastIndexOf(e.name); return i >= 0 ? '#' + (env.length - 1 - i) : e.name; }
    case 'app': return '(' + canon(e.fn, env) + ' ' + canon(e.arg, env) + ')';
    case 'lam': return 'λ' + (e.dom ? '{' + canon(e.dom, [...env, e.v]) + '}' : '') + '.' + canon(e.body, [...env, e.v]);
    case 'quant': return e.q + '.[' + canon(e.body, [...env, e.v]) + ']';
    case 'def': return canon({ t: 'bin', op: '∧', l: { t: 'partial', e: e.cond }, r: e.e }, env);
    case 'bin': {
      if ('∧∨⊕'.includes(e.op)) { const flat = (x) => (x.t === 'bin' && x.op === e.op ? [...flat(x.l), ...flat(x.r)] : [x]); return sorted(e.op, flat(e).map((x) => canon(x, env))); }
      const l = canon(e.l, env), r = canon(e.r, env);
      return '=≠↔'.includes(e.op) ? sorted(e.op, [l, r]) : '<' + l + e.op + r + '>';
    }
    default: return e.t + '(' + canon(e.e, env) + ')';
  }
}
const same = (a, b) => canon(E.etaReduce(E.normalize(a))) === canon(E.etaReduce(E.normalize(b)));
// the formula with every binder given a name of its own
function renamed(term) {
  let k = 0;
  return (function go(e, env) {
    const o = { ...e }, inner = e.v ? { ...env, [e.v]: 'q' + (k++) } : env;
    if (e.t === 'sym' && env[e.name]) o.name = env[e.name];
    if (e.v) o.v = inner[e.v];
    for (const p of PARTS) if (e[p] && typeof e[p] === 'object') o[p] = go(e[p], inner);
    return o;
  })(term, {});
}
// each way of putting one variable under another of the binders over it
function slips(term) {
  const out = [];
  (function walk(e, env, at) {
    if (e.t === 'sym' && env.includes(e.name)) for (const v of env) if (v !== e.name) out.push([at, v]);
    const inner = e.v ? [...env, e.v] : env;
    for (const p of PARTS) if (e[p] && typeof e[p] === 'object') walk(e[p], inner, [...at, p]);
  })(term, [], []);
  return out.map(([at, v]) => { const c = JSON.parse(JSON.stringify(term)); let x = c; for (const p of at) x = x[p]; x.name = v; return c; });
}

/* ---- the library ----------------------------------------------------------- */
let finished = 0, phrases = 0, steps = 0, tried = 0, unreduced = 0;
for (const f of fs.readdirSync(EX).filter((x) => x.endsWith('.compose.json')).sort()) {
  const set = F.parseFile(fs.readFileSync(path.join(EX, f), 'utf8'), f);
  if (set.idiom) continue;
  E.setNotation(set.notation || 'cc');
  const allow = A.allowedOn(set);
  for (const p of set.groups.flatMap((g) => g.problems)) {
    if (!p.tree || p.composes === false) continue;
    const name = f.replace('.compose.json', '') + ' ' + p.id + ' ' + (p.gloss || '');
    const types = F.rootTypes(set, p, allow), targets = (p.targets || []).map((t) => F.readTarget(set, t).term);
    const list = A.meaningsOf(p.tree, set, allow, { targets: p.targets || [] }).list;
    const done = (m) => types.includes(ty(m.type));
    ok(targets.length ? targets.every((t) => list.some((m) => done(m) && F.meetsTarget(m.term, t) === true)) : list.some(done), name + ' cannot be finished', types.join(' or ') + '; found ' + list.map((m) => ty(m.type)).join(', '));
    finished++; if (types.length > 1) phrases++;
    const root = F.parseTree(p.tree), solved = F.solveTree(root, set);
    for (const id in solved) {
      const m = solved[id];
      if (!m || !m.term || !m.raw) continue;
      const answer = E.normalize(m.raw), other = renamed(answer);
      steps++;
      const typed = E.tryParse(E.toStr(answer), set.notation);
      ok(F.judgeAnswer(answer, m.term) === 'ok' && typed.ok && F.judgeAnswer(typed.ast, m.term) === 'ok', name + ': the reduced answer is refused', E.toStr(answer));
      const reducible = !E.isNormal(m.raw);
      ok(F.judgeAnswer(m.raw, m.term) === (reducible ? 'reduce' : 'ok'), name + ': the unreduced answer is accepted', E.toStr(m.raw));
      if (reducible) unreduced++;
      ok(E.equivACη(other, answer) && E.equivACη(answer, other), name + ': renaming the binders is refused', E.toStr(other));
      for (const s of slips(other)) { tried++; const want = same(s, answer); ok(E.equivACη(s, answer) === want && E.equivACη(answer, s) === want, name + (want ? ': refused' : ': accepted wrongly'), E.toStr(s) + '  for  ' + E.toStr(answer)); }
    }
  }
}
ok(unreduced > 500, 'the library has steps to reduce', unreduced);

/* ---- D. the worked answer where a shift is part of it ----------------------- */
let byShift = 0;
for (const f of fs.readdirSync(EX).filter((x) => x.endsWith('.compose.json')).sort()) {
  const read = F.parseFile(fs.readFileSync(path.join(EX, f), 'utf8'), f), set = read.set || read;
  if (set.idiom) continue;
  E.setNotation(set.notation || 'cc');
  const allow = window.LCData.defaultAllowed(set);
  for (const p of set.groups.flatMap((g) => g.problems)) {
    if (!p.tree || p.composes === false) continue;
    const root = F.parseTree(p.tree), goals = (p.targets || []).map((t) => F.readTarget(set, t).term).filter(Boolean);
    if (F.solveTree(root, set)[root.id]) continue;
    const full = F.solveShifted(root, set, allow, goals);
    if (!full) continue;
    byShift++;
    ok(!goals.length || goals.some((t) => F.meetsTarget(full[root.id].term, t) === true), f + ' ' + p.id + ': the worked answer is another meaning', E.toStr(full[root.id].term));
    ok(Object.keys(full).every((id) => !full[id].shifted || allow.shift[full[id].op]), f + ' ' + p.id + ': a shift the worksheet does not have');
  }
}
ok(byShift >= 102, 'the derivations worked with type shifts', byShift);
ok(phrases >= 35, 'the library has its phrases', phrases);

/* ---- E. a definedness condition, at a step and against a target ------------- */
const mapped = (e, f) => { const o = { ...e }; for (const p of PARTS) if (o[p] && typeof o[p] === 'object') o[p] = mapped(o[p], f); return f(o); };
const and = (l, r) => ({ t: 'bin', op: '∧', l, r });
const withPartial = (e) => mapped(e, (x) => (x.t === 'def' ? and({ t: 'partial', e: x.cond }, x.e) : x));
const withColon = (e) => mapped(e, (x) => (x.t !== 'bin' || x.op !== '∧' ? x : x.l.t === 'partial' ? { t: 'def', cond: x.l.e, e: x.r } : x.r.t === 'partial' ? { t: 'def', cond: x.r.e, e: x.l } : x));
const reducedInPlace = (e) => { let cur = e; for (let i = 0, s; i < 500 && (s = E.betaStep(cur)); i++) cur = s; return cur; };   // β alone: no condition moves
let conditions = 0;
for (const f of fs.readdirSync(EX).filter((x) => x.endsWith('.compose.json')).sort()) {
  const set = F.parseFile(fs.readFileSync(path.join(EX, f), 'utf8'), f);
  if (set.idiom) continue;
  E.setNotation(set.notation || 'cc');
  const allow = window.LCData.defaultAllowed(set);
  for (const p of set.groups.flatMap((g) => g.problems)) {
    const goals = (p.targets || []).map((t) => F.readTarget(set, t).term).filter(Boolean);
    if (!p.tree || p.composes === false || !goals.length) continue;
    const root = F.parseTree(p.tree), sol = F.solveTree(root, set)[root.id] ? F.solveTree(root, set) : F.solveShifted(root, set, allow, goals) || {};
    const m = sol[root.id];
    if (!m || !goals.some((t) => F.meetsTarget(m.term, t) === true)) continue;
    const forms = [withPartial(m.term), withColon(m.term), withPartial(reducedInPlace(m.raw || m.term)), withColon(reducedInPlace(m.raw || m.term))];
    if (E.toStr(forms[0], 0, 'hk') === E.toStr(forms[1], 0, 'hk')) continue;      // no condition in it
    for (const a of forms) {
      conditions++;
      ok(F.judgeAnswer(a, m.term) === 'ok', f + ' ' + p.id + ': the last step refuses its condition written another way', E.toStr(a));
      ok(goals.some((t) => F.meetsTarget(a, t) === true), f + ' ' + p.id + ': accepted at the step and refused at the target', E.toStr(a));
    }
  }
}
ok(conditions >= 250, 'the library has its definedness conditions', conditions);

/* ---- chosen cases ---------------------------------------------------------- */
E.setNotation('cc');
const ws = (items) => F.parseFile(JSON.stringify({ compose: 1, title: 'T', domain: { constants: { e: 'm' }, variables: { e: 'x y z', v: "e e'", '<e,t>': 'P Q', '<v,t>': 'V' } },
  lexicon: [{ words: ['Mia'], denotation: 'm' }, { words: ['cat'], denotation: 'Lx.cat(x)' }, { words: ['runs'], denotation: 'Lx.Le.run(e,x)' }], exercises: [{ title: 'A', items }] }), 'T');
const goal = (item, shift) => { const set = ws([item]); return F.rootTypes(set, set.groups[0].problems[0], { shift: shift || {} }).join(' '); };
ok(goal({ tree: '[.NP cat ]', targets: ['Lx.cat(x)'] }) === 't ⟨e,t⟩', 'a phrase ends in the type of its target');
ok(goal({ tree: '[.NP cat ]' }) === 't ⟨e,t⟩' && goal({ tree: '[.DP Mia ]' }) === 't e', 'and with no target in its own');
ok(goal({ tree: '[.S Mia runs ]', targets: ['Ee[run(e,m)]'] }, { 'ec-v': true }) === 't', 'a clause with an event to close ends in t');
ok(goal({ tree: '[.S Mia runs ]' }, { 'ec-v': true }) === 't' && goal({ tree: '[.S Mia runs ]' }) === 't ⟨v,t⟩', 'with no target it waits for closure only where the worksheet has it');
const eq = (a, b) => E.equivACη(E.tryParse(a).ast, E.tryParse(b).ast) && E.equivACη(E.tryParse(b).ast, E.tryParse(a).ast);
ok(!eq('Lx.fear(x, Iy.orc(x))', 'Lx.fear(x, Ix.orc(x))') && eq('Lx.fear(x, Iy.orc(y))', 'Lx.fear(x, Ix.orc(x))'), 'a binder that reuses a letter binds its own variable');
ok(!eq('Ax[elf(x) -> Ex[hobbit(x) & love(x,x)]]', 'Ax[elf(x) -> Ey[hobbit(y) & love(x,y)]]'), 'a captured variable is another formula');
ok(!eq('Lx.f(x,y)', 'Ly.f(y,y)') && !eq('Lx.f(x,y)', 'Lx.f(x,z)') && eq('Lx.f(x,y)', 'Lz.f(z,y)'), 'a free variable is itself and no other');

const judge = (a, b) => F.judgeAnswer(E.tryParse(a).ast, E.tryParse(b).ast);
ok(judge('(Lx.run(x))(f)', 'run(f)') === 'reduce' && judge('run(f)', 'run(f)') === 'ok' && judge('(Lx.run(x))(g)', 'run(f)') === 'no', 'an unreduced answer is told apart from a wrong one');
ok(judge('Lx.[(Ly.cat(y))(x) & grey(x)]', 'Lx.[cat(x) & grey(x)]') === 'reduce' && judge('Lz.[grey(z) & cat(z)]', 'Lx.[cat(x) & grey(x)]') === 'ok' && judge('cat', 'Lx.cat(x)') === 'ok', 'a redex inside the answer counts, and a predicate by its name is reduced');
// S237: both checks, on pairs that mean the same and pairs that do not
const read = (s) => { const r = E.tryParse(s).ok ? E.tryParse(s) : E.tryParse(s, 'hk'); if (!r.ok) throw new Error(s + ': ' + r.error); return r.ast; };
const both = (a, b) => [[a, b], [b, a]].map(([x, y]) => (F.judgeAnswer(read(x), read(y)) === 'ok') + ' ' + F.meetsTarget(read(x), read(y))).join(' ');
const K = '∂(king(f))';
for (const [a, b] of [['sleep(f) ↔ happy(f)', 'happy(f) ↔ sleep(f)'], ['sleep(f) = happy(f)', 'happy(f) = sleep(f)'],
  ['¬(' + K + ' ∧ happy(f))', '¬(king(f) : happy(f))'], ['sleep(g) ∨ (' + K + ' ∧ happy(f))', 'sleep(g) ∨ (king(f) : happy(f))'],
  ['sleep(g) → (' + K + ' ∧ happy(f))', 'sleep(g) → (king(f) : happy(f))'], [K + ' ∧ ¬happy(f)', '¬(' + K + ' ∧ happy(f))'],
  ['¬(' + K + ' ∧ (∂(wise(f)) ∧ happy(f)))', '∂(wise(f)) ∧ (' + K + ' ∧ ¬happy(f))'], ['Ax[elf(x) -> (' + K + ' ∧ love(x,f))]', K + ' ∧ Ax[elf(x) -> love(x,f)]']]) ok(both(a, b) === 'true true true true', 'one meaning at a step and at a target: ' + a + ' and ' + b, both(a, b));
for (const [a, b] of [['sleep(f) → happy(f)', 'happy(f) → sleep(f)'], ['sleep(f) ↔ happy(f)', 'sleep(f) ↔ king(f)'], ['¬(king(f) ∧ happy(f))', '¬(king(f) : happy(f))'], ['¬happy(f)', '¬(king(f) : happy(f))'],
  ['¬(∂(king(g)) ∧ happy(f))', '¬(king(f) : happy(f))'], ['¬' + K + ' ∧ happy(f)', '¬(' + K + ' ∧ happy(f))'], ['Ex[∂(king(x)) ∧ happy(x)]', 'Ex[∂(king(f)) ∧ happy(x)]']]) ok(both(a, b) === 'false false false false', 'two meanings at a step and at a target: ' + a + ' and ' + b, both(a, b));

if (fails.length) { console.error('✗ grading suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.slice(0, 25).join('\n    - ')); process.exit(1); }
console.log('✓ grading suite OK — ' + n + ' checks (' + finished + ' library derivations can be finished, ' + phrases + ' of them phrases; ' + steps + ' answers with their binders renamed, ' + tried + ' with a variable misplaced, ' + unreduced + ' left unreduced; ' + conditions + ' with a definedness condition written another way)');
