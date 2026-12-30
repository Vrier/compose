/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — questions the game couldn't answer, suggested by players
   (S240).

     GET  /api/whos/asks        whether they are being taken; the page at
       https://www.tstephen.com shows its button only then
     POST /api/whos/asks        { text }: one question, sent when a player taps
       Suggest this question. Only the text is kept, and how often it came
     POST /api/whos/asks/done   { id }: the owner (users.feedback_admin) has
       dealt with it, and it leaves the list at /whos/. Sent again, it comes back
   The list itself goes with GET /api/whos/daily (whos_daily.pb.js).
   =========================================================================== */
routerAdd('GET', '/api/whos/asks', (e) => e.json(200, { taking: $app.countRecords('whos_asks') < 3000 }));

routerAdd('POST', '/api/whos/asks', (e) => {
  const b = e.requestInfo().body || {}, raw = typeof b.text === 'string' ? b.text : '';
  const text = raw.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  const key = text.toLowerCase().replace(/[\u0021-\u002f\u003a-\u0040\u005b-\u0060\u007b-\u00bf\u2010-\u203f]+/g, '').replace(/\s+/g, ' ').trim();
  // no \p{L} here: the server's JavaScript doesn't match it
  // a question and nothing that says how to reach somebody
  if (raw.length > 400 || text.length > 120 || (key.match(/[a-z\u00df-\u024f\u0370-\u1fff\u3040-\uffef]/g) || []).length < 5 || key.indexOf(' ') === -1 || /@|https?:|www\.|\d[\d ()-]{6,}\d/i.test(text)) return e.json(400, { error: 'Type a question of up to 120 characters.' });
  let full = false;
  $app.runInTransaction((app) => {
    let r = null;
    try { r = app.findFirstRecordByData('whos_asks', 'key', key); } catch (_) { r = null; }
    if (!r) {
      if (app.countRecords('whos_asks') >= 3000) { full = true; return; }
      r = new Record(app.findCollectionByNameOrId('whos_asks'));
      r.set('key', key); r.set('text', text);
    }
    r.set('times', r.getInt('times') + 1); r.set('last', new Date().toISOString().slice(0, 10)); r.set('done', false);
    app.save(r);
  });
  return full ? e.json(503, { error: 'The list of questions is full at the moment.' }) : e.json(200, { ok: true });
}, $apis.bodyLimit(2048));

routerAdd('POST', '/api/whos/asks/done', (e) => {
  if (!e.auth || e.auth.collection().name !== 'users') return e.json(401, { error: 'Sign in first.' });
  if (!e.auth.getBool('feedback_admin')) return e.json(403, { error: 'This account cannot change the list.' });
  const id = (e.requestInfo().body || {}).id;
  let r = null;
  try { r = $app.findRecordById('whos_asks', typeof id === 'string' ? id : ''); } catch (_) { r = null; }
  if (!r) return e.json(404, { error: 'That question is not on the list.' });
  r.set('done', true); $app.save(r);
  return e.json(200, { ok: true });
}, $apis.bodyLimit(1024));
