/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   DACE — ratings from 1 to 7 (plan: Vrier/dace PLAN.md, "The 1–7 scale").

   dace_events.kind += reading | unreading: the judge marks that a sentence is
   better on another reading than the one asked about (like flag / unflag).
   Nothing else changes in the schema: a rating is stored in `response` as "1"
   to "7" (dace_lib.js, RESPONSES), and no earlier event is touched. The
   three-point answers stay in the log as they were given.
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('dace_events');
  c.fields.getByName('kind').values = ['judge', 'flag', 'unflag', 'reading', 'unreading', 'note', 'sentence', 'nominal'];
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId('dace_events');
  c.fields.getByName('kind').values = ['judge', 'flag', 'unflag', 'note', 'sentence', 'nominal'];
  app.save(c);
});
