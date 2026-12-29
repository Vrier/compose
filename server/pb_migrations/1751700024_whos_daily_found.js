/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — players who carried on after the program (S227).

   whos_daily.found   how many of the games counted under `lost` went on until
                      the player had found their footballer. Since 28 December
                      2026 a daily game doesn't stop when the program gets there
                      first, so `lost` says only who was first.
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('whos_daily');
  c.fields.add(new Field({ name: 'found', type: 'number', min: 0, onlyInt: true }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId('whos_daily');
  c.fields.removeByName('found');
  app.save(c);
});
