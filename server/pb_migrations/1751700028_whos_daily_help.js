/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — daily games found with help (S239).

   Since 30 December 2026 a player of the daily game can look at any time at who
   the program thinks they are, and a game in which they did is found with help.
     whos_daily.helped       how many of the games counted under `won` were
     whos_daily.helps        how many questions those took, { questions: games };
                             `wins` has the same for the ones without help
     whos_daily.found_helped how many of the games counted under `found` were
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('whos_daily');
  for (const f of ['helped', 'found_helped']) c.fields.add(new NumberField({ name: f, min: 0, onlyInt: true }));
  c.fields.add(new JSONField({ name: 'helps', maxSize: 4000 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId('whos_daily');
  for (const f of ['helped', 'found_helped', 'helps']) c.fields.removeByName(f);
  app.save(c);
});
