/* ===========================================================================
   COMPOSE — the attempt log's recorder (S164): compose/studylog.js under Node,
   with a storage, a clock and a server of the suite's own.

   Every record the recorder makes is put to the server's own validator,
   server/pb_hooks/study_lib.js, read here as PocketBase's VM reads it.

   Part of `npm test`.
   =========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..');
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const lib = (() => { const m = { exports: {} }; new Function('module', 'exports', src('server/pb_hooks/study_lib.js'))(m, m.exports); return m.exports; })();
const box = { globalThis: null }; box.globalThis = box;
vm.runInNewContext(src('compose/studylog.js'), box, { filename: 'studylog.js' });
const SL = box.ComposeStudyLog;

let pass = 0;
const fails = [];
const ok = (c, d, extra) => { if (c) pass++; else fails.push(d + (extra !== undefined ? ' — ' + String(extra).slice(0, 300) : '')); return !!c; };
const eq = (a, b, d) => ok(a === b, d, JSON.stringify(a) + ' for ' + JSON.stringify(b));
const tick = async (n = 6) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

/* ---- a browser of the suite's own ---------------------------------------- */
function world(over = {}) {
  const data = over.data || {}, w = { t: 1798000000000, timers: [], sent: [], beacons: [], asked: [], hide: null, vis: null, stor: null, shown: true,
    served: true, state: 'open', invited: { '': true, 'sem-a': true }, consent_v: 1, answer: null, down: false, held: {} };
  const storage = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { if (w.full) throw new Error('quota'); data[k] = String(v); }, removeItem: (k) => { delete data[k]; },
    key: (i) => Object.keys(data)[i] || null, get length() { return Object.keys(data).length; } };
  const res = (status, json) => ({ status, json: async () => json });
  // the server: what study.pb.js does, as far as the recorder can tell
  const fetch = async (url, o) => {
    if (w.down) throw new Error('offline');
    if (o && o.headers && o.headers.Authorization) throw new Error('an account was sent');
    if (!o || o.credentials !== 'omit') throw new Error('credentials were not left out');
    if (w.state === 'dark') return res(404, {});
    if (url.indexOf('/api/compose/study/status') === 0) {
      const c = decodeURIComponent(url.split('cohort=')[1] || ''); w.asked.push(c);
      const open = w.state === 'open';
      return res(200, { open, consent_v: w.consent_v, cohort: c, invited: open && !!w.invited[c] });
    }
    if (url === '/api/compose/study/withdraw') { w.withdrawn = JSON.parse(o.body).pid; return res(200, { ok: true }); }
    if (url === '/api/compose/study/events') {
      if (w.state === 'closed') return res(410, {});
      if (w.answer) return res(w.answer, {});
      const events = JSON.parse(o.body).events;
      w.sent.push(events);
      let kept = 0, had = 0; const refused = [];
      for (const ev of events) { const why = lib.checkEvent(ev); if (why) refused.push({ seq: ev.seq, why }); else if (w.held[ev.pid + ev.sid + ev.seq]) had++; else { w.held[ev.pid + ev.sid + ev.seq] = ev; kept++; } }
      return res(200, { ok: true, kept, had, refused });
    }
    return res(404, {});
  };
  let rnd = over.seed || 7;
  const env = { storage, served: over.served !== false, version: '1.5.0', now: () => w.t, fetch,
    beacon: (u, body) => { w.beacons.push(JSON.parse(body).events); return true; }, bytes: (s) => Buffer.byteLength(s),
    random: (n) => Array.from({ length: n }, () => (rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) >> 8),
    setTimeout: (f, ms) => { const h = { f, at: w.t + ms }; w.timers.push(h); return h; }, clearTimeout: (h) => { w.timers = w.timers.filter((x) => x !== h); },
    visible: () => w.shown, onVisible: (f) => { w.vis = f; }, onHide: (f) => { w.hide = f; }, onStorage: (f) => { w.stor = f; } };
  w.data = data; w.env = env;
  // let the clock run, and what is due with it
  w.pass = async (ms) => { w.t += ms; const due = w.timers.filter((h) => h.at <= w.t); w.timers = w.timers.filter((h) => h.at > w.t); due.forEach((h) => h.f()); await tick(); };
  w.all = () => Object.values(w.held);
  w.log = SL.make(env);
  return w;
}
const CTX = { sheet: 'ch6.1-fa', sheet_h: 'deadbeef', item: 'g0.g0p0', cohort: 'sem-a', band: 'desktop', focus: false, tiles: false, assess: false, off: '' };
const NODE = { id: 'n3', label: 'VP', kids: ['⟨e,t⟩', 'e'] };
const ME = (pid = 'K7Q2-9FXM-3HTP', on = true, v = 1) => ({ 'lc2-study': JSON.stringify({ pid, v, on }) });

/* ---- A. with no study number nothing happens at all ----------------------- */
{
  const w = world();
  w.log.context(CTX);
  ok(w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }) === false, 'with no study number an act is not recorded');
  w.hide(); await w.pass(60000);
  ok(!w.asked.length && !w.sent.length && !w.beacons.length && !Object.keys(w.data).length && !w.timers.length, 'and nothing is asked, sent, kept or timed', JSON.stringify([w.asked, w.sent.length, Object.keys(w.data)]));
  eq(w.log.me(), null, 'there is no participant');
  // a number that is switched off, and a number that is none
  for (const d of [ME('K7Q2-9FXM-3HTP', false), { 'lc2-study': '{"pid":"K7Q2","v":1,"on":true}' }, { 'lc2-study': 'not json' }, { 'lc2-study': '{"pid":"K7Q2-9FXM-3HTP","on":true}' }]) {
    const x = world({ data: d });
    x.log.context(CTX); x.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); x.hide(); await x.pass(60000);
    ok(!x.asked.length && !x.sent.length && !x.beacons.length, 'a number that is off or malformed records nothing: ' + d['lc2-study']);
  }
  const f = world({ data: ME(), served: false });
  f.log.context(CTX); f.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); await f.pass(60000);
  ok(!f.asked.length && !f.sent.length, 'a page COMPOSE\'s server does not serve records nothing');
}

/* ---- B. a derivation, record by record ------------------------------------ */
{
  const w = world({ data: ME() });
  w.log.context(CTX);
  await tick();
  eq(w.asked.join(), 'sem-a', 'the cohort is asked about once, when the exercise opens');
  w.log.at(NODE);
  await w.pass(4000);
  w.log.record('rule', { node: NODE, rule: 'pm', verdict: 'refused', why: 'Both sisters must be predicates', hint: 0 });
  await w.pass(2500);
  w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok', hint: 0, x: { typed: true } });
  w.vis(w.shown = false); await w.pass(600000); w.vis(w.shown = true);      // the page out of view for ten minutes
  await w.pass(8000);
  w.log.record('answer', { node: NODE, rule: 'FA', input: 'Lx.run(f)', want: 'λx.run(x)', verdict: 'no', hint: 0, how: 'typed' });
  w.log.record('hint', { node: NODE, hint: 1 });
  await w.pass(3000);
  w.log.record('answer', { node: NODE, rule: 'FA', input: 'Lx.run(x)', want: 'λx.run(x)', verdict: 'ok', hint: 1, how: 'typed' });
  w.log.record('done', { verdict: 'target' });
  w.log.record('done', { verdict: 'target' });
  await w.log.flush();
  const got = w.all();
  eq(got.map((e) => e.kind).join(), 'open,rule,rule,answer,hint,answer,done', 'the records in order, and done only once');
  eq(got.map((e) => e.seq).join(), '0,1,2,3,4,5,6', 'counted from nought within the page load');
  ok(got.every((e) => lib.checkEvent(e) === ''), 'every record passes the server\'s validator', got.map((e) => lib.checkEvent(e)).join());
  ok(got.every((e) => e.pid === 'K7Q2-9FXM-3HTP' && e.sid === got[0].sid && /^[a-z0-9]{10}$/.test(e.sid) && e.consent_v === 1 && e.app_v === '1.5.0' && e.cohort === 'sem-a' && e.sheet === 'ch6.1-fa' && e.sheet_h === 'deadbeef' && e.item === 'g0.g0p0'), 'each says who, where and under which consent');
  eq(JSON.stringify(got.filter((e) => e.node).map((e) => [e.kind, e.n, e.ms])), JSON.stringify([['rule', 1, 4000], ['rule', 2, 6500], ['answer', 3, 14500], ['hint', 3, 14500], ['answer', 4, 17500]]), 'tries at the node are counted, and its time leaves out the ten minutes the page was hidden');
  eq(JSON.stringify(got[3]), JSON.stringify({ pid: 'K7Q2-9FXM-3HTP', seq: 3, sid: got[0].sid, t: got[3].t, kind: 'answer', consent_v: 1, app_v: '1.5.0', cohort: 'sem-a', sheet: 'ch6.1-fa', sheet_h: 'deadbeef', item: 'g0.g0p0',
    node: NODE, n: 3, ms: 14500, rule: 'FA', input: 'Lx.run(f)', want: 'λx.run(x)', verdict: 'no', hint: 0, ui: { focus: false, tiles: false, assess: false, band: 'desktop', how: 'typed' } }), 'an answer as it is sent');
  ok(!w.data['lc2-study-q:' + got[0].sid] && w.log.state().queued === 0, 'what the server has is no longer kept here');
  // on to another exercise: nothing left behind, since this one was finished
  w.log.context(Object.assign({}, CTX, { item: 'g0.g0p1' }));
  w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' });
  w.log.context(Object.assign({}, CTX, { item: 'g0.g0p2' }));
  w.log.context(Object.assign({}, CTX, { item: 'g0.g0p3' }));
  await w.log.flush();
  eq(w.all().slice(7).map((e) => e.kind + ':' + e.item).join(), 'open:g0.g0p1,rule:g0.g0p1,leave:g0.g0p1,open:g0.g0p2,open:g0.g0p3', 'an exercise left half done is left; one only looked at is not');
  // a finished exercise opened again says nothing of being done, and a reset one can be done again
  w.log.record('done', { verdict: 'target' });
  w.log.record('reset', {}); w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); w.log.record('done', { verdict: 'target' });
  await w.log.flush();
  eq(w.all().slice(12).map((e) => e.kind).join(), 'reset,rule,done', 'done follows work only');
}

/* ---- C. when records are sent --------------------------------------------- */
{
  const w = world({ data: ME() });
  w.log.context(CTX); await tick();
  for (let i = 0; i < 18; i++) w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'refused' });
  await tick();
  eq(w.sent.length, 0, 'nineteen records wait');
  ok(JSON.parse(w.data['lc2-study-q:' + w.log.state().sid]).events.length === 19, 'in the browser\'s storage, where a reload finds them');
  w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'refused' });
  await tick();
  eq(w.sent.length === 1 && w.sent[0].length, 20, 'the twentieth sends them');
  w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' });
  await w.pass(29000);
  eq(w.sent.length, 1, 'one record waits');
  await w.pass(1500);
  eq(w.sent.length === 2 && w.sent[1].length, 1, 'half a minute sends it');
  // the page is left
  w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' });
  w.hide();
  eq(w.beacons.length === 1 && w.beacons[0].map((e) => e.kind).join(), 'rule,leave', 'leaving the page sends what waits, and says the exercise was left');
  ok(w.log.state().queued === 2, 'and keeps it, since nothing says the server has it');
  // offline, then busy: the queue waits, longer each time
  w.down = true; await w.log.flush();
  eq(w.log.state().queued, 2, 'offline, the records wait');
  const waits = []; for (let i = 0; i < 6; i++) { waits.push(w.timers[0].at - w.t); await w.pass(w.timers[0].at - w.t); }
  eq(waits.join(), '60000,120000,240000,480000,600000,600000', 'and are tried again at longer and longer waits, up to ten minutes');
  w.down = false; w.answer = 503; await w.pass(600000);
  eq(w.log.state().queued, 2, 'a server that is not taking records is waited for too');
  w.answer = null; await w.pass(600000);
  ok(w.log.state().queued === 0 && w.all().length === 23, 'and has them in the end, each once', w.all().length);
  // a batch the server will never take is let go
  w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' });
  w.answer = 400; await w.log.flush();
  ok(w.log.state().queued === 0 && w.log.state().lost === 1, 'a batch refused for good is dropped and counted');
  w.answer = null;
  // batches by size
  for (let i = 0; i < 30; i++) w.log.record('answer', { node: NODE, rule: 'FA', input: 'λ'.repeat(1900), want: 'x'.repeat(100), verdict: 'no' });
  for (let r = 0; w.log.state().queued && r < 30; r++) { await w.log.flush(); await tick(); }
  const sizes = w.sent.slice(-12).filter((b) => b[0].input && b[0].input.length === 1900).map((b) => Buffer.byteLength(JSON.stringify({ events: b })));
  ok(sizes.length > 1 && sizes.every((n) => n < 64 * 1024), 'long answers go in batches under the server\'s 64 KB', sizes.join());
  ok(w.log.state().queued === 0, 'and all of them go');
}

/* ---- D. a long absence: the oldest go, and a record says so ---------------- */
{
  const w = world({ data: ME() });
  w.log.context(CTX); await tick();
  w.down = true;
  for (let i = 0; i < 2030; i++) w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'refused' });
  await tick();
  w.down = false; w.timers = [];
  let rounds = 0; while (w.log.state().queued && rounds++ < 60) { await w.log.flush(); }
  const got = w.all().sort((a, b) => a.t - b.t || a.seq - b.seq), gap = got.filter((e) => e.kind === 'gap');
  ok(gap.length === 1 && gap[0].x.dropped === 32 && lib.checkEvent(gap[0]) === '', 'past 2,000 waiting records the oldest go and one record says how many', JSON.stringify(gap));
  eq(got.length, 2000, 'two thousand are kept');
  ok(got.every((e) => lib.checkEvent(e) === ''), 'all sound');
}

/* ---- E. who is not recorded ------------------------------------------------ */
{
  for (const [name, over, set] of [
    ['teacher mode', { off: 'teacher' }], ['an instructor\'s account', { off: 'instructor' }], ['a Test from the editor', { off: 'test' }], ['an assessment', { off: 'assess' }], ['a worksheet from a file', { off: 'custom' }],
    ['a cohort that is not invited', { cohort: 'not-asked' }], ['a study that is closed', {}, (w) => { w.state = 'closed'; }], ['a study that is dark', {}, (w) => { w.state = 'dark'; }],
    ['a consent text that has changed', {}, (w) => { w.consent_v = 2; }],
  ]) {
    const w = world({ data: ME() });
    if (set) set(w);
    w.log.context(Object.assign({}, CTX, over)); await tick();
    w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); w.log.record('done', { verdict: 'target' });
    await tick(); w.hide(); await w.pass(60000);
    ok(!w.sent.length && !w.beacons.length && w.log.state().queued === 0 && w.log.state().waiting === 0, name + ' is not recorded', JSON.stringify(w.log.state()));
    if (over.off) ok(!w.asked.length, name + ': the server is not asked either');
  }
  // dark: asked once, and then left alone for the rest of the page load
  const w = world({ data: ME() }); w.state = 'dark';
  w.log.context(CTX); await tick();
  w.log.context(Object.assign({}, CTX, { item: 'g0.g0p1' })); w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); await tick();
  ok(w.log.state().dead && w.log.state().queued === 0, 'a dark study ends the recorder for this page load');
  // closed while records wait: they are dropped
  const c = world({ data: ME() });
  c.log.context(CTX); await tick(); c.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' });
  c.state = 'closed'; await c.log.flush();
  ok(c.log.state().dead && c.log.state().queued === 0 && !Object.keys(c.data).some((k) => k.indexOf('lc2-study-q:') === 0), 'a study that closes while records wait drops them');
  // the public site, invited as a whole
  const p = world({ data: ME() });
  p.log.context(Object.assign({}, CTX, { cohort: '' })); await tick(); p.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); await p.log.flush();
  ok(p.all().length === 2 && p.all().every((e) => e.cohort === ''), 'a record with no cohort is the public site\'s');
  // no answer about the cohort: the records wait and it is asked again
  const n = world({ data: ME() }); n.down = true;
  n.log.context(CTX); await tick(); n.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); await tick();
  eq(n.log.state().waiting, 2, 'while the server gives no answer about the cohort the records wait');
  n.down = false; n.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); await tick(); await n.log.flush();
  eq(n.all().length, 3, 'and go once it does');
}

/* ---- F. what a record cannot hold ------------------------------------------ */
{
  const w = world({ data: ME() });
  w.log.context(Object.assign({}, CTX, { band: 'watch', email: 'a@b.ie', sheet: 's'.repeat(400) })); await tick();
  w.log.record('answer', { node: { id: 'n'.repeat(200), label: 'L'.repeat(200), kids: Array(9).fill('e'.repeat(400)), email: 'a@b.ie' }, rule: 'r'.repeat(90), input: 'i'.repeat(5000), want: 'w'.repeat(9000),
    verdict: 'v'.repeat(90), why: 'y'.repeat(900), hint: 99, how: 'spoken', name: 'Thomas', email: 'a@b.ie', x: { Name: 'Thomas', ok: true, n: 3, text: 't'.repeat(900), deep: { a: 1 }, nothing: undefined } });
  await w.log.flush();
  const e = w.all().find((x) => x.kind === 'answer');
  ok(!!e && lib.checkEvent(e) === '', 'whatever a view hands over, the record is one the server takes', e && lib.checkEvent(e));
  ok(!!e && !('name' in e) && !('email' in e) && !('email' in e.node) && !('Name' in (e.x || {})) && e.input.length === 2000 && e.want.length <= 4000 && e.node.kids.length === 6 && e.hint === 20 && !('how' in e.ui) && !('band' in e.ui), 'what has no place in it is left out, and what is too long is cut', JSON.stringify(e).slice(0, 400));
  ok(JSON.stringify(e).length <= lib.MAX_EVENT, 'a record stays under the server\'s size', JSON.stringify(e).length);
}

/* ---- G. two tabs, a reload, and what an earlier page load left ------------- */
{
  const data = ME();
  const a = world({ data, seed: 3 }), b = world({ data, seed: 11 });
  b.held = a.held; b.fetchShared = true;
  a.log.context(CTX); b.log.context(CTX); await tick();
  a.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); b.log.record('rule', { node: NODE, rule: 'pm', verdict: 'refused' });
  ok(a.log.state().sid !== b.log.state().sid && Object.keys(data).filter((k) => k.indexOf('lc2-study-q:') === 0).length === 2, 'two tabs have a page load each and a queue each');
  await a.log.flush(); await b.log.flush();
  eq(Object.keys(a.held).length, 4, 'and neither loses a record to the other');
  // a tab that was closed with records unsent: the next page load sends them
  const left = world({ data, seed: 5 });
  left.log.context(CTX); await tick(); left.down = true;
  for (let i = 0; i < 3; i++) left.log.record('rule', { node: NODE, rule: 'fa', verdict: 'refused' });
  const orphan = 'lc2-study-q:' + left.log.state().sid;
  ok(JSON.parse(data[orphan]).events.length === 4, 'four records are left in storage by a tab that is closed');
  const soon = world({ data, seed: 9 }); soon.t = left.t + 30000; soon.held = a.held;
  soon.log.context(CTX); await tick(12);
  ok(orphan in data, 'a queue written to in the last minute and a half may be a live tab\'s: it is left alone');
  const later = world({ data, seed: 13 }); later.t = left.t + 200000; later.held = a.held;
  later.log.context(CTX); await tick(12);
  ok(!(orphan in data) && Object.values(a.held).filter((e) => e.sid === left.log.state().sid).length === 4, 'after that the next page load sends it, under the page load that made it');
  // a queue of another study number is not this participant's to send
  data['lc2-study-q:zzzzzzzzzz'] = JSON.stringify({ at: 0, events: [{ pid: 'ABCD-EFGH-2345', seq: 0, sid: 'zzzzzzzzzz', t: 1798000000000, kind: 'ref', consent_v: 1, app_v: '1.5.0' }] });
  const other = world({ data, seed: 17 }); other.t = left.t + 400000;
  other.log.context(CTX); await tick(12);
  ok(!('lc2-study-q:zzzzzzzzzz' in data) && !other.sent.some((batch) => batch.some((e) => e.pid === 'ABCD-EFGH-2345')), 'and is dropped unsent');
  // storage that is full: the records still go
  const full = world({ data: ME(), seed: 19 }); full.full = false;
  full.log.context(CTX); await tick(); full.full = true;
  full.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }); await full.log.flush();
  eq(full.all().length, 2, 'a full storage does not stop a record');
}

/* ---- H. joining, stopping and deleting ------------------------------------- */
{
  const w = world();
  const pid = w.log.join(1);
  ok(lib.PID.test(pid) && JSON.parse(w.data['lc2-study']).pid === pid && w.log.me().on === true, 'joining makes a study number the server would take', pid);
  eq(w.log.join(1), pid, 'joining again keeps it');
  ok(new Set(Array.from({ length: 40 }, (x, i) => world({ seed: 100 + i }).log.join(1))).size === 40, 'study numbers differ');
  w.log.context(CTX); await tick(); w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' });
  w.log.stop();
  ok(w.log.me().on === false && w.log.state().queued === 0 && !Object.keys(w.data).some((k) => k.indexOf('lc2-study-q:') === 0), 'stopping drops what waited');
  ok(w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }) === false, 'and records no more');
  w.log.join(1); w.log.context(Object.assign({}, CTX, { item: 'g0.g0p5' })); await tick(); w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' });
  ok(await w.log.forget() === true && w.withdrawn === pid && !('lc2-study' in w.data) && w.log.me() === null, 'deleting asks the server by study number and then forgets the number');
  ok(w.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }) === false, 'and nothing is recorded after');
  const off = world({ data: ME() }); off.down = true;
  ok(await off.log.forget() === false && 'lc2-study' in off.data && off.log.me().on === false, 'a deletion the server did not hear keeps the number, switched off, so that it can be asked again');
  // another tab switches the number off: this one hears of it
  const t = world({ data: ME() });
  t.log.context(CTX); await tick();
  t.data['lc2-study'] = JSON.stringify({ pid: 'K7Q2-9FXM-3HTP', v: 1, on: false }); t.stor('lc2-study');
  ok(t.log.record('rule', { node: NODE, rule: 'fa', verdict: 'ok' }) === false, 'a number switched off in another tab is off here');
}

/* ---- I. the mark of a worksheet, and the acts the views report ------------- */
{
  ok(/^[0-9a-f]{8}$/.test(SL.mark('{"compose":1}')) && SL.mark('a') !== SL.mark('b') && SL.mark('a') === SL.mark('a') && lib.checkEvent({ pid: 'K7Q2-9FXM-3HTP', seq: 0, sid: 'abc123', t: 1798000000000, kind: 'open', consent_v: 1, app_v: '1.5.0', sheet: 's', sheet_h: SL.mark('x'), item: 'i' }) === '', 'the mark of a worksheet is eight hex digits, the same for the same text');
  // every kind of act has a place in the views that reports it, and none is reported that the server does not know
  const views = src('compose/views.jsx') + src('compose/app.jsx') + src('compose/mobile.jsx');
  const reported = new Set(Array.from(views.matchAll(/\bstudy\('([a-z]+)'/g), (m) => m[1]).concat(Array.from(views.matchAll(/StudyLog\.record\('([a-z]+)'/g), (m) => m[1])));
  const own = ['open', 'leave', 'gap', 'consent'];
  for (const k of lib.KINDS) ok(own.indexOf(k) !== -1 || reported.has(k), 'the views report: ' + k);
  for (const k of reported) ok(lib.KINDS.indexOf(k) !== -1, 'the server knows: ' + k);
  ok(!/StudyLog\.(join|forget|stop)\(/.test(views), 'nothing in the interface sets, stops or deletes a study number yet: that is stage 4');
  const order = src('build/assemble.mjs');
  ok(/'links\.js', 'cards\.js', 'studylog\.js'/.test(order.replace(/\s+/g, ' ')) || /studylog\.js/.test(order), 'the recorder is in the build');
}

if (fails.length) { console.error('✗ studylog suite: ' + fails.length + ' failed, ' + pass + ' passed'); fails.slice(0, 30).forEach((f) => console.error('  ✗ ' + f)); process.exit(1); }
console.log('✓ studylog suite OK — ' + pass + ' checks (the recorder against the server\'s validator)');
