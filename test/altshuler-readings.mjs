/* Every logical form of every Altshuler, Parsons & Schwarzschild derivation, by
   raising (S197): what the page says of a derivation that is finished.

     node test/altshuler-readings.mjs           the checks
     node test/altshuler-readings.mjs --list    and each LF equivalent to a target and not met

   A formula is compared with a target twice. `meetsTarget` is what the page uses.
   `sameTruth` evaluates both in random models with three individuals, under the
   same assignment, and so also finds the equivalences that no rewriting sees. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'compose', 'exercises'), LIST = process.argv.includes('--list');
globalThis.window = globalThis;
for (const f of ['engine.js', 'lcformat.js', 'feedback.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'compose', f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat, B = window.ComposeFeedback;
let fails = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (!c) { fails++; console.log('  FAIL ' + m + (d !== undefined ? '\n       ' + d : '')); } };

/* ---- the models ----------------------------------------------------------- */
let seed = 20261226;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const D = [0, 1, 2], MODELS = 400;
const models = Array.from({ length: MODELS }, () => { const kept = {}, density = [0.3, 0.5, 0.7][Math.floor(rnd() * 3)]; return { val(name, type) {
  const k = name + ':' + type;
  if (kept[k] === undefined) {
    if (type === 'e') kept[k] = D[Math.floor(rnd() * 3)];
    else if (type === '⟨e,t⟩') { const s = D.map(() => rnd() < density); kept[k] = (a) => s[a]; }
    else { const s = D.map(() => D.map(() => rnd() < density)); kept[k] = (a) => (b) => s[a][b]; }
  }
  return kept[k]; } }; });
const DETS = { '∀': (r, s) => D.every((d) => !r(d) || s(d)), '∃': (r, s) => D.some((d) => r(d) && s(d)), No: (r, s) => !D.some((d) => r(d) && s(d)), The: (r, s) => { const all = D.filter(r); return all.length === 1 && s(all[0]); } };
function value(t, m, set, g) {
  switch (t.t) {
    case 'sym': return t.name in g ? g[t.name] : DETS[E.slQuantLabel(t.name)] ? (r) => (s) => DETS[E.slQuantLabel(t.name)](r, s) : m.val(t.name, E.typeToStr(set.typeEnv[t.name]));
    case 'lam': return (d) => value(t.body, m, set, Object.assign({}, g, { [t.v]: d }));
    case 'not': return !value(t.e, m, set, g);
    case 'bin': { if (t.op === '⊓') { const l = value(t.l, m, set, g), r = value(t.r, m, set, g); return (d) => l(d) && r(d); } if (t.op === '∧') return value(t.l, m, set, g) && value(t.r, m, set, g); break; }
    case 'app': return value(t.fn, m, set, g)(value(t.arg, m, set, g));
  }
  throw new Error('no value for ' + t.t + ' ' + (t.op || ''));
}
const sameTruth = (a, b, set) => models.every((m) => value(a, m, set, {}) === value(b, m, set, {}));

/* ---- the logical forms ------------------------------------------------------ */
const bare = (t) => (t.children && t.children.length ? '[' + (t.label || '') + ' ' + t.children.map(bare).join(' ') + ']' : t.word);
function lfsOf(root, set) {
  const max = F.toRaiseSL(root, set).length, out = [{ root, steps: 0 }], seen = new Set([bare(root)]);
  for (let i = 0; i < out.length; i++) {
    if (out[i].steps === max) continue;
    for (const n of F.toRaiseSL(out[i].root, set)) for (const site of F.landingSitesSL(out[i].root, n.id)) {
      const t = F.applyQRSL(out[i].root, n.id, site.id, set), k = bare(t), beside = F.solveTree(t, set)[site.id];
      if (beside && beside.type !== 't') continue;
      if (!seen.has(k)) { seen.add(k); out.push({ root: t, steps: out[i].steps + 1 }); }
    }
  }
  return out;
}

/* A. A finished derivation that is equivalent to a target is accepted, or a phrase
      in it was raised out of an island, and the page says that and not that the
      meaning is another one.
   B. Two formulas a student can reach in one exercise read the same in English only
      if they are the same formula.
   C. The formula a rule writes passes as an answer to its step, and a formula that
      is equivalent by the meaning of a quantifier or of ⊓ does not. */
let forms = 0, equal = 0, crossed = 0, written = 0, unfolded = 0; const words = {};
const flat = (s) => s.replace(/\s+/g, '');
for (const file of fs.readdirSync(DIR).filter((f) => /^aps.*\.compose\.json$/.test(f)).sort()) {
  const key = file.replace('.compose.json', ''), set = F.parseFile(fs.readFileSync(path.join(DIR, file), 'utf8'), key);
  const names = set.lexList.filter((e) => e.type === 'e' && !/^[A-Z]([a-z]+|[A-Z]+)$/.test(e.src) && !e.inWords).map((e) => e.src);
  ok(!names.length, key + ': a name with no words for it', names.join(', '));
  for (const g of set.groups) {
    const said = new Map();
    for (const p of g.problems) {
      const id = key + ' ' + g.id + '/' + p.id, read = (t) => F.readTarget(set, t).term, targets = (p.targets || []).map(read), further = (p.equivalents || []).map(read);
      if (!targets.length) continue;
      for (const f of further) ok(f && targets.some((t) => sameTruth(f, t, set)) && !targets.some((t) => F.meetsTarget(f, t) === true), id + ': a further formula has the meaning of a target, and is not met without the field');
      const base = F.parseTree(p.tree), lfs = (set.config.qr ? lfsOf(base, set) : [{ root: base }]).map((x) => { const sol = F.solveTree(x.root, set); return { root: x.root, sol, m: sol[x.root.id] }; });
      const done = lfs.filter((x) => x.m && x.m.type === 't');
      let plain = 0, over = 0; const used = new Set();
      for (const x of done) {
        forms++;
        const s = E.slToStr(x.m.term), met = targets.some((t) => F.meetsTarget(x.m.term, t) === true), also = further.findIndex((t) => F.meetsTarget(x.m.term, t) === true), cross = F.islandCrossedSL(x.root, set);
        if (also !== -1) used.add(also);
        if (met && cross) over++; if (met && !cross) plain++;
        if (cross) crossed++;
        if (!met && also === -1 && targets.some((t) => sameTruth(x.m.term, t, set))) {
          equal++;
          if (LIST) console.log(id + ' | ' + (cross ? cross.from : 'no island') + ' | ' + s);
          ok(cross && !p.crossesIsland, id + ': equivalent to a target, refused, and for no reason given', s);
          const msg = cross ? B.unmatched(set, x.m.term, p.targets, { qr: true }, [], { from: cross.from, phrase: '“it”' }) : '';
          ok(/raised out of a (relative clause|conjunction), and movement/.test(msg) && (cross.from === 'conjunction') === /Coordinate Structure Constraint/.test(msg) && !/intended meaning|Another derivation/.test(msg), id + ': the reason', msg);
        }
        const w = F.slWords(x.m.term, set);
        ok(!!w, id + ': words for ' + s);
        if (w) { const had = said.get(w); if (had) ok(E.equivACη(had, x.m.term), id + ': two formulas read the same: ' + w, E.slToStr(had) + '\n       ' + s); else said.set(w, x.m.term); }
        // C
        (function walk(n) {
          (n.children || []).forEach(walk);
          if (!(n.children || []).length || !x.sol[n.id]) return;
          const at = x.sol[n.id].term, src = E.slToStr(at), back = E.tryParse(src, 'aps');
          written++; ok(back.ok && F.sameSL(back.ast, at), id + ': the formula as it is printed is an answer', src);
          const open = E.slUnfold(at);
          if (E.toStr(open) !== E.toStr(at)) { unfolded++; ok(E.equivACη(open, at) && !F.sameSL(open, at), id + ': an unfolded formula is not the one the rule writes', src); }
        })(x.root);
      }
      ok(p.crossesIsland ? over > 0 && plain === 0 : plain > 0 && over === 0, id + ': the mark crossesIsland is on the readings only such a raising gives', plain + ' without, ' + over + ' with');
      ok(used.size === further.length, id + ': every further formula is one a derivation gives');
      p.targets.forEach((t, i) => { words[id + (i ? '#' + i : '')] = F.slWords(targets[i], set); });
    }
  }
}
ok(forms > 500 && equal >= 30 && crossed > equal, 'enough to go on: ' + forms + ', ' + equal);
if (LIST) Object.keys(words).forEach((k) => console.log(k + ' » ' + words[k]));

/* The answers to a written step that S197 stops accepting, and those it keeps */
{
  const set = F.parseFile(fs.readFileSync(path.join(DIR, 'aps5.1-tense.compose.json'), 'utf8'), 'x'), f = (s) => { const r = E.tryParse(s, 'aps'); if (!r.ok) throw new Error(s + ' ' + r.error); return r.ast; };
  const W = '[∃e: (Patient(Jack) ⊓ Fall)(e)](Past(e))';
  const same = [[W, W], ['[∃e: (Fall ⊓ Patient(Jack))(e)](Past(e))', W], ['[∃s: (Patient(Jack) ⊓ Fall)(s)](Past(s))', W], ['((Agent(Emily) ⊓ Swim) ⊓ For20)', '(Agent(Emily) ⊓ (Swim ⊓ For20))'], ['(Agent(Emily) ⊓ Swim ⊓ For20)', '((Agent(Emily) ⊓ Swim) ⊓ For20)'], ['(Past(e) & Pres(s))', '(Pres(s) & Past(e))']];
  const other = [['[∃e: Past(e)]((Patient(Jack) ⊓ Fall)(e))', W], ['[∃e: (Patient(Jack)(e) & Fall(e))](Past(e))', W], ['(Fall(e) & Patient(Jack)(e))', '(Patient(Jack) ⊓ Fall)(e)'], ['¬([∃e: Fall(e)](Past(e)))', '[No e: Fall(e)](Past(e))']];
  for (const [a, b] of same) ok(F.sameSL(f(a), f(b)), 'the same step: ' + a);
  for (const [a, b] of other) ok(E.equivACη(f(a), f(b)) && !F.sameSL(f(a), f(b)), 'equivalent, and another formula: ' + a);
  ok(!F.sameSL(f('Patient(Jack)'), f('Patient(Jill)')), 'another formula');
}
/* The wording */
{
  const say = (id) => words[id];
  ok(say('aps3.6-coordination B/i-d1') === 'Both for no x such that x is a fireman, x laughed, and for some y such that y is a policeman, y cried.', 'a conjunction of two sentences', say('aps3.6-coordination B/i-d1'));
  ok(say('aps3.6-coordination B/i-d2') === 'For no x such that x is a fireman, both x laughed and for some y such that y is a policeman, y cried.', 'a conjunction in a scope', say('aps3.6-coordination B/i-d2'));
  ok(say('aps5.1-tense G/i-d3') === 'For some e such that you are the agent of e and e is a sitting and e is at this place, e is in the future.', 'you, here', say('aps5.1-tense G/i-d3'));
}
console.log(fails ? '\nAltshuler readings: ' + fails + ' of ' + checks + ' checks failed.' : 'Altshuler readings: ' + checks + ' checks passed (' + forms + ' finished derivations, ' + crossed + ' out of an island, ' + equal + ' of those equivalent to a target).');
process.exit(fails ? 1 : 0);
