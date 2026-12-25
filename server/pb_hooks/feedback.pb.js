/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — POST /api/compose/feedback { kind, message, email?, context? }
   (S121). Open to anyone. Nothing of the sender is kept but what is in the
   body: a signed-in user's account is not looked at. Rate-limited, and the
   collection holds at most MAX_HELD messages not yet marked done, so that a
   flood cannot fill the disk. `website` is a field no person sees: a message
   that fills it is answered as if it had been kept.

   The Feedback received page (S145), for accounts with feedback_admin only:
     GET   /api/compose/feedback?state=&kind=&skip=   fifty messages, the newest
           first, and how many there are in each state
     GET   /api/compose/feedback/count                how many are new
     POST  /api/compose/feedback/seen { ids }         they have been on the screen
     PATCH /api/compose/feedback/{id} { state?, note? }
   `seen` is what the morning's look at the server goes by (deploy/
   feedback-count.sh); `state` is new, planned or done.
   =========================================================================== */
routerAdd('POST', '/api/compose/feedback', (e) => {
  const MAX_HELD = 2000;
  const body = e.requestInfo().body || {};
  const str = (v, n) => (typeof v === 'string' ? v : '').trim().slice(0, n);
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const email = str(body.email, 201);
  const kind = ['problem', 'idea', 'other'].indexOf(body.kind) === -1 ? 'other' : body.kind;

  if (!message) return e.json(400, { error: 'Write a message first.' });
  if (message.length > 4000) return e.json(400, { error: 'The message is longer than 4,000 characters.' });
  if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return e.json(400, { error: 'That does not look like an email address.' });
  if (str(body.website, 1)) return e.json(200, { ok: true });

  if ($app.countRecords('feedback', $dbx.not($dbx.hashExp({ state: 'done' }))) >= MAX_HELD) {
    return e.json(503, { error: 'The feedback box is full at the moment.' });
  }

  const ctx = body.context && typeof body.context === 'object' ? body.context : null;
  const kept = {};
  if (ctx) for (const k of ['sheet', 'exercise', 'version', 'layout', 'browser']) { const v = str(ctx[k], 300); if (v) kept[k] = v; }

  const r = new Record($app.findCollectionByNameOrId('feedback'));
  r.set('kind', kind);
  r.set('message', message);
  r.set('email', email);
  r.set('state', 'new');
  if (Object.keys(kept).length) r.set('context', kept);
  $app.save(r);
  return e.json(200, { ok: true });
}, $apis.bodyLimit(32 * 1024));

routerAdd('GET', '/api/compose/feedback', (e) => {
  const lib = require(`${__hooks}/feedback_lib.js`);
  if (!lib.mayRead(e)) return e.json(403, { error: 'This page is for the account that runs COMPOSE.' });
  const q = e.requestInfo().query, skip = Math.max(0, parseInt(q.skip, 10) || 0), where = ['state = {:state}'];
  const state = lib.STATES.indexOf(q.state) === -1 ? 'new' : q.state, kind = lib.KINDS.indexOf(q.kind) === -1 ? '' : q.kind;
  if (kind) where.push('kind = {:kind}');
  const rows = $app.findRecordsByFilter('feedback', where.join(' && '), '-created', 51, skip, { state: state, kind: kind });
  return e.json(200, { items: rows.slice(0, 50).map(lib.told), more: rows.length > 50, counts: lib.counts($app) });
});

routerAdd('GET', '/api/compose/feedback/count', (e) => {
  const lib = require(`${__hooks}/feedback_lib.js`);
  if (!lib.mayRead(e)) return e.json(403, { error: 'This page is for the account that runs COMPOSE.' });
  return e.json(200, { new: lib.counts($app).new });
});

routerAdd('POST', '/api/compose/feedback/seen', (e) => {
  const lib = require(`${__hooks}/feedback_lib.js`);
  if (!lib.mayRead(e)) return e.json(403, { error: 'This page is for the account that runs COMPOSE.' });
  const ids = (e.requestInfo().body || {}).ids;
  for (const id of (Array.isArray(ids) ? ids : []).slice(0, 50)) {
    let r = null;
    try { r = $app.findRecordById('feedback', String(id)); } catch (err) { continue; }
    if (!r.getBool('seen')) { r.set('seen', true); $app.save(r); }
  }
  return e.json(200, { ok: true });
});

routerAdd('PATCH', '/api/compose/feedback/{id}', (e) => {
  const lib = require(`${__hooks}/feedback_lib.js`);
  if (!lib.mayRead(e)) return e.json(403, { error: 'This page is for the account that runs COMPOSE.' });
  const body = e.requestInfo().body || {};
  let r = null;
  try { r = $app.findRecordById('feedback', e.request.pathValue('id')); } catch (err) { return e.json(404, { error: 'That message is no longer there.' }); }
  if (body.state !== undefined) {
    if (lib.STATES.indexOf(body.state) === -1) return e.json(400, { error: 'A message is new, planned or done.' });
    // a message is deleted a year after it is marked done (retention.pb.js)
    if (body.state !== r.getString('state') || (body.state === 'done' && !r.getString('done_at'))) r.set('done_at', body.state === 'done' ? new Date().toISOString().replace('T', ' ') : '');
    r.set('state', body.state);
  }
  if (body.note !== undefined) {
    if (typeof body.note !== 'string' || body.note.length > 2000) return e.json(400, { error: 'A note can hold 2,000 characters.' });
    r.set('note', body.note.trim());
  }
  r.set('seen', true);
  $app.save(r);
  return e.json(200, { item: lib.told(r), counts: lib.counts($app) });
});
