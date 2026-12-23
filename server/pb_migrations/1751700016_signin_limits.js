/// <reference path="../pb_data/types.d.ts" />
/* S152: a class signing in together was turned away. Two causes.

   One budget, 8 a minute from one address, covered every password sign-in
   and the session check each signed-in page makes as it loads. A class on
   one campus network shares an address. Now the users collection has a
   budget for each: 40 password sign-ins a minute, and 120 session checks,
   which need a token already issued and so guess nothing. `*:auth` stays
   at 8 for everything else, the administrator's sign-in among them:
   PocketBase takes the most particular rule that fits.

   And nothing told PocketBase where a request came from. It listens on
   127.0.0.1 behind Caddy (deploy/compose.service, deploy/Caddyfile), so
   unless the dashboard said otherwise every visitor counted as one address
   and each limit here was a limit on the whole site. Caddy writes the
   visitor's address last in X-Forwarded-For and drops what a visitor put
   there, so the last entry is the one to read. A setting already made on
   the dashboard is left as it is.

   The rules in force are kept and added to, and each whole object is
   assigned: goja copies nested structs (S5). */
const SIGNIN = [
  { label: 'users:authWithPassword', maxRequests: 40, duration: 60 },
  { label: 'users:authRefresh', maxRequests: 120, duration: 60 },
];
migrate((app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) {
    if (!SIGNIN.some((m) => m.label === r.label)) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  }
  for (const m of SIGNIN) rules.push({ label: m.label, maxRequests: m.maxRequests, duration: m.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  if (!(s.trustedProxy.headers || []).length) s.trustedProxy = { headers: ['X-Forwarded-For'], useLeftmostIP: false };
  app.save(s);
}, (app) => {
  // The address setting stays: there is no telling here who made it.
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) {
    if (!SIGNIN.some((m) => m.label === r.label)) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  }
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
});
