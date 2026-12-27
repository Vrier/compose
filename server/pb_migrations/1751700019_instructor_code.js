/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — a code for anyone who teaches (S214).

   invite_codes  published   the sign-up form shows this code and fills it in
                             (GET /api/compose/instructor-code, signup.pb.js)

   The code made here is published. It is named after the ordering
   source of Kratzer (1981), which ranks worlds by an ideal. To stop new instructor accounts, untick
   `active` on its record in the admin dashboard: the form then asks for a code
   to be written for, and accounts already made stay as they are.
   =========================================================================== */
migrate((app) => {
  const codes = app.findCollectionByNameOrId('invite_codes');
  codes.fields.add(new BoolField({ name: 'published' }));
  app.save(codes);
  const rec = new Record(codes);
  rec.set('code', 'BETTER-WORLDS');
  rec.set('note', 'For anyone who teaches: the sign-up form shows it. Untick active to stop new instructor accounts.');
  rec.set('max_uses', 0); // 0 = unlimited
  rec.set('used_count', 0);
  rec.set('active', true);
  rec.set('published', true);
  app.save(rec);
}, (app) => {
  try { app.delete(app.findFirstRecordByFilter('invite_codes', "code = 'BETTER-WORLDS'")); } catch (_) {}
  const codes = app.findCollectionByNameOrId('invite_codes');
  codes.fields.removeByName('published');
  app.save(codes);
});
