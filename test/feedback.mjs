/* ===========================================================================
   COMPOSE — what is wrong with an answer (S120)

   compose/feedback.js says why an answer cannot be read, and what is wrong with
   one that can. Checked on every written step of the library:

     A. READING — the walk over the tokens agrees with the reader: it has nothing
        to say about any answer the reader takes, and a reason of its own for
        nearly every one it refuses, when one symbol is taken out or put in.
     B. MISTAKES — the right answer with one typical mistake in it (made here, by
        a list of its own) is given a reason, and a reason that names a place
        names one in the answer. The right answer itself is never faulted.
     C. chosen cases, word for word, and the time a diagnosis takes.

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
['engine.js', 'lcformat.js', 'exercises.js', 'feedback.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f }));
const E = window.LC, F = window.LCFormat, B = window.ComposeFeedback;
const show = process.argv.includes('--show');

let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + String(extra).slice(0, 300) : '')); };
const clone = (x) => JSON.parse(JSON.stringify(x));

/* ---- typical mistakes, made on the right answer ----------------------------- */
const PARTS = ['fn', 'arg', 'dom', 'body', 'l', 'r', 'cond', 'e'];
function mistakes(ans, raw, rule) {
  const out = [], add = (kind, t) => out.push([kind, t]);
  const at = (p, f) => { const c = { r: clone(ans) }; let x = c, k = 'r'; for (const q of p) { x = x[k]; k = q; } x[k] = f(x[k]); return c.r; };
  (function go(e, p, env) {
    if (e.t === 'bin' && '∧∨→'.includes(e.op)) { for (const o of '∧∨→') if (o !== e.op) add('connective', at(p, (x) => ({ ...x, op: o }))); add('part left out', at(p, (x) => x.l)); }
    if (e.t === 'bin' && e.op === '→') add('conditional turned', at(p, (x) => ({ ...x, l: x.r, r: x.l })));
    if (e.t === 'quant' && '∀∃'.includes(e.q)) add('quantifier', at(p, (x) => ({ ...x, q: x.q === '∀' ? '∃' : '∀' })));
    if (e.t === 'not') add('negation left out', at(p, (x) => x.e));
    if (e.t === 'app' && e.fn.t === 'app') { add('arguments turned', at(p, (x) => ({ ...x, arg: x.fn.arg, fn: { ...x.fn, arg: x.arg } }))); add('argument dropped', at(p, (x) => ({ ...x.fn, arg: x.arg }))); }
    if (e.t === 'sym' && env.includes(e.name)) for (const v of new Set(env)) if (v !== e.name) add('variable', at(p, (x) => ({ ...x, name: v })));
    if (e.t === 'sym' && !env.includes(e.name) && e.name.length > 3) add('spelling', at(p, (x) => ({ ...x, name: x.name.slice(0, -2) + x.name.slice(-1) })));
    const inner = e.v ? [...env, e.v] : env;
    for (const q of PARTS) if (e[q] && typeof e[q] === 'object') go(e[q], [...p, q], inner);
  })(ans, [], []);
  if (ans.t === 'lam') add('λ left out', ans.body);
  if (raw && raw.t === 'app' && raw.fn.t === 'lam') { add('argument not put in', raw.fn.body); add('function alone', raw.fn); if (raw.fn.body.t === 'lam') add('other λ', E.Lam(raw.fn.v, E.App(E.Lam(raw.fn.body.v, raw.fn.body.body), raw.arg))); }
  return out.map(([k, t]) => [k, E.normalize(t)]).filter(([, t]) => !E.equivACη(t, ans));
}

/* ---- the library ------------------------------------------------------------ */
const kinds = {}, silent = {}, sample = {};
let steps = 0, wrong = 0, named = 0, broken = 0, own = 0, slowest = 0, total = 0, noted = new Set(), typed1 = 0, same = 0;
for (const f of fs.readdirSync(EX).filter((x) => x.endsWith('.compose.json')).sort()) {
  const set = F.parseFile(fs.readFileSync(path.join(EX, f), 'utf8'), f);
  if (set.idiom) continue;
  E.setNotation(set.notation || 'cc');
  for (const p of set.groups.flatMap((g) => g.problems)) {
    if (!p.tree) continue;
    const root = F.parseTree(p.tree), sol = F.solveTree(root, set), idx = F.indexTypes(set, root);
    (function visit(node) {
      node.children.forEach(visit);
      const m = sol[node.id];
      if (!node.children.length || !m || m.rule === 'NN' || !m.raw) return;
      const name = f.replace('.compose.json', '') + ' ' + p.id + ' ' + (node.label || '•');
      const ans = E.normalize(m.raw), src = E.toStr(ans);
      const kids = node.children.filter((c) => F.treeIndexOf(set, c) === null && !F.isVacuous(set, c)).map((c) => sol[c.id]);
      const step = { rule: m.rule, raw: m.raw, type: m.type, sisters: m.rule === 'PM' ? kids.map((k) => k.term) : null, inner: m.rule === 'PA' ? kids[0].term : null, v: m.rule === 'PA' ? 'x' + m.idx : null, traces: idx };
      steps++;
      ok(B.unreadable(set, src) === null && B.diagnose(set, ans, m.term, step) === null, name + ': the right answer is faulted', src);
      const ty = B.typeOf(set, ans, E.normalize(m.term), m.type, idx);
      if (ty && !ty.clash) typed1++; else if (show) (sample.untyped = sample.untyped || []).push(name + ' ' + src + ' ' + E.typeToStr(m.type));
      // A. one symbol out, one symbol in
      if (!noted.has(src)) {
        noted.add(src);
        const chars = [...src], tries = [];
        chars.forEach((c, i) => { if (!/\s/.test(c) && (chars.length < 24 || i % 2 === chars.length % 2)) tries.push(chars.slice(0, i).concat(chars.slice(i + 1)).join('')); });
        '()[]∧→¬,.λ'.split('').forEach((c, k) => { for (let i = k % 9; i <= chars.length; i += 9) tries.push(chars.slice(0, i).concat(c, chars.slice(i)).join('')); });
        for (const t of tries) {
          const read = E.tryParse(t, set.notation), says = B.unreadable(set, t);
          ok(read.ok === (says === null), name + ': the walk and the reader disagree', t + '  →  ' + says);
          if (!read.ok) { broken++; if (says !== B.GENERAL) own++; else (sample.general = sample.general || []).push(t); }
        }
      }
      // B. one mistake
      for (const [k, t] of mistakes(ans, m.raw, m.rule)) {
        const typed = E.tryParse(E.toStr(t), set.notation);
        if (!typed.ok || E.equivACη(typed.ast, m.term)) continue;
        if (F.judgeAnswer(typed.ast, m.term) === 'equivalent') { same++; continue; }   // S244: no mistake, and told what it is
        const t0 = performance.now(), d = B.diagnose(set, typed.ast, m.term, step), ms = performance.now() - t0;
        total += ms; if (ms > slowest) slowest = ms;
        wrong++;
        if (!d) { silent[k] = (silent[k] || 0) + 1; (sample[k] = sample[k] || []).push(name + ' ' + m.rule + ':  ' + E.toStr(typed.ast) + '   for   ' + src); continue; }
        named++;
        ok(!/^(connective|quantifier|conditional turned|negation left out|part left out)$/.test(k) || !/^(type|clash)$/.test(d.kind), name + ': a type is blamed for ' + k, d.msg);
        const kk = k + ' → ' + d.kind; kinds[kk] = (kinds[kk] || 0) + 1; if (!sample[kk]) sample[kk] = [E.toStr(typed.ast) + '   for   ' + src + '\n        ' + d.msg];
        if (/^(variable|swapped|extrapart|turned)$/.test(d.kind)) { const q = (d.msg.match(/“([^”]*)”/g) || []).map((x) => x.slice(1, -1).replace(/ …$/, '')), whole = E.toStr(E.normalize(typed.ast)); ok(q.every((x) => whole.includes(x)), name + ': it points at something that is not in the answer', d.msg + '   ' + whole); }
        ok(!/undefined|null|NaN|\[object/.test(d.msg) && /[.…]$/.test(d.msg), name + ': a message is badly made', d.msg);
      }
    })(root);
  }
}
if (show) { console.log({ typed1, steps, broken, own, wrong, named, silent, slowest: slowest.toFixed(1), mean: (total / wrong).toFixed(2) }); Object.entries(kinds).sort((a, b) => b[1] - a[1]).forEach(([k, c]) => console.log(String(c).padStart(6), k, '\n       ', sample[k] && sample[k][0])); Object.keys(silent).forEach((k) => console.log('SILENT', k, silent[k], '\n   ', sample[k].slice(0, 4).join('\n    '))); console.log('UNTYPED', (sample.untyped || []).length, (sample.untyped || []).slice(0, 6)); console.log('GENERAL', (sample.general || []).length, (sample.general || []).filter((x) => !x.includes('|')).slice(0, 12)); }
ok(named / wrong > 0.99, 'nearly every mistake made here is given a reason', named + ' of ' + wrong);
ok(own / broken > 0.98, 'nearly every unreadable answer is given a reason of its own', own + ' of ' + broken);
ok(slowest < 400, 'a diagnosis takes no time to speak of', slowest);

/* ---- chosen cases ------------------------------------------------------------ */
E.setNotation('cc');
const set = F.parseFile(JSON.stringify({ compose: 1, title: 'T', domain: { constants: { e: 'f g' }, variables: { e: 'x y z', '<e,t>': 'P Q' } },
  lexicon: [{ words: ['Frodo'], denotation: 'f' }], exercises: [{ title: 'A', items: [{ tree: '[.DP Frodo ]' }] }] }), 'T');
const reads = (src, want) => ok(B.unreadable(set, src) === want, 'reading ' + src, B.unreadable(set, src));
reads('run(f)', null);
reads('', 'There is no formula here yet.');
reads('λx.brave(x)^hobbit(x)', '“^” is not a symbol here. For ∧, type &.');
reads('{x}', '“{” is not a symbol here. Use ( ) or [ ].');
reads('Lx.[brave(x) & hobbit(x)', 'The “[” after “λx.” is never closed.');
reads('Lx.brave(x))', 'There is a “)” too many, after “λx.brave(x)”.');
reads('Lx.[brave(x)', 'The “[” after “λx.” is never closed.');
reads('run f', '“run” and “f” stand side by side. To apply one to the other, use brackets: run(f). Otherwise a connective goes between them.');
reads('Lx,run(x)', 'After λx comes a dot, not a comma: λx. …');
reads('Lx.brave(x) & ', 'Nothing follows the last “∧”.');
reads('Lx.brave(x) & -> hobbit(x)', '“∧” and “→” stand side by side. A formula goes between them.');
reads('love(f,)', 'Nothing follows the “,” before the “)”.');
reads('run()', 'There is nothing between the brackets after “run”.');
reads('run[f]', 'An argument goes in round brackets: run( … ).');
reads('λ.run(x)', 'λ needs a variable after it, as in λx.');
reads('Lx', 'Nothing follows λx. The formula it binds into is missing.');
reads('(run(f)]', 'The “(” at the start is closed by a “]”.');
reads('brave(f), hobbit(f)', 'A comma only stands between arguments, as in love(x, y). Here it follows “brave(f)”.');
ok(E.tryParse(B.tidy('Ax[hobbit(x)=>drink(x)]')).ok && E.equivACη(E.tryParse(B.tidy('Ax[hobbit(x)=>drink(x)]')).ast, E.tryParse('Ax[hobbit(x)->drink(x)]').ast), '=> is read as →');
ok(B.tidy('λx₁.fear(g, x₁₂)') === 'λx1.fear(g, x12)', 'a subscript is read as its digit');
{ // S212: x_1 is x1, for a variable, the λ that binds it and a name a worksheet declares, in each notation
  const same = (a, b, o, m) => { const x = E.tryParse(a, m, o), y = E.tryParse(b, m, o); ok(x.ok && y.ok && JSON.stringify(x.ast) === JSON.stringify(y.ast), a + ' is read as ' + b, x.error || (x.ast && E.toStr(x.ast))); };
  same('smoke(x_1)', 'smoke(x1)'); same('Lx_1.smoke(x_1)', 'Lx1.smoke(x1)'); same('LxLe_12.see(e_12,x)', 'LxLe12.see(e12,x)'); same('Ax_1[P(x_1) -> Ey_2.R(x_1,y_2)]', 'Ax1[P(x1) -> Ey2.R(x1,y2)]');
  same('Lx_1.smoke(x_1)', 'Lx1.smoke(x1)', { syntax: 'lc' }); same('Lx_1.P(x_1)', 'Lx1.P(x1)', { syntax: 'lc', single: true }); same('[∃x_1: Cat(x_1)](Run(x_1))', '[∃x1: Cat(x1)](Run(x1))', undefined, 'aps');
  ok(E.toStr(E.tryParse('a_b(x)').ast) === 'a_b(x)' && E.tryParse('x_e', undefined, { syntax: 'lc' }).ast.ty === 'e', 'any other underscore stays what it was');
  const own = F.parseJSON({ compose: 1, domain: { constants: { e: 'k_1' }, variables: { e: 'x_1' } }, lexicon: [{ words: ['Kim'], denotation: 'k_1' }] });
  ok(own.lexList[0].type === 'e' && !own.lexList[0].err, 'a worksheet that declares k_1 has it', own.lexList[0].err);
}
ok(B.tidy('a <=> b') === 'a <-> b' && B.tidy('x=>P', E.tryParse('x = >P').ast) === 'x=>P', '<=> too, and neither where a generalised sum is wanted');

const t = (s) => E.tryParse(s).ast;
const fa = (raw) => ({ rule: 'FA', raw: t(raw), type: 't' }), says = (ans, want, step, msg) => { const d = B.diagnose(set, t(ans), t(want), step); ok((d && d.msg) === msg, 'diagnosing ' + ans, d && d.msg); };
const love = { ...fa('(Ly.Lx.love(x,y))(g)'), type: E.parseType('<e,t>') };
says('Lx.love(g,x)', 'Lx.love(x,g)', love, 'The argument has gone in for “x”. It goes in for the variable of the outermost λ, “y”.');
says('Lx.love(x,y)', 'Lx.love(x,g)', love, '“y” is still there and nothing binds it. The argument, “g”, goes in for it.');
says('love(x,g)', 'Lx.love(x,g)', love, 'Nothing binds “x” in your answer. Put a λ in front for it.');
says('Ly.Lx.love(x,y)', 'Lx.love(x,g)', love, 'That is the function on its own. Apply it to its argument, “g”.');
says('Lx.love(x)', 'Lx.love(x,g)', love, '“love” takes two arguments, and it has one in your answer.');
says('Lx.lov(x,g)', 'Lx.love(x,g)', love, 'There is no “lov” in the formula above. Check the spelling of “love”.');
says('run(F)', 'run(f)', fa('(Lx.run(x))(f)'), 'There is no “F” in the formula above. Capital and small letters differ: it has “f”.');
says('love(g,f)', 'love(f,g)', fa('(Lx.love(x,g))(f)'), '“g” and “f” are the wrong way round in “love(g, f)”. Check which place each has in the formula above.');
says('Ax[hobbit(x) & drink(x)]', 'Ax[hobbit(x) -> drink(x)]', fa('(LP.Ax[hobbit(x) -> P(x)])(Lx.drink(x))'), 'One connective is different. Compare the ∧ in your answer with the formula above.');
says('Ex[hobbit(x) -> drink(x)]', 'Ax[hobbit(x) -> drink(x)]', fa('(LP.Ax[hobbit(x) -> P(x)])(Lx.drink(x))'), 'One quantifier is different. Compare ∃x in your answer with the formula above.');
const pm = { rule: 'PM', sisters: [t('Lx.brave(x)'), t('Lx.hobbit(x)')], type: E.parseType('<e,t>') }, both = 'Lx.[brave(x) & hobbit(x)]';
says('Lx.hobbit(x)', both, pm, 'That is one of the two predicates. Predicate Modification conjoins them both.');
says('brave & hobbit', both, pm, 'A ∧ joins two formulas, and these are predicates. Apply both to one variable, and bind it with a λ in front.');
says('Lx.[brave(x) -> hobbit(x)]', both, pm, 'Predicate Modification joins the two predicates with ∧, and your answer has →.');
says('Lx.[brave(x) & hobbit(y)]', both, pm, 'One variable is wrong: check “y” in “hobbit(y)”. Nothing binds it.');
const pa = { rule: 'PA', inner: t('love(g,x1)'), v: 'x1', type: E.parseType('<e,t>') };
says('love(g,x1)', 'Lx1.love(g,x1)', pa, 'The λ is missing. Predicate Abstraction puts one in front of the meaning above, binding “x1”.');
says('Lx.love(g,x1)', 'Lx1.love(g,x1)', pa, 'λx binds nothing in your answer. The variable to bind is “x1”.');
says('Lx.sing(x)', 'run(f)', fa('(Lx.run(x))(f)'), 'There is no “sing” in the formula above.');
says('f', 'run(f)', fa('(Lx.run(x))(f)'), 'That is the argument on its own. Put it into the function.');
says('Lx.run(f)', 'run(f)', fa('(Lx.run(x))(f)'), 'λx binds nothing in your answer. A λ goes once its argument is put in.');

// the other two notations: brackets, and the reader's own reasons
const lc = F.parseDSL('constants of type e : a b\ndefine Ann : a\nexercise tree\n[.S Ann ]', 'x');
ok(F.isLC(lc) && B.unreadable(lc, 'Lx.laugh(x') === 'A “(” is never closed.' && B.unreadable(lc, 'Lx.laugh(x)') === null && B.unreadable(lc, 'laugh a') === null, 'a Lambda Calculator worksheet', B.unreadable(lc, 'Lx.laugh(x'));
const aps = F.parseFile(fs.readFileSync(path.join(EX, fs.readdirSync(EX).find((x) => /^aps/.test(x))), 'utf8'), 'aps');
ok(B.unreadable(aps, '[∃x: Cat(x)](Run(x)') === 'A “(” is never closed.' && /^SL has no “→”/.test(B.unreadable(aps, 'A → B')) && B.unreadable(aps, '[∃x: Cat(x)](Run(x))') === null, 'an SL worksheet', B.unreadable(aps, 'A → B'));

/* ---- D. a finished derivation that means something else (S137) -------------- */
{
  const sheetOf = (key) => { const r = F.parseFile(fs.readFileSync(path.join(EX, key + '.compose.json'), 'utf8'), key); return r.set || r; };
  const said = (key, gi, pi) => { const set = sheetOf(key), pr = set.groups[gi].problems[pi], root = F.parseTree(pr.tree), m = F.solveTree(root, set)[root.id]; return m ? B.unmatched(set, m.term, pr.targets, window.LCData.defaultAllowed(set)) : null; };
  const pron = said('ch7.6-pron', 1, 0), dere = said('ch12.6-dere', 1, 0);
  ok(pron && /\u201cx\u2081\u201d is free in it/.test(pron) && /raised above it/.test(pron) && !/type shift/.test(pron), 'a pronoun left free is named, where no shift is allowed', pron);
  ok(dere && /which phrase is raised/.test(dere) && !/type shift/.test(dere), 'raising is named where the worksheet has no shifts', dere);
  const t0 = t('run(f)');
  ok(/type shift/.test(B.unmatched(null, t0, [], { shift: { lift: true } })) && !/raised/.test(B.unmatched(null, t0, [], { shift: { lift: true } })), 'a shift is named where only shifts are allowed');
  ok(/raised and where it lands, and at which node is shifted/.test(B.unmatched(null, t0, [], { qr: true, shift: { raiseO: true } })), 'both, where both are allowed');
  ok(/another way/.test(B.unmatched(null, t0, [], {})) && !/shift|raised/.test(B.unmatched(null, t0, [], {})), 'neither, where neither is');
  // a pronoun the target leaves free is no fault (ch8.1, Galadriel admires her hair)
  const g = sheetOf('ch8.1-defn'), gp = g.groups[3].problems[0], gm = { term: F.readTarget(g, gp.targets[0]).term };   // S155: its last steps are type shifts
  ok(gm && !/is free in it/.test(B.unmatched(g, gm.term, gp.targets, { qr: true })), 'a variable the target has free is not named');
}

if (fails.length) { console.error('✗ feedback suite: ' + fails.length + ' of ' + n + ' checks failed\n    - ' + fails.slice(0, 25).join('\n    - ')); process.exit(1); }
console.log('✓ feedback suite OK — ' + n + ' checks (' + steps + ' library steps; ' + broken + ' unreadable answers, ' + own + ' with a reason of their own; ' + wrong + ' wrong ones, ' + named + ' with the mistake named)');
