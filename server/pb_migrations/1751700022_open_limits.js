/// <reference path="../pb_data/types.d.ts" />
/* S223: the limits for a site that is made known.

   A class makes its accounts and enters its code together, on a network
   that shares one address: 40 student accounts and 40 codes a minute, as
   for signing in (1751700016). An instructor's account stays at 5.

   What takes room on the disk is held back the more for it. One address
   makes 40 versions and 120 progress records in ten minutes, and changes
   a version 60 times a minute. What one account can hold is in
   versions.pb.js and limits.pb.js.

   (1751700021 is the number of another session's migration.)
   The rules in force are kept and added to, and each whole object is
   assigned: goja copies nested structs (S5). */
const OPEN = [
  { label: 'POST /api/compose/register-student', maxRequests: 40, duration: 60 },
  { label: 'POST /api/compose/redeem', maxRequests: 40, duration: 60 },
  { label: 'versions:create', maxRequests: 40, duration: 600 },
  { label: 'versions:update', maxRequests: 60, duration: 60 },
  { label: 'progress:create', maxRequests: 120, duration: 600 },
];
const BEFORE = [
  { label: 'POST /api/compose/register-student', maxRequests: 5, duration: 60 },
  { label: 'POST /api/compose/redeem', maxRequests: 10, duration: 60 },
];
migrate((app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) {
    if (!OPEN.some((m) => m.label === r.label)) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  }
  for (const m of OPEN) rules.push({ label: m.label, maxRequests: m.maxRequests, duration: m.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) {
    if (!OPEN.some((m) => m.label === r.label)) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  }
  for (const m of BEFORE) rules.push({ label: m.label, maxRequests: m.maxRequests, duration: m.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
});
