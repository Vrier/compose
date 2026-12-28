/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — student accounts & unlock-code redemption (N0, PLAN §11).

   POST /api/compose/register-student   { email, password }
     Open student registration: no invite code (instructors keep the gated
     /api/compose/register). SMTP is off — no verification email; the UI says
     so plainly. Rate-limited (40/min/IP, migration 1751700022). role='student'
     here is a privilege floor: users_guard.pb.js (S47) PINS `role` on every
     users update, so a student can never self-promote to instructor, and
     hosting is instructor-only (versions.createRule, migration 1751700007).

   POST /api/compose/redeem             { code }          (auth required)
     Redeems a version's unlock code: creates the enrollment (idempotent) and
     increments the version's opens counter on first redemption. Returns the
     version's id/slug/title so the client can fetch the bundle through the
     enrollment read the sharing pivot adds in N5.

   POST /api/compose/new-code           { version }       (auth required)
     Owner-only: regenerates a version's unlock code (invalidates the old
     one). Same ambiguity-free alphabet as slugs.

   GET  /api/compose/my-classes                            (auth required)
     The signed-in user's enrolled, PUBLISHED versions with their parsed
     bundles — how the app populates "My classes" after a code redemption
     (N5). versions stay owner-only at the collection level; this route is
     the one enrollment-scoped read. Never includes the unlock code.
   =========================================================================== */

routerAdd('POST', '/api/compose/register-student', (e) => {
  const body = e.requestInfo().body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!email || !password) return e.json(400, { error: 'email and password are required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return e.json(400, { error: 'that does not look like an email address' });
  if (password.length < 10) return e.json(400, { error: 'password must be at least 10 characters' });

  if ($app.findRecordsByFilter('users', 'email:lower = {:e}', '', 1, 0, { e: email }).length) { // S205: with capitals or without
    return e.json(400, { error: 'an account with that email already exists' });
  }

  const users = $app.findCollectionByNameOrId('users');
  const rec = new Record(users);
  rec.set('email', email);
  rec.set('password', password);
  rec.set('verified', false);
  rec.set('role', 'student');
  $app.save(rec);
  return e.json(200, { ok: true });
});

routerAdd('POST', '/api/compose/redeem', (e) => {
  if (!e.auth) return e.json(401, { error: 'sign in first' });
  const body = e.requestInfo().body || {};
  const code = String(body.code || '').trim().toUpperCase();
  if (!code) return e.json(400, { error: 'code is required' });

  let version;
  try {
    version = $app.findFirstRecordByFilter('versions', 'unlockCode = {:c} && published = true', { c: code });
  } catch (_) {
    return e.json(404, { error: 'no published worksheet set matches that code' });
  }

  // idempotent enrollment
  let created = false;
  try {
    $app.findFirstRecordByFilter('enrollments', 'user = {:u} && version = {:v}', { u: e.auth.id, v: version.id });
  } catch (_) {
    const enrollments = $app.findCollectionByNameOrId('enrollments');
    const en = new Record(enrollments);
    en.set('user', e.auth.id);
    en.set('version', version.id);
    $app.save(en);
    created = true;
    version.set('opens', (version.getInt('opens') || 0) + 1);
    $app.save(version);
  }
  return e.json(200, { ok: true, enrolled: created, version: { id: version.id, slug: version.getString('slug'), title: version.getString('title') } });
});

routerAdd('POST', '/api/compose/new-code', (e) => {
  if (!e.auth) return e.json(401, { error: 'sign in first' });
  const body = e.requestInfo().body || {};
  const versionId = String(body.version || '').trim();
  if (!versionId) return e.json(400, { error: 'version is required' });

  let version;
  try { version = $app.findRecordById('versions', versionId); }
  catch (_) { return e.json(404, { error: 'no such version' }); }
  if (version.getString('owner') !== e.auth.id) return e.json(403, { error: 'not your version' });

  const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'; // no l/1/o/0 — typed from handouts
  let code = '';
  for (let i = 0; i < 20; i++) {
    code = $security.randomStringWithAlphabet(6, ALPHABET).toUpperCase();
    try { $app.findFirstRecordByFilter('versions', 'unlockCode = {:c}', { c: code }); }
    catch (_) { break; } // unique
  }
  version.set('unlockCode', code);
  $app.save(version);
  return e.json(200, { ok: true, unlockCode: code });
});

routerAdd('GET', '/api/compose/my-classes', (e) => {
  if (!e.auth) return e.json(401, { error: 'sign in first' });
  // require() INSIDE the handler — PB hook handlers run in isolated VMs.
  const lib = require(__hooks + '/compose_serve_lib.js');
  let enrollments = [];
  try { enrollments = $app.findRecordsByFilter('enrollments', 'user = {:u}', '-created', 200, 0, { u: e.auth.id }); }
  catch (_) { enrollments = []; }
  const classes = [];
  for (const en of enrollments) {
    let v;
    try { v = $app.findRecordById('versions', en.getString('version')); }
    catch (_) { continue; } // dangling enrollment (version deleted)
    if (!v.getBool('published')) continue;
    classes.push({
      id: v.id,
      slug: v.getString('slug'),
      title: v.getString('title'),
      notes: v.getString('notes'),
      colour: v.getString('colour'), // S216
      mode: v.getString('mode') || 'practice',
      enrollment: en.id, // lets the client leave the class (delete own enrollment)
      // json fields come back as raw bytes in goja — parse via the shared helper
      bundle: lib.parseBundle(v),
    });
  }
  return e.json(200, { classes: classes });
});

/* S205: an address is the same with capitals or without. PocketBase looks for it as it
   is typed; where it finds none, the one account that has it in other letters is meant.
   The password is checked after this, as ever. */
onRecordAuthWithPasswordRequest((e) => {
  if (!e.record && e.identity) {
    const found = $app.findRecordsByFilter('users', 'email:lower = {:e}', '', 2, 0, { e: String(e.identity).trim().toLowerCase() });
    if (found.length === 1) e.record = found[0];
  }
  e.next();
}, 'users');
