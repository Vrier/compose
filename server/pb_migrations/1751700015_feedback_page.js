/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — the Feedback received page (S145, pb_hooks/feedback.pb.js).

   feedback  state   new | planned | done, in place of the tick `done`
             note    what the reader wrote down about the message, for himself
             seen    it has been on his screen; the morning's look at the server
                     says how many have not (deploy/feedback-count.sh)
   users     feedback_admin   may open the page. Set in the admin dashboard
             only, as `dace_admin` is, and here for the owner's account. An
             address is not confirmed when an account is made, so the account
             has to be an instructor's, which takes an invite code.
   =========================================================================== */
migrate((app) => {
  const c = app.findCollectionByNameOrId('feedback');
  c.fields.add(new SelectField({ name: 'state', maxSelect: 1, values: ['new', 'planned', 'done'] }));
  c.fields.add(new TextField({ name: 'note', max: 2000 }));
  c.fields.add(new BoolField({ name: 'seen' }));
  app.save(c);
  app.db().newQuery("UPDATE feedback SET state = CASE WHEN done THEN 'done' ELSE 'new' END, seen = done").execute();
  c.fields.removeByName('done');
  app.save(c);

  const users = app.findCollectionByNameOrId('users');
  users.fields.add(new BoolField({ name: 'feedback_admin' }));
  app.save(users);
  app.db().newQuery("UPDATE users SET feedback_admin = TRUE WHERE email = 'tom.stephen64@gmail.com' AND role = 'instructor'").execute();
}, (app) => {
  const c = app.findCollectionByNameOrId('feedback');
  c.fields.add(new BoolField({ name: 'done' }));
  app.save(c);
  app.db().newQuery("UPDATE feedback SET done = (state = 'done')").execute();
  for (const f of ['state', 'note', 'seen']) c.fields.removeByName(f);
  app.save(c);
  const users = app.findCollectionByNameOrId('users');
  users.fields.removeByName('feedback_admin');
  app.save(users);
});
