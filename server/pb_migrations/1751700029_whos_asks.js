/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — questions players suggest, and daily games found with a
   hint (S240).

   whos_asks, one record per suggested question, whoever sent it:
     text    the question as it was first typed, at most 120 characters
     key     the same in small letters without punctuation, so that a question
             sent twice is one record
     times   how often it was sent
     last    the day it was last sent
     done    set when the owner has dealt with it
   Nothing says who sent it. Written by whos_asks.pb.js only, and read at /whos/.

   whos_daily: hinted, hints and found_hinted are for games found with one hint
   what helped, helps and found_helped are for games found with help.
   =========================================================================== */
migrate((app) => {
  app.save(new Collection({
    type: 'base',
    name: 'whos_asks',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'text', type: 'text', required: true, max: 120 },
      { name: 'key', type: 'text', required: true, max: 120 },
      { name: 'times', type: 'number', min: 0, onlyInt: true },
      { name: 'last', type: 'text', max: 10 },
      { name: 'done', type: 'bool' },
    ],
    indexes: ['CREATE UNIQUE INDEX `idx_whos_asks_key` ON `whos_asks` (`key`)'],
  }));
  const c = app.findCollectionByNameOrId('whos_daily');
  for (const f of ['hinted', 'found_hinted']) c.fields.add(new NumberField({ name: f, min: 0, onlyInt: true }));
  c.fields.add(new JSONField({ name: 'hints', maxSize: 4000 }));
  app.save(c);
  const s = app.settings(), rules = [];
  for (const r of s.rateLimits.rules || []) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  if (!rules.some((r) => r.label === 'POST /api/whos/asks')) rules.push({ label: 'POST /api/whos/asks', maxRequests: 6, duration: 60 });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings(), rules = [];
  for (const r of s.rateLimits.rules || []) if (r.label !== 'POST /api/whos/asks') rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  const c = app.findCollectionByNameOrId('whos_daily');
  for (const f of ['hinted', 'found_hinted', 'hints']) c.fields.removeByName(f);
  app.save(c);
  app.delete(app.findCollectionByNameOrId('whos_asks'));
});
