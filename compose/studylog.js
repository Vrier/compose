/* ===========================================================================
   COMPOSE — the attempt log's recorder (S164), stage 3 of the design in the
   Claude project (claude/attempt-log-design.md). The server is S163
   (server/pb_hooks/study.pb.js); what a record may hold is stated once, in
   server/pb_hooks/study_lib.js, and test/studylog.mjs holds every record made
   here to it.

   Nothing is recorded, and no request is made, unless this browser holds a
   study number that is switched on (localStorage `lc2-study`). Nothing in the
   interface sets one yet: that is the consent card of stage 4. Until then a
   number is set by hand, StudyLog.join(1), to try the recorder.

   The views say what happened in one line where a verdict is known:
     StudyLog.record('answer', { node, rule, input, want, verdict })
   and the app says which exercise is on the stage, StudyLog.context({ … }).
   The recorder adds who (the study number), when, where (worksheet, exercise,
   cohort, layout), the count of tries at the node and the time spent on it
   with the page in view. It opens and leaves an exercise by itself.

   A record waits in localStorage until the server has it: twenty at a time or
   every half minute, and at once when the page is left. A record sent twice
   is kept once there, so sending again is always safe.

   Never recorded: a page that is not served by COMPOSE's server, teacher
   mode, an instructor's account, a Test from the editor, an assessment, a
   worksheet from a file (`off` in the context); a cohort that is not invited;
   a study that is dark or closed; a consent text other than the one agreed to.
   =========================================================================== */
(function (root) {
  const KEY = 'lc2-study', QKEY = 'lc2-study-q:';
  const MAX_QUEUE = 2000, MAX_BATCH = 50, MAX_BYTES = 56000, FLUSH_AT = 20, FLUSH_MS = 30000, ORPHAN_MS = 90000, MAX_WAIT = 600000, MAX_PENDING = 200;
  const ALPHABET = 'ABCDEFGHIJKMNPQRSTUVWXYZ23456789';
  const PID = /^[A-KMNP-Z2-9]{4}-[A-KMNP-Z2-9]{4}-[A-KMNP-Z2-9]{4}$/;
  // what counts as work on an exercise, and what counts as a try at a node
  const ACTS = ['rule', 'answer', 'entry', 'lex', 'shift', 'raise', 'hint', 'show', 'pointer', 'reset', 'types', 'convert'];
  const TRIES = ['rule', 'answer', 'entry', 'types', 'convert'];
  const NO_EXERCISE = ['consent', 'gap', 'ref'];
  const URL = '/api/compose/study/';

  const cut = (v, n) => String(v == null ? '' : v).slice(0, n);

  function make(env) {
    const store = env.storage, now = env.now;
    let me = null, ctx = null, cur = null, seq = 0, queue = [], timer = null, sending = false, dead = false, wait = 0, lost = 0, adopted = false;
    const status = {}, pending = {};
    const sid = Array.from(env.random(10), (n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');

    // the clock of the page in view: time with the page hidden does not count as time on a node
    let seen = 0, since = env.visible() ? now() : null;
    const clock = () => seen + (since === null ? 0 : now() - since);
    env.onVisible((shown) => { if (shown && since === null) since = now(); else if (!shown && since !== null) { seen += now() - since; since = null; } });

    const read = (k) => { try { return JSON.parse(store.getItem(k)); } catch (e) { return null; } };
    const write = (k, v) => { try { if (v === null) store.removeItem(k); else store.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
    function readMe() {
      const m = read(KEY);
      me = m && typeof m.pid === 'string' && PID.test(m.pid) && typeof m.v === 'number' && m.v >= 1 ? { pid: m.pid, v: Math.floor(m.v), on: m.on === true } : null;
      return me;
    }
    const on = () => !!me && me.on && !!env.served && !dead;
    const persist = () => write(QKEY + sid, queue.length ? { at: now(), events: queue } : null);

    /* ---- what a record holds ---------------------------------------------- */
    function build(kind, f, c) {
      const ev = { pid: me.pid, seq: seq++, sid: sid, t: now(), kind: kind, consent_v: me.v, app_v: cut(env.version || '0', 20), cohort: cut(c.cohort || '', 80) };
      if (c.sheet) { ev.sheet = cut(c.sheet, 160); ev.sheet_h = cut(c.sheet_h || '', 16); }
      if (c.item) ev.item = cut(c.item, 200);
      if (f.node && f.node.id != null) {
        ev.node = { id: cut(f.node.id, 80), label: cut(f.node.label, 80), kids: (f.node.kids || []).slice(0, 6).map((k) => cut(k, 300)) };
        if (cur) {
          const tr = cur.nodes[ev.node.id] || (cur.nodes[ev.node.id] = { n: 0, t0: clock() });
          if (TRIES.indexOf(kind) !== -1) tr.n++;
          ev.n = tr.n; ev.ms = Math.max(0, Math.round(clock() - tr.t0));
        }
      }
      if (f.rule != null) ev.rule = cut(f.rule, 40);
      if (f.input != null) ev.input = cut(f.input, 2000);
      if (f.want != null) ev.want = cut(f.want, 4000);
      if (f.verdict != null) ev.verdict = cut(f.verdict, 40);
      if (f.why != null && f.why !== '') ev.why = cut(f.why, 300);
      if (typeof f.hint === 'number' && isFinite(f.hint)) ev.hint = Math.max(0, Math.min(20, Math.floor(f.hint)));
      ev.ui = { focus: f.focus !== undefined ? !!f.focus : !!c.focus, tiles: !!c.tiles, assess: !!c.assess };
      if (['desktop', 'tablet', 'phone'].indexOf(c.band) !== -1) ev.ui.band = c.band;
      if (['typed', 'dragged', 'palette', 'mixed'].indexOf(f.how) !== -1) ev.ui.how = f.how;
      if (f.x && typeof f.x === 'object') {
        const x = {};
        Object.keys(f.x).filter((k) => /^[a-z_]{1,20}$/.test(k)).slice(0, 12).forEach((k) => {
          const v = f.x[k];
          if (v === null || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) x[k] = v; else if (v !== undefined) x[k] = cut(v, 500);
        });
        if (Object.keys(x).length) ev.x = x;
      }
      // a long answer beside a long wanted term can pass the size of a record: the wanted term gives way
      if (JSON.stringify(ev).length > 7800 && ev.want) ev.want = cut(ev.want, 1500);
      return ev;
    }

    /* ---- the queue -------------------------------------------------------- */
    function enqueue(ev) {
      queue.push(ev);
      if (queue.length > MAX_QUEUE) {
        // the oldest go, and a record says how many: one that stands first already is added to
        const first = queue[0], n = queue.length - MAX_QUEUE + (first.kind === 'gap' ? 0 : 1);
        if (first.kind === 'gap') { queue.splice(1, n); first.x.dropped += n; }
        else queue.splice(0, n, { pid: me.pid, seq: seq++, sid: sid, t: now(), kind: 'gap', consent_v: me.v, app_v: cut(env.version || '0', 20), x: { dropped: n } });
      }
      persist();
      schedule();
    }
    function schedule() {
      if (!queue.length || sending) return;
      if (queue.length >= FLUSH_AT && !wait) { flush(); return; }
      if (!timer) timer = env.setTimeout(() => { timer = null; flush(); }, wait || FLUSH_MS);
    }
    // the first records of a list that fit one request
    function batchOf(list) {
      const out = [];
      let bytes = 12;
      for (const ev of list) {
        const b = env.bytes(JSON.stringify(ev)) + 1;
        if (out.length && (out.length >= MAX_BATCH || bytes + b > MAX_BYTES)) break;
        out.push(ev); bytes += b;
      }
      return out;
    }
    const post = (events) => env.fetch(URL + 'events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events: events }), credentials: 'omit', keepalive: true });
    function stopFor(good) {         // the study is dark or closed: nothing here can be sent any more
      dead = true; queue = []; persist();
      Object.keys(pending).forEach((k) => delete pending[k]);
      if (timer) { env.clearTimeout(timer); timer = null; }
      return good;
    }
    function flush() {
      if (sending || !queue.length || !on()) return Promise.resolve(false);
      if (timer) { env.clearTimeout(timer); timer = null; }
      const batch = batchOf(queue), sent = {};
      batch.forEach((ev) => { sent[ev.seq] = true; });
      sending = true;
      return post(batch).then((res) => {
        sending = false;
        if (res.status === 404 || res.status === 410) return stopFor(false);
        if (res.status === 200 || res.status === 400 || res.status === 413) {
          // kept, held already or refused for good: in each case the server will not want them again
          if (res.status !== 200) lost += batch.length;
          queue = queue.filter((ev) => !sent[ev.seq]);
          wait = 0; persist(); schedule();
          return res.status === 200;
        }
        wait = Math.min(MAX_WAIT, (wait || FLUSH_MS) * 2); schedule();      // busy, or not taking records at the moment
        return false;
      }, () => { sending = false; wait = Math.min(MAX_WAIT, (wait || FLUSH_MS) * 2); schedule(); return false; });
    }

    /* ---- whether this cohort is recorded ---------------------------------- */
    function ask(c) {
      if (status[c] !== undefined) return;
      status[c] = 'asked';
      env.fetch(URL + 'status?cohort=' + encodeURIComponent(c), { credentials: 'omit' }).then((res) => {
        if (res.status === 404) { stopFor(); return null; }
        return res.status === 200 ? res.json() : Promise.reject(new Error('status ' + res.status));
      }).then((j) => {
        if (!j) return;
        // a consent text that has changed since this browser agreed is another study: nothing is recorded under the old one
        status[c] = !!(j.open && j.invited && me && j.consent_v === me.v);
        const held = pending[c] || [];
        delete pending[c];
        if (status[c] && on()) { held.forEach(enqueue); adopt(); }
      }).catch(() => { delete status[c]; });      // no answer: asked again at the next record
    }
    function push(ev) {
      const c = ev.cohort;
      if (status[c] === true) { enqueue(ev); return; }
      if (status[c] === false) return;
      const held = pending[c] || (pending[c] = []);
      if (held.length < MAX_PENDING) held.push(ev);
      ask(c);
    }

    // Records an earlier page load left unsent. A load that is alive writes its
    // stamp with every record, so one whose stamp is old is over. Two tabs may
    // take the same one: the server keeps each record once.
    function adopt() {
      if (adopted || !on()) return;
      adopted = true;
      const keys = [];
      for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k && k.indexOf(QKEY) === 0 && k !== QKEY + sid) keys.push(k); }
      keys.forEach((k) => {
        const q = read(k);
        if (!q || !Array.isArray(q.events) || !q.events.length || !q.events.every((ev) => ev && ev.pid === me.pid)) { write(k, null); return; }
        if (now() - (q.at || 0) < ORPHAN_MS) return;
        const next = (list) => {
          if (!list.length) { write(k, null); return; }
          const batch = batchOf(list);
          post(batch).then((res) => {
            if (res.status === 404 || res.status === 410) { write(k, null); return; }
            if (res.status !== 200 && res.status !== 400 && res.status !== 413) return;       // another time
            const rest = list.slice(batch.length);
            write(k, rest.length ? { at: q.at, events: rest } : null);
            next(rest);
          }, () => {});
        };
        next(q.events);
      });
    }

    /* ---- what the app and the views call ----------------------------------- */
    function record(kind, f) {
      if (!on() || !ctx || ctx.off) return false;
      const needs = NO_EXERCISE.indexOf(kind) === -1;
      if (needs && !(ctx.sheet && ctx.item)) return false;
      if (kind === 'done') {
        // an exercise that was finished before is finished again each time it is opened: only work ends in `done`.
        // One that is complete and misses its target is not finished: that is said once, until more work is done.
        const missed = !!f && f.verdict === 'missed';
        if (!cur || cur.done || !cur.acts || (missed && cur.missed)) return false;
        if (missed) cur.missed = true; else cur.done = true;
      }
      if (cur && ACTS.indexOf(kind) !== -1) { cur.acts++; cur.missed = false; if (kind === 'reset') cur.done = false; }
      push(build(kind, f || {}, ctx));
      return true;
    }
    // a node is taken up: its time starts here
    function at(node) {
      if (!on() || !cur || !node || node.id == null) return;
      const id = cut(node.id, 80);
      if (!cur.nodes[id]) cur.nodes[id] = { n: 0, t0: clock() };
    }
    // which exercise is on the stage, and how it is shown
    function context(next) {
      const key = next && next.sheet && next.item && !next.off ? next.sheet + '\n' + next.item : null, was = cur ? cur.key : null;
      if (key === was) { ctx = next || null; return; }
      if (cur && cur.acts && !cur.done) record('leave');
      readMe();
      ctx = next || null;
      cur = key ? { key: key, acts: 0, done: false, nodes: {} } : null;
      if (key) record('open');
    }
    function left() {
      if (!on()) return;
      if (cur && cur.acts && !cur.done && !cur.left) { cur.left = true; record('leave'); }
      const held = batchOf(queue);
      if (held.length && Object.keys(status).some((c) => status[c] === true)) env.beacon(URL + 'events', JSON.stringify({ events: held }));
    }
    env.onHide(left);
    env.onStorage((k) => { if (k === KEY || k === null) readMe(); });

    function newPid() {
      const c = Array.from(env.random(12), (n) => ALPHABET[n % 32]).join('');
      return c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8, 12);
    }
    // agree to version `v` of the consent text; the number is made here and nowhere else
    function join(v, pid) {
      const old = readMe();
      me = { pid: pid && PID.test(pid) ? pid : (old ? old.pid : newPid()), v: Math.max(1, Math.floor(v) || 1), on: true };
      write(KEY, me);
      dead = false;
      Object.keys(status).forEach((k) => delete status[k]);
      return me.pid;
    }
    // no more records from now on; what was waiting to be sent is dropped
    function stop() {
      if (!readMe()) return;
      me.on = false; write(KEY, me);
      queue = []; persist();
      Object.keys(pending).forEach((k) => delete pending[k]);
      if (timer) { env.clearTimeout(timer); timer = null; }
    }
    // delete the record on the server, and then the study number here
    function forget() {
      if (!readMe()) return Promise.resolve(true);
      const pid = me.pid;
      stop();
      return env.fetch(URL + 'withdraw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pid: pid }), credentials: 'omit' }).then((res) => {
        if (res.status !== 200 && res.status !== 404) return false;      // 404: the study is dark, and holds nothing
        write(KEY, null);
        const keys = [];
        for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k && k.indexOf(QKEY) === 0) keys.push(k); }
        keys.forEach((k) => write(k, null));
        me = null;
        return true;
      }, () => false);
    }

    readMe();
    return { record: record, at: at, context: context, join: join, stop: stop, forget: forget, flush: flush,
      me: () => (readMe() ? { pid: me.pid, v: me.v, on: me.on } : null),
      state: () => ({ sid: sid, queued: queue.length, waiting: Object.keys(pending).reduce((n, k) => n + pending[k].length, 0), dead: dead, lost: lost, on: on() }) };
  }

  /* a short mark of a worksheet's text, so that a record says which state of the worksheet it was made on */
  function mark(text) {
    let h = 0x811c9dc5;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  root.ComposeStudyLog = { make: make, mark: mark };

  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    const none = { getItem: () => null, setItem: () => {}, removeItem: () => {}, key: () => null, length: 0 };
    let storage = none;
    try { storage = window.localStorage || none; } catch (e) { storage = none; }
    const hosted = String((window.COMPOSE_BUILD || {}).id || '').indexOf('hosted') === 0 && /^https?:$/.test(window.location.protocol);
    root.StudyLog = make({
      storage: storage,
      served: hosted && typeof window.fetch === 'function',
      version: window.COMPOSE_VERSION,
      now: () => Date.now(),
      fetch: (u, o) => window.fetch(u, o),
      beacon: (u, body) => { try { return !!navigator.sendBeacon && navigator.sendBeacon(u, new Blob([body], { type: 'application/json' })); } catch (e) { return false; } },
      bytes: (s) => { try { return new Blob([s]).size; } catch (e) { return s.length * 3; } },
      random: (n) => { const a = new Uint8Array(n); (window.crypto || window.msCrypto).getRandomValues(a); return a; },
      setTimeout: (f, ms) => window.setTimeout(f, ms),
      clearTimeout: (t) => window.clearTimeout(t),
      visible: () => document.visibilityState !== 'hidden',
      onVisible: (f) => document.addEventListener('visibilitychange', () => f(document.visibilityState !== 'hidden')),
      onHide: (f) => window.addEventListener('pagehide', f),
      onStorage: (f) => window.addEventListener('storage', (e) => f(e.key)),
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
