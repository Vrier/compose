/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — POST /api/compose/feedback { kind, message, email?, context? }
   (S121). Open to anyone. Nothing of the sender is kept but what is in the
   body: a signed-in user's account is not looked at. Rate-limited, and the
   collection holds at most MAX_HELD messages not yet marked done, so that a
   flood cannot fill the disk. `website` is a field no person sees: a message
   that fills it is answered as if it had been kept.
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

  if ($app.countRecords('feedback', $dbx.hashExp({ done: false })) >= MAX_HELD) {
    return e.json(503, { error: 'The feedback box is full at the moment.' });
  }

  const ctx = body.context && typeof body.context === 'object' ? body.context : null;
  const kept = {};
  if (ctx) for (const k of ['sheet', 'exercise', 'version', 'layout', 'browser']) { const v = str(ctx[k], 300); if (v) kept[k] = v; }

  const r = new Record($app.findCollectionByNameOrId('feedback'));
  r.set('kind', kind);
  r.set('message', message);
  r.set('email', email);
  if (Object.keys(kept).length) r.set('context', kept);
  $app.save(r);
  return e.json(200, { ok: true });
}, $apis.bodyLimit(32 * 1024));
