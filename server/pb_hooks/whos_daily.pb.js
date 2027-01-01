/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — the totals of the daily game (S222).

     POST /api/whos/daily   { day, what: start | you | it | quit | found, asked?, late?, help?, hint? }
       from the page at https://www.tstephen.com, for anyone. It adds one to that
       day's totals (collection whos_daily) and keeps nothing else: no record of
       the game, of who played, or of when. `it` is sent when the program gets
       there first, and `found` (S227) when that player gets there afterwards.
       `help` (S239) goes with `you` and `found` when the player had looked at who
       the program thought they were, and `hint` (S240) when they had only taken
       hints: those are counted among the others and apart.
     GET  /api/whos/daily/{day}   how everyone did on one of them (S243), for anyone:
       { took: { questions: people } }, or { few: true } until ENOUGH people have
       got there, so that a player is never set against a handful.
     GET  /api/whos/daily   the totals, for the page at /whos/. Only for the
       owner's account, the one that reads the feedback (users.feedback_admin).
       `days` are the rows of the page's own list up to today, as they stand in
       its daily.json, so that /whos/ can say who the footballers were. `friends`
       are the totals of the games between friends (S233, S238, whos_friends), and
       `now` is how many of those are waiting for a friend and under way. `asks`
       are the questions players have suggested (whos_asks.pb.js), and `shared`
       (S241) how many ordinary games players have shared (whos_games), how many of
       them in the last week, and how those against the program ended.
   =========================================================================== */
routerAdd('POST', '/api/whos/daily', (e) => {
  const START = Date.UTC(2026, 11, 28), MOST = 60;
  const b = e.requestInfo().body || {};
  const whole = (v, lo, hi) => typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi;
  // the day it is where the clocks are furthest ahead, so that nobody can fill days to come
  const newest = Math.floor((Date.now() + 14 * 3600e3 - START) / 864e5) + 1;
  if (!whole(b.day, 1, newest) || ['start', 'you', 'it', 'quit', 'found'].indexOf(b.what) === -1) return e.json(400, { error: 'That is not a daily game.' });
  if (b.what === 'you' && !whole(b.asked, 1, MOST)) return e.json(400, { error: 'That is not a daily game.' });

  $app.runInTransaction((app) => {
    let r = null;
    try { r = app.findFirstRecordByData('whos_daily', 'day', b.day); } catch (_) { r = null; }
    if (!r) { r = new Record(app.findCollectionByNameOrId('whos_daily')); r.set('day', b.day); r.set('wins', {}); }
    const add = (f) => r.set(f, r.getInt(f) + 1);
    add({ start: 'started', you: 'won', it: 'lost', quit: 'gave', found: 'found' }[b.what]);
    if (b.what === 'start' && b.late === true) add('late');
    const aid = b.help === true ? 'help' : b.hint === true ? 'hint' : '';
    if (aid && b.what === 'found') add(aid === 'help' ? 'found_helped' : 'found_hinted');
    if (b.what === 'you') {
      const into = aid ? aid + 's' : 'wins';
      let took = {};
      try { took = JSON.parse(r.getString(into) || '{}') || {}; } catch (_) { took = {}; }
      took[b.asked] = (took[b.asked] || 0) + 1;
      r.set(into, took);
      if (aid) add(aid === 'help' ? 'helped' : 'hinted');
    }
    if ((b.what === 'you' || b.what === 'found') && whole(b.asked, 1, MOST)) {
      let all = {};
      try { all = JSON.parse(r.getString('took') || '{}') || {}; } catch (_) { all = {}; }
      all[b.asked] = (all[b.asked] || 0) + 1;
      r.set('took', all);
    }
    app.save(r);
  });
  return e.json(200, { ok: true });
}, $apis.bodyLimit(1024));

routerAdd('GET', '/api/whos/daily/{day}', (e) => {
  const ENOUGH = 20, day = Number(e.request.pathValue('day'));
  if (!(day >= 1 && day <= 20000) || Math.floor(day) !== day) return e.json(404, { error: 'That is not a daily game.' });
  let took = {}, n = 0;
  try { took = JSON.parse($app.findFirstRecordByData('whos_daily', 'day', day).getString('took') || '{}') || {}; } catch (_) { took = {}; }
  for (const k in took) n += took[k];
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, n < ENOUGH ? { few: true } : { took: took });
});

routerAdd('GET', '/api/whos/daily', (e) => {
  if (!e.auth || e.auth.collection().name !== 'users') return e.json(401, { error: 'Sign in first.' });
  if (!e.auth.getBool('feedback_admin')) return e.json(403, { error: 'This account cannot see the totals.' });
  const totals = $app.findRecordsByFilter('whos_daily', 'day > 0', 'day', 0, 0).map((r) => {
    const took = (f) => { try { return JSON.parse(r.getString(f) || '{}') || {}; } catch (_) { return {}; } };
    return { day: r.getInt('day'), started: r.getInt('started'), late: r.getInt('late'), won: r.getInt('won'), lost: r.getInt('lost'), gave: r.getInt('gave'), found: r.getInt('found'), wins: took('wins'), helped: r.getInt('helped'), helps: took('helps'), found_helped: r.getInt('found_helped'), hinted: r.getInt('hinted'), hints: took('hints'), found_hinted: r.getInt('found_hinted') };
  });
  const COUNTS = ['made', 'picked', 'again', 'joined', 'finished', 'dropped', 'more', 'races', 'linked'], now = { waiting: 0, going: 0 }, lib = require(`${__hooks}/whos_rooms_lib.js`);
  const friends = $app.findRecordsByFilter('whos_friends', "day != ''", 'day', 0, 0).map((r) => { const d = { day: r.getString('day') }; for (const f of COUNTS) d[f] = r.getInt(f); return d; });
  for (const r of $app.findRecordsByFilter('whos_rooms', 'moved >= {:t}', '', 0, 0, { t: lib.before() })) {
    if (!lib.ready(r)) now.waiting++;
    else if (lib.json(r, 'ends').some((x) => !x)) now.going++;
  }
  const asks = $app.findRecordsByFilter('whos_asks', 'done = false', '-times,-last', 200, 0).map((r) => ({ id: r.id, text: r.getString('text'), times: r.getInt('times'), last: r.getString('last') }));
  const games = (where) => $app.countRecords('whos_games', where), ended = (how) => games($dbx.hashExp({ mode: 'play', result: how }));
  const shared = { games: $app.countRecords('whos_games'), week: games($dbx.exp('created >= {:t}', { t: new Date(Date.now() - 7 * 864e5).toISOString().replace('T', ' ') })), you: ended('you'), it: ended('it'), quit: ended('quit') };
  let days = [];
  try {
    const page = $os.getenv('WHOS_PAGE') || 'https://www.tstephen.com/whos-on-my-head';
    const got = $http.send({ url: page + '/daily.json', timeout: 5 });
    if (got.statusCode === 200 && Array.isArray(got.json.days)) days = got.json.days.slice(0, totals.length ? totals[totals.length - 1].day : 0);
  } catch (_) { /* the totals are worth having without the names */ }
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, { totals: totals, days: days, friends: friends, now: now, asks: asks, shared: shared });
});
