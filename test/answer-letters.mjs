/* ===========================================================================
   COMPOSE — the letters on the keys under an answer (S183)
   LCFormat.answerLetters, over every derivation of the library: variables the
   worksheet declares, names of basic things in the tree's own words, and
   nothing from an entry the student writes.
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'compose');
globalThis.window = globalThis; globalThis.LC_FILES = {};
for (const f of ['engine.js', 'lcformat.js', 'exercises.js', 'sample-exercise.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const F = window.LCFormat;
let checks = 0, bad = 0, trees = 0, most = 0;
const ok = (cond, what) => { checks++; if (!cond) { bad++; if (bad < 20) console.error('✗ ' + what); } };
const setOf = (text, key) => { const r = F.parseFile(text, key); return r.set || r; };

for (const f of fs.readdirSync(path.join(SRC, 'exercises')).filter((x) => x.endsWith('.compose.json')).sort()) {
  const set = setOf(fs.readFileSync(path.join(SRC, 'exercises', f), 'utf8'), f);
  const declared = new Set(F.declaredVariables(set).flatMap((g) => g.names));
  for (const g of set.groups) for (const p of g.problems) {
    if (!p.tree) continue;
    let root; try { root = F.parseTree(p.tree); } catch (e) { continue; }
    trees++;
    const L = F.answerLetters(set, root), all = L.vars.concat(L.names), at = f + ' ' + p.gloss;
    most = Math.max(most, all.length);
    ok(new Set(all).size === all.length, at + ': a letter has two keys: ' + all.join(' '));
    ok(L.vars.every((n) => declared.has(n) || /^x\d+$/.test(n)), at + ': a variable the worksheet does not declare: ' + L.vars.join(' '));
    ok(L.names.every((n) => typeof set.constEnv[n] === 'string'), at + ': a name that is no basic thing: ' + L.names.join(' '));
    const leaves = []; (function go(n) { if (n.word) leaves.push(F.plainLeaf(n.word)); (n.children || []).forEach(go); })(root);
    const open = set.lexList.filter((l) => !l.studentWrites && l.words.some((w) => leaves.includes(F.plainLeaf(w))));
    ok(L.names.every((n) => open.some((l) => JSON.stringify(l.term).includes('"' + n + '"'))), at + ': a name from a word that is not in the tree, or is for the student to write: ' + L.names.join(' '));
  }
}
const demo = setOf(window.COMPOSE_SAMPLE.text, 'sample'), b1 = demo.groups[1].problems[0];
const L = F.answerLetters(demo, F.parseTree(b1.tree));
ok(L.vars.join(' ') === 'x y z P p' || L.vars.join(' ') === 'x y z P', 'the variables of Getting Started: ' + L.vars.join(' '));
ok(L.names.join(' ') === 'f g', 'Frodo and Gandalf, and not Sam: ' + L.names.join(' '));
ok(trees > 700, 'the library was read: ' + trees);
ok(most <= 24, 'no exercise has more keys than fit: ' + most);

if (bad) { console.error('✗ answer letters: ' + bad + ' of ' + checks + ' checks failed'); process.exit(1); }
console.log('✓ answer letters OK — ' + trees + ' derivations, ' + checks + ' checks, ' + most + ' keys at most');
