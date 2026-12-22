/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — nobody writes to `drafts` (S124).

   The collection was made for drafts kept on the server (N0) and never used by
   the app, while any account could put 2 MB records into it without end. What
   is there can still be read and deleted by its owner.
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('drafts');
  c.createRule = null;
  c.updateRule = null;
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId('drafts');
  c.createRule = "@request.auth.id != '' && @request.body.user = @request.auth.id";
  c.updateRule = 'user = @request.auth.id';
  app.save(c);
});
