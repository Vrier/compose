/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — how much one account can store (S124).

   progress   one record per place the app is served from (`island`), 256 kB
              each. An account makes at most MAX_ISLANDS of them, and a record
              stays with the account that made it. S198: what a browser sends is
              joined with what the record holds (vendor/ticks.js), so one that
              has not heard of another's ticks does not write over them. The
              answer is the record as joined, and the browser takes it in.
   drafts     closed by migration 1751700011: nothing uses it.
   Superusers (the admin dashboard) are not held to either.
   =========================================================================== */
onRecordCreateRequest((e) => {
  const MAX_ISLANDS = 12;
  if (!e.hasSuperuserAuth || !e.hasSuperuserAuth()) {
    if (!e.auth) throw new ForbiddenError('authentication required');
    if ($app.countRecords('progress', $dbx.hashExp({ user: e.auth.id })) >= MAX_ISLANDS) {
      throw new BadRequestError('This account has as many progress records as it can have.');
    }
  }
  e.next();
}, 'progress');

onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth || !e.hasSuperuserAuth()) {
    const T = require(__hooks + '/vendor/ticks.js');
    const read = (r) => { try { const d = JSON.parse(toString(r.get('data'))); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch (_) { return {}; } };
    e.record.set('user', e.record.original().getString('user'));
    // read, joined and saved in one transaction: two saves at the same moment
    // would else both join with the record as it was before either
    const app = e.app;
    try {
      app.runInTransaction((tx) => {
        e.app = tx;
        e.record.set('data', T.joinAll(read(tx.findRecordById('progress', e.record.id)), read(e.record)));
        e.next();
      });
    } finally { e.app = app; }
    return;
  }
  e.next();
}, 'progress');
