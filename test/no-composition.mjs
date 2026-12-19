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
const E = window.LC, F = window.LCFormat, D = window.LCData;

let pass = 0;
const fails = [];
function eq(what, got, want) {
  if (got === want) { pass++; return; }
  fails.push(`${what}\n    got:  ${got}\n    want: ${want}`);
}
const nodeName = (root, id) => { let found = null; (function w(n) { if (n.id === id) found = n; (n.children || []).forEach(w); })(root); return found ? (found.label || found.word || '•') : '?'; };
const failuresAt = (tree, set, allow) => { const root = F.parseTree(tree); return F.compositionReach(root, set, allow).failures.map((id) => nodeName(root, id)).join(','); };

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

if (fails.length) {
  console.log(`✗ no-composition suite: ${fails.length} failed, ${pass} passed\n`);
  for (const f of fails) console.log('  ✗ ' + f);
  process.exit(1);
}
console.log(`✓ no-composition suite OK — ${pass} checks (${derivations} library derivations, ${marked} marked as not composing; the search)`);
