/* ===========================================================================
   COMPOSE — the attempt log (S163): what study.pb.js shares, and the one
   statement of what a record may hold. A passive module, require()d inside
   each handler, and read under Node by the suites (test/server.mjs, and the
   recorder's suite when it comes), so that the page and the server go by one
   validator. The design is in the Claude project, claude/attempt-log-design.md.

   A record is one act of a participant on an exercise. It names nobody: `pid`
   is a random study number made in the browser. checkEvent refuses any key it
   does not know, so nothing else can ride along.
   =========================================================================== */

// the acts recorded. `consent` and `gap` have no exercise: the first holds what a
// participant answered when agreeing, the second says records were dropped.
const KINDS = ['open', 'rule', 'answer', 'entry', 'lex', 'shift', 'raise', 'hint', 'show', 'pointer', 'reset', 'done', 'leave', 'types', 'convert', 'ref', 'consent', 'gap'];
const NO_EXERCISE = ['consent', 'gap', 'ref'];
const STATES = ['dark', 'open', 'closed'];

// a study number: three groups of four, in the letters and digits of the unlock codes (no L, O, 0, 1)
const PID = /^[A-KMNP-Z2-9]{4}-[A-KMNP-Z2-9]{4}-[A-KMNP-Z2-9]{4}$/;
const COHORT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;

// what is kept in a column of its own, and what goes into `d`
const TOP = ['pid', 'seq', 'sid', 't', 'kind', 'consent_v', 'app_v', 'cohort', 'sheet', 'sheet_h', 'item'];
const DATA = ['node', 'rule', 'input', 'want', 'verdict', 'why', 'n', 'ms', 'hint', 'ui', 'x'];
const MAX_BATCH = 50, MAX_EVENT = 8000;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max, min) => typeof v === 'string' && v.length <= max && v.length >= (min || 0);
const int = (v, lo, hi) => typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= lo && v <= hi;
const only = (o, keys) => Object.keys(o).every((k) => keys.indexOf(k) !== -1);
const opt = (o, k, test) => o[k] === undefined || test(o[k]);

/* '' when the record may be kept, and otherwise one word for what is wrong with it */
function checkEvent(ev) {
  if (!isObj(ev)) return 'shape';
  if (!only(ev, TOP.concat(DATA))) return 'keys';
  if (!str(ev.pid, 14) || !PID.test(ev.pid)) return 'pid';
  if (!int(ev.seq, 0, 1e9)) return 'seq';
  if (!str(ev.sid, 16) || !/^[a-z0-9]{6,16}$/.test(ev.sid)) return 'sid';
  if (!int(ev.t, 1.7e12, 4.2e12)) return 't';
  if (KINDS.indexOf(ev.kind) === -1) return 'kind';
  if (!int(ev.consent_v, 1, 999)) return 'consent';
  if (!str(ev.app_v, 20, 1) || !/^[0-9A-Za-z.+-]+$/.test(ev.app_v)) return 'app';
  if (!opt(ev, 'cohort', (v) => v === '' || (str(v, 80) && COHORT.test(v)))) return 'cohort';
  const needs = NO_EXERCISE.indexOf(ev.kind) === -1;
  if (needs ? !str(ev.sheet, 160, 1) : !opt(ev, 'sheet', (v) => str(v, 160))) return 'sheet';
  if (!opt(ev, 'sheet_h', (v) => v === '' || (str(v, 16) && /^[0-9a-f]{8,16}$/.test(v)))) return 'hash';
  if (needs ? !str(ev.item, 200, 1) : !opt(ev, 'item', (v) => str(v, 200))) return 'item';
  if (!opt(ev, 'node', (v) => isObj(v) && only(v, ['id', 'label', 'kids']) && opt(v, 'id', (s) => str(s, 80)) && opt(v, 'label', (s) => str(s, 80))
    && opt(v, 'kids', (a) => Array.isArray(a) && a.length <= 6 && a.every((s) => str(s, 300))))) return 'node';
  if (!opt(ev, 'rule', (v) => str(v, 40))) return 'rule';
  if (!opt(ev, 'input', (v) => str(v, 2000))) return 'input';
  if (!opt(ev, 'want', (v) => str(v, 4000))) return 'want';
  if (!opt(ev, 'verdict', (v) => str(v, 40))) return 'verdict';
  if (!opt(ev, 'why', (v) => str(v, 300))) return 'why';
  if (!opt(ev, 'n', (v) => int(v, 0, 100000))) return 'n';
  if (!opt(ev, 'ms', (v) => int(v, 0, 1e10))) return 'ms';
  if (!opt(ev, 'hint', (v) => int(v, 0, 20))) return 'hint';
  if (!opt(ev, 'ui', (v) => isObj(v) && only(v, ['band', 'focus', 'tiles', 'how', 'assess'])
    && opt(v, 'band', (s) => ['desktop', 'tablet', 'phone'].indexOf(s) !== -1)
    && opt(v, 'how', (s) => ['', 'typed', 'dragged', 'palette', 'mixed'].indexOf(s) !== -1)
    && ['focus', 'tiles', 'assess'].every((k) => opt(v, k, (b) => typeof b === 'boolean')))) return 'ui';
  // whatever else an act has to say: a few plain values under short names
  if (!opt(ev, 'x', (v) => isObj(v) && Object.keys(v).length <= 12 && Object.keys(v).every((k) => /^[a-z_]{1,20}$/.test(k)
    && (v[k] === null || typeof v[k] === 'boolean' || (typeof v[k] === 'number' && isFinite(v[k])) || str(v[k], 500))))) return 'x';
  if (JSON.stringify(ev).length > MAX_EVENT) return 'size';
  return '';
}

/* the record as it is stored: the columns, and `d` with what else it holds */
function row(ev) {
  const out = { d: {} };
  for (const k of TOP) out[k] = ev[k] === undefined ? '' : ev[k];
  for (const k of DATA) if (ev[k] !== undefined) out.d[k] = ev[k];
  return out;
}

/* the record as it is handed out: `participant` is the code, P001 onwards, and
   the study number is never in it, since the study number is what deletes a record */
const COLUMNS = ['participant', 'seq', 'sid', 't', 'at', 'kind', 'cohort', 'consent_v', 'app_v', 'sheet', 'sheet_h', 'item',
  'node', 'label', 'kids', 'rule', 'input', 'want', 'verdict', 'why', 'n', 'ms', 'hint', 'band', 'focus', 'tiles', 'how', 'assess', 'x'];
function told(stored, code) {
  const d = stored.d || {}, out = { participant: code };
  for (const k of ['seq', 'sid', 't', 'at', 'kind', 'cohort', 'consent_v', 'app_v', 'sheet', 'sheet_h', 'item']) out[k] = stored[k];
  for (const k of DATA) if (d[k] !== undefined) out[k] = d[k];
  return out;
}
const csvq = (s) => { s = String(s == null ? '' : s); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function csvRow(o) {
  const node = o.node || {}, ui = o.ui || {};
  const flat = Object.assign({}, o, { node: node.id, label: node.label, kids: (node.kids || []).join(' | '),
    band: ui.band, focus: ui.focus, tiles: ui.tiles, how: ui.how, assess: ui.assess, x: o.x ? JSON.stringify(o.x) : '' });
  return COLUMNS.map((k) => csvq(flat[k])).join(',');
}
const code = (n) => 'P' + (n < 1000 ? ('00' + n).slice(-3) : String(n));

/* ---- what needs the server: `app` is $app, `e` the request ---------------- */

// json fields come back as raw bytes in the hook VM
function json(r, name) {
  try { const v = r.get(name); return JSON.parse(typeof v === 'string' ? v : toString(v)) || {}; } catch (err) { return {}; }
}
const iso = (dt) => String(dt || '').replace(' ', 'T');

// the one record of study_settings; null where the migration has not run
function settings(app) {
  try { return app.findFirstRecordByFilter('study_settings', "id != ''"); } catch (err) { return null; }
}
// dark: the routes are not there. open: records are taken. closed: no more are, and the rest still answers.
function stateOf(app) {
  const s = settings(app), st = s ? s.getString('state') : 'dark';
  return STATES.indexOf(st) === -1 ? 'dark' : st;
}
// The leaflet says that no address is kept. PocketBase's own log of requests can
// keep one, so no record is taken while it does.
function logsAddresses(app) {
  try { return app.settings().logs.logIP !== false; } catch (err) { return true; }
}
// a cohort is a class's slug or a study code. A record with no cohort is the
// public site's, which is invited or not as a whole.
function invited(app, cohort) {
  if (!cohort) { const s = settings(app); return !!s && s.getBool('public'); }
  try { return app.findFirstRecordByFilter('study_cohorts', 'cohort = {:c}', { c: cohort }).getBool('invited'); } catch (err) { return false; }
}
// the cohorts whose records are held back: those with a release date still to come
function held(app) {
  const now = new Date().getTime(), out = [];
  for (const c of app.findRecordsByFilter('study_cohorts', "release != ''", '', 0, 0)) {
    const at = new Date(iso(c.getString('release'))).getTime();
    if (isFinite(at) && at > now) out.push(c.getString('cohort'));
  }
  return out;
}
// a filter that leaves the held cohorts out, with its parameters
function released(app) {
  const params = {}, parts = [];
  held(app).forEach((c, i) => { params['h' + i] = c; parts.push('cohort != {:h' + i + '}'); });
  return { filter: parts.length ? parts.join(' && ') : "id != ''", params: params, held: parts.length };
}
function mayExport(e) {
  return !!e.auth && e.auth.collection().name === 'users' && e.auth.getBool('study_admin');
}
// study number → code, for every participant
function codes(app) {
  const m = {};
  for (const p of app.findRecordsByFilter('study_participants', "id != ''", '', 0, 0)) m[p.getString('pid')] = p.getString('code');
  return m;
}
function stored(r) {
  return { pid: r.getString('pid'), seq: r.getInt('seq'), sid: r.getString('sid'), t: r.getInt('t'), at: iso(r.getString('at')), kind: r.getString('kind'),
    cohort: r.getString('cohort'), consent_v: r.getInt('consent_v'), app_v: r.getString('app_v'), sheet: r.getString('sheet'), sheet_h: r.getString('sheet_h'),
    item: r.getString('item'), d: json(r, 'd') };
}

// one page of the log as it is handed out: sorted by the server's clock, the held cohorts left out
function exportPage(app, e) {
  const q = e.requestInfo().query, skip = Math.max(0, parseInt(q.skip, 10) || 0), limit = Math.min(20000, Math.max(1, parseInt(q.limit, 10) || 5000));
  const rel = released(app), codeOf = codes(app);
  const recs = app.findRecordsByFilter('study_events', rel.filter, 'at,pid,sid,seq', limit + 1, skip, rel.params);
  const rows = recs.slice(0, limit).map((r) => { const s = stored(r); return told(s, codeOf[s.pid] || 'P000'); });
  return { rows: rows, more: recs.length > limit, held: rel.held };
}
// what every export route asks first: null when it may go on, and otherwise the answer to give
function exportRefusal(app, e) {
  if (stateOf(app) === 'dark') throw new NotFoundError();
  if (!e.auth) return e.json(401, { error: 'Sign in first.' });
  if (!mayExport(e)) return e.json(403, { error: 'This is for the account that runs the study.' });
  return null;
}

module.exports = { KINDS, NO_EXERCISE, STATES, PID, COHORT, TOP, DATA, COLUMNS, MAX_BATCH, MAX_EVENT, checkEvent, row, told, csvRow, code,
  json, iso, settings, stateOf, logsAddresses, invited, held, released, mayExport, codes, stored, exportPage, exportRefusal };
