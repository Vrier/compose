/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — hints in a game with friends (S242).

   whos_rooms gets:
     hints   how many each player may have, as whoever made the game chose:
             0 none (and every game from before), 1 to 3, or -1 for no limit
     used    the hints taken, in order: [seat, clue or team, how many questions
             the game had by then]. What a hint said, or which team was looked
             up, is not sent and not kept.
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('whos_rooms');
  c.fields.add(new NumberField({ name: 'hints', min: -1, max: 3, onlyInt: true }));
  c.fields.add(new JSONField({ name: 'used', maxSize: 10000 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId('whos_rooms');
  for (const f of ['hints', 'used']) c.fields.removeByName(f);
  app.save(c);
});
