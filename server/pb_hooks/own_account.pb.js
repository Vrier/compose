/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — what people do with their own account (S132).

   POST /api/compose/change-password  { current, password }   (auth required)
     Sets a new password and answers with a new token: PocketBase ends every
     session of an account whose password changes, this one included.

   POST /api/compose/delete-account   { password }             (auth required)
     Deletes the account with its progress and enrolments (they cascade). Not
     for an instructor who still has versions, since their students would lose
     the class without a word, and not for a DACE judge or admin, whose
     judgements are data the project relies on: those are deleted by hand.
     users.deleteRule is null (migration 1751700014), so there is no other way.
   =========================================================================== */
routerAdd('POST', '/api/compose/change-password', (e) => {
  if (!e.auth || e.auth.collection().name !== 'users') return e.json(401, { error: 'Sign in first.' });
  const body = e.requestInfo().body || {};
  const current = String(body.current || ''), next = String(body.password || '');
  const user = $app.findRecordById('users', e.auth.id);
  if (!user.validatePassword(current)) return e.json(400, { error: 'The current password is not right.', field: 'current' });
  if (next.length < 10) return e.json(400, { error: 'The new password needs at least 10 characters.', field: 'password' });
  if (next === current) return e.json(400, { error: 'The new password is the one you have.', field: 'password' });
  user.setPassword(next);
  try { $app.save(user); }
  catch (err) { return e.json(400, { error: 'That password was not accepted. Try one of 10 to 70 characters.', field: 'password' }); }
  return e.json(200, { ok: true, token: user.newAuthToken() });
});

routerAdd('POST', '/api/compose/delete-account', (e) => {
  if (!e.auth || e.auth.collection().name !== 'users') return e.json(401, { error: 'Sign in first.' });
  const body = e.requestInfo().body || {};
  const user = $app.findRecordById('users', e.auth.id);
  if (!user.validatePassword(String(body.password || ''))) return e.json(400, { error: 'The password is not right.', field: 'password' });
  if (user.getBool('judge') || user.getBool('dace_admin') || $app.countRecords('dace_events', $dbx.hashExp({ user: user.id })) > 0) {
    return e.json(409, { reason: 'judge', error: 'This account is also used for DACE. Write to tom.stephen64@gmail.com to have it deleted.' });
  }
  const versions = $app.countRecords('versions', $dbx.hashExp({ owner: user.id }));
  if (versions > 0) {
    return e.json(409, { reason: 'versions', versions: versions, error: 'This account still has ' + versions + (versions === 1 ? ' version' : ' versions') + '. Delete ' + (versions === 1 ? 'it' : 'them') + ' under My versions first.' });
  }
  $app.delete(user);
  return e.json(200, { ok: true });
});
