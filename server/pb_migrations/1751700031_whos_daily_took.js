/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — how everyone did on a daily game (S243).

   whos_daily gets:
     took   for each number of questions, how many people got there with it,
            whether before the program or after it, and with or without hints.
            It starts when this goes up: the days before have some of those
            numbers and not others, which would be no fair picture.
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('whos_daily');
  c.fields.add(new JSONField({ name: 'took', maxSize: 4000 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId('whos_daily');
  c.fields.removeByName('took');
  app.save(c);
});
