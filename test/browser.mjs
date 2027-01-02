/* ===========================================================================
   COMPOSE — the site in a browser (S122).

   Opens the built site, served by the pinned PocketBase over a throwaway
   data directory, in the engines behind Chrome, Firefox and Safari, and does
   what a visitor does: works exercises at desk, tablet and phone size, raises
   a phrase, comes back later, opens every worksheet, registers, hands out a
   class code and redeems it, reads the help pages and sends feedback. An
   error in the page fails the run wherever it happens.

     npm run test:browser                         all three engines
     node test/browser.mjs firefox                one
     node test/browser.mjs webkit --only phone    the journeys whose name has "phone"

   The browsers come from `npx playwright install chromium firefox webkit`,
   which is why this is not part of `npm test`. Needs server/pocketbase.
   WebKit on Linux is Safari's engine and not Safari: fonts, the keyboard of
   a phone and saving to the home screen are only seen on Apple's devices.

   Waits are for something to appear, never for a time. A picture of a
   journey that fails goes to the directory in COMPOSE_SHOTS, if it is set.
   =========================================================================== */
import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import * as playwright from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..'), SERVER = path.join(ROOT, 'server');
const EX = path.join(ROOT, 'compose', 'exercises'), PB = path.join(SERVER, 'pocketbase');
const args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const ENGINES = ['chromium', 'firefox', 'webkit'].filter((e) => !args.some((a) => ['chromium', 'firefox', 'webkit'].includes(a)) || args.includes(e));
if (!fs.existsSync(PB)) { console.error('✗ browser suite: server/pocketbase is not there (run server/get-pocketbase.sh)'); process.exit(1); }

/* ---- the answers, worked out by the engine itself ------------------------- */
globalThis.window = globalThis;
window.LC_FILES = {}; window.LC_ORDER = [];
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
['engine.js', 'lcformat.js', 'exercises.js'].forEach((f) => vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'compose', f), 'utf8'), { filename: f }));
const F = window.LCFormat;
const CODES = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(ROOT, 'compose', 'curated-codes.json'), 'utf8')).entries.map((e) => [e.key, e.code]));
const KEYS = fs.readdirSync(EX).filter((f) => f.endsWith('.compose.json')).map((f) => f.replace('.compose.json', '')).sort();
const { isHeld } = await import('../build/curated-map.mjs');
const PUBLISHED = KEYS.filter((k) => !isHeld(k)); // S175: what the site gives out
const words = (n) => (n.children && n.children.length ? n.children.map(words).join(' ') : n.word || '');
const RULE = { FA: 'Function Application', PM: 'Predicate Modification', NN: 'Non-branching', PA: 'Predicate Abstraction' };
function stepsOf(set, tree) {
  const sol = F.solveTree(tree, set), out = [];
  (function go(n) { if (!n.children || !n.children.length) return; n.children.forEach(go); const m = sol[n.id]; if (m) out.push({ id: n.id, rule: RULE[m.rule], answer: F.printIn(set, m.term) }); })(tree);
  return out;
}

/* ---- the server ----------------------------------------------------------- */
const ADMIN = { identity: 'suite@compose.test', password: 'SuitePass1234!' };
async function serve(port) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'compose-browser-'));
  execFileSync(PB, ['superuser', 'upsert', ADMIN.identity, ADMIN.password, '--dir', data], { stdio: 'ignore' });
  const child = spawn(PB, ['serve', '--http', '127.0.0.1:' + port, '--dir', data, '--hooksDir', './pb_hooks', '--migrationsDir', './pb_migrations', '--publicDir', './pb_public'], { cwd: SERVER, stdio: 'ignore' });
  const stop = () => new Promise((done) => { child.once('exit', () => { fs.rmSync(data, { recursive: true, force: true }); done(); }); child.kill(); });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch('http://localhost:' + port + '/api/health')).ok) return stop; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  await stop();
  throw new Error('the server did not come up');
}

/* ---- what a journey can do ------------------------------------------------ */
const SIZES = { desk: { width: 1440, height: 900 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 }, sideways: { width: 844, height: 390 }, low: { width: 360, height: 225 } };
let checks = 0;
const must = (cond, what) => { checks++; if (!cond) throw new Error(what); };
const count = (p, sel) => p.locator(sel).count();
const seen = (p, sel) => p.locator(sel).first().waitFor({ state: 'visible' });
const click = (p, sel) => p.locator(sel).first().click();
const node = (id) => '.tree-wrap [data-nodeid="' + id + '"]';
const card = (name) => '.rule-card:has-text("' + name + '")';
// the tree glides after a step: where something stands once it stands still
async function still(p, sel) {
  let was = null;
  for (let i = 0; i < 60; i++) { const b = await p.locator(sel).first().boundingBox(); if (b && was && Math.abs(b.x - was.x) + Math.abs(b.y - was.y) < 0.5) return b; was = b; await p.waitForTimeout(120); }
  throw new Error(sel + ' does not come to rest');
}
// S219: waitForFunction takes the promise of an async condition for true and goes on at
// once, so such a one is asked again until it holds
const until = (p, fn, arg) => (fn.constructor.name !== 'AsyncFunction' ? p.waitForFunction(fn, arg) : (async () => {
  for (const end = Date.now() + 15000; !(await p.evaluate(fn, arg));) { if (Date.now() > end) throw new Error('not reached: ' + String(fn).slice(0, 90)); await p.waitForTimeout(50); }
})());
const fits = async (p, where) => must(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), where + ' is wider than the screen');
const openSheet = async (p, base, key) => { await p.goto(base + '/?code=' + CODES[key]); await until(p, (c) => (localStorage.getItem('lc2-unlocked') || '').includes(c), CODES[key]); };
// the same on a phone, at the exercise whose row has the text
const openPhone = async (p, base, key, text) => {
  await openSheet(p, base, key);
  await seen(p, '.mb-home, .mb-sheet');
  if (await count(p, '.mb-home')) await p.locator('.mb-cont').tap();
  await p.locator('.mb-sheet button').filter({ hasText: text }).last().tap();
  await seen(p, '.fpg-node');
};
async function step(p, s) {
  await still(p, node(s.id)); // S180: a click on a tree that is still gliding misses
  await click(p, node(s.id));
  await click(p, card(s.rule));
  if (await count(p, '.dock input')) { await p.locator('.dock input').first().fill(s.answer); await p.keyboard.press('Enter'); }
  await seen(p, '.tree-wrap .node-meaning[data-fn="' + s.id + '"]');
}
// S229: the rule stands on a line of its own, as the book prints it, and each daughter
// under it on a line of hers, the arrows in a column
async function ruleAndDaughters(p, rule, names) {
  await seen(p, '.sl-line .sl-rule');
  const at = await p.evaluate(() => { const box = (e) => e.getBoundingClientRect(), all = (s) => Array.from(document.querySelectorAll('.sl-line ' + s)); return { rule: all('.sl-rule')[0].innerText, below: box(all('.sl-rule')[0]).bottom, names: all('.sl-name').map((e) => e.textContent), arrows: all('.sl-to').map((e) => ({ x: Math.round(box(e).left), y: box(e).top })), over: all('.sl-formula').some((e) => box(e).right > box(e.closest('.sl-line')).right + 1) }; });
  must(at.rule.trim() === rule, 'the rule as the book prints it: ' + at.rule);
  must(at.names.join() === names.join(), 'the daughters under it: ' + at.names.join());
  must(at.arrows.every((a, i) => a.x === at.arrows[0].x && a.y >= at.below - 1 && (!i || a.y > at.arrows[i - 1].y + 10)), 'each on a line of its own, the arrows in a column');
  must(!at.over, 'and no formula out of the box');
}
// S135: on a phone a visit opens Home, and an exercise is two taps in
async function intoFirst(p) { await seen(p, '.mb-home, .mb-sheet'); if (await count(p, '.mb-home')) await p.locator('.mb-cont').tap(); await seen(p, '.mb-sheet'); await p.locator('.mb-go').first().tap(); await seen(p, '.fpg-node'); }
const solved = (p) => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress') || '{}')).filter(Boolean).length);
const isSolved = async (p) => { await until(p, () => Object.values(JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress') || '{}')).filter(Boolean).length === 1).catch(() => { throw new Error('the exercise is not solved'); }); checks++; };

/* ---- the journeys --------------------------------------------------------- */
const sheet = (key) => { const parsed = F.parseFile(fs.readFileSync(path.join(EX, key + '.compose.json'), 'utf8'), key + '.compose.json'); return parsed.set || parsed; };
// A finger held on something (S151), given as the events a browser gives, since
// none of the engines here has the gesture itself: the finger goes down, the card
// opens, and then the finger lifts with the press and the click that follow it.
async function holdOn(p, sel) {
  const box = await still(p, sel), at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await p.evaluate((q) => {
    const el = document.elementFromPoint(q.x, q.y); window.__held = el;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, composed: true, pointerType: 'touch', isPrimary: true, pointerId: 7, clientX: q.x, clientY: q.y }));
  }, at);
  await seen(p, '.lcard.is-kept');
  await p.evaluate((q) => {
    const el = window.__held, o = { bubbles: true, cancelable: true, composed: true, clientX: q.x, clientY: q.y };
    el.dispatchEvent(new PointerEvent('pointerup', Object.assign({ pointerType: 'touch', isPrimary: true, pointerId: 7 }, o)));
    el.dispatchEvent(new MouseEvent('mousedown', o)); el.dispatchEvent(new MouseEvent('mouseup', o)); el.dispatchEvent(new MouseEvent('click', Object.assign({ detail: 1 }, o)));
  }, at);
}
const problemOf = (set, words) => { for (const g of set.groups) for (const x of g.problems || []) if (x.tree && (x.gloss || x.sentence || '').includes(words)) return x; throw new Error('no exercise "' + words + '"'); };
const email = (who) => who + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + '@example.com';
// S196: a class of one worksheet with two exercises, and a student in it; what the
// journeys on ticks do with them
async function tickClass(base) {
  const file = (verb) => ({ compose: 1, id: 'ticks', title: 'Ticks', domain: { constants: { e: 'f s' }, variables: { e: 'x y z' } },
    lexicon: [{ words: ['Frodo'], denotation: 'f' }, { words: ['runs'], denotation: 'Lx.run(x)' }, { words: ['sleeps'], denotation: 'Lx.sleep(x)' }],
    rules: { composition: { functionApplication: true } },
    exercises: [{ id: 'g', title: 'A', derivations: [{ id: 'a', sentence: 'Frodo ' + verb + '.', tree: '[.S [.DP Frodo ] [.VP ' + verb + ' ] ]', targets: [] }, { id: 'b', sentence: 'Frodo runs again.', tree: '[.S [.DP Frodo ] [.VP runs ] ]', targets: [] }] }] });
  const bundle = (verb) => ({ compose_bundle: 1, title: 'Tick class', chapters: [], worksheets: [{ key: 'w1', title: 'Ticks', content: file(verb) }] });
  const steps = (verb) => { const set = F.parseJSON(file(verb)); return stepsOf(set, F.parseTree(set.groups[0].problems[0].tree)); };
  const send = async (u, b, k, method) => { const r = await fetch(base + u, { method: method || 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, k ? { Authorization: k } : {}), body: b && JSON.stringify(b) }); const j = await r.json(); must(r.ok, u + ' answers ' + r.status + ' ' + JSON.stringify(j).slice(0, 200)); return j; };
  // eight sign-ins of an administrator a minute are let through (S152)
  const signedIn = async (n) => { try { return await send('/api/collections/_superusers/auth-with-password', ADMIN); } catch (e) { if (n > 13 || !/answers 429/.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 5000)); return signedIn(n + 1); } };
  const admin = (await signedIn(0)).token, pass = 'longpassword1';
  const person = async (role) => { const m = email(role); await send('/api/collections/users/records', { email: m, password: pass, passwordConfirm: pass, role }, admin); return send('/api/collections/users/auth-with-password', { identity: m, password: pass }); };
  const teacher = await person('instructor'), student = await person('student');
  const v = await send('/api/collections/versions/records', { title: 'Tick class', bundle: bundle('runs') }, teacher.token);
  await send('/api/compose/redeem', { code: v.unlockCode }, student.token);
  const key = 'class:' + v.slug + ':w1/g/i-a';
  const enter = async (q) => { await q.goto(base + '/about/'); await q.evaluate((x) => localStorage.setItem('lc2-auth', JSON.stringify(x)), { token: student.token, record: student.record }); };
  const openIn = async (q) => { await q.goto('about:blank'); await q.goto(base + '/#class:' + v.slug + ':w1/g.i-a'); await seen(q, '.colx-title:has-text("Ticks")'); await seen(q, '.colx-item'); };
  const kept = (q, at) => q.evaluate((k) => (JSON.parse(localStorage.getItem(k[0]) || '{}'))[k[1]], at || ['build-hosted-root:lc2-progress', key]);
  const onServer = async (at) => { const r = await send('/api/collections/progress/records', null, student.token, 'GET'); return ((r.items[0] || {}).data || {})[at || key]; };
  const reaches = async (want, at) => { for (let i = 0; i < 60; i++) { if (await onServer(at) === want) return; await new Promise((r) => setTimeout(r, 200)); } throw new Error('the account has ' + await onServer(at) + ' and not ' + want); };
  return { bundle, steps, send, teacher, v, key, enter, openIn, kept, onServer, reaches };
}

async function register(p, address) {
  await click(p, 'button:has-text("Create an account")');
  await p.locator('.si-input[type=email]').fill(address);
  await p.locator('.si-input[type=password]').fill('longpassword1');
  await click(p, '.si-submit');
  await until(p, () => !!JSON.parse(localStorage.getItem('lc2-auth') || '{}').token);
}

const JOURNEYS = [
  ['a first exercise at a desk', 'desk', async ({ p, base }) => {
    await p.goto(base + '/');
    await seen(p, '.node-box:has(.node-label:text-is("S"))');
    // S141: the rows stand close (122px for one line of formula, where they stood 156 apart), and no node on another
    const rows = await p.evaluate(() => { const svg = document.querySelector('.tree-svg'), k = svg.getBoundingClientRect().width / svg.getAttribute('width');
      const r = [...document.querySelectorAll('.tree-wrap:not(.tree-probe) .tree-node')].map((n) => n.getBoundingClientRect()), tops = [...new Set(r.map((x) => Math.round(x.top / k)))].sort((a, b) => a - b);
      return { step: tops[1] - tops[0], over: r.some((a, i) => r.some((b, j) => j > i && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2)) }; });
    must(rows.step >= 110 && rows.step <= 130 && !rows.over, 'the rows of the tree stand close and apart: ' + JSON.stringify(rows));
    for (const l of ['DP', 'VP']) { await click(p, '.node-box:has(.node-label:text-is("' + l + '"))'); await click(p, card('Non-branching')); }
    await click(p, '.node-box:has(.node-label:text-is("S"))');
    await click(p, card('Function Application'));
    await p.locator('.dock input').first().fill('run(f');
    await p.keyboard.press('Enter');
    await seen(p, '.answer-says');
    must(await solved(p) === 0, 'an answer that cannot be read solves nothing');
    await p.locator('.dock input').first().fill('');
    await p.keyboard.type('run(f)');
    await p.keyboard.press('Enter');
    await isSolved(p);
    await p.reload();
    await seen(p, '.colx-item.done');
    must(await solved(p) === 1, 'the work is still there after a reload');
  }],

  // S183: one switch between the tiles and the phone's keyboard. The test browser has no such keyboard: a stand-in
  // for the visual viewport takes its height off the screen, as a phone does
  ['the keys under an answer, and the phone’s keyboard', 'phone', async ({ p, base }) => {
    await p.addInitScript(() => {
      let h = null; const vv = new EventTarget();
      for (const [k, get] of Object.entries({ height: () => h || innerHeight, width: () => innerWidth, offsetTop: () => 0, scale: () => 1 })) Object.defineProperty(vv, k, { get });
      Object.defineProperty(window, 'visualViewport', { get: () => vv, configurable: true });
      window.kbTest = (px) => { h = px ? innerHeight - px : null; vv.dispatchEvent(new Event('resize')); };
    });
    const top = async (q) => Math.round((await p.locator(q).first().boundingBox()).y), typed = () => p.locator('.dock .entry input').first().inputValue();
    const way = (t) => p.locator('.ak-way:has-text("' + t + '")').tap(), up = (px) => p.evaluate((x) => window.kbTest(x), px);
    await p.goto(base + '/'); await intoFirst(p);
    for (let i = 0; i < 8 && !(await count(p, '.pa-answer')); i++) { await seen(p, '.rule-card'); await click(p, card(await p.locator('.fpg-node').first().innerText().then((x) => /^S\b/.test(x)) ? 'Function Application' : 'Non-branching')); await p.waitForTimeout(400); }
    await seen(p, '.ak-switch');
    must(await count(p, '.tiles-toggle') === 0 && await count(p, '.ak-way') === 2, 'one switch, and no second one for the tiles');
    must(await p.evaluate(() => { const d = document.querySelector('.dock'); return d.scrollHeight <= d.clientHeight + 1; }), 'every key is on the screen');
    must((await p.locator('.ak-letter').allInnerTexts()).join(' ') === 'x y z P p f' || (await p.locator('.ak-letter').allInnerTexts()).join(' ') === 'x y z P Q f', 'the letters of the exercise: ' + (await p.locator('.ak-letter').allInnerTexts()).join(' '));
    const before = await top('.pa-answer');
    await way('Keyboard'); await up(336); await seen(p, '.ak-strip');
    const after = await top('.pa-answer');
    must(before - after > 0 && before - after <= 190, 'the answer moves by what the keyboard adds, and no more: ' + (before - after) + 'px');
    const place = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return { foot: innerHeight - 336 - r('.dock').bottom, head: r('.prob-title').height > 0, map: r('.tmap').height > 0 && r('.tmap').bottom <= r('.dock').top + 1, says: getComputedStyle(document.querySelector('.ft-mapbar')).visibility }; });
    must(Math.abs(place.foot) <= 1, 'the keys stand right over the keyboard, with nothing between: ' + place.foot);
    must(place.head && place.map && place.says === 'visible', 'the sentence and the map stay in view');
    must(await p.evaluate(() => document.activeElement.matches('.dock .entry input') && !document.activeElement.hasAttribute('inputmode')), 'the field takes the keyboard');
    await p.keyboard.type('run(');
    await way('Tiles'); await up(0); await seen(p, '.ak-letters');
    must(await top('.pa-answer') === before, 'and the answer comes back to its place');
    must(await p.evaluate(() => document.activeElement.matches('.dock .entry input') && document.activeElement.getAttribute('inputmode') === 'none'), 'the cursor stays in the answer, with the keyboard down');
    await p.locator('.ak-letter:has-text("f")').tap(); await p.locator('.ak-symbols .sym-key[aria-label^="Insert )"]').tap();
    await until(p, () => document.querySelector('.dock .entry input').value === 'run(f)').catch(async () => { throw new Error('the keys go on from where the typing stopped: ' + await typed()); });
    // the phone's own key puts the keyboard away, and the switch follows it
    await way('Keyboard'); await up(336); await seen(p, '.ak-strip'); await up(0); await seen(p, '.ak-letters');
    // a small phone, where the formula and the answer need all there is
    await p.setViewportSize({ width: 375, height: 560 }); await way('Keyboard'); await up(300); await p.waitForTimeout(200);
    must(await p.evaluate(() => { const d = document.querySelector('.dock').getBoundingClientRect(), a = document.querySelector('.pa-answer').getBoundingClientRect(), s = document.querySelector('.ak-strip').getBoundingClientRect(); return a.top >= 0 && s.bottom <= innerHeight - 300 + 1 && d.top >= 0; }), 'on a small phone the answer and its keys have the room');
    await fits(p, 'the answer on a small phone'); await up(0); await p.setViewportSize({ width: 390, height: 844 });
    // Go on the phone's keyboard checks
    await way('Keyboard'); await p.keyboard.press('Enter'); await isSolved(p);
    must(!(await p.evaluate(() => document.documentElement.className.includes('kb-'))), 'and the page is as it was');
    // with the tiles off the page still keeps clear of the keyboard, and Tiles brings them back
    await p.evaluate(() => localStorage.setItem('lc2-answer-tiles', 'off'));
    await p.reload(); await p.locator('.ex-on button:has-text("Next exercise")').tap(); await seen(p, '.ex-place-at:has-text("Exercise 2 of 8")');
    for (let i = 0; i < 8 && !(await count(p, '.dock .entry input')); i++) { await seen(p, '.rule-card'); await click(p, card(await p.locator('.fpg-node').first().innerText().then((x) => /^S\b/.test(x)) ? 'Function Application' : 'Non-branching')); await p.waitForTimeout(400); }
    await p.locator('.dock .entry input').first().tap(); await up(336); await p.waitForTimeout(200);
    must(await p.evaluate(() => { const a = document.querySelector('.dock .entry').getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight - 336; }), 'with the tiles off the field is over the keyboard');
    await up(0); await p.locator('.tiles-toggle').tap(); await seen(p, '.ak-switch');
  }],

  // S181: the first worksheet, every item of it. S195: the last has a verb to shift, and
  // Show answer works it through the shift and solves nothing.
  ['the whole of Getting Started', 'desk', async ({ p, base }) => {
    await p.goto(base + '/');
    const text = await p.evaluate(() => window.COMPOSE_SAMPLE.text), set = (() => { const x = F.parseFile(text, 'sample'); return x.set || x; })();
    const items = set.groups.flatMap((g) => g.problems);
    must(items.length === 8, 'eight exercises');
    await click(p, 'button:has-text("Notes")');
    await until(p, () => document.querySelectorAll('.ld-doc ol.ld-ol > li').length === 4 && document.querySelectorAll('.ld-doc ul.ld-ul > li').length === 7);
    for (let i = 0; i < items.length; i++) {
      const d = items[i], root = F.parseTree(d.tree);
      if (i) await p.locator('.colx-item').nth(i).click();
      await seen(p, node(root.children[1].id));
      const plain = F.solveTree(root, set)[root.id], full = plain ? null : F.solveShifted(root, set, window.LCData.defaultAllowed(set), d.targets.map((t) => F.readTarget(set, t).term));
      if (plain) for (const s of stepsOf(set, root)) await step(p, s);
      else {
        must(await count(p, '.colx-item.done') === items.length - 1, 'the long tree is the last');
        for (let h = 0; h <= d.hints.length; h++) await click(p, '.hint-btn');
        await until(p, (n) => document.querySelectorAll('.tree-wrap .node-meaning[data-fn="' + n + '"]').length, root.id);
        must(await count(p, '.tree-wrap .shifted') === 1 && await count(p, '.colx-item.done') === items.length - 1, 'the worked answer has the shift, and solves nothing');
        if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'final-shown.png') });
        await click(p, '.reset-deriv-btn');
        await until(p, () => !document.querySelector('.tree-wrap .shifted'));
        const todo = []; (function go(n) { if (!n.children || !n.children.length) return; n.children.forEach(go); if (full[n.id]) todo.push(n.id); })(root);
        for (const id of todo) {
          const m = full[id].shifted ? full[id].baseMeaning : full[id];
          await step(p, { id, rule: RULE[m.rule], answer: F.printIn(set, m.term) });
          if (full[id].shifted) { await still(p, node(id)); await click(p, node(id)); await click(p, '.shift-card:has-text("RaiseO")'); await seen(p, node(id) + '.shifted'); }
        }
        if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'final-done.png') });
      }
      await until(p, (n) => Object.values(JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress') || '{}')).filter(Boolean).length === n, i + 1).catch(() => { throw new Error('exercise ' + (i + 1) + ' is not solved'); });
    }
    must(await count(p, '.colx-item.done') === 8, 'and all of them are ticked');
    // a tick from before S195, on the exercise that was taken out, is not counted
    await p.evaluate(() => { const k = 'build-hosted-root:lc2-progress', o = JSON.parse(localStorage.getItem(k)); o[Object.keys(o)[0].replace(/\/a\/.*$/, '/d/i-d1')] = true; localStorage.setItem(k, JSON.stringify(o)); });
    await p.reload();
    await seen(p, '.colx-item.done');
    must(/(^|\D)8 solved/.test(await p.locator('.sidebar button:has-text("Progress")').first().innerText()), 'the total has the eight and no more');
  }],

  // S201, S203: one hint stands over the tree at a time, and folds to a line
  ...['phone', 'tablet', 'desk'].map((size) => ['the hints, on a ' + size, size, async ({ p, base }) => {
    await p.goto(base + '/');
    const title = 'Every elf who greets Sam';
    if (size === 'phone') {
      await seen(p, '.mb-home, .mb-sheet');
      if (await count(p, '.mb-home')) await p.locator('.mb-cont').click();
      await p.locator('.mb-exrow:has-text("' + title + '")').click();
    } else {
      await seen(p, '.hint-btn');
      await p.evaluate(() => { location.hash = '#e.i-e1'; });
    }
    await until(p, (t) => [...document.querySelectorAll('.prob-title')].some((e) => e.textContent.includes(t)), title);
    await seen(p, '.hint-btn');
    const of = await p.evaluate(() => JSON.parse(window.COMPOSE_SAMPLE.text).exercises.pop().items[0].hints.length), said = () => p.locator('.hint-body').innerText(), tall = async () => (await p.locator('.hint-one').boundingBox()).height;
    const texts = [];
    for (let i = 1; i <= of; i++) {
      await p.locator('.hint-btn').click();
      await seen(p, '.hint-fold:has-text("Hint ' + i + ' of ' + of + '")');
      texts.push(await said());
      must(await count(p, '.hint-body') === 1 && await p.locator('.hint-body').isVisible(), 'one hint at a time, open');
    }
    must(new Set(texts).size === of, 'each with a text of its own');
    await p.locator('.hint-turn[aria-label="Previous hint"]').click();
    await seen(p, '.hint-fold:has-text("Hint ' + (of - 1) + ' of ' + of + '")');
    must(await said() === texts[of - 2], 'an arrow leads back to the hint before');
    const open = await tall();
    await p.locator('.hint-fold').click();
    await p.locator('.hint-body').waitFor({ state: 'hidden' });
    must(await tall() <= 48 && open > 70 && await p.locator('.hint-fold').getAttribute('aria-expanded') === 'false', 'folded it is one line');
    await p.locator('.hint-fold').click();
    must(await said() === texts[of - 2], 'and opens again where it was');
    await p.locator('.hint-btn').click();
    await p.locator('.hint-body').waitFor({ state: 'hidden' });
    must((await p.locator('.hint-btn').innerText()).includes('Answer shown'), 'the worked answer folds the hints');
  }]),

  ['a reset undone', 'desk', async ({ p, base }) => {
    const key = 'ch6.1-fa', set = sheet(key), steps = stepsOf(set, F.parseTree(set.groups[0].problems[0].tree));
    await openSheet(p, base, key);
    for (const s of steps.slice(0, -1)) await step(p, s);
    const made = await count(p, '.tree-wrap .node-meaning[data-fn]');
    const gone = () => until(p, (n) => document.querySelectorAll('.tree-wrap .node-meaning[data-fn]').length < n, made);
    await click(p, '.reset-deriv-btn');
    await gone();
    await click(p, '.reset-notice button');
    await until(p, (n) => document.querySelectorAll('.tree-wrap .node-meaning[data-fn]').length === n, made);
    must(!(await count(p, '.reset-notice')), 'the notice goes once the work is back');
    await click(p, '.reset-deriv-btn');
    await gone();
    await seen(p, '.reset-notice');
    await step(p, steps[0]);
    must(!(await count(p, '.reset-notice')), 'and goes with the first new step');
    await p.reload();
    await seen(p, '.tree-wrap [data-nodeid]');
  }],

  ['the unlock box by keyboard', 'desk', async ({ p, base, name }) => {
    await p.goto(base + '/');
    await click(p, '.sb-unlock-btn');
    await seen(p, '.ul-dialog');
    // Safari's Tab passes over buttons unless its owner sets it to stop there
    for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 5; i++) {
      await p.keyboard.press(name === 'webkit' ? 'Alt+' + key : key);
      must(await p.evaluate(() => !!document.activeElement.closest('.ul-dialog')), key + ' stays in the box');
    }
    await p.keyboard.press('Escape');
    must(!(await count(p, '.ul-dialog')), 'Escape closes it');
  }],

  ['a phrase raised by dragging it', 'desk', async ({ p, base }) => {
    const key = 'ch7.4-objraise', set = sheet(key), pr = set.groups[0].problems[0], tree = F.parseTree(pr.tree);
    await openSheet(p, base, key);
    const dp = (function find(n) { return words(n) === 'every hobbit' ? n : (n.children || []).map(find).find(Boolean); })(tree), id = dp.id;
    for (const s of stepsOf(set, dp)) await step(p, s);
    await p.locator('.qr-handle').first().hover();
    const from = await still(p, '.qr-handle');
    await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await p.mouse.down();
    const site = node(F.allSNodes(tree)[0].id);
    await p.mouse.move(from.x, from.y - 30, { steps: 4 });
    const to = await still(p, site);
    await p.mouse.move(to.x + to.width / 2, to.y + 10, { steps: 8 });
    await seen(p, '.tree-wrap [data-nodeid^="qrs-"]'); // the tree as the raise would leave it
    await p.mouse.up();
    const raised = F.applyQR(tree, id, F.allSNodes(tree)[0].id, F.raiseIndex(set, tree, id));
    await until(p, (n) => document.querySelectorAll('.tree-wrap [data-nodeid]').length === n, (function size(n) { return 1 + (n.children || []).reduce((s, c) => s + size(c), 0); })(raised));
    for (const s of stepsOf(set, raised)) if (!(await count(p, '.tree-wrap .node-meaning[data-fn="' + s.id + '"]'))) await step(p, s);
    await isSolved(p);
    // S157: the target this raised tree has reached names the words its parts come from
    await click(p, '.tc-toggle');
    await seen(p, '.prob-target-line.reached[data-part="t"]');
    await still(p, '.tree-wrap [data-lkbox]');
    await p.locator('.prob-target-line.reached .lk', { hasText: 'hobbit' }).first().hover();
    await until(p, () => !!document.querySelector('.tree-wrap [data-lkbox][data-lk]'));
    const litFrom = await p.evaluate(() => Array.from(document.querySelectorAll('.tree-wrap [data-lkbox][data-lk]')).map((x) => x.textContent.trim()));
    must(litFrom.length === 1 && litFrom[0] === 'hobbit', 'hobbit in the target of a raised tree lights the leaf hobbit: ' + litFrom.join(' | '));
  }],

  // S220: the relative clause of the subject is a clause, and is not over the object
  ['the places a phrase can raise to', 'desk', async ({ p, base }) => {
    const key = 'ch7.4-objraise', set = sheet(key), all = set.groups.flatMap((g) => g.problems), at = all.findIndex((x) => /travels fears some evil creature/.test(x.gloss)), tree = F.parseTree(all[at].tree);
    await openSheet(p, base, key);
    await p.locator('.colx-item').nth(at).click();
    const dp = (function find(n) { return words(n) === 'some evil creature' ? n : (n.children || []).map(find).find(Boolean); })(tree);
    await seen(p, node(dp.id));
    for (const s of stepsOf(set, dp)) await step(p, s);
    await p.locator(node(dp.id)).first().focus();
    await p.keyboard.press('r');
    await seen(p, '.qr-site');
    must(await count(p, '.qr-site') === 1, 'the object of a sentence can raise to one place: ' + (await p.locator('.qr-site').allInnerTexts()).join(' | '));
  }],

  // S150: steps written on a tree go once the tree is edited. The tick stays,
  // and so do the steps on a tree that is only spaced differently.
  ['a tree edited after it was worked on', 'desk', async ({ p, base }) => {
    const key = 'hk12-intensions', sheetOf = (first, second) => ({ compose: 1, id: 'edited', title: 'Edited trees',
      domain: { constants: { e: 'f s' }, variables: { e: 'x y z' } },
      lexicon: [{ words: ['Frodo'], denotation: 'f' }, { words: ['Sam'], denotation: 's' }, { words: ['runs'], denotation: 'Lx.run(x)' }, { words: ['sleeps'], denotation: 'Lx.sleep(x)' }],
      rules: { composition: { functionApplication: true } },
      exercises: [{ id: 'g', title: 'A', derivations: [{ id: 'a', sentence: 'Frodo runs.', tree: first, targets: ['run(f)'] }, { id: 'b', sentence: 'Sam runs.', tree: second, targets: [] }] }] });
    const before = sheetOf('[.S [.DP Frodo ] [.VP runs ] ]', '[.S [.DP Sam ] [.VP runs ] ]');
    const set = F.parseJSON(before), stepsA = stepsOf(set, F.parseTree(set.groups[0].problems[0].tree)), stepsB = stepsOf(set, F.parseTree(set.groups[0].problems[1].tree));
    const work = () => p.evaluate(() => JSON.parse(localStorage.getItem('build-hosted-root:lc2-work') || '{}'));
    const at = (id) => key + '/g/i-' + id;
    await p.route('**/files/worksheets/' + key + '.compose.json', (r) => r.fulfill({ json: before }));
    await openSheet(p, base, key);
    await seen(p, node(stepsA[0].id));
    await step(p, stepsA[0]);
    await click(p, '.colx-item >> nth=1');
    await seen(p, '.node-box:has(.node-label:text-is("S"))');
    for (const s of stepsB) await step(p, s);
    await isSolved(p);
    await until(p, (k) => { const w = JSON.parse(localStorage.getItem('build-hosted-root:lc2-work') || '{}'); return !!(w[k[0]] && w[k[0]].treeMark && w[k[1]] && w[k[1]].treeMark); }, [at('a'), at('b')]);
    const was = await work();
    must(was[at('a')].treeMark !== was[at('b')].treeMark, 'each tree has a mark of its own');
    await p.unroute('**/files/worksheets/' + key + '.compose.json');
    await p.route('**/files/worksheets/' + key + '.compose.json', (r) => r.fulfill({ json: sheetOf('[.S [.DP Frodo] [.VP runs]]', '[.S [.DP Sam ] [.VP sleeps ] ]') }));
    await p.goto(base + '/');
    await seen(p, '.said:has-text("An exercise was changed since you worked on it. Your steps on it are cleared.")');
    await until(p, (k) => !(k in JSON.parse(localStorage.getItem('build-hosted-root:lc2-work') || '{}')), at('b'));
    const now = await work();
    must(Object.keys(now[at('a')].meanings).length === 1 && now[at('a')].treeMark === was[at('a')].treeMark, 'steps on a tree that is only spaced differently are kept');
    must(await solved(p) === 1, 'the tick is kept');
    await seen(p, '.sb-nav-row:has-text("Progress"):has-text("0 solved")');
    await p.goto(base + '/#' + key + '/g.i-b');
    await seen(p, '.node-box:has(.node-label:text-is("S"))');
    must((await p.locator('.tree-wrap .node-word').allInnerTexts()).some((w) => w.trim() === 'sleeps'), 'the edited tree is shown');
    for (const st of stepsB) must(!(await count(p, '.tree-wrap .node-meaning[data-fn="' + st.id + '"]')), 'and none of the old steps are on it');
    await p.reload();
    await seen(p, '.node-box:has(.node-label:text-is("S"))');
    must(!(await count(p, '.said span')), 'it is said once');
    // S196: the tick went with the tree, and the edit undone brings it back
    await seen(p, '.ex-place-changed');
    must(!(await count(p, '.colx-item.done')), 'no exercise is ticked in the list');
    await p.unroute('**/files/worksheets/' + key + '.compose.json');
    await p.route('**/files/worksheets/' + key + '.compose.json', (r) => r.fulfill({ json: before }));
    await p.reload();
    await seen(p, '.colx-item.done');
    must(await count(p, '.colx-item.done') === 1 && !(await count(p, '.ex-place-changed')), 'with the first tree the tick is there again');
  }],

  // S196: a tick carries its tree through the account, a class and its /v/ page
  ['a tick follows its tree on two browsers', 'desk', async ({ p, base, browser, watch }) => {
    const { bundle, steps, send, teacher, v, key, enter, openIn, kept, onServer, reaches } = await tickClass(base);
    // solved in the first browser
    await enter(p); await openIn(p);
    for (const s of steps('runs')) await step(p, s);
    await seen(p, '.colx-item.done');
    const one = await kept(p);
    must(/^t[0-9a-z]+$/.test(one || ''), 'the tick has the mark of its tree: ' + one);
    await reaches(one);
    // seen in the second
    const context = await browser.newContext({ viewport: SIZES.desk }), q = watch(await context.newPage());
    q.setDefaultTimeout(15000);
    try {
      await enter(q);
      // a tick this browser kept from before the marks: the account knows its tree, and the tree is edited since
      await q.evaluate((k) => localStorage.setItem('build-hosted-root:lc2-progress', JSON.stringify({ [k]: true })), key);
      await send('/api/collections/versions/records/' + v.id, { bundle: bundle('sleeps') }, teacher.token, 'PATCH');
      await openIn(q);
      await until(q, (k) => (JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress')) || {})[k[0]] === k[1], [key, one]);
      await seen(q, '.ex-place-changed');
      must(!(await count(q, '.colx-item.done')), 'the second browser shows no tick on the edited tree');
      // the page of the class with no account, in the first browser: one store
      await p.goto(base + '/v/' + v.slug);
      await seen(p, '.tree-wrap [data-nodeid]');
      must(!(await count(p, '.colx-item.done')), 'nor does the page of the class');
      must(await kept(p, [v.slug + ':lc2-progress', 'w1/g/i-a']) === one, 'where the tick is kept with its mark');
      await seen(p, '.ex-place-changed');
      for (const s of steps('sleeps')) await step(p, s);
      await until(p, () => !document.querySelector('.ex-place-changed') && !!document.querySelector('.ex-place-tick'));
      const two = await kept(p, [v.slug + ':lc2-progress', 'w1/g/i-a']);
      must(two.split(' ').length === 2 && two.split(' ')[0] === one, 'solved again, it has the marks of both trees: ' + two);
      // and back in the app, on to the account and the second browser
      await openIn(p);
      await seen(p, '.colx-item.done');
      await reaches(two);
      await openIn(q);
      await seen(q, '.colx-item.done');
      // the edit undone: solved on that tree too
      await send('/api/collections/versions/records/' + v.id, { bundle: bundle('runs') }, teacher.token, 'PATCH');
      await openIn(q);
      await seen(q, '.colx-item.done');
      must(await kept(q) === two && await onServer() === two, 'and nothing is lost on the way');
    } catch (e) { if (process.env.COMPOSE_SHOTS) await q.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'ticks-second.png') }); throw e; } finally { await context.close(); }
  }],

  // S198: both open at once, neither loaded again after the other's work
  ['two browsers on one account, open at once', 'desk', async ({ p, base, browser, watch }) => {
    const { steps, v, key, enter, openIn, kept, reaches } = await tickClass(base), second = key.replace(/i-a$/, 'i-b');
    const context = await browser.newContext({ viewport: SIZES.desk }), q = watch(await context.newPage());
    q.setDefaultTimeout(15000);
    try {
      await enter(p); await openIn(p); await enter(q); await openIn(q);
      for (const s of steps('runs')) await step(p, s);
      await until(p, () => document.querySelectorAll('.colx-item.done').length === 1);
      const mark = await kept(p);
      await reaches(mark);
      // the second browser has not heard of it, and solves the other exercise (the same tree)
      must(!(await count(q, '.colx-item.done')), 'the second browser shows what it had');
      await click(q, '.colx-item >> nth=1');
      await seen(q, '.colx-item.on:has-text("again")');
      for (const s of steps('runs')) await step(q, s);
      await reaches(mark, second);
      await reaches(mark);
      await until(q, () => document.querySelectorAll('.colx-item.done').length === 2);
      checks++;
      // a reset in one of them holds, though the other still has the tick
      let asked = '';
      q.once('dialog', (d) => { asked = d.message(); d.accept(); });
      await click(q, 'button:has-text("Reset all derivations")');
      await until(q, () => !document.querySelector('.colx-item.done'));
      must(/on your account too/.test(asked) && !(await count(q, '.ex-place-changed')), 'it says that the account is cleared, and nothing is said to have changed');
      await reaches('r1'); await reaches('r1', second);
      must(await count(p, '.colx-item.done') === 1, 'the first browser still has its tick');
      await openIn(p);
      await seen(p, '.said:has-text("You reset an exercise in another browser. Your steps on it are cleared here too.")');
      await until(p, (k) => JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress'))[k] === 'r1', key);
      must(!(await count(p, '.colx-item.done')), 'and not once it has loaded again');
      must(await kept(p, [v.slug + ':lc2-progress', 'w1/g/i-a']) === 'r1', 'nor does the class keep it');
      must(!(await count(p, '.tree-wrap .node-meaning[data-fn="' + steps('runs')[0].id + '"]')), 'the steps are gone with it, or the finished tree would be solved again');
      // solved after the reset, it counts in both
      for (const s of steps('runs')) await step(p, s);
      await seen(p, '.colx-item.done');
      await reaches('r1 ' + mark);
      await openIn(q);
      await seen(q, '.colx-item.done');
      // a file saved before a reset brings back what the reset took
      await click(p, '.sb-nav-row:has-text("Progress")');
      const [file] = await Promise.all([p.waitForEvent('download'), click(p, 'button:has-text("Save to a file")')]), saved = await file.path();
      await openIn(p);
      p.once('dialog', (d) => d.accept());
      await click(p, 'button:has-text("Reset all derivations")');
      await reaches('r2');
      await click(p, '.sb-nav-row:has-text("Progress")');
      p.once('dialog', (d) => d.accept());
      await p.locator('input[type=file][accept*=json]').last().setInputFiles({ name: 'progress.json', mimeType: 'application/json', buffer: fs.readFileSync(saved) });
      await reaches('r2 ' + mark);
      await openIn(p);
      await seen(p, '.colx-item.done');
      await seen(p, '.tree-wrap .node-meaning[data-fn="' + steps('runs').slice(-1)[0].id + '"]');
      checks++;
    } catch (e) { if (process.env.COMPOSE_SHOTS) await q.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'ticks-both.png') }); throw e; } finally { await context.close(); }
  }],

  // S147: a worksheet with world variables, served in the place of a library one
  ['world variables, abstracted over', 'desk', async ({ p, base }) => {
    const key = 'hk12-intensions', file = { compose: 1, id: 'typed', title: 'World variables', notation: 'hk',
      domain: { multiLetterNames: true, constants: { e: 'ida' }, variables: { e: 'x y z', s: "w0 w w' w''", et: 'X Y' } },
      lexicon: [{ words: ['a'], denotation: 'LX.LY.Ex[X(x) & Y(x)]' }, { words: ['rival'], denotation: 'Lw.Lx.rival(w,x)' }, { words: ['resigned'], denotation: 'Lw.Lx.resign(w,x)' }],
      rules: { composition: { functionApplication: true, predicateAbstraction: true } },
      exercises: [{ id: 'g', title: 'A', derivations: [{ id: 'd', sentence: 'A rival resigned.', tree: '[.CP 1 [.TP [.DP a [.NP rival w_1<s> ] ] [.VP resigned t_1<s> ] ] ]', targets: ['Lw.Ex[rival(w,x) & resign(w,x)]'] }] }] };
    const set = F.parseJSON(file), tree = F.parseTree(set.groups[0].problems[0].tree), steps = stepsOf(set, tree);
    await p.route('**/files/worksheets/' + key + '.compose.json', (r) => r.fulfill({ json: file }));
    await openSheet(p, base, key);
    await seen(p, node(steps[0].id));
    const words1 = await p.locator('.tree-wrap .node-word').allInnerTexts();
    must(words1.some((w) => w.replace(/\s/g, '') === 'w1') && words1.some((w) => w.replace(/\s/g, '') === 't1') && !words1.some((w) => w.includes('<')), 'the leaves are w₁ and t₁, without their types: ' + words1.join(' | '));
    for (const s of steps.slice(0, -1)) await step(p, s);
    const top = steps[steps.length - 1];
    await still(p, node(top.id));
    await click(p, node(top.id));
    await click(p, card('Predicate Abstraction'));
    must((await p.locator('.dock').innerText()).includes('w₁'), 'the abstraction is over w₁');
    await p.locator('.dock input').first().fill('λw1.∃x[rival(w1,x) ∧ resign(w0,x)]');
    await p.keyboard.press('Enter');
    await seen(p, '.answer-says');
    must(await solved(p) === 0, 'a world left out of the abstraction is sent back');
    await p.locator('.dock input').first().fill(top.answer);
    await p.keyboard.press('Enter');
    await isSolved(p);
    must((await p.locator('.tree-wrap:not(.tree-probe) .node-type-badge').allInnerTexts()).some((t) => t.replace(/\s/g, '') === '⟨s,t⟩'), 'the clause denotes a proposition');
  }],

  // S155: a condition the student typed goes on as a presupposition: under "necessarily" the clause can
  // be finished, with the condition inside or brought out. And AGENT stood in the tree as ∀G.ENT.
  ['a presupposition under an operator, and a word that looks like a binder', 'desk', async ({ p, base }) => {
    const set = sheet('ch12.7-worlds-times'), probs = set.groups.flatMap((g) => g.problems), at = probs.findIndex((x) => /^Necessarily, at dawn/.test(x.gloss)), tree = F.parseTree(probs[at].tree), steps = stepsOf(set, tree), top = steps[steps.length - 1];
    await openSheet(p, base, 'ch12.7-worlds-times');
    await p.locator('.colx-item').nth(at).click();
    await seen(p, node(steps[0].id));
    for (const s of steps.slice(0, -1)) await step(p, s);
    await click(p, node(top.id));
    await click(p, card('Intensional Function Application'));
    await p.locator('.dock input').first().fill("∀w'[acc(w0,w') → [∂(t1<now) ∧ [dawn=t1 ∧ ∃t'[t'⊆t1 ∧ ride(w',t',f)]]]]");
    await p.keyboard.press('Enter');
    await isSolved(p);
    await openSheet(p, base, 'ch10.2-neodav');
    await p.locator('.colx-item').first().click();
    await until(p, () => [...document.querySelectorAll('.tree-wrap .node-word')].some((x) => x.textContent.trim() === 'AGENT'));
  }],

  // S139: the card on what is pointed at, kept once its ring has closed
  ['a card on a composed node', 'desk', async ({ p, base }) => {
    const S = '.node-box:has(.node-label:text-is("S"))', none = () => until(p, () => !document.querySelector('.lcard'));
    await p.goto(base + '/');
    await seen(p, S);
    for (const l of ['DP', 'VP']) { await click(p, '.node-box:has(.node-label:text-is("' + l + '"))'); await click(p, card('Non-branching')); }
    await click(p, S);
    await click(p, card('Function Application'));
    await p.locator('.dock input').first().fill('run(f)');
    await p.keyboard.press('Enter');
    await isSolved(p);
    await p.mouse.move(2, 2);
    const at = await still(p, S);
    await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 4 });
    await seen(p, '.lcard');
    must(!(await count(p, '.lcard.is-kept')), 'a card is not kept before its ring has closed');
    await seen(p, '.lcard.is-kept');
    must((await p.locator('.lcard-title').first().innerText()) === 'Function Application', 'the card of S names its rule');
    must((await p.locator('.lcard-step').innerText()).replace(/\s/g, '').includes('run(f)'), 'the card writes out the step');
    must(await count(p, '.tree-wrap [data-lk]') > 0, 'what the card speaks of stays lit');
    // a term in it opens its definition, and the pointer gets there across the card
    const t = await p.locator('.lcard-term').first().boundingBox();
    await p.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 10 });
    await seen(p, '.lcard[data-level="1"].is-kept');
    must(await count(p, '.lcard') === 2, 'a term opens a card over the first');
    await p.mouse.move(2, 2, { steps: 6 });
    await none();
    must(!(await count(p, '.tree-wrap [data-lk]')), 'the lighting goes with the cards');
    // the type under a node has a card
    await p.locator('.tree-wrap .node-type-badge').first().hover();
    await seen(p, '.lcard');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Type', 'a type has a card');
    await p.mouse.move(2, 2, { steps: 6 });
    await none();
    // from the keyboard: I opens the card and takes the keyboard, Escape gives it back
    await p.locator(S).focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept');
    must(await p.evaluate(() => !!document.activeElement.closest('.lcard')), 'I puts the keyboard in the card');
    await p.keyboard.press('Escape');
    await none();
    must(await p.evaluate(() => document.activeElement.matches('.node-box')), 'Escape gives the keyboard back to the node');
    // the foot of the card leads to the Rules
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept');
    await click(p, '.lcard-act[data-ref="rules"]');
    await seen(p, '.rules-student-view');
    must(!(await count(p, '.lcard')), 'a link at the foot closes the card');
  }],

  // S142: the texts round the tree have cards too
  ['cards on the texts round the tree', 'desk', async ({ p, base }) => {
    const box = (l) => '.node-box:has(.node-label:text-is("' + l + '"))', none = () => until(p, () => !document.querySelector('.lcard'));
    const title = () => p.locator('.lcard-title').first().innerText(), away = async () => { await p.mouse.move(2, 2, { steps: 5 }); await none(); };
    await p.goto(base + '/');
    await seen(p, box('S'));
    await p.locator('.tree-wrap .node-meaning.pending').first().hover();
    await seen(p, '.lcard');
    must(/^(Awaiting children|Ready to compose)$/.test(await title()), 'the label under a node without a meaning has a card');
    await away();
    // a refused rule keeps its definition under its name, also from the keyboard
    await click(p, box('DP'));
    await click(p, card('Function Application'));
    await seen(p, '.rule-card.rejected');
    await p.locator('.rule-card.rejected .rc-name [data-card]').hover();
    await seen(p, '.lcard.is-kept');
    must((await title()) === 'Function Application', 'a refused rule has its definition in a card');
    await away();
    await p.locator('.rule-card.rejected').focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept');
    must(await p.evaluate(() => !!document.activeElement.closest('.lcard')), 'I on a rule opens its card');
    await p.keyboard.press('Escape');
    await none();
    must(await p.evaluate(() => document.activeElement.matches('.rule-card')), 'Escape goes back to the rule');
    await click(p, card('Non-branching'));
    await click(p, box('VP')); await click(p, card('Non-branching'));
    await click(p, box('S')); await click(p, card('Function Application'));
    // a key of the palette, and the terms in what is said of a wrong answer
    await p.locator('.sym-key[data-card]').first().hover();
    await seen(p, '.lcard');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Symbol', 'a key of the palette has a card');
    await away();
    await p.locator('.dock input').first().fill('run(x)');
    await p.keyboard.press('Enter');
    await seen(p, '.answer-says .gl');
    await p.locator('.answer-says .gl').first().hover();
    await seen(p, '.lcard');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Definition', 'a term in the feedback has its definition');
    await away();
    await p.locator('.dock input').first().fill('run(f)');
    await p.keyboard.press('Enter');
    await isSolved(p);
    // a node with one daughter has a card since S142
    await p.mouse.move(2, 2);
    const at = await still(p, '.node-box.done' + ':has(.node-label:text-is("DP"))');
    await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 4 });
    await seen(p, '.lcard');
    must((await title()) === 'Non-branching Node', 'a Non-branching Node has a card');
  }],

  // S146: a type in the reason a rule is refused lights the daughter it belongs
  // to, and the card of a type shift says what the shift would make of the node
  ['the types of a refusal and a type shift before it is chosen', 'desk', async ({ p, base }) => {
    const key = 'ch7.5-objts', set = sheet(key), pr = problemOf(set, 'Gandalf loves every hobbit'), tree = F.parseTree(pr.tree);
    const steps = stepsOf(set, tree), none = () => until(p, () => !document.querySelector('.lcard')), away = async () => { await p.mouse.move(2, 2, { steps: 5 }); await none(); };
    const find = (n, f) => (f(n) ? n : (n.children || []).map((c) => find(c, f)).find(Boolean));
    const VP = find(tree, (n) => n.label === 'VP'), V = VP.children[0], DP = VP.children[1], verb = V.children[0];
    const lit = () => p.evaluate(() => Array.from(document.querySelectorAll('.tree-wrap [data-lkbox][data-lk]')).map((x) => x.getAttribute('data-lkbox') + x.getAttribute('data-lk')).sort().join(' '));
    await openSheet(p, base, key);
    await seen(p, node(VP.id));
    const under = (n, out) => { (n.children || []).forEach((c) => under(c, out)); if (n.children && n.children.length) out.push(n.id); return out; };
    for (const id of under(V, []).concat(under(DP, []))) await step(p, steps.find((x) => x.id === id) || { id, rule: 'Non-branching', answer: '' });
    await click(p, node(VP.id));
    await click(p, card('Function Application'));
    await seen(p, '.rule-card.rejected [data-lit]');
    const types = p.locator('.rule-card.rejected [data-lit]');
    must(await types.count() === 2, 'the reason names the types of both daughters');
    await types.nth(0).hover();
    await until(p, () => !!document.querySelector('.tree-wrap [data-lkbox][data-lk]'));
    must((await lit()) === V.id + 'a', 'the first type lights the first daughter: ' + (await lit()));
    await seen(p, '.lcard');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Type', 'the type keeps its card');
    await away();
    must((await lit()) === '', 'the lighting goes when the pointer does');
    await types.nth(1).hover();
    await until(p, () => !!document.querySelector('.tree-wrap [data-lkbox][data-lk]'));
    must((await lit()) === DP.id + 'b', 'the second type lights the second daughter: ' + (await lit()));
    await away();
    // from the keyboard the refused rule lights both
    await p.locator('.rule-card.rejected').focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept');
    await p.keyboard.press('Escape');
    await none();
    await until(p, () => document.querySelectorAll('.tree-wrap [data-lkbox][data-lk]').length === 2);
    must((await lit()) === [V.id + 'a', DP.id + 'b'].sort().join(' '), 'a refused rule that holds the keyboard lights both daughters');
    await p.keyboard.press('Escape');
    await until(p, () => !document.querySelector('.rule-chooser'));
    must((await lit()) === '', 'the lighting goes with the chooser');
    // the type shift: its card shows the verb's meaning and type as they would be
    await click(p, node(verb.id));
    await seen(p, '.shift-card');
    const m = F.solveTree(tree, Object.assign({}, set))[verb.id], shifter = F.SHIFTERS.find((x) => x.key === 'raiseO');
    const base0 = m && m.baseMeaning ? m.baseMeaning : m, want = F.applyShift(shifter, base0.term, base0.type);
    await p.locator('.shift-card:has-text("RaiseO") .rc-name [data-card]').hover();
    await seen(p, '.lcard.is-kept');
    must((await p.locator('.lcard-title').first().innerText()) === 'RaiseO', 'the card is the shift’s');
    const here = (await p.locator('.lcard-here').innerText()).replace(/\s+/g, ' ');
    must(here.includes(window.LC.typeToStr(base0.type)) && here.includes(window.LC.typeToStr(want.type)), 'the card names the type the node has and the type it would have: ' + here);
    must(await count(p, '.lcard .lcard-step') === 2 && (await p.locator('.lcard .lcard-to').innerText()).replace(/[\s⇒]/g, '').length > 5, 'the card writes out the meaning before and after');
    await away();
    await p.locator('.shift-card:has-text("RaiseO")').focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept .lcard-here');
    await p.keyboard.press('Escape');
    await none();
    await click(p, '.shift-card:has-text("RaiseO")');
    await seen(p, node(verb.id) + '.shifted');
    // the switches of the View menu say what they do, and the menu stays inside the stage
    await click(p, '.view-btn');
    await seen(p, '.view-pop');
    must(await count(p, '.view-pop .settings-says') === await count(p, '.view-pop .settings-row'), 'every switch has a line');
    must(await p.evaluate(() => { const r = document.querySelector('.view-pop').getBoundingClientRect(), s = document.querySelector('.stage').getBoundingClientRect(); return r.left >= s.left && r.right <= s.right; }), 'the View menu is inside the stage');
    must(await p.evaluate(() => Array.from(document.querySelectorAll('.view-pop .beh-toggle')).every((b) => !!b.getAttribute('aria-describedby') && !!document.getElementById(b.getAttribute('aria-describedby')))), 'each switch is described by its line');
  }],

  // S146: what S142 checked by hand
  // S164: the attempt log. With no study number the page asks the server nothing, the
  // study open or not; with one set by hand a derivation is recorded act by act.
  ['the attempt log: silent without a study number, a derivation record by record with one', 'desk', async ({ p, base }) => {
    const key = 'ch6.1-fa', set = sheet(key);
    const j = (u, b, t, method) => fetch(base + u, { method: method || 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: t } : {}), body: b === undefined ? undefined : JSON.stringify(b) }).then((r) => r.json());
    const signIn = async (who, b) => { for (let i = 0; i < 14; i++) { const got = await j('/api/collections/' + who + '/auth-with-password', b); if (got.token) return got; await new Promise((ok) => setTimeout(ok, 5000)); } throw new Error('could not sign in'); };
    const admin = await signIn('_superusers', ADMIN);
    const one = (await j('/api/collections/study_settings/records', undefined, admin.token, 'GET')).items[0];
    const logs = (await j('/api/settings', undefined, admin.token, 'GET')).logs;
    const asked = [];
    p.on('request', (r) => { if (r.url().indexOf('/api/compose/study/') !== -1) asked.push({ what: r.method() + ' ' + new URL(r.url()).pathname, auth: !!r.headers().authorization }); });
    try {
      // the study is open and the public site invited, so that silence is the page's own
      await j('/api/settings', { logs: Object.assign({}, logs, { logIP: false }) }, admin.token, 'PATCH');
      await j('/api/collections/study_settings/records/' + one.id, { state: 'open', public: true }, admin.token, 'PATCH');
      must((await j('/api/compose/study/status', undefined, undefined, 'GET')).invited === true, 'the study is open on this server');
      await openSheet(p, base, key);
      await click(p, '.colx-item:has-text("Frodo runs")');
      await seen(p, '.tree-wrap [data-nodeid]');
      const first = problemOf(set, 'Frodo runs');
      for (const st of stepsOf(set, F.parseTree(first.tree))) await step(p, st);
      await isSolved(p);
      await click(p, '.colx-item:has-text("Sam gardens")');
      await seen(p, '.tree-wrap [data-nodeid]');
      const kept = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('lc2-study') === 0));
      must(asked.length === 0 && kept.length === 0, 'with no study number a finished derivation asks the server nothing and keeps nothing: ' + JSON.stringify(asked) + ' ' + kept.join());
      // a study number, set by hand: nothing in the interface sets one yet
      const pid = await p.evaluate(() => window.StudyLog.join(1));
      must(/^[A-KMNP-Z2-9]{4}-[A-KMNP-Z2-9]{4}-[A-KMNP-Z2-9]{4}$/.test(pid), 'a study number is made in the page: ' + pid);
      await click(p, '.colx-item:has-text("Strider hikes")');
      await seen(p, '.tree-wrap [data-nodeid]');
      const pr = problemOf(set, 'Strider hikes'), steps = stepsOf(set, F.parseTree(pr.tree)), last = steps[steps.length - 1];
      for (const st of steps.slice(0, -1)) await step(p, st);
      // at the root: a rule that does not apply, the rule that does, a wrong answer, a hint, the right answer
      await click(p, node(last.id));
      await click(p, card('NN'));
      await seen(p, '.rule-card.rejected, .rule-card.is-rejected, .rule-card[aria-disabled="true"], .rc-reason');
      await click(p, card(last.rule));
      await seen(p, '.dock input');
      await p.locator('.dock input').first().fill('hike(f)'); await p.keyboard.press('Enter');
      await seen(p, '.dock .feedback.bad, .dock [role="alert"], .fb-bad');
      await click(p, '.hint-btn');
      await p.locator('.dock input').first().fill(last.answer); await p.keyboard.press('Enter');
      // the helper waits for one exercise solved, and this is the second
      await until(p, () => Object.values(JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress') || '{}')).filter(Boolean).length === 2);
      must(await p.evaluate(() => window.StudyLog.flush().then(() => window.StudyLog.state().queued)) === 0, 'the records are sent');
      const got = (await j('/api/collections/study_events/records?perPage=100&sort=sid,seq', undefined, admin.token, 'GET')).items;
      const line = got.map((e) => e.kind + (e.d && e.d.rule ? ':' + String(e.d.rule).toLowerCase() : '') + (e.d && e.d.verdict ? '=' + e.d.verdict : '')).join(' ');
      must(line === 'open rule:nn=ok rule:nn=ok rule:nn=refused rule:fa=ok answer:fa=no hint answer:fa=ok done=target', 'the derivation is recorded act by act: ' + line);
      must(got.every((e) => e.pid === pid && e.sheet === key && e.cohort === '' && /^[0-9a-f]{8}$/.test(e.sheet_h) && e.item === got[0].item && /d2$/.test(e.item) && e.d.ui.band === 'desktop' && e.d.ui.assess === false),
        'each under the study number, with the worksheet, its mark and the exercise: ' + JSON.stringify(got[0]));
      const wrong = got.find((e) => e.kind === 'answer' && e.d.verdict === 'no'), right = got.find((e) => e.kind === 'answer' && e.d.verdict === 'ok'), refused = got.find((e) => e.d.verdict === 'refused');
      must(wrong.d.input === 'hike(f)' && wrong.d.want.replace(/\s+/g, '') === 'hike(st)' && wrong.d.n === 3 && wrong.d.hint === 0 && right.d.hint === 1 && right.d.n === 4 && right.d.ms >= wrong.d.ms && wrong.d.node.label === 'S' && wrong.d.node.kids.join('|') === 'e|⟨e,t⟩',
        'a wrong answer is kept as typed, with what was wanted, the node and its daughters\' types, the tries and the hint: ' + JSON.stringify(wrong.d));
      must(typeof refused.d.why === 'string' && refused.d.why.length > 10, 'a refused rule keeps its reason: ' + refused.d.why);
      // S170: the steps of the Altshuler, Parsons & Schwarzschild worksheets: what the filter discards struck out, and Merge written out
      const kinds = async (sheetKey) => {
        must(await p.evaluate(() => window.StudyLog.flush().then(() => window.StudyLog.state().queued)) === 0, 'the records of ' + sheetKey + ' are sent');
        return (await j('/api/collections/study_events/records?perPage=100&sort=seq&filter=' + encodeURIComponent('sheet="' + sheetKey + '"'), undefined, admin.token, 'GET')).items.filter((e) => e.kind === 'rule' || e.kind === 'answer');
      };
      const told = (list) => list.map((e) => e.kind + ':' + e.d.rule.toLowerCase() + '=' + e.d.verdict + (e.d.x && e.d.x.struck ? '/' + e.d.x.struck : '')).join(' ');
      await openSheet(p, base, 'aps3.2-quantifiers');
      await p.locator('.colx-item').first().click(); await click(p, '.node-box.available');
      await click(p, card('Merge')); await seen(p, '.wf-order');
      await click(p, '.wf-acts .btn-primary'); await seen(p, '.wf-step .feedback');
      await p.locator('.wf-order').nth(0).click(); await click(p, '.wf-acts .btn-primary');
      await until(p, () => !document.querySelector('.wf-order'));
      const filtered = await kinds('aps3.2-quantifiers');
      must(told(filtered) === 'rule:filter=refused/00 rule:filter=ok/10 rule:merge=ok', 'what is struck out at Merge is recorded, right or not: ' + told(filtered));
      must(/not well formed/.test(filtered[0].d.why) && filtered[0].d.node.kids.length === 2, 'with the reason and the node: ' + JSON.stringify(filtered[0].d));
      await openSheet(p, base, 'aps3.4-modifiers');
      await click(p, '.colx-item:has-text("Jack sang quietly")');
      await click(p, '.node-box.available'); await click(p, card('PredCon'));
      await p.locator('.dock input').first().fill('Sang(Quiet)'); await p.keyboard.press('Enter'); await seen(p, '.answer-says');
      await p.locator('.dock input').first().fill('(Quiet ^ Sang)'); await p.keyboard.press('Enter'); await until(p, () => !document.querySelector('.dock input'));
      const written = await kinds('aps3.4-modifiers');
      must(told(written) === 'rule:predcon=ok answer:predcon=other answer:predcon=ok' && written[1].d.input === 'Sang(Quiet)', 'a step written out is recorded as typed: ' + told(written));
      must(asked.length > 0 && asked.every((a) => !a.auth && (a.what === 'GET /api/compose/study/status' || a.what === 'POST /api/compose/study/events')), 'the page asked the server for the status and sent records, with no account: ' + JSON.stringify(asked));
      // deleting: the record goes from the server and the number from the browser
      must(await p.evaluate(() => window.StudyLog.forget()) === true, 'the record is deleted from the page');
      const after = (await j('/api/collections/study_events/records?perPage=100', undefined, admin.token, 'GET')).items;
      must(after.length === 0 && (await p.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('lc2-study') === 0).length)) === 0, 'and nothing is left of it on the server or in the browser: ' + after.length);
    } finally {
      await j('/api/collections/study_settings/records/' + one.id, { state: 'dark', public: false }, admin.token, 'PATCH');
      await j('/api/settings', { logs: logs }, admin.token, 'PATCH');
    }
  }],
  // S170: a worksheet opened with its code stands in the library once; the code is under a row of its own, and Help brings no second main landmark
  // S181: a spine for each textbook and for the papers, five colours apart, and the open one's dots in its colour
  ['the colours of the books in the sidebar', 'desk', async ({ p, base }) => {
    for (const k of ['cc', 'hk', 'aps', 'papers']) await openSheet(p, base, k);
    await until(p, () => document.querySelectorAll('.sb-fam-head .bk-spine').length === 4);
    const colours = await p.locator('.sb-fam-head .bk-spine').evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundColor));
    must(new Set(colours).size === 4, 'four colours: ' + colours.join(' '));
    await p.locator('.sb-fam-head:has-text("Classic papers")').click().catch(() => {});
    if (!(await count(p, '.bk-papers .sb-ws-dot'))) await p.locator('.sb-fam-head:has-text("Classic papers")').click();
    const dot = await p.locator('.bk-papers .sb-ws-dot').first().evaluate((e) => getComputedStyle(e).backgroundColor);
    must(dot === colours[3], 'the worksheets of the open one have its colour');
  }],

  // S215: the textbooks and the groups of a worksheet fold, on a computer and on a phone, and stay as they were left
  // S216: an instructor gives a version a colour, and its students see it on its headings
  ['the colour of a class', 'desk', async ({ p, base, context }) => {
    const { teacher, v, enter, openIn, send } = await tickClass(base);
    await p.goto(base + '/about/'); await p.evaluate((x) => localStorage.setItem('lc2-auth', JSON.stringify(x)), { token: teacher.token, record: teacher.record });
    await p.goto(base + '/?versions=1'); await seen(p, '.vd-row');
    const own = '.sb-scroll [class*="bk-own-"]';
    must(!(await count(p, own + ', .vd-row[class*="bk-own-"]')), 'a version has none to begin with');
    await click(p, '[data-colour-of]');
    must(await count(p, '.vd-colour') === 8 && await p.locator('.vd-colour.on').innerText() === 'None', 'seven colours, and none');
    await click(p, '.vd-colour:has-text("Olive")');
    await seen(p, '.vd-row.bk-own-olive'); await seen(p, '.sb-scroll .bk-own-olive .bk-spine');
    must(await p.locator('.vd-colour .vd-swatch').first().evaluate((e) => getComputedStyle(e).backgroundColor) === 'rgba(0, 0, 0, 0)', 'None stays empty');
    must((await send('/api/collections/versions/records/' + v.id, null, teacher.token, 'GET')).colour === 'olive', 'it is kept with the version');
    await p.locator('.vd-colour input:checked').focus(); await p.keyboard.press('ArrowRight');
    await seen(p, '.vd-row.bk-own-green'); await p.keyboard.press('Escape');
    must(!(await count(p, '.vd-colours')) && await p.evaluate(() => !!document.activeElement.getAttribute('data-colour-of')), 'the arrows choose, and Escape closes and hands the keyboard back');
    // the student's side: the class in the sidebar, and the groups of its worksheet
    await enter(p); await openIn(p); await seen(p, '.colx-group.bk-own-green');
    const paint = (sel) => p.locator(sel).first().evaluate((e) => getComputedStyle(e).backgroundColor);
    must(await paint('.sb-scroll .bk-own-green .bk-spine') === 'rgb(15, 103, 45)', 'the spine of the class: ' + await paint('.sb-scroll .bk-own-green .bk-spine'));
    await p.goto(base + '/v/' + v.slug); await seen(p, '.colx-group.bk-own-green');
    must(await paint('.sb-scroll .bk-own-green .bk-spine') === 'rgb(15, 103, 45)', 'and beside the name of the class on its own page');
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto(base + '/v/' + v.slug); if (!(await count(p, '.mb-home'))) { await seen(p, '.mb-back'); await click(p, '.mb-back'); if (!(await count(p, '.mb-home'))) await click(p, '.mb-back'); }
    await seen(p, '.mb-home-name.bk-own-green'); await fits(p, 'the page of a class on a phone'); await p.setViewportSize({ width: 1440, height: 900 });
    // a name that is not on the list is no colour, and one that could be markup is refused
    await send('/api/collections/versions/records/' + v.id, { colour: 'mauve' }, teacher.token, 'PATCH');
    await p.goto(base + '/v/' + v.slug); await seen(p, '.colx-group'); must(!(await count(p, '[class*="bk-own-"]')), 'an unknown colour is none');
    const bad = await fetch(base + '/api/collections/versions/records/' + v.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: teacher.token }, body: JSON.stringify({ colour: '"><b>' }) });
    must(bad.status === 400, 'anything but a name is refused: ' + bad.status);
  }],
  ['textbooks and groups of exercises that fold', 'desk', async ({ p, base }) => {
    for (const k of ['hk', 'ch6.1-fa']) await openSheet(p, base, k);
    const book = (name) => p.locator('.sb-fam-head:has-text("' + name + '")'), head = (n) => p.locator('button.colx-group').nth(n), said = (l) => l.getAttribute('aria-expanded');
    await seen(p, 'button.colx-group'); await seen(p, '.sb-fam-head:has-text("Heim")');
    const all = await count(p, '.colx-item'), first = +(await head(0).locator('.colx-group-count').innerText()).split('/')[1], second = +(await head(1).locator('.colx-group-count').innerText()).split('/')[1];
    await head(1).click();
    must(await said(head(1)) === 'false' && await count(p, '.colx-item') === all - second, 'a folded group takes its exercises off the list');
    must(await said(book('Coppock')) === 'true' && await said(book('Heim')) === 'false', 'the textbook in hand is open, the other folded');
    await book('Heim').click(); await book('Coppock').click();
    must(await said(book('Coppock')) === 'false' && await said(book('Heim')) === 'true' && !(await count(p, '.bk-cc .sb-fam-body')), 'each folds on its own');
    // the page opens on the demo worksheet, so wait for the one that was open
    await p.reload(); await seen(p, '.colx-title:has-text("Function Application")'); await seen(p, '.sb-fam-head:has-text("Heim")');
    must(await said(head(1)) === 'false' && await said(book('Coppock')) === 'false' && await said(book('Heim')) === 'true', 'and all stay as they were left');
    // going on into the folded group opens it
    await p.locator('.colx-item').nth(first - 1).click();
    must(await said(head(1)) === 'false', 'the group before it leaves it folded');
    await p.keyboard.press('k');
    await until(p, () => document.querySelectorAll('button.colx-group')[1].getAttribute('aria-expanded') === 'true' && !!document.querySelector('.colx-item.on'));
    await head(1).focus(); await p.keyboard.press('Enter');
    must(await said(head(1)) === 'false', 'the keyboard folds it as well');
  }],
  ['textbooks and groups of exercises that fold, on a phone', 'phone', async ({ p, base }) => {
    for (const k of ['hk', 'papers', 'cc']) await openSheet(p, base, k);
    await p.goto(base + '/'); await seen(p, '.mb-home');
    await until(p, () => document.querySelectorAll('.mb-shelf .mb-fold').length === 3);
    const book = (name) => p.locator('.mb-shelf .mb-fold:has-text("' + name + '")'), said = (l) => l.getAttribute('aria-expanded');
    await until(p, () => /37/.test(document.querySelector('.bk-cc .mb-fold').textContent));
    for (const b of ['Coppock', 'Heim', 'Classic']) if (await said(book(b)) === 'true') await book(b).tap();
    must(!(await count(p, '.bk-cc .mb-card, .bk-hk .mb-card, .bk-papers .mb-card')), 'folded, a textbook is one line');
    await fits(p, 'Home with the textbooks folded');
    await book('Classic').tap(); await seen(p, '.bk-papers .mb-wsrow');
    await book('Coppock').tap(); await seen(p, '.bk-cc .mb-card');
    if (!(await count(p, '.bk-cc .mb-wsrow'))) await p.locator('.bk-cc .mb-group-head').first().tap();
    await p.locator('.bk-cc .mb-wsrow').first().tap(); await seen(p, '.mb-sheet .mb-exrow');
    const heads = p.locator('.mb-exs .mb-fold'), rows = await count(p, '.mb-exrow'), nums = () => p.locator('.mb-exrow .mb-exnum').allInnerTexts();
    await heads.first().tap();
    const left = await nums();
    must(left.length < rows && +left[0] === rows - left.length + 1, 'a folded group takes its exercises off, and the others keep their numbers: ' + left[0]);
    await fits(p, 'the worksheet with a group folded');
    await p.locator('.mb-go').first().tap(); await seen(p, '.fpg-node'); await p.locator('.mb-back').tap(); await seen(p, '.mb-sheet .mb-exrow');
    must(await said(heads.first()) === 'false', 'it stays folded, the exercise in hand being the one it was');
  }],
  ['the codes used, in the sidebar, and Help inside the app', 'desk', async ({ p, base }) => {
    await openSheet(p, base, 'hk2-fa');
    // the page opens on the demo worksheet, so wait for the one asked for to be the one marked
    await until(p, () => /2\.1/.test((document.querySelector('.sb-scroll .sb-ws-row.on, .sb-scroll .sb-ws-row[aria-current]') || {}).textContent || ''));
    const rows = await p.evaluate(() => Array.from(document.querySelectorAll('.sb-scroll .sb-row-label')).filter((e) => /Functional Application/.test(e.textContent)).length);
    must(rows === 1, 'the worksheet is listed once: ' + rows);
    must(await p.locator('.sb-codes-head').getAttribute('aria-expanded') === 'false', 'the codes are folded');
    await click(p, '.sb-codes-head'); await seen(p, '.sb-code-x');
    await click(p, '.sb-code-x');
    await until(p, () => !document.querySelector('.sb-codes-head'));
    await click(p, '[data-foot-pop="help"]'); await click(p, '.foot-pop >> text=Student help'); await seen(p, '.doc-embed h1, .doc-embed h2');
    must(await count(p, 'main') === 1 && await count(p, '.doc-embed #codes') === 1, 'Help read in the app leaves one main landmark, and its sections are there');
  }],
  // S160: the exercises column folds to a strip of numbers and stays as it was left
  ['the exercises column folded and opened again', 'desk', async ({ p, base }) => {
    const key = 'ch6.1-fa', width = () => p.evaluate(() => Math.round(document.querySelector('.col-ex').getBoundingClientRect().width));
    const stage = () => p.evaluate(() => Math.round(document.querySelector('#main').getBoundingClientRect().width));
    await openSheet(p, base, key);
    await seen(p, '.col-ex .colx-item');
    const open = await width(), room = await stage();
    must(open <= 232, 'the list of exercises is no wider than 232px: ' + open);
    must(await p.locator('.col-ex .colx-fold').getAttribute('aria-expanded') === 'true', 'the button that folds it says it is open');
    await click(p, '.col-ex .colx-fold');
    await seen(p, '.col-ex.slim .colx-dot');
    const n = sheet(key).groups.reduce((a, g) => a + g.problems.length, 0);
    must(await count(p, '.col-ex.slim .colx-dot') === n && (await width()) <= 48, 'folded, it is a strip with every exercise by number: ' + (await count(p, '.col-ex.slim .colx-dot')) + ' of ' + n);
    must((await stage()) >= room + 170, 'and the tree has the room: ' + room + ' to ' + (await stage()));
    must((await p.locator('.colx-dot[aria-current="true"]').innerText()).trim() === '1', 'the exercise in hand is marked');
    // a number goes to its exercise, and says which it is
    const third = p.locator('.col-ex.slim .colx-dot').nth(2);
    must(/^Exercise 3: /.test(await third.getAttribute('aria-label')), 'a number names its exercise: ' + (await third.getAttribute('aria-label')));
    await third.click();
    await until(p, () => /Exercise 3 of/.test((document.querySelector('.ex-place-at') || {}).textContent || ''));
    must((await p.locator('.colx-dot[aria-current="true"]').innerText()).trim() === '3', 'and leads to it');
    // the choice is kept
    await p.reload();
    await seen(p, '.col-ex.slim .colx-dot');
    await p.locator('.col-ex.slim .colx-fold').focus();
    await p.keyboard.press('Enter');
    await seen(p, '.col-ex:not(.slim) .colx-item');
    must((await width()) === open, 'after a reload it is still folded, and the keyboard opens it again');
  }],
  // S156: a word of the Lexicon tab and where it stands in the tree, both ways
  ['a word of the lexicon and its place in the tree', 'desk', async ({ p, base }) => {
    const key = 'ch6.1-fa', set = sheet(key), pr = problemOf(set, 'Frodo runs');
    const lit = () => p.evaluate(() => ({
      boxes: Array.from(document.querySelectorAll('.tree-wrap [data-lkbox][data-lk]')).map((x) => x.getAttribute('data-lkbox')),
      rows: Array.from(document.querySelectorAll('.lex-item[data-lk]')).map((x) => JSON.parse(x.getAttribute('data-lexrow'))[0]),
      toks: Array.from(document.querySelectorAll('.tree-wrap [data-fn] .lk[data-lk]')).map((x) => x.closest('[data-fn]').getAttribute('data-fn') + ':' + x.textContent.trim()) }));
    const dark = () => until(p, () => !document.querySelector('[data-lk]')), away = async () => { await p.mouse.move(2, 2, { steps: 5 }); await dark(); };
    const row = (w) => p.locator('.lex-item[data-lexrow]').filter({ has: p.locator('.lex-word', { hasText: w }) }).first();
    await openSheet(p, base, key);
    await click(p, '.colx-item:has-text("Frodo runs")');
    await seen(p, '.tree-wrap [data-nodeid]');
    const leafOf = (w) => p.evaluate((word) => { const x = Array.from(document.querySelectorAll('.tree-wrap [data-lkbox]')).find((b) => !b.querySelector('.node-label, .node-cat') && b.textContent.trim() === word) || Array.from(document.querySelectorAll('.tree-wrap [data-lkbox]')).filter((b) => b.textContent.trim() === word).pop(); return x ? x.getAttribute('data-lkbox') : null; }, w);
    const runs = await leafOf('runs');
    must(!!runs, 'the leaf of “runs” is in the tree');
    // the entry lights its leaf, and no card opens over the tab
    await row('runs').locator('.lex-word').hover();
    await until(p, (id) => !!document.querySelector('.tree-wrap [data-lkbox="' + id + '"][data-lk]'), runs);
    let now = await lit();
    must(now.boxes.length === 1 && now.boxes[0] === runs && now.rows.join() === 'runs', 'an entry of the Lexicon tab lights its leaf and itself: ' + JSON.stringify(now));
    must(!(await count(p, '.lcard')), 'and opens no card');
    await away();
    // the leaf lights its entry
    await p.locator('.tree-wrap [data-lkbox="' + runs + '"]').hover();
    await until(p, () => !!document.querySelector('.lex-item[data-lk]'));
    now = await lit();
    must(now.rows.join() === 'runs' && now.boxes.join() === runs, 'a leaf lights its entry in the Lexicon tab: ' + JSON.stringify(now));
    await away();
    // once the sentence is composed, the word's part of the formula above is lit from the tab
    for (const s of stepsOf(set, F.parseTree(pr.tree))) await step(p, s);
    await still(p, '.tree-wrap [data-lkbox="' + runs + '"]');
    await row('Frodo').locator('.lex-word').hover();
    await until(p, () => document.querySelectorAll('.tree-wrap [data-fn] .lk[data-lk]').length > 1);
    now = await lit();
    must(now.toks.some((t) => /:f$/.test(t)) && !now.toks.some((t) => /run/.test(t)), 'the entry of “Frodo” lights f in the formulas and leaves run alone: ' + now.toks.join(' '));
    await away();
    // the leaf now has a card, which leads to the Lexicon tab
    await p.locator('.tree-wrap [data-lkbox="' + runs + '"]').hover();
    await seen(p, '.lcard');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Word' && (await p.locator('.lcard-title').first().innerText()) === 'runs', 'a leaf whose part is marked above has a card');
    must((await p.locator('.lcard .lcard-act').first().innerText()).trim().replace(/\s*›$/, '') === 'Lexicon', 'which leads to the Lexicon');
    await away();
    // by keyboard: the stop inside an entry lights its places, and the line under the tree says so
    await row('runs').locator('.lex-type[role="button"]').focus();
    await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
    await until(p, () => { const n = document.querySelector('.link-note'); return !!n && !n.hidden; });
    must(/^“runs” stands at one place in the tree/.test(await p.locator('.link-note').innerText()), 'the keyboard lights an entry’s place and the line says where: ' + (await p.locator('.link-note').innerText()));
    must(!/I for more/.test(await p.locator('.link-note').innerText()), 'with no card promised');
  }],
  // S157: the target a finished derivation has reached, and the words its parts come from
  ['the parts of a target and the words they come from', 'desk', async ({ p, base }) => {
    const key = 'ch6.1-fa', set = sheet(key), pr = problemOf(set, 'Frodo runs');
    const dark = () => until(p, () => !document.querySelector('[data-lk]')), away = async () => { await p.mouse.move(2, 2, { steps: 5 }); await dark(); };
    const lit = () => p.evaluate(() => ({
      boxes: Array.from(document.querySelectorAll('.tree-wrap [data-lkbox][data-lk]')).map((x) => x.textContent.trim()),
      rows: Array.from(document.querySelectorAll('.lex-item[data-lk]')).map((x) => JSON.parse(x.getAttribute('data-lexrow'))[0]),
      target: Array.from(document.querySelectorAll('.prob-target-line .lk[data-lk]')).map((x) => x.textContent.trim()).join('') }));
    await openSheet(p, base, key);
    await click(p, '.colx-item:has-text("Frodo runs")');
    await seen(p, '.tree-wrap [data-nodeid]');
    await click(p, '.tc-toggle');
    await seen(p, '.prob-target-line');
    must((await p.locator('.prob-target-line').innerText()).trim() === 'run(f)' && !(await count(p, '.prob-target-line .lk, .prob-target-line[data-fn]')), 'before the derivation is finished the target is text, with no part that leads anywhere');
    for (const s of stepsOf(set, F.parseTree(pr.tree))) await step(p, s);
    await seen(p, '.prob-target-line.reached[data-part="t"]');
    must((await p.locator('.prob-target-line.reached').innerText()).replace(/\s+/g, '') === 'run(f)', 'the target reached is printed as a formula: ' + (await p.locator('.prob-target-line.reached').innerText()));
    await still(p, '.tree-wrap [data-lkbox]');
    // a part of the target leads to its word, in the tree and in the Lexicon tab
    await p.locator('.prob-target-line.reached .lk', { hasText: 'run' }).first().hover();
    await until(p, () => !!document.querySelector('.lex-item[data-lk]'));
    let now = await lit();
    must(now.boxes.join() === 'runs' && now.rows.join() === 'runs' && now.target === 'run()', 'run in the target lights the leaf runs, its entry and itself: ' + JSON.stringify(now));
    await seen(p, '.lcard');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Word' && (await p.locator('.lcard-title').first().innerText()) === 'runs', 'and opens the card of the word');
    await away();
    // and a word lights its part of the target
    const frodo = await p.evaluate(() => { const x = Array.from(document.querySelectorAll('.tree-wrap [data-lkbox]')).filter((b) => b.textContent.trim() === 'Frodo').pop(); return x.getAttribute('data-lkbox'); });
    await p.locator('.tree-wrap [data-lkbox="' + frodo + '"]').hover();
    await until(p, () => !!document.querySelector('.prob-target-line .lk[data-lk]'));
    now = await lit();
    must(now.target === 'f' && now.rows.join() === 'Frodo', 'the leaf Frodo lights f in the target: ' + JSON.stringify(now));
    await away();
    // a reset takes the links away again
    await click(p, '.reset-deriv-btn');
    await until(p, () => !document.querySelector('.prob-target-line.reached'));
    must((await p.locator('.prob-target-line').innerText()).trim() === 'run(f)', 'after a reset the target is text again');
  }],
  // S158: the terms in the prose of a reading and of Help open their cards, and a
  // highlight, which the reader keeps by its place in the text, stays where it was
  ['terms in the Notes and in Help, with a highlight kept in place', 'desk', async ({ p, base }) => {
    const key = 'ch7.3-relcl';
    // a page opens on the demo worksheet and its reading: wait for the reading of the worksheet asked for
    const toNotes = async (says) => {
      await seen(p, '.tree-wrap [data-nodeid]');
      await p.evaluate(() => window.dispatchEvent(new CustomEvent('compose-reference', { detail: 'notes' })));
      await until(p, (w) => { const h = document.querySelector('.rd-doc-host'); return !!h && h.textContent.indexOf(w) !== -1 && !!h.querySelector('.gl[data-card="predicate"]'); }, says);
    };
    const none = () => until(p, () => !document.querySelector('.lcard')), away = async () => { await p.mouse.move(2, 2, { steps: 5 }); await none(); };
    await openSheet(p, base, key);
    await toNotes('Variable binding at LF');
    const same = await p.evaluate(() => {
      const host = document.querySelector('.rd-doc-host');
      return { marked: host.querySelectorAll('.gl[data-card]').length, stops: host.querySelectorAll('.gl[data-card][tabindex="0"][role="button"]').length, inHead: host.querySelectorAll('h1 .gl, h2 .gl, h3 .gl, .ld-h1 .gl, .ld-h2 .gl').length,
        keys: Array.from(new Set(Array.from(host.querySelectorAll('.gl[data-card]')).map((x) => x.getAttribute('data-card')))).join(' ') };
    });
    must(same.marked > 5 && same.stops === same.marked && same.inHead === 0, 'the terms of a reading are marked, each a stop of the keyboard, and none in a heading: ' + JSON.stringify(same));
    must(/rule:PM/.test(same.keys) && /rule:PA/.test(same.keys) && /predicate/.test(same.keys) && /type:⟨e,t⟩/.test(same.keys), 'a rule by its letters, a term and a type are among them: ' + same.keys);
    // by pointer and by keyboard
    await p.locator('.rd-doc-host .gl[data-card="rule:PM"]').first().hover();
    await seen(p, '.lcard');
    must((await p.locator('.lcard-title').first().innerText()) === 'Predicate Modification', 'PM in a reading opens the card of Predicate Modification');
    await away();
    await p.locator('.rd-doc-host .gl[data-card="predicate"]').first().focus();
    await p.keyboard.press('Enter');
    await seen(p, '.lcard.is-kept');
    must((await p.locator('.lcard-title').first().innerText()) === 'Predicate', 'Enter on a term of a reading opens its card');
    await p.keyboard.press('Escape'); await none();
    // a highlight over a marked term, made as a reader makes one
    const highlight = () => p.evaluate(() => {
      const host = document.querySelector('.rd-doc-host'), all = Array.from(host.querySelectorAll('.gl[data-card="predicate"]')), g = all[all.length - 1];
      const before = g.previousSibling, after = g.nextSibling, r = document.createRange();
      r.setStart(before, Math.max(0, before.nodeValue.length - 9)); r.setEnd(after, Math.min(after.nodeValue.length, 9));
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      document.querySelector('.rd-scroll').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      return sel.toString().replace(/\s+/g, ' ').trim();
    });
    const made = await highlight();
    await seen(p, '.rd-selpop .rd-sw');
    await click(p, '.rd-selpop .rd-sw');
    await seen(p, '.rd-doc-host .ld-userhl');
    const where = () => p.evaluate(() => {
      const host = document.querySelector('.rd-doc-host'), marks = Array.from(host.querySelectorAll('.ld-userhl')), first = marks[0];
      const pre = document.createRange(); pre.selectNodeContents(host); pre.setEnd(first.firstChild || first, 0);
      return { text: marks.map((m) => m.textContent).join('').replace(/\s+/g, ' ').trim(), at: pre.toString().replace(/\s+/g, ' ').length, terms: host.querySelectorAll('.gl[data-card]').length };
    });
    const first = await where();
    must(first.text === made && made.indexOf('predicate') !== -1, 'the highlight holds what was selected, a marked term in it: “' + first.text + '” for “' + made + '”');
    must(first.terms === same.marked, 'and the terms stay marked under it');
    // it is kept as a quote and a count, and is found at the same place when the reading is drawn again
    await p.reload();
    await toNotes('Variable binding at LF');
    await seen(p, '.rd-doc-host .ld-userhl');
    const again = await where();
    must(again.text === made && again.at === first.at, 'after a reload the highlight stands where it stood: ' + JSON.stringify(again) + ' and ' + JSON.stringify(first));
    // each worksheet keeps its own: the reader opens with the first worksheet's list while the second
    // one loads, and a highlight made then used to be saved over the second one's
    await openSheet(p, base, 'hk4-definites');
    await toNotes('are vacuous');
    must(!(await count(p, '.rd-doc-host .ld-userhl')), 'another worksheet opens with no highlight of this one');
    await highlight();
    await seen(p, '.rd-selpop .rd-sw');
    await click(p, '.rd-selpop .rd-sw');
    await seen(p, '.rd-doc-host .ld-userhl');
    const kept = await p.evaluate(() => ['ch7.3-relcl', 'hk4-definites'].map((k) => (JSON.parse(localStorage.getItem('lc2-read-annot:' + k) || '{"hls":[]}').hls || []).length).join());
    must(kept === '1,1', 'and each worksheet keeps its own highlight: ' + kept);
    // Help in the app
    await click(p, '[data-foot-pop="help"]');
    await click(p, '.foot-pop button:has-text("Student help")');
    await seen(p, '.doc-embed .gl[data-card]');
    const help = await p.evaluate(() => { const d = document.querySelector('.doc-embed'); return {
      n: d.querySelectorAll('.gl[data-card]').length, gloss: d.querySelectorAll('dl.glossary .gl, table .gl, kbd .gl, h2 .gl, h3 .gl').length,
      free: Array.from(d.querySelectorAll('.gl[data-card="free"]')).map((x) => x.parentNode.textContent.replace(/\s+/g, ' ').slice(0, 400)).filter((t) => /free space/.test(t) && !/is free at a node/.test(t)).length }; });
    must(help.n > 8 && help.gloss === 0 && help.free === 0, 'Help in the app has its terms marked, none in the glossary, a table or a heading, and the free space of an answer is not one: ' + JSON.stringify(help));
    await p.locator('.doc-embed .gl[data-card="beta"]').first().hover();
    await seen(p, '.lcard');
    must((await p.locator('.lcard-title').first().innerText()) === 'β-reduction', 'a term of Help opens its card');
    await away();
    // a page about the site is left as it is
    await click(p, '[data-foot-pop="help"]');
    await click(p, '.foot-pop button:has-text("About")');
    await seen(p, '.doc-embed');
    await until(p, () => /cite/i.test(document.querySelector('.doc-embed').textContent));
    must(!(await count(p, '.doc-embed .gl[data-card]')), 'About has no term marked');
  }],
  ['cards on the red X, the lexicon, a reading and the keys of SL', 'desk', async ({ p, base }) => {
    const none = () => until(p, () => !document.querySelector('.lcard')), away = async () => { await p.mouse.move(2, 2, { steps: 5 }); await none(); };
    const title = () => p.locator('.lcard-title').first().innerText(), kicker = () => p.locator('.lcard-kicker').first().innerText();
    // a structure that does not compose, worked as far as the rules go
    const key = 'ch6.1-fa', set = sheet(key), pr = problemOf(set, 'Pippin is a brave hobbit');
    await openSheet(p, base, key);
    await click(p, '.colx-item:has-text("Pippin is a brave hobbit")');
    await seen(p, '.tree-wrap [data-nodeid]');
    for (const s of stepsOf(set, F.parseTree(pr.tree))) { if (await count(p, '.node-nocompose')) break; await step(p, s); }
    await seen(p, '.node-nocompose[data-card]');
    await p.locator('.node-nocompose').hover();
    await seen(p, '.lcard.is-kept');
    must((await title()) === 'This does not compose' && (await kicker()) === 'Type mismatch', 'the red X has a card');
    const says = (await p.locator('.lcard').innerText()).replace(/\s+/g, ' ');
    must(/The daughters have the types ⟨e,t⟩ and ⟨e,t⟩/.test(says) && /Function Application:/.test(says), 'the card gives the types and the reason of each rule: ' + says);
    must(!/type shift|raise/.test(says), 'a worksheet with no type shifts and no raising is told of neither');
    await away();
    // a type in the Lexicon tab
    await p.locator('.lex-type[data-card]').first().hover();
    await seen(p, '.lcard');
    must((await kicker()) === 'Type', 'a type of the lexicon has a card');
    await away();
    // the tag of a reading
    await openSheet(p, base, 'ch7.5-objts');
    await click(p, '.colx-item:has-text("Some elf councils every good wise creature")');
    await seen(p, '.reading-tag[data-card="inverse"]');
    await p.locator('.reading-tag[data-card="inverse"]').hover();
    await seen(p, '.lcard');
    must((await title()) === 'Inverse scope', 'the tag of a reading has its definition');
    await away();
    await p.locator('.reading-name[data-card]').first().hover();
    await seen(p, '.lcard');
    must((await title()) === 'Scope', 'the name of a reading leads to scope');
    await away();
    // the keys of the book's logic, on a step that is written out
    await openSheet(p, base, 'aps3.2-quantifiers');
    await click(p, '.colx-item:has-text("Some bottle fell")');
    await click(p, '.node-box:has(.node-label:text-is("DP"))');
    await click(p, card('IndexedDaughter'));
    await seen(p, '.sym-key');
    must(await p.evaluate(() => Array.from(document.querySelectorAll('.palette .sym-key')).every((k) => !!k.getAttribute('data-card'))), 'every key of the palette of SL has a card');
    await p.locator('.sym-key:has-text("⊓")').hover();
    await seen(p, '.lcard');
    must(/Predicate conjunction/.test(await title()), 'a key of SL is described as the book has it');
    await away();
    await p.locator('.sym-key:has-text("∃")').first().hover();
    await seen(p, '.lcard');
    must(/\[∃x: φ\]/.test(await p.locator('.lcard-say').innerText()), 'a quantifier of SL is written with its restriction');
    await away();
  }],

  // S159: the Altshuler, Parsons & Schwarzschild sheets show the book's categories and no type, the index stands
  // below its word, the Lexicon tab has the determiner, and the index can be followed before anything is translated
  // S214
  ['an instructor makes an account', 'desk', async ({ p, base }) => {
    const m = email('Teacher');
    const form = async () => { await p.goto(base + '/'); await click(p, '.sb-acct'); await click(p, '.sb-signin-btn:has-text("Create an account")'); await seen(p, '.si-submit:has-text("Create practice account")'); };
    await form();
    await click(p, '.si-code-link:has-text("I teach")');
    await until(p, () => !!document.querySelector('.si-code-input').value);
    await seen(p, '.si-code-says:has-text("for anyone who teaches")');
    // there and back
    await click(p, '.si-code-link:has-text("I am a student")');
    await seen(p, '.si-submit:has-text("Create practice account")');
    must(!(await count(p, '.si-code-input')), 'a student is asked for no code');
    await click(p, '.si-code-link:has-text("I teach")');
    await p.locator('.si-input[type=email]').fill(m); await p.locator('.si-input[type=password]').fill('longpassword1');
    await click(p, '.si-submit:has-text("Create instructor account")');
    await until(p, () => ((JSON.parse(localStorage.getItem('lc2-auth') || '{}').record) || {}).role === 'instructor');
    checks++;
    // none is published: the form says whom to write to
    await p.evaluate(() => localStorage.removeItem('lc2-auth'));
    await p.route('**/api/compose/instructor-code', (r) => r.fulfill({ json: { code: '' } }));
    await form();
    await click(p, '.si-code-link:has-text("I teach")');
    await seen(p, '.si-code-says:has-text("To ask for one, write to")');
    must(!(await p.locator('.si-code-input').inputValue()), 'and the field is empty');
    checks++;
  }],

  ['the book\'s categories and indices', 'desk', async ({ p, base }) => {
    await openSheet(p, base, 'aps3.2-quantifiers');
    await click(p, '.colx-item:has-text("Every giraffe saw Agatha")');
    await until(p, () => Array.from(document.querySelectorAll('.tree-wrap .node-word')).some((x) => x.textContent === 'everyx' && x.querySelector('sub')));
    must(!(await p.locator('.tree-wrap, .col-scroll').allInnerTexts()).join(' ').match(/⟨|_/), 'no type and no underscore on the page');
    must((await p.locator('.lex-item').allInnerTexts()).some((t) => /every/.test(t) && /∀/.test(t) && /quantifier symbol/.test(t)), 'the Lexicon tab has the determiner');
    await p.locator('.tree-wrap .node-box:has(.leaf-ix)').hover();
    await until(p, () => Array.from(document.querySelectorAll('.tree-wrap .node-box[data-lk]')).length === 3);
    must(await p.locator('[data-lexrow][data-lk]').count() === 1, 'and its entry lights');
    await p.mouse.move(2, 2, { steps: 5 });
    await click(p, '.node-box:has(.node-label:text-is("DP"))');
    must((await p.locator('.rule-card .rc-abbr').count()) === 0, 'a rule is named once');
    must((await p.locator('.rule-card:has-text("IndexedDaughter") .rc-rule').innerText()) === '{αu, β} ↝ [α′u: β′(u)]', 'the chooser has the rule as the book prints it');
    await click(p, card('IndexedDaughter'));
    await ruleAndDaughters(p, '{αu, β} ↝ [α′u: β′(u)]', ['everyx', 'giraffe']);
    await p.locator('.dock input').first().fill('[∀x: Giraffe(x)]');
    await p.keyboard.press('Enter');
    await until(p, () => Array.from(document.querySelectorAll('.tree-wrap .ty-cat')).some((x) => x.textContent === 'quantifier'));
    await p.locator('.tree-wrap .ty-cat[data-card="cat:quantifier"]').hover();
    await seen(p, '.lcard');
    must((await p.locator('.lcard-title').first().innerText()) === 'Quantifier', 'a category has its card');
  }],

  // S166: chapters 4 and 5. State for an index of states, and four phrases raised in turn, over an index with a prime
  ['states and the perfect progressive in the Altshuler, Parsons & Schwarzschild worksheets', 'desk', async ({ p, base }) => {
    const answer = async (name, ans) => { await click(p, card(name)); if (ans) { await p.locator('.dock input').first().fill(ans); await p.keyboard.press('Enter'); } };
    const next = () => click(p, '.node-box.available');
    await openSheet(p, base, 'aps4.5-states');
    await p.locator('.colx-item').first().click();
    await next(); await answer('Merge', 'Hold(Natchaya)');
    await next(); await answer('PredCon', '(Hold(Natchaya) ^ Nervous)');
    await next(); await answer('EvExist', '[∃s: Event(s)]((Hold(Natchaya) ⊓ Nervous)(s))');
    await seen(p, '.answer-says');
    must(!(await count(p, '.colx-item.solved, .colx-item .done')) && await count(p, '.dock input') > 0, 'Event is not accepted for an index of states');
    await p.locator('.dock input').first().fill('[∃s: State(s)]((Hold(Natchaya) ⊓ Nervous)(s))'); await p.keyboard.press('Enter');
    await isSolved(p);
    const set = sheet('aps5.3-perfect'), all = set.groups.flatMap((g) => g.problems), at = all.findIndex((x) => /had been smiling/.test(x.gloss));
    await openSheet(p, base, 'aps5.3-perfect');
    await p.locator('.colx-item').nth(at).click();
    // from the highest to the lowest, each to the topmost node
    for (let n = 4; n > 0; n--) {
      await until(p, (k) => document.querySelectorAll('.qr-handle').length === k, n);
      await p.locator('.qr-handle').first().click();
      await seen(p, '.qr-site'); await p.locator('.qr-site').first().click();
    }
    await until(p, () => !document.querySelector('.qr-handle'));
    must(/s['′’]/.test(await p.locator('.tree-wrap[role="group"]').innerText()), 'the second index of states is drawn with its prime');
    const T = await p.evaluate(() => Array.from(document.querySelectorAll('.tree-wrap[role="group"] .node-box')).length);
    must(T > 20, 'the LF is drawn whole');
  }],

  // S165: both potential translations of Merge are shown, and the student strikes out what the Wellformedness Filter discards
  ...[['desk', 'on a desktop'], ['phone', 'on a phone']].map(([on, where]) => ['the Wellformedness Filter at Merge, ' + where, on, async ({ p, base }) => {
    const both = async () => { await click(p, card('Merge')); await seen(p, '.wf-order'); }, check = () => click(p, '.wf-acts .btn-primary');
    const strike = (i) => p.locator('.wf-order').nth(i).click();
    if (on === 'desk') { await openSheet(p, base, 'aps3.2-quantifiers'); await p.locator('.colx-item').first().click(); await click(p, '.node-box.available'); }
    else await openPhone(p, base, 'aps3.2-quantifiers', 'Bruce sang');
    await both();
    must(await count(p, '.wf-order') === 2 && await count(p, '.wf-order[aria-pressed="true"]') === 0, 'two potential translations, none struck out');
    await check(); await seen(p, '.wf-step .feedback');
    must(/Bruce\(Sang\) is not well formed/.test(await p.locator('.wf-step .feedback').innerText()), 'one that is kept and discarded is explained');
    await strike(1); await check(); await seen(p, '.wf-step .feedback');
    must(await count(p, '.wf-order.struck') === 1, 'what is struck out stays struck out');
    await strike(1); await strike(0);
    if (on === 'desk') { await p.locator('.wf-acts .btn-primary').focus(); await p.keyboard.press('Enter'); } else await check();
    await until(p, () => /In words: Bruce sang\./.test(document.querySelector('.dock').innerText));
    must(!(await count(p, '.wf-order')), 'the step is over');
  }]),

  // S168: the student writes what Merge and PredCon give, and a wrong answer is told what is wrong with it
  ['Merge and PredCon written out', 'desk', async ({ p, base }) => {
    const says = async (ans, re, what) => { await p.locator('.dock input').first().fill(ans); await p.keyboard.press('Enter'); await until(p, (r) => { const e = document.querySelector('.answer-says'); return !!e && new RegExp(r).test(e.innerText); }, re.source); must(await count(p, '.dock input') === 1, what); };
    const right = async (ans) => { await p.locator('.dock input').first().fill(ans); await p.keyboard.press('Enter'); await until(p, () => !document.querySelector('.dock input')); };
    await openSheet(p, base, 'aps3.4-modifiers');
    await click(p, '.colx-item:has-text("Jack sang quietly")');
    await click(p, '.node-box.available'); await click(p, card('PredCon'));
    await says('Sang(Quiet)', /joins them with ⊓/, 'one predicate applied to the other is not taken');
    await right('(Quiet ^ Sang)');
    await click(p, '.node-box.available'); await click(p, card('Merge'));
    await says('Jack(Sang ^ Quiet)', /not well formed/, 'the order that the filter discards is explained');
    await says('sang(Jack)', /The symbol is Sang/, 'a symbol of another spelling is pointed to');
    await right('(Sang ^ Quiet)(Jack)');
    await isSolved(p);
    // a worksheet that does not ask for it resolves the step on choosing the rule
    await openSheet(p, base, 'aps5.3-perfect');
    await p.locator('.colx-item').first().click();
    await click(p, '.node-box.available'); await click(p, card('Merge'));
    await until(p, () => !!document.querySelector('.tree-wrap .node-rule-tag, .tree-wrap .node-meaning') && !document.querySelector('.dock input'));
  }],
  // S202: on a phone the sheet, or the page, scrolls and the box round the note does not
  ['a note on a phone opens at the section of the exercise', 'phone', async ({ p, base }) => {
    const at = (words) => p.evaluate((w) => { const h = Array.from(document.querySelectorAll('.ld-h2')).find((x) => x.textContent.includes(w)); return h ? Math.round(h.getBoundingClientRect().top) : null; }, words);
    const under = (words, sel, what) => until(p, ([w, q]) => { const h = Array.from(document.querySelectorAll('.ld-h2')).find((x) => x.textContent.includes(w)), b = document.querySelector(q); if (!h || !b) return false; const d = h.getBoundingClientRect().top - b.getBoundingClientRect().bottom; return d >= 0 && d < 60; }, [words, sel]).catch(async () => { throw new Error(what + ': ' + await at(words)); });
    await openPhone(p, base, 'aps5.1-tense', 'Every star slowly faded');
    await p.locator('.mb-top-btn:has-text("Reference")').tap();
    await p.locator('.mb-ref-sheet [role=tab]:has-text("Notes")').tap();
    await under('5.1.3', '.mb-ref-sheet [role=tab]:has-text("Notes")'.replace(':has-text("Notes")', ':last-child'), 'the sheet opens at the section of the exercise');
    await p.goBack(); await p.goBack();
    await click(p, 'button:has-text("Read the notes")');
    await seen(p, '.rd-toc-item');
    await p.locator('.rd-toc-item:has-text("5.2.2")').tap();
    await under('5.2.2', '.mb-back', 'an entry of the contents leads to its section');
  }],
  // S197: every step of a derivation with the raisings given, [words of the phrase, place among the landing sites]
  ['a reading by two routes, an island, and a step written another way', 'desk', async ({ p, base }) => {
    const N = (id) => '.tree-wrap[role="group"] [data-nodeid="' + id + '"]', dock = () => p.locator('.dock').first().innerText();
    const wordsIn = (n) => (n.children && n.children.length ? n.children.map(wordsIn).join(' ') : n.word);
    const derive = async (key, group, item, raises) => {
      const set = sheet(key), flat = set.groups.flatMap((g) => g.problems.map((x) => ({ g: g.id, x }))), at = flat.findIndex((z) => z.g === group && z.x.id === 'i-' + item);
      await openSheet(p, base, key); await p.locator('.colx-item').nth(at).click();
      let t = F.parseTree(flat[at].x.tree);
      for (const [phrase, k] of raises) {
        const n = F.toRaiseSL(t, set).find((x) => wordsIn(x) === phrase);
        await p.locator(N(n.id)).first().focus(); await p.keyboard.press('r'); await seen(p, '.qr-site');
        await p.locator('.qr-site').nth(k).click(); await until(p, () => !document.querySelector('.qr-site'));
        t = F.applyQRSL(t, n.id, F.landingSitesSL(t, n.id)[k].id, set);
      }
      const sol = F.solveTree(t, set), order = []; (function walk(n) { if (n.children && n.children.length) { n.children.forEach(walk); order.push(n); } })(t);
      for (const n of order) {
        await p.locator(N(n.id)).first().click(); await click(p, card(sol[n.id].rule));
        await until(p, (id) => !!document.querySelector('.dock input') || !!document.querySelector('.tree-wrap[role="group"] [data-nodeid="' + id + '"] .node-meaning'), n.id);
        if (await count(p, '.dock input')) { await p.locator('.dock input').first().fill(window.LC.slToStr(sol[n.id].term)); await p.keyboard.press('Enter'); await until(p, () => !document.querySelector('.dock input')); }
      }
      await until(p, () => /complete derivation|Correct derivation/.test(document.querySelector('.dock').innerText));
      return dock();
    };
    const two = await derive('aps3.6-coordination', 'B', 'd2', [['a_y policeman', 0], ['no_x fireman', 0]]);
    must(/Correct derivation/.test(two), 'the missing reading with both phrases raised is accepted: ' + two);
    const out = await derive('aps3.6-coordination', 'B', 'd1', [['no_x fireman', 1], ['a_y policeman', 0]]);
    must(/“a policeman” has been raised out of a conjunction, and movement out of a conjunction is prohibited \(the Coordinate Structure Constraint\)/.test(out) && !/intended meaning/.test(out), 'a raising out of a conjunction is named: ' + out);
    must(/both|Both/.test(out), 'a conjunction is marked in the words');
    // a formula equivalent to the rule's, by the meaning of the quantifier
    await openSheet(p, base, 'aps5.1-tense'); await p.locator('.colx-item').nth(1).click();
    must(!(await p.locator('.tree-wrap[role="group"]').innerText()).includes('_'), 'no underscore in the tree');
    const set = sheet('aps5.1-tense'), t = F.parseTree(set.groups[0].problems[1].tree), sol = F.solveTree(t, set), order = []; (function walk(n) { if (n.children && n.children.length) { n.children.forEach(walk); if (n !== t) order.push(n); } })(t);
    const write = async (ans) => { await p.locator('.dock input').first().fill(ans); await p.keyboard.press('Enter'); };
    for (const n of order) { await p.locator(N(n.id)).first().click(); await click(p, card(sol[n.id].rule)); await seen(p, '.dock input'); await write(window.LC.slToStr(sol[n.id].term)); await until(p, () => !document.querySelector('.dock input')); }
    await p.locator(N(t.id)).first().click(); await click(p, card('Merge')); await seen(p, '.dock input');
    await write('[∃e: Past(e)]((Patient(Jack) ⊓ Fall)(e))');
    await until(p, () => /equivalent to the one Merge gives here/.test((document.querySelector('.answer-says') || {}).innerText || ''));
    await write('[∃e: (Fall ^ Patient(Jack))(e)](Past(e))');
    await until(p, () => /Correct derivation/.test(document.querySelector('.dock').innerText));
    await openSheet(p, base, 'aps5.2-progressive'); await p.locator('.colx-item').first().click();
    must((await p.locator('.tree-wrap[role="group"] .node-word:has(.leaf-ft)').innerText()).replace(/\s/g, '') === 'be[PROG]', 'the progressive is written as in the book');
    must((await p.locator('.lex-item').allInnerTexts()).some((x) => /be\[PROG\]/.test(x)), 'and in the Lexicon tab');
  }],
  ['Merge from the pieces of the two daughters, on a phone', 'phone', async ({ p, base }) => {
    await openPhone(p, base, 'aps3.4-modifiers', 'She smiled');
    const piece = async (k) => { await p.locator('.compose-line .pc-tok').nth(k).tap(); await p.locator('.pc-put').tap(); };
    const typed = () => p.locator('.entry input').first().inputValue();
    await click(p, card('Merge')); await seen(p, '.pc-put');
    await ruleAndDaughters(p, '{α, β} ↝ α′(β′)', ['shey', 'smiled']);
    await piece(0); await piece(1);
    must((await typed()) === 'y(Smiled)', 'the second daughter goes into parentheses: ' + await typed());
    await p.locator('.entry-row .btn-primary, .entry-row button').last().tap();
    await until(p, () => /y\(Smiled\) is not well formed/.test((document.querySelector('.answer-says') || {}).innerText || ''));
    await click(p, '.dock-back'); await click(p, card('Merge')); await seen(p, '.pc-put');
    await piece(1); await piece(0);
    must((await typed()) === 'Smiled(y)', 'and the student chooses which stands in front');
    await p.locator('.entry-row .btn-primary, .entry-row button').last().tap();
    await until(p, () => /Correct derivation/.test(document.querySelector('.dock').innerText));
  }],

  // S161: the raising of S108 in the book's form: before anything is translated, to any node over the phrase, with a copy
  // of the index left and no binder; a phrase left in place is pointed to; and the two LFs are two readings to find
  ['raising in the Altshuler, Parsons & Schwarzschild worksheets', 'desk', async ({ p, base }) => {
    const set = sheet('aps3.2-quantifiers');
    const E0 = set.groups.findIndex((g) => /^E\./.test(g.title)), F0 = set.groups.findIndex((g) => /^F\./.test(g.title)), item = (g, i) => set.groups.slice(0, g).reduce((n, x) => n + x.problems.length, 0) + i;
    const DP = (word) => '.tree-node:has(.node-label:text-is("DP")):has(.node-span-label:text-is("' + word + '"))';
    const words = () => p.locator('.tree-wrap .node-word').allInnerTexts();
    const rule = async (sel, name, ans) => { await click(p, sel); await click(p, card(name)); if (ans) { await p.locator('.dock input').first().fill(ans); await p.keyboard.press('Enter'); } };
    await openSheet(p, base, 'aps3.2-quantifiers');
    // dragged, before anything is translated
    await p.locator('.colx-item').nth(item(E0, 2)).click();
    await seen(p, '.qr-handle');
    must(await count(p, '.qr-handle') === 1, 'one phrase can be raised');
    const from = await still(p, '.qr-handle'), top = await still(p, '.node-box:has(.node-label:text-is("VP"))');
    await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await p.mouse.down();
    await p.mouse.move(from.x - 40, from.y - 40, { steps: 5 });
    await p.mouse.move(top.x + top.width / 2, top.y + top.height / 2, { steps: 12 });
    await seen(p, '.node-box.qr-slot');
    must(!(await count(p, '.lcard')), 'no card lies over the tree');
    await p.mouse.up();
    await until(p, () => Array.from(document.querySelectorAll('.tree-wrap .node-word')).filter((x) => x.textContent.trim() === 'x').length === 1);
    must(!(await words()).some((w) => /^t\s*\d|^\d/.test(w.trim())) && !(await count(p, ".qr-handle")), 'a copy of the index, no trace and no binder, and nothing left to raise');
    await rule(DP('the bottle') + ' .node-box', 'IndexedDaughter', '[The x: Bottle(x)]');
    // S165: in this group the student strikes out what the filter discards
    const strike = async (...at) => { await seen(p, '.wf-order'); for (const i of at) await p.locator('.wf-order').nth(i).click(); await click(p, '.wf-acts .btn-primary'); await until(p, () => !document.querySelector('.wf-order')); };
    await rule('.node-box:has(.node-label:text-is("V′"))', 'Merge'); await strike(1);
    await rule('.node-box.available:has(.node-label:text-is("VP"))', 'Merge'); await strike(0);
    await rule('.node-box.available:has(.node-label:text-is("VP"))', 'Merge', '[The x: Bottle(x)](Opened(x)(Henry))');
    await isSolved(p);
    // translated in place first: every rule is refused, and the way on is offered
    await p.locator('.colx-item').nth(item(E0, 0)).click();
    await rule(DP('some bottle') + ' .node-box', 'IndexedDaughter', '[∃x: Bottle(x)]');
    await click(p, '.node-box.available');
    await click(p, card('Merge')); await strike(0, 1);
    await click(p, card('IndexedDaughter'));
    await seen(p, '.way-act');
    must(/no translation/.test(await p.locator('.way-on').innerText()), 'the dock says why');
    await click(p, '.way-act');
    must(/copy of the index x/.test(await p.locator('.dock').innerText()), 'what stays is named');
    await click(p, '.qr-site');
    await until(p, () => Array.from(document.querySelectorAll('.tree-wrap .node-word')).some((x) => x.textContent.trim() === 'x'));
    must(await count(p, '.tree-wrap .ty-cat[data-card="cat:quantifier"]') === 1, 'the phrase keeps its translation');
    // two readings, with the keyboard: the phrase raised second has the wider scope
    await p.locator('.colx-item').nth(item(F0, 0)).click();
    await until(p, () => document.querySelectorAll('.qr-handle').length === 2);
    const raise = async (word) => { await p.locator(DP(word) + ' .node-box').focus(); await p.keyboard.press('r'); await seen(p, '.qr-site'); must(await count(p, '.qr-site') === 2, 'every node over the phrase is a landing site'); await p.locator('.qr-site').first().focus(); await p.keyboard.press('Enter'); };
    await raise('every dish'); await until(p, () => document.querySelectorAll('.qr-handle').length === 1);
    await raise('some person'); await until(p, () => !document.querySelector('.qr-handle'));
    await rule(DP('some person') + ' .node-box', 'IndexedDaughter', '[∃y: Person(y)]');
    await rule(DP('every dish') + ' .node-box', 'IndexedDaughter', '[∀x: Dish(x)]');
    await rule('.node-box.available', 'Merge', 'Liked(x)');
    await rule('.node-box.available', 'Merge', 'Liked(x)(y)');
    await rule('.node-box.available', 'Merge', '[∀x: Dish(x)](Liked(x)(y))');
    await rule('.node-box.available', 'Merge', '[∃y: Person(y)]([∀x: Dish(x)](Liked(x)(y)))');
    await until(p, () => /Reading found: some > every/.test(document.querySelector('.dock').innerText));
    await click(p, '.reading-next');
    await until(p, () => document.querySelectorAll('.qr-handle').length === 2);
    must(await count(p, '.tree-wrap .ty-cat[data-card="cat:quantifier"]') === 2, 'the quantifiers stay for the other reading');
  }],

  // S162: on a phone the landing sites stand on the map with the numbers the list gives them, a tap there raises, and
  // the dock says what the raise did, since the focus view shows one node at a time
  ['raising on a phone: the numbered map', 'phone', async ({ p, base }) => {
    const open = (key, text) => openPhone(p, base, key, text);
    const raise = () => p.locator('.focus-act').filter({ hasText: 'Raise' }).first();
    const onMap = async (n) => { const c = await still(p, '.tm-num >> nth=' + n); await p.touchscreen.tap(c.x + c.width / 2 - 8, c.y + c.height / 2 + 6); };
    await open('aps3.2-quantifiers', 'Henry opened the bottle');
    must(/Raise\s+the bottle/.test(await raise().innerText()), 'the button names the phrase');
    await raise().tap();
    await seen(p, '.tm-num');
    must((await p.locator('.tm-num').allTextContents()).join() === '1,2' && await count(p, 'button.qr-site') === 2, 'the map numbers what the list holds');
    must(!/Arrow keys/.test(await p.locator('.dock').innerText()), 'and nothing is said of a keyboard');
    await fits(p, 'the list of landing sites');
    await onMap(0);
    await until(p, () => /“the bottle” is raised to VP\. A copy of its index, x, stays/.test(document.querySelector('.dock').innerText));
    must(await count(p, '.tm-num') === 0, 'the numbers go');
    // the same in a worksheet of the default idiom, where a phrase is raised once it has a meaning
    const key = 'ch7.4-objraise', set = sheet(key), at = set.groups.flatMap((g) => g.problems).findIndex((x) => /every human/.test(x.gloss)), prob = set.groups.flatMap((g) => g.problems)[at];
    await open(key, prob.gloss);
    const rule = (name) => p.locator('.dock .rule-card').filter({ hasText: name }).first();
    for (let i = 0; i < 12; i++) {
      const now = (await p.locator('.fpg-node').innerText()).trim(), of = await p.locator('.fpg-span').innerText();
      if (now === 'VP') break;
      await rule(now === 'DP' ? 'Function Application' : 'Non-branching').tap();
      if (await count(p, '.dock input')) { await p.locator('.dock input').first().fill(/every/.test(of) ? 'λY.∀x[human(x) → Y(x)]' : 'λY.¬∃x[elf(x) ∧ Y(x)]'); await p.keyboard.press('Enter'); }
      await until(p, (was) => { const a = document.querySelector('.fpg-node'), b = document.querySelector('.fpg-span'); return a && b && a.textContent.trim() + b.textContent !== was; }, now + of);
    }
    for (const r of ['Function Application', 'Predicate Modification', 'Non-branching']) await rule(r).tap();
    await p.locator('.way-act').first().tap();
    await seen(p, '.tm-num');
    await onMap(0);
    await until(p, () => /“every human” is raised to S\. The trace t₁ stays/.test(document.querySelector('.dock').innerText));
  }],

  // S221: what a screen reader lists as the headings of a page: one of the first level, and no level left out
  ...['desk', 'tablet', 'phone'].map((size) => ['the headings of the pages, ' + size, size, async ({ p, base }) => {
    const heads = async (where) => {
      const l = await p.evaluate(() => Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')).filter((e) => e.getClientRects().length).map((e) => [+(e.getAttribute('aria-level') || e.tagName[1]), e.textContent.trim().slice(0, 40)]));
      const says = where + ' has ' + JSON.stringify(l);
      must(l.filter((x) => x[0] === 1).length === 1, 'one main heading: ' + says);
      must(l.every((x, i) => (i ? x[0] <= l[i - 1][0] + 1 : x[0] === 1)), 'no level left out: ' + says);
    };
    await p.goto(base + '/');
    await seen(p, size === 'phone' ? '.mb-home' : '.tree-wrap [data-nodeid]');
    await heads('the first page');
    if (size === 'phone') await p.locator('.mb-top-btn:has-text("Sign in")').first().tap();
    else { if (size === 'tablet') { await click(p, '.tb-menu'); await click(p, '.colx-head button, .colx-back'); await still(p, '.sb-acct'); } await click(p, '.sb-acct'); await click(p, '.sb-signin-btn'); }
    await seen(p, '.si-submit');
    await heads('Sign in');
    await click(p, '.si-tab:has-text("Register")');
    await heads('Register');
    await p.goto(base + '/');
    await p.evaluate(async ([mail, content]) => {
      const j = (u, b, t) => fetch(u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: t } : {}), body: JSON.stringify(b) }).then((r) => r.json());
      const { code } = await (await fetch('/api/compose/instructor-code')).json();
      await j('/api/compose/register', { email: mail, password: 'longpassword1', inviteCode: code });
      const a = await j('/api/collections/users/auth-with-password', { identity: mail, password: 'longpassword1' });
      await j('/api/collections/versions/records', { title: 'Headings', bundle: { compose_bundle: 1, title: 'Headings', chapters: [], worksheets: [{ key: 'h1', title: content.title, content }] } }, a.token);
      localStorage.setItem('lc2-auth', JSON.stringify({ token: a.token, record: a.record }));
    }, ['headings-' + size + '@example.com', JSON.parse(fs.readFileSync(path.join(EX, 'ch6.1-fa.compose.json'), 'utf8'))]);
    await p.goto(base + '/?versions=1');
    await seen(p, '.vd-row, .vd-card, button:has-text("Assign")');
    await heads('My versions');
    await p.locator('button:text-is("Share")').first().click();
    await seen(p, '.vd-share-title');
    await heads('the Share box');
    await p.locator('.vd-share button:has-text("Close")').click();
    await p.locator('button:text-is("Assign")').first().click();
    await seen(p, '.as-item');
    await heads('Assign & share');
    if (size === 'phone') {
      await p.goto(base + '/');
      await p.locator('.mb-tab:has-text("Menu")').tap();
      await heads('the Menu');
      await p.locator('.mb-row:has-text("Help & about")').tap();
      await seen(p, '.mb-push-title:has-text("Help & about")');
      await heads('the list of Help');
      await p.locator('.mb-row').first().tap();
      await seen(p, '.doc-embed h1');
      await heads('a page of Help');
    }
    if (size === 'desk') {
      await p.goto(base + '/?code=' + CODES['ch6.1-fa']);
      await click(p, '.sb-row:has-text("QR & link")');
      await seen(p, '.vd-share-title');
      await heads('the box of a code');
    }
  }]),

  // S221: a sentence says at its end which reading to derive, so the head shows it whole
  ['a long sentence over its derivation', 'desk', async ({ p, base }) => {
    await p.setViewportSize({ width: 1366, height: 768 });
    for (const key of ['aps3.5-relatives', 'aps4.6-adverbials', 'stalnaker-conditionals']) {
      const all = sheet(key).groups.flatMap((g) => g.problems), long = all.reduce((a, x, i) => (x.gloss.length > all[a].gloss.length ? i : a), 0);
      await p.goto(base + '/?code=' + CODES[key]);
      await until(p, (n) => document.querySelectorAll('.colx-item').length === n, all.length);
      await p.locator('.colx-item').nth(long).click();
      await until(p, (t) => document.querySelector('.ph-gloss').textContent === t, all[long].gloss);
      must(await p.evaluate(() => { const h = document.querySelector('.ph-gloss'); return h.scrollHeight < h.clientHeight + parseFloat(getComputedStyle(h).lineHeight) / 2; }), 'the sentence is whole: ' + all[long].gloss);
      await fits(p, key);
    }
  }],

  // S220: the letters added with one press leave a worksheet that the check has nothing against
  ['the letters the editor adds with one press', 'desk', async ({ p, base }) => {
    await p.goto(base + '/?editor=1');
    await click(p, 'button:has-text("A small example")');
    await until(p, () => document.querySelectorAll('.fe-lex-word').length > 1);
    for (let n = await count(p, '.fe-vt-preset'), i = n; i > 0; i--) { await click(p, '.fe-vt-preset'); await until(p, (k) => document.querySelectorAll('.fe-vt-preset').length === k, i - 1); }
    must((await p.locator('.fe-vt-letters').evaluateAll((els) => els.map((e) => e.value))).filter((x) => /(^| )p( |$)/.test(x)).length === 1, 'p stands in one row');
    await click(p, '.fe-head button:has-text("Check"), button:has-text("Check")');
    await seen(p, '.fe-check');
    must(!/two types/.test(await p.locator('.fe-check').first().innerText()), 'the check finds no letter at two types');
  }],

  ['a marked word in a message of the editor', 'desk', async ({ p, base }) => {
    await p.goto(base + '/?editor=1');
    const entry = async (i, word, meaning) => { await p.locator('input[placeholder^="e.g. runs"]').nth(i).fill(word); await p.locator('input[placeholder^="e.g. Lx"]').nth(i).fill(meaning); };
    await p.locator('input[placeholder^="e.g. runs"]').first().waitFor();
    await entry(0, 'Frodo', 'f');
    await p.locator('.fe-tree-input').first().fill('[.S [.DP Frodo ] [.DP Frodo ] ]');
    await seen(p, '.fe-msg-text .gl');
    await p.locator('.fe-msg-text .gl').first().hover();
    await seen(p, '.lcard.is-kept');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Definition', 'a term in a message of the editor has its definition');
    must(await count(p, '.lcard-term') > 0, 'and the definition leads on');
    // S151: the word is a button of its own, so the keyboard reaches the same card
    await p.mouse.move(2, 2, { steps: 5 });
    await until(p, () => !document.querySelector('.lcard'));
    const word = p.locator('.fe-msg-text button.gl').first();
    await word.focus();
    await p.keyboard.press('Enter');
    await seen(p, '.lcard.is-kept');
    must(await p.evaluate(() => !!document.activeElement.closest('.lcard')), 'Enter on a marked word opens its card and the keyboard goes into it');
    await p.keyboard.press('Escape');
    await until(p, () => !document.querySelector('.lcard'));
    must(await p.evaluate(() => document.activeElement.matches('button.gl')), 'Escape hands the keyboard back to the word');
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept');
    await p.keyboard.press('Escape');
    await word.click();
    await seen(p, '.lcard.is-kept');
    must(await count(p, '.lcard') === 1, 'a press on the word keeps its card at once');
  }],

  // S151: the keyboard reaches what the pointer reaches
  ['the cards by keyboard: a node’s type, a label, a refused rule, a type of the lexicon', 'desk', async ({ p, base }) => {
    const key = 'ch7.5-objts', set = sheet(key), pr = problemOf(set, 'Gandalf loves every hobbit'), tree = F.parseTree(pr.tree), steps = stepsOf(set, tree);
    const find = (n, f) => (f(n) ? n : (n.children || []).map((c) => find(c, f)).find(Boolean));
    const VP = find(tree, (n) => n.label === 'VP'), V = VP.children[0], DP = VP.children[1];
    const none = () => until(p, () => !document.querySelector('.lcard')), title = () => p.locator('.lcard-title').first().innerText();
    const on = (id) => p.evaluate((n) => document.activeElement.getAttribute('data-nodeid') === n, id);
    await openSheet(p, base, key);
    await seen(p, node(tree.id));
    // a node with no meaning yet: the card of its label
    await p.locator(node(tree.id)).focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept');
    must((await title()) === 'Awaiting children', 'I on a node with no meaning opens the card of its label: ' + (await title()));
    await p.keyboard.press('Escape');
    await none();
    must(await on(tree.id), 'and Escape hands the keyboard back to the node');
    // a composed node: its card names its type, which leads to the type's card
    const under = (n, out) => { (n.children || []).forEach((c) => under(c, out)); if (n.children && n.children.length) out.push(n.id); return out; };
    for (const id of under(V, []).concat(under(DP, []))) await step(p, steps.find((x) => x.id === id) || { id, rule: 'Non-branching', answer: '' });
    await p.keyboard.press('Escape');
    await p.locator(node(DP.id)).focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept .lcard-here');
    must(/^Its type is ⟨⟨e,t⟩,t⟩\.$/.test((await p.locator('.lcard-here').innerText()).trim()), 'the card I opens names the node’s type: ' + (await p.locator('.lcard-here').innerText()));
    await p.locator('.lcard-here .lcard-term').focus();
    await p.keyboard.press('Enter');
    await until(p, () => document.querySelectorAll('.lcard').length === 2);
    must((await p.locator('.lcard-kicker').nth(1).innerText()) === 'Type', 'and the type has its card from there');
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await none();
    // the pointer's card has no such line: the type is under the node for it
    await p.locator(node(DP.id) + ' .node-label').hover();
    await seen(p, '.lcard');
    must(await count(p, '.lcard-here') === 0, 'the pointer’s card is as it was');
    await p.mouse.move(2, 2, { steps: 5 });
    await none();
    // a refused rule: I opens the rule's card with the reason, its types as links
    await click(p, node(VP.id));
    await click(p, card('Function Application'));
    await seen(p, '.rule-card.rejected');
    await p.locator('.rule-card.rejected').focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept .lcard-here');
    const here = (await p.locator('.lcard-here').innerText()).replace(/\s+/g, ' ');
    must(/^Refused at this node\. .*The sisters are type ⟨e,⟨e,t⟩⟩ and ⟨⟨e,t⟩,t⟩\.$/.test(here), 'the card holds the reason the rule is refused: ' + here);
    must((await p.locator('.lcard-here .lcard-term').allInnerTexts()).filter((t) => /^⟨/.test(t)).length === 2, 'and both types are links in it');
    await p.keyboard.press('Escape');
    await none();
    must(await p.evaluate(() => document.activeElement.matches('.rule-card.rejected')), 'Escape hands the keyboard back to the rule');
    must(await count(p, '.rule-card button, .rule-card [role="button"], .rule-card [tabindex]') === 0, 'nothing in a rule’s button is a button of its own');
    await p.keyboard.press('Escape');
    // a type in the Lexicon tab takes the keyboard
    const ty = p.locator('.lex-type[data-card][role="button"]').first();
    await ty.focus();
    await p.keyboard.press('Enter');
    await seen(p, '.lcard.is-kept');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Type', 'Enter on a type of the lexicon opens its card');
    await p.keyboard.press('Escape');
    await none();
    must(await p.evaluate(() => document.activeElement.matches('.lex-type')), 'and Escape hands the keyboard back to it');
  }],

  ['the switch for the cards, apart from the lighting, and the rest before a card opens', 'desk', async ({ p, base }) => {
    const key = 'ch7.5-objts', set = sheet(key), pr = problemOf(set, 'Gandalf loves every hobbit'), tree = F.parseTree(pr.tree), steps = stepsOf(set, tree);
    const find = (n, f) => (f(n) ? n : (n.children || []).map((c) => find(c, f)).find(Boolean));
    const DP = find(tree, (n) => n.label === 'VP').children[1];
    const under = (n, out) => { (n.children || []).forEach((c) => under(c, out)); if (n.children && n.children.length) out.push(n.id); return out; };
    const none = () => until(p, () => !document.querySelector('.lcard')), away = async () => { await p.mouse.move(2, 2, { steps: 5 }); await none(); };
    const lit = () => count(p, '.tree-wrap [data-lk]'), root = (a) => p.evaluate((n) => document.documentElement.getAttribute(n), a);
    const flip = async (name) => { await click(p, '.view-btn'); await seen(p, '.view-pop'); await click(p, '.view-pop .settings-row:has-text("' + name + '") .beh-toggle'); await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('.view-pop')); };
    // nothing has opened a card until one is in the page, so "none opens" is: something else did what it does, and no card came
    const rested = async (sel) => { await p.locator(sel).hover(); await p.waitForFunction(() => !!document.querySelector('.tree-wrap [data-lk]') || document.documentElement.getAttribute('data-links') === 'off'); await p.evaluate(() => new Promise((r) => setTimeout(r, 900))); };
    await openSheet(p, base, key);
    await seen(p, node(DP.id));
    for (const id of under(DP, [])) await step(p, steps.find((x) => x.id === id) || { id, rule: 'Non-branching', answer: '' });
    await p.keyboard.press('Escape');
    must((await root('data-cards')) === 'on' && (await root('data-card-wait')) === '350', 'the cards are on, and open after the usual rest');
    // the cards off: the lighting and its line stay, no card opens, and I still opens one
    await flip('Open a card');
    must((await root('data-cards')) === 'off', 'the switch is the cards’ own');
    await rested(node(DP.id) + ' .node-label');
    must(await lit() > 0 && await count(p, '.lcard') === 0, 'with the cards off the pointer lights and opens none');
    await away();
    await click(p, node(find(tree, (n) => n.label === 'VP').children[0].id));
    await seen(p, '.rule-card');
    await p.locator('.rule-card .rc-name [data-card]').first().hover();
    await p.evaluate(() => new Promise((r) => setTimeout(r, 900)));
    must(await count(p, '.lcard') === 0, 'nor does a rule’s name');
    await p.keyboard.press('Escape');
    await p.locator(node(DP.id)).focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept');
    await p.keyboard.press('Escape');
    await none();
    // the lighting off and the cards on: a card and nothing lit
    await flip('Open a card');
    await flip('Light up');
    await p.mouse.move(2, 2);
    await p.locator(node(DP.id) + ' .node-label').hover();
    await seen(p, '.lcard');
    must(await lit() === 0 && (await p.locator('.link-note').innerText()).trim() === '', 'with the lighting off a card opens and nothing is lit');
    await away();
    await flip('Light up');
    // the rest before a card opens is a setting
    await click(p, '[aria-label="Settings"], .sb-nav-row:has-text("Settings")');
    await click(p, '[aria-labelledby="sp-card-wait"] .seg-mini-btn:has-text("Long")');
    must((await root('data-card-wait')) === '2000', 'the setting states the rest');
    await p.keyboard.press('Escape');
    await rested(node(DP.id) + ' .node-label');
    must(await count(p, '.lcard') === 0, 'a card waits for the rest that was chosen');
    await seen(p, '.lcard');
    await away();
    await p.reload();
    await seen(p, node(DP.id));
    must((await root('data-card-wait')) === '2000', 'and the choice is kept');
    // an address may state all three times for a visit
    await p.goto(base + '/?code=' + CODES[key] + '&cardtimes=0,0,300');
    await seen(p, node(DP.id) + ' .node-label');
    must((await root('data-card-wait')) === '0' && (await root('data-card-hold')) === '0' && (await root('data-card-grace')) === '300', 'the address states the three times');
    await p.locator(node(DP.id) + ' .node-label').hover();
    await seen(p, '.lcard.is-kept');
  }],

  ['a finger held on a rule, on a type in its reason and on a key of the palette', 'tablet', async ({ p, base }) => {
    const key = 'ch7.5-objts', set = sheet(key), pr = problemOf(set, 'Gandalf loves every hobbit'), tree = F.parseTree(pr.tree), steps = stepsOf(set, tree);
    const find = (n, f) => (f(n) ? n : (n.children || []).map((c) => find(c, f)).find(Boolean));
    const VP = find(tree, (n) => n.label === 'VP'), V = VP.children[0], DP = VP.children[1], D = DP.children[0];
    const under = (n, out) => { (n.children || []).forEach((c) => under(c, out)); if (n.children && n.children.length) out.push(n.id); return out; };
    const shut = async () => { await p.locator('.tb-bar').tap(); await until(p, () => !document.querySelector('.lcard')); };
    await openSheet(p, base, key);
    await seen(p, node(V.id));
    // a rule: the card opens, and the rule is not chosen
    await p.locator(node(V.id)).tap();
    await seen(p, card('Non-branching'));
    await holdOn(p, card('Non-branching'));
    must((await p.locator('.lcard-title').first().innerText()) === 'Non-branching Node', 'a finger held on a rule opens the rule’s card');
    must(await count(p, '.rule-chooser') === 1 && await count(p, '.tree-wrap .node-meaning[data-fn="' + V.id + '"]') === 0, 'and the rule is not chosen');
    await shut();
    await p.locator(card('Non-branching')).tap();
    await seen(p, '.tree-wrap .node-meaning[data-fn="' + V.id + '"]');
    for (const id of under(D, []).concat(under(DP.children[1], []))) await step(p, steps.find((x) => x.id === id) || { id, rule: 'Non-branching', answer: '' });
    // a key of the palette: the card opens, and nothing is written
    await p.locator(node(DP.id)).tap();
    await p.locator(card('Function Application')).tap();
    await seen(p, '.sym-key[data-card]');
    const before = await p.locator('.dock input').first().inputValue();
    await holdOn(p, '.sym-key[data-card]');
    must(/Lambda/.test(await p.locator('.lcard-title').first().innerText()), 'a finger held on a key opens the key’s card');
    must((await p.locator('.dock input').first().inputValue()) === before, 'and the key writes nothing');
    await shut();
    await p.locator('.dock input').first().fill(steps.find((x) => x.id === DP.id).answer);
    await p.keyboard.press('Enter');
    await seen(p, '.tree-wrap .node-meaning[data-fn="' + DP.id + '"]');
    // a type in the reason a rule is refused: its own card, before the rule's
    await p.locator(node(VP.id)).tap();
    await p.locator(card('Function Application')).tap();
    await seen(p, '.rule-card.rejected [data-lit]');
    await holdOn(p, '.rule-card.rejected [data-lit]');
    must((await p.locator('.lcard-kicker').first().innerText()) === 'Type', 'a finger held on a type in the reason opens the type’s card');
    await shut();
    // a tap is still a tap
    await p.locator(card('Predicate Modification')).tap();
    await until(p, () => document.querySelectorAll('.rule-card.rejected').length === 2);
  }],

  // S212: x₁ is typed x1 or x_1
  // S213: a whole derivation answered in LaTeX, as Copy as LaTeX writes it
  ['answers typed in LaTeX', 'desk', async ({ p, base }) => {
    const key = 'ch7.3-relcl', name = 'Some wise wizard who fears Sauron visits Saruman', set = sheet(key), tree = F.parseTree(problemOf(set, name).tree); let tex = 0;
    await openSheet(p, base, key); await click(p, '.colx-item:has-text("' + name + '")'); await seen(p, node(tree.id));
    for (const s of stepsOf(set, tree)) {
      const read = s.answer && F.parseIn(set, s.answer), answer = read && read.ok ? window.LC.toLaTeX(read.ast) : s.answer;
      if (answer && answer.includes('\\')) tex++;
      await step(p, Object.assign({}, s, { answer }));
    }
    must(tex >= 5, 'answers with a command in them: ' + tex);
    must(!(await count(p, '.feedback.bad')), 'and none is refused');
  }],
  ['a subscript typed with an underscore', 'desk', async ({ p, base }) => {
    const key = 'ch7.3-relcl', name = 'Some wise wizard who fears Sauron visits Saruman', set = sheet(key), tree = F.parseTree(problemOf(set, name).tree); let subs = 0;
    await openSheet(p, base, key); await click(p, '.colx-item:has-text("' + name + '")'); await seen(p, node(tree.id));
    for (const s of stepsOf(set, tree)) {
      const answer = String(s.answer).replace(/\b([a-z])(\d+)\b/g, '$1_$2').replace(/λ([a-z])(\d+)/g, 'λ$1_$2');
      if (answer !== s.answer) subs++;
      await step(p, Object.assign({}, s, { answer }));
    }
    must(subs >= 3, 'the trace, the clause over it and the λ that binds it are typed with an underscore: ' + subs);
    must(!(await count(p, '.feedback.bad')), 'and none is refused');
  }],

  ['a card in a large tree', 'desk', async ({ p, base }) => {
    const key = 'ch7.3-relcl', set = sheet(key), pr = problemOf(set, 'Some wise wizard who fears Sauron visits Saruman'), tree = F.parseTree(pr.tree), steps = stepsOf(set, tree);
    await openSheet(p, base, key);
    await click(p, '.colx-item:has-text("Some wise wizard who fears Sauron visits Saruman")');
    await seen(p, node(tree.id));
    for (const s of steps) await step(p, s);
    await p.keyboard.press('Escape');
    must(steps.length >= 12, 'the tree is a large one: ' + steps.length + ' steps');
    // the first, the middle and the last node composed: each card is whole in the window and leaves its node in view
    for (const s of [steps[0], steps[Math.floor(steps.length / 2)], steps[steps.length - 1]]) {
      await p.mouse.move(2, 2, { steps: 3 });
      await until(p, () => !document.querySelector('.lcard'));
      const label = node(s.id) + ' .node-label';
      await p.locator(label).scrollIntoViewIfNeeded();
      await still(p, label);
      await p.locator(label).hover();
      await seen(p, '.lcard.is-kept');
      const at = await p.evaluate((sel) => { const c = document.querySelector('.lcard').getBoundingClientRect(), n = document.querySelector(sel).closest('.node-box').getBoundingClientRect();
        const over = Math.max(0, Math.min(c.right, n.right) - Math.max(c.left, n.left)) * Math.max(0, Math.min(c.bottom, n.bottom) - Math.max(c.top, n.top));
        return { whole: c.left >= 0 && c.top >= 0 && c.right <= window.innerWidth && c.bottom <= window.innerHeight, over, box: n.width * n.height }; }, label);
      must(at.whole, 'the card of ' + s.id + ' is whole in the window');
      must(at.over <= at.box * 0.15, 'the card of ' + s.id + ' leaves its node in view: ' + JSON.stringify(at));
    }
  }],


  ['a refusal’s types and the View sheet on a phone', 'phone', async ({ p, base }) => {
    await openSheet(p, base, 'ch7.5-objts');
    await intoFirst(p);
    // the ready nodes one after another, each with one daughter, up to the first that has two
    for (let i = 0; i < 8 && !(await count(p, '.ft-tree .ft-focus-box:has-text("every hobbit")')); i++) { await p.locator(card('Non-branching')).tap(); await p.waitForTimeout(150); await seen(p, '.rule-card'); }
    await seen(p, '.ft-tree .ft-focus-box:has-text("every hobbit")');
    await p.locator(card('Predicate Modification')).tap();
    await still(p, '.rule-card.rejected [data-lit]');
    await p.locator('.rule-card.rejected [data-lit]').first().tap({ force: true });   // the rule is refused, so the engine calls its button disabled
    await until(p, () => document.querySelectorAll('.ft-tree [data-lkbox][data-lk="a"]').length === 1);
    must(await count(p, '.rule-card.rejected [data-lit][data-lk="a"]') === 1, 'the type that was tapped is lit with its daughter');
    await fits(p, 'a refused rule on a phone');
    await p.locator('.view-btn').tap();
    await seen(p, '.view-sheet-body .settings-says');
    must(await count(p, '.view-sheet-body .settings-says') === await count(p, '.view-sheet-body .settings-row'), 'every switch of the sheet has a line');
    must(/A tap on a part of the tree/.test(await p.locator('.view-sheet-body').innerText()), 'the line is the phone’s');
    await fits(p, 'the View sheet');
  }],

  ['an exercise on a tablet', 'tablet', async ({ p, base }) => {
    const key = 'ch6.1-fa', set = sheet(key), pr = set.groups[0].problems[0];
    await openSheet(p, base, key);
    await fits(p, 'the tablet layout');
    for (const s of stepsOf(set, F.parseTree(pr.tree))) await step(p, s);
    await isSolved(p);
    // S139: a finger on a composed node has its card at once, and a tap elsewhere closes it
    await p.locator('.tree-wrap .node-box.done:has(.node-rule-tag:text-is("FA"))').first().tap();
    await seen(p, '.lcard.is-kept');
    await fits(p, 'the tablet layout with a card');
    await p.locator('.lcard-term').first().tap();
    await seen(p, '.lcard[data-level="1"].is-kept');
    await p.locator('.tb-bar').first().tap({ position: { x: 200, y: 10 } });
    await until(p, () => !document.querySelector('.lcard'));
    await click(p, '[aria-label="Open navigation"]');
    await seen(p, '.colx-item, .sb-unlock-btn');
    await p.keyboard.press('Escape');
    await click(p, '[aria-label="Open reference panel"]');
    await seen(p, 'text=Lexicon');
  }],

  ['an exercise on a phone', 'phone', async ({ p, base }) => {
    await p.goto(base + '/');
    await seen(p, '.mb-home');
    must(!(await count(p, '.stage')), 'a visit opens Home and no tree');
    await intoFirst(p);
    await fits(p, 'the phone layout');
    for (let i = 0; i < 6 && !(await count(p, '.pc-tok')); i++) { await seen(p, '.rule-card'); await click(p, card(await p.locator('.fpg-node').first().innerText().then((x) => /^S\b/.test(x)) ? 'Function Application' : 'Non-branching')); await p.waitForTimeout(400); }
    await seen(p, '.pc-tok');
    // S131: every button of the answer step is on the screen, and part of the node is in view
    const room = await p.evaluate(() => { const r = (q) => { const e = document.querySelector(q); return e && e.getBoundingClientRect(); }; const b = r('.dock-back'), n = r('.ft-focus .node-box'), d = r('.dock'); return { back: window.innerHeight - b.bottom, node: d.top - n.top, bar: document.querySelectorAll('.deriv-bar > *').length }; });
    must(room.back >= 0, 'Back is on the screen (' + Math.round(room.back) + 'px)');
    must(room.node >= 24, 'the node being worked on is in view (' + Math.round(room.node) + 'px)');
    // the pieces: the function's body, then its argument, put in one by one
    const input = p.locator('.dock input').first();
    await input.evaluate((el) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.locator('.pc-tok[aria-label]').first().tap();
    await seen(p, '.pc-sel');
    await p.locator('.pc-put').first().tap();
    must((await input.inputValue()).length > 0, 'a piece put in is in the answer');
    await input.fill('run(f)');
    await click(p, 'button:has-text("Check answer")');
    await isSolved(p);
    must(!(await count(p, '.fpg-btn')) && await p.locator('.ex-arrow.on').count() === 1, 'the arrows between nodes go, and the one to the next exercise is filled');
    // S123: the place and the number solved are told apart
    await p.locator('.ex-on button:has-text("Next exercise")').tap();
    await seen(p, '.ex-place-at:has-text("Exercise 2 of 8")');
    must(await p.locator('.ex-place-bar').first().getAttribute('aria-valuetext') === '1 of 8 solved', 'the bar counts what is solved');
    await p.locator('.mb-back').tap();
    await seen(p, '.mb-exrow.done:has-text("Frodo runs")');
    must((await p.locator('.mb-sheet-prog').innerText()).includes('1 of 8 solved'), 'the worksheet says how much is solved');
    must((await p.locator('.mb-go').first().innerText()).includes('exercise 2'), 'and goes on with the next');
    for (const tab of ['Home', 'Progress', 'Menu']) { await p.locator('.mb-tab:has-text("' + tab + '")').tap(); await seen(p, '.mb-tab.on:has-text("' + tab + '")'); await fits(p, 'the ' + tab + ' tab'); }
  }],

  // S185: a predicate of two places comes with a gap for each
  ['the gaps of a predicate on a phone', 'phone', async ({ p, base }) => {
    const set = sheet('ch6.1-fa'), all = set.groups.flatMap((x) => x.problems);
    const at = all.findIndex((x) => x.tree && /^\[\.S \[\.DP \w+ \] \[\.VP \[\.V \w+ \] \[\.DP \w+ \] \] \]$/.test(x.tree.trim()));
    const steps = stepsOf(set, F.parseTree(all[at].tree)), vp = steps.filter((s) => s.rule === 'Function Application')[0].answer; // λx.verb(x, name)
    const [, verb, name] = vp.match(/^λx\.(\w+)\(x, (\w+)\)$/);
    await p.goto(base + '/?code=' + CODES['ch6.1-fa']);
    await p.locator('.mb-exrow').nth(at).tap();
    await seen(p, '.fpg-node');
    for (let i = 0; i < 8 && !(await count(p, '.pc-tok')); i++) {
      const was = await p.locator('.fpg-node').innerText() + await p.locator('.fpg-span').innerText();
      await p.locator('.rule-card:not([aria-disabled="true"])').filter({ hasText: /^VP/.test(was) ? 'Function Application' : 'Non-branching' }).first().tap();
      await until(p, (w) => document.querySelector('.pc-tok') || (document.querySelector('.fpg-node') && document.querySelector('.fpg-node').innerText + document.querySelector('.fpg-span').innerText !== w), was);
    }
    const input = p.locator('.dock input').first(), now = () => input.evaluate((e) => e.value.slice(0, e.selectionStart) + '|' + e.value.slice(e.selectionStart));
    const toks = await p.locator('.pc-tok').allInnerTexts(), tok = (t) => p.locator('.pc-tok').nth(toks.lastIndexOf(t));
    const piece = async (t) => { await tok(t).tap(); await seen(p, '.pc-sel'); await p.locator('.pc-put').first().tap(); await until(p, () => !document.querySelector('.pc-sel')); return now(); };
    await input.evaluate((el) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); });
    await piece('λx');
    const first = await piece(verb);
    must(first === 'λx.' + verb + '(|, )', 'the predicate has two gaps, the cursor in the first: ' + first);
    must(await count(p, '.pa-answer .pa-slot') === 2, 'and both are drawn');
    await piece('x');
    const both = await piece(name);
    must(both === 'λx.' + verb + '(x, ' + name + '|)', 'a second name goes into the second gap: ' + both);
    // the same typed: the comma that stands there is passed over, and so is the bracket
    for (let i = 0; i < 3; i++) await p.locator('.tile-key[aria-label="Delete"]').tap();
    must((await now()) === 'λx.' + verb + '(|, )', '⌫ empties the gaps: ' + await now());
    await p.keyboard.type('x,');
    must((await now()) === 'λx.' + verb + '(x, |)', 'a comma typed moves to the next gap: ' + await now());
    // and by the keys on the screen: y after x goes into the second gap
    await p.locator('.tile-key[aria-label="Delete"]').tap();
    await p.locator('.dock .sym-key, .dock .ak-letter').filter({ hasText: /^y$/ }).first().tap();
    await until(p, (v) => document.querySelector('.dock input').value === v, 'λx.' + verb + '(x, y)');
    checks++;
    await p.waitForTimeout(60); // the cursor is placed in the next frame
    await p.locator('.tile-key[aria-label="Delete"]').tap();
    await p.keyboard.type(name + ')');
    must((await now()) === 'λx.' + verb + '(x, ' + name + ')|', 'and the bracket past its bracket: ' + await now());
    await click(p, 'button:has-text("Check")');
    await until(p, () => !document.querySelector('.pc-tok'));
    checks++;
  }],

  // S135: Home, a worksheet, an exercise; the arrow on the screen and the
  // phone's own Back lead the same way
  ['finding the way on a phone', 'phone', async ({ p, base }) => {
    const chapter = JSON.parse(fs.readFileSync(path.join(ROOT, 'compose', 'curated-codes.json'), 'utf8')), codes = [];
    (function walk(o) { if (o && typeof o === 'object') { if (o.key === 'cc/ch7' && o.code) codes.push(o.code); Object.values(o).forEach(walk); } })(chapter);
    const place = (sel, what) => seen(p, sel).then(() => { checks++; }, () => { throw new Error(what); });
    await p.goto(base + '/?code=' + codes[0]);
    await place('.mb-home .mb-said:has-text("Unlocked")', 'a chapter opens on Home, which says what was unlocked');
    await until(p, () => document.querySelectorAll('.mb-group .mb-wsrow').length === 6);
    await fits(p, 'Home');
    const sheetTitle = sheet('ch7.4-objraise').title, many = sheet('ch7.4-objraise').groups.reduce((s, g) => s + g.problems.length, 0);
    await p.locator('.mb-wsrow').filter({ hasText: sheetTitle }).tap();
    await place('.mb-sheet-title:text-is("' + sheetTitle + '")', 'a worksheet opens on its own page');
    must(await count(p, '.mb-exrow') === many, 'with its exercises');
    await p.locator('.mb-exrow').nth(1).tap();
    await place('.ex-place-at:has-text("Exercise 2 of ' + many + '")', 'an exercise opens from the list');
    must(!(await count(p, '.mb-tabbar')), 'and has the whole screen');
    // S184: the arrows beside its number
    await p.locator('.ex-arrow[aria-label="Next exercise"]').tap();
    await place('.ex-place-at:has-text("Exercise 3 of ' + many + '")', 'an arrow leads to the next exercise');
    must(await p.evaluate(() => document.activeElement.className) === 'prob-title', 'whose sentence has the focus');
    for (const n of [2, 1]) { await p.locator('.ex-arrow[aria-label="Previous exercise"]').tap(); await place('.ex-place-at:has-text("Exercise ' + n + ' of ' + many + '")', 'and one leads back'); }
    must(await p.locator('.ex-arrow[aria-label="Previous exercise"]').isDisabled(), 'the first exercise has none before it');
    await p.locator('.ex-arrow[aria-label="Next exercise"]').tap();
    await seen(p, '.ex-place-at:has-text("Exercise 2 of ' + many + '")');
    const apart = () => p.evaluate(() => { const r = [...document.querySelectorAll('.ex-step > *, .ph-more-btn')].map((e) => e.getBoundingClientRect()).filter((x) => x.width); return r.every((x, i) => x.left >= 0 && x.right <= innerWidth && r.every((y, j) => j <= i || x.right <= y.left + 0.5 || y.right <= x.left + 0.5 || x.bottom <= y.top || y.bottom <= x.top)); });
    must(await apart(), 'nothing in the line stands over anything else');
    await p.setViewportSize({ width: 320, height: 568 });
    must(await apart(), 'nor on the narrowest phone');
    await p.setViewportSize(SIZES.phone);
    must(await count(p, 'h1') === 1, 'its sentence is the heading of the page');
    must((await p.locator('.mb-dhead .mb-back').getAttribute('aria-label')) === 'Back to ' + sheetTitle, 'the way back is named');
    await p.locator('.mb-top-btn:has-text("Reference")').tap();
    await place('.mb-ref-sheet .lex-item', 'the lexicon comes up over the exercise');
    await p.goBack();
    await until(p, () => !document.querySelector('.mb-ref-sheet'));
    await place('.fpg-node', 'Back closes it and the exercise is still there');
    await p.goBack();
    await place('.mb-sheet', 'Back leads to the worksheet');
    await p.goBack();
    await place('.mb-home', 'and to Home');
    await until(p, () => document.querySelector('.mb-cont'));
    must((await p.locator('.mb-cont').innerText()).includes('exercise 2 of ' + many), 'Home offers the exercise in hand');
    await p.locator('.mb-cont').tap();
    await place('.ex-place-at:has-text("Exercise 2 of ' + many + '")', 'and opens it');
    await p.reload();
    await place('.ex-place-at:has-text("Exercise 2 of ' + many + '")', 'a reload stays where it was');
    await p.locator('.mb-back').tap();
    await place('.mb-sheet-title:text-is("' + sheetTitle + '")', 'the arrow leads up to the worksheet');
    await p.locator('.mb-back').tap();
    await place('.mb-home', 'and to Home');
    // the Menu's pages, two deep, and what comes up over a page
    await p.locator('.mb-tab:has-text("Menu")').tap();
    await p.locator('.mb-row:has-text("Help & about")').tap();
    await place('.mb-push-title:has-text("Help & about")', 'the Menu leads to Help & about');
    await p.locator('.mb-row').first().tap();
    await place('.doc-embed h1, .doc-embed h2', 'and that to a page of help');
    await p.goBack();
    await place('.mb-push-title:has-text("Help & about")', 'Back leads to Help & about');
    await p.locator('.mb-back').tap();
    await place('.mb-page-h:has-text("Menu")', 'the arrow to the Menu');
    await p.locator('.mb-row:has-text("Settings")').tap();
    await seen(p, '.mb-settings-sheet');
    await p.goBack();
    await until(p, () => !document.querySelector('.mb-settings-sheet') && document.querySelector('.mb-menu'));
    await p.locator('.mb-tab:has-text("Home")').tap();
    await seen(p, '.mb-home');
    // what is being written outlasts a look at the lexicon
    await p.locator('.mb-wsrow:has-text("Getting Started")').tap();
    await p.locator('.mb-go').first().tap();
    for (let i = 0; i < 6 && !(await count(p, '.pc-tok')); i++) { await seen(p, '.rule-card'); await click(p, card(await p.locator('.fpg-node').first().innerText().then((x) => /^S\b/.test(x)) ? 'Function Application' : 'Non-branching')); await p.waitForTimeout(400); }
    await p.locator('.dock input').first().fill('run(');
    await p.locator('.mb-top-btn:has-text("Reference")').tap();
    await seen(p, '.mb-ref-sheet');
    await p.locator('.sheet-close').tap();
    must(await p.locator('.dock input').first().inputValue() === 'run(', 'a look at the lexicon keeps what is being written');
    // the worked answer leads on too, and a long list comes back with the exercise in view
    await p.goto(base + '/?code=' + CODES['ch6.1-fa']);
    await p.locator('.mb-exrow').nth(1).tap();
    await seen(p, '.ex-place-at:has-text("Exercise 2 of")');
    for (let i = 0; i < 9 && !(await count(p, '.ex-on')); i++) {
      const more = p.locator('.ph-more-btn');
      if (await more.count()) await more.tap();
      await p.locator('.hint-btn').tap();
      await p.waitForTimeout(150);
    }
    await p.locator('.ex-on button:has-text("Next exercise")').tap();
    await place('.ex-place-at:has-text("Exercise 3 of")', 'the worked answer leads on to the next exercise');
    must(await p.evaluate(() => document.activeElement.className) === 'prob-title', 'whose sentence has the focus');
    await p.locator('.mb-back').tap();
    await p.locator('.mb-scroll').evaluate((e) => { e.scrollTop = 0; });
    await p.locator('.mb-exrow').first().tap();
    const last = (await p.locator('.ex-place-at').innerText()).match(/of (\d+)/)[1], far = sheet('ch6.1-fa').groups.filter((x) => x.problems.length).pop();
    await p.evaluate((h) => { location.hash = h; }, '#' + far.id + '.' + far.problems[far.problems.length - 1].id);
    await seen(p, '.ex-place-at:has-text("Exercise ' + last + ' of ' + last + '")');
    await p.locator('.mb-back').tap();
    await seen(p, '.mb-sheet');
    must(await p.locator('.mb-exrow').nth(+last - 1).evaluate((e) => { const r = e.getBoundingClientRect(), v = e.closest('.mb-scroll').getBoundingClientRect(); return r.top >= v.top && r.bottom <= v.bottom + 1; }), 'the list comes back with the exercise in view');
    // S184: a type mismatch ends in the way on, though its node is still chosen
    const bad = sheet('ch6.1-fa').groups.flatMap((x) => x.problems).findIndex((x) => x.composes === false);
    await p.locator('.mb-exrow').nth(bad).tap();
    await seen(p, '.ex-place-at:has-text("Exercise ' + (bad + 1) + ' of")');
    for (let i = 0; i < 30 && !(await count(p, '.ex-on')); i++) {
      const rule = p.locator('.rule-card:not([aria-disabled="true"])'), on = p.locator('.fpg-btn[aria-label="Next node ready to compose"]:not([disabled])');
      if (await count(p, '.dock-back')) { await p.locator('.dock-back').tap(); if (await on.count()) await on.tap(); }
      else if (await rule.count()) await rule.last().click({ position: { x: 6, y: 6 } });
      else if (await on.count()) await on.tap();
      await p.waitForTimeout(250);
    }
    must(await count(p, '.stage-no-compose') === 1, 'the tree does not compose');
    must(await p.locator('.ex-on button').count() === 1, 'and the exercise leads on');
    await p.locator('.ex-on button').tap();
    await place('.ex-place-at:has-text("Exercise ' + (bad + 2) + ' of")', 'to the next one');
    await p.locator('.mb-back').tap();
    await seen(p, '.mb-sheet');
    // links: a worksheet's code opens the worksheet, a link to an exercise the exercise
    await p.goto(base + '/?code=' + CODES['ch7.5-objts']);
    await place('.mb-sheet-title:text-is("' + sheet('ch7.5-objts').title + '")', 'the code of a worksheet opens it');
    const g = sheet('ch7.5-objts').groups[0];
    await p.evaluate((h) => { location.hash = h; }, '#' + g.id + '.' + g.problems[1].id);
    await place('.ex-place-at:has-text("Exercise 2 of")', 'a link to an exercise opens it');
  }],

  ['a phone held sideways', 'sideways', async ({ p, base }) => {
    await p.goto(base + '/');
    await seen(p, '.mb-home');
    await fits(p, 'Home on the sideways phone');
    await intoFirst(p);
    await fits(p, 'the sideways phone');
    must(await p.evaluate(() => { const a = document.querySelector('.mb-dhead').getBoundingClientRect(), b = document.querySelector('.focus-shell').getBoundingClientRect(); return a.right <= b.left + 1 && a.height > 300; }), 'the way back stands beside the tree');
    const boxes = () => p.evaluate(() => ['.focus-shell', '.dock', '.mb-dhead'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }));
    const beside = ([tree, dock]) => dock[0] >= tree[2] - 1 && tree[3] - tree[1] > 200 && dock[3] - dock[1] > 300;
    must(beside(await boxes()), 'the dock stands beside the tree: ' + JSON.stringify(await boxes()));
    for (const next of ['VP', 'S']) { await click(p, card('Non-branching')); await until(p, (l) => document.querySelector('.fpg-node').innerText.trim() === l, next); }
    await click(p, card('Function Application'));
    await p.locator('.dock input').first().fill('run(g)');
    await click(p, 'button:has-text("Check answer")');
    await seen(p, '.answer-says');
    must(beside(await boxes()), 'and does while an answer is written');
    await p.setViewportSize({ width: 390, height: 844 });
    must(await p.locator('.dock input').first().inputValue() === 'run(g)', 'turning the phone keeps what is written');
  }, { engines: ['chromium', 'webkit'] }], // Firefox cannot be told here that it is on a touch screen

  ['a landing site chosen with the arrow keys, a phrase for a θ-head, an entry of one’s own', 'desk', async ({ p, base }) => {
    // S174: an object of an infinitive has three clauses to land in, and the second is within reach of the keyboard
    const at = (set, gloss) => set.groups.flatMap((g) => g.problems).findIndex((x) => x.gloss.startsWith(gloss));
    const open = async (key, gloss) => { await openSheet(p, base, key); const set = sheet(key), i = at(set, gloss); await p.locator('.colx-item').nth(i).click(); await p.locator('.colx-item').nth(i).and(p.locator('.on')).waitFor(); return { set, pr: set.groups.flatMap((g) => g.problems)[i] }; };
    const find = (n, w) => (words(n) === w ? n : (n.children || []).map((c) => find(c, w)).find(Boolean));
    let { set, pr } = await open('ch12.6-dere', 'He₁ wants to find a dragon');
    let tree = F.parseTree(pr.tree); const dp = find(tree, 'a dragon'), inDP = (function ids(n) { return [n.id].concat(...(n.children || []).map(ids)); })(dp);
    for (const s of stepsOf(set, tree)) if (inDP.includes(s.id)) await step(p, s);
    await p.locator(node(dp.id)).focus(); await p.keyboard.press('r'); await seen(p, '.qr-site');
    must(await count(p, '.qr-site') === 3, 'three landing sites');
    const on = () => p.evaluate(() => Array.from(document.querySelectorAll('.qr-site')).indexOf(document.activeElement));
    await until(p, () => document.activeElement.classList.contains('qr-site'));
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(200);
    must(await on() === 1, 'the arrow key goes to the second site and stays there: ' + (await on()));
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(200); must(await on() === 2, 'and to the third');
    await p.keyboard.press('Enter');
    await until(p, () => !document.querySelector('.qr-site'));
    await until(p, () => document.querySelectorAll('[data-nodeid^="qrs-"]').length === 1).catch(() => { throw new Error('the phrase is raised'); }); checks++;
    must(await p.evaluate(() => { const y = (s) => document.querySelector(s).getBoundingClientRect().top; return y('[data-nodeid^="qrs-"]') > y('.tree-wrap [data-nodeid]') + 100; }), 'inside the infinitive, under the top clause');
    must(await p.evaluate((id) => !!document.querySelector('[data-nodeid="' + id + '"]'), find(tree, 'wants').id), 'the rest of the tree stands');
    // PRED: "two hobbits" is a predicate, and AGENT takes it after the shift
    ({ set, pr } = await open('ch10.2-neodav', 'Two hobbits run')); tree = F.parseTree(pr.tree);
    await click(p, node(find(tree, 'AGENT').children[0].id)); await click(p, '.shift-card:has-text("PRED")');
    await seen(p, node(find(tree, 'AGENT').children[0].id) + '.shifted');
    // Exercise 5 of chapter 6: the passive is written before it composes
    ({ set, pr } = await open('ch6.3-entries', 'Frodo is loved by Bilbo')); tree = F.parseTree(pr.tree); const by = find(tree.children[1], 'is-loved-by'), lf = by.children && by.children.length ? by.children[0] : by;
    await click(p, node(lf.id)); await p.locator('.dock input').first().fill('Ly.Lx.love(x,y)'); await p.keyboard.press('Enter');
    must(!/Entry accepted/.test(await p.locator('.dock').innerText()), 'the active entry is refused');
    await p.locator('.dock input').first().fill('Ly.Lx.love(y,x)'); await p.keyboard.press('Enter');
    await until(p, () => /Entry accepted/.test(document.querySelector('.dock').innerText));
    for (const s of stepsOf(set, tree)) await step(p, s);
    await isSolved(p);
  }],

  // S244: a formula equivalent by a law that a step does not go by: sent back at a step and told what it
  // is, right as an entry, and right at the end of a derivation
  ['an equivalent formula, at a step, in an entry and at the end', 'desk', async ({ p, base }) => {
    const open = async (key, gloss) => { await openSheet(p, base, key); const set = sheet(key), i = set.groups.flatMap((g) => g.problems).findIndex((x) => x.gloss.startsWith(gloss)); await p.locator('.colx-item').nth(i).click(); await p.locator('.colx-item').nth(i).and(p.locator('.on')).waitFor(); return { set, pr: set.groups.flatMap((g) => g.problems)[i] }; };
    const dock = () => p.locator('.dock').innerText(), write = async (x) => { await p.locator('.dock input').first().fill(x); await p.keyboard.press('Enter'); };
    const shot = async (name) => { if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, name + '.png') }); };
    // the object of two universal phrases raised over the subject
    let { set, pr } = await open('ch9.5-cumulative', 'Every hobbit carried every ring'), t = F.parseTree(pr.tree);
    const dp = t.children[1].children[1], inDP = (function ids(n) { return [n.id].concat(...(n.children || []).map(ids)); })(dp);
    for (const s of stepsOf(set, t)) if (inDP.includes(s.id) && s.id !== dp.id) await step(p, s);
    await still(p, node(dp.id)); await click(p, node(dp.id)); await click(p, card('Function Application')); await seen(p, '.dock input');
    await write('LY.¬Ex[ring(x) & ¬Y(x)]');
    await until(p, () => /equivalent to the one the step gives, and it is written another way\. Put each argument/.test((document.querySelector('.answer-says') || {}).innerText || ''));
    await shot('s244-step');
    await write('LY.Ax[ring(x) -> Y(x)]'); await seen(p, '.tree-wrap .node-meaning[data-fn="' + dp.id + '"]');
    await p.locator(node(dp.id)).focus(); await p.keyboard.press('r'); await seen(p, '.qr-site'); await p.locator('.qr-site').first().click(); await until(p, () => !document.querySelector('.qr-site'));
    t = F.applyQR(t, dp.id, F.landingSites(t, dp.id)[0].id, F.raiseIndex(set, t, dp.id));
    const done = (id) => p.evaluate((x) => !!document.querySelector('.tree-wrap .node-meaning[data-fn="' + x + '"]'), id);
    for (const s of stepsOf(set, t)) if (!(await done(s.id))) await step(p, s);
    await until(p, () => /Correct derivation\. The result is equivalent to the target, and it is written another way\./.test(document.querySelector('.dock').innerText)).catch(async () => { throw new Error('the object over the subject is accepted: ' + await dock()); });
    await shot('s244-end'); await isSolved(p);
    // Russell's article with the biconditional, for a key that has existence and uniqueness apart
    ({ set, pr } = await open('ch8.1-defn', 'The king is wise')); t = F.parseTree(pr.tree);
    const d = t.children[0].children[0], leaf = d.children && d.children.length ? d.children[0] : d;
    await click(p, node(leaf.id)); await write('LP.LQ.Ex[P(x) & Q(x)]');
    await until(p, () => /The type is right\. This is not yet the entry intended for ⟨the Q⟩/.test(document.querySelector('.dock').innerText)).catch(async () => { throw new Error('another entry is refused: ' + await dock()); });
    await write('LP.LQ.Ex[Ay[P(y) ↔ y=x] & Q(x)]');
    await until(p, () => /Entry accepted/.test(document.querySelector('.dock').innerText)).catch(async () => { throw new Error('the biconditional is accepted: ' + await dock()); });
    const own = F.parseJSON(Object.assign(JSON.parse(fs.readFileSync(path.join(EX, 'ch8.1-defn.compose.json'), 'utf8')), {}));
    Object.assign(own.lex.the_Q, { term: F.parseIn(own, 'LP.LQ.Ex[Ay[P(y) ↔ y=x] & Q(x)]').ast });
    for (const s of stepsOf(own, t)) await step(p, s);
    await until(p, () => /Correct derivation\. The result is equivalent/.test(document.querySelector('.dock').innerText)).catch(async () => { throw new Error('and the sentence it gives: ' + await dock()); });
    await until(p, () => Object.values(JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress') || '{}')).filter(Boolean).length === 2); checks++;
  }],

  ['a large tree on a phone', 'phone', async ({ p, base }) => {
    await openSheet(p, base, 'ch12.6-dere');
    await intoFirst(p);
    await fits(p, 'a large tree on a phone');
    // S181: the map has the category of every node and every word, and follows the node in focus
    await seen(p, '.tmap');
    const inView = () => p.evaluate(() => { const f = document.querySelector('.tmap .tm-focus rect').getBoundingClientRect(), m = document.querySelector('.tmap').getBoundingClientRect(); return f.left >= m.left && f.right <= m.right && f.top >= m.top && f.bottom <= m.bottom; });
    const inTree = (n) => (n.children || []).length ? n.children.reduce((a, c) => { const x = inTree(c); return [a[0] + x[0], a[1] + x[1]]; }, [1, 0]) : [0, 1];
    const sizes = sheet('ch12.6-dere').groups.flatMap((g) => g.problems).map((x) => inTree(F.parseTree(x.tree)).join());
    must(sizes[0] === await count(p, '.tmap .tm-node rect') + ',' + await count(p, '.tmap .tm-word'), 'every node and every word is on the map');
    for (let i = 0; i < 5; i++) { must(await inView(), 'the node in focus is in view on the map'); await p.locator('.fpg-btn').last().tap(); await p.waitForTimeout(700); }
    // every tree of the library: no two things on a row meet, and the type is never under 10.5px
    const trees = PUBLISHED.flatMap((k) => sheet(k).groups.flatMap((g) => g.problems.filter((x) => x.tree).map((x) => { try { return { k, x: x.gloss, root: F.parseTree(x.tree) }; } catch (e) { return null; } }))).filter(Boolean);
    const map = await p.evaluate((all) => {
      const out = { met: [], small: 0, over: 0, tall: 0 };
      for (const t of all) for (const compact of [false, true]) {
        const nodes = [], edges = [];
        (function walk(n) { nodes.push({ node: n }); (n.children || []).forEach((c) => { edges.push({ parentId: n.id, childId: c.id }); walk(c); }); })(t.root);
        const g = window.treeMapGeometry({ nodes, edges }, 364, compact), rows = {};
        Object.values(g.pos).forEach((q) => { (rows[Math.round(q.y)] = rows[Math.round(q.y)] || []).push(q); });
        Object.values(rows).forEach((r) => { r.sort((a, b) => a.x - b.x).forEach((q, i) => { if (i && r[i - 1].x + r[i - 1].bw / 2 > q.x - q.bw / 2 - 3) out.met.push(t.k + ' ' + t.x); }); });
        if (Object.values(g.pos).some((q) => q.x - q.bw / 2 < 0 || q.x + q.bw / 2 > g.W || !q.label)) out.met.push(t.k + ' ' + t.x + ' (outside)');
        if (g.size < 10.5) out.small++;
        if (g.W > 364) out.over++;
        if (!compact && g.tall > g.H) out.tall++;
      }
      return Object.assign(out, { met: out.met.slice(0, 5), n: all.length });
    }, trees);
    if (process.env.SAY) console.log('    the map: ' + JSON.stringify(map));
    must(map.n > 700 && !map.met.length && !map.small, 'the map of every tree is legible: ' + JSON.stringify(map));
  }],

  ['every worksheet opens', 'desk', async ({ p, base }) => {
    for (const key of PUBLISHED) {
      await openSheet(p, base, key);
      await p.locator('.colx-title').filter({ hasText: JSON.parse(fs.readFileSync(path.join(EX, key + '.compose.json'), 'utf8')).title }).first().waitFor().catch(() => { throw new Error(key + ' does not open'); });
      await seen(p, '.tree-wrap [data-nodeid]').catch(() => { throw new Error(key + ' draws no tree'); });
      checks++;
    }
  }],

  ['the tree saved as a picture', 'desk', async ({ p, base }) => {
    await p.goto(base + '/');
    await seen(p, '.tree-wrap [data-nodeid]');
    must(!(await count(p, '.prob-head button:has-text("Picture"), .prob-head button:has-text("LaTeX")')), 'neither stands among the buttons of the derivation');
    await click(p, '[aria-label="Settings"], .sb-nav-row:has-text("Settings")');
    must(await p.locator('.sp-act:has-text("Copy as LaTeX")').isDisabled(), 'the LaTeX waits for the derivation');
    const [file] = await Promise.all([p.waitForEvent('download'), click(p, '.sp-act:has-text("Save as a picture")')]);
    await seen(p, '.said:has-text("The picture is saved")');
    const bytes = fs.readFileSync(await file.path());
    must(bytes.slice(1, 4).toString() === 'PNG' && bytes.length > 8000, 'the picture is a PNG with something on it (' + bytes.length + ' bytes)');
  }],

  // S136: from an exercise by View, and from the Menu for the exercise in hand
  ['a picture and the LaTeX on a phone', 'phone', async ({ p, base }) => {
    await p.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }); });
    const save = async () => {
      const [file] = await Promise.all([p.waitForEvent('download'), p.locator('.sp-act:has-text("Save as a picture")').tap()]);
      await seen(p, '.said:has-text("The picture is saved")');
      await seen(p, '.ft-focus');
      return fs.readFileSync(await file.path()).readUInt32BE(20);
    };
    const settings = async () => { const more = p.locator('.ph-more-btn'); if (await more.count()) await more.tap(); await p.locator('.view-btn').tap(); await p.locator('.view-more').tap(); await seen(p, '.mb-settings-sheet .sp-act'); };
    await p.goto(base + '/?code=' + CODES['ch7.4-objraise']);
    await p.locator('.mb-exrow').first().tap();
    await seen(p, '.fpg-node');
    await settings();
    await fits(p, 'Settings over an exercise');
    const tall = await save();
    must(tall > 1400, 'the picture has the whole tree (' + tall + 'px)');
    await p.goBack();
    await seen(p, '.mb-sheet');
    // a finished derivation gives its LaTeX, from the exercise and from the Menu
    await p.goto(base + '/');
    await p.locator('.mb-wsrow:has-text("Getting Started")').tap();
    await p.locator('.mb-exrow').first().tap();
    for (let i = 0; i < 6 && !(await count(p, '.pc-tok')); i++) { await seen(p, '.rule-card'); await click(p, card(await p.locator('.fpg-node').first().innerText().then((x) => /^S\b/.test(x)) ? 'Function Application' : 'Non-branching')); await p.waitForTimeout(400); }
    await p.locator('.dock input').first().fill('run(f)');
    await settings();
    must(await p.locator('.sp-act:has-text("Copy as LaTeX")').isDisabled(), 'the LaTeX waits for the derivation');
    await p.goBack();
    await until(p, () => !document.querySelector('.mb-settings-sheet, .view-sheet'));
    must(await p.locator('.dock input').first().inputValue() === 'run(f)', 'Back closes Settings and keeps what is being written');
    await click(p, 'button:has-text("Check answer")');
    await isSolved(p);
    await settings();
    await p.locator('.sp-act:has-text("Copy as LaTeX")').tap();
    await seen(p, '.said:has-text("The LaTeX is copied")');
    must(await p.evaluate(() => /begin\{forest\}/.test(window.__copied)), 'the LaTeX is that of the tree');
    await p.locator('.mb-back').tap();
    await p.locator('.mb-tab:has-text("Menu")').tap();
    await p.locator('.mb-row:has-text("Settings")').tap();
    await seen(p, '.sp-which:has-text("Frodo runs")');
    await p.evaluate(() => { window.__copied = ''; });
    await p.locator('.sp-act:has-text("Copy as LaTeX")').tap();
    await seen(p, '.ft-focus');
    must(await p.evaluate(() => /begin\{forest\}/.test(window.__copied)), 'and from the Menu it is that of the exercise in hand');
    await p.goBack();
    await seen(p, '.mb-tab.on:has-text("Menu")');
    must(!(await count(p, '.mb-settings-sheet')), 'Back leads to the Menu');
  }],

  ['a worksheet opened from a file', 'desk', async ({ p, base }) => {
    await p.goto(base + '/');
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await click(p, 'text=Open a file'); await click(p, '.ffs-load-btn'); })()]);
    await chooser.setFiles(path.join(EX, 'ch6.1-fa.compose.json'));
    await p.locator('.colx-title').filter({ hasText: 'ch6.1 fa' }).first().waitFor(); // named after the file
    checks++;
  }],

  ['a class: register, share, join', 'desk', async ({ p, base, browser, watch }) => {
    await p.goto(base + '/');
    const address = email('teacher');
    const reg = await p.evaluate(async (m) => { const r = await fetch('/api/compose/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: m, password: 'longpassword1', inviteCode: 'COMPOSE-INVITE-2026' }) }); return r.status; }, address);
    must(reg === 200, 'an instructor registers');
    const [made, slug] = await p.evaluate(async ({ m, content }) => {
      const j = (u, b, t) => fetch(u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: t } : {}), body: JSON.stringify(b) }).then((r) => r.json());
      const a = await j('/api/collections/users/auth-with-password', { identity: m, password: 'longpassword1' });
      const v = await j('/api/collections/versions/records', { title: 'Browser class', bundle: { compose_bundle: 1, title: 'Browser class', chapters: [], worksheets: [{ key: 'browser1', title: content.title, content }, { key: 'ch7.1-adj', title: 'Adjectives', content: Object.assign({}, content, { title: 'Adjectives' }) }] } }, a.token);
      return [v.unlockCode, v.slug];
    }, { m: address, content: JSON.parse(fs.readFileSync(path.join(EX, 'ch6.1-fa.compose.json'), 'utf8')) });
    must(/^[A-Z2-9]{6}$/.test(made || ''), 'the class has a code');
    const context = await browser.newContext({ viewport: SIZES.desk }), s = watch(await context.newPage());
    s.setDefaultTimeout(15000);
    try {
      await s.goto(base + '/?code=' + made);
      await register(s, email('student'));
      await s.locator('.colx-title').filter({ hasText: sheet('ch6.1-fa').title }).first().waitFor();
      checks++;
      await s.reload();
      await seen(s, '.tree-wrap [data-nodeid]');
      must(!(await s.locator('body').innerText()).includes('Not signed in'), 'the student is still signed in after a reload');
      // S138: a search finds the class for the student in it, and for no one else
      // (the class arrives after the page and opens its worksheet, which empties the search)
      await s.locator('.colx-title').filter({ hasText: sheet('ch6.1-fa').title }).first().waitFor();
      await s.locator('.sb-search input').fill('browser class');
      await seen(s, '.sb-kicker:has-text("2 results")');
      await p.locator('.sb-search input').fill('browser class');
      await seen(p, '.sb-empty-note:has-text("Nothing matches")');
      must(!(await count(p, '.sb-scroll .sb-ws-row')), 'a visitor outside the class does not find it');
    } catch (e) { if (process.env.COMPOSE_SHOTS) await s.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'student.png') }); throw e; } finally { await context.close(); }
    // S135: the same on a phone, and the class's own page
    const pocket = await browser.newContext({ viewport: SIZES.phone, hasTouch: true }), q = watch(await pocket.newPage());
    q.setDefaultTimeout(15000);
    try {
      await q.goto(base + '/?code=' + made);
      await register(q, email('commuter'));
      await seen(q, '.mb-home .mb-said:has-text("Browser class")');
      await q.locator('.mb-wsrow').filter({ hasText: sheet('ch6.1-fa').title }).tap();
      await seen(q, '.mb-sheet .mb-over:has-text("Browser class")');
      await q.goto(base + '/v/' + slug);
      await seen(q, '.mb-home, .mb-sheet');
      must(!(await count(q, '.stage')), 'the page of a class opens on its worksheets');
      must((await q.locator('.mb-wsrow-title').allInnerTexts()).join(', ') === sheet('ch6.1-fa').title + ', Adjectives', 'each of them once, in the order of the class');
      await q.locator('.mb-wsrow, .mb-cont').first().tap();
      await q.locator('.mb-go').first().tap();
      await seen(q, '.fpg-node');
    } catch (e) { if (process.env.COMPOSE_SHOTS) await q.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'student-phone.png') }); throw e; } finally { await pocket.close(); }
  }],

  ['light or dark as the device has it', 'desk', async ({ p, base }) => {
    const dark = () => p.evaluate(() => document.documentElement.getAttribute('data-dark') === 'true');
    await p.emulateMedia({ colorScheme: 'dark' });
    await p.goto(base + '/');
    await seen(p, '.tree-wrap [data-nodeid]');
    must(await dark(), 'a dark device gets the dark palette');
    await click(p, '[aria-label="Settings"], .sb-nav-row:has-text("Settings")');
    const [file] = await Promise.all([p.waitForEvent('download'), click(p, '.sp-act:has-text("Save as a picture")')]);
    const corner = await p.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, 1, 1).data[0]; }, fs.readFileSync(await file.path()).toString('base64'));
    must(corner > 200 && await dark(), 'the picture is on light paper, and the screen stays dark (' + corner + ')');
    await p.emulateMedia({ colorScheme: 'light' });
    await until(p, () => document.documentElement.getAttribute('data-dark') === 'false');
    await click(p, '[aria-label="Settings"], .sb-nav-row:has-text("Settings")');
    await click(p, '.seg-mini-btn:text-is("Dark")');
    must(await dark(), 'Dark is chosen on a light device');
    await p.goto(base + '/about/');
    must(await dark(), 'and holds on the pages of text');
    await p.emulateMedia({ media: 'print' });
    must(await p.evaluate(() => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.querySelector('.about-wrap p')).color; c.fillRect(0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data[0]; }) < 90, 'paper keeps dark ink');
  }],

  ['the line shown while the app loads', 'phone', async ({ p, base }) => {
    const html = await (await fetch(base + '/')).text(), cut = html.indexOf('</script>', html.indexOf('id="root"')) + 9;
    // the first part of the page, as it stands until the rest has arrived
    await p.route('**/slowly', (r) => r.fulfill({ contentType: 'text/html', body: html.slice(0, cut) }));
    await p.goto(base + '/slowly');
    await seen(p, '.boot-says:has-text("Opening COMPOSE")');
    await p.goto(base + '/');
    await seen(p, '.mb-home');
    must(await count(p, '.boot') === 0, 'and gone once the app is there');
  }],

  // S224: a page that stands by itself is set in the site's own type
  ['the type of the pages by themselves', 'desk', async ({ p, base }) => {
    for (const at of ['/about/', '/help/', '/help/guides/', '/guide/', '/privacy/', '/accessibility/', '/files/']) {
      await p.goto(base + at);
      await seen(p, 'h1');
      await until(p, async () => { await document.fonts.ready; return Array.from(document.fonts).some((f) => /Spectral/.test(f.family) && f.status === 'loaded'); });
      must(await p.evaluate(() => /^["']?Spectral/.test(getComputedStyle(document.querySelector('h1')).fontFamily)), 'the heading is in it: ' + at);
      must(await p.evaluate(() => !Array.from(document.fonts).some((f) => f.status === 'error')), 'and none is missing: ' + at);
    }
  }],

  // S224: under the books, wherever they are listed, and on the pages that name them
  ...['desk', 'phone'].map((size) => ['the companions are said to be unofficial, ' + size, size, async ({ p, base }) => {
    const said = 'have not endorsed them';
    // Firefox reports a font that leaving the page cuts off
    const go = async (at) => { await p.waitForLoadState('networkidle'); await p.goto(base + at); };
    await p.goto(base + '/');
    await seen(p, size === 'phone' ? '.mb-home' : '.sb-scroll');
    must(!(await p.locator('.sb-unofficial, .mb-unofficial').count()), 'nothing to say with no book in the list');
    await go('/?code=' + CODES['hk2-fa']);
    if (size === 'phone') { await until(p, () => !!localStorage.getItem('lc2-unlocked')); await go('/'); }
    await seen(p, (size === 'phone' ? '.mb-unofficial' : '.sb-unofficial') + ':has-text("' + said + '")');
    await fits(p, 'the note under the books');
    for (const at of ['/about/', '/files/', '/guide/']) {
      await go(at);
      must((await p.locator('main').innerText()).replace(/\s+/g, ' ').match(/have not endorsed them/), 'said on ' + at);
    }
  }]),

  // S223: a class makes its accounts together, and what the limit turns away is tried again
  ['an account made while the limit is reached', 'desk', async ({ p, base }) => {
    let asked = 0;
    await p.route('**/api/compose/register-student', (r) => (++asked === 1 ? r.fulfill({ status: 429, json: { data: {}, message: 'Too Many Requests.', status: 429 } }) : r.continue()));
    await p.goto(base + '/');
    await click(p, '.sb-acct');
    await click(p, '.sb-signin-btn');
    await seen(p, '.si-note a[href^="mailto:"]');
    must(/Forgotten your password\?/.test(await p.locator('.si-note').innerText()), 'the form says what to do about a forgotten password');
    await click(p, '.si-tab:has-text("Register")');
    must(!/Forgotten your password\?/.test(await p.locator('.si-note').innerText()), 'which is no matter for a new account');
    await p.locator('.si-input[type="email"]').fill('waits@example.com');
    await p.locator('.si-input[type="password"]').fill('longpassword1');
    await click(p, '.si-submit');
    await seen(p, '.si-wait[role=status]:has-text("trying again")');
    must(!(await count(p, '.si-err')), 'being turned away is not shown as a mistake');
    await until(p, () => !!localStorage.getItem('lc2-auth'));
    must(asked === 2, 'the account was asked for again, and once');
  }, { expects: /status of 429/ }],

  // S223: two sentences that begin alike are told apart by their ends
  ['the sentences in the list of exercises', 'desk', async ({ p, base }) => {
    for (const key of ['aps3.5-relatives', 'aps4.6-adverbials']) {
      await openSheet(p, base, key);
      await seen(p, '.colx-item');
      const cut = await p.evaluate(() => Array.from(document.querySelectorAll('.colx-gloss')).filter((e) => e.scrollHeight > e.clientHeight + parseFloat(getComputedStyle(e).lineHeight) / 2).map((e) => e.textContent));
      must(!cut.length, 'every sentence is whole in ' + key + ': ' + cut.join(' | '));
    }
  }],

  ['work from before the ids', 'desk', async ({ p, base }) => {
    // S134: a derivation that had no id keeps its key, and what an old page saved
    // under the id it read in the file goes to the same place. Put there from a
    // page of text, since the app writes its own on opening
    await p.goto(base + '/about/');
    await p.evaluate(() => localStorage.setItem('build-hosted-root:lc2-progress', JSON.stringify({ 'ch10.1-dav/g0/g0p0': true, 'ch10.1-dav/g0/i-g0p2': true })));
    await openSheet(p, base, 'ch10.1-dav');
    await until(p, () => [...document.querySelectorAll('.ex-place-n')].some((n) => n.textContent === '2 solved'));
    const kept = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress'))).sort().join(' '));
    must(kept === 'ch10.1-dav/g0/g0p0 ch10.1-dav/g0/g0p2', 'both are under the keys of old: ' + kept);
  }],
  // S193: the cursor stands after a symbol before the next key can come. A page that is
  // slow to draw is made by holding its frames back.
  ['typing straight after a symbol', 'desk', async ({ p, base }) => {
    const set = sheet('ch6.1-fa'), tree = F.parseTree(set.groups[0].problems[0].tree), last = stepsOf(set, tree).pop();
    await openSheet(p, base, 'ch6.1-fa');
    await p.locator('.colx-item').first().click();
    for (const s of stepsOf(set, tree).slice(0, -1)) await step(p, s);
    await still(p, node(last.id));
    await click(p, node(last.id));
    await click(p, card(last.rule));
    const box = p.locator('.dock input').first(), frames = (on) => p.evaluate((held) => {
      if (held) { window.__raf = window.requestAnimationFrame; window.__held = []; window.requestAnimationFrame = (f) => window.__held.push(f); return; }
      window.requestAnimationFrame = window.__raf;
      window.__held.forEach((f) => f(performance.now()));
    }, on);
    const typed = async (first, rest, want, how) => { await frames(true); await first(); await p.keyboard.type(rest[0]); await frames(false); await p.keyboard.type(rest.slice(1)); must(await box.inputValue() === want, how + ' gives ' + await box.inputValue()); };
    await box.fill('');
    await typed(() => p.keyboard.press('Control+l'), 'x.run(x)', 'λx.run(x)', 'a shortcut and then letters');
    await box.fill('run(x)');
    await p.keyboard.press('Home');
    await typed(() => p.keyboard.press('Control+l'), 'x.', 'λx.run(x)', 'a shortcut in front of what is there');
    await box.fill('');
    await p.locator('.sym-key[aria-label^="Insert λ"]').first().click();
    await until(p, () => document.activeElement === document.querySelector('.dock input'));
    await p.keyboard.type('x.run(x)');
    must(await box.inputValue() === 'λx.run(x)', 'a key of the palette and then letters give ' + await box.inputValue());
    // the late frame of a key, between the choosing of a text and the typing over it
    await box.fill('');
    await frames(true);
    await p.locator('.sym-key[aria-label^="Insert λ"]').first().click();
    await box.fill('\\chi(e)');
    await box.selectText();
    await frames(false);
    await p.keyboard.insertText('run(x)');
    must(await box.inputValue() === 'run(x)', 'typing over a text gives ' + await box.inputValue());
  }],
  // S178: a clause under an attitude verb, with events, tense and aspect in both. The
  // formulas over a shifted node are in no solution, and the rows make room for them.
  ['events, times and worlds in one derivation', 'desk', async ({ p, base }) => {
    const set = sheet('ch13.3-fragment'), probs = set.groups.flatMap((g) => g.problems), at = probs.findIndex((x) => /^Gandalf believes that Frodo rode/.test(x.gloss)), tree = F.parseTree(probs[at].tree);
    await openSheet(p, base, 'ch13.3-fragment');
    await p.locator('.colx-item').nth(at).click();
    await seen(p, '.tree-wrap [data-nodeid]:has-text("THEME")');
    const node = (id) => '.tree-wrap [data-nodeid="' + id + '"]', mothers = {}, m = {};
    (function walk(n) { for (const c of n.children || []) { mothers[c.id] = n; walk(c); } })(tree);
    const shift = async (n, key) => {
      const op = F.SHIFTERS.find((x) => x.key === key), r = F.applyShift(op, m[n.id].term, m[n.id].type);
      await still(p, node(n.id)); // S179: the tree glides after each step, and a click on the way misses
      await p.locator(node(n.id)).first().click();
      await p.locator('.shift-card').filter({ hasText: op.name }).first().click();
      await seen(p, node(n.id) + '.shifted');
      m[n.id] = { term: r.term, type: r.type };
    };
    let palette = false;
    const work = async (n) => {
      if (!n.children || !n.children.length) {
        m[n.id] = F.leafMeaning(set, n, F.indexTypes(set, tree));
        if (/^(AGENT|EXP|THEME)$/.test(n.word)) await shift(n, /^that/.test(words(mothers[mothers[n.id].id].children[1])) ? 'predPlus' : 'indPlus');
        return;
      }
      for (const c of n.children) await work(c);
      const kids = n.children.map((c) => m[c.id]), c = F.candidateRules(kids).find((x) => x.ok);
      m[n.id] = { term: c.result.term, type: c.result.type };
      await still(p, node(n.id));
      await p.locator(node(n.id)).first().click();
      await p.locator('.rule-card:has-text("' + RULE[c.abbr] + '")').first().click();
      const box = p.locator('.dock input').first();
      if (await box.count()) {
        if (!palette) {
          palette = true;
          await box.fill('');
          await p.locator('.sym-key[aria-label^="Insert τ"]').first().click();
          must(await box.inputValue() === 'τ', 'the palette has the runtime function');
          await box.fill('\\chi(e)');
          await until(p, () => /χ/.test([...document.querySelectorAll('.dock .entry .live')].map((e) => e.innerText).join('') + document.querySelector('.dock input').value)); // S193: the palette has a χ of its own
        }
        await box.fill(F.printIn(set, c.result.term));
        await p.keyboard.press('Enter');
      }
      await seen(p, '.tree-wrap .node-meaning[data-fn="' + n.id + '"]');
      if (n.label === 'vP') await shift(n, 'eq');
    };
    await work(tree);
    await isSolved(p);
    await still(p, node(tree.id));
    const over = await p.evaluate(() => {
      const at = [...document.querySelectorAll('.tree-wrap .node-meaning')].map((e) => ({ t: e.innerText.slice(0, 30), r: e.getBoundingClientRect() })).filter((x) => x.r.width), out = [];
      at.forEach((a, i) => at.slice(i + 1).forEach((b) => { if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2) out.push(a.t + ' / ' + b.t); }));
      return out;
    });
    must(over.length === 0, 'no formula stands over another: ' + over.slice(0, 3).join(' ; '));
  }],
  // S177: chapters 9 to 12 of Coppock & Champollion were renumbered. Whatever a
  // browser, a class or a printed code has from before opens the same worksheet.
  ['work and codes from before the chapters were renumbered', 'desk', async ({ p, base }) => {
    const { RENAMED } = await import('../build/curated-map.mjs');
    const now = 'ch10.1-dav', was = RENAMED[now], set = sheet(now), [first, second, third] = set.groups.flatMap((g) => g.problems.map((x) => '/' + g.id + '/' + x.id));
    const steps = stepsOf(set, F.parseTree(set.groups[0].problems[1].tree));
    await p.goto(base + '/about/');
    await p.evaluate(({ was, now, first, second, third, id, src }) => {
      const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      put('build-hosted-root:lc2-progress', { [was + first]: true, [was + third]: true, [now + third]: true, 'ch10-coord/g0/g0p0': true });
      put('build-hosted-root:lc2-work', { [was + second]: { meanings: { [id]: { src, rule: 'FA' } } } });
      put('build-hosted-root:lc2-recents', [{ ws: was, ex: 'g0.g0p1', at: Date.now() }]);
      put('build-hosted-root:lc2-file', was);
      put('lc2-unlocked', ['cc/ch10', was]);
      put('lc2-read-annot:' + was, { hls: [{ id: 'h1', quote: 'event', occ: 0, color: 'yellow' }] });
    }, { was, now, first, second, third, id: steps[0].id, src: steps[0].answer });
    await p.goto(base + '/');
    // the last worksheet opens, with what was solved in it
    await p.locator('.colx-title').filter({ hasText: sheet(now).title }).first().waitFor();
    await until(p, () => [...document.querySelectorAll('.ex-place-n')].some((n) => n.textContent === '2 solved'));
    const kept = await p.evaluate(() => [Object.keys(JSON.parse(localStorage.getItem('build-hosted-root:lc2-progress'))).sort().join(' '), Object.keys(JSON.parse(localStorage.getItem('build-hosted-root:lc2-work'))).join(' ')]);
    must(kept[0] === [now + first, now + third, 'ch9.1-coord/g0/g0p0'].sort().join(' '), 'the ticks are under the keys of now: ' + kept[0]);
    must(kept[1].split(' ').includes(now + second), 'and so are the steps: ' + kept[1]);
    // chapter 10 of then is chapter 9 of now, and Event Semantics was not unlocked whole
    const listed = await p.locator('.sb-scroll').innerText();
    must(/Coordination & Plurals/i.test(listed), 'the chapter unlocked then is listed: ' + listed.slice(0, 300));
    // an address and a code of then
    for (const [key, address] of [['ch12.6-dere', '/?ws=' + RENAMED['ch12.6-dere']], ['ch9.1-coord', '/?code=JV5NKN'], ['ch11.1-times', '/?code=4TC5QP'], ['ch10.1-dav', '/cc/ch10/']]) {
      await p.goto(base + address);
      await p.locator('.colx-title').filter({ hasText: sheet(key).title }).first().waitFor();
      checks++;
    }
    for (const [k, old] of Object.entries(RENAMED)) if (!k.includes('/')) must(await (await p.request.get(base + '/files/worksheets/' + old + '.compose.json')).text() === fs.readFileSync(path.join(EX, k + '.compose.json'), 'utf8'), 'the file is at its old address too: ' + old);
    const codes = await p.evaluate(() => localStorage.getItem('lc2-unlocked'));
    must(codes.includes('JV5NKN') && !codes.includes('cc/'), 'what is unlocked is kept as codes: ' + codes);
  }],
  // S152: a class signs in together and the server turns some away for a
  // moment. The form waits and tries again by itself.
  ['a sign-in turned away, then let in', 'desk', async ({ p, base }) => {
    let asked = 0;
    await p.route('**/api/collections/users/auth-with-password', (r) => (++asked === 1 ? r.fulfill({ status: 429, json: { data: {}, message: 'Too Many Requests.', status: 429 } }) : r.continue()));
    await p.goto(base + '/');
    await click(p, '.sb-acct');
    await click(p, '.sb-signin-btn:has-text("Create an account")');
    await p.locator('.si-input[type=email]').fill(email('crowd'));
    await p.locator('.si-input[type=password]').fill('longpassword1');
    await click(p, '.si-submit');
    await seen(p, '.si-wait[role=status]:has-text("trying again")');
    must(!(await count(p, '.si-err')), 'being turned away is not shown as a mistake');
    must((await p.locator('.si-submit').textContent()).trim() === 'Trying again…' && await p.locator('.si-submit').isDisabled(), 'the button says it is trying again');
    await fits(p, 'the sign-in form while it waits');
    await until(p, () => !!JSON.parse(localStorage.getItem('lc2-auth') || '{}').token);
    must(asked === 2, 'one more try was enough: ' + asked);
  }, { expects: /status of 429/ }],
  ['an account: a new password, then deleted', 'phone', async ({ p, base }) => {
    const me = email('leaver'), logIn = async (pw) => (await fetch(base + '/api/collections/users/auth-with-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identity: me, password: pw }) })).status;
    await p.goto(base + '/');
    await p.locator('.mb-tab:has-text("Menu")').tap();
    await p.locator('.mb-acct').tap();
    await click(p, '.si-tab:has-text("Register")');
    await p.locator('.si-input[type=email]').fill(me);
    await p.locator('.si-input[type=password]').fill('longpassword1');
    await click(p, '.si-submit');
    await until(p, () => !!JSON.parse(localStorage.getItem('lc2-auth') || '{}').token);
    const before = await p.evaluate(() => JSON.parse(localStorage.getItem('lc2-auth')).token);
    await p.locator('.mb-acct').tap();
    await p.locator('.mb-row:has-text("Change password")').tap();
    await seen(p, '#acct-cur');
    await fits(p, 'the password form');
    await p.locator('#acct-cur').fill('longpassword1');
    await p.locator('#acct-next').fill('otherpassword2');
    await p.locator('#acct-again').fill('otherpassword3');
    await click(p, 'button:has-text("Change password").ul-submit');
    await seen(p, '#acct-err:has-text("different")');
    await p.locator('#acct-again').fill('otherpassword2');
    await click(p, 'button:has-text("Change password").ul-submit');
    await seen(p, '.ul-msg.ok');
    must(await p.evaluate((t) => JSON.parse(localStorage.getItem('lc2-auth')).token !== t, before), 'the new token is kept');
    await click(p, '.ul-submit:has-text("Done")');
    await p.reload();
    await p.locator('.mb-tab:has-text("Menu")').tap();
    await p.locator('.mb-acct:has-text("' + me + '")').tap();
    await p.locator('.mb-row:has-text("Delete account")').tap();
    await p.locator('#acct-cur').fill('otherpassword2');
    await click(p, 'button:has-text("Delete my account")');
    await seen(p, '.ul-msg.ok:has-text("deleted")');
    await click(p, '.ul-submit:has-text("Done")');
    await seen(p, '.mb-acct:has-text("Not signed in")');
    must(!(await p.evaluate(() => localStorage.getItem('lc2-auth'))) && await logIn('otherpassword2') === 400, 'nobody is signed in, and the account is gone');
  }],

  // S182: one account for both, since the server takes five new instructors a minute
  // from one address and the journeys around this one make theirs
  ['auto-apply composition rules is for a signed-in instructor, and one with a class keeps the account', 'desk', async ({ p, base }) => {
    const key = 'ch6.1-fa', set = sheet(key), steps = stepsOf(set, F.parseTree(set.groups[0].problems[0].tree));
    const row = '.view-pop .settings-row:has-text("Auto-apply composition rules")';
    const view = async (there) => {
      await click(p, '.view-btn');
      await seen(p, '.view-pop .settings-row:has-text("Collapse resolved subtrees")');
      must(!!(await count(p, row)) === there, there ? 'an instructor has the switch' : 'nobody else has the switch');
    };
    const shut = async () => { await p.keyboard.press('Escape'); await until(p, () => !document.querySelector('.view-pop')); };
    // works the steps by choosing rules alone: false as soon as one asks for a formula
    const choose = async () => {
      for (const s of steps) {
        if (await count(p, '.tree-wrap .node-meaning[data-fn="' + s.id + '"]')) continue;
        await still(p, node(s.id));
        await click(p, node(s.id));
        await click(p, card(s.rule));
        await p.locator('.dock input, .tree-wrap .node-meaning[data-fn="' + s.id + '"]').first().waitFor();
        if (await count(p, '.dock input')) return false;
      }
      return true;
    };
    // a choice left in the browser by somebody else
    await p.goto(base + '/about/');
    await p.evaluate(() => localStorage.setItem('build-hosted-root:lc2-auto-compose', 'true'));
    await openSheet(p, base, key);
    await seen(p, node(steps[0].id));
    await view(false); await shut();
    must(!(await choose()), 'without an account a formula is asked for, whatever the browser has kept');
    await p.evaluate(async (m) => {
      const j = (u, b, t) => fetch(u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: t } : {}), body: JSON.stringify(b) }).then((r) => r.json());
      await j('/api/compose/register', { email: m, password: 'longpassword1', inviteCode: 'COMPOSE-INVITE-2026' });
      const a = await j('/api/collections/users/auth-with-password', { identity: m, password: 'longpassword1' });
      await j('/api/collections/versions/records', { title: 'Their class', bundle: { compose_bundle: 1, title: 'Their class', chapters: [], worksheets: [] } }, a.token);
      localStorage.setItem('build-hosted-root:lc2-auto-compose', 'false');
      localStorage.setItem('lc2-auth', JSON.stringify({ token: a.token, record: a.record }));
    }, email('keeper'));
    await p.reload();
    await seen(p, '.sb-acct:has-text("Instructor")');
    await seen(p, node(steps[0].id));
    await view(true);
    must((await p.locator(row + ' .beh-toggle').getAttribute('aria-checked')) === 'false', 'it is off to begin with');
    await click(p, row + ' .beh-toggle'); await shut();
    must(await choose(), 'with it on, choosing the rules is enough');
    // the class belongs to the account, so the account is not deleted
    await click(p, '.sb-acct:has-text("Instructor")');
    await click(p, '.foot-pop .sb-row:has-text("Delete account")');
    await click(p, 'button:has-text("Open My versions")');
    await p.locator('.page-view').filter({ hasText: 'Their class' }).or(p.locator('.page-view input[value="Their class"]')).first().waitFor();
    checks++;
  }],

  ['a new instructor assigns from the whole library', 'desk', async ({ p, base }) => {
    await p.goto(base + '/');
    // S177: the class has a worksheet from before the chapters were renumbered, edited since
    await p.evaluate(async ({ m, old }) => {
      const j = (u, b, t) => fetch(u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: t } : {}), body: JSON.stringify(b) }).then((r) => r.json());
      await j('/api/compose/register', { email: m, password: 'longpassword1', inviteCode: 'COMPOSE-INVITE-2026' });
      const a = await j('/api/collections/users/auth-with-password', { identity: m, password: 'longpassword1' });
      await j('/api/collections/versions/records', { title: 'First class', bundle: { compose_bundle: 1, title: 'First class', chapters: [], worksheets: [old] } }, a.token);
      localStorage.setItem('lc2-auth', JSON.stringify({ token: a.token, record: a.record }));
    }, { m: email('library'), old: { key: 'ch10-coord', title: 'Our own coordination', text: fs.readFileSync(path.join(EX, 'ch9.1-coord.compose.json'), 'utf8') } });
    await p.reload();
    // My versions, by keyboard: the row opens and says so
    await click(p, '[data-foot-pop="instr"]');
    await click(p, '.foot-pop button:has-text("My versions")');
    const caret = p.locator('.vd-caret').first();
    await caret.waitFor();
    await caret.focus();
    await p.keyboard.press('Enter');
    await seen(p, '.vd-code');
    must(await caret.getAttribute('aria-expanded') === 'true', 'the row says that it is open');
    await click(p, '.vd-btn:has-text("Assign")');
    await seen(p, '.as-item');
    must(await count(p, '.as-item') >= PUBLISHED.length, 'the whole library is listed: ' + await count(p, '.as-item'));
    await seen(p, '.as-item.on'); // the ticks come one drawing after the list
    must(await count(p, '.as-item.on') === 1 && (await p.locator('.as-item.on').innerText()).includes(sheet('ch9.1-coord').title), 'the one the class has is ticked in the library, once');
    for (const key of ['hk4-definites', 'ch7.3-relcl']) {
      await p.locator('.as-filter input').fill(key);
      await click(p, '.as-item');
      await seen(p, '.as-item.on');
    }
    await click(p, '.as-save');
    await seen(p, '.as-save:has-text("Saved")');
    const bundle = await p.evaluate(async () => (await (await fetch('/api/collections/versions/records', { headers: { Authorization: JSON.parse(localStorage.getItem('lc2-auth')).token } })).json()).items[0].bundle);
    must(bundle.worksheets.map((w) => w.key).join() === 'ch10-coord,hk4-definites,ch7.3-relcl', 'both are in the version, after the one it had: ' + bundle.worksheets.map((w) => w.key).join());
    must(JSON.stringify(bundle.worksheets[2].content || JSON.parse(bundle.worksheets[2].text)) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(EX, 'ch7.3-relcl.compose.json'), 'utf8'))), 'as the library has it');
  }],

  ['one worksheet edited in two tabs', 'desk', async ({ p, base, context, watch }) => {
    await p.goto(base + '/');
    await p.evaluate(async ({ m, content }) => {
      const j = (u, b, t) => fetch(u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: t } : {}), body: JSON.stringify(b) }).then((r) => r.json());
      await j('/api/compose/register', { email: m, password: 'longpassword1', inviteCode: 'COMPOSE-INVITE-2026' });
      const a = await j('/api/collections/users/auth-with-password', { identity: m, password: 'longpassword1' });
      const v = await j('/api/collections/versions/records', { title: 'Two tabs', bundle: { compose_bundle: 1, title: 'Two tabs', chapters: [], worksheets: [{ key: 'tabs1', title: content.title, content }] } }, a.token);
      localStorage.setItem('lc2-auth', JSON.stringify({ token: a.token, record: a.record }));
      localStorage.setItem('test-version', v.id);
    }, { m: email('tabs'), content: JSON.parse(fs.readFileSync(path.join(EX, 'ch6.1-fa.compose.json'), 'utf8')) });
    const id = await p.evaluate(() => localStorage.getItem('test-version')), q = watch(await context.newPage());
    q.setDefaultTimeout(15000);
    const title = (page) => page.locator('.fe-title-input').first(), save = (page) => click(page, '.fe-save-btn');
    for (const page of [p, q]) { await page.goto(base + '/?edit=' + id); await seen(page, '.fe-page-status.ok:has-text("Saved, live for students")'); }
    await title(p).fill('From the first tab');
    await seen(p, '.fe-page-status:has-text("Changes not saved")');
    await save(p);
    await seen(p, '.fe-page-status.ok');
    await title(q).fill('From the second tab');
    await save(q);
    await seen(q, '.fe-conflict');
    must(await title(q).inputValue() === 'From the second tab', 'the draft is still there');
    await click(q, 'button:has-text("Open the saved one")');
    await until(q, () => document.querySelector('.fe-title-input').value === 'From the first tab');
    await title(q).fill('From the second tab, after looking');
    await save(q);
    await seen(q, '.fe-page-status.ok');
    await title(p).fill('From the first tab again');
    await save(p);
    await seen(p, '.fe-conflict');
    await click(p, 'button:has-text("Save mine over it")');
    await seen(p, '.fe-page-status.ok');
    const now = await p.evaluate(async (v) => (await (await fetch('/api/collections/versions/records/' + v, { headers: { Authorization: JSON.parse(localStorage.getItem('lc2-auth')).token } })).json()).bundle.worksheets.map((w) => w.title), id);
    must(now.join() === 'From the first tab again', 'one worksheet, with the title chosen last: ' + now.join());
    // S137: closed, reloaded and opened again by the editor's plain address, the
    // draft is still that hosted worksheet, and a save goes to the same one
    await p.goto(base + '/?editor=1');
    await seen(p, '.fe-page-kicker:has-text("Two tabs")');
    must(!(await count(p, '.fe-share-btn[aria-haspopup]')), 'a hosted worksheet is not offered for hosting again');
    must(await title(p).inputValue() === 'From the first tab again', 'the draft is the one that was open');
    await title(p).fill('After a reload');
    await save(p);
    await seen(p, '.fe-page-status.ok');
    const after = await p.evaluate(async (v) => (await (await fetch('/api/collections/versions/records/' + v, { headers: { Authorization: JSON.parse(localStorage.getItem('lc2-auth')).token } })).json()).bundle.worksheets.map((w) => w.content.title), id);
    must(after.join() === 'After a reload', 'still one worksheet after a reload: ' + after.join());
    // S207: a copy goes into My worksheets, and Save still goes to the class's worksheet
    await click(p, '.fe-file-btn');
    await click(p, '[role="menuitem"]:has-text("Keep a copy in My worksheets")');
    await seen(p, '.fe-notice:has-text("A copy of")');
    await click(p, '.fe-file-btn');
    p.once('dialog', (d) => d.accept());          // the copy just made has that title
    await click(p, '[role="menuitem"]:has-text("Open in the app")');
    await seen(p, '.colx-title:has-text("After a reload")');
    must(!(await count(p, '.ph-share-btn')), 'the copy is not the class\'s worksheet, and has no code');
    await click(p, '.ed-tab-open');
    await seen(p, '.fe-page-status.ok:has-text("live for students")');
    await title(p).fill('After a copy');
    await save(p);
    await seen(p, '.fe-page-status.ok');
    const copied = await p.evaluate(async (v) => (await (await fetch('/api/collections/versions/records/' + v, { headers: { Authorization: JSON.parse(localStorage.getItem('lc2-auth')).token } })).json()).bundle.worksheets.map((w) => w.content.title), id);
    must(copied.join() === 'After a copy', 'still one worksheet in the class: ' + copied.join());
    // S138: the Share box gives the link with the code first, and the one without an account on asking
    await click(p, '.fe-share-btn');
    await seen(p, '.vd-share .vd-share-url');
    const code = (await p.locator('.vd-share-code-big').innerText()).trim(), link = () => p.locator('.vd-share-url').innerText(), drawn = () => p.locator('.vd-qr').evaluate((c) => c.toDataURL());
    must(/^[A-Z2-9]{6}$/.test(code) && (await link()) === base + '/?code=' + code, 'the link carries the code: ' + (await link()));
    const first = await drawn();
    await click(p, '.vd-share button:has-text("Without an account")');
    await until(p, () => /\/v\/[a-z0-9]+$/.test(document.querySelector('.vd-share-url').innerText));
    must((await drawn()) !== first, 'the QR code is drawn again for the other link');
    await click(p, '.vd-share button:has-text("With an account")');
    must((await link()) === base + '/?code=' + code && (await drawn()) === first, 'and back');
    const box = await p.locator('.vd-share').boundingBox(), close = await p.locator('.vd-share button:has-text("Close")').boundingBox();
    must(close.y + close.height <= box.y + box.height + 1, 'the whole box is in view at a desk');
  }],

  // S175: a family that is held is nowhere to be found, and a visitor who had
  // unlocked it, with one of its worksheets open, comes back to a page that works
  ['a family that is not published', 'desk', async ({ p, base }) => {
    const held = KEYS.filter(isHeld), codes = JSON.parse(fs.readFileSync(path.join(ROOT, 'compose', 'curated-codes.json'), 'utf8')).entries.filter((e) => isHeld(e.key));
    if (!held.length) { must(!codes.length, 'nothing is held'); return; }
    await p.goto(base + '/');
    await seen(p, '.tree-wrap [data-nodeid]');
    for (const k of held) {
      await p.locator('.sb-search input').fill(sheet(k).title);
      await p.waitForTimeout(40);
      must(!(await p.locator('.sb-scroll .sb-ws-row').allInnerTexts()).some((t) => t.includes(sheet(k).title)), 'a search does not find ' + k);
    }
    must(await p.evaluate((ks) => ks.every((k) => !window.COMPOSE_CURATED.some((e) => e.key === k)) && !JSON.stringify(window.COMPOSE_LIBRARY).includes(ks[0]), codes.map((e) => e.key)), 'the page holds none of its codes');
    for (const k of [held[0], held[held.length - 1]]) must(!(await (await p.request.get(base + '/files/worksheets/' + k + '.compose.json')).text()).includes(sheet(k).title), 'its files are not served');
    await p.evaluate((ks) => { localStorage.setItem('lc2-unlocked', JSON.stringify(ks)); }, [codes.find((e) => e.kind === 'family').key, held[0]]);
    await p.goto(base + '/');
    await seen(p, '.tree-wrap [data-nodeid]');
    must(!(await p.locator('.sb-scroll').innerText()).includes(sheet(held[0]).title), 'what was unlocked before is no longer listed');
  }],

  ['the library found by a search', 'desk', async ({ p, base }) => {
    const title = 'Relative Clauses (§7.3.1)', key = KEYS.find((k) => sheet(k).title === title);
    must(!!key, 'the library has "' + title + '"');
    await p.goto(base + '/');
    await seen(p, '.tree-wrap [data-nodeid]');
    const box = p.locator('.sb-search input');
    // S148: a book is found by its authors, and every result is listed
    for (const [q, least] of [['schwarzschild', PUBLISHED.filter((k) => k.startsWith('aps')).length], ['heim', PUBLISHED.filter((k) => /^(hk|vfh)/.test(k)).length]]) {
      await box.fill(q);
      await seen(p, '.sb-kicker:has-text("Library")');
      const n = Number((await p.locator('.sb-scroll .sb-kicker').first().innerText()).replace(/\D/g, ''));
      must(n >= least && n === await count(p, '.sb-scroll .sb-ws-row'), 'a search for "' + q + '" lists all it counts');
      // S181: each with the short name of its book, on the book's colour
      const tags = await p.locator('.sb-scroll .sb-ws-row .bk-tag').allTextContents();
      must(tags.length === n && tags.filter((t) => t === (q === 'heim' ? 'H&K' : 'AP&S')).length >= (q === 'heim' ? PUBLISHED.filter((k) => /^hk/.test(k)).length : least), 'every result says which book it is from: ' + tags.join());
    }
    await box.fill('relative clauses');
    await seen(p, '.sb-kicker:has-text("Library")');
    must((await p.locator('.sb-scroll .sb-ws-row').first().innerText()).includes(title), 'a title that matches comes first');
    must(!(await p.evaluate(() => localStorage.getItem('lc2-unlocked') || '')).includes(CODES[key]), 'finding it does not add it');
    await click(p, '.sb-scroll .sb-ws-row:has-text("' + title + '")');
    await until(p, (c) => (localStorage.getItem('lc2-unlocked') || '').includes(c), CODES[key]);
    await p.locator('.colx-title').filter({ hasText: title }).first().waitFor();
    // it is one of the visitor's own from here on
    await box.fill('relative clauses');
    await seen(p, '.sb-kicker:has-text("1 result")');
    checks++;
    // a book's name finds its worksheets, and the palette has them too
    await box.fill('kratzer');
    await until(p, (n) => document.querySelectorAll('.sb-scroll .sb-ws-row').length === n, PUBLISHED.filter((k) => /^(hk|kratzer)/.test(k)).length);
    await p.keyboard.press('ControlOrMeta+k');
    await p.locator('.pal input').fill('partee');
    await seen(p, '.pal-head:has-text("Library")');
    await p.keyboard.press('Enter');
    await until(p, (c) => c.some((x) => (localStorage.getItem('lc2-unlocked') || '').includes(x)), KEYS.filter((k) => k.startsWith('partee')).map((k) => CODES[k]));
    checks++;
  }],

  ['the library found on a phone', 'phone', async ({ p, base }) => {
    await p.goto(base + '/');
    await seen(p, '.mb-home');
    await p.locator('.mb-search input').fill('barwise');
    await seen(p, '.mb-shelf-name:has-text("library")');
    await fits(p, 'the search of the library');
    must(await p.locator('.mb-shelf[aria-label="Search results"] .mb-wsrow .bk-tag').first().innerText() === 'paper', 'a result says which book it is from');
    await p.locator('.mb-shelf[aria-label="Search results"] .mb-wsrow').first().tap();
    await until(p, (c) => c.some((x) => (localStorage.getItem('lc2-unlocked') || '').includes(x)), KEYS.filter((k) => k.startsWith('barwise')).map((k) => CODES[k]));
    await seen(p, '.mb-sheet-title:has-text("Barwise")');
    // it is on Home from then on
    await p.locator('.mb-back').first().tap();
    await seen(p, '.mb-home .mb-wsrow:has-text("Barwise")');
    checks++;
    // S138: a worksheet's page cannot be dragged off the screen (labels out of sight made the app higher than it)
    await p.locator('.mb-home .mb-wsrow:has-text("Barwise")').tap();
    await seen(p, '.mb-sheet .mb-exrow');
    must(await p.evaluate(() => { const a = document.querySelector('.app'); a.scrollTop = 400; return a.scrollTop; }) === 0, 'the app itself does not scroll under a worksheet');
  }],

  ['a low window, as at 400%', 'low', async ({ p, base }) => {
    await p.goto(base + '/');
    await seen(p, '.mb-home');
    await fits(p, 'the low window');
    const at = (edge) => p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(), stage = document.querySelector('.stage'), app = document.querySelector('.app');
      return { right: r.right, height: r.height, more: stage ? stage.scrollHeight - stage.clientHeight : 0, page: app.scrollHeight - app.clientHeight, high: window.innerHeight }; }, edge);
    const home = await at('.mb-tabbar');
    must(home.right <= 60 && home.height >= home.high - 2 && home.page <= 0, 'the tabs stand down the left edge: ' + JSON.stringify(home));
    await click(p, '.mb-cont');
    await seen(p, '.mb-sheet');
    await click(p, '.mb-go');
    await seen(p, '.fpg-node');
    const was = await at('.mb-dhead');
    must(was.right <= 60 && was.height >= was.high - 2, 'the way back and the reference stand down the left edge: ' + JSON.stringify(was));
    must(was.more > 100 && was.page <= 0, 'the exercise scrolls and the page around it does not: ' + JSON.stringify(was));
    // by keyboard alone: whatever has the focus is in view
    // (the tree above grows by a line as a step lands, so a button may stand a little
    // lower than where the focus found it: enough of it shows to see where the focus is)
    const inView = () => until(p, () => { const r = document.activeElement.getBoundingClientRect(); return document.activeElement !== document.body && Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0) >= 24 && r.left >= -1 && r.right <= window.innerWidth + 1; }).then(() => true, () => false);
    const tabTo = async (name) => { await still(p, '.rule-card'); for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); if (await p.evaluate((n) => document.activeElement.tagName === 'BUTTON' && (document.activeElement.innerText || '').includes(n), name)) { must(await inView(), name + ' has the focus out of view: ' + await p.evaluate(() => JSON.stringify(document.activeElement.getBoundingClientRect()))); return; } } throw new Error('Tab does not reach ' + name); };
    for (const next of ['VP', 'S']) { await tabTo('Non-branching'); await p.keyboard.press('Enter'); await until(p, (l) => document.querySelector('.fpg-node').innerText.trim() === l, next); }
    await tabTo('Function Application');
    await p.keyboard.press('Enter');
    await until(p, () => document.activeElement.tagName === 'INPUT');
    // (the field itself lies under the answer as it is drawn, so its height is what is looked at)
    must(await until(p, () => { const r = document.activeElement.getBoundingClientRect(); return r.top >= -1 && r.bottom <= window.innerHeight + 1; }).then(() => true, () => false), 'the answer has the focus in view');
    await p.keyboard.type('run(f)');
    await p.keyboard.press('Enter');
    await isSolved(p);
    // S151: a card is no larger than the window, scrolls inside itself, and its ✕ stays in reach
    await p.locator('.ft-tree button.node-box[data-lkbox]').first().focus();
    await p.keyboard.press('i');
    await seen(p, '.lcard.is-kept');
    const cardAt = () => p.evaluate(() => { const c = document.querySelector('.lcard'), r = c.getBoundingClientRect(), x = c.querySelector('.lcard-x').getBoundingClientRect();
      return { whole: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1, more: c.scrollHeight - c.clientHeight, x: x.top >= r.top - 1 && x.bottom <= r.bottom + 1 }; });
    const open = await cardAt();
    must(open.whole, 'a card is whole in the low window: ' + JSON.stringify(open));
    await p.evaluate(() => { const c = document.querySelector('.lcard'); c.scrollTop = c.scrollHeight; c.dispatchEvent(new Event('scroll', { bubbles: true })); });
    must(await count(p, '.lcard') === 1 && (await cardAt()).x, 'the card scrolls inside itself and its ✕ stays in reach');
    await fits(p, 'a card in the low window');
    await p.keyboard.press('Escape');
    await until(p, () => !document.querySelector('.lcard'));
    // the way back is there, and the worksheet's page scrolls to its last row
    await click(p, '.mb-dhead .mb-back');
    await seen(p, '.mb-sheet');
    const last = p.locator('.mb-sheet .mb-row:has-text("Reset all derivations")');
    await last.scrollIntoViewIfNeeded();
    const foot = await last.boundingBox();
    must(foot.y >= 0 && foot.y + foot.height <= 226, 'Reset all derivations can be scrolled to: ' + JSON.stringify(foot));
    await fits(p, 'a worksheet in the low window');
    // and the unlock box is no higher than the window
    await click(p, '.mb-back');
    await seen(p, '.mb-home');
    await p.locator('.mb-unlock-btn').scrollIntoViewIfNeeded();
    await click(p, '.mb-unlock-btn');
    const ul = await still(p, '.ul-dialog');
    must(ul.y >= -1 && ul.y + ul.height <= 226, 'the unlock box is in the window: ' + JSON.stringify(ul));
  }],

  // S189: the privacy notice, read inside the app; and what leaves the site carries its fonts
  ['the privacy page, and files that ask nothing of Google', 'desk', async ({ p, base }) => {
    const away = [];
    p.context().on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(base)) away.push(r.url()); });
    await p.goto(base + '/');
    await click(p, '[data-foot-pop="help"]');
    await click(p, '.foot-pop button:has-text("Privacy")');
    await seen(p, '.doc-embed h1:has-text("Privacy")');
    must((await p.locator('.doc-embed a[href^="mailto:"]').count()) > 0, 'the page in the app says whom to write to');

    const page = await p.evaluate(() => window.buildReadingHtml('# A note\n\nSome *text* and `code`.', 'A note'));
    must(!/googleapis|gstatic/.test(page), 'an exported page names no Google address');
    must((page.match(/url\(data:font\/woff2/g) || []).length === 8, 'it carries its eight faces: ' + (page.match(/url\(data:font\/woff2/g) || []).length);
    const q = await p.context().newPage();
    const drawn = async (what) => {
      await q.evaluate(() => document.fonts.ready);
      const got = await q.evaluate(async () => (await document.fonts.load('400 16px Spectral', 'note')).length > 0 && (await document.fonts.load('400 16px "IBM Plex Mono"', 'code')).length > 0);
      must(got, what + ' has its own Spectral and Plex Mono');
    };
    await q.setContent(page);
    await drawn('the exported page');

    // the builds that run from a double-click, if they have been made
    const build = path.join(ROOT, 'dist', 'COMPOSE-student.html');
    if (fs.existsSync(build)) {
      await q.goto('file://' + build);
      await seen(q, '.ex-tree, .tree-wrap, svg');
      await drawn('the offline file');
    }
    await q.close();
    must(!away.length, 'something asked another site: ' + away.join(', '));
  }],

  ['the pages beside the app', 'desk', async ({ p, base }) => {
    for (const page of ['/help/', '/help/guides/', '/guide/', '/about/', '/files/', '/accessibility/', '/privacy/']) {
      const r = await p.goto(base + page);
      must(r.ok() && (await p.locator('h1').count()) === 1, page + ' opens');
      const broken = await p.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.decode().then(() => 0, () => i.src); })).then((l) => l.filter(Boolean)));
      must(!broken.length, page + ' has pictures that do not load: ' + broken.join(', '));
    }
  }],

  ['feedback sent on a phone', 'phone', async ({ p, base }) => {
    await p.goto(base + '/feedback/');
    await seen(p, '.fbk-dialog');
    await fits(p, 'the feedback form');
    await p.locator('.fbk-text').fill('Sent by the browser suite');
    await click(p, '.fbk-dialog .ul-submit');
    await seen(p, '.fbk-dialog .ul-msg.ok');
    await click(p, '.fbk-dialog .ul-submit');
    // S145: and from the Menu, for a request
    await p.locator('.mb-tab:has-text("Menu")').tap();
    await p.locator('button:has-text("Feedback and requests")').tap();
    await p.locator('.fbk-kind:has-text("A feature request")').tap();
    await seen(p, '.fbk-kind.on:has-text("A feature request")');
    await fits(p, 'the form for a request');
    await p.locator('.fbk-text').fill('A request from the browser suite');
    await click(p, '.fbk-dialog .ul-submit');
    await seen(p, '.fbk-dialog .ul-msg.ok');
  }],

  // S153: the rule buttons stand off the edge of the screen, over the arrows between nodes
  ['the rule buttons on a phone', 'phone', async ({ p, base, browser, watch }) => {
    const look = async (q, name, height) => {
      await openSheet(q, base, 'ch7.4-objraise');
      await seen(q, '.mb-sheet .mb-exrow');
      await intoFirst(q);
      await seen(q, '.rule-chooser .rule-card');
      const low = (s) => q.evaluate((x) => Math.max(...Array.from(document.querySelectorAll(x)).map((e) => e.getBoundingClientRect().bottom)), s);
      const high = (s) => q.evaluate((x) => Math.min(...Array.from(document.querySelectorAll(x)).map((e) => e.getBoundingClientRect().top)), s);
      must(await low('.rule-chooser .rule-card') <= await high('.focus-pager'), name + ': the arrows are under the rule buttons');
      must(height - await low('.rule-chooser .rule-card') >= 60, name + ': the rule buttons are 60px or more from the edge, they end at ' + Math.round(await low('.rule-chooser .rule-card')) + ' of ' + height);
      must(await low('.focus-pager') <= height, name + ': the arrows are on the screen');
      await q.locator(card('Function')).tap();
      await seen(q, '.rule-card.rejected');
      must(await low('.rule-card.rejected') <= await high('.focus-pager'), name + ': so is a rule that was refused');
    };
    await look(p, 'a phone', SIZES.phone.height);
    const c = await browser.newContext({ viewport: { width: 375, height: 553 }, hasTouch: true }), q = watch(await c.newPage());
    await look(q, 'a small phone', 553);
    await c.close();
  }],

  // S145: the owner reads it, says what becomes of it, and takes that back
  ['feedback received', 'phone', async ({ p, base, browser, watch }) => {
    const j = (u, b, t, method) => fetch(base + u, { method: method || 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: t } : {}), body: JSON.stringify(b) }).then((r) => r.json());
    const m = email('owner'), said = 'For the owner ' + m;
    await j('/api/compose/register', { email: m, password: 'longpassword1', inviteCode: 'COMPOSE-INVITE-2026' });
    // signing in is held to eight a minute, and the journeys before this one signed in too
    const signIn = async (who, b) => { for (let i = 0; i < 14; i++) { const got = await j('/api/collections/' + who + '/auth-with-password', b); if (got.token) return got; await new Promise((ok) => setTimeout(ok, 5000)); } throw new Error('could not sign in'); };
    const a = await signIn('users', { identity: m, password: 'longpassword1' });
    await j('/api/compose/feedback', { kind: 'idea', message: said + '\nand a second line', email: 'reader@example.com', context: { sheet: 'A worksheet', layout: 'phone' } });
    const enter = async (q) => { await q.goto(base + '/'); await q.evaluate((x) => localStorage.setItem('lc2-auth', JSON.stringify(x)), { token: a.token, record: a.record }); };
    await enter(p);
    await p.goto(base + '/?received=1');
    await seen(p, '.pg-sub:has-text("for the account that runs COMPOSE")');
    must(!(await count(p, '.fbr')), 'an instructor without the mark reads nothing');
    const admin = await signIn('_superusers', ADMIN);
    a.record = await j('/api/collections/users/records/' + a.record.id, { feedback_admin: true }, admin.token, 'PATCH');
    await enter(p);
    await p.goto(base + '/');
    await p.locator('.mb-tab:has-text("Menu")').tap();
    await seen(p, '.mb-row:has-text("Feedback received"):has-text("new")');
    await p.locator('.mb-row:has-text("Feedback received")').tap();
    const mine = '.fbr:has-text("' + said + '")';
    await seen(p, mine);
    await fits(p, 'the feedback received');
    must(/^mailto:reader@example\.com\?subject=.*and%20a%20second%20line/.test(await p.locator(mine + ' a:has-text("Reply")').getAttribute('href')), 'Reply opens the mail program with the message quoted');
    await p.locator(mine + ' button:has-text("Add a note")').tap();
    await p.locator(mine + ' textarea').fill('for the spring');
    await p.locator(mine + ' button:has-text("Save note")').tap();
    await seen(p, mine + ' .fbr-note:has-text("for the spring")');
    await p.locator(mine + ' .seg-mini-btn:has-text("Planned")').tap();
    await seen(p, '.fbr-moved:has-text("Moved to Planned")');
    must(!(await count(p, mine)), 'it has left the new ones');
    await p.locator('.fbr-moved button').tap();
    await seen(p, mine);
    await p.locator(mine + ' .seg-mini-btn:has-text("Done")').tap();
    await seen(p, '.fbr-moved:has-text("Moved to Done")');
    // on a computer it stands in the sidebar, and is where it was put
    const c = await browser.newContext({ viewport: SIZES.desk }), q = watch(await c.newPage());
    await enter(q);
    await q.goto(base + '/');
    await click(q, '.sb-nav-row:has-text("Feedback received")');
    await click(q, '.fbr-filters .seg-mini-btn:has-text("Done")');
    await seen(q, mine + ' .fbr-note:has-text("for the spring")');
    await c.close();
  }],

  // S205
  ['an address with capitals, and a server that is away', 'desk', async ({ p, base }) => {
    const who = email('Anna.Murphy').replace('example', 'Example');
    const form = async (go) => { await p.goto(base + '/'); await click(p, '.sb-acct'); await click(p, '.sb-signin-btn:has-text("' + go + '")'); await p.locator('.si-input[type=email]').fill(who); await p.locator('.si-input[type=password]').fill('longpassword1'); await click(p, '.si-submit'); };
    const signedIn = () => until(p, () => !!JSON.parse(localStorage.getItem('lc2-auth') || '{}').token);
    await form('Create an account'); await signedIn();
    await p.evaluate(() => localStorage.removeItem('lc2-auth'));
    await p.route('**/api/collections/users/auth-with-password', (r) => r.fulfill({ status: 502, body: '' }));
    await form('Sign in');
    await seen(p, '.si-err:has-text("not answering at the moment")');
    await p.unroute('**/api/collections/users/auth-with-password');
    await click(p, '.si-submit'); await signedIn();
    checks++;
  }, { expects: /status of 502/ }],
  // S208
  ['progress that cannot reach the account', 'desk', async ({ p, base }) => {
    const c = await tickClass(base), records = '**/api/collections/progress/records**';
    const away = () => p.route(records, (r) => r.fulfill({ status: 503, body: '' }));
    const back = async () => { await p.unroute(records); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await seen(p, '.sb-acct-sub:has-text("signed in")'); checks++; };
    // away as the page opens
    await c.enter(p); await away(); await p.goto(base + '/');
    await seen(p, '.net-notice:has-text("has not reached your account")');
    await seen(p, '.sb-acct-sub:has-text("not saved to the account yet")');
    await back();
    // away with something to send: it goes once the server is there
    await away();
    await p.evaluate(() => localStorage.setItem('build-hosted-root:lc2-progress', JSON.stringify({ 'suite/one/g0': true })));
    await p.reload();
    await seen(p, '.sb-acct-sub:has-text("not saved to the account yet")');
    must(!(await c.onServer('suite/one/g0')), 'the account does not have it yet');
    await back();
    await c.reaches(true, 'suite/one/g0');
  }, { expects: /status of 503/ }],
  // S208
  ['an address that is not there', 'desk', async ({ p, base }) => {
    const r = await p.goto(base + '/no/such/page');
    if (r.status() !== 404) throw new Error('status ' + r.status());
    await seen(p, 'main:has-text("There is no page at this address")');
    await click(p, 'a:has-text("COMPOSE")');
    await seen(p, '.tree-wrap [data-nodeid]');
    // a script that came into the page by other means does not run
    const ran = await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__ran = 1'; document.head.appendChild(s); return window.__ran; });
    if (ran) throw new Error('a script that is not of the build ran');
    checks++;
  }, { expects: /status of 404|Content.Security.Policy|Refused to execute|script-src/i }],
  ['the app without a connection', 'desk', async ({ p, base, context }) => {
    await p.goto(base + '/?code=' + CODES['ch6.1-fa']);
    await seen(p, '.colx-title:has-text("Function Application")');
    // one visit is enough, as the guide says
    await until(p, async (k) => !!(await caches.match('/')) && !!(await caches.match('/files/worksheets/' + k + '.compose.json')), 'ch6.1-fa');
    await context.setOffline(true);
    await p.goto(base + '/');
    await seen(p, '.colx-title:has-text("Function Application")');
    await seen(p, '.tree-wrap [data-nodeid]');
    // S205: the site's own fonts, and a word on a worksheet that is not here
    await until(p, () => Array.from(document.fonts).some((f) => /Spectral/.test(f.family) && f.status === 'loaded'));
    await p.locator('.sidebar input').first().fill('Tensed Modals');
    await click(p, '.sidebar button:has-text("Tensed Modals")');
    await seen(p, '.net-notice:has-text("“Tensed Modals (§13.1)” did not arrive")');
    await context.setOffline(false);
    await click(p, '.sidebar button:has-text("Tensed Modals")');
    await seen(p, '.colx-title:has-text("Tensed Modals")');
    checks++;
  }, { engines: ['chromium'], offline: true, expects: /ERR_INTERNET_DISCONNECTED|Failed to load resource/ }],

  // S219: what the worker fetches is asked of the server again, so that a page or a worksheet
  // that has changed there is not answered from the browser's own store. A file as old as
  // this one counts as fresh for weeks where nothing says otherwise.
  ['a worksheet that has changed on the server', 'desk', async ({ p, base }) => {
    const file = path.join(SERVER, 'pb_public', 'files', 'worksheets', 'zz-s219.compose.json'), ago = (days) => new Date(Date.now() - days * 864e5);
    const put = (text, days) => { fs.writeFileSync(file, text); fs.utimesSync(file, ago(days), ago(days)); };
    try {
      put('{"was":1}', 400);
      await p.goto(base + '/');
      await seen(p, '.tree-wrap [data-nodeid]');
      await until(p, () => !!navigator.serviceWorker.controller);
      const read = () => p.evaluate(() => fetch('/files/worksheets/zz-s219.compose.json').then((r) => r.text()));
      must(await read() === '{"was":1}', 'the file is read');
      put('{"now":2}', 300);
      must(await read() === '{"now":2}', 'the file as it is now is read, where the browser had kept the one before');
    } finally { fs.rmSync(file, { force: true }); }
  }, { engines: ['chromium'], offline: true }],

  // S220: as the server restarts, Caddy answers 502 for it. The app opens from its copy, and
  // what has no copy is answered as it was
  ['the app while the server restarts', 'desk', async ({ p, base }) => {
    let away = false;
    const front = http.createServer((q, r) => {
      if (away) { r.writeHead(502); r.end(); return; }
      const on = http.request(base + q.url, { method: q.method, headers: q.headers }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); });
      on.on('error', () => { r.writeHead(502); r.end(); }); q.pipe(on);
    });
    await new Promise((done) => front.listen(0, '127.0.0.1', done));
    const site = 'http://localhost:' + front.address().port;
    try {
      await p.goto(site + '/?code=' + CODES['ch6.1-fa']);
      await seen(p, '.colx-title:has-text("Function Application")');
      await until(p, async (k) => !!(await caches.match('/')) && !!(await caches.match('/files/worksheets/' + k + '.compose.json')), 'ch6.1-fa');
      await p.waitForLoadState('networkidle'); // Firefox reports a copy that leaving the page cuts off
      away = true;
      await p.goto(site + '/');
      await seen(p, '.colx-title:has-text("Function Application")');
      await seen(p, '.tree-wrap [data-nodeid]');
      must(await p.evaluate(() => fetch('/files/worksheets/ch6.2-quant.compose.json').then((r) => r.status)) === 502, 'a worksheet with no copy is answered as the server left it');
      away = false;
      must(await p.evaluate(() => fetch('/files/worksheets/ch6.2-quant.compose.json').then((r) => r.status)) === 200, 'and comes once the server is back');
    } finally { front.closeAllConnections(); front.close(); }
  }, { offline: true, expects: /502|Failed to load resource/ }],

  // S219: a chapter's code is no file to ask for, and the worksheet it opens is kept
  ['a chapter opened by its link, kept for a visit without a connection', 'desk', async ({ p, base, context }) => {
    await p.goto(base + '/?code=' + CODES['cc/ch6']);
    await seen(p, '.colx-title:has-text("Function Application")');
    await until(p, async (k) => !!(await caches.match('/')) && !!(await caches.match('/files/worksheets/' + k + '.compose.json')), 'ch6.1-fa');
    await context.setOffline(true);
    await p.goto(base + '/');
    await seen(p, '.tree-wrap [data-nodeid]');
    await context.setOffline(false);
    checks++;
  }, { engines: ['chromium'], offline: true, expects: /ERR_INTERNET_DISCONNECTED|Failed to load resource/ }],

  ['the worksheet editor', 'desk', async ({ p, base }) => {
    await p.goto(base + '/?editor=1');
    const entry = async (i, word, meaning) => { await p.locator('input[placeholder^="e.g. runs"]').nth(i).fill(word); await p.locator('input[placeholder^="e.g. Lx"]').nth(i).fill(meaning); };
    await p.locator('input[placeholder^="e.g. runs"]').first().waitFor();
    await entry(0, 'Frodo', 'f');
    await click(p, 'button:has-text("Add entry")');
    await entry(1, 'runs', 'Lx.run(x)');
    await p.locator('.fe-tree-input').first().fill('[.S [.DP Frodo ] [.VP runs ] ]');
    await seen(p, '.fe-tree-ok');
    await click(p, '.fe-test-btn:not([disabled])');
    await seen(p, '.tree-wrap [data-nodeid]');
  }],
  // S206: a long worksheet, folded; Test and back; a derivation moved; an exercise removed
  ...['desk', 'phone'].map((size) => ['the exercises of a long worksheet in the editor, on a ' + size, size, async ({ p, base }) => {
    await p.goto(base + '/?editor=1');
    await click(p, '.fe-file-btn');
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), click(p, '[role="menuitem"]:has-text("Import")')]);
    await chooser.setFiles(path.join(ROOT, 'compose', 'exercises', 'ch6.2-quant.compose.json'));
    await seen(p, '.fe-tree-item.is-folded:has-text("Everything is beautiful.")');
    const n = await count(p, '.fe-tree-item'), row = (k) => '.fe-tree-item >> nth=' + k, box = '.fe-ex-panel';
    must(n > 10 && await count(p, '.fe-tree-item.is-folded') === n && await count(p, '.is-folded .fe-stands.good') === n, 'each derivation is a line, and nothing is to be put right');
    // opened, spoilt and folded: the line says what is wrong
    const text = await (async () => { await click(p, row(n - 3) + ' >> .fe-fold'); return p.locator('.fe-tree-input').inputValue(); })();
    await p.locator('.fe-tree-input').fill(text.replace(/\]\s*$/, '[.X zorks ] ]'));
    await click(p, row(n - 3) + ' >> .fe-fold');
    await seen(p, '.is-folded .fe-stands.bad');
    await seen(p, '.is-folded .fe-msg.error');
    await click(p, row(n - 3) + ' >> .fe-fold');
    await p.locator('.fe-tree-input').fill(text);
    // Test, and back to the same place
    await p.locator(row(n - 3) + ' >> .fe-test-btn').scrollIntoViewIfNeeded();
    // where the column stood at the press itself, which may scroll it first
    await p.evaluate((q) => document.addEventListener('click', () => { window.stood = document.querySelector(q).scrollTop; }, { capture: true, once: true }), box);
    await click(p, row(n - 3) + ' >> .fe-test-btn');
    await seen(p, '.deriv-bar, .tree-wrap [data-nodeid]');
    const stood = await p.evaluate(() => window.stood);
    must(stood > 100, 'the column was scrolled: ' + stood);
    await p.locator('.fe-tree-item').first().waitFor({ state: 'detached' });
    await click(p, size === 'phone' ? 'button:has-text("Editor")' : 'button:has-text("Back to the editor")');
    await seen(p, '.fe-tree-item');
    await until(p, ([q, top]) => Math.abs(document.querySelector(q).scrollTop - top) < 3, [box, stood]);
    must(await count(p, '.fe-tree-item:not(.is-folded)') === 1 && await p.evaluate(() => document.activeElement.classList.contains('fe-test-btn')), 'with the same one open, at its Test');
    await click(p, '.fe-fold-all');
    must(await count(p, '.fe-tree-item.is-folded') === n, 'Fold all folds them');
    // the keyboard moves one from the end of an exercise into the next, and back
    const names = (g) => p.locator('.fe-group >> nth=' + g + ' >> .fe-fold-name').allInnerTexts(), a = await names(0), b = await names(1);
    const down = p.locator('.fe-group >> nth=0 >> .fe-tree-item >> nth=' + (a.length - 1) + ' >> .fe-move-down');
    must(/^Move to the start of “B\./.test(await down.getAttribute('aria-label')), 'the arrow says where it leads');
    await down.focus(); await p.keyboard.press('Enter');
    await until(p, (k) => document.querySelectorAll('.fe-group')[0].querySelectorAll('.fe-tree-item').length === k, a.length - 1);
    must(JSON.stringify(await names(1)) === JSON.stringify([a[a.length - 1]].concat(b)), 'it is the first of the next exercise');
    must(await p.evaluate(() => document.activeElement.classList.contains('fe-move-down')), 'and the arrow has the keyboard still');
    await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Enter');
    await until(p, (k) => document.querySelectorAll('.fe-group')[0].querySelectorAll('.fe-tree-item').length === k, a.length);
    must(JSON.stringify(await names(0)) === JSON.stringify(a), 'and back');
    // an exercise removed is said, and can be put back there
    await click(p, 'button[aria-label="Remove exercise"] >> nth=1');
    await seen(p, '.fe-notice:has-text("and its ' + b.length + ' derivations were removed.")');
    must(await count(p, '.fe-tree-item') === n - b.length, 'it is gone');
    await until(p, () => document.activeElement.textContent === 'Undo');
    await click(p, '.fe-notice button:has-text("Undo")');
    await until(p, (k) => document.querySelectorAll('.fe-tree-item').length === k, n);
    must(JSON.stringify(await names(1)) === JSON.stringify(b) && !(await count(p, '.fe-notice')), 'and it is where it was');
    // a new derivation is open
    await click(p, '.fe-add-tree-btn >> nth=0');
    await seen(p, '.fe-tree-item:not(.is-folded) .fe-tree-input');
  }]),
  ...['desk', 'phone'].map((size) => ['entries from another worksheet, on a ' + size, size, async ({ p, base }) => {
    const tab = (name) => (size === 'phone' ? click(p, '#fe-tab-' + name) : null);
    await p.goto(base + '/?editor=1');
    await tab('exercises');
    await p.locator('.fe-tree-input').first().fill('[.S [.DP [.D every ] [.NP hobbit ] ] [.VP zorks ] ]');
    await tab('lexicon');
    await click(p, 'button:has-text("From a worksheet")');
    // one of the library, fetched when it is chosen
    await p.locator('.fe-bring select').selectOption('ch6.2-quant');
    await seen(p, '.fe-bring-row');
    must(await p.locator('.fe-bring-row.on').count() > 0 && await p.locator('.fe-bring-row.on:not(:has-text("needed"))').count() === 0, 'the entries the trees need are chosen, and no others');
    await until(p, () => { const b = document.querySelector('.fe-bring'), r = b.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight + 1; });
    await click(p, '.fe-bring-foot .btn-primary');
    await p.locator('.fe-bring').waitFor({ state: 'detached' });
    const words = await p.locator('.fe-lex-word').evaluateAll((els) => els.map((e) => e.value).join(' '));
    must(/every/.test(words) && !(await p.locator('.fe-lex-row.err').count()), 'they are in the lexicon, and each is read: ' + words);
    // the word that is in no lexicon is what the check finds, and it leads there
    await click(p, '.fe-check-btn');
    await seen(p, '.fe-check-list li:has-text("zorks")');
    await click(p, '.fe-check-list li:has-text("zorks") .fe-check-where');
    must(await p.evaluate(() => document.activeElement.classList.contains('fe-tree-input')), 'a finding leads to its tree');
    // put right by its button, and then by a title and an entry: nothing is left
    await click(p, '.fe-check-list li:has-text("zorks") .fe-msg-fix:has-text("Add it")');
    await p.locator('.fe-lex-row', { has: p.locator('input[value="zorks"]') }).locator('.fe-lex-den').fill('Lx.zork(x)');
    await p.locator('.fe-title-input').fill('Hobbits');
    await seen(p, '.fe-check-head:has-text("Nothing to put right")');
    await tab('exercises');
    await seen(p, '.fe-tree-ok');
  }]),
  // S210: a file or a class is somebody else's. Whatever is written in a worksheet is text
  // wherever the app shows it, the notes included
  ...['desk', 'phone'].map((size) => ['a worksheet with markup in every field, on a ' + size, size, async ({ p, base }) => {
    const P = '<u>hit</u>', phone = size === 'phone';
    const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'compose', 'exercises', 'ch6.2-quant.compose.json'), 'utf8'));
    const put = (x, k) => (typeof x === 'string' ? (['tree', 'denotation', 'type', 'id', 'idiom', 'notation'].includes(k) ? x : x + ' ' + P) : Array.isArray(x) ? x.map((y) => put(y, k)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([a, v]) => [a, a === 'domain' || a === 'rules' ? v : put(v, a)])) : x);
    const w = put(src);
    w.title = 'AA ' + P;
    w.lexicon = src.lexicon.map((e, i) => ({ ...put(e), words: e.words, ...(i ? {} : { denotation: P }), display: P, gloss: P, note: P })).concat([{ words: [P, 'zz'], denotation: 'Lx.' + P }, { words: ['yy'], denotation: 'f' }, { words: [P + '1'], denotation: 'g' }]);
    w.exercises = [{ id: 'q', title: P, instructions: P, items: [
      { id: 'q1', sentence: P, tree: '[.S [.DP ' + P + '1 ] [.VP sleeps ] ]', targets: [P + ': sleep(g)', P + ' two: sleep(n)'], hints: ['h ' + P, '`' + P + '`'], note: P },
      { id: 'q2', sentence: P, tree: '[.' + P + ' [.DP ' + P + ' ] [.VP zz ] ]', targets: [P + ': ' + P], hints: [P], note: P }] }].concat(w.exercises);
    w.reading = { markdown: ['# T ' + P, '## 1 ' + P, 'text ' + P + ' **b ' + P + '** *i ' + P + '* $' + P + '$ `' + P + '` \\emph{' + P + '} \\footnote{n ' + P + '} [l ' + P + '](javascript:void(0)) \\href{javascript:void(0)}{' + P + '} \\href{#q.q1"><u>hit</u>}{x}', '- li ' + P, '\\ex ' + P + '\n\\xe', '\\begin{derivation}\n[[' + P + ']] = ' + P + ' : ' + P + '\n\\end{derivation}', '[.S [.DP ' + P + ' ] [.VP ' + P + ' ] ]', '| a | ' + P + ' |\n|---|---|\n| ' + P + ' | b |', '> ' + P, '```\n' + P + '\n```', '$$' + P + '$$'].join('\n\n') };
    let looked = 0;
    const text = async (at) => { await p.waitForTimeout(150); looked++; const hit = await p.evaluate(() => Array.from(document.querySelectorAll('u, a[href^="javascript"]')).map((e) => e.parentElement.outerHTML.slice(0, 160))); must(!hit.length, at + ': ' + hit[0]); };
    await p.goto(base + '/?editor=1');
    await click(p, '.fe-file-btn');
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), click(p, '[role="menuitem"]:has-text("Import")')]);
    await chooser.setFiles({ name: 'w.compose.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(w)) });
    await seen(p, '.fe-tree-item'); await text('the editor');
    await click(p, '.fe-fold-all'); await text('its derivations');
    await click(p, '.fe-check-btn'); await seen(p, '.fe-check-list li'); await text('its check');
    await click(p, '.fe-file-btn'); await click(p, '[role="menuitem"]:has-text("Open in the app")');
    if (phone) { await seen(p, ':text("' + P + '")'); await text('the worksheet on a phone'); await click(p, '.mb-exs .mb-exrow'); }
    await seen(p, phone ? '.deriv-bar' : '.tree-wrap [data-nodeid]'); await text('an exercise');
    for (let i = 0; i < 2; i++) { await click(p, 'button:has-text("Hint")'); await text('hint ' + (i + 1)); }
    await click(p, phone ? '.deriv-bar button:has-text("ruth")' : 'button:has-text("Truth conditions")'); await text('the truth conditions'); if (phone) await p.keyboard.press('Escape');
    if (phone) await click(p, '.mb-top-btn:has-text("Reference")');
    for (const t of ['Lexicon', 'Rules', 'Notes']) { await click(p, (phone ? '.mb-ref-tab' : '.rp-tab') + ':has-text("' + t + '")'); if (t === 'Notes') await seen(p, '.ld-doc'); await text('the tab ' + t); }
    must((await p.locator('.ld-doc').first().innerText()).split(P).length > 8, 'the notes show it as it was written');
    if (!phone) {
      await p.keyboard.press('Escape'); await click(p, '.sb-row:has-text("Settings"), .cog-btn'); await text('Settings'); await p.keyboard.press('Escape');
      await p.locator('.tree-wrap [data-nodeid]').last().hover(); await p.waitForTimeout(900); await text('a card');
      await p.locator('.colx-title, .colx button').filter({ hasText: P }).nth(1).click().catch(() => {}); await text('the next exercise');
    }
    must(looked > 9, 'and all of it was looked at');
  }]),
  // S218: the rule EFA is held with the notes it is from. The editor does not offer it,
  // and a worksheet that has it on keeps it, composes by it and says what it does
  ['a rule that is held, in the editor', 'desk', async ({ p, base }) => {
    const offered = !isHeld('vfh'), efa = '.fe-rule-row:has-text("Extensionalizing")';
    await p.goto(base + '/?editor=1');
    await click(p, '.fe-rules-change'); await seen(p, '.fe-rule-row:has-text("Intensional Function Application")');
    must((await count(p, efa) > 0) === offered, 'the switch is there only if the notes are published');
    await click(p, '.fe-rules-change');
    await click(p, '.fe-file-btn');
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), click(p, '[role="menuitem"]:has-text("Import")')]);
    await chooser.setFiles(path.join(ROOT, 'compose', 'exercises', 'vfh4.2-raised-subjects.compose.json'));
    await seen(p, '.fe-rules-on:has-text("IFA")');
    must(/EFA/.test(await p.locator('.fe-rules-on').innerText()) === offered, 'nor is it in the line of the rules');
    await p.locator('.fe-title-input').fill('Raised subjects, changed');
    await click(p, '.fe-file-btn');
    const [file] = await Promise.all([p.waitForEvent('download'), click(p, '[role="menuitem"]:has-text("Download as .json")')]);
    const kept = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
    must(kept.title === 'Raised subjects, changed' && kept.rules.composition.extensionalizingFunctionApplication === true, 'the file keeps the rule');
    await click(p, '.fe-check-btn'); await seen(p, '.fe-check[aria-busy="false"]'); must(!(await count(p, '.fe-check-list li')), 'and the check finds nothing in it');
  }],
  // S210: a link that carries a worksheet, one with markup in it, and one that cannot be read
  ...['desk', 'phone'].map((size) => ['a worksheet in a link, on a ' + size, size, async ({ p, base }) => {
    const link = (j) => base + '/?editor=1#ws=' + Buffer.from(JSON.stringify(j)).toString('base64url');
    const j = { title: 'From a link', domain: { constants: { e: 'f' }, variables: { e: 'x' } }, lexicon: [{ words: ['Frodo'], denotation: 'f' }, { words: ['runs'], denotation: 'Lx.run(x)' }], rules: { composition: { functionApplication: true, nonBranchingNodes: true } }, exercises: [{ title: 'Yours', items: [{ sentence: 'Frodo runs', tree: '[.S [.DP Frodo ] [.VP runs ] ]' }] }] };
    const title = () => p.locator('.fe-title-input').inputValue();
    await p.goto(link(j));
    await seen(p, '.fe-tree-ok:has-text("run(f)")');
    must(await title() === 'From a link' && !(await p.evaluate(() => location.hash + location.search)), 'the worksheet is a draft, and the address is clean');
    await p.locator('.fe-title-input').fill('Mine now');
    // another link does not throw the changed draft away
    const bad = '<img src=x onerror="window.hit=1">';
    await p.goto(base + '/about/');
    await p.goto(link({ ...j, title: bad, lexicon: [{ words: ['Frodo', bad], denotation: bad }, { words: [bad], denotation: 'L' + bad + '.f' }], exercises: [{ title: bad, items: [{ sentence: bad, tree: '[.' + bad + ' [.DP Frodo ] ' + bad + ' ]' }] }] }));
    await seen(p, '.fe-notice:has-text("Mine now")');
    if (size === 'phone') await click(p, '#fe-tab-lexicon');
    await click(p, '.fe-check-btn');
    await seen(p, '.fe-check-list li');
    must(!(await p.evaluate(() => window.hit || document.querySelector('.fe-page img[src="x"], .fe-modal img[src="x"]'))), 'markup in a link stays text');
    // and in the tree a student would get from it
    const one = '<u>hit</u>';
    await p.goto(base + '/about/');
    await p.goto(link({ ...j, lexicon: [{ words: [one], denotation: 'f' }, j.lexicon[1]], exercises: [{ title: one, items: [{ sentence: one, tree: '[.' + one + ' [.DP ' + one + ' ] [.VP runs ] ]' }] }] }));
    await seen(p, '.fe-tree-ok:has-text("run(f)")');
    await click(p, '.fe-test-btn:not([disabled])');
    await seen(p, '.deriv-bar, .tree-wrap [data-nodeid]');
    must(!(await p.evaluate(() => window.hit || document.querySelector('.app u'))), 'there too');
    await p.goto(base + '/about/');
    await p.goto(base + '/?editor=1#ws=nonsense');
    await seen(p, ':text("could not be read, so the editor has opened without it")');
  }]),
  // S209: a worksheet begun from the example, from a copy and field by field with Enter; ⌘S
  ...['desk', 'phone'].map((size) => ['a new worksheet in the editor, on a ' + size, size, async ({ p, base }) => {
    const phone = size === 'phone', tab = (name) => (phone ? click(p, '#fe-tab-' + name) : null);
    const has = (sel) => p.evaluate((q) => document.activeElement.matches(q), sel), titled = () => p.locator('.fe-title-input').inputValue();
    const fits = () => p.evaluate(() => Array.from(document.querySelectorAll('.fe-start > *, .fe-bring, .fe-copy-row')).every((e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 1; }));
    await p.goto(base + '/?editor=1');
    await seen(p, '.fe-start');
    must(await fits(), 'the ways to start fit');
    if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'start-' + size + '.png') });
    // nothing to save: the key says so, and the browser's own box stays shut
    must(await p.evaluate(() => !document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true, bubbles: true }))), 'the editor takes ⌘S');
    await seen(p, '.fe-notice:has-text("Not saved yet")');
    // the example
    await click(p, '.fe-start button:has-text("A small example")');
    await seen(p, '.fe-tree-ok:has-text("greet(f, s)")');
    must(!(await count(p, '.fe-start')) && await titled() === 'First sentences' && await has('.fe-title-input'), 'the example is there, with its title chosen');
    await p.keyboard.type('Week 1');
    must(await titled() === 'Week 1', 'typing replaces the title');
    await p.keyboard.press('Control+s');
    await seen(p, '.fe-page-status.ok:has-text("Saved in My worksheets")');
    // a copy, by its name
    await click(p, '.fe-file-btn');
    await click(p, '[role="menuitem"]:has-text("Copy a worksheet")');
    must(await has('.fe-bring input') && await count(p, '.fe-copy-row') > 60 && await count(p, '.fe-copy-row:has-text("Week 1")') === 1, 'one\'s own and the library\'s: ' + JSON.stringify([await has('.fe-bring input'), await count(p, '.fe-copy-row'), await count(p, '.fe-copy-row:has-text("Week 1")')]));
    must(await fits(), 'the list fits');
    if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'copy-' + size + '.png') });
    await p.keyboard.type('week 1');
    await until(p, () => document.querySelectorAll('.fe-copy-row').length === 1);
    await p.locator('.fe-bring input').fill('Quantifiers (');
    await p.keyboard.press('Enter');
    await until(p, () => /^Quantifiers .*\(copy\)$/.test(document.querySelector('.fe-title-input').value));
    must(!(await count(p, '.fe-bring')) && await count(p, '.fe-tree-item') > 10, 'the copy is open');
    await seen(p, '.fe-page-status:has-text("Draft, kept in this browser")');
    // an empty one, by Enter
    await click(p, '.fe-file-btn');
    await click(p, '[role="menuitem"]:has-text("New worksheet")');
    await seen(p, '.fe-start');
    await tab('lexicon');
    await p.locator('.fe-lex-word').first().focus();
    for (const x of ['Frodo', 'f', 'runs', 'Lx.run(x)']) { await p.keyboard.type(x); await p.keyboard.press('Enter'); }
    must(await count(p, '.fe-lex-row') === 3 && await has('[data-row="2"] .fe-lex-word') && !(await count(p, '.fe-start')), 'two entries, and the cursor in a third');
    await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
    must(await count(p, '.fe-lex-row') === 3 && await has('[data-row="2"] .fe-lex-den'), 'an entry with nothing in it is not followed by another');
    must((await p.locator('.fe-lex-den').evaluateAll((l) => l.map((e) => e.value).join(' '))).trim() === 'f Lx.run(x)', 'each in its field');
    await click(p, 'button:has-text("Add entry")');
    must(await has('[data-row="3"] .fe-lex-word'), 'Add entry gives the new one the cursor');
  }]),
  // S207: the header in one row, the rules on a line or a tab, the parts of a phone's
  // editor, Save into My worksheets, and the way out and back
  ...['desk', 'tablet', 'phone', 'sideways'].map((size) => ['the layout of the editor, on ' + (size === 'sideways' ? 'a phone held sideways' : 'a ' + size), size, async ({ p, base }) => {
    const phone = size === 'phone' || size === 'sideways', tab = (name) => (phone ? click(p, '#fe-tab-' + name) : null);
    const status = (t) => seen(p, '.fe-page-status:has-text("' + t + '")');
    await p.goto(base + '/?editor=1');
    await status('Draft, kept in this browser');
    must(await p.locator('.fe-save-btn').isDisabled(), 'nothing to save yet');
    await p.locator('.fe-title-input').fill('Hobbits who run');
    await p.locator('.fe-lex-word').first().fill('Frodo'); await p.locator('.fe-lex-den').first().fill('f');
    if (phone) await seen(p, '.fe-palette-bar .sym-key');          // the symbols come with the field
    await click(p, 'button:has-text("Add entry")');
    await p.locator('.fe-lex-word').nth(1).fill('runs');
    await p.locator('.fe-lex-den').nth(1).fill('');
    await p.locator('.fe-palette-bar .sym-key').first().click();
    await p.locator('.fe-lex-den').nth(1).pressSequentially('x.run(x)');
    must((await p.locator('.fe-lex-den').nth(1).inputValue()) === 'λx.run(x)', 'a symbol goes into the field that has the cursor');
    await tab('exercises');
    if (phone) must(!(await count(p, '.fe-palette-bar')) && await p.locator('.fe-foot').isVisible() && !(await p.locator('.fe-lex-word').first().isVisible()), 'one part at a time, and the foot is back');
    await p.locator('.fe-tree-input').first().fill('[.S [.DP Frodo ] [.VP runs ] ]');
    await seen(p, '.fe-tree-ok');
    // everything in the header and the foot is on the screen, the header is one row
    await p.evaluate(() => document.activeElement.blur());
    if (phone) await seen(p, '.fe-foot');
    const out = await p.evaluate(() => Array.from(document.querySelectorAll('.fe-header button, .fe-header input, .fe-tabs button, .fe-foot button, .fe-rules-line > *')).filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight; }).map((e) => e.className));
    must(!out.length && await p.evaluate(() => document.querySelector('.fe-header').getBoundingClientRect().height < 76), 'the header is one row and fits: ' + out);
    // the rules: what is on, and switched
    if (!phone) { must(!(await count(p, '.fe-rules-panel')), 'the rules are folded'); await seen(p, '.fe-rules-part:has-text("No raising")'); await click(p, '.fe-rules-change'); } else await tab('rules');
    await click(p, '.fe-rule-row:has-text("Quantifier Raising")');
    if (!phone) { await seen(p, '.fe-rules-part:has-text("Quantifier Raising")'); await seen(p, '.fe-rules-on:has-text("PA")'); await click(p, '.fe-rules-change'); } else await seen(p, '#fe-tab-rules:has-text("4 on")');
    if (phone) {
      await p.locator('#fe-tab-rules').focus();
      await p.keyboard.press('ArrowRight');
      must(await p.evaluate(() => document.activeElement.id === 'fe-tab-lexicon' && document.activeElement.getAttribute('aria-selected') === 'true'), 'the arrows go through the tabs');
    }
    // saved, changed, and saved again under the same name
    await click(p, '.fe-save-btn');
    await seen(p, '.fe-page-status.ok:has-text("Saved in My worksheets")');
    await p.locator('.fe-title-input').fill('Hobbits who run fast');
    await status('Changes not saved');
    await click(p, '.fe-save-btn');
    await seen(p, '.fe-page-status.ok');
    const mine = () => p.evaluate(() => { const k = Object.keys(localStorage).find((x) => /lc2-userfiles$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)).map((f) => f.title) : null; });
    must(JSON.stringify(await mine()) === '["Hobbits who run fast"]', 'one worksheet: ' + JSON.stringify(await mine()));
    // Escape closes the menu and goes back to its button
    await click(p, '.fe-file-btn');
    must(await p.evaluate(() => document.activeElement.getAttribute('role') === 'menuitem') && !(await count(p, '[role="menuitem"]:has-text("Keep a copy")')), 'the menu takes the keyboard, and Save is the one way into My worksheets');
    await p.keyboard.press('Escape');
    must(!(await count(p, '.fe-file-menu')) && await p.evaluate(() => document.activeElement.classList.contains('fe-file-btn')), 'and gives it back');
    // out and back
    await click(p, '.fe-page-back');
    await p.locator('.fe-header').waitFor({ state: 'detached' });
    if (!phone) {
      await click(p, size === 'tablet' ? '.ed-bar' : '.ed-tab-open');
      await seen(p, '.fe-page-status.ok');
      must((await p.locator('.fe-title-input').inputValue()) === 'Hobbits who run fast' && !(await count(p, '.ed-tab, .ed-bar')), 'the draft is there');
    }
  }, size === 'sideways' ? { engines: ['chromium', 'webkit'] } : undefined]),   // Playwright's Firefox has no phone mode

  // S187: made in the editor from two entries of one word, and worked: each entry gives a
  // reading, a word asks again for the second, and an entry of the wrong type is pointed to
  ...['desk', 'phone'].map((size) => ['a word with several entries, on a ' + size, size, async ({ p, base }) => {
    const phone = size === 'phone', L = (words, denotation) => ({ words, denotation });
    const j = { compose: 1, title: 'Two entries', domain: { constants: { e: 'b k' }, variables: { e: 'x y', '<e,t>': 'P' } },
      lexicon: [L(['Boromir'], 'b'), L(['him'], 'b'), L(['him'], 'k'), L(['loves'], 'Ly.Lx.love(x,y)'), L(['the'], 'LP.Ix.P(x)'), L(['bank'], 'Lx.Ly.bank_of(x,y)'), L(['bank'], 'Lx.shore(x)'), L(['opens'], 'Lx.open(x)')],
      rules: { composition: { functionApplication: true } },
      exercises: [{ id: 'a', title: 'A', items: [{ id: 'd', sentence: 'Boromir loves him.', tree: '[.S Boromir [.VP loves him ] ]', targets: ['himself: love(b,b)', 'the king: love(b,k)'] }, { id: 'e', sentence: 'The bank opens.', tree: '[.S [.DP the bank ] opens ]', targets: ['open(Ix.shore(x))'] }] }] };
    await p.goto(base + '/?editor=1');
    await click(p, '.fe-file-btn');
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), click(p, '.fe-file-item:has-text("Import")')]);
    await chooser.setFiles({ name: 'two.compose.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(j)) });
    const tab = (name) => (phone ? click(p, '#fe-tab-' + name) : null);
    await tab('lexicon');
    for (const w of ['him', 'bank']) await click(p, '.fe-lex-row:has(input[value="' + w + '"]) .fe-msg-fix:has-text("Let students choose")');
    must(await count(p, '.fe-lex-several') === 4, 'the four entries say that students choose');
    await tab('exercises');
    await seen(p, '.fe-tree-ok:has-text("him as k") .fe-means-tag');
    if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'several-editor-' + size + '.png') });
    await click(p, '.fe-test-btn:not([disabled])');
    const chosen = (x) => p.locator('.lex-card').filter({ hasText: x }).first();
    const tap = async (sel) => { await still(p, sel); await click(p, sel); };
    const T = F.parseJSON({ ...j, lexicon: j.lexicon.map((e) => ({ ...e, alternative: true })) }), tree = F.parseTree(j.exercises[0].items[0].tree), VP = tree.children[1], H = VP.children[1];
    const work = async (k) => {
      const sol = F.solveTree(tree, T, [F.readTarget(T, 'love(b,' + k + ')').term]);
      await tap(node(H.id));
      await seen(p, '.lex-card');
      must(await count(p, '.lex-card') === 2, 'two entries to choose from');
      await chosen(new RegExp('^' + k)).click();
      for (const id of [VP.id, tree.id]) await step(p, { id, rule: 'Function Application', answer: F.printIn(T, sol[id].term) });
      return sol;
    };
    if (!phone) {
      await work('b');
      await seen(p, '.reading-says');
      await click(p, '.reading-next');
      await seen(p, '.tree-wrap .node-meaning:has-text("choose an entry")');
      await work('k');
      await until(p, () => document.querySelectorAll('.reading-ring.on').length === 2);
      must((await p.locator('.readings').innerText()).includes('him as k'), 'each reading says which entry gave it');
      // the noun that wants an argument: every rule is refused, and the pointer leads to its other entry
      await p.locator('.colx-row, .colx-item').filter({ hasText: 'The bank opens' }).first().click();
      const b = F.parseTree(j.exercises[0].items[1].tree), DP = b.children[0], N = DP.children[1];
      await tap(node(N.id));
      await chosen('bank_of').click();
      await tap(node(DP.id));
      await click(p, card('Function Application'));
      for (const r of await p.locator('.rule-chooser .rule-card:not(.rejected)').all()) await r.click();
      await seen(p, '.way-on:has-text("Choose another entry for “bank”")');
      if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'several-pointer.png') });
      await click(p, '.way-act:has-text("Another entry for")');
      await chosen('shore').click();
      const s2 = F.solveTree(b, T);
      for (const id of [DP.id, b.id]) await step(p, { id, rule: 'Function Application', answer: F.printIn(T, s2[id].term) });
      await seen(p, ':text("Correct derivation")');
    } else {
      // the focus view leads to the word, and the entry chosen is on it
      await until(p, () => /choose an entry/.test(document.body.innerText));
      await p.locator('.ft-tree button').filter({ hasText: 'him' }).last().tap();
      await seen(p, '.lex-card');
      if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'several-phone.png') });
      await chosen(/^k/).tap();
      await p.locator('.lex-card').first().waitFor({ state: 'detached' });
      must(!/choose an entry/.test(await p.locator('body').innerText()), 'the word has its entry');
      await fits(p, 'the choice of an entry');
    }
  }]),

  // S192: a version's notes and its name, which only the old dashboard could change
  ...['desk', 'phone'].map((size) => ['the notes of a version, on a ' + size, size, async ({ p, base, browser, watch }) => {
    const phone = size === 'phone';
    const j = (u, b, k, m) => fetch(base + u, { method: m || (b ? 'POST' : 'GET'), headers: Object.assign({ 'Content-Type': 'application/json' }, k ? { Authorization: k } : {}), body: b ? JSON.stringify(b) : undefined }).then((r) => r.json());
    const who = email('notes-' + size), admin = await j('/api/collections/_superusers/auth-with-password', ADMIN);
    await j('/api/collections/users/records', { email: who, password: 'longpassword1', passwordConfirm: 'longpassword1', role: 'instructor' }, admin.token);
    const a = await j('/api/collections/users/auth-with-password', { identity: who, password: 'longpassword1' });
    const content = JSON.parse(fs.readFileSync(path.join(EX, 'ch6.1-fa.compose.json'), 'utf8')); delete content.reading;
    const v = await j('/api/collections/versions/records', { title: 'Week one', bundle: { compose_bundle: 1, title: 'Week one', chapters: [], worksheets: [{ key: 'plain', title: content.title, content }] } }, a.token);
    const record = () => j('/api/collections/versions/records/' + v.id, null, a.token);
    // the old address asks for the sign-in and leads to My versions after it
    await p.goto(base + '/dash/');
    await p.locator('.si-input[type=email]').fill(who); await p.locator('.si-input[type=password]').fill('longpassword1');
    await click(p, '.si-submit');
    await seen(p, '.vd-row-title:has-text("Week one")');
    must(!/versions=1/.test(p.url()) && !/dash/.test(p.url()), 'the address is the app’s: ' + p.url());
    if (phone) must(await p.evaluate(() => document.querySelector('.vd-row-actions').getBoundingClientRect().top >= document.querySelector('.vd-row-main').getBoundingClientRect().bottom), 'the buttons stand under the name');
    await click(p, '.vd-caret');
    await click(p, '.vd-btn:has-text("Add notes")');
    await seen(p, '.re-modal[role=dialog]');
    must(await p.evaluate(() => document.activeElement.classList.contains('re-ta')), 'the text takes the keyboard');
    must(!(await count(p, '.re-modal button:has-text("Auto-generate")')) && await p.locator('button:has-text("Save notes")').isDisabled(), 'nothing to generate from them, and nothing to save yet');
    await p.locator('.re-ta').fill('## 1 Before you start\n\nA verb is of type $<e,t>$: $\\lambda x.run(x)$.');
    await seen(p, '.re-preview .ld-math:has-text("λx.run(x)")');
    // it slides up on a phone, and then it is inside the window, its buttons too
    await until(p, () => { const m = document.querySelector('.re-modal'), r = m.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && m.scrollWidth <= m.clientWidth + 1 && [...m.querySelectorAll('.re-foot button')].every((b) => { const q = b.getBoundingClientRect(); return q.right <= innerWidth && q.bottom <= innerHeight; }); });
    if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'version-notes-' + size + '.png') });
    // closing with something unsaved asks, and No keeps the text
    p.once('dialog', (d) => d.dismiss());
    await p.keyboard.press('Escape');
    must((await p.locator('.re-ta').inputValue()).includes('Before you start'), 'the text is still there');
    await click(p, 'button:has-text("Save notes")');
    await seen(p, '.re-state:has-text("Saved.")');
    must((await record()).notes.includes('Before you start'), 'the notes are on the server');
    // changed in another tab meanwhile: asked, and nothing is written over
    await j('/api/collections/versions/records/' + v.id, { notes: 'From the other tab.' }, a.token, 'PATCH');
    await p.locator('.re-ta').fill('## 1 Before you start\n\nMine.');
    await click(p, 'button:has-text("Save notes")');
    await seen(p, '.re-state.err:has-text("somewhere else")');
    must((await record()).notes === 'From the other tab.', 'nothing is written over unasked');
    await click(p, 'button:has-text("Save mine over them")');
    await seen(p, '.re-state:has-text("Saved.")');
    // a student who joins changes the record and is no reason to ask
    await j('/api/collections/versions/records/' + v.id, { published: true }, a.token, 'PATCH');
    await p.locator('.re-ta').fill('## 1 Before you start\n\nMine, again.');
    await click(p, 'button:has-text("Save notes")');
    await seen(p, '.re-state:has-text("Saved.")');
    must((await record()).notes.endsWith('Mine, again.'), 'the last text is saved');
    await click(p, '.re-foot button:has-text("Close")');
    await seen(p, '.vd-btn:has-text("Edit notes")');
    await until(p, () => !!document.activeElement.dataset.notesOf); // the button has the keyboard again
    p.once('dialog', (d) => d.accept('Week 1'));
    await click(p, '.vd-link-btn:has-text("rename")');
    await seen(p, '.vd-row-title:has-text("Week 1")');
    must((await record()).title === 'Week 1', 'the version has its new name');
    // what a student sees
    const q = await (await browser.newContext({ viewport: SIZES[size] })).newPage(); watch(q);
    await q.goto(base + '/v/' + v.slug);
    if (phone) { await click(q, 'button:has-text("Start here")'); await click(q, 'button:has-text("Read the notes"), button:has-text("Reference")'); if (await count(q, '.rp-tab, [role=tab]')) await click(q, '[role=tab]:has-text("Notes"), .rp-tab:has-text("Notes")'); } else await click(q, '.rp-tab:has-text("Notes")');
    await seen(q, '.ld-doc:has-text("Mine, again.")');
    await q.context().close();
    // signed in already, the old address goes straight there
    await p.goto(base + '/dash/');
    await seen(p, '.vd-row-title:has-text("Week 1")');
  }]),
  // S191: what the guide says of the notes, in a worksheet of an instructor's own
  ['the notes as the guide describes them', 'desk', async ({ p, base }) => {
    const S = String.raw;
    const reading = S`\section{Week 3}

\subsection{1 Verbs}
A verb of type $<e,t>$\footnote{written $\lambda x.run(x)$}, see \href{#g1.d2}{the second one} and \href{#g0.g0p1}{another}.

\ex Frodo runs. \xe

After the example.

\subsection{2 Trees}

\begin{forest} [S [DP <the tall wizard>] [VP{Lx.run(x)} doesn't]] \end{forest}`;
    const tree = '[.S Al runs ]', other = '[.S Bo runs ]';
    const file = JSON.stringify({ compose: 1, id: 'own-notes', title: 'Own notes', domain: { constants: { e: 'a b' }, variables: { e: 'x y z' } }, rules: { fa: true },
      lexicon: [{ words: ['Al'], denotation: 'a' }, { words: ['Bo'], denotation: 'b' }, { words: ['runs'], denotation: 'Lx.run(x)' }],
      reading: { format: 'latex', markdown: reading },
      exercises: [{ title: 'A', derivations: [{ tree, sentence: 'Al runs one.' }, { tree: other, sentence: 'Bo runs two.' }] },
        { id: 'g1', title: 'B', derivations: [{ id: 'd1', tree, sentence: 'Al runs three.' }, { id: 'd2', tree: other, sentence: 'Bo runs four.' }] }] });
    await p.goto(base + '/');
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), (async () => { await click(p, 'text=Open a file'); await click(p, '.ffs-load-btn'); })()]);
    await chooser.setFiles({ name: 'own-notes.compose.json', mimeType: 'application/json', buffer: Buffer.from(file) });
    const open = (t) => seen(p, '[aria-current="true"]:has-text("' + t + '")');
    await open('Al runs one.');
    await click(p, '.rp-tab:has-text("Notes")');
    await seen(p, '.ld-doc');
    const all = (sel) => p.locator('.ld-doc ' + sel).allTextContents();
    must((await all('.ld-h1, .ld-h2')).join() === 'Week 3,1 Verbs,2 Trees', 'the headings are headings');
    must((await all('.ld-ex-txt')).join() === 'Frodo runs.' && (await all('.ld-p')).includes('After the example.'), 'an example on one line ends there');
    must(/^written λx\.run\(x\)/.test((await all('.ld-fn-b')).join()), 'a formula in a footnote');
    must((await all('.ld-word')).join() === 'the tall wizard,doesn’t' && (await all('.ld-den')).join() === 'λx.run(x)', 'the words and the meaning in the tree');
    await until(p, () => document.querySelectorAll('.ld-doc .ld-roof').length === 1); // over the words alone
    if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'notes.png') });
    await click(p, '.ld-deriv-link:has-text("the second one")'); await open('Bo runs four.');
    await click(p, '.ld-deriv-link:has-text("another")'); await open('Bo runs two.');
  }],
  // S188: a shift is defined in the editor, tried on the lexicon there, and used by a student
  ...['desk', 'phone'].map((size) => ['a type shift an author defines, on a ' + size, size, async ({ p, base }) => {
    const phone = size === 'phone';
    await p.goto(base + '/?editor=1');
    const tab = (name) => (phone ? click(p, '#fe-tab-' + name) : null);
    await p.locator('.fe-title-input').fill('Reflexives');
    await p.locator('.fe-lex-word').first().fill('Al'); await p.locator('.fe-lex-den').first().fill('a');
    await click(p, '.fe-add-btn:has-text("Add entry")');
    await p.locator('.fe-lex-word').nth(1).fill('shaves'); await p.locator('.fe-lex-den').nth(1).fill('Ly.Lx.shave(x,y)');
    await tab('exercises');
    await p.locator('.fe-tree-input').first().fill('[.S Al shaves ]');
    await click(p, phone ? '#fe-tab-rules' : '.fe-rules-change');
    await click(p, '.fe-own-add');
    await seen(p, '.fe-own');
    must(await p.evaluate(() => document.activeElement.id === 'own-name'), 'the box takes the keyboard');
    await p.locator('#own-name').fill('Reflexive');
    await p.locator('#own-from').fill('<e,<e,t>>');
    await p.locator('#own-to').fill('e');
    await p.locator('#own-den').fill('LR.Lx.R(x)(x)');
    await seen(p, '.fe-own .fe-msg.error:has-text("gives a meaning of type")');
    must(await p.locator('.fe-own .btn-primary').isDisabled(), 'a shift that is wrong cannot be added');
    await p.locator('#own-to').fill('');
    await seen(p, '.fe-own-tried:has-text("shaves")');
    must((await p.locator('#own-from').inputValue()) === '⟨e,⟨e,t⟩⟩', 'a type is set in its brackets');
    await until(p, () => { const b = document.querySelector('.fe-own'), r = b.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight + 1; });
    if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'shift-dialog-' + size + '.png') });
    await click(p, '.fe-own .btn-primary');
    await seen(p, '.fe-own-row.on:has-text("Reflexive")');
    if (!phone) await seen(p, '.fe-rules-part:has-text("Reflexive")');
    await tab('exercises');
    await click(p, '.fe-tree-ok:has-text("shave(a, a)") .fe-msg-fix');
    await seen(p, '.fe-tree-ok:has-text("shave(a, a)") .fe-means-tag');
    if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'shift-editor-' + size + '.png') });
    await click(p, '.fe-test-btn:not([disabled])');
    const t = F.parseTree('[.S Al shaves ]');
    if (phone) await p.locator('.ft-tree button').filter({ hasText: 'shaves' }).last().tap();
    else { await still(p, node(t.children[1].id)); await click(p, node(t.children[1].id)); }
    await seen(p, '.shift-card:has-text("Reflexive")');
    if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, 'shift-student-' + size + '.png') });
    if (!phone) {
      // its card says what it makes of the verb
      await p.locator('.shift-card .rc-name [data-card]').first().hover();
      await seen(p, '.lcard:has-text("Type shift of this worksheet"):has-text("shave")');
      await p.mouse.move(5, 5);
    }
    await click(p, '.shift-card:has-text("Reflexive")');
    if (!phone) {
      await step(p, { id: t.id, rule: 'Function Application', answer: 'shave(a,a)' });
      await seen(p, ':text("Correct derivation")');
    } else await seen(p, '.shift-tag:has-text("Reflexive")');
  }]),

  ['a worksheet checked before it is hosted', 'desk', async ({ p, base }) => {
    await p.goto(base + '/');
    // made by the administrator: the journeys before this one have used up the sign-ups of a minute
    const j = (u, b, k) => fetch(base + u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, k ? { Authorization: k } : {}), body: JSON.stringify(b) }).then((r) => r.json());
    const m = email('check'), admin = await j('/api/collections/_superusers/auth-with-password', ADMIN);
    await j('/api/collections/users/records', { email: m, password: 'longpassword1', passwordConfirm: 'longpassword1', role: 'instructor' }, admin.token);
    const a = await j('/api/collections/users/auth-with-password', { identity: m, password: 'longpassword1' });
    await p.evaluate((x) => localStorage.setItem('lc2-auth', JSON.stringify(x)), { token: a.token, record: a.record });
    const versions = () => p.evaluate(async () => (await (await fetch('/api/collections/versions/records', { headers: { Authorization: JSON.parse(localStorage.getItem('lc2-auth')).token } })).json()).items);
    await p.goto(base + '/?editor=1');
    await p.locator('.fe-title-input').fill('Two hobbits');
    await p.locator('.fe-lex-word').first().fill('Frodo'); await p.locator('.fe-lex-den').first().fill('f');
    await click(p, 'button:has-text("Add entry")');
    await p.locator('.fe-lex-word').nth(1).fill('runs'); await p.locator('.fe-lex-den').nth(1).fill('Lx.run(x)');
    await p.locator('.fe-tree-input').first().fill('[.S [.DP Frodo ] [.VP walks ] ]');
    await click(p, '.fe-share-btn');
    await click(p, '[role="menuitem"]:has-text("Host & get code")');
    // a word with no entry: nothing is hosted, and the finding says what is wrong
    await seen(p, '.fe-check-list li:has-text("walks")');
    must(!(await versions()).length, 'nothing is hosted while something is found');
    await p.locator('.fe-tree-input').first().fill('[.S [.DP Frodo ] [.VP runs ] ]');
    await seen(p, '.fe-check-head:has-text("Nothing to put right")');
    await click(p, '.fe-check-acts .btn-primary:has-text("Host & get code")');
    await seen(p, '.vd-share .vd-share-code-big');
    const v = await versions();
    must(v.length === 1 && v[0].bundle.worksheets[0].content.exercises[0].items[0].tree.includes('runs'), 'the worksheet hosted is the one put right');
    await click(p, '.vd-share button:has-text("Close")');
    // what is let go once does not stop the next save
    await p.locator('.fe-tree-input').first().fill('[.S [.DP Frodo ] [.VP walks ] ]');
    await click(p, '.fe-save-btn');
    await click(p, '.fe-check-acts button:has-text("Save anyway")');
    await seen(p, '.fe-page-status.ok');
    await p.locator('.fe-title-input').fill('Two hobbits, again');
    await click(p, '.fe-save-btn');
    await until(p, () => !document.querySelector('.fe-check') && !!document.querySelector('.fe-page-status.ok'));
    must((await versions())[0].bundle.worksheets[0].content.title === 'Two hobbits, again', 'the second save goes through');
  }],
  ...['desk', 'phone'].map((size) => ['the totals of Who\'s on my head?, ' + size, size, async ({ p, base }) => {
    // S241: the owner's page with two weeks of made-up totals: what is at the top, and a suggested question on lines of its own width
    const day = (n) => { const d = new Date(2026, 11, 27 + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const no = 16; await p.clock.setFixedTime(new Date(2027, 0, 12, 18));
    const ns = Array.from({ length: no }, (_, i) => i + 1);
    const totals = ns.map((n) => ({ day: n, started: 40 + (n * 7) % 30, late: 2, won: 20, lost: 9, gave: 3, found: 4, wins: { 7: 6, 12: 6 + n % 3, 20: 2 - n % 3 }, helped: 2, helps: { 9: 2 }, found_helped: 1, hinted: 4, hints: { 8: 4 }, found_hinted: 0 }));
    const friends = ns.map((n) => ({ day: day(n), made: 10 + n % 5, picked: 2, again: 1, joined: 7, finished: 5, dropped: 1, more: 1, races: 2, linked: 1 }));
    const days = ns.map((n) => Buffer.from(JSON.stringify([0, 0, 0, 0, 9, 'Footballer ' + n, 'Clue ' + n])).toString('base64'));
    const asks = [{ id: 'a', text: 'Have I ever played for a club that has won the European Cup more than twice?', times: 3, last: day(no) }, { id: 'b', text: 'Did I retire before I was thirty?', times: 1, last: day(no) }];
    await p.route('**/api/whos/daily', (r) => r.fulfill({ json: { totals, days, friends, now: { waiting: 2, going: 3 }, asks, shared: { games: 412, week: 38, you: 200, it: 150, quit: 12 } } }));
    await p.route('**/api/whos/asks/done', (r) => r.fulfill({ json: { ok: true } }));
    await p.addInitScript(() => localStorage.setItem('lc2-auth', JSON.stringify({ token: 'x', record: {} })));
    await p.goto(base + '/whos/'); await seen(p, '#asks li');
    const top = await p.locator('#top').innerText(), made = friends.reduce((s, f) => s + f.made, 0);
    must(top.includes(made.toLocaleString('en-GB') + ' made') && top.includes('Joined by a friend') && top.includes('3 going on now, 2 waiting'), 'the games with friends are at the top');
    must(top.includes((totals[no - 1].started) + '\n') && top.includes('friend games made') && !top.includes('Footballer ' + no), 'today is there, without naming today\'s footballer');
    const q = await p.locator('#asks p').first().boundingBox(), done = await p.locator('#asks button').first().boundingBox();
    must(q.width > 180 && q.height < 130 && done.width < 130, 'a suggested question can be read: ' + JSON.stringify([q, done]));
    await fits(p, 'the totals page');
    await p.locator('#asks button').first().click(); await until(p, () => document.querySelectorAll('#asks li').length === 1);
    must((await p.locator('#top').innerText()).includes('1 waiting for you'), 'the count at the top follows the list');
  }]),
];

/* ---- run ------------------------------------------------------------------ */
const failures = [];
for (let i = 0; i < ENGINES.length; i++) {
  const name = ENGINES[i], port = 8130 + i, base = 'http://localhost:' + port, stop = await serve(port);
  const browser = await playwright[name].launch(), before = checks, t0 = Date.now(), shared = {};
  let ran = 0;
  for (const [title, size, run, opts] of JOURNEYS) {
    if (only && !title.includes(only)) continue;
    if (opts && opts.engines && !opts.engines.includes(name)) continue;
    ran++;
    const touch = size !== 'desk' && size !== 'low'; // `low` is a desk's page at 400%
    const context = await browser.newContext(Object.assign({ viewport: SIZES[size], hasTouch: touch, acceptDownloads: true, serviceWorkers: opts && opts.offline ? 'allow' : 'block' }, ['phone', 'sideways'].includes(size) && name !== 'firefox' ? { isMobile: true } : {}));
    context.setDefaultTimeout(15000);
    const p = await context.newPage(), errors = [];
    const watch = (page) => {
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
      page.on('console', (m) => { if (m.type() === 'error' && !(opts && opts.expects && opts.expects.test(m.text()))) errors.push(m.text().slice(0, 300)); });
      return page;
    };
    watch(p);
    try {
      await run({ p, base, context, browser, name, watch, shared });
      must(!errors.length, 'errors in the page: ' + errors.join(' / '));
    } catch (e) {
      failures.push(name + ', ' + title + ': ' + String(e.message || e).split('\n').slice(0, 6).join('\n      ') + (errors.length ? '\n      errors in the page: ' + errors.join(' / ') : ''));
      if (process.env.COMPOSE_SHOTS) await p.screenshot({ path: path.join(process.env.COMPOSE_SHOTS, name + '-' + title.replace(/\W+/g, '-') + '.png') }).catch(() => {});
    }
    await context.close();
  }
  const version = browser.version();
  await browser.close();
  await stop();
  console.log('  ' + name + ' ' + version + ': ' + ran + ' journeys, ' + (checks - before) + ' checks, ' + Math.round((Date.now() - t0) / 1000) + ' s');
}
failures.forEach((f) => console.error('  ✗ ' + f));
console.log(failures.length ? '✗ browser suite: ' + failures.length + ' failed' : '✓ browser suite OK — ' + checks + ' checks');
process.exit(failures.length ? 1 : 0);
