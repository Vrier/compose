// Open every Lambda Calculator exercise file under the given directories in
// COMPOSE, and report what COMPOSE reads and runs: lexical entries read, type
// and conversion exercises that can be checked, trees that compose to the
// root as given, and why the rest do not.
//
//   node tools/lambda-calculator/compat.mjs <dir> [<dir> …] [--json] [--files]
//
// The files are the Lambda Calculator's own, so they are not in this
// repository. The public ones are in the wiki of
// github.com/nyusemantics/LambdaCalculatorPublic (files/examples and the two
// zip archives there). Identical files are counted once.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../../compose/engine.js');
const F = require('../../compose/lcformat.js');

const args = process.argv.slice(2);
const roots = args.filter((a) => !a.startsWith('--'));
if (!roots.length) { console.error('usage: node tools/lambda-calculator/compat.mjs <dir> [<dir> …] [--json] [--files]'); process.exit(2); }

const byHash = new Map();
(function walkAll() {
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) { if (f.name !== '__MACOSX' && f.name !== '.git') walk(p); }
      else if (/\.(txt|lbd)$/i.test(f.name)) {
        const b = fs.readFileSync(p); const h = crypto.createHash('md5').update(b).digest('hex');
        if (!byHash.has(h)) byHash.set(h, []); byHash.get(h).push(p);
      }
    }
  };
  roots.forEach(walk);
})();
const files = [...byHash.values()].map((ps) => ps.sort((a, b) => a.length - b.length || a.localeCompare(b))[0]).sort();

// why an entry is not read
const why = (err) => /type mismatch|mismatched|expects|must be|on non-truth/.test(err) ? 'ill-typed under the file\u2019s declarations'
  : /Unexpected|Expected|Unreadable/.test(err) ? 'notation COMPOSE does not read' : 'other';
const leaves = (n, out = []) => { if (!n.children || !n.children.length) out.push(n); else n.children.forEach((c) => leaves(c, out)); return out; };

const T = { files: 0, binary: 0, opened: 0, entries: 0, entriesRead: 0, types: 0, typesChecked: 0, conversions: 0, conversionsRead: 0,
  trees: 0, treesComposed: 0, treesNeedStudentEntry: 0, treesUnreadEntry: 0, treesNoRule: 0, filesWhole: 0 };
const causes = {}, per = [], noRule = [];
for (const file of files) {
  const name = path.relative(process.cwd(), file);
  const buf = fs.readFileSync(file);
  T.files++;
  let set;
  try { set = F.parseFile(buf.toString('utf8'), path.basename(file)); }
  catch (e) { if (e.message === F.LBD_MESSAGE) { T.binary++; per.push({ name, binary: true }); } else per.push({ name, error: e.message }); continue; }
  T.opened++;
  const rec = { name, entries: set.lexList.length, entriesRead: 0, types: 0, typesChecked: 0, conversions: 0, conversionsRead: 0, trees: 0, treesComposed: 0 };
  const unread = new Set();
  for (const lx of set.lexList) {
    if (lx.term && lx.type && !lx.err) rec.entriesRead++;
    else { lx.words.forEach((w) => unread.add(w)); const c = why(lx.err || ''); causes[c] = (causes[c] || 0) + 1; }
  }
  for (const g of set.groups) for (const p of g.problems) {
    if (p.kind === 'types') { rec.types++; if (p.answerType) rec.typesChecked++; }
    else if (p.kind === 'conversion') { rec.conversions++; if (F.parseIn(set, p.src).ok) rec.conversionsRead++; }
    else {
      rec.trees++;
      let root = null, res = {};
      try { root = F.parseTree(p.tree); res = F.solveTree(root, set); } catch (e) {}
      if (root && res[root.id]) { rec.treesComposed++; continue; }
      const missing = root ? leaves(root).filter((n) => !res[n.id] && F.treeIndexOf(set, n) === null && !F.isVacuous(set, n)).map((n) => n.word || '') : ['?'];
      if (missing.some((w) => unread.has(w))) T.treesUnreadEntry++;
      else if (missing.length) T.treesNeedStudentEntry++;
      else { T.treesNoRule++; noRule.push(name + ' :: ' + p.tree); }
    }
  }
  for (const k of ['entries', 'entriesRead', 'types', 'typesChecked', 'conversions', 'conversionsRead', 'trees', 'treesComposed']) T[k] += rec[k];
  rec.whole = rec.entriesRead === rec.entries && rec.typesChecked === rec.types && rec.conversionsRead === rec.conversions && rec.treesComposed === rec.trees;
  if (rec.whole) T.filesWhole++;
  per.push(rec);
}

if (args.includes('--json')) { console.log(JSON.stringify({ totals: T, causes, files: per, noRule }, null, 1)); process.exit(0); }
const pct = (a, b) => (b ? ' (' + Math.round(100 * a / b) + '%)' : '');
console.log('Lambda Calculator files: ' + T.files + ' distinct, ' + T.binary + ' binary saved-work (.lbd), ' + T.opened + ' opened');
console.log('lexical entries read      ' + T.entriesRead + ' of ' + T.entries + pct(T.entriesRead, T.entries));
for (const [c, n] of Object.entries(causes).sort((a, b) => b[1] - a[1])) console.log('  not read: ' + c + '  ' + n);
console.log('type exercises checkable  ' + T.typesChecked + ' of ' + T.types);
console.log('conversion exercises read ' + T.conversionsRead + ' of ' + T.conversions);
console.log('trees composing as given  ' + T.treesComposed + ' of ' + T.trees + pct(T.treesComposed, T.trees));
console.log('  a word with no entry (the student writes it)  ' + T.treesNeedStudentEntry);
console.log('  an entry COMPOSE does not read                ' + T.treesUnreadEntry);
console.log('  every leaf read, no rule composes             ' + T.treesNoRule);
console.log('files that run whole      ' + T.filesWhole + ' of ' + T.opened);
if (args.includes('--files')) {
  for (const r of per) console.log(JSON.stringify(r));
  console.log('--- every leaf read, no rule composes');
  noRule.forEach((l) => console.log(l));
}
