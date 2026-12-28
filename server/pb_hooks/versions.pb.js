/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — version-record create hook (S3/W2).
   On create: force ownership to the authenticated user, generate the public
   slug server-side (clients cannot choose it), and apply defaults.
   Slug alphabet omits ambiguous glyphs (l/1, o/0) — these end up on printed
   handouts and get typed from paper.
   =========================================================================== */
onRecordCreateRequest((e) => {
  if (!e.auth) throw new ForbiddenError('authentication required');
  // ownership is never client-controlled
  e.record.set('owner', e.auth.id);

  // server-generated slug; retry on the (astronomically unlikely) collision
  const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
  let slug = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    slug = $security.randomStringWithAlphabet(8, ALPHABET);
    try { $app.findFirstRecordByFilter('versions', 'slug = {:s}', { s: slug }); }
    catch (_) { break; } // not found ⇒ free
  }
  e.record.set('slug', slug);

  // unlock code (N0, §11): server-generated, 6 chars, uppercase for handouts;
  // regenerable via /api/compose/new-code (accounts.pb.js)
  let code = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    code = $security.randomStringWithAlphabet(6, ALPHABET).toUpperCase();
    try { $app.findFirstRecordByFilter('versions', 'unlockCode = {:c}', { c: code }); }
    catch (_) { break; } // not found ⇒ free
  }
  e.record.set('unlockCode', code);

  if (!e.record.getString('mode')) e.record.set('mode', 'practice');
  e.record.set('opens', 0);
  // default published: true unless the request explicitly sent false
  const body = e.requestInfo().body || {};
  if (body.published === undefined) e.record.set('published', true);

  if (e.hasSuperuserAuth()) return e.next();
  // S214: anyone who teaches can make an account, so one holds only so many, and
  // (S223) only so much. Counted and saved in one transaction: requests sent at the
  // same moment would else each find room.
  const MAX_VERSIONS = 50;
  const L = require(__hooks + '/versions_lib.js');
  const app = e.app;
  try {
    app.runInTransaction((tx) => {
      e.app = tx;
      if (tx.countRecords('versions', $dbx.hashExp({ owner: e.auth.id })) >= MAX_VERSIONS) {
        throw new BadRequestError('This account has ' + MAX_VERSIONS + ' versions, which is as many as it can have. Delete one on My versions to make room.');
      }
      if (L.held(tx, e.auth.id) + L.sizeOf(e.record) > L.MOST) throw new BadRequestError(L.FULL);
      e.next();
    });
  } finally { e.app = app; }
}, 'versions');

/* Slug and opens are server-managed — strip them from client updates. */
onRecordUpdateRequest((e) => {
  const orig = e.record.original();
  // S124: a save says which state of the version it was made from; one made
  // from a state that has been replaced since is refused
  const basedOn = (e.requestInfo().body || {}).basedOn;
  if (basedOn && String(basedOn) !== orig.getString('updated')) throw new ApiError(409, 'This version has been saved from somewhere else since.');
  e.record.set('slug', orig.getString('slug'));
  e.record.set('opens', orig.getInt('opens'));
  e.record.set('owner', orig.getString('owner'));
  e.record.set('unlockCode', orig.getString('unlockCode')); // via /api/compose/new-code only
  // S223: only what makes a version larger is held to the room there is
  const L = require(__hooks + '/versions_lib.js');
  if (e.hasSuperuserAuth() || L.sizeOf(e.record) <= L.sizeOf(orig)) return e.next();
  const app = e.app;
  try {
    app.runInTransaction((tx) => {
      e.app = tx;
      if (L.held(tx, orig.getString('owner'), e.record.id) + L.sizeOf(e.record) > L.MOST) throw new BadRequestError(L.FULL);
      e.next();
    });
  } finally { e.app = app; }
}, 'versions');
