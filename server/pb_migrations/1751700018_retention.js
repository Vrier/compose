/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — how long things are kept (S189, pb_hooks/retention.pb.js; what
   people are told is /privacy/, build/privacy-body.html).

   users.last_used    the last day the account signed in or opened the app
                      signed in. An account three years unused is deleted.
   feedback.done_at   when the message was marked done. It is deleted a year on.

   Neither was recorded before, so both start from the day this runs: no
   account goes before three years from then, and no message before one.
   =========================================================================== */
migrate((app) => {
  const users = app.findCollectionByNameOrId('users');
  users.fields.add(new DateField({ name: 'last_used' }));
  app.save(users);
  app.db().newQuery("UPDATE users SET last_used = strftime('%Y-%m-%d 00:00:00.000Z', 'now')").execute();

  const c = app.findCollectionByNameOrId('feedback');
  c.fields.add(new DateField({ name: 'done_at' }));
  app.save(c);
  app.db().newQuery("UPDATE feedback SET done_at = strftime('%Y-%m-%d 00:00:00.000Z', 'now') WHERE state = 'done'").execute();
}, (app) => {
  const users = app.findCollectionByNameOrId('users');
  users.fields.removeByName('last_used');
  app.save(users);
  const c = app.findCollectionByNameOrId('feedback');
  c.fields.removeByName('done_at');
  app.save(c);
});
