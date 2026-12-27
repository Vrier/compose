/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — the colour of a version (S216).

   versions.colour    the name of one of COMPOSE_COLOURS (compose/app.jsx), which
                      its instructor chooses on My versions and its students see on
                      its headings. Empty is no colour. A name the app does not
                      know is no colour either, so a new one needs no migration.
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('versions');
  c.fields.add(new TextField({ name: 'colour', max: 12, pattern: '^[a-z]*$' }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId('versions');
  c.fields.removeByName('colour');
  app.save(c);
});
