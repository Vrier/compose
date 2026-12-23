/* ===========================================================================
   COMPOSE — the companion to von Fintel & Heim, Intensional Semantics (S148)

   Beside what the library's suites ask of every worksheet, every derivation has
   to compose by its worksheet's own rules, come to its
   target, be sent back with another meaning, and take each of its steps as the
   app shows them. No external dependencies.
   =========================================================================== */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, '..', 'compose');
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { getElementById: () => null, createElement: () => ({ style: {}, appendChild() {} }), querySelector: () => null, addEventListener() {} };
window.LC_FILES = {}; window.LC_ORDER = [];
for (const f of ['engine.js', 'lcformat.js', 'exercises.js', 'links.js', 'feedback.js', 'readings.js', 'authoring.js']) vm.runInThisContext(fs.readFileSync(path.join(SRC, f), 'utf8'), { filename: f });
const E = window.LC, F = window.LCFormat, L = window.ComposeLinks, A = window.ComposeAuthoring;
E.setNotation('hk');

let n = 0, trees = 0, steps = 0; const fails = [];
const ok = (name, cond, extra) => { n++; if (!cond) fails.push(name + (extra ? ' — ' + extra : '')); return cond; };
const bundle = JSON.parse(fs.readFileSync(path.join(SRC, 'bundles', 'von-fintel-heim.compose-bundle.json'), 'utf8')), text = JSON.stringify(bundle);
let fresh = true; try { execFileSync(process.execPath, [path.join(HERE, '..', 'scripts', 'make-vfh-bundle.mjs'), '--check'], { stdio: 'ignore' }); } catch (e) { fresh = false; }
ok('the bundle is as the worksheets give it (npm run bundle:vfh)', fresh);
ok('within what a hosted companion holds', text.length < 2e6 && bundle.exercises.length <= 40 && new Set(bundle.exercises.map((x) => x.key)).size === bundle.exercises.length);

for (const { key, content } of bundle.exercises) {
  const { set, diagnostics } = F.parseJSON(content, key, { collect: true });
  const wrong = diagnostics.filter((d) => d.level === 'error'); ok(key + ' is valid', !wrong.length, JSON.stringify(wrong));
  ok(key + ' stands under a chapter', bundle.chapters.some((c) => key === c.prefix || key.startsWith(c.prefix + '.') || key.startsWith(c.prefix + '-')));
  const allow = Object.assign({}, set.config, set.config.qr ? { pa: true } : {}), used = new Set();
  for (const p of set.groups.flatMap((g) => g.problems)) {
    const at = key + ' ' + p.id, root = F.parseTree(p.tree); trees++;
    (function walk(x) { if (x.word) used.add(x.word); x.children.forEach(walk); })(root);
    if (!ok(at + ' composes as marked', (F.compositionReach(root, set, allow).failures.length > 0) === (p.composes === false)) || p.composes === false) continue;
    const goals = (p.targets || []).map((t) => F.readTarget(set, t).term), meets = (t, g) => F.meetsTarget(t, g) === true;
    ok(at + ' has targets that read', goals.length > 0 && goals.every(Boolean));
    const d = A.diagnoseTree(p.tree, set, allow).issues.filter((i) => i.level !== 'info'); ok(at + ': the editor has no complaint', !d.length || allow.qr, JSON.stringify(d));
    if (allow.qr) { const all = A.meaningsOf(p.tree, set, allow).list; goals.forEach((g, i) => ok(at + ': target ' + (i + 1) + ' is reached', all.some((m) => meets(m.term, g)))); continue; }
    const sol = F.solveTree(root, set), top = sol[root.id];
    if (!ok(at + ' is solved', !!top)) continue;
    ok(at + ' comes to its target', goals.some((g) => meets(top.term, g)), E.toStr(top.term));
    ok(at + ' and not to its negation', !goals.some((g) => meets(E.Not(top.term), g)));
    const M = L.model(set, root, (x) => sol[x.id] || null); ok(at + ': its formulas are linked', M.lost === 0, String(M.lost));
    (function go(x) { x.children.forEach(go); const m = sol[x.id]; if (!m) return; steps++;
      const back = E.tryParse(E.toStr(m.term), 'hk'); ok(at + ' at ' + (x.label || x.word) + ': the formula shown can be typed', back.ok && F.judgeAnswer(back.ast, m.term) === 'ok', E.toStr(m.term) + ' | ' + (back.error || '')); })(root);
  }
  for (const l of set.lexList) ok(key + ': “' + l.words[0] + '” is used', l.words.some((w) => used.has(w)));
}
if (fails.length) { console.error('✗ von Fintel & Heim suite FAILED — ' + fails.length + ' of ' + n + ' checks:\n  ' + fails.slice(0, 40).join('\n  ')); process.exit(1); }
console.log('✓ von Fintel & Heim suite OK — ' + n + ' checks (' + bundle.exercises.length + ' worksheets, ' + trees + ' derivations, ' + steps + ' steps typed back)');
