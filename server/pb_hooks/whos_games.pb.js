/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — POST /api/whos/games (S125), from another origin
   (https://www.tstephen.com). Open to anyone. The body is read key by key and
   only numbers and fixed words are kept, so no text a person typed can reach
   the database. Rate-limited, and at most MAX_HELD games are held, so that a
   flood cannot fill the disk.

   GET /api/whos/games says whether games are being taken, for the page to
   know whether to offer the switch. It says nothing about the games.
   =========================================================================== */
routerAdd('GET', '/api/whos/games', (e) => {
  const MAX_HELD = 50000;
  return e.json(200, { taking: $app.countRecords('whos_games') < MAX_HELD });
});

routerAdd('POST', '/api/whos/games', (e) => {
  const MAX_HELD = 50000, MAX_ASKED = 60, MAX_NUMBER = 20000;
  const body = e.requestInfo().body || {};
  const refuse = () => e.json(400, { error: 'That is not a game.' });
  const number = (v) => typeof v === 'number' && Math.floor(v) === v && v >= -1 && v <= MAX_NUMBER;
  const word = (v, words) => typeof v === 'string' && words.indexOf(v) !== -1;

  const RESULTS = { play: ['you', 'it', 'quit'], help: ['found', 'told', 'gave_up'] };
  if (!word(body.mode, ['play', 'help']) || !word(body.result, RESULTS[body.mode])) return refuse();
  if (typeof body.gid !== 'string' || !/^[a-z0-9]{12,24}$/.test(body.gid)) return refuse();
  if (typeof body.data !== 'string' || !/^[0-9]{4}-[0-9]{2}(-[0-9]{2})?$/.test(body.data)) return refuse();

  const g = body.game && typeof body.game === 'object' ? body.game : null;
  if (!g || !number(g.card) || !number(g.mine) || !number(g.truth)) return refuse();
  if (!word(g.first, body.mode === 'play' ? ['you', 'it'] : ['unknown']) || !word(g.only, ['all', 'active', 'pl'])) return refuse();
  if (!number(g.temp) || g.temp < 0 || g.temp > 4) return refuse();
  const asked = (list) => {
    if (!Array.isArray(list) || list.length > MAX_ASKED) return null;
    const out = [];
    for (const q of list) {
      if (!Array.isArray(q) || q.length !== 3) return null;
      if (!word(q[0], ['ask', 'guess']) || !number(q[1]) || q[1] < 0 || !word(q[2], ['y', 'n', 's', 't', '?'])) return null;
      out.push([q[0], q[1], q[2]]);
    }
    return out;
  };
  const log = asked(g.log), yours = asked(g.yours);
  if (!log || !yours || log.length + yours.length === 0) return refuse();

  let r = null;
  try { r = $app.findFirstRecordByData('whos_games', 'gid', body.gid); } catch (_) { r = null; }
  if (!r) {
    if ($app.countRecords('whos_games') >= MAX_HELD) return e.json(503, { error: 'No more games are being taken.' });
    r = new Record($app.findCollectionByNameOrId('whos_games'));
    r.set('gid', body.gid);
  }
  r.set('mode', body.mode);
  r.set('result', body.result);
  r.set('data', body.data);
  r.set('game', { card: g.card, mine: g.mine, truth: g.truth, first: g.first, temp: g.temp, only: g.only, repeats: g.repeats === true, hint: typeof g.hint === 'boolean' ? g.hint : null, log: log, yours: yours });
  $app.save(r);
  return e.json(200, { ok: true });
}, $apis.bodyLimit(16 * 1024));
