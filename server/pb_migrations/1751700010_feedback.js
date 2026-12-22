/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — feedback from anyone (S121).

   feedback   one record per message sent with the app's Send feedback form,
              by POST /api/compose/feedback (pb_hooks/feedback.pb.js). No
              account is needed and none is recorded. Every API rule is null:
              a message is read in the admin dashboard (/_/ → feedback) and
              nowhere else.
     kind     problem | idea | other
     message  what was written
     email    only if the sender gave one, for a reply
     context  { sheet, exercise, version, layout, browser }, only if the
              sender left "Send with it" ticked; the form lists it in full
     done     a tick for whoever reads them

   The rate limit is ADDED to the rules in force, which may have been changed
   by hand in the dashboard. Assign the whole rateLimits object (S5).
   =========================================================================== */
migrate((app) => {
  const c = new Collection({
    type: 'base',
    name: 'feedback',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'kind',    type: 'select', required: true, maxSelect: 1, values: ['problem', 'idea', 'other'] },
      { name: 'message', type: 'text', required: true, max: 4000 },
      { name: 'email',   type: 'text', max: 200 },
      { name: 'context', type: 'json', maxSize: 4000 },
      { name: 'done',    type: 'bool' },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
    ],
    indexes: ['CREATE INDEX `idx_feedback_created` ON `feedback` (`created`)'],
  });
  app.save(c);

  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  if (!rules.some((r) => r.label === 'POST /api/compose/feedback')) rules.push({ label: 'POST /api/compose/feedback', maxRequests: 10, duration: 60 });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) if (r.label !== 'POST /api/compose/feedback') rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  app.delete(app.findCollectionByNameOrId('feedback'));
});
