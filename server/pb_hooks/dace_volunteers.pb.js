/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   DACE — volunteers at https://dace.tstephen.com/judge/ (migration 1751700023;
   plan in Vrier/dace PLAN.md, "Two kinds of judge").

   POST /api/dace/volunteer/join
     { code, nickname, variety, linguist, adult, consent, consent_publish }
     Makes an account with no email and no name: the server gives it an address
     that cannot receive mail and a random password, and answers with the two as
     one KEY (XXXXXXXX-XXXX-XXXX-XXXX). The page signs in with it and shows it to
     the volunteer, who needs it on another device. It is not kept here in a
     readable form, so a lost key cannot be given again. `code` is an
     invite_codes record with `volunteer` ticked; `consent` names the version of
     the text agreed to.

   GET  /api/dace/volunteer/counts     (volunteers and dace_admin)
     How many volunteers have answered each sentence, for the page to choose the
     ones answered least: { people, cells: { "<verb>|<item>@<version>": n } }.
     Counts only: a volunteer is never sent anyone's ratings.

   POST /api/dace/volunteer/withdraw   { confirm: true }   (volunteers)
     Deletes the account and every rating it gave, at once.

   GET  /api/dace/volunteers           (dace_admin) each volunteer's progress
   GET  /api/dace/volunteers.csv       (dace_admin) their register, columns as in
                                       judges.csv; no nickname
   GET  /api/dace/volunteer-events.csv (dace_admin) their events, columns as in
                                       events.csv
   =========================================================================== */
routerAdd('POST', '/api/dace/volunteer/join', (e) => {
  const lib = require(__hooks + '/dace_lib.js');
  const b = e.requestInfo().body || {};
  const code = String(b.code || '').trim(), nickname = String(b.nickname || '').trim(), variety = String(b.variety || '').trim();
  const consent = String(b.consent || '').trim();
  if (!nickname || nickname.length > 30) return e.json(400, { error: 'Choose a nickname of up to 30 characters.' });
  if (nickname.includes('@')) return e.json(400, { error: 'Choose a nickname that is not an email address.' });
  if (!variety || variety.length > 80) return e.json(400, { error: 'Say which variety of English you speak.' });
  if (b.adult !== true) return e.json(400, { error: 'You need to be 18 or over to take part.' });
  if (!consent || consent.length > 20) return e.json(400, { error: 'You need to agree to take part.' });

  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // none that look alike
  const id = $security.randomStringWithAlphabet(8, LETTERS), secret = $security.randomStringWithAlphabet(12, LETTERS);
  let refused = '';
  try {
    // one at a time, so that a class joining together gets a code each
    $app.runInTransaction((tx) => {
      let inv = null;
      try { inv = tx.findFirstRecordByFilter('invite_codes', 'code = {:c} && active = true && volunteer = true && judge != true', { c: code }); } catch (_) { /* not found */ }
      if (!inv || (inv.getInt('max_uses') > 0 && inv.getInt('used_count') >= inv.getInt('max_uses'))) { refused = 'This link is not taking volunteers.'; return; }
      const u = new Record(tx.findCollectionByNameOrId('users'));
      u.set('email', 'v-' + id.toLowerCase() + '@volunteer.invalid');
      u.set('password', secret);
      u.set('verified', true); // there is no address to verify
      u.set('role', 'student'); // privilege floor on the COMPOSE side
      u.set('judge', true);
      u.set('dace_tier', 'volunteer');
      u.set('judge_code', lib.nextJudgeCode(tx, true));
      u.set('nickname', nickname);
      u.set('variety', variety);
      u.set('linguist', b.linguist === true);
      u.set('consent_publish', b.consent_publish === true);
      u.set('dace_consent', consent);
      u.set('profile_done', true);
      tx.save(u);
      inv.set('used_count', inv.getInt('used_count') + 1);
      tx.save(inv);
    });
  } catch (err) {
    $app.logger().error('dace: a volunteer could not join', 'error', String(err));
    return e.json(500, { error: 'That did not work. Try again in a moment.' });
  }
  if (refused) return e.json(400, { error: refused });
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, { key: [id, secret.slice(0, 4), secret.slice(4, 8), secret.slice(8)].join('-') });
});

routerAdd('GET', '/api/dace/volunteer/counts', (e) => {
  const lib = require(__hooks + '/dace_lib.js');
  if (!e.auth) return e.json(401, { error: 'sign in first' });
  if (!lib.isVolunteer(e.auth) && !e.auth.getBool('dace_admin')) return e.json(403, { error: 'not a DACE volunteer' });
  const rows = arrayOf(new DynamicModel({ verb: '', item: '', frame_v: 0, n: 0 }));
  // each volunteer's latest answer to each card (an answer taken back is none)
  $app.db().newQuery(`SELECT verb, item, frame_v, COUNT(*) AS n FROM (
      SELECT ev.verb, ev.item, ev.frame_v, ev.response,
        ROW_NUMBER() OVER (PARTITION BY ev.user, ev.verb, ev.feature ORDER BY ev.at DESC, ev.created DESC, ev.rowid DESC) AS latest
      FROM dace_events ev JOIN users u ON u.id = ev.user
      WHERE u.dace_tier = 'volunteer' AND ev.kind = 'judge' AND ev.repeat = 0)
    WHERE latest = 1 AND response != 'clear'
    GROUP BY verb, item, frame_v`).all(rows);
  const cells = {};
  for (const r of rows) cells[r.verb + '|' + r.item + '@' + r.frame_v] = r.n;
  const people = new DynamicModel({ n: 0 });
  $app.db().newQuery("SELECT COUNT(DISTINCT ev.user) AS n FROM dace_events ev JOIN users u ON u.id = ev.user WHERE u.dace_tier = 'volunteer' AND ev.kind = 'judge'").one(people);
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, { people: people.n, cells: cells });
});

routerAdd('POST', '/api/dace/volunteer/withdraw', (e) => {
  const lib = require(__hooks + '/dace_lib.js');
  if (!e.auth) return e.json(401, { error: 'sign in first' });
  if (!lib.isVolunteer(e.auth) || e.auth.getBool('dace_admin')) return e.json(403, { error: 'not a DACE volunteer' });
  if ((e.requestInfo().body || {}).confirm !== true) return e.json(400, { error: 'confirm is required' });
  $app.delete($app.findRecordById('users', e.auth.id)); // events and cache cascade
  return e.json(200, { ok: true });
});

routerAdd('GET', '/api/dace/volunteers', (e) => {
  const lib = require(__hooks + '/dace_lib.js');
  const no = lib.refusal(e);
  if (no) return e.json(no.status, { error: no.error });
  const out = [];
  for (const j of $app.findRecordsByFilter('users', lib.VOLUNTEERS, 'judge_code', 0, 0)) {
    const s = lib.standing($app, j);
    out.push({ id: j.id, judge_code: j.getString('judge_code'), nickname: j.getString('nickname'), variety: j.getString('variety'),
      linguist: j.getBool('linguist'), consent_publish: j.getBool('consent_publish'),
      joined: lib.iso(j.get('created')).slice(0, 10), cells: s.cells, events: s.events, last_activity: s.last || null });
  }
  e.response.header().set('Cache-Control', 'no-store');
  return e.json(200, { volunteers: out });
});

routerAdd('GET', '/api/dace/volunteers.csv', (e) => {
  const lib = require(__hooks + '/dace_lib.js');
  const no = lib.refusal(e);
  if (no) return e.json(no.status, { error: no.error });
  return lib.sendCsv(e, 'dace_volunteers.csv', lib.registerCsv($app, lib.VOLUNTEERS));
});

routerAdd('GET', '/api/dace/volunteer-events.csv', (e) => {
  const lib = require(__hooks + '/dace_lib.js');
  const no = lib.refusal(e);
  if (no) return e.json(no.status, { error: no.error });
  return lib.sendCsv(e, 'dace_volunteer_events.csv', lib.eventsCsv($app, lib.VOLUNTEER_EVENTS, {}));
});
