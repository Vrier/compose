/* ===========================================================================
   COMPOSE — which exercises count as solved (S196): compose/ticks.js.

   A tick carries the mark of the tree it was earned on. This suite checks the
   marks on the library's trees, that joining the ticks of two places gives the
   same whichever is first and loses none, that a tick from before S196 takes
   the mark of the tree it meets, and that a tick counts on its own tree only.
   The page's side (the account, a class, two browsers) is in test/browser.mjs.

     node test/ticks.mjs
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), EX = path.join(ROOT, 'compose', 'exercises');
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'compose', 'ticks.js'), 'utf8'), { filename: 'ticks.js' });
const T = window.ComposeTicks;
let n = 0; const fails = [];
const ok = (c, name, extra) => { n++; if (!c) fails.push(name + (extra !== undefined ? '\n      ' + JSON.stringify(extra).slice(0, 300) : '')); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const as = (v) => (typeof v === 'string' ? v.split(' ').sort().join(' ') : v);

// ---- marks
const M = T.treeMark;
ok(M('[.S [.DP Frodo ] [.VP runs ] ]') === M('[.S  [.DP Frodo] [.VP runs]]'), 'spacing is no edit');
ok(M('[.S [.DP Frodo ] [.VP runs ] ]') !== M('[.S [.DP Frodo ] [.VP sleeps ] ]'), 'another word is one');
ok(M('') === null && M(undefined) === null && M('  ') === null, 'no tree, no mark');
const of = new Map(); let trees = 0;
for (const f of fs.readdirSync(EX).filter((x) => x.endsWith('.compose.json'))) {
  const walk = (x) => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== 'object') return;
    for (const k of Object.keys(x)) if (k === 'tree' && typeof x[k] === 'string') {
      const m = M(x[k]), t = x[k].replace(/\s+/g, ' ').replace(/ ?([\[\]]) ?/g, '$1').trim(); trees++;
      ok(/^t[0-9a-z]+$/.test(m), 'a mark is one word', m);
      ok(!of.has(m) || of.get(m) === t, 'two trees of the library have one mark', [of.get(m), t]);
      of.set(m, t);
    } else walk(x[k]);
  };
  walk(JSON.parse(fs.readFileSync(path.join(EX, f), 'utf8')));
}
ok(trees > 300, 'the library was read', trees);

// ---- joining: the same in any order, nothing lost, and again changes nothing
const vals = [undefined, false, true, 'ta', 'tb', 'ta tb', 'tb tc'];
for (const a of vals) for (const b of vals) {
  const j = T.join(a, b);
  ok(as(j) === as(T.join(b, a)), 'joined either way round', [a, b, j, T.join(b, a)]);
  ok(T.join(j, b) === j && T.join(j, a) === j, 'joined again', [a, b, j]);
  ok(!!j === !!(a || b), 'a tick of either is a tick', [a, b, j]);
  for (const m of ['ta', 'tb', 'tc']) ok((String(j).split(' ').includes(m)) === [a, b].some((v) => String(v).split(' ').includes(m)), 'with the marks of both', [a, b, j]);
  for (const c of vals) ok(as(T.join(j, c)) === as(T.join(a, T.join(b, c))), 'three places, in any order', [a, b, c]);
}
ok(T.join(true, 'ta') === 'ta', 'the tree is known once one place knows it');
const here = { x: 'ta', y: true };
ok(T.joinAll(here, { x: 'ta', y: true, z: false }) === here, 'the same object where nothing is added');
ok(same(T.joinAll(here, { x: 'tb', w: 'tc' }), { x: 'ta tb', y: true, w: 'tc' }) && same(here, { x: 'ta', y: true }), 'stores are joined, and neither is changed');
ok([null, [], 'x', 3].every((b) => T.joinAll(here, b) === here), 'anything but a store adds nothing');

// ---- a tick from before S196
const marks = { x: 'ta', y: 'tb' };
ok(same(T.marked({ x: 'tz', y: true, w: true, v: false }, marks), { x: 'tz', y: 'tb', w: true, v: false }), 'it takes the mark of the tree it meets, and no other tick does');
ok(T.marked(here, { x: 'tq' }) === here, 'the same object where nothing is marked');

// ---- what counts
const kept = { x: 'ta', y: 'ta', w: 'tz', v: true };
ok(same(T.counting(kept, marks), { x: 'ta', w: 'tz', v: true }), 'a tick on another tree does not count; one with no tree to compare does', T.counting(kept, marks));
ok(T.counting(kept, {}) === kept, 'the same object where all count');
ok(same(T.counting(kept, { y: 'ta' }), kept), 'an edit that is undone brings the tick back');
ok(T.counts('ta tb', 'ta') && T.counts('ta tb', 'tb') && !T.counts('ta tb', 'tc') && !T.counts('', 'ta'), 'solved on two trees, it counts on both');

fails.forEach((f) => console.error('  ✗ ' + f));
console.log(fails.length ? '✗ ticks: ' + fails.length + ' of ' + n + ' failed' : '✓ ticks OK — ' + n + ' checks, ' + of.size + ' trees');
process.exit(fails.length ? 1 : 0);
