/* ===========================================================================
   DACE — shared helpers for dace.pb.js, require()d INSIDE handlers (each hook
   handler runs in an isolated VM; only .pb.js files auto-register, so this
   plain .js file is a passive module, like compose_serve_lib.js).
   =========================================================================== */
module.exports = {
  // 1–7 on the rated cards (since migration 1751700013); acceptable / unacceptable on
  // the Yes / No card; marginal only in answers given before the 1–7 scale
  RESPONSES: ['1', '2', '3', '4', '5', '6', '7', 'acceptable', 'marginal', 'unacceptable', 'cant_judge'],
  KINDS: ['judge', 'flag', 'unflag', 'reading', 'unreading', 'note', 'sentence', 'nominal'],
  // the event log's CSV columns (events.csv and the per-judge judgements.csv)
  EVENT_COLUMNS: ['event_id', 'judge', 'verb', 'feature', 'kind', 'response', 'item', 'frame_v', 'sentence', 'gold', 'repeat', 'at'],

  // json fields come back as raw bytes in the hook VM — parse them
  dataOf: function (r) {
    try { const v = r.get('data'); return JSON.parse(typeof v === 'string' ? v : toString(v)) || {}; } catch (_) { return {}; }
  },

  csvq: function (s) {
    s = String(s == null ? '' : s);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  },

  // PocketBase DateTime ("2026-10-07 12:00:00.000Z") → ISO 8601
  iso: function (dt) {
    const s = String(dt || '');
    return s ? s.replace(' ', 'T') : '';
  },

  // user id → judge code, for every judge
  codeMap: function (app) {
    const m = {};
    for (const u of app.findRecordsByFilter('users', "judge_code != ''", '', 0, 0)) m[u.id] = u.getString('judge_code');
    return m;
  },

  // the two kinds of judge (migration 1751700023), as filters on users and on events
  PANEL: "judge = true && dace_tier != 'volunteer'",
  VOLUNTEERS: "judge = true && dace_tier = 'volunteer'",
  PANEL_EVENTS: "user.dace_tier != 'volunteer'",
  VOLUNTEER_EVENTS: "user.dace_tier = 'volunteer'",
  isVolunteer: function (u) { return u.getBool('judge') && u.getString('dace_tier') === 'volunteer'; },

  // the next free code: J01, J02 … for the panel, V001, V002 … for volunteers (max + 1,
  // so a deleted judge's code is used again only if it was the last)
  nextJudgeCode: function (app, volunteer) {
    const letter = volunteer ? 'V' : 'J';
    let max = 0;
    for (const u of app.findRecordsByFilter('users', 'judge_code ~ {:c}', '', 0, 0, { c: letter + '%' })) {
      const n = parseInt(u.getString('judge_code').slice(1), 10);
      if (n > max) max = n;
    }
    return letter + String(max + 1).padStart(volunteer ? 3 : 2, '0');
  },

  // give a judge a code if they have none yet (accounts made judges in the dashboard)
  ensureJudgeCode: function (app, userId) {
    const u = app.findRecordById('users', userId);
    if (u.getString('judge_code')) return u.getString('judge_code');
    const code = module.exports.nextJudgeCode(app, module.exports.isVolunteer(u));
    u.set('judge_code', code);
    app.save(u);
    return code;
  },

  // apply one event to a cache record's data (format v2); repeats never reach here
  applyEvent: function (d, ev, at) {
    d.v = 2;
    d.r = d.r || {}; d.flags = d.flags || {}; d.t = d.t || {}; d.notes = d.notes || {};
    const fk = ev.getString('feature'), resp = ev.getString('response');
    switch (ev.getString('kind')) {
      case 'judge':
        if (resp === 'clear') { delete d.r[fk]; delete d.t[fk]; }
        else { d.r[fk] = resp; d.t[fk] = at; }
        break;
      case 'flag': d.flags[fk] = true; break;
      case 'unflag': delete d.flags[fk]; break;
      case 'reading': d.alt = d.alt || {}; d.alt[fk] = true; break; // better on another reading
      case 'unreading': if (d.alt) delete d.alt[fk]; break;
      case 'note': if (resp) d.notes[fk] = resp; else delete d.notes[fk]; break;
      case 'sentence': if (resp) d.sentence = resp; else delete d.sentence; break;
      case 'nominal': if (resp) d.nominal = resp; else delete d.nominal; break;
    }
    return d;
  },

  // the register's rows (judges.csv and volunteers.csv have the same columns)
  REGISTER_COLUMNS: ['judge', 'variety', 'linguist', 'consent_publish', 'joined', 'events', 'cells', 'last_activity'],
  standing: function (app, u) {
    const lib = module.exports;
    let cells = 0, flagged = 0, last = '', records = 0;
    for (const r of app.findRecordsByFilter('dace_judgements', 'user = {:u}', '', 0, 0, { u: u.id })) {
      const d = lib.dataOf(r);
      records++;
      cells += Object.keys(d.r || {}).length;
      flagged += Object.keys(d.flags || {}).length;
      const at = lib.iso(r.get('updated'));
      if (at > last) last = at;
    }
    return { cells, flagged, records, last, events: app.countRecords('dace_events', $dbx.hashExp({ user: u.id })) };
  },
  registerCsv: function (app, filter) {
    const lib = module.exports, q = lib.csvq;
    const lines = [lib.REGISTER_COLUMNS.join(',')];
    for (const j of app.findRecordsByFilter('users', filter + " && judge_code != ''", 'judge_code', 0, 0)) {
      const s = lib.standing(app, j);
      lines.push([q(j.getString('judge_code')), q(j.getString('variety')), j.getBool('linguist') ? '1' : '0',
        j.getBool('consent_publish') ? '1' : '0', q(lib.iso(j.get('created')).slice(0, 10)),
        String(s.events), String(s.cells), q(s.last)].join(','));
    }
    return lines.join('\n') + '\n';
  },
  eventsCsv: function (app, filter, params) {
    const lib = module.exports, codeOf = lib.codeMap(app);
    const lines = [lib.EVENT_COLUMNS.join(',')];
    lib.eachEvent(app, filter, params, (ev) => lines.push(lib.eventRow(ev, codeOf)));
    return lines.join('\n') + '\n';
  },
  // null if the caller may read every judge's data, else { status, error } for the route to
  // send. (e.json() itself answers null, so a helper that sent the refusal and returned what
  // it got back would let the route go on.)
  refusal: function (e) {
    if (!e.auth) return { status: 401, error: 'sign in first' };
    if (!e.auth.getBool('dace_admin')) return { status: 403, error: 'not a DACE admin' };
    return null;
  },
  sendCsv: function (e, name, text) {
    e.response.header().set('Cache-Control', 'no-store');
    e.response.header().set('Content-Disposition', 'attachment; filename="' + name + '"');
    return e.blob(200, 'text/csv; charset=utf-8', toBytes(text));
  },

  eventRow: function (ev, codeOf) {
    const q = module.exports.csvq;
    return [
      q(ev.id), q(codeOf[ev.getString('user')] || ''), q(ev.getString('verb')), q(ev.getString('feature')),
      q(ev.getString('kind')), q(ev.getString('response')), q(ev.getString('item')), String(ev.getInt('frame_v')),
      q(ev.getString('sentence')), ev.getBool('gold') ? '1' : '0', ev.getBool('repeat') ? '1' : '0',
      q(module.exports.iso(ev.get('at'))),
    ].join(',');
  },

  // every event matching filter, oldest first, in pages (the log can be large)
  eachEvent: function (app, filter, params, fn) {
    const PAGE = 5000;
    for (let off = 0; ; off += PAGE) {
      const page = app.findRecordsByFilter('dace_events', filter, 'at,created,id', PAGE, off, params || {});
      for (const ev of page) fn(ev);
      if (page.length < PAGE) break;
    }
  },

  // Two answers can be compared only if they are on the same scale (both ratings, or
  // both not). Ratings agree if they are at most one point apart; the rest, if equal.
  isRating: function (x) { return /^[1-7]$/.test(String(x)); },
  comparable: function (a, b) { return module.exports.isRating(a) === module.exports.isRating(b); },
  agrees: function (a, b) { return module.exports.isRating(a) ? Math.abs(Number(a) - Number(b)) <= 1 : a === b; },
  // one cell's comparable pairs of judges: [[emailA, emailB, agree], …]
  cellPairs: function (values) {
    const lib = module.exports, es = Object.keys(values).sort(), out = [];
    for (let i = 0; i < es.length; i++) for (let k = i + 1; k < es.length; k++) {
      if (lib.comparable(values[es[i]], values[es[k]])) out.push([es[i], es[k], lib.agrees(values[es[i]], values[es[k]])]);
    }
    return out;
  },

  // cell (verb|feature) → { verb, feature, values: { <email>: response } } over every
  // panel judge's current responses (cache v2); cant_judge is not a value to agree on
  agreementCells: function (app) {
    const lib = module.exports;
    const judges = app.findRecordsByFilter('users', lib.PANEL, 'email', 0, 0);
    const cells = {};
    for (const j of judges) {
      const recs = app.findRecordsByFilter('dace_judgements', 'user = {:u}', '', 0, 0, { u: j.id });
      for (const r of recs) {
        const resp = lib.dataOf(r).r || {};
        for (const fk of Object.keys(resp)) {
          if (resp[fk] === 'cant_judge') continue;
          const key = r.getString('verb') + '|' + fk;
          if (!cells[key]) cells[key] = { verb: r.getString('verb'), feature: fk, values: {} };
          cells[key].values[j.getString('email')] = resp[fk];
        }
      }
    }
    return { emails: judges.map((j) => j.getString('email')), cells };
  },
};
