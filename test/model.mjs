/* ===========================================================================
   COMPOSE — the value of a formula in a model (2.0, S172): compose/model.js

     A. The models of the two textbooks. Answers marked "book" are the book's;
        the rest were worked by hand from its clauses. These are the 92 checks
        of the prototype, unchanged.
     B. Types: the model says what sort its constants are of, and the type of a
        bound variable is inferred from its scope.
     C. Constants that are functions, such as AGENT of type ⟨v,e⟩.
     D. Parthood, inclusion of times and inclusion of sets, told apart by what
        is related; the other relations and operations on sets.
     E. Closure under sum by sort, worked out once.
     F. What is wrong with a model, and the limits on its size.
     G. The logic SL of Altshuler, Parsons & Schwarzschild.
     H. The rest of the clauses, and the two ways the file is loaded.
     I. Reach: every target of the library that is a sentence is given a value
        in a made-up model, those that quantify over functions aside. This
        shows that there is a clause for everything in them, and says nothing
        of whether the values are right.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '..', 'compose');
globalThis.window = globalThis;
for (const f of ['engine.js', 'lcformat.js', 'model.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat, M = window.ComposeModel;
const { evaluate, extension, because, domain, signature, issues, UNDEF, show } = M;
const P = (s, mode) => { const r = E.tryParse(s, mode); if (!r.ok) throw new Error(s + ': ' + r.error); return r.ast; };
let n = 0; const fails = [];
const ok = (name, cond, extra) => { n++; if (!cond) fails.push(name + (extra ? ' — ' + extra : '')); return cond; };
const is = (name, got, want) => ok(name, show(got) === want, 'got ' + show(got) + ', wanted ' + want);
const val = (f, m, o) => { try { return show(evaluate(typeof f === 'string' ? P(f) : f, m, o)); } catch (x) { return 'error: ' + x.message; } };
const says = (name, f, m, o, re) => { const v = val(f, m, o); ok(name, re.test(v), v); };
const e = { x: 'e', y: 'e', z: 'e' };

/* ---- A. the models of the textbooks ---------------------------------------- */
const before = n;
// Coppock & Champollion ch. 4, exercise 11: ten formulas in a model
const M11 = { e: ['a', 'b', 'c'], preds: { sibling: [['a', 'c'], ['c', 'a']], female: ['a'], male: ['c'], likes: [['a', 'a'], ['a', 'b'], ['c', 'c']] } };
const EX11 = [['∃x.likes(x,x)', 'T'], ['∀x[likes(x,a) → female(x)]', 'T'], ['∀x[likes(x,a) ∧ female(a)]', 'F'], ['∃x∀y[male(y) → likes(y,x)]', 'T'], ['∀y∃x[male(x) ∧ likes(x,y)]', 'F'],
  ['∀y∃x.sibling(y,x)', 'F'], ['∀y∃x.likes(y,x)', 'F'], ['∀y∃x.likes(x,y)', 'T'], ['∀y[likes(y,y) → male(y)]', 'F'], ['¬∃x∀y.sibling(x,y)', 'T']];
EX11.forEach(([f, w]) => is('4.11 ' + f, evaluate(P(f), M11, { types: e }), w));
is('4.11 counterexample', because(P('∀y[likes(y,y) → male(y)]'), M11, { types: e }).value, 'a');

// ch. 4, exercise 13: one formula, four assignments
const all = (xs) => xs.flatMap(([a, b]) => [[a, b], [b, a]]);
const M13 = { e: ['a', 'b', 'c'], preds: { male: ['a'], female: ['b', 'c'], likes: [['a', 'c'], ['b', 'c'], ['c', 'c']], sibling: all([['a', 'b'], ['a', 'c'], ['b', 'c']]) } };
[[{ x: 'a', y: 'a', z: 'c' }, 'F'], [{ x: 'c', y: 'c', z: 'c' }, 'T'], [{ x: 'b', y: 'c', z: 'a' }, 'T'], [{ x: 'a', y: 'b', z: 'c' }, 'F']]
  .forEach(([g, w], k) => is('4.13 g' + (k + 1), evaluate(P('∀x.likes(x,y)'), M13, { g, types: e }), w));

// ch. 4, exercise 14: one formula, five models
const f14 = P('∀x∀y[[sibling(x,y) ∧ female(y)] → ¬likes(x,y)]'), D = ['a', 'b', 'c'];
[[M13, 'F'],
  [{ e: D, preds: { female: ['a', 'b'], likes: [['a', 'b'], ['a', 'c'], ['b', 'a'], ['c', 'c']], sibling: all([['a', 'c']]) } }, 'T'],
  [{ e: D, preds: { female: ['a'], likes: [['a', 'a'], ['a', 'b'], ['c', 'c']], sibling: all([['a', 'c']]) } }, 'T'],
  [{ e: D, preds: { female: D, likes: [], sibling: M13.preds.sibling } }, 'T'],
  [{ e: D, preds: { female: D, likes: [['a', 'a'], ['b', 'b'], ['c', 'c']], sibling: all([['a', 'b']]) } }, 'T']]
  .forEach(([m, w], k) => is('4.14 M' + (k + 1), evaluate(f14, m, { types: e }), w));

// ch. 8, table 8.1: every S is P with the presupposition, eight cases (book)
[['ac', 'ab', 'F'], ['ac', 'abc', 'T'], ['ac', 'c', 'F'], ['b', 'ac', 'F'], ['ac', 'ac', 'T'], ['', 'ab', '#'], ['ac', '', 'F'], ['', '', '#']]
  .forEach(([s, p, w], k) => is('table 8.1, case ' + (k + 1), evaluate(P('∂(∃x.sailor(x)) ∧ ∀x[sailor(x) → pirate(x)]'), { e: D, preds: { sailor: [...s], pirate: [...p] } }, { types: e }), w));

// ch. 8, exercise 6: T, F or # in three cases
[[['a', 'b'], [['a', 'b']], 'T', 'F'], [['a', 'b'], [], 'F', 'T'], [['b'], [['a', 'b']], '#', '#']].forEach(([fem, sib, yes, no], k) => {
  const m = { e: D, preds: { female: fem, sibling: all(sib) } };
  is('8.6 case ' + (k + 1), evaluate(P('∂(female(a)) ∧ sibling(a,b)'), m), yes);
  is('8.6 case ' + (k + 1) + ', negated', evaluate(P('¬[∂(female(a)) ∧ sibling(a,b)]'), m), no);
});

// ch. 8, exercises 16 and 18: ι, ∃ and ∂ where there is none, one or two
[[[], '#', 'F', '#'], [['e1'], 'e1', 'T', 'T'], [['e2', 'e3'], '#', 'T', 'T']].forEach(([el, i, x, d], k) => {
  const m = { e: ['o', ...el], preds: { elevator: el } };
  is('8.16 ι in M' + (k + 1), evaluate(P('ιx.elevator(x)'), m, { types: e }), i);
  is('8.16 ∃ in M' + (k + 1), evaluate(P('∃x.elevator(x)'), m, { types: e }), x);
  is('8.16 ∂ in M' + (k + 1), evaluate(P('∂(∃x.elevator(x))'), m, { types: e }), d);
});
const boys = { e: ['f', 'g', 'h', 's', 'u'], preds: { boy: ['f', 'g', 'h'], sister: [['s', 'g'], ['u', 'h']], loves: [['g', 's'], ['h', 'u']] } };
is('8.18 every boy loves his sister', evaluate(P('∀x[boy(x) → loves(x, ιy.sister(y,x))]'), boys, { types: e }), '#');

// ch. 9, exercises 13 and 14: three theories of the plural definite in two models
const L1 = { e: ['d', 'h', 't'], sums: true, preds: { boy: ['d', 'h', 't'] } }, L2 = { e: ['d', 's', 't'], sums: true, preds: { boy: ['d', 't'], girl: ['s'] } };
const the = { iota: (p) => `ιx.${p}(x)`, SUM: (p) => `⊕${p}`, SUPR: (p) => `ιx[${p}(x) ∧ ∀y[${p}(y) → y ⊑ x]]` };
const two = '(λz.[|z| = 2 ∧ *boy(z)])';
const want = { '*boy': { iota: ['#', '#'], SUM: ['d+h+t', 'd+t'], SUPR: ['d+h+t', 'd+t'] }, [two]: { iota: ['#', 'd+t'], SUM: ['d+h+t', 'd+t'], SUPR: ['#', 'd+t'] } };
for (const p of ['*boy', two]) for (const k of Object.keys(the)) [L1, L2].forEach((m, j) => is('9.13 ' + k + ' of ' + p + ' in M' + (j + 1), evaluate(P(the[k](p)), m, { types: e }), want[p][k][j]));
is('9.13 *boy in M2', extension(P('*boy'), L2, 'e').join(' '), 'd t d+t');

// ch. 9, exercise 16: distributive false, cumulative true
const S = { e: ['a', 'b', 'p', 'q'], sums: true, preds: { paper: ['p', 'q'], submit: [['a', 'p'], ['b', 'q']] } };
is('9.16 cumulative', evaluate(P('∃x[[|x| = 2 ∧ *paper(x)] ∧ *submit(a⊕b, x)]'), S, { types: e }), 'T');
is('9.16 distributive', evaluate(P('∃x[[|x| = 2 ∧ *paper(x)] ∧ *submit(a, x)] ∧ ∃x[[|x| = 2 ∧ *paper(x)] ∧ *submit(b, x)]'), S, { types: e }), 'F');

// ch. 12, exercise 4 and table (19): p, □p and ◇p at four worlds
const W = ['A', 'B', 'C', 'D'], w = { w: 's' }, K = { s: W, preds: { p: ['A', 'B'], R: W.flatMap((x) => W.map((y) => [x, y])) } };
W.forEach((x) => {
  is('12.4 p at ' + x, evaluate(P('p(w)'), K, { g: { w: x } }), 'AB'.includes(x) ? 'T' : 'F');
  is('12.4 □p at ' + x, evaluate(P("∀w'[R(w)(w') → p(w')]"), K, { g: { w: x }, types: w }), 'F');
  is('12.4 ◇p at ' + x, evaluate(P("∃w'[R(w)(w') ∧ p(w')]"), K, { g: { w: x }, types: w }), 'T');
});

// ch. 12, table 12.1: de dicto and de re at four worlds (book)
const T12 = { e: ['mariel', 'emi', 'leo'], s: W, preds: { arch: [['A', 'emi'], ['B', 'emi'], ['C', 'leo'], ['D', 'leo']], date: [['B', 'mariel', 'emi'], ['C', 'mariel', 'emi'], ['D', 'mariel', 'leo']], want: [['A', 'B'], ['A', 'D'], ['B', 'B'], ['B', 'C'], ['C', 'B'], ['C', 'C'], ['D', 'A']] } };
const ew = { ...e, w: 's' };
const DICTO = "∀w'[want(w,w') → ∃y[arch(w',y) ∧ date(w',mariel,y)]]", RE = "∃y[arch(w,y) ∧ ∀w'[want(w,w') → date(w',mariel,y)]]";
W.forEach((x, k) => {
  is('table 12.1 de dicto at ' + x, evaluate(P(DICTO), T12, { g: { w: x }, types: ew }), 'TFFF'[k]);
  is('table 12.1 de re at ' + x, evaluate(P(RE), T12, { g: { w: x }, types: ew }), 'FTFF'[k]);
});

// ch. 11: tense and aspect over intervals
const line = (ev, ref) => ({ i: 6, names: { now: '5..5', t: ref }, preds: { E: [ev] } }), ti = { t: 'i' };
const PFV = "∃t'[t' ⊆ t ∧ E(t')]", PROG = "∃t'[t ⊆ t' ∧ E(t')]", PERF = "∃t'[t' < t ∧ E(t')]", WOLL = "∃t'[t < t' ∧ E(t')]", PAST = (f) => `∂(t < now) ∧ ${f}`, PRES = (f) => `∂(t = now) ∧ ${f}`;
const TENSES = [['simple past', PAST(PFV), '2..3', '1..4', 'T'], ['simple past, event cut off', PAST(PFV), '0..3', '2..2', 'F'], ['past progressive', PAST(PROG), '0..3', '2..2', 'T'], ['past, reference time now', PAST(PFV), '5..5', '5..5', '#'],
  ['past perfect', PAST(PERF), '0..1', '3..3', 'T'], ['present perfect', PRES(PERF), '0..1', '5..5', 'T'], ['present perfect, past reference time', PRES(PERF), '0..1', '3..3', '#'], ['future', PRES(WOLL), '6..6', '5..5', 'T']];
TENSES.forEach(([what, f, ev, ref, wnt]) => is('ch. 11 ' + what, evaluate(P(f), line(ev, ref), { types: ti }), wnt));

// Altshuler, Parsons & Schwarzschild ch. 2: the situations, in the logic SL of that book
const EVERY = '[∀x: Square(x)](Above(Line)(x))', THE = '[The x: Square(x)](Above(Line)(x))';
const every = E.slUnfold(P(EVERY, 'aps')), theSq = E.slUnfold(P(THE, 'aps'));
const sit = (sq, up) => ({ e: ['a', 'b', 'c', 'd', 'Line'], preds: { Square: sq, Above: up.map((u) => ['Line', u]) } });
const SITS = [[['a', 'c'], ['a', 'b', 'c'], 'T'], [['a', 'b'], ['a', 'c', 'd'], 'F'], [[], ['a', 'b'], 'T']];
SITS.forEach(([sq, up, wnt], k) => is('aps every, s' + (k + 1), evaluate(every, sit(sq, up), { types: e }), wnt));
is('aps the square, one square', evaluate(theSq, sit(['a'], ['a']), { types: e }), 'T');
is('aps the square, two squares', evaluate(theSq, sit(['a', 'b'], ['a', 'b']), { types: e }), 'F');
const FROM_PROTOTYPE = n - before;
ok('the 92 checks of the prototype are all here', FROM_PROTOTYPE === 92, 'there are ' + FROM_PROTOTYPE);

/* ---- B. types --------------------------------------------------------------- */
// the same values with no type declared: the model's own signature is enough
EX11.forEach(([f, wnt]) => is('no types, ' + f, evaluate(P(f), M11), wnt));
is('no types, five models', [M13].map((m) => show(evaluate(f14, m))).join(''), 'F');
W.forEach((x, k) => {
  is('no types, de dicto at ' + x, evaluate(P(DICTO), T12, { g: { w: x } }), 'TFFF'[k]);
  is('no types, de re at ' + x, evaluate(P(RE), T12, { g: { w: x } }), 'FTFF'[k]);
  is('no types, □p at ' + x, evaluate(P("∀w'[R(w)(w') → p(w')]"), K, { g: { w: x } }), 'F');
});
TENSES.forEach(([what, f, ev, ref, wnt]) => is('no types, ' + what, evaluate(P(f), line(ev, ref)), wnt));
for (const p of ['*boy', two]) for (const k of Object.keys(the)) [L1, L2].forEach((m, j) => is('no types, ' + k + ' of ' + p + ' in M' + (j + 1), evaluate(P(the[k](p)), m), want[p][k][j]));
const sg = signature(T12), ts = (t) => E.typeToStr(t);
ok('a world-dependent predicate is of type ⟨s,⟨e,t⟩⟩', ts(sg.arch) === '⟨s,⟨e,t⟩⟩', ts(sg.arch));
ok('and of three places', ts(sg.date) === '⟨s,⟨e,⟨e,t⟩⟩⟩', ts(sg.date));
ok('an accessibility relation', ts(sg.want) === '⟨s,⟨s,t⟩⟩', ts(sg.want));
ok('a name and a world', sg.mariel === 'e' && sg.A === 's');
ok('a predicate of times and a name of one', ts(signature(line('2..3', '1..4')).E) === '⟨i,t⟩' && signature(line('2..3', '1..4')).now === 'i');
ok('an empty predicate has no type of its own', signature({ e: D, preds: { likes: [] } }).likes === undefined);
// a variable no declaration covers: u, and the one with a prime or a digit
is('a variable with no entry', evaluate(P('∀u[male(u) → likes(u,u)]'), M11, { types: e }), 'T');
is('x′ is of the type declared for x', evaluate(P("∃x'.elevator(x')"), { e: ['o'], preds: { elevator: [] } }, { types: e }), 'F');
is('x1 too', evaluate(P('∃x1.elevator(x1)'), { e: ['o'], preds: { elevator: [] } }, { types: e }), 'F');
is('a declared constant with nothing in it', evaluate(P('∃u.elevator(u)'), { e: ['o'], preds: { elevator: [] } }, { types: { elevator: '<e,t>' } }), 'F');
says('a variable nothing gives a type', '∃u.elevator(u)', { e: ['o'], preds: { elevator: [] } }, {}, /^error: the variable u has no type$/);
says('a quantifier over functions', '∃X.X(a)', M11, { types: { X: '<e,t>' } }, /^error: a quantifier over functions \(X\)$/);
// two variables of one name and two sorts: the inner one is typed by its own scope
is('an inner variable of another sort', evaluate(P('∃x[female(x) ∧ ∃x.p(x)]'), { e: ['a'], s: ['A'], preds: { female: ['a'], p: ['A'] } }), 'T');
says('a constant the model lacks', 'happy(a)', M11, {}, /^error: the model says nothing about happy$/);
says('a free variable with no value', 'likes(x,a)', M11, { types: e }, /^error: the variable x is free and has no value$/);

/* ---- C. constants that are functions ---------------------------------------- */
// events with an agent and a theme each: Fido loves Sam, Gus helps Bo
const EV = { e: ['f', 's', 'g', 'b'], v: ['e1', 'e2'], preds: { love: ['e1'], help: ['e2'], slow: ['e2'] }, funcs: { agent: { e1: 'f', e2: 'g' }, theme: { e1: 's', e2: 'b' } } };
const ev = { e: 'v' };
ok('AGENT is of type ⟨v,e⟩', ts(signature(EV).agent) === '⟨v,e⟩', ts(signature(EV).agent));
is('the agent of an event', evaluate(P('agent(e1)'), EV), 'f');
is('Fido loves Sam', evaluate(P('∃e[agent(e)=f ∧ love(e) ∧ theme(e)=s]'), EV), 'T');
is('Sam loves Fido', evaluate(P('∃e[agent(e)=s ∧ love(e) ∧ theme(e)=f]'), EV), 'F');
is('Gus helps Bo slowly', evaluate(P('∃e[agent(e)=g ∧ help(e) ∧ theme(e)=b ∧ slow(e)]'), EV), 'T');
is('with the type declared as a worksheet declares it', evaluate(P('∃e[agent(e)=f ∧ love(e) ∧ theme(e)=s]'), EV, { types: { ...ev, agent: '<v,e>', theme: '<v,e>' } }), 'T');
is('the agents', extension(P('λx.∃e[agent(e) = x]'), EV).join(' '), 'f g');
is('their sum', evaluate(P('⊕(λx.∃e[agent(e) = x])'), { ...EV, sums: true }), 'f+g');
is('the event Fido is the agent of', evaluate(P('ιe[agent(e) = f]'), EV), 'e1');
is('a function as an argument', evaluate(P('∀e[love(e) → female(agent(e))]'), { ...EV, preds: { ...EV.preds, female: ['f'] } }), 'T');
ok('the witness is an event', because(P('∃e[agent(e)=g ∧ help(e)]'), EV).value === 'e2');
// the library's own targets with AGENT and THEME, read by the engine from the worksheet
const neo = F.parseFile(fs.readFileSync(path.join(SRC, 'exercises', 'ch11.3-neodav.compose.json'), 'utf8'), 'ch11.3-neodav');
const neoTargets = neo.groups.flatMap((g) => g.problems.flatMap((p) => (p.targets || []).map((t) => F.readTarget(neo, t).term))).filter((t) => t && /agent\(/.test(E.toStr(t)));
const NEO = { e: Object.keys(neo.constEnv).filter((k) => neo.constEnv[k] === 'e'), v: ['e1', 'e2'], preds: {}, funcs: { agent: { e1: 'f', e2: 'a' }, theme: { e1: 's', e2: 'b' } } };
// the predicates of the targets hold of nothing, but for one loving and one helping
for (const t of neoTargets) for (const k of E.freeVars(t)) if (neo.typeEnv[k] === undefined || (typeof neo.constEnv[k] === 'object' && !NEO.funcs[k])) NEO.preds[k] = k === 'love' ? ['e1'] : k === 'help' ? ['e2'] : [];
ok('the worksheet has targets with AGENT', neoTargets.length >= 9, String(neoTargets.length));
const neoVals = neoTargets.map((t) => val(t, NEO, { types: neo.typeEnv, constants: neo.constEnv }));
ok('each has a value', neoVals.every((v) => v === 'T' || v === 'F' || v === '#'), neoVals.join(' '));
const valueOf = (f) => neoVals[neoTargets.findIndex((t) => E.alphaEqual(t, P(f)))];
ok('f loves s there', valueOf('∃e[agent(e)=f ∧ love(e) ∧ theme(e)=s]') === 'T', valueOf('∃e[agent(e)=f ∧ love(e) ∧ theme(e)=s]'));
ok('and nobody runs', valueOf('∃e[agent(e)=f ∧ run(e)]') === 'F', valueOf('∃e[agent(e)=f ∧ run(e)]'));
ok('a theme that is the horse of a model with no horse', valueOf('∃e[agent(e)=a ∧ love(e) ∧ theme(e) = ιy[horse(y) ∧ R(s,y)]]') === '#', valueOf('∃e[agent(e)=a ∧ love(e) ∧ theme(e) = ιy[horse(y) ∧ R(s,y)]]'));
// a function with no value somewhere: what is built on it is undefined
const GAP = { ...EV, v: ['e1', 'e2', 'e3'], preds: { ...EV.preds, run: ['e3'] }, funcs: { agent: { e1: 'f', e2: 'g', e3: 'f' }, theme: { e1: 's', e2: 'b' } } };
is('no theme, no value', evaluate(P('theme(e3)'), GAP), '#');
is('Fido runs', evaluate(P('∃e[agent(e)=f ∧ run(e)]'), GAP), 'T');
is('a quantifier whose scope is undefined for some event', evaluate(P('∃e[agent(e)=f ∧ love(e) ∧ theme(e)=s]'), GAP), '#');
ok('which because() names', because(P('∃e[agent(e)=f ∧ love(e) ∧ theme(e)=s]'), GAP).kind === 'undefined' && because(P('∃e[agent(e)=f ∧ love(e) ∧ theme(e)=s]'), GAP).value === 'e3');
// more than one argument, as a list of tuples that end in the value; a function into times
const FN = { e: ['a', 'b', 'c'], v: ['e1'], i: 4, names: { now: '4..4' }, funcs: { child: [['a', 'b', 'c'], ['b', 'a', 'c']], time: { e1: '1..2' } }, preds: { tall: ['c'] } };
ok('two arguments', ts(signature(FN).child) === '⟨e,⟨e,e⟩⟩' && val('child(a,b)', FN) === 'c' && val('tall(child(b,a))', FN) === 'T' && val('child(a,a)', FN) === '#');
ok('a run time', ts(signature(FN).time) === '⟨v,i⟩' && val('time(e1) < now', FN) === 'T' && val("∃t'[time(e1) ⊆ t' ∧ t' < now]", FN, { types: { t: 'i' } }) === 'T');

/* ---- D. parthood and inclusion ---------------------------------------------- */
const LAT = { e: ['a', 'b', 'c'], sums: true, i: 3, names: { now: '2..2' }, preds: { boy: ['a', 'b'], tall: ['a'], smoker: ['a', 'b', 'c'], E: ['0..1'] } };
is('⊑ between individuals is parthood', evaluate(P('a ⊑ a⊕b'), LAT), 'T');
is('and fails upwards', evaluate(P('a⊕b ⊑ a'), LAT), 'F');
is('≤ is the same relation', evaluate(P('a ≤ a⊕b ∧ ¬(c ≤ a⊕b)'), LAT), 'T');
is('⊆ between times is inclusion', evaluate(P("∃t[t ⊆ now ∧ ¬(now ⊆ t)]"), LAT, { types: { t: 'i' } }), 'F');
is('one interval inside another', evaluate(P("∃t[now ⊆ t ∧ ∃t'[E(t') ∧ t' ⊆ t]]"), LAT, { types: { t: 'i' } }), 'T');
is('⊆ between sets is inclusion', evaluate(P('tall ⊆ boy'), LAT), 'T');
is('and fails the other way', evaluate(P('boy ⊆ tall'), LAT), 'F');
is('a set written with λ', evaluate(P('(λx.[boy(x) ∧ tall(x)]) ⊆ tall'), LAT), 'T');
is('the three in one formula', evaluate(P("tall ⊆ boy ∧ a ⊑ a⊕b ∧ ∃t[E(t) ∧ t ⊆ t]"), LAT, { types: { t: 'i' } }), 'T');
is('⊊, ⊄, ⊇, ⊋ and ⊅', ['tall ⊊ boy', 'boy ⊊ boy', 'boy ⊄ tall', 'boy ⊇ tall', 'boy ⊋ tall', 'tall ⊅ boy'].map((f) => val(f, LAT)).join(''), 'TFTTTT');
is('∩ and ∪', extension(P('boy ∩ tall'), LAT).join(' ') + ' | ' + extension(P('boy ∪ (λx.x = c)'), LAT).join(' '), 'a | a b c');
is('two sets with the same members are the same set', evaluate(P('boy ∩ tall = tall'), LAT), 'T');
is('and two with other members are two', evaluate(P('boy ≠ smoker'), LAT), 'T');
is('an empty set is in every set', evaluate(P('nobody ⊆ boy ∧ ¬(boy ⊆ nobody)'), { ...LAT, preds: { ...LAT.preds, nobody: [] } }), 'T');
is('numbers', ['|boy| = 2', '|a⊕b| < 3', '|smoker| > |boy|', '|boy| ≤ 2', '|boy| ≥ 3'].map((f) => val(f, LAT)).join(''), 'TTTTF');
says('a time and an individual', 'now ⊆ a', LAT, {}, /^error: ⊆ between i and e$/);

/* ---- E. closure under sum ---------------------------------------------------- */
const EVS = { e: ['a', 'b'], v: ['e1', 'e2', 'e3'], sums: ['e', 'v'], preds: { lift: ['e1', 'e2'], sing: [['e1', 'a'], ['e2', 'b']] } };
is('events have sums where the model says so', domain(EVS, 'v').length, '7');
is('∗ ranges over events', extension(P('*lift'), EVS).join(' '), 'e1 e2 e1+e2');
is('and over a relation of two sorts', evaluate(P('*sing(e1⊕e2, a⊕b)'), EVS), 'T');
is('with no sums ∗P is P', extension(P('*boy'), { e: D, preds: { boy: ['a', 'c'] } }).join(' '), 'a c');
is('∗ of an empty predicate', evaluate(P('∃x.*nobody(x)'), { e: D, sums: true, preds: { nobody: [] } }, { types: e }), 'F');
let asked = 0; const counted = (x) => { asked++; return x === 'a' || x === 'b'; };
const CNT = { e: ['a', 'b', 'c', 'd'], sums: true, preds: { P: counted } };
is('a predicate given as a function', evaluate(P('∀x[*P(x) → x ⊑ a⊕b]'), CNT, { types: { x: 'e', P: '<e,t>' } }), 'T');
ok('what P is true of is found once: fifteen individuals, and once more to see that it takes one argument', asked === 16, 'P was asked ' + asked + ' times');

/* ---- F. what is wrong with a model ------------------------------------------ */
const none = (name, m, o) => { const xs = issues(m, o); ok(name, xs.length === 0, xs.map((x) => x.path + ': ' + x.message).join(' | ')); };
const has = (name, m, level, pathRe, o) => { const xs = issues(m, o); ok(name, xs.some((x) => x.level === level && pathRe.test(x.path)), JSON.stringify(xs)); };
for (const [k, m] of Object.entries({ M11, M13, L1, L2, S, K, T12, EV, LAT, EVS, line: line('2..3', '1..4'), sit: sit(['a'], ['a']) })) none('nothing is wrong with ' + k, m);
none('nor with it under the types its worksheet declares', EV, { types: { agent: '<v,e>', love: '<v,t>', f: 'e', e: 'v' }, constants: { agent: 1, love: 1, f: 1 } });
has('a name in two domains', { e: ['a'], s: ['a'] }, 'error', /^s\[0\]$/);
has('a name that reads as a sum', { e: ['a+b'] }, 'error', /^e\[0\]$/);
has('a name that reads as a number', { e: ['7'] }, 'error', /^e\[0\]$/);
has('something in no domain', { e: ['a'], preds: { boy: ['b'] } }, 'error', /^preds\.boy\[0\]$/);
has('rows of two lengths', { e: ['a', 'b'], preds: { likes: [['a', 'b'], ['a']] } }, 'error', /^preds\.likes\[1\]$/);
has('a column of two sorts', { e: ['a'], s: ['A'], preds: { p: ['a', 'A'] } }, 'error', /^preds\.p$/);
has('a time off the line', { i: 3, preds: { E: ['2..5'] } }, 'error', /^preds\.E\[0\]$/);
has('a name that names nothing', { e: ['a'], names: { j: 'b' } }, 'error', /^names\.j$/);
has('a name used twice', { e: ['a'], names: { j: 'a' }, preds: { j: ['a'] } }, 'error', /^preds\.j$/);
has('a constant with the name of an atom', { e: ['a'], preds: { a: ['a'] } }, 'error', /^preds\.a$/);
has('a function with two values for one argument', { e: ['a'], v: ['e1'], funcs: { agent: [['e1', 'a'], ['e1', 'a']] } }, 'error', /^funcs\.agent$/);
has('a function with no value for an event', GAP, 'warn', /^funcs\.theme$/);
ok('a function of two arguments with values for two pairs', issues(FN).length === 1 && issues(FN)[0].level === 'warn' && /and 4 more$/.test(issues(FN)[0].message), JSON.stringify(issues(FN)));
ok('and that is all that is said of it', issues(GAP).length === 1 && /theme has no value for e3$/.test(issues(GAP)[0].message), JSON.stringify(issues(GAP)));
has('a constant of another type than declared', EV, 'error', /^funcs\.agent$/, { types: { agent: '<e,e>' } });
has('too many atoms with their sums', { e: ['a', 'b', 'c', 'd', 'f'], sums: true }, 'error', /^e$/);
none('four are allowed', { e: ['a', 'b', 'c', 'd'], sums: true });
has('too many worlds', { s: 'ABCDEFGHI'.split('') }, 'error', /^s$/);
has('too long a line', { i: 9 }, 'error', /^i$/);
none('nine points are allowed', { i: 8 });
ok('which are 45 intervals, and four atoms 15 individuals', domain({ i: 8 }, 'i').length === 45 && domain({ e: ['a', 'b', 'c', 'd'], sums: true }, 'e').length === 15);
says('far too many atoms are refused outright', '∃x.P(x)', { e: 'abcdefghijkl'.split(''), sums: true, preds: { P: ['a'] } }, {}, /^error: too many atoms for their sums/);
ok('the limits are stated', M.LIMITS.sums === 4 && M.LIMITS.i === 8);
ok('a model has to be an object', issues(null)[0].level === 'error' && issues([])[0].level === 'error');

/* ---- G. the logic SL --------------------------------------------------------- */
const aps = { idiom: 'aps', types: e };
SITS.forEach(([sq, up, wnt], k) => is('unfolded by the option, every, s' + (k + 1), evaluate(P(EVERY, 'aps'), sit(sq, up), aps), wnt));
is('the, with no square', evaluate(P(THE, 'aps'), sit([], ['a']), aps), 'F');
is('no square is above the line', evaluate(P('[No x: Square(x)](Above(Line)(x))', 'aps'), sit(['a'], ['b']), aps), 'T');
is('some square is', evaluate(P('[∃x: Square(x)](Above(Line)(x))', 'aps'), sit(['a'], ['b']), aps), 'F');
is('a formula with a free variable is undefined there', evaluate(P('Square(x)', 'aps'), sit(['a'], ['a']), aps), '#');
is('and one whose variable is bound is not', evaluate(P('[∃x: Square(x)](Square(x))', 'aps'), sit(['a'], ['a']), aps), 'T');
says('a constant the model lacks is still an error', 'Circle(a)', sit(['a'], ['a']), aps, /^error: the model says nothing about Circle$/);
is('a predicate conjunction', extension(E.slUnfold(P('Square ⊓ Above(Line)', 'aps')), sit(['a', 'b'], ['b', 'c'])).join(' '), 'b');

/* ---- H. the rest ------------------------------------------------------------- */
is('⊤ and ⊥', val('⊤ ∧ ¬⊥', M11), 'T');
is('a condition on the argument of a function', [val('(λx: female(x). likes(x,x))(a)', M11), val('(λx: female(x). likes(x,x))(b)', M11)].join(''), 'T#');
is('a condition on a value', [val('ιx[female(x)]', M11), val('∂(male(a)) ∧ female(a)', M11)].join(' '), 'a #');
is('an undefined argument', val('female(ιx.likes(x,b) ∧ male(x))', M11), '#');
is('connectives are strict', ['⊥ ∧ ∂(⊥)', '⊤ ∨ ∂(⊥)', '∂(⊥) → ⊤', '¬∂(⊥)'].map((f) => val(f, M11)).join(''), '####');
is('a witness and none', JSON.stringify([because(P('∃x.male(x)'), M11), because(P('∃x[male(x) ∧ female(x)]'), M11), because(P('male(c)'), M11)]), '[{"v":"x","value":"c","kind":"witness"},null,null]');
is('the members of a set of worlds', extension(P('λw.∃y[arch(w,y) ∧ date(w,mariel,y)]'), T12).join(' '), 'B D');
is('what is true of nothing has no members', extension(P('λx.[male(x) ∧ female(x)]'), M11).length, '0');
is('values as they are written', [true, false, UNDEF, 'a+b', 3].map(show).join(' '), 'T F # a+b 3');
says('a formula is no set', 'male', { e: D, preds: { male: ['a'] } }, {}, /^a function$/);
const viaRequire = createRequire(import.meta.url)('../compose/model.js');
ok('the file loads as a module too, with the same parts', Object.keys(viaRequire).join() === Object.keys(M).join() && viaRequire.evaluate(P('∃x.male(x)'), M11) === true);

/* ---- I. reach ----------------------------------------------------------------- */
function hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
const PICK = { e: ['a', 'b', 'a+b'], s: ['w1', 'w2'], v: ['e1', 'e2'], i: ['0..0', '1..1', '0..2'], n: [1, 2], d: [1, 2], t: [true, false] };
// a made-up value of a declared type: the same for the same arguments, and of that type
function madeUp(type, seed) {
  if (typeof type === 'string') { const from = PICK[type] || PICK.e; return from[hash(seed) % from.length]; }
  if (type && type.from !== undefined) {
    const f = (x) => (x === UNDEF ? UNDEF : madeUp(type.to, seed + '/' + (typeof x === 'function' ? 'f' : String(x))));
    if (typeof type.from === 'string') f.sort = type.from;
    return f;
  }
  return madeUp('t', seed);
}
function modelFor(ast, set) {
  const m = { e: ['a', 'b'], sums: true, s: ['w1', 'w2'], i: 2, v: ['e1', 'e2'], preds: {}, names: { now: '1..1' } }, g = {};
  const consts = set.constEnv || {}, vars = set.typeEnv || {};
  // a predicate the worksheet does not declare takes as many arguments as it is given
  const arity = {}, spine = (x, k) => (x.t === 'app' ? spine(x.fn, k + 1) : [x, k]);
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    if (x.t === 'app') { const [h, k] = spine(x, 0), s = h.t === 'star' ? h.e : h; if (s.t === 'sym') arity[s.name] = Math.max(arity[s.name] || 0, k); }
    Object.values(x).forEach(walk);
  };
  walk(ast);
  const undeclared = (name, k) => { const take = (got) => (x) => { if (x === UNDEF) return UNDEF; const nx = got.concat([typeof x === 'function' ? 'f' : String(x)]); return nx.length >= k ? hash(name + nx.join()) % 2 === 0 : take(nx); }; return take([]); };
  for (const name of E.freeVars(ast)) {
    if (name === 'now' || /^\d+$/.test(name) || '⊤⊥∅'.includes(name)) continue;
    const t = consts[name] !== undefined ? consts[name] : vars[name];
    if (t === undefined) {
      // its type as the sentence uses it, where that settles it
      let used = null; try { used = F.inferType({ t: 'lam', v: name, body: ast }, vars, { lc: true }).from; } catch (x) { /* by its arguments, then */ }
      m.preds[name] = used && used.from !== undefined && !JSON.stringify(used).includes('"var"') ? madeUp(used, name) : undeclared(name, arity[name] || 1);
      continue;
    }
    const x = madeUp(t, name);
    if (consts[name] !== undefined) { if (typeof x === 'function') m.preds[name] = x; else m.names[name] = x; } else g[name] = x;
  }
  return { m, g };
}
const files = fs.readdirSync(path.join(SRC, 'exercises')).filter((f) => f.endsWith('.json'));
let ran = 0, tot = 0, phrases = 0; const why = {}, byBook = {};
for (const file of files) {
  const r = F.parseJSON(JSON.parse(fs.readFileSync(path.join(SRC, 'exercises', file), 'utf8')), file), set = r.set || r;
  const book = file.match(/^(ch|hk|aps|vfh)?/)[1] || 'papers'; byBook[book] = byBook[book] || [0, 0];
  for (const gr of set.groups) for (const p of gr.problems) for (const t of p.targets || []) {
    const rt = F.readTarget(set, t);
    if (!rt.term) { tot++; byBook[book][1]++; why['not read'] = (why['not read'] || 0) + 1; continue; }
    let ast = rt.term; if (set.notation === 'aps') ast = E.slUnfold(ast);
    ast = E.normalize(ast);
    let ty = null; try { ty = F.inferType(ast, set.typeEnv); } catch (x) { /* no type: counted below */ }
    if (ty !== 't') { phrases++; continue; }
    tot++; byBook[book][1]++;
    const { m, g } = modelFor(ast, set);
    try {
      const v = evaluate(ast, m, { types: set.typeEnv, constants: set.constEnv, g });
      if (v !== true && v !== false && v !== UNDEF) throw new Error('a sentence came to ' + show(v));
      ran++; byBook[book][0]++;
    } catch (x) { const msg = String(x.message).replace(/\(.*\)/, '').replace(/(about|variable|what) .*/, '$1 …').trim(); why[msg] = (why[msg] || 0) + 1; (why._where = why._where || []).push(file.replace('.compose.json', '') + ': ' + x.message); }
  }
}
const where = why._where || []; delete why._where;
const left = Object.keys(why);
ok('every sentence of the library has a value, those that quantify over functions aside', left.length === 0 || (left.length === 1 && left[0] === 'a quantifier over functions'), JSON.stringify(why) + ' ' + where.slice(0, 12).join(' | '));
ok('the library has sentences to try', tot > 600 && ran >= tot - 5, ran + ' of ' + tot);
ok('Coppock & Champollion entire', byBook.ch[0] === byBook.ch[1] && byBook.ch[1] > 250, byBook.ch.join('/'));
ok('Altshuler, Parsons & Schwarzschild entire', byBook.aps[0] === byBook.aps[1] && byBook.aps[1] > 150, byBook.aps.join('/'));

const reach = ran + ' of ' + tot + ' sentences of the library given a value (' + Object.entries(byBook).map(([b, [a, z]]) => b + ' ' + a + '/' + z).join(', ') + '; ' + (tot - ran) + ' quantify over functions; ' + phrases + ' targets are no sentences)';
if (process.argv.includes('--show')) console.log(where.join('\n'));
console.log(fails.length ? '✗ model suite: ' + fails.length + ' of ' + n + ' checks failed\n' + fails.map((f) => '    - ' + f).join('\n') : '✓ model suite OK — ' + n + ' checks (' + FROM_PROTOTYPE + ' values in the models of the two textbooks; ' + reach + ')');
process.exit(fails.length ? 1 : 0);
