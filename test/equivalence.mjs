/* Formulas equivalent by laws that a step does not apply (S244): LC.equivByLogic,
   and what the page makes of it at a step, at an entry and at a finished derivation.

     node test/equivalence.mjs           the checks
     node test/equivalence.mjs --list    and each finished derivation accepted by these laws

     A. SOUND: formulas made at random, each with a second made from it by steps
        that keep or change the meaning. A pair said to be equivalent has one value
        in every model tried, with conditions that may fail, under two accounts of
        what a quantifier is worth where its scope is undefined for some individual.
     B. THE LIBRARY: every target of the default idiom and the formula of every step,
        rewritten by nine laws. What is said to be equivalent is true in the same
        models, is told 'equivalent' at a step and is accepted at the end, and no
        change of meaning is either.
     C. FINISHED DERIVATIONS: of all that raising and shifting give, one that has the
        value of a target in every model is accepted, and no other is.
     D. READINGS: no two readings of one sentence are taken for each other.
     E. Chosen cases: steps, entries, the editor's check of targets, the wording.

   The models are finite (three individuals, sums among them), and know nothing of the
   engine's rewriting. No external dependencies. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SRC = path.join(ROOT, 'compose'), DIR = path.join(SRC, 'exercises'), LIST = process.argv.includes('--list');
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
for (const f of ['engine.js', 'lcformat.js', 'exercises.js', 'readings.js', 'links.js', 'feedback.js', 'authoring.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat, B = window.ComposeFeedback, A = window.ComposeAuthoring;
let n = 0; const fails = [];
const ok = (c, m, d) => { n++; if (!c) fails.push(m + (d !== undefined ? '\n        ' + d : '')); };

/* ---- the models ------------------------------------------------------------ */
// A value is a number (an individual 1 to 3, a truth value 0 or 1), null where it is
// undefined, a function with the type of its argument, or a constant with what it has
// been applied to so far, which a place in a formula turns into a truth value and any
// other place into an individual. `strong` is the account of ∃ and ∀.
class NoModel extends Error {}
const hash = (s, seed) => { let h = 2166136261 ^ seed; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return (h ^ (h >>> 15)) >>> 0; };
const isFn = (ty) => !!(ty && typeof ty === 'object' && ty.from);
const fn = (dom, f) => Object.assign(f, { dom });
function inhabitants(ty) {
  if (!isFn(ty)) return [1, 2, 3];
  if (isFn(ty.from) || isFn(ty.to)) throw new NoModel('a quantifier over ' + E.typeToStr(ty));
  return Array.from({ length: 8 }, (_, k) => fn(ty.from, (x) => (x === null ? null : (k >> (x - 1)) & 1)));
}
const someOf = (ty, seed) => (isFn(ty) ? (!isFn(ty.from) && !isFn(ty.to) ? [inhabitants(ty)[3], inhabitants(ty)[5], inhabitants(ty)[hash('p', seed) % 8]] : [1, 2].map((k) => ({ c: '§' + k, args: [] }))) : inhabitants(ty));
function evaluate(term, types, seed, strong) {
  const truth = (v) => (v === null || typeof v === 'number' ? v : v.c ? hash(show(v), seed) % 2 : null);
  const thing = (v) => (v === null || typeof v === 'number' || typeof v === 'function' ? v : 1 + hash(show(v), seed) % 3);
  const show = (v) => (v === null ? '#' : typeof v === 'number' ? String(v) : typeof v === 'function' ? '{' + someOf(v.dom, seed).map((x) => show(truthy(v(x)))).join() + '}' : v.c + '(' + v.args.join() + ')');
  const truthy = (v) => (v && v.c ? truth(v) : v);
  const call = (f, x) => { if (f === null || x === null) return null; if (typeof f === 'function') return f(isFn(f.dom) ? x : thing(x)); if (f.c) return { c: f.c, args: f.args.concat([show(thing(x))]) }; throw new NoModel('applied'); };
  const ty = (v) => { const t = types[v]; if (t === undefined) throw new NoModel('no type for ' + v); return t; };
  const val = (e, g) => {
    switch (e.t) {
      case 'sym': return e.name in g ? g[e.name] : e.name === '⊤' ? 1 : e.name === '⊥' ? 0 : { c: e.name, args: [] };
      case 'app': return call(val(e.fn, g), val(e.arg, g));
      case 'lam': return fn(ty(e.v), (x) => { const h = { ...g, [e.v]: x }; return e.dom && truth(val(e.dom, h)) !== 1 ? null : val(e.body, h); });
      case 'not': { const x = truth(val(e.e, g)); return x === null ? null : 1 - x; }
      case 'partial': return truth(val(e.e, g)) === 1 ? 1 : null;
      case 'def': return truth(val(e.cond, g)) === 1 ? val(e.e, g) : null;
      case 'star': case 'gsum': case 'card': { const x = val(e.e, g); return x === null ? null : { c: e.t, args: [show(x)] }; }
      case 'quant': {
        if (e.q !== '∀' && e.q !== '∃') { const s = inhabitants(ty(e.v)).filter((x) => truth(val(e.body, { ...g, [e.v]: x })) === 1); return s.length === 1 ? s[0] : 1 + hash(e.q + s.map(show).join(), seed) % 3; }
        const vs = inhabitants(ty(e.v)).map((x) => truth(val(e.body, { ...g, [e.v]: x }))), stop = e.q === '∃' ? 1 : 0;
        if (strong && vs.includes(stop)) return stop;
        return vs.includes(null) ? null : vs.includes(stop) ? stop : 1 - stop;
      }
      case 'bin': {
        if (['∧', '∨', '→', '↔'].includes(e.op)) { const l = truth(val(e.l, g)), r = truth(val(e.r, g)); if (l === null || r === null) return null; return e.op === '∧' ? l & r : e.op === '∨' ? l | r : e.op === '→' ? (1 - l) | r : +(l === r); }
        const l = thing(val(e.l, g)), r = thing(val(e.r, g));
        if (l === null || r === null) return null;
        if (e.op === '⊕') return l | r;
        if (e.op === '=' || e.op === '≠') return +((show(l) === show(r)) === (e.op === '='));
        return { c: e.op, args: [show(l), show(r)] };
      }
    }
    throw new NoModel(e.t);
  };
  // the value, as a string: of a function, at every argument tried
  const whole = (v) => (typeof v === 'function' ? '{' + someOf(v.dom, seed).map((x) => whole(v(x))).join() + '}' : show(truthy(v)));
  return whole(val(term, {}));
}
// → true, false, or null where a term has something the models lack
function sameInModels(a, b, types, many) {
  const x = E.etaReduce(E.normalize(a)), y = E.etaReduce(E.normalize(b));
  try { for (let s = 1; s <= many; s++) for (const strong of [false, true]) if (evaluate(x, types, s * 7919, strong) !== evaluate(y, types, s * 7919, strong)) return false; return true; }
  catch (e) { if (e instanceof NoModel) return null; throw e; }
}

/* ---- rewriting ------------------------------------------------------------- */
const PARTS = ['fn', 'arg', 'dom', 'body', 'l', 'r', 'cond', 'e'];
const sub = (e, f) => { const o = { ...e }; for (const k of PARTS) if (o[k] && typeof o[k] === 'object') o[k] = f(o[k]); return o; };
const copy = (t) => JSON.parse(JSON.stringify(t));
// the k-th node that passes the test, changed; null where there are not so many
function nth(t, k, test, change) { let at = -1, done = false; const go = (x) => { if (!done && test(x) && ++at === k) { done = true; return change(x); } return done ? x : sub(x, go); }; const out = go(copy(t)); return done ? out : null; }
const bin = (op, l, r) => ({ t: 'bin', op, l, r }), not = (e) => ({ t: 'not', e }), is = (x, op) => x.t === 'bin' && x.op === op, quant = (x, q) => x.t === 'quant' && x.q === q;
const KEEP = {
  '∀ as ¬∃¬': [(x) => quant(x, '∀'), (x) => not({ ...x, q: '∃', body: not(x.body) })],
  '¬∃ as ∀¬': [(x) => x.t === 'not' && quant(x.e, '∃'), (x) => ({ ...x.e, q: '∀', body: not(x.e.body) })],
  '¬∃∧ as ∀→¬': [(x) => x.t === 'not' && quant(x.e, '∃') && is(x.e.body, '∧'), (x) => ({ ...x.e, q: '∀', body: bin('→', x.e.body.l, not(x.e.body.r)) })],
  'contraposition': [(x) => is(x, '→'), (x) => bin('→', not(x.r), not(x.l))],
  '→ as ¬∨': [(x) => is(x, '→'), (x) => bin('∨', not(x.l), x.r)],
  'exportation': [(x) => is(x, '→') && is(x.l, '∧'), (x) => bin('→', x.l.l, bin('→', x.l.r, x.r))],
  '∃ over a conjunct': [(x) => is(x, '∧') && quant(x.r, '∃') && !E.freeVars(x.l).has(x.r.v), (x) => ({ ...x.r, body: bin('∧', x.l, x.r.body) })],
  'De Morgan': [(x) => x.t === 'not' && is(x.e, '∧'), (x) => bin('∨', not(x.e.l), not(x.e.r))],
  'like quantifiers': [(x) => x.t === 'quant' && x.body.t === 'quant' && x.q === x.body.q && '∀∃'.includes(x.q), (x) => ({ ...x.body, body: { ...x, body: x.body.body } })],
};
const CHANGE = {
  'quantifier': [(x) => quant(x, '∀') || quant(x, '∃'), (x) => ({ ...x, q: x.q === '∀' ? '∃' : '∀' })],
  'connective': [(x) => x.t === 'bin' && '→∧∨'.includes(x.op), (x) => ({ ...x, op: x.op === '∧' ? '∨' : '∧' })],
  'arguments': [(x) => x.t === 'app' && x.fn.t === 'app' && !E.alphaEqual(x.arg, x.fn.arg), (x) => E.App(E.App(x.fn.fn, x.arg), x.fn.arg)],
  'negation': [(x) => x.t === 'not', (x) => x.e],
  'sides of →': [(x) => is(x, '→'), (x) => bin('→', x.r, x.l)],
  '↔ for →': [(x) => is(x, '→'), (x) => bin('↔', x.l, x.r)],
};

/* ---- A. formulas at random -------------------------------------------------- */
let seed = 20270102;
const rnd = (k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * k); };
const pick = (xs) => xs[rnd(xs.length)];
const TYPES = Object.fromEntries(['x', 'y', 'z'].map((v) => [v, 'e']));
const sym = (s) => ({ t: 'sym', name: s });
function formula(depth, vars) {
  const arg = () => sym(rnd(4) && vars.length ? pick(vars) : pick(['f', 'g']));
  const k = depth ? rnd(13) : rnd(4);
  if (k < 2) return E.App(sym(pick(['elf', 'sing'])), arg());
  if (k === 2) return E.App(E.App(sym('love'), arg()), arg());
  if (k === 3) return bin(pick(['=', '=', '≠']), arg(), arg());
  if (k < 6) return not(formula(depth - 1, vars));
  if (k < 9) return bin(pick(['∧', '∨', '→', '→', '↔']), formula(depth - 1, vars), formula(depth - 1, vars));
  if (k === 9) { const c = formula(0, vars), b = formula(depth - 1, vars); return rnd(2) ? { t: 'def', cond: c, e: b } : bin('∧', { t: 'partial', e: c }, b); }
  const v = pick(['x', 'y', 'z']); return { t: 'quant', q: pick(['∀', '∃']), v, body: formula(depth - 1, vars.concat([v])) };
}
let random = 0, said = 0, unsaid = 0;
const laws = Object.values(KEEP), faults = Object.values(CHANGE);
for (let i = 0; i < 12000; i++) {
  const a = formula(2 + rnd(3), []); let b = a;
  for (let s = 1 + rnd(4); s > 0; s--) { const [test, change] = pick(rnd(3) ? laws : faults); b = nth(b, rnd(3), test, change) || b; }
  if (i % 4 === 0) b = formula(2, []);
  random++;
  const claim = E.equivByLogic(a, b), fact = claim ? sameInModels(a, b, TYPES, 60) : null;
  if (claim) { said++; ok(fact === true, 'said to be equivalent, and not so in a model', E.toStr(a) + '\n        ' + E.toStr(b)); ok(E.equivByLogic(b, a), 'from one side only', E.toStr(a) + '\n        ' + E.toStr(b)); }
  else if (sameInModels(a, b, TYPES, 60) === true) unsaid++;
}
ok(said > 3000, 'enough to go on', said);

/* ---- B to D. the library --------------------------------------------------- */
const count = {}, add = (k, hit) => { const c = count[k] = count[k] || [0, 0]; c[0]++; if (hit) c[1]++; };
let steps = 0, modelled = 0, finished = 0, equal = 0, pairs = 0, changed = 0; const bylaws = [];
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.compose.json')).sort()) {
  const raw = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  if (raw.idiom) continue;
  const key = f.replace('.compose.json', ''), set = F.parseFile(JSON.stringify(raw), key), types = set.typeEnv, allow = A.allowedOn(set), seen = new Set();
  E.withNotation(set.notation || 'cc', () => {
    for (const g of set.groups) for (const p of g.problems) {
      const at = key + ' ' + p.id, goals = (p.targets || []).map((t) => F.readTarget(set, t).term).filter(Boolean);
      const sol = F.solveTree(F.parseTree(p.tree), set), terms = goals.map((t) => [t, true]).concat(Object.values(sol).filter((m) => m && m.term && m.raw).map((m) => [m.term, false]));
      for (const [t, goal] of terms) {
        const k = E.toStr(t) + goal; if (seen.has(k)) continue; seen.add(k);
        if (!goal) steps++;
        for (const [law, [test, change]] of Object.entries(KEEP)) {
          const v = nth(t, 0, test, change); if (!v) continue;
          const exact = F.judgeAnswer(v, t), says = exact !== 'no';
          if (goal && !key.startsWith('vfh')) add(law, says);
          if (!says && LIST) console.log('  not seen: ' + at + ', ' + law + ': ' + E.toStr(v));
          if (!says) continue;
          const fact = sameInModels(v, t, types, 6);
          if (fact !== null) { modelled++; ok(fact, at + ': ' + law + ', not so in a model', E.toStr(v) + '\n        ' + E.toStr(t)); }
          ok(E.equivACη(v, t) || exact !== 'ok' || F.meetsTarget(v, t) === true, at + ': ' + law + ' is taken for the step itself', E.toStr(v));
          ok(F.reachesTarget(set, v, t) === true, at + ': ' + law + ' at the end', E.toStr(v));
        }
        for (const [fault, [test, change]] of Object.entries(CHANGE)) {
          const v = nth(t, 0, test, change); if (!v) continue;
          changed++;
          if (F.judgeAnswer(v, t) !== 'no') ok(sameInModels(v, t, types, 12) === true, at + ': ' + fault + ' changed, and accepted or called equivalent', E.toStr(v) + '\n        ' + E.toStr(t));
          else n++;
        }
      }
      goals.forEach((a, i) => goals.slice(i + 1).forEach((b) => { if (p.targetsMode === 'any') return; pairs++; ok(!F.reachesTarget(set, a, b), at + ': two readings taken for one', E.toStr(a) + '\n        ' + E.toStr(b)); }));
      if (!goals.length) continue;
      for (const m of A.meaningsOf(p.tree, set, allow, { targets: p.targets }).list) {
        finished++;
        const met = goals.some((t) => F.meetsTarget(m.term, t) === true), reached = goals.some((t) => F.reachesTarget(set, m.term, t) === true), facts = goals.map((t) => sameInModels(m.term, t, types, reached ? 12 : 400));
        if (reached && !met) { bylaws.push(at + ' | ' + p.gloss + ' | ' + E.toStr(m.term)); ok(facts.includes(true) || facts.includes(null), at + ': accepted, and of another meaning', E.toStr(m.term)); }
        if (facts.includes(true)) { equal++; ok(reached, at + ': true with the target in every model, and refused', E.toStr(m.term)); }
      }
    }
  });
}
ok(finished > 700 && equal > 300 && modelled > 1000, 'enough to go on', finished + ', ' + equal + ', ' + modelled);
ok(bylaws.length > 0 && bylaws.some((x) => /Every hobbit carried every ring/.test(x)), 'ch9.5: the object raised over the subject is accepted', bylaws.join('\n        '));
if (LIST) { console.table(count); bylaws.forEach((x) => console.log('  ' + x)); }

/* ---- E. chosen cases --------------------------------------------------------- */
E.setNotation('cc');
const read = (s) => { const r = E.tryParse(s).ok ? E.tryParse(s) : E.tryParse(s, 'hk'); if (!r.ok) throw new Error(s + ': ' + r.error); return r.ast; };
const K = '∂(king(f))';
for (const [a, b] of [['¬Ex[elf(x) & sing(x)]', 'Ax[elf(x) -> ¬sing(x)]'], ['Ax Ey[love(x,y)]', '¬Ex Ay[¬love(x,y)]'], ['¬(' + K + ' ∧ sing(f))', '¬' + K + ' ∨ ¬sing(f)'],
  ['Lx.[elf(x) -> sing(x)]', 'Lx.[¬sing(x) -> ¬elf(x)]'], ['sing(f) ↔ run(f)', '[sing(f) -> run(f)] & [run(f) -> sing(f)]'], ['Ex Ee[sing(e) & ag(e,x) & x = m]', 'Ee[sing(e) & ag(e,m)]'],
  ['(king(f) : Ax[elf(x) -> love(x,f)])', K + ' ∧ ¬Ex[elf(x) & ¬love(x,f)]']]) ok(F.judgeAnswer(read(a), read(b)) === 'equivalent' && F.judgeAnswer(read(b), read(a)) === 'equivalent', 'equivalent, and sent back: ' + a + ' and ' + b, F.judgeAnswer(read(a), read(b)));
for (const [a, b] of [['Ax Ey[love(x,y)]', 'Ey Ax[love(x,y)]'], ['Ex[elf(x)] & Ex[sing(x)]', 'Ex[elf(x) & sing(x)]'], ['Ax[elf(x)] | Ax[sing(x)]', 'Ax[elf(x) | sing(x)]'], ['¬sing(f)', '¬(' + K + ' ∧ sing(f))'],
  ['Ax[elf(x) -> sing(x)]', 'Ax[sing(x) -> elf(x)]'], ['king(f) ∧ sing(f)', K + ' ∧ sing(f)'], ['Ex[∂(king(x)) ∧ sing(x)]', 'Ex[king(x) ∧ sing(x)]'], ['ιx.[elf(x)]', 'ιx.[¬elf(x)]']]) ok(F.judgeAnswer(read(a), read(b)) === 'no' && F.judgeAnswer(read(b), read(a)) === 'no', 'two meanings: ' + a + ' and ' + b);
ok(F.judgeAnswer(read('(Lx.¬¬sing(x))(f)'), read('sing(f)')) === 'equivalent' && F.judgeAnswer(read('(Lx.sing(x))(f)'), read('sing(f)')) === 'reduce', 'a redex is told of where the formula is the one of the step');
ok(!E.equivACη(read('¬¬sing(f)'), read('sing(f)')) && E.toStr(E.normalize(read('¬¬sing(f)'))) === E.toStr(read('¬¬sing(f)')), 'and nothing is rewritten');
{
  const V = { e: 'x y z', '<e,t>': 'P Q' }, set = F.parseJSON({ compose: 1, title: 'T', domain: { constants: { e: 'f' }, variables: V }, lexicon: [
    { words: ['no'], denotation: 'LP.LQ.¬Ex[P(x) & Q(x)]', studentWrites: true }, { words: ['the'], denotation: 'LP.LQ.Ex[P(x) & Ay[P(y) -> x=y] & Q(x)]', studentWrites: true }], exercises: [{ title: 'A', items: [] }] });
  const entry = (w, s) => { const r = F.checkEntry(set, set.lex[w], s); return r.ok || r.why; };
  for (const [w, s] of [['no', 'LP.LQ.Ax[P(x) -> ¬Q(x)]'], ['no', 'LP.LQ.¬Ex[Q(x) & P(x)]'], ['the', 'LP.LQ.Ex[P(x) & ¬Ey[P(y) & x≠y] & Q(x)]'], ['the', 'LP.LQ.Ex[Ay[P(y) ↔ y=x] & Q(x)]']]) ok(entry(w, s) === true, 'an entry: ' + w + ' as ' + s, entry(w, s));
  for (const [w, s] of [['no', 'LP.LQ.¬Ax[P(x) -> Q(x)]'], ['no', 'LP.LQ.Ex[P(x) & ¬Q(x)]'], ['the', 'LP.LQ.Ex[P(x) & Q(x)]'], ['the', 'LP.LQ.Ex[Ay[P(y) -> y=x] & Q(x)]']]) ok(entry(w, s) === 'meaning', 'no entry: ' + w + ' as ' + s, entry(w, s));
  const rows = (ts, mode) => A.checkTargets(ts, set, null, mode).map((r) => r.issue && r.issue.kind);
  ok(rows(['a: Ax[elf(x) -> ¬sing(x)]', 'b: ¬Ex[elf(x) & sing(x)]'])[1] === 'twice' && rows(['Ax[elf(x) -> ¬sing(x)]', '¬Ex[elf(x) & sing(x)]'], 'any')[1] !== 'twice', 'the editor says that two readings are one, and not of two forms of an answer');
}
{ // the aps idiom: an equivalent form may come of a raising that the book rules out
  const aps = F.parseFile(fs.readFileSync(path.join(DIR, 'aps3.6-coordination.compose.json'), 'utf8'), 'x'), t = (s) => E.tryParse(s, 'aps').ast;
  const a = t('[∀x: Fireman(x)](Laughed(x))'), b = t('¬([∃x: Fireman(x)](¬(Laughed(x))))');
  ok(E.equivByLogic(a, b) && F.reachesTarget(aps, a, b) === false && F.reachesTarget(null, a, b) === true, 'the aps idiom keeps to what is listed');
}
for (const [step, v, says] of [['FA', '', /Put each argument/], ['PA', 'x₁', /λx₁\.\[inner meaning\]/], ['PM', '', /Conjoin the two sisters/]]) ok(/^This formula is equivalent to the one the step gives, and it is written another way\. /.test(B.equivalent(step, v)) && says.test(B.equivalent(step, v)), 'the message at ' + step, B.equivalent(step, v));

if (fails.length) { console.error('✗ equivalence suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.slice(0, 25).join('\n    - ')); process.exit(1); }
console.log('✓ equivalence suite OK — ' + n + ' checks (' + random + ' pairs at random, ' + said + ' said to be equivalent and ' + unsaid + ' equivalent in the models and not said to be; ' + Object.values(count).reduce((a, c) => a + c[1], 0) + ' of ' + Object.values(count).reduce((a, c) => a + c[0], 0) + ' rewritten targets and ' + modelled + ' formulas tried in models; ' + changed + ' changes of meaning; ' + finished + ' finished derivations, ' + bylaws.length + ' accepted by these laws; ' + pairs + ' pairs of readings)');
