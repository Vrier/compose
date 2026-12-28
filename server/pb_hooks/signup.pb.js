/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — invite-gated registration (S3/W2).
   Registration is closed (users.createRule = null); the ONLY way to create an
   account is this route, which requires an active invite code. SMTP is off in
   V1 — no verification emails; a locked-out instructor is reset by the admin.
   =========================================================================== */
routerAdd('POST', '/api/compose/register', (e) => {
  const body = e.requestInfo().body || {};
  const email = String(body.email || '').trim().toLowerCase(); // S205: as for a student
  const password = String(body.password || '');
  const inviteCode = String(body.inviteCode || '').trim();

  if (!email || !password || !inviteCode) {
    return e.json(400, { error: 'email, password and inviteCode are required' });
  }
  if (password.length < 10) {
    return e.json(400, { error: 'password must be at least 10 characters' });
  }
  // S205: an account made before then may hold the address with capitals
  if ($app.findRecordsByFilter('users', 'email:lower = {:e}', '', 1, 0, { e: email }).length) {
    return e.json(400, { error: 'An account with that email already exists. Log in instead.' });
  }

  let code = null;
  try {
    // judge codes (migration 1751700008) and volunteer codes (1751700023) are DACE's only
    code = $app.findFirstRecordByFilter('invite_codes', 'code = {:c} && active = true && judge != true && volunteer != true', { c: inviteCode });
  } catch (_) { /* not found */ }
  if (!code || (code.getInt('max_uses') > 0 && code.getInt('used_count') >= code.getInt('max_uses'))) {
    return e.json(400, { error: 'Invalid invite code' });
  }

  try {
    const users = $app.findCollectionByNameOrId('users');
    const u = new Record(users);
    u.set('email', email);
    u.set('password', password);
    u.set('passwordConfirm', password);
    u.set('verified', true); // no SMTP in V1 — accounts are invite-vouched
    u.set('role', 'instructor'); // N2 (S30): invite-vouched accounts are instructors (the N0 migration only converted pre-existing rows)
    $app.save(u);
  } catch (err) {
    return e.json(400, { error: 'Could not create the account: ' + (err.message || 'invalid email or password') });
  }

  code.set('used_count', code.getInt('used_count') + 1);
  $app.save(code);

  return e.json(200, { ok: true });
});

/* The code for anyone who teaches (S214), for the sign-up form to show: the one
   marked `published` in invite_codes, or none. Any other code stays between the
   administrator and the person it was given to. */
routerAdd('GET', '/api/compose/instructor-code', (e) => {
  let code = '';
  try {
    code = $app.findFirstRecordByFilter('invite_codes', 'published = true && active = true && judge != true && volunteer != true && (max_uses = 0 || used_count < max_uses)').getString('code');
  } catch (_) { /* none is published */ }
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, { code: code });
});
