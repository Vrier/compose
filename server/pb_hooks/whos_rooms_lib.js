/* Who's on my head? between two people (S230): what the routes in
   whos_rooms.pb.js share. Required inside each handler, since a handler runs in
   a VM of its own. */
const HOURS = 48;                        // a game goes this long after its last move
const MOST = 100;                        // questions one player can ask in a game
const MAX_HELD = 5000;                   // games held at once, so that a flood cannot fill the disk
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const whole = (v, lo, hi) => typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi;
const player = (v) => whole(v, 0, 20000);
const now = () => new Date().toISOString().replace('T', ' ');
const before = () => new Date(Date.now() - HOURS * 3600e3).toISOString().replace('T', ' ');
const json = (r, f) => { try { return JSON.parse(r.getString(f)); } catch (_) { return []; } };
const refuse = (e, status, error, more) => e.json(status, Object.assign({ error: error }, more || {}));

/* the game with this code, or null once it is over its time */
function room(app, code) {
  if (typeof code !== 'string') return null;
  const c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 6) return null;
  let r = null;
  try { r = app.findFirstRecordByData('whos_rooms', 'code', c); } catch (_) { return null; }
  return r.getString('moved') < before() ? null : r;
}
/* whose key this is: 0, 1, or -1 */
function seat(r, key) {
  if (typeof key !== 'string' || key.length !== 24) return -1;
  return json(r, 'keys').indexOf($security.sha256(key));
}
const ready = (r) => json(r, 'keys').length === 2 && json(r, 'heads').every((h) => h >= 0);
/* who is to ask: the other of the two, unless they have finished; -1 when nobody is */
function turn(r) {
  if (!ready(r)) return -1;
  const log = json(r, 'log'), ends = json(r, 'ends');
  let t = log.length ? 1 - log[log.length - 1][0] : r.getInt('first');
  if (ends[t]) t = 1 - t;
  return ends[t] ? -1 : t;
}
/* the game as one of the two may see it. Their own footballer is only lightly
   hidden: the page needs him to answer their questions, as in the daily game */
function view(r, me) {
  const heads = json(r, 'heads'), t = turn(r);
  return {
    code: r.getString('code'), how: r.getString('how'), ready: ready(r), first: r.getInt('first') === me ? 'you' : 'it',
    turn: t < 0 ? '' : t === me ? 'you' : 'it', seen: heads[1 - me], hid: heads[me] < 0 ? -1 : heads[me] ^ 10847,
    log: json(r, 'log').map((m) => [m[0] === me ? 1 : 0].concat(m.slice(1))),
    ends: me === 0 ? json(r, 'ends') : json(r, 'ends').slice().reverse(), next: r.getString('next'),
  };
}
/* one more in that day's totals (S233): made, picked, again, joined, finished, dropped */
function tally(app, fields) {
  const day = now().slice(0, 10);
  let r = null;
  try { r = app.findFirstRecordByData('whos_friends', 'day', day); } catch (_) { r = new Record(app.findCollectionByNameOrId('whos_friends')); r.set('day', day); }
  for (const f of fields) r.set(f, r.getInt(f) + 1);
  app.save(r);
}
module.exports = { HOURS, MOST, MAX_HELD, LETTERS, whole, player, now, before, json, refuse, room, seat, ready, turn, view, tally };
