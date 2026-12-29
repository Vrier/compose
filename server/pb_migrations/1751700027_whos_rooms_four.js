/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — up to four people in a game (S238).

   whos_rooms, one record per game, gets:
     seats      how many are to play, 2 to 4; 0 in a game made by a page from
                before S238, which goes on as it was
     how        also race (everybody has the same footballer, and nobody waits)
                and link (dealt footballers with something in common)
     started    whether it has begun: when the last seat is taken, or when
                whoever made it says so. heads and ends are set then
     picks      where each picks for the next: what each has picked
     at         the seat that is to ask, or -1
     link       the question in questions.json that is a yes for every footballer
                in a linked game, or -1
     pool       who could be dealt, as a number from 0 to 14: three times how obscure
                (0 to 4) and which players (0 everyone, 1 still playing, 2 in the
                Premier League); -1 where they were picked
     cols       each seat's shirt colour, 0 to 3
     prev, old  where each seat sat in the game before (or -1), and its code
     score      games won by each seat, over the games played one after another
     idle       how many turns running each seat has been skipped
   Still numbers and fixed words, and nothing that anybody typed.

   whos_friends counts three more: more (games with three or four players), races
   and linked.
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('whos_rooms');
  c.fields.getByName('how').values = ['deal', 'pick', 'race', 'link'];
  c.fields.getByName('first').max = 3;
  for (const f of ['seats', 'at', 'link', 'pool']) c.fields.add(new NumberField({ name: f, onlyInt: true }));
  c.fields.add(new BoolField({ name: 'started' }));
  for (const f of ['picks', 'cols', 'prev', 'score', 'idle']) c.fields.add(new JSONField({ name: f, maxSize: 100 }));
  c.fields.add(new TextField({ name: 'old', max: 6 }));
  app.save(c);
  const t = app.findCollectionByNameOrId('whos_friends');
  for (const f of ['more', 'races', 'linked']) t.fields.add(new NumberField({ name: f, min: 0, onlyInt: true }));
  app.save(t);
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  if (!rules.some((r) => r.label === 'POST /api/whos/rooms/start')) rules.push({ label: 'POST /api/whos/rooms/start', maxRequests: 20, duration: 60 });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) if (r.label !== 'POST /api/whos/rooms/start') rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  const t = app.findCollectionByNameOrId('whos_friends');
  for (const f of ['more', 'races', 'linked']) t.fields.removeByName(f);
  app.save(t);
  for (const r of app.findRecordsByFilter('whos_rooms', 'seats > 0', '', 0, 0)) app.delete(r);          // the pages from before cannot open these
  const c = app.findCollectionByNameOrId('whos_rooms');
  for (const f of ['seats', 'at', 'link', 'pool', 'started', 'picks', 'cols', 'prev', 'score', 'idle', 'old']) c.fields.removeByName(f);
  c.fields.getByName('how').values = ['deal', 'pick'];
  c.fields.getByName('first').max = 1;
  app.save(c);
});
