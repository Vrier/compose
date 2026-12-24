/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — the attempt log (S163): the routes. study_lib.js says what a
   record may hold; migration 1751700017 has the collections.

   While study_settings.state is dark every route here answers 404, as a route
   that is not there does, so this can be deployed before the study is
   approved. The owner opens it in the admin dashboard (DEPLOY.md, The study).

     GET  /api/compose/study/status?cohort=       whether records are taken, the
          version of the consent text, and whether that cohort (or, with none,
          the public site) is invited. It does not list the cohorts: a class's
          slug is its address.
     POST /api/compose/study/events { events }    up to 50 records of one
          participant. Each is checked on its own: what is sound is kept, what
          is held already is counted, and what is refused comes back with a
          word for why, so that one bad record does not hold up the rest.
     POST /api/compose/study/withdraw { pid }     deletes every record of that
          study number. Open after the study has closed too.
     GET  /api/compose/study/events.jsonl, events.csv, participants.csv
          for an account with study_admin: by code, never by study number,
          with the cohorts whose release date is still to come left out.
          ?skip= and ?limit= (5,000, at most 20,000) page through the log;
          X-Study-More says whether there is more.

   No account is looked at, and a request that carries one is refused: the
   log is not to be tied to an account, in the request log either.
   =========================================================================== */
routerAdd('GET', '/api/compose/study/status', (e) => {
  const lib = require(`${__hooks}/study_lib.js`);
  const state = lib.stateOf($app);
  if (state === 'dark') throw new NotFoundError();
  const s = lib.settings($app), asked = String(e.requestInfo().query.cohort || '');
  const open = state === 'open' && !lib.logsAddresses($app);
  const invited = open && (asked === '' ? lib.invited($app, '') : lib.COHORT.test(asked) && lib.invited($app, asked));
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, { open: open, consent_v: s.getInt('consent_v') || 1, cohort: asked, invited: !!invited });
});

routerAdd('POST', '/api/compose/study/events', (e) => {
  const lib = require(`${__hooks}/study_lib.js`);
  const MAX_HELD = 3000000;
  const state = lib.stateOf($app);
  if (state === 'dark') throw new NotFoundError();
  if (state === 'closed') return e.json(410, { error: 'The study has closed.' });
  if (e.auth || e.request.header.get('Authorization')) return e.json(400, { error: 'A record is sent with no account.' });
  if (lib.logsAddresses($app)) return e.json(503, { error: 'The study is not taking records.' });

  const list = (e.requestInfo().body || {}).events;
  if (!Array.isArray(list) || !list.length || list.length > lib.MAX_BATCH) return e.json(400, { error: 'A batch holds 1 to ' + lib.MAX_BATCH + ' records.' });
  const pid = list[0] && list[0].pid;
  if (typeof pid !== 'string' || !lib.PID.test(pid)) return e.json(400, { error: 'That is not a study number.' });
  if (list.some((ev) => !ev || ev.pid !== pid)) return e.json(400, { error: 'A batch is one participant\'s.' });

  const good = [], refused = [], gate = {};
  for (const ev of list) {
    const why = lib.checkEvent(ev);
    if (why) { refused.push({ seq: typeof ev.seq === 'number' ? ev.seq : null, why: why }); continue; }
    const c = ev.cohort || '';
    if (gate[c] === undefined) gate[c] = lib.invited($app, c);
    if (!gate[c]) { refused.push({ seq: ev.seq, why: 'cohort' }); continue; }
    good.push(lib.row(ev));
  }
  let kept = 0, had = 0;
  if (good.length) {
    if ($app.countRecords('study_events') >= MAX_HELD) return e.json(503, { error: 'The study is not taking records.' });
    $app.runInTransaction((tx) => {
      let p = null;
      try { p = tx.findFirstRecordByFilter('study_participants', 'pid = {:p}', { p: pid }); } catch (err) { p = null; }
      if (!p) {
        const s = lib.settings(tx), n = s.getInt('next_code') || 1;
        p = new Record(tx.findCollectionByNameOrId('study_participants'));
        p.set('pid', pid); p.set('code', lib.code(n)); p.set('cohort', good[0].cohort); p.set('consent_v', good[0].consent_v); p.set('first', new DateTime());
        tx.save(p);
        s.set('next_code', n + 1);
        tx.save(s);
      }
      // a record is one of a page load (sid) by its count there (seq): what is held of each page load in the batch
      const span = {}, have = {};
      for (const g of good) { const w = span[g.sid] || (span[g.sid] = { lo: g.seq, hi: g.seq }); if (g.seq < w.lo) w.lo = g.seq; if (g.seq > w.hi) w.hi = g.seq; }
      for (const sid in span) {
        for (const r of tx.findRecordsByFilter('study_events', 'pid = {:p} && sid = {:s} && seq >= {:lo} && seq <= {:hi}', '', 0, 0, { p: pid, s: sid, lo: span[sid].lo, hi: span[sid].hi })) have[sid + ':' + r.getInt('seq')] = true;
      }
      const col = tx.findCollectionByNameOrId('study_events'), at = new DateTime();
      for (const g of good) {
        const key = g.sid + ':' + g.seq;
        if (have[key]) { had++; continue; }
        have[key] = true;
        const r = new Record(col);
        for (const k of lib.TOP) r.set(k, g[k]);
        r.set('d', g.d);
        r.set('at', at);
        tx.save(r);
        kept++;
      }
    });
  }
  return e.json(200, { ok: true, kept: kept, had: had, refused: refused });
}, $apis.bodyLimit(64 * 1024));

routerAdd('POST', '/api/compose/study/withdraw', (e) => {
  const lib = require(`${__hooks}/study_lib.js`);
  if (lib.stateOf($app) === 'dark') throw new NotFoundError();
  if (e.auth || e.request.header.get('Authorization')) return e.json(400, { error: 'A record is deleted with no account.' });
  const pid = (e.requestInfo().body || {}).pid;
  if (typeof pid !== 'string' || !lib.PID.test(pid)) return e.json(400, { error: 'That is not a study number.' });
  // the answer is the same whether or not the number had records, so that it tells a guesser nothing
  $app.runInTransaction((tx) => {
    tx.db().newQuery('DELETE FROM study_events WHERE pid = {:pid}').bind({ pid: pid }).execute();
    tx.db().newQuery('DELETE FROM study_participants WHERE pid = {:pid}').bind({ pid: pid }).execute();
  });
  return e.json(200, { ok: true });
}, $apis.bodyLimit(1024));

// ---- the exports, for the account that runs the study -----------------------
routerAdd('GET', '/api/compose/study/events.jsonl', (e) => {
  const lib = require(`${__hooks}/study_lib.js`);
  const no = lib.exportRefusal($app, e);
  if (no) return no;
  const page = lib.exportPage($app, e);
  e.response.header().set('Cache-Control', 'no-store');
  e.response.header().set('X-Study-More', page.more ? '1' : '0');
  e.response.header().set('X-Study-Held', String(page.held));
  return e.blob(200, 'application/x-ndjson; charset=utf-8', toBytes(page.rows.map((r) => JSON.stringify(r)).join('\n') + (page.rows.length ? '\n' : '')));
});

routerAdd('GET', '/api/compose/study/events.csv', (e) => {
  const lib = require(`${__hooks}/study_lib.js`);
  const no = lib.exportRefusal($app, e);
  if (no) return no;
  const page = lib.exportPage($app, e);
  e.response.header().set('Cache-Control', 'no-store');
  e.response.header().set('X-Study-More', page.more ? '1' : '0');
  e.response.header().set('X-Study-Held', String(page.held));
  e.response.header().set('Content-Disposition', 'attachment; filename="study_events.csv"');
  return e.blob(200, 'text/csv; charset=utf-8', toBytes([lib.COLUMNS.join(',')].concat(page.rows.map(lib.csvRow)).join('\n') + '\n'));
});

routerAdd('GET', '/api/compose/study/participants.csv', (e) => {
  const lib = require(`${__hooks}/study_lib.js`);
  const no = lib.exportRefusal($app, e);
  if (no) return no;
  // a participant is listed by what is released of them: one whose records are all held back is left out
  const rel = lib.released($app), lines = ['participant,cohort,consent_v,first,last,records'];
  for (const p of $app.findRecordsByFilter('study_participants', "id != ''", 'code', 0, 0)) {
    const params = Object.assign({ p: p.getString('pid') }, rel.params), where = 'pid = {:p} && (' + rel.filter + ')';
    const n = $app.countRecords('study_events', $dbx.exp(where.replace(/&&/g, 'AND'), params));
    if (!n) continue;
    const first = $app.findRecordsByFilter('study_events', where, 'at', 1, 0, params)[0], last = $app.findRecordsByFilter('study_events', where, '-at', 1, 0, params)[0];
    lines.push([p.getString('code'), first.getString('cohort'), p.getInt('consent_v'), lib.iso(first.getString('at')), lib.iso(last.getString('at')), n].join(','));
  }
  e.response.header().set('Cache-Control', 'no-store');
  e.response.header().set('X-Study-Held', String(rel.held));
  e.response.header().set('Content-Disposition', 'attachment; filename="study_participants.csv"');
  return e.blob(200, 'text/csv; charset=utf-8', toBytes(lines.join('\n') + '\n'));
});
