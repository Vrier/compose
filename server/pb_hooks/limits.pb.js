/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — how much one account can store (S124).

   progress   one record per place the app is served from (`island`), 256 kB
              each. An account makes at most MAX_ISLANDS of them, and a record
              stays with the account that made it.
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
  if (!e.hasSuperuserAuth || !e.hasSuperuserAuth()) e.record.set('user', e.record.original().getString('user'));
  e.next();
}, 'progress');
