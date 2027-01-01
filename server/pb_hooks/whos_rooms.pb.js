/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — a game between two people, with a code (S230), or up to
   four (S238). For the page at https://www.tstephen.com, and open to anyone.
   Every body is read key by key and only numbers and fixed words are kept.

   A page from S238 on sends v: 2 with everything, and is told about the whole
   table (lib.table). One from before sends no v: the games it makes are for two,
   and it can neither join nor see the others.

     GET  /api/whos/rooms        what the server knows of: { hints: true } (S242)
     POST /api/whos/rooms        { v: 2, how, seats, pool, hints, … } and after:
                                 { code, key } for another game with the same
                                 people. how is one of
                                   deal   heads: one for each seat
                                   link   the same, and link: the question that
                                          is a yes for all of them
                                   race   heads: [one], the same for everybody
                                   pick   friend: who goes on the head of the
                                          next to sit down
                                 hints is how many each player may have (S242):
                                 0 to 3, or -1 for as many as they like.
                                 Makes a game: { key, …the game }.
     POST /api/whos/rooms/join   { v, code, friend?, after? }  takes a seat. The
                                 last one begins the game
     POST /api/whos/rooms/start  { v, code, key }   whoever made it begins it with
                                 those who are there, two or more
     POST /api/whos/rooms/look   { v, code, key, here }   the game as it stands
     POST /api/whos/rooms/move   { v, code, key, n, kind, k, a?, f? }
                                 a question or a guess; n is how many moves the
                                 page has seen (in a race, its own), so that
                                 nothing is asked twice. { …, kind: quit } gives
                                 up; { …, kind: skip, at } passes over somebody
                                 who is to ask and hasn't, where three or four play.
                                 { …, kind: hint, what, n } takes a hint, what being
                                 clue or team, and n how many this player has had.
                                 The page works the hint out and keeps what it said;
                                 the others are told that one was taken, and which kind
     POST /api/whos/rooms/drop   { v, code, key, waiting }  takes a game off a
                                 player's screen (S233). Before it has begun,
                                 whoever made it deletes it, and its code opens
                                 nothing; anybody else gives up their seat. In one
                                 that has begun they give up, and the others play
                                 on; waiting: true says that the page thought it
                                 had not begun, and is told so if it has.

   A question is answered by the page, from its own database, and whether a
   guess is right is settled here. The game goes on until everybody has found
   their footballer or given up, and whoever took the fewest questions has won
   it. It is deleted two days after its last move. How many games are made,
   joined and finished in a day is counted in whos_friends.
   =========================================================================== */
routerAdd('GET', '/api/whos/rooms', (e) => e.json(200, { hints: true }));

routerAdd('POST', '/api/whos/rooms', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {}, h = b.heads, two = b.v !== 2, seats = two ? 2 : b.seats, race = b.how === 'race';
  const dealt = (n) => Array.isArray(h) && h.length === n && h.every((x, i) => lib.player(x) && h.indexOf(x) === i);
  const right = !lib.whole(seats, 2, 4) ? false : b.how === 'deal' ? dealt(seats) : b.how === 'pick' ? lib.player(b.friend) : two ? false : race ? dealt(1) : b.how === 'link' ? dealt(seats) && lib.player(b.link) : false;
  if (!right || (b.hints !== undefined && !lib.whole(b.hints, -1, 3))) return lib.refuse(e, 400, 'That is not a game.');
  const key = $security.randomString(24);
  let made = null, taken = '';
  $app.runInTransaction((app) => {
    let first = Math.random() < 0.5 ? 0 : 1, old = null, was = -1;
    if (b.after && typeof b.after === 'object') {
      old = lib.room(app, b.after.code);
      const me = old ? lib.seat(old, b.after.key) : -1;
      if (me < 0) old = null;
      else if (old.getString('next') && lib.room(app, old.getString('next'))) { taken = old.getString('next'); return; }
      else { first = old.getInt('first') === me ? 1 : 0; was = me; }          // whoever asked second last time asks first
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
    r.set('log', []); r.set('moved', lib.now());
    if (two) { r.set('heads', b.how === 'deal' ? [h[0], h[1]] : [-1, b.friend]); r.set('ends', ['', '']); r.set('at', -1); r.set('link', -1); } else {
      r.set('seats', seats); r.set('heads', b.how === 'pick' ? [] : h); r.set('picks', b.how === 'pick' ? [b.friend] : []); r.set('ends', []); r.set('at', -1);
      r.set('hints', b.hints || 0); r.set('used', []); r.set('link', b.how === 'link' ? b.link : -1); r.set('pool', b.how !== 'pick' && lib.whole(b.pool, 0, 14) ? b.pool : -1); r.set('idle', []); r.set('score', [0]);
      r.set('cols', [lib.colour([], old && !lib.early(old) ? lib.json(old, 'cols')[was] : was)]); r.set('prev', [was]); r.set('old', old ? old.getString('code') : '');
    }
    app.save(r);
    if (old) { old.set('next', code); app.save(old); }
    lib.tally(app, ['made'].concat(b.how === 'pick' ? ['picked'] : race ? ['races'] : b.how === 'link' ? ['linked'] : [], old ? ['again'] : []));
    made = r;
  });
  if (taken) return lib.refuse(e, 409, 'The next game has been started.', { next: taken });
  if (!made) return lib.refuse(e, 503, 'No more games can be started just now.');
  return e.json(200, Object.assign({ key: key }, lib.see(made, 0, b)));
}, $apis.bodyLimit(1024));

routerAdd('POST', '/api/whos/rooms/join', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {}, key = $security.randomString(24);
  let out = null;
  $app.runInTransaction((app) => {
    const r = lib.room(app, b.code);
    if (!r) { out = [404, { error: 'There is no game with that code.' }]; return; }
    const keys = lib.json(r, 'keys'), heads = lib.json(r, 'heads'), early = lib.early(r), full = [2, 3, 4][Math.max(0, r.getInt('seats') - 2)];
    if (!early && b.v !== 2) { out = [409, { error: 'Reload the page to join this game.' }]; return; }
    if (early ? keys.length > 1 : r.getBool('started') || keys.length >= full) { out = [409, { error: !early && keys.length < full ? 'That game has begun.' : `That game has its ${['two', 'three', 'four'][full - 2]} players already.` }]; return; }
    if (r.getString('how') === 'pick') {
      if (!lib.player(b.friend)) { out = [422, { error: 'Pick a footballer for your friend.', how: 'pick', seats: full }]; return; }
      if (early) { heads[0] = b.friend; r.set('heads', heads); } else r.set('picks', lib.json(r, 'picks').concat([b.friend]));
    }
    if (!early) {
      const old = r.getString('old') && b.after && typeof b.after === 'object' && b.after.code === r.getString('old') ? lib.room(app, b.after.code) : null;
      let was = old ? lib.seat(old, b.after.key) : -1; const prev = lib.json(r, 'prev'), cols = lib.json(r, 'cols');
      if (prev.indexOf(was) !== -1) was = -1;
      r.set('prev', prev.concat([was])); r.set('score', lib.json(r, 'score').concat([0]));
      r.set('cols', cols.concat([lib.colour(cols, was < 0 ? -1 : lib.early(old) ? was : lib.json(old, 'cols')[was])]));
    }
    r.set('keys', keys.concat([$security.sha256(key)])); r.set('moved', lib.now());
    if (!early && keys.length + 1 === full) lib.begin(app, r);
    app.save(r); if (keys.length === 1) lib.tally(app, ['joined']);
    out = [200, Object.assign({ key: key }, lib.see(r, keys.length, b))];
  });
  return e.json(out[0], out[1]);
}, $apis.bodyLimit(1024));

routerAdd('POST', '/api/whos/rooms/start', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {};
  let out = null;
  $app.runInTransaction((app) => {
    const r = lib.room(app, b.code), me = r ? lib.seat(r, b.key) : -1;
    if (me < 0 || lib.early(r)) { out = [404, { error: 'That game has gone.' }]; return; }
    if (r.getBool('started')) { out = [200, lib.table(r, me)]; return; }
    if (me > 0) { out = [403, { error: 'Whoever made the game starts it.' }]; return; }
    if (lib.json(r, 'keys').length < 2) { out = [409, { error: 'Nobody has joined yet.' }]; return; }
    lib.begin(app, r); r.set('moved', lib.now()); app.save(r);
    out = [200, lib.table(r, me)];
  });
  return e.json(out[0], out[1]);
}, $apis.bodyLimit(1024));

routerAdd('POST', '/api/whos/rooms/look', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {}, r = lib.room($app, b.code), me = r ? lib.seat(r, b.key) : -1;
  if (me < 0 || (b.v !== 2 && !lib.early(r))) return lib.refuse(e, 404, 'That game has gone.');
  if (b.here !== true || lib.early(r) || !(lib.json(r, 'idle')[me] > 1)) return e.json(200, lib.see(r, me, b));
  let out = null;
  $app.runInTransaction((app) => {                                    // back after being skipped: they get their turns again
    const now = lib.room(app, b.code), idle = lib.json(now, 'idle');
    idle[me] = 0; now.set('idle', idle); app.save(now); out = lib.table(now, me);
  });
  return e.json(200, out);
}, $apis.bodyLimit(1024));

routerAdd('POST', '/api/whos/rooms/move', (e) => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  const b = e.requestInfo().body || {};
  let out = null;
  $app.runInTransaction((app) => {
    const r = lib.room(app, b.code), me = r ? lib.seat(r, b.key) : -1;
    if (me < 0 || (b.v !== 2 && !lib.early(r))) { out = [404, { error: 'That game has gone.' }]; return; }
    const early = lib.early(r), race = r.getString('how') === 'race', log = lib.json(r, 'log'), ends = lib.json(r, 'ends'), own = log.filter((m) => m[0] === me).length;
    const stale = () => { out = [409, Object.assign({ error: 'The game has moved on.' }, lib.see(r, me, b))]; };
    if (b.kind === 'skip') {                                          // whoever is to ask misses a turn. It costs them nothing, since questions are what count
      const s = lib.turn(r), idle = lib.json(r, 'idle');
      if (early || race || !lib.ready(r) || ends.length < 3 || s < 0 || s === me || b.at !== s) return stale();
      if (!(idle[s] > 0) && lib.table(r, me).still < lib.SKIP) { out = [409, Object.assign({ error: 'Give them a minute first.' }, lib.table(r, me))]; return; }
      idle[s] = (idle[s] || 0) + 1; r.set('idle', idle); r.set('at', lib.pass(r, s)); r.set('moved', lib.now());
      app.save(r); out = [200, lib.table(r, me)]; return;
    }
    if (!lib.ready(r) || ends[me]) return stale();
    if (b.kind === 'hint') {                                          // it isn't a move: whoever is to ask still is
      const used = lib.json(r, 'used'), had = used.filter((u) => u[0] === me).length, most = r.getInt('hints'), idle = lib.json(r, 'idle');
      if (early || most === 0 || b.n !== had) return stale();
      if (had >= (most < 0 ? lib.HINTS : most)) { out = [409, Object.assign({ error: 'You have no hints left.' }, lib.table(r, me))]; return; }
      if (b.what !== 'clue' && b.what !== 'team') { out = [400, { error: 'That is not a hint.' }]; return; }
      r.set('used', used.concat([[me, b.what, log.length]])); idle[me] = 0; r.set('idle', idle);
      if (race || lib.turn(r) === me) r.set('moved', lib.now());          // somebody else's wait is no shorter for it
      app.save(r); out = [200, lib.table(r, me)]; return;
    }
    if (b.kind === 'quit') ends[me] = 'quit';          // at any time, whoever is to ask
    else {
      if (race ? b.n !== own : lib.turn(r) !== me || b.n !== log.length) return stale();
      if ((b.kind !== 'ask' && b.kind !== 'guess') || !lib.player(b.k)) { out = [400, { error: 'That is not a question.' }]; return; }
      if (b.kind === 'ask' && ['y', 'n', 's', 't', '?'].indexOf(b.a) === -1) { out = [400, { error: 'That is not an answer.' }]; return; }
      if (own >= lib.MOST) { out = [400, { error: 'That is as many questions as a game holds.' }]; return; }
      const right = b.kind === 'guess' && b.k === lib.json(r, 'heads')[me];
      log.push([me, b.kind, b.k, b.kind === 'ask' ? b.a : right ? 'y' : 'n', b.f === 1 ? 1 : 0]);
      if (right) ends[me] = 'found';
      r.set('log', log);
    }
    r.set('ends', ends); r.set('moved', lib.now());
    if (!early) {
      const idle = lib.json(r, 'idle'); idle[me] = 0; r.set('idle', idle);
      if (!race && (b.kind !== 'quit' || r.getInt('at') === me)) r.set('at', lib.pass(r, me));
    }
    app.save(r); if (ends.every((x) => x)) lib.tally(app, ['finished']);
    out = [200, lib.see(r, me, b)];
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
    const early = lib.early(r), keys = lib.json(r, 'keys');
    if (early ? keys.length < 2 : !r.getBool('started') && me === 0) {
      let old = null;
      try { old = app.findFirstRecordByData('whos_rooms', 'next', r.getString('code')); } catch (_) { old = null; }
      if (old) { old.set('next', ''); app.save(old); }          // the friend is no longer offered it
      app.delete(r); lib.tally(app, ['dropped']);
      return;
    }
    if (!early && !r.getBool('started')) {                      // a seat is given up before the game has begun
      for (const f of ['keys', 'cols', 'prev', 'score'].concat(r.getString('how') === 'pick' ? ['picks'] : [])) { const v = lib.json(r, f); v.splice(me, 1); r.set(f, v); }
      r.set('moved', lib.now()); app.save(r);
      return;
    }
    if (b.waiting === true) { out = [409, Object.assign({ error: 'The game has just begun.' }, lib.see(r, me, b))]; return; }
    const ends = lib.json(r, 'ends');
    if (ends[me]) return;
    ends[me] = 'quit'; r.set('ends', ends); r.set('moved', lib.now());
    if (!early && r.getInt('at') === me) r.set('at', lib.pass(r, me));
    app.save(r); if (ends.every((x) => x)) lib.tally(app, ['finished']);
  });
  return e.json(out[0], out[1]);
}, $apis.bodyLimit(1024));

cronAdd('whos_rooms', '25 * * * *', () => {
  const lib = require(`${__hooks}/whos_rooms_lib.js`);
  for (const r of $app.findRecordsByFilter('whos_rooms', 'moved < {:t}', 'moved', 1000, 0, { t: lib.before() })) {
    try { $app.delete(r); } catch (err) { $app.logger().error('whos_rooms: a game was not deleted', 'error', String(err)); }
  }
});
