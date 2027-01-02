/* Who's on my head? between two people (S230) or up to four (S238): what the
   routes in whos_rooms.pb.js share. Required inside each handler, since a handler runs in
   a VM of its own. */
const HOURS = 48;                        // a game goes this long after its last move
const MOST = 100;                        // questions one player can ask in a game
const HINTS = 60;                        // hints one player can take where there is no limit
const SKIP = 60;                         // seconds without a move before the others can skip somebody
const MAX_HELD = 5000;                   // games held at once, so that a flood cannot fill the disk
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const whole = (v, lo, hi) => typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi;
const player = (v) => whole(v, 0, 20000);
const now = () => new Date().toISOString().replace('T', ' ');
const before = () => new Date(Date.now() - HOURS * 3600e3).toISOString().replace('T', ' ');
const json = (r, f) => { try { return JSON.parse(r.getString(f)) || []; } catch (_) { return []; } };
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
/* whose key this is: a seat, from 0, or -1 */
function seat(r, key) {
  if (typeof key !== 'string' || key.length !== 24) return -1;
  return json(r, 'keys').indexOf($security.sha256(key));
}
/* a game made by a page from before S238 has no seats, and is for two */
const early = (r) => r.getInt('seats') === 0;
const ready = (r) => !early(r) ? r.getBool('started') : json(r, 'keys').length === 2 && json(r, 'heads').every((h) => h >= 0);
/* who is to ask: the other of the two, unless they have finished; -1 when nobody is */
function turn(r) {
  if (!ready(r)) return -1;
  if (!early(r)) return r.getInt('at');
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
/* S238: the game as one player may see it. Before it has begun nobody sees a
   footballer. In a race the others' questions are only counted until you have
   finished, and their footballer is yours, so he is not shown */
function table(r, me) {
  const n = json(r, 'keys').length, on = ready(r), race = r.getString('how') === 'race', old = early(r);
  const heads = json(r, 'heads'), ends = json(r, 'ends'), log = json(r, 'log'), done = on && !!ends[me];
  const each = (f) => { const out = []; for (let i = 0; i < n; i++) out.push(f(i)); return out; };
  return {
    v: 2, code: r.getString('code'), how: r.getString('how'), seats: old ? 2 : r.getInt('seats'), me: me, ready: on,
    cols: old ? each((i) => i) : json(r, 'cols'), score: old ? each(() => 0) : json(r, 'score'), first: race ? -1 : r.getInt('first'), turn: turn(r),
    heads: each((i) => !on ? -1 : i === me ? heads[i] ^ 10847 : race && !done ? -1 : heads[i]), ends: each((i) => on ? ends[i] : ''),
    asked: each((i) => log.filter((m) => m[0] === i).length), log: race && !done ? log.filter((m) => m[0] === me) : log,
    link: done && !old ? r.getInt('link') : -1, idle: old ? each(() => 0) : json(r, 'idle'), hints: r.getInt('hints'), used: json(r, 'used'), pool: old ? -1 : r.getInt('pool'), still: Math.max(0, Math.floor((Date.now() - new Date(r.getString('moved').replace(' ', 'T')).getTime()) / 1000)), next: r.getString('next'),
  };
}
const see = (r, me, b) => (b.v === 2 ? table(r, me) : view(r, me));
/* who asks after seat s. Whoever has finished is passed over, and so is anybody skipped
   twice running, unless only they are left */
function pass(r, s) {
  const ends = json(r, 'ends'), idle = json(r, 'idle'), n = ends.length;
  for (const all of [false, true]) for (let k = 1; k <= n; k++) { const i = (s + k) % n; if (!ends[i] && (all || !(idle[i] > 1))) return i; }
  return -1;
}
/* who has won a game: whoever got there in the fewest questions, and all of them if that is a tie */
function won(r) {
  const log = json(r, 'log'), ends = json(r, 'ends'), took = ends.map((e, i) => (e === 'found' ? log.filter((m) => m[0] === i).length : 1e9)), least = Math.min.apply(null, took);
  return took.map((x) => x < 1e9 && x === least);
}
/* the last has joined, or whoever made the game has said to begin: the footballers go on the heads */
function begin(app, r) {
  const n = json(r, 'keys').length, how = r.getString('how'), given = json(r, 'heads'), picks = json(r, 'picks'), prev = json(r, 'prev'), heads = [], ends = [], idle = [];
  for (let i = 0; i < n; i++) { heads.push(how === 'race' ? given[0] : how === 'pick' ? picks[(i + n - 1) % n] : given[i]); ends.push(''); idle.push(0); }
  const old = r.getString('old') ? room(app, r.getString('old')) : null;
  let first = Math.floor(Math.random() * n), score = ends.map(() => 0);
  if (old) {
    const was = json(old, 'ends').length, next = (old.getInt('first') + 1) % was, w = won(old), had = early(old) ? [0, 0] : json(old, 'score');
    if (prev.indexOf(next) !== -1) first = prev.indexOf(next);                  // whoever asked second last time asks first
    score = prev.map((p) => (p < 0 ? 0 : (had[p] || 0) + (w[p] ? 1 : 0)));
  }
  r.set('seats', n); r.set('heads', heads); r.set('ends', ends); r.set('idle', idle); r.set('score', score); r.set('first', first);
  r.set('at', how === 'race' ? -1 : first); r.set('started', true);
  if (n > 2) tally(app, ['more']);
}
/* a colour nobody has: the one they had last time if it is free */
function colour(taken, want) {
  if (whole(want, 0, 3) && taken.indexOf(want) === -1) return want;
  return [0, 1, 2, 3].filter((c) => taken.indexOf(c) === -1)[0];
}
/* one more in that day's totals (S233, S238): made, picked, again, joined, finished, dropped, more, races, linked */
function tally(app, fields) {
  const day = now().slice(0, 10);
  let r = null;
  try { r = app.findFirstRecordByData('whos_friends', 'day', day); } catch (_) { r = new Record(app.findCollectionByNameOrId('whos_friends')); r.set('day', day); }
  for (const f of fields) r.set(f, r.getInt(f) + 1);
  app.save(r);
}
module.exports = { HOURS, MOST, HINTS, MAX_HELD, LETTERS, SKIP, whole, player, now, before, json, refuse, room, seat, early, ready, turn, view, table, see, pass, won, begin, colour, tally };
