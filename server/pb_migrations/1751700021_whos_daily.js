/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — how the daily game goes (S222).

   whos_daily   one record per daily game, with nothing in it but totals. The
                page adds to them through POST /api/whos/daily
                (pb_hooks/whos_daily.pb.js) when someone starts a daily game and
                when they first finish it. No record is made of a single game,
                so there is nothing here about anybody. Every API rule is null:
                the owner reads the totals at /whos/.
     day        the number of the daily game (1 is 28 December 2026)
     started    games in which a first question was asked
     late       those of them started after their own day, from Past games
     won, lost, gave   how the finished ones ended
     wins       { "7": 3, … }: how many of the wins took so many questions

   The rate limit is ADDED to the rules in force (see 1751700010_feedback.js).
   =========================================================================== */
migrate((app) => {
  const count = (name) => ({ name: name, type: 'number', min: 0, onlyInt: true });
  app.save(new Collection({
    type: 'base',
    name: 'whos_daily',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'day', type: 'number', required: true, min: 1, onlyInt: true },
      count('started'), count('late'), count('won'), count('lost'), count('gave'),
      { name: 'wins', type: 'json', maxSize: 4000 },
    ],
    indexes: ['CREATE UNIQUE INDEX `idx_whos_daily_day` ON `whos_daily` (`day`)'],
  }));

  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  if (!rules.some((r) => r.label === 'POST /api/whos/daily')) rules.push({ label: 'POST /api/whos/daily', maxRequests: 20, duration: 60 });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) if (r.label !== 'POST /api/whos/daily') rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  app.delete(app.findCollectionByNameOrId('whos_daily'));
});
