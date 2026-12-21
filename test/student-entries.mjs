/* ===========================================================================
   COMPOSE — entries the student writes (S109)

   A lexicon entry marked "studentWrites" is written by the student and checked
   against the worksheet's denotation (LCFormat.checkEntry). These checks hold:

     A. THE FORMAT — the mark is read, reported where it cannot be used, and
        leaves the solver's answer unchanged.
     B. THE CHECK — an equivalent entry of the same type is accepted, and each
        other entry is refused for the reason that fits it.
     C. THE LIBRARY — every readable entry of every worksheet accepts itself,
        printed as the app prints it, so any of them can be marked.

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
const E = window.LC, F = window.LCFormat;

let n = 0; const fails = [];
const ok = (name, cond, extra) => { n++; if (!cond) fails.push(name + (extra ? ' — ' + extra : '')); };
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), 'got ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want));

const sheet = (over) => Object.assign({
  compose: 1, title: 'T',
  domain: { constants: { e: 'a-s' }, variables: { e: 'x y z', '<e,t>': 'P Q', '<e,<e,t>>': 'R' } },
  lexicon: [
    { words: ['every', 'each'], denotation: 'λP.λQ.∀x[P(x) → Q(x)]', studentWrites: true },
    { words: ['hobbit'], denotation: 'λx.hobbit(x)', studentWrites: true },
    { words: ['old'], denotation: 'λP.λx.[old(x) ∧ P(x)]', studentWrites: true },
    { words: ['Frodo'], denotation: 'f', studentWrites: true },
    { words: ['chased'], denotation: 'λx.λy.chase(y,x)', studentWrites: true },
    { words: ['runs'], denotation: 'λx.run(x)' },
  ],
  rules: { composition: { functionApplication: true, nonBranchingNodes: true } },
  exercises: [{ id: 'a', title: 'A', items: [{ id: 'one', tree: '[.S [.DP [.D every ] [.NP hobbit ] ] [.VP runs ] ]' }] }],
}, over || {});

/* ---- A. the format ------------------------------------------------------- */
const set = F.parseJSON(sheet());
eq('marked entries', set.lexList.filter((l) => l.studentWrites).map((l) => l.words[0]), ['every', 'hobbit', 'old', 'Frodo', 'chased']);
ok('an unmarked entry has no mark', !('studentWrites' in set.lex.runs));
const tree = F.parseTree('[.S [.DP [.D every ] [.NP hobbit ] ] [.VP runs ] ]');
const leaves = []; (function walk(x) { if (!x.children || !x.children.length) leaves.push(x); else x.children.forEach(walk); })(tree);
eq('leaves that wait', leaves.filter((l) => F.studentEntryOf(set, l)).map((l) => l.word), ['every', 'hobbit']);
eq('a synonym is the same entry', F.entryKey(F.studentEntryOf(set, { word: 'each' })), 'every');
eq('a trace, an index and an inline entry do not wait', [{ word: 't_1' }, { word: '1' }, { word: 'every', entry: 'λx.x' }].map((l) => F.studentEntryOf(set, l)), [null, null, null]);
eq('an object property is not a word', F.studentEntryOf(set, { word: 'constructor' }), null);
const plain = F.parseJSON(sheet({ lexicon: sheet().lexicon.map((l) => ({ words: l.words, denotation: l.denotation })) }));
const root = (st) => { const t = F.parseTree('[.S [.DP [.D every ] [.NP hobbit ] ] [.VP runs ] ]'); return E.toStr(F.solveTree(t, st)[t.id].term); };
eq('the solver reads the key', root(set), root(plain));
const diags = (over) => F.parseJSON(sheet(over), 'T', { collect: true }).diagnostics.filter((d) => /studentWrites/.test(d.path)).map((d) => d.level);
eq('a clean worksheet', diags(), []);
eq('a mark that is not true or false', diags({ lexicon: [{ words: ['x1'], denotation: 'f', studentWrites: 'yes' }] }), ['error']);
eq('the aps idiom', diags({ idiom: 'aps', domain: { constants: { e: 'Ann' } }, lexicon: [{ words: ['Ann'], denotation: 'Ann', studentWrites: true }] }), ['warn']);
ok('an unreadable key is not left to the student', !F.parseJSON(sheet({ lexicon: [{ words: ['w'], denotation: 'λx.(', studentWrites: true }] })).lexList[0].studentWrites);

/* ---- B. the check -------------------------------------------------------- */
const check = (w, src) => F.checkEntry(set, set.lex[w], src);
const accept = (w, src) => { const r = check(w, src); ok('accept ' + w + ' := ' + src, r.ok, r.why); };
const refuse = (w, src, why, names) => { const r = check(w, src); ok('refuse ' + w + ' := ' + src + ' (' + why + ')', !r.ok && r.why === why && (!names || JSON.stringify(r.names) === JSON.stringify(names)), 'got ' + (r.ok ? 'accepted' : r.why + ' ' + JSON.stringify(r.names || ''))); };
accept('every', 'λP.λQ.∀x[P(x) → Q(x)]');
accept('every', 'LP.LQ.Az[P(z) -> Q(z)]');          // ASCII, another variable
accept('every', 'λQ.λP.∀y[Q(y) → P(y)]');          // α-variant of the λs
accept('hobbit', 'hobbit');                          // η
accept('hobbit', 'λy.hobbit(y)');
accept('hobbit', 'λy.(λx.hobbit(x))(y)');           // a β-redex is reduced
ok('an accepted entry is stored in normal form', E.isNormal(check('hobbit', 'λy.(λx.hobbit(x))(y)').term));
accept('old', 'λP.λx.[P(x) ∧ old(x)]');            // the order of conjuncts
accept('Frodo', 'f');
refuse('every', '', 'empty');
refuse('every', 'λP.λQ.∀x[P(x) →', 'read');
refuse('hobbit', 'λx.x(x)', 'type');
refuse('every', 'λP.λQ.∃x[P(x) ∧ Q(x)]', 'meaning');
refuse('every', 'λQ.λP.∀x[P(x) → Q(x)]', 'meaning'); // the arguments the wrong way round
refuse('every', 'λP.∀x[P(x)]', 'othertype');
refuse('every', 'λx.λy.∀z[x(z) → y(z)]', 'type');   // x and y are individuals here
refuse('hobbit', 'λP.hobbit(P)', 'letters');
refuse('hobbit', 'λx.Hobbit(x)', 'constants', ['hobbit']);
refuse('Frodo', 'Frodo', 'constants', ['f']);
refuse('chased', 'λx.λy.chased(y,x)', 'constants', ['chase']);
refuse('chased', 'λx.λy.chase(x,y)', 'meaning');
refuse('hobbit', 'λx.hobbit(y)', 'unbound', ['y']);
eq('the type as typed', E.typeToStr(F.readEntry(set, 'λP.λQ.∀x[P(x) → Q(x)]').type), E.typeToStr(set.lex.every.type));
eq('a lone unknown symbol', F.readEntry(set, 'Frodo').bare, 'Frodo');
eq('a declared one', F.readEntry(set, 'f').bare, null);
eq('the outline', [F.entryOutline(set.lex.every), F.entryOutline(set.lex.Frodo)], ['λP.λQ. …', null]);
eq('the declared variables', F.declaredVariables(set).map((v) => E.typeToStr(v.type) + ' ' + v.names.join(' ')), [
  'e x y z', E.typeToStr(E.parseType('<e,t>')) + ' P Q', E.typeToStr(E.parseType('<e,<e,t>>')) + ' R']);

/* ---- C. the library ------------------------------------------------------ */
let entries = 0;
for (const f of fs.readdirSync(path.join(SRC, 'exercises')).filter((x) => x.endsWith('.compose.json')).sort()) {
  const j = JSON.parse(fs.readFileSync(path.join(SRC, 'exercises', f), 'utf8'));
  if (j.idiom) continue;
  const s = F.parseJSON(j);
  E.setNotation(s.notation || 'cc');
  for (const l of s.lexList) {
    if (!l.term || !l.type) continue;
    entries++;
    const a = F.checkEntry(s, l, l.src);
    ok(f + ' ' + l.words[0] + ' accepts its own source', a.ok, a.why);
    const b = F.checkEntry(s, l, F.printIn(s, l.term));
    ok(f + ' ' + l.words[0] + ' accepts itself printed', b.ok, b.why + ' ' + F.printIn(s, l.term));
  }
}

if (fails.length) { console.error('✗ student entries: ' + fails.length + ' of ' + n + ' checks failed\n  ' + fails.slice(0, 40).join('\n  ')); process.exit(1); }
console.log('✓ student entries suite OK — ' + n + ' checks (the mark, the check, ' + entries + ' library entries)');
