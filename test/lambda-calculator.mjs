/* ===========================================================================
   COMPOSE — Lambda Calculator files (S91)

   COMPOSE opens the plain-text exercise files of the Lambda Calculator
   (Champollion, Tauberer & Romero 2007) and runs them: the engine's Lambda
   Calculator reader, the file reader in lcformat.js, the tree conventions,
   several entries for one word, and the checkers of the type and conversion
   exercises. The fixtures in test/fixtures/lambda-calculator are written for
   this suite in that format; the program's own files are not in the
   repository (tools/lambda-calculator/compat.mjs measures them).

     A. THE READER — expressions read by the Lambda Calculator's conventions,
        and the default reader left as it was.
     B. THE FILE — directives, typing conventions, entries and exercises.
     C. TREES — conventions at the leaves, entry choice, rule search.
     D. EXERCISES — the type and conversion checkers.

   No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'compose');
const FIX = path.join(HERE, 'fixtures', 'lambda-calculator');
globalThis.window = globalThis;
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
load('engine.js');
load('lcformat.js');
const E = window.LC, F = window.LCFormat;

let pass = 0;
const fails = [];
function eq(what, got, want) {
  if (got === want) { pass++; return; }
  fails.push(`${what}\n    got:  ${got}\n    want: ${want}`);
}
const ok = (what, cond) => eq(what, !!cond, true);
const LC = { syntax: 'lc' };
const lc = (src, opts = LC) => { const r = E.tryParse(src, undefined, opts); return r.ok ? E.toStr(r.ast) : 'ERROR ' + r.error; };
const core = (src) => { const r = E.tryParse(src); return r.ok ? E.toStr(r.ast) : 'ERROR ' + r.error; };
const ty = (t) => (t ? E.typeToStr(t) : String(t));

/* ---- A. the reader ------------------------------------------------------ */
const READ = [
  ['LxLy.R(a,y) & Q(x)', 'λxλy.R(a, y) ∧ Q(x)'],
  ['[Lx.P(x) & Q(x)] (a)', '(λx.P(x) ∧ Q(x))(a)'],
  // brackets group and never delimit a quantifier's scope
  ['Ax.[P(x) & Q(x)] & R(x)', '∀x.P(x) ∧ Q(x) ∧ R(x)'],
  ['Lx[a] (b)', 'λx.a(b)'],
  // typed identifiers; a binder's variable is a whole identifier
  ['Lx_e.P(x)', 'λx.P(x)'],
  ['LV_<e,<e,vt>>.LT.V(x)(T)', 'λVλT.V(x, T)'],
  ['Lmxe.mxe(e)', 'λmxe.mxe(e)'],
  // application by brackets and by juxtaposition
  ['Q[Lx.R(x)]', 'Q(λx.R(x))'],
  ['LX.LY. Ex. X x & Y x', 'λXλY.∃x.X(x) ∧ Y(x)'],
  ['P(x) V Q(x)', 'P(x) ∨ Q(x)'],
  // sets, relations, numbers
  ['LP.LQ.{x | P(x)} << {x | Q(x)}', 'λPλQ.(λx.P(x)) ⊆ (λx.Q(x))'],
  ['LP.LQ.[|P ^^ Q| >= k*|P|]', 'λPλQ.|P ∩ Q| ≥ k · |P|'],
  ['P VV Q != \\emptyset', 'P ∪ Q ≠ ∅'],
  ['P <<< Q', 'P ⊊ Q'], ['P !<< Q', 'P ⊄ Q'], ['P >> Q', 'P ⊇ Q'], ['P >>> Q', 'P ⊋ Q'], ['P !>> Q', 'P ⊅ Q'],
  ['x <: y + z', 'x ≤ y ⊕ z'],
  ['Ld.Lx.[card(x,w) >= d]', 'λdλx.card(x, w) ≥ d'],
  // escaped capitals and Greek names
  ['Le.HUGG\\ING(e)', 'λe.HUGGING(e)'],
  ['\\L\\ITT\\L\\E(x)', 'LITTLE(x)'],
  ['\\alpha(x) & \\Omega', 'α(x) ∧ Ω'],
  ['p ^ q', 'p ∧ q'],
];
for (const [src, want] of READ) eq('LC reader: ' + src, lc(src), want);
eq('single letter identifiers: Pabc', lc('Pabc', { syntax: 'lc', single: true }), 'P(a, b, c)');
eq('single letter identifiers: λyλxf(x)(a)', lc('λyλxf(x)(a)', { syntax: 'lc', single: true }), 'λyλx.f(x, a)');
// the default reader is unchanged
eq('default reader: scope bracket', core('∀x[P(x)] ∧ Q(x)'), '(∀x.P(x)) ∧ Q(x)');
eq('default reader: card', core('card(x)'), '|x|');
eq('default reader: Agent', core('Agent(e)'), 'Agent(e)');
eq('default reader: spaced pipe', core('p | q'), 'p ∨ q');
ok('default reader: no juxtaposition', !E.tryParse('X x').ok);
ok('default reader: no set braces', !E.tryParse('{x | P(x)}').ok);
// annotations and types
const ann = E.tryParse('LR_<\'b,<\'b\'c>>Lb_\'b.R(b)(b)', undefined, LC);
eq('annotation with >> kept whole', ann.ok && E.typeToStr(ann.ast.vt), '⟨β,⟨β,γ⟩⟩');
eq('type run with variables', E.typeToStr(E.parseType("<'a'r,'r>")), '⟨⟨α,r⟩,r⟩');
eq('three-place product, curried', E.typeToStr(E.lcCurry(E.parseType('<e*e*e,t>'))), '⟨e,⟨e,⟨e,t⟩⟩⟩');
eq('printed for the reader', F.printIn({ syntax: 'lc' }, E.Sym('HUGGING')), 'HUGG\\ING');
// spoken and LaTeX forms of the new operators
eq('LaTeX of ∩ and ≥', E.toLaTeX(E.tryParse('|P ^^ Q| >= k', undefined, LC).ast), '\\lvert P \\cap Q\\rvert \\geq k');

/* ---- B. the file -------------------------------------------------------- */
const read = (f) => fs.readFileSync(path.join(FIX, f), 'utf8');
const set = F.parseFile(read('declared.txt'), 'declared.txt');
eq('syntax', set.syntax, 'lc');
eq('title is the first line', set.title, 'Lambda Calculator conventions');
eq('every entry read', set.lexList.filter((l) => !(l.term && l.type && !l.err)).map((l) => l.src).join(' | '), '');
const typeOf = (word, i = 0) => ty((set.lexAlts[word] || [])[i] && set.lexAlts[word][i].type);
eq('likes', typeOf('likes'), '⟨e,⟨e,t⟩⟩');
eq('most', typeOf('most'), '⟨⟨e,t⟩,⟨⟨e,t⟩,t⟩⟩');
eq('subset-every', typeOf('subset-every'), '⟨⟨e,t⟩,⟨⟨e,t⟩,t⟩⟩');
eq('no-set', typeOf('no-set'), '⟨⟨e,t⟩,⟨⟨e,t⟩,t⟩⟩');
eq('part', typeOf('part'), '⟨e,⟨e,t⟩⟩');
eq('escaped capitals in an entry', typeOf('glad'), '⟨e,t⟩');
eq('Greek name of a defined word', typeOf('α'), '⟨e,t⟩');
eq('polymorphic entry', typeOf('geach'), '⟨⟨α,β⟩,⟨⟨γ,α⟩,⟨γ,β⟩⟩⟩');
eq('declared type with a run of variables', typeOf('cont'), '⟨⟨⟨e,e⟩,e⟩,e⟩');
eq('a declared polymorphic constant', typeOf('nice'), '⟨α,t⟩');
eq('two entries for every', set.lexAlts.every.length, 2);
eq('the first entry is the default', set.lex.every, set.lexAlts.every[0]);
eq('rules named in the file', [set.config.fa, set.config.pm, set.config.nn, set.config.pa, set.config.ifa, set.config.fc].join(), 'true,true,true,true,false,false');
eq('groups', set.groups.map((g) => g.kind).join(), 'types,conversion,tree');
eq('directions over two lines, with an expression', set.groups[0].directions, 'Give the type of each expression, as in λx.sleep(x), which has type <e,t>.');
eq('points per exercise', set.groups[0].problems.map((p) => p.points).join(), '5,5');
eq('a bare instructions line is ignored', set.groups[0].problems[1].gloss, 'Here the binder\'s variable has a type of its own.');
eq('type exercise answers', set.groups[0].problems.map((p) => ty(p.answerType)).join(' ; '), '⟨e,t⟩ ; ⟨⟨e,e⟩,e⟩');
eq('conversion exercises read', set.groups[1].problems.map((p) => p.err || 'ok').join(), 'ok,ok,ok');
eq('a conversion line starting with [ is not a tree', set.groups[1].problems[0].kind, 'conversion');
ok('label subscripts and superscripts', set.groups[2].problems.some((p) => p.tree.includes('[.DP₁') && p.tree.includes('[.V⁰')));
// line endings of old Mac files
const cr = F.parseFile(read('declared.txt').replace(/\r?\n/g, '\r'), 'cr');
eq('CR line endings', cr.lexList.length + '/' + cr.groups.length, set.lexList.length + '/' + set.groups.length);
// the default typing conventions, and single letter identifiers
const def = F.parseFile(read('defaults.txt'), 'defaults.txt');
eq('default conventions: types', def.groups[0].problems.map((p) => ty(p.answerType)).join(' ; '), '⟨e,t⟩ ; ⟨e,⟨e,t⟩⟩ ; t');
eq('single letter identifiers', def.singleLetter, true);
const cleared = F.parseFile('T\nconstants of type <e,t> : sleep\ndefine x : Lx.P(x)\n', 't');
eq('a declaration clears the defaults', cleared.typeEnv.P, undefined);
// the binary saved-work file
let thrown = '';
try { F.parseFile('LAMBDA-UPENN\u0000\u0001binary', 'saved.lbd'); } catch (e) { thrown = e.message; }
eq('binary .lbd refused', thrown, F.LBD_MESSAGE);
eq('binary .lbd in diagnostics', F.parseFile('LAMBDA-UPENN\u0000', 'x', { collect: true }).diagnostics[0].level, 'error');

/* ---- C. trees ----------------------------------------------------------- */
const TREES = [
  ['[.S Ann sleeps]', 't', 'sleep(ann)'],
  ['[.S Ann [.VP (is) happy]]', 't', 'happy(ann)'],
  ['[.S [.DP every dog] [.VP likes Bo]]', 't', '∀x.dog(x) → like(x, bo)'],
  ['[.S Bo [.VP likes [.DP every dog]]]', 't', '∀x.dog(x) → like(bo, x)'],
  ['[.NP dog [who_1 [.S t_1 sleeps]]]', '⟨e,t⟩', 'λx.dog(x) ∧ sleep(x)'],
  ['[.S he_2 sleeps]', 't', 'sleep(x2)'],
  ['[.NP dog [which<e>_3 [.S Bo [.VP likes t<e>_3]]]]', '⟨e,t⟩', 'λx.dog(x) ∧ like(bo, x)'],
  ['[.S Ann sleeps=Lx.dog(x);]', 't', 'dog(ann)'],
  ['[.S [.DP₁ a dog] [.V⁰ sleeps]]', 't', '∃x.dog(x) ∧ sleep(x)'],
  ['[.S Ann [.NP nice dog]]', 't', 'nice(ann) ∧ dog(ann)'],
];
for (const [tree, wantType, wantTerm] of TREES) {
  const root = F.parseTree(tree), sol = F.solveTree(root, set), r = sol[root.id];
  eq('tree ' + tree, r ? ty(r.type) + ' ' + E.toStr(r.term) : '—', wantType + ' ' + wantTerm);
}
{
  const root = F.parseTree('[.S Bo [.VP likes [.DP every dog]]]'), sol = F.solveTree(root, set);
  const every = root.children[1].children[1].children[0];
  eq('the entry the solver chose', sol[every.id].alt, 1);
  eq('the entries offered', sol[every.id].alts.length, 2);
  const typed = F.parseTree('[1<n> [t<n>_1 x]]');
  eq('index types', ty(F.indexTypes(set, typed)['1']), 'n');
  eq('trace of a pronoun', JSON.stringify(F.traceOf(set, 'him_4')), '{"idx":"4","type":null}');
  eq('no pronoun without the underscore', F.traceOf(set, 'he4'), null);
  eq('vacuous word', F.isVacuous(set, { word: '(of)', children: [] }), true);
  eq('relative pronoun binds its index', F.treeIndexOf(set, { word: 'who_7', children: [] }), '7');
  eq('the default conventions are unchanged', F.treeIndexOf({}, { word: 'who_7', children: [] }), null);
}
{
  const root = F.parseTree('[Ann [not runs]]'), r = F.solveTree(root, def)[root.id];
  eq('Function Composition', r ? ty(r.type) + ' ' + E.toStr(r.term) : '—', 't ¬P(a)');
  const fc = F.candidateFC([{ term: E.Sym('f'), type: { from: 't', to: 't' } }, { term: E.Sym('g'), type: { from: 'e', to: 't' } }]);
  eq('Function Composition offered', fc.ok && ty(fc.result.type), '⟨e,t⟩');
}

/* ---- D. the exercises --------------------------------------------------- */
eq('readType <e,t>', ty(F.readType('<e,t>')), '⟨e,t⟩');
eq('readType et', ty(F.readType('et')), '⟨e,t⟩');
eq('readType ⟨⟨e,t⟩,t⟩', ty(F.readType('⟨⟨e,t⟩,t⟩')), '⟨⟨e,t⟩,t⟩');
eq('readType rejects trailing letters', F.readType('<e,t>x'), null);
ok('types equal up to renaming', F.typeAlphaEqual(F.readType("<'b,t>"), { from: { var: 'a' }, to: 't' }));
ok('renaming is one to one', !F.typeAlphaEqual(F.readType("<'a,'a>"), F.readType("<'a,'b>")));
ok('a variable is not a concrete type', !F.typeAlphaEqual(F.readType("<'a,t>"), F.readType('<e,t>')));
const P = (s) => E.tryParse(s, undefined, LC).ast;
const step = (cur, ans) => { const r = F.conversionStep(P(cur), P(ans)); return (r.ok ? 'ok ' + r.kind + (r.done ? ' done' : '') : 'no') ; };
eq('one conversion', step('[Lx.Ly.like(x,y) & sleep(x)] (a) (b)', '[Ly.like(a,y) & sleep(a)] (b)'), 'ok step');
eq('the last conversion', step('[Ly.like(a,y) & sleep(a)] (b)', 'like(a,b) & sleep(a)'), 'ok step done');
eq('two conversions at once', step('[Lx.Ly.like(x,y) & sleep(x)] (a) (b)', 'like(a,b) & sleep(a)'), 'no');
eq('unchanged', step('[Lx.Ly.like(x,y) & sleep(x)] (a) (b)', '[Lx.Ly.like(x,y) & sleep(x)] (a) (b)'), 'no');
eq('a capturing conversion', step('[Lx.Ey.see(y,x)] (y)', 'Ez.see(z,y)'), 'no');
eq('the alphabetic variant first', step('[Lx.Ey.see(y,x)] (y)', '[Lx.Ez.see(z,x)] (y)'), 'ok variant');
eq('then the conversion', step('[Lx.Ez.see(z,x)] (y)', 'Ez.see(z,y)'), 'ok step done');
eq('an expression with no redex', step('sleep(a)', 'sleep(a)'), 'ok same done');
eq('an inner redex', step('sleep([Lx.x](a))', 'sleep(a)'), 'ok step done');
ok('captures', E.betaCaptures(P('[Lx.Ey.see(y,x)] (y)')));
ok('no capture', !E.betaCaptures(P('[Lx.Ey.see(y,x)] (z)')));
eq('the variant offered', E.toStr(E.alphaVariantAt(P('[Lx.Ey.see(y,x)] (y)'), [])), '(λx.∃z.see(z, x))(y)');

if (fails.length) {
  console.log(`✗ lambda calculator suite: ${fails.length} failed, ${pass} passed\n`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log(`✓ lambda calculator suite OK — ${pass} checks (reader, file, trees, type and conversion exercises)`);
