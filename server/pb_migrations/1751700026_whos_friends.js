/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — games between two people, counted (S233).

   whos_friends   one record per day (UTC), with nothing in it but totals. The
                  hook adds to them as games are made, joined and finished
                  (whos_rooms.pb.js), since a game itself is deleted two days
                  after its last move. Nothing says who played, and nothing here
                  can be traced to a game. Every API rule is null: the owner
                  reads the totals at /whos/.
     day        2026-12-29
     made       games made. Of those, picked: each picks the other's footballer;
                again: another game with the same friend
     joined     games a second person joined
     finished   games in which both found their footballer or gave up
     dropped    games deleted by whoever made them before anybody joined

   The games held when this runs are counted under the day of their last move.
   The rate limit is ADDED to the rules in force (see 1751700010_feedback.js).
   =========================================================================== */
migrate((app) => {
  const FIELDS = ['made', 'picked', 'again', 'joined', 'finished', 'dropped'];
  const c = new Collection({
    type: 'base',
    name: 'whos_friends',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [{ name: 'day', type: 'text', required: true, max: 10 }].concat(FIELDS.map((f) => ({ name: f, type: 'number', min: 0, onlyInt: true }))),
    indexes: ['CREATE UNIQUE INDEX `idx_whos_friends_day` ON `whos_friends` (`day`)'],
  });
  app.save(c);

  const json = (r, f) => { try { return JSON.parse(r.getString(f)) || []; } catch (_) { return []; } };
  const days = {}, held = app.findRecordsByFilter('whos_rooms', "code != ''", 'moved', 0, 0), later = held.map((r) => r.getString('next'));
  for (const r of held) {
    const d = days[r.getString('moved').slice(0, 10)] = days[r.getString('moved').slice(0, 10)] || {}, add = (f) => { d[f] = (d[f] || 0) + 1; };
    add('made');
    if (r.getString('how') === 'pick') add('picked');
    if (later.indexOf(r.getString('code')) !== -1) add('again');
    if (json(r, 'keys').length === 2) add('joined');
    if (json(r, 'ends').filter((x) => x).length === 2) add('finished');
  }
  for (const day in days) {
    const r = new Record(c);
    r.set('day', day);
    for (const f in days[day]) r.set(f, days[day][f]);
    app.save(r);
  }

  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  if (!rules.some((r) => r.label === 'POST /api/whos/rooms/drop')) rules.push({ label: 'POST /api/whos/rooms/drop', maxRequests: 20, duration: 60 });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) if (r.label !== 'POST /api/whos/rooms/drop') rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  app.delete(app.findCollectionByNameOrId('whos_friends'));
});
