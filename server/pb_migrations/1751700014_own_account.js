/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — changing a password and deleting an account (S132).

   users.deleteRule   null. PocketBase's own rule let a signed-in account
                      delete itself with one request and no password, and
                      everything that belongs to it went with it: an
                      instructor's versions with the enrolments of their
                      students, a judge's DACE judgements. An account is now
                      deleted by POST /api/compose/delete-account
                      (pb_hooks/own_account.pb.js), or in the dashboard.
   The two rate limits are ADDED to the rules in force (see 1751700010).
   =========================================================================== */
migrate((app) => {
  const users = app.findCollectionByNameOrId('users');
  users.deleteRule = null;
  app.save(users);

  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  for (const label of ['POST /api/compose/change-password', 'POST /api/compose/delete-account']) {
    if (!rules.some((r) => r.label === label)) rules.push({ label: label, maxRequests: 5, duration: 60 });
  }
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const mine = ['POST /api/compose/change-password', 'POST /api/compose/delete-account'];
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) if (mine.indexOf(r.label) === -1) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  const users = app.findCollectionByNameOrId('users');
  users.deleteRule = 'id = @request.auth.id';
  app.save(users);
});
