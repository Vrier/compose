/* ===========================================================================
   COMPOSE — a stress test of the equivalence check (S235), for the table in
   the paper on arXiv.

   Every target of the published worksheets of the default idiom is changed in
   eighteen ways. Five keep its meaning by the laws a step goes by, nine keep it by
   other laws of logic (S244), and four change it. Each variant is graded
   by three checkers: identity of the printed strings, alpha-equivalence of the
   terms as they stand, and COMPOSE's own (LCFormat.meetsTarget). The last
   columns say what a student is told who types the variant as an answer
   (LCFormat.judgeAnswer): accepted, sent back to be reduced, sent back as equivalent
   and another formula, or refused, and of the refused ones how many are told what is wrong (ComposeFeedback).

     node scripts/equivalence-stress.mjs [--json]

   It ends with an error if a variant that keeps the meaning is not recognised,
   or one that changes it is, or one of either kind is called equivalent. The worksheets held back from the site (vfh) are
   left out, and so are those of the aps idiom, whose formulas have a logic of
   their own. No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'compose');
globalThis.window = globalThis;
for (const f of ['engine.js', 'lcformat.js', 'feedback.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat, B = window.ComposeFeedback;

/* ---- the changes ------------------------------------------------------ */
const PARTS = ['fn', 'arg', 'dom', 'body', 'l', 'r', 'cond', 'e'];
const COMMUTES = ['∧', '∨', '=', '≠', '↔'];
const clone = (x) => JSON.parse(JSON.stringify(x));
let fresh = 0;
const newName = () => 'w' + (++fresh);
const sub = (e, f) => { const o = { ...e }; for (const k of PARTS) if (o[k] && typeof o[k] === 'object') o[k] = f(o[k]); return o; };
const some = (e, test) => test(e) || PARTS.some((k) => e[k] && typeof e[k] === 'object' && some(e[k], test));

function rename(e, env = {}) {
  if (e.t === 'sym') return env[e.name] ? { t: 'sym', name: env[e.name] } : e;
  if (!e.v) return sub(e, (c) => rename(c, env));
  const v = newName(), inner = { ...env, [e.v]: v };
  return { ...sub(e, (c) => rename(c, inner)), v };
}
const swap = (e) => { const o = sub(e, swap); return o.t === 'bin' && COMMUTES.includes(o.op) ? { ...o, l: o.r, r: o.l } : o; };
const swapped = (t) => (some(t, (n) => n.t === 'bin' && COMMUTES.includes(n.op)) ? swap(t) : null);
// a constant taken out of the term, which is then applied to it
function redex(t) {
  const free = [...E.freeVars(t)], c = free.find((n) => n.length > 1) || free[0];
  if (!c) return null;
  const v = newName();
  return E.App(E.Lam(v, E.subst(t, c, E.Sym(v))), E.Sym(c));
}
const eta = (t) => { if (t.t !== 'lam') return null; const v = newName(); return E.Lam(v, E.App(t, E.Sym(v))); };
// the first node that passes the test, changed; null where there is none
function first(t, test, change) {
  let done = false;
  const go = (n) => { if (done) return n; if (test(n)) { done = true; return change(n); } return sub(n, go); };
  const out = go(t);
  return done ? out : null;
}
const bin = (op, l, r) => ({ t: 'bin', op, l, r }), not = (e) => ({ t: 'not', e }), is = (n, x) => n.op === x || n.q === x;
// φ ∧ φ is no case of the connective changed: with ∨ it means the same
const VARIANTS = [
  ['Variables renamed', true, (t) => rename(t)],
  ['Operands swapped', true, swapped],
  ['Unreduced beta-redex', true, redex],
  ['Eta-expanded', true, eta],
  ['First three together', true, (t) => { const r = redex(t); return r && rename(swap(r)); }],
  ['All as not-some-not', 'law', (t) => first(t, (n) => is(n, '∀'), (n) => not({ ...n, q: '∃', body: not(n.body) }))],
  ['Not-some as all-not', 'law', (t) => first(t, (n) => n.t === 'not' && is(n.e, '∃'), (n) => ({ ...n.e, q: '∀', body: not(n.e.body) }))],
  ['Not-some-and as all-if', 'law', (t) => first(t, (n) => n.t === 'not' && is(n.e, '∃') && is(n.e.body, '∧'), (n) => ({ ...n.e, q: '∀', body: bin('→', n.e.body.l, not(n.e.body.r)) }))],
  ['Contraposition', 'law', (t) => first(t, (n) => is(n, '→'), (n) => bin('→', not(n.r), not(n.l)))],
  ['If as not-or', 'law', (t) => first(t, (n) => is(n, '→'), (n) => bin('∨', not(n.l), n.r))],
  ['Exportation', 'law', (t) => first(t, (n) => is(n, '→') && is(n.l, '∧'), (n) => bin('→', n.l.l, bin('→', n.l.r, n.r)))],
  ['Some over a conjunct', 'law', (t) => first(t, (n) => is(n, '∧') && is(n.r, '∃') && !E.freeVars(n.l).has(n.r.v), (n) => ({ ...n.r, body: bin('∧', n.l, n.r.body) }))],
  ['De Morgan', 'law', (t) => first(t, (n) => n.t === 'not' && is(n.e, '∧'), (n) => bin('∨', not(n.e.l), not(n.e.r)))],
  ['Like quantifiers', 'law', (t) => first(t, (n) => n.t === 'quant' && n.body.t === 'quant' && n.q === n.body.q && n.q !== 'ι', (n) => ({ ...n.body, body: { ...n, body: n.body.body } }))],
  ['Quantifiers exchanged', false, (t) => first(t, (n) => n.t === 'quant' && '∀∃'.includes(n.q), (n) => ({ ...n, q: n.q === '∀' ? '∃' : '∀' }))],
  ['Connective changed', false, (t) => first(t, (n) => n.t === 'bin' && (n.op === '→' || ('∧∨'.includes(n.op) && !E.alphaEqual(n.l, n.r))), (n) => ({ ...n, op: n.op === '∧' ? '∨' : '∧' }))],
  ['Arguments swapped', false, (t) => first(t, (n) => n.t === 'app' && n.fn.t === 'app' && !E.alphaEqual(n.arg, n.fn.arg), (n) => E.App(E.App(n.fn.fn, n.arg), n.fn.arg))],
  ['Negation dropped', false, (t) => first(t, (n) => n.t === 'not', (n) => n.e)],
];

/* ---- the library ----------------------------------------------------------- */
const stats = VARIANTS.map(([name, keeps]) => ({ name, keeps, n: 0, string: 0, alpha: 0, compose: 0, accepted: 0, reduce: 0, equivalent: 0, refused: 0, named: 0 }));
let sheets = 0, targets = 0;
const wrong = [];
const EX = path.join(SRC, 'exercises');
for (const f of fs.readdirSync(EX).filter((x) => x.endsWith('.compose.json') && !x.startsWith('vfh')).sort()) {
  const set = F.parseFile(fs.readFileSync(path.join(EX, f), 'utf8'), f.replace('.compose.json', ''));
  if (set.idiom) continue;
  sheets++;
  E.withNotation(set.notation || 'cc', () => {
    for (const group of JSON.parse(fs.readFileSync(path.join(EX, f), 'utf8')).exercises) for (const item of group.items || group.derivations || []) for (const text of item.targets || []) {
      const t = F.readTarget(set, text).term;
      if (!t) { wrong.push(f + ': a target that cannot be read, ' + text); continue; }
      targets++;
      VARIANTS.forEach(([name, keeps, make], i) => {
        const v = make(clone(t));
        if (!v) return;
        const s = stats[i], same = F.meetsTarget(v, t) === true, told = F.judgeAnswer(v, t);
        s.n++;
        if (E.toStr(v) === E.toStr(t)) s.string++;
        if (E.alphaEqual(v, t)) s.alpha++;
        if (same) s.compose++;
        if (told === 'ok') s.accepted++; else if (told === 'reduce') s.reduce++; else if (told === 'equivalent') s.equivalent++; else { s.refused++; if (B.diagnose(set, v, t, {})) s.named++; }
        if (keeps === 'law' ? told === 'no' : same !== keeps || (told !== 'no') !== keeps || told === 'equivalent') wrong.push(f + ': ' + name + ', ' + E.toStr(v) + ' for ' + text);
      });
    }
  });
}

/* ---- the table ------------------------------------------------------------- */
if (process.argv.includes('--json')) console.log(JSON.stringify({ sheets, targets, stats, wrong }, null, 1));
else {
  const cols = ['n', 'string', 'alpha', 'compose', 'accepted', 'reduce', 'equivalent', 'refused', 'named'];
  const row = (name, xs) => name.padEnd(24) + xs.map((x) => String(x).padStart(10)).join('');
  console.log(targets + ' targets in ' + sheets + ' worksheets\n');
  console.log(row('', cols));
  for (const keeps of [true, 'law', false]) {
    console.log(keeps === 'law' ? 'Meaning kept, by laws a step does not go by' : keeps ? 'Meaning kept' : 'Meaning changed');
    const rows = stats.filter((s) => s.keeps === keeps);
    rows.forEach((s) => console.log(row('  ' + s.name, cols.map((c) => s[c]))));
    console.log(row('  Total', cols.map((c) => rows.reduce((a, s) => a + s[c], 0))));
  }
}
if (wrong.length) { console.error('\n' + wrong.length + ' graded wrongly:\n' + wrong.slice(0, 20).join('\n')); process.exit(1); }
