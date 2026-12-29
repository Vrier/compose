/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — games between two people (S230).

   whos_rooms   one record per game, made by POST /api/whos/rooms and deleted
                two days after its last move (pb_hooks/whos_rooms.pb.js). It
                holds numbers and fixed words: no name, no account, no address
                and nothing anybody typed. Every API rule is null.
     code       six characters, given to the friend
     keys       the two players' keys, hashed. A key is made here, is kept in the
                player's browser and is what lets them move
     how        deal (both footballers dealt) or pick (each picks the other's)
     heads      [a, b]: the footballer on the head of each, as a place in the
                page's players.json, or -1 while it is still to be picked
     first      who asks first, 0 or 1
     log        [[who, ask | guess, place in questions.json or players.json, answer, wording], …]
     ends       [a, b]: how it ended for each, "" | found | quit
     next       the code of the game they went on to
     moved      when it was last moved in

   The rate limits are ADDED to the rules in force (see 1751700010_feedback.js).
   One game is looked at every few seconds from each side.
   =========================================================================== */
migrate((app) => {
  const LIMITS = [
    { label: 'POST /api/whos/rooms', maxRequests: 10, duration: 60 },
    { label: 'POST /api/whos/rooms/join', maxRequests: 20, duration: 60 },
    { label: 'POST /api/whos/rooms/move', maxRequests: 60, duration: 60 },
    { label: 'POST /api/whos/rooms/look', maxRequests: 240, duration: 60 },
  ];
  app.save(new Collection({
    type: 'base',
    name: 'whos_rooms',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'code', type: 'text', required: true, max: 6 },
      { name: 'keys', type: 'json', maxSize: 400 },
      { name: 'how', type: 'select', maxSelect: 1, values: ['deal', 'pick'], required: true },
      { name: 'heads', type: 'json', maxSize: 100 },
      { name: 'first', type: 'number', min: 0, max: 1, onlyInt: true },
      { name: 'log', type: 'json', maxSize: 20000 },
      { name: 'ends', type: 'json', maxSize: 100 },
      { name: 'next', type: 'text', max: 6 },
      { name: 'moved', type: 'date' },
    ],
    indexes: ['CREATE UNIQUE INDEX `idx_whos_rooms_code` ON `whos_rooms` (`code`)', 'CREATE INDEX `idx_whos_rooms_moved` ON `whos_rooms` (`moved`)'],
  }));
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  for (const m of LIMITS) if (!rules.some((r) => r.label === m.label)) rules.push(m);
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) if (r.label.indexOf('POST /api/whos/rooms') !== 0) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  app.delete(app.findCollectionByNameOrId('whos_rooms'));
});
