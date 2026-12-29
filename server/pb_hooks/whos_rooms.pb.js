/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — a game between two people, with a code (S230). For the
   page at https://www.tstephen.com, and open to anyone. Every body is read key
   by key and only numbers and fixed words are kept.

     POST /api/whos/rooms        { how: deal, heads: [yours, theirs] } or
                                 { how: pick, friend }, and after: { code, key }
                                 for another game with the same friend. Makes a
                                 game: { key, …the game }.
     POST /api/whos/rooms/join   { code, friend? }        takes the second place
     POST /api/whos/rooms/look   { code, key }            the game as it stands
     POST /api/whos/rooms/move   { code, key, n, kind, k, a?, f? }
                                 a question or a guess; n is how many moves the
                                 page has seen, so that nothing is asked twice.
                                 { …, kind: quit } gives up.
     POST /api/whos/rooms/drop   { code, key, waiting }   takes a game off a
                                 player's screen (S233). One nobody has joined is
                                 deleted, and its code opens nothing. In one that
                                 has begun they give up, and the friend plays on;
                                 waiting: true says that the page thought nobody
                                 had joined, and is told so if somebody has.

   A question is answered by the page, from its own database, and whether a
   guess is right is settled here. The game goes on until both have found their
   footballer or given up. It is deleted two days after its last move. How many
   games are made, joined and finished in a day is counted in whos_friends.
   =========================================================================== */
routerAdd('POST', '/api/whos/rooms', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {}, h = b.heads;
  if (b.how === 'deal' ? !(Array.isArray(h) && h.length === 2 && lib.player(h[0]) && lib.player(h[1]) && h[0] !== h[1]) : b.how !== 'pick' || !lib.player(b.friend)) return lib.refuse(e, 400, 'That is not a game.');
  const key = $security.randomString(24);
  let made = null, taken = '';
  $app.runInTransaction((app) => {
    let first = Math.random() < 0.5 ? 0 : 1, old = null;
    if (b.after && typeof b.after === 'object') {
      old = lib.room(app, b.after.code);
      const me = old ? lib.seat(old, b.after.key) : -1;
      if (me < 0) old = null;
      else if (old.getString('next') && lib.room(app, old.getString('next'))) { taken = old.getString('next'); return; }
      else first = old.getInt('first') === me ? 1 : 0;          // whoever asked second last time asks first
    }
    if (app.countRecords('whos_rooms') >= lib.MAX_HELD) return;
    let code = '';
    for (let i = 0; i < 20 && !code; i++) {
      const c = $security.randomStringWithAlphabet(6, lib.LETTERS);
      try { app.findFirstRecordByData('whos_rooms', 'code', c); } catch (_) { code = c; }
    }
    if (!code) return;
    const r = new Record(app.findCollectionByNameOrId('whos_rooms'));
    r.set('code', code); r.set('keys', [$security.sha256(key)]); r.set('how', b.how); r.set('first', first);
    r.set('heads', b.how === 'deal' ? [h[0], h[1]] : [-1, b.friend]); r.set('log', []); r.set('ends', ['', '']); r.set('moved', lib.now());
    app.save(r);
    if (old) { old.set('next', code); app.save(old); }
    lib.tally(app, ['made'].concat(b.how === 'pick' ? ['picked'] : [], old ? ['again'] : []));
    made = r;
  });
  if (taken) return lib.refuse(e, 409, 'Your friend has started the next game.', { next: taken });
  if (!made) return lib.refuse(e, 503, 'No more games can be started just now.');
  return e.json(200, Object.assign({ key: key }, lib.view(made, 0)));
}, $apis.bodyLimit(1024));

routerAdd('POST', '/api/whos/rooms/join', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {}, key = $security.randomString(24);
  let out = null;
  $app.runInTransaction((app) => {
    const r = lib.room(app, b.code);
    if (!r) { out = [404, { error: 'There is no game with that code.' }]; return; }
    const keys = lib.json(r, 'keys'), heads = lib.json(r, 'heads');
    if (keys.length > 1) { out = [409, { error: 'That game has two players already.' }]; return; }
    if (r.getString('how') === 'pick') {
      if (!lib.player(b.friend)) { out = [422, { error: 'Pick a footballer for your friend.', how: 'pick' }]; return; }
      heads[0] = b.friend; r.set('heads', heads);
    }
    r.set('keys', keys.concat([$security.sha256(key)])); r.set('moved', lib.now());
    app.save(r); lib.tally(app, ['joined']);
    out = [200, Object.assign({ key: key }, lib.view(r, 1))];
  });
  return e.json(out[0], out[1]);
}, $apis.bodyLimit(1024));

routerAdd('POST', '/api/whos/rooms/look', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {}, r = lib.room($app, b.code), me = r ? lib.seat(r, b.key) : -1;
  return me < 0 ? lib.refuse(e, 404, 'That game has gone.') : e.json(200, lib.view(r, me));
}, $apis.bodyLimit(1024));

routerAdd('POST', '/api/whos/rooms/move', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {};
  let out = null;
  $app.runInTransaction((app) => {
    const r = lib.room(app, b.code), me = r ? lib.seat(r, b.key) : -1;
    if (me < 0) { out = [404, { error: 'That game has gone.' }]; return; }
    const log = lib.json(r, 'log'), ends = lib.json(r, 'ends'), stale = () => { out = [409, Object.assign({ error: 'The game has moved on.' }, lib.view(r, me))]; };
    if (!lib.ready(r) || ends[me]) return stale();
    if (b.kind === 'quit') ends[me] = 'quit';          // at any time, whoever is to ask
    else {
      if (lib.turn(r) !== me || b.n !== log.length) return stale();
      if ((b.kind !== 'ask' && b.kind !== 'guess') || !lib.player(b.k)) { out = [400, { error: 'That is not a question.' }]; return; }
      if (b.kind === 'ask' && ['y', 'n', 's', 't', '?'].indexOf(b.a) === -1) { out = [400, { error: 'That is not an answer.' }]; return; }
      if (log.filter((m) => m[0] === me).length >= lib.MOST) { out = [400, { error: 'That is as many questions as a game holds.' }]; return; }
      const right = b.kind === 'guess' && b.k === lib.json(r, 'heads')[me];
      log.push([me, b.kind, b.k, b.kind === 'ask' ? b.a : right ? 'y' : 'n', b.f === 1 ? 1 : 0]);
      if (right) ends[me] = 'found';
      r.set('log', log);
    }
    r.set('ends', ends); r.set('moved', lib.now());
    app.save(r); if (ends[me] && ends[1 - me]) lib.tally(app, ['finished']);
    out = [200, lib.view(r, me)];
  });
  return e.json(out[0], out[1]);
}, $apis.bodyLimit(1024));

routerAdd('POST', '/api/whos/rooms/drop', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {};
  let out = [200, { ok: true }];
  $app.runInTransaction((app) => {
    const r = lib.room(app, b.code), me = r ? lib.seat(r, b.key) : -1;
    if (me < 0) { out = [404, { error: 'That game has gone.' }]; return; }
    if (lib.json(r, 'keys').length < 2) {
      let old = null;
      try { old = app.findFirstRecordByData('whos_rooms', 'next', r.getString('code')); } catch (_) { old = null; }
      if (old) { old.set('next', ''); app.save(old); }          // the friend is no longer offered it
      app.delete(r); lib.tally(app, ['dropped']);
      return;
    }
    if (b.waiting === true) { out = [409, Object.assign({ error: 'Your friend has just joined.' }, lib.view(r, me))]; return; }
    const ends = lib.json(r, 'ends');
    if (ends[me]) return;
    ends[me] = 'quit'; r.set('ends', ends); r.set('moved', lib.now());
    app.save(r); if (ends[1 - me]) lib.tally(app, ['finished']);
  });
  return e.json(out[0], out[1]);
}, $apis.bodyLimit(1024));

cronAdd('whos_rooms', '25 * * * *', () => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  for (const r of $app.findRecordsByFilter('whos_rooms', 'moved < {:t}', 'moved', 1000, 0, { t: lib.before() })) {
    try { $app.delete(r); } catch (err) { $app.logger().error('whos_rooms: a game was not deleted', 'error', String(err)); }
  }
});
