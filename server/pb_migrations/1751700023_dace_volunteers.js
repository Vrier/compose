/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   DACE — volunteer judges (plan: Vrier/dace PLAN.md, "Two kinds of judge").

   A judge is on the panel (paid or named, every card, code J01 …) or a
   volunteer (anonymous, short rounds, code V001 …). Both append to
   dace_events under the same rules, and every export keeps them apart.

   users        += dace_tier (text)     '' = panel, 'volunteer'; set by the join
                                        route or the dashboard, pinned by
                                        users_guard.pb.js
                += nickname (text)      what a volunteer asked to be called; never
                                        in an export
                += dace_consent (text)  the version of the consent text the
                                        volunteer agreed to; pinned
   invite_codes += volunteer (bool)     a code that only
                                        /api/dace/volunteer/join accepts
   rate limits  the join route, 40 a minute from one address, so that a class on
                one network can join together (as for student accounts, S223).

   With no active volunteer code in invite_codes nobody can join, so this can go
   live before the volunteers are invited.
   =========================================================================== */
const JOIN = { label: 'POST /api/dace/volunteer/join', maxRequests: 40, duration: 60 };

migrate((app) => {
  const users = app.findCollectionByNameOrId('users');
  users.fields.add(new Field({ name: 'dace_tier', type: 'text', max: 12 }));
  users.fields.add(new Field({ name: 'nickname', type: 'text', max: 30 }));
  users.fields.add(new Field({ name: 'dace_consent', type: 'text', max: 20 }));
  app.save(users);

  const codes = app.findCollectionByNameOrId('invite_codes');
  codes.fields.add(new Field({ name: 'volunteer', type: 'bool' }));
  app.save(codes);

  // the rules in force are kept, and the whole object is assigned (goja copies nested structs, S5)
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) {
    if (r.label !== JOIN.label) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  }
  rules.push({ label: JOIN.label, maxRequests: JOIN.maxRequests, duration: JOIN.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) {
    if (r.label !== JOIN.label) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  }
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  const codes = app.findCollectionByNameOrId('invite_codes');
  codes.fields.removeByName('volunteer');
  app.save(codes);
  const users = app.findCollectionByNameOrId('users');
  for (const f of ['dace_tier', 'nickname', 'dace_consent']) users.fields.removeByName(f);
  app.save(users);
});
