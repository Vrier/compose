/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — the attempt log (S163), stage 2 of claude/attempt-log-design.md:
   the server. Nothing is recorded by this migration, and nothing can be until
   study_settings.state is set to open in the admin dashboard: while it is dark,
   the routes of study.pb.js answer 404 as if they were not there.

   study_settings      one record. Every API rule is null: it is edited in the
                       admin dashboard (/_/ → study_settings).
     state       dark | open | closed. dark: no route. open: records are taken.
                 closed: no more are taken; a participant can still delete
                 their record, and the exports still work.
     consent_v   the version of the consent text in force
     public      whether the public site (a record with no cohort) is invited
     next_code   the number the next participant's code takes; never lowered,
                 so that a code is not given twice

   study_cohorts       one record for each class or study code. Rules null.
     cohort      the class's slug, or a study code
     invited     whether its records are taken
     release     a date before which its records are left out of every export
                 (a class the researcher teaches: after its marks are final)
     note        for the owner

   study_participants  one record for each study number that has sent a
                       record: the code it is exported under (P001 onwards),
                       the cohort and consent version of its first record.
                       Deleted with the participant's records. Rules null.

   study_events        one record for each act, append-only. Rules null: the
                       page writes through POST /api/compose/study/events and
                       nobody reads but an account with study_admin, through
                       the export routes, by code.
     pid         the study number
     sid, seq    a number for the page load, and the running count within it.
                 The three are unique together, so that a record sent twice is
                 kept once. The count is the page load's and not the
                 participant's: two tabs share a study number, and a count
                 they both kept would give two records one number.
     t, at       the browser's clock in milliseconds, and the server's
     kind        the act (study_lib.js, KINDS)
     consent_v, app_v, cohort, sheet, sheet_h, item
     d           the rest: node, rule, input, want, verdict, why, n, ms, hint,
                 ui, x (study_lib.js, checkEvent)

   No record holds an account, a name, an email address or an IP address, and
   nothing relates a record to `users`, so deleting an account leaves the log
   alone and the log cannot be read back to an account.

   users += study_admin (bool), pinned by users_guard.pb.js: who may export.

   The rate limits are ADDED to the rules in force and the whole object is
   assigned (see 1751700010_feedback.js). A class on one campus network shares
   an address (S152), and each page sends a batch every half minute or every
   twenty records, so the budget for records is wide; the cap on what is held
   (study.pb.js, MAX_HELD) is what stops a flood from filling the disk.
   =========================================================================== */
const LIMITS = [
  { label: 'POST /api/compose/study/events', maxRequests: 300, duration: 60 },
  { label: 'POST /api/compose/study/withdraw', maxRequests: 10, duration: 60 },
];
migrate((app) => {
  const none = { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null };

  const settings = new Collection(Object.assign({
    type: 'base',
    name: 'study_settings',
    fields: [
      { name: 'state',     type: 'select', required: true, maxSelect: 1, values: ['dark', 'open', 'closed'] },
      { name: 'consent_v', type: 'number', onlyInt: true, min: 1 },
      { name: 'public',    type: 'bool' },
      { name: 'next_code', type: 'number', onlyInt: true, min: 1 },
      { name: 'updated',   type: 'autodate', onCreate: true, onUpdate: true },
    ],
  }, none));
  app.save(settings);
  const one = new Record(settings);
  one.set('state', 'dark'); one.set('consent_v', 1); one.set('public', false); one.set('next_code', 1);
  app.save(one);

  app.save(new Collection(Object.assign({
    type: 'base',
    name: 'study_cohorts',
    fields: [
      { name: 'cohort',  type: 'text', required: true, max: 80, pattern: '^[A-Za-z0-9][A-Za-z0-9_-]*$' },
      { name: 'invited', type: 'bool' },
      { name: 'release', type: 'date' },
      { name: 'note',    type: 'text', max: 300 },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
    ],
    indexes: ['CREATE UNIQUE INDEX `idx_study_cohorts_cohort` ON `study_cohorts` (`cohort`)'],
  }, none)));

  app.save(new Collection(Object.assign({
    type: 'base',
    name: 'study_participants',
    fields: [
      { name: 'pid',       type: 'text', required: true, max: 14 },
      { name: 'code',      type: 'text', required: true, max: 12 },
      { name: 'cohort',    type: 'text', max: 80 },
      { name: 'consent_v', type: 'number', onlyInt: true },
      { name: 'first',     type: 'date' },
    ],
    indexes: [
      'CREATE UNIQUE INDEX `idx_study_participants_pid` ON `study_participants` (`pid`)',
      'CREATE UNIQUE INDEX `idx_study_participants_code` ON `study_participants` (`code`)',
    ],
  }, none)));

  app.save(new Collection(Object.assign({
    type: 'base',
    name: 'study_events',
    fields: [
      { name: 'pid',       type: 'text', required: true, max: 14 },
      { name: 'seq',       type: 'number', onlyInt: true, min: 0 },
      { name: 'sid',       type: 'text', max: 16 },
      { name: 't',         type: 'number', onlyInt: true },
      { name: 'at',        type: 'date' },
      { name: 'kind',      type: 'text', required: true, max: 20 },
      { name: 'consent_v', type: 'number', onlyInt: true },
      { name: 'app_v',     type: 'text', max: 20 },
      { name: 'cohort',    type: 'text', max: 80 },
      { name: 'sheet',     type: 'text', max: 160 },
      { name: 'sheet_h',   type: 'text', max: 16 },
      { name: 'item',      type: 'text', max: 200 },
      { name: 'd',         type: 'json', maxSize: 9000 },
    ],
    indexes: [
      'CREATE UNIQUE INDEX `idx_study_events_pid_sid_seq` ON `study_events` (`pid`, `sid`, `seq`)',
      'CREATE INDEX `idx_study_events_at` ON `study_events` (`at`)',
      'CREATE INDEX `idx_study_events_cohort` ON `study_events` (`cohort`)',
    ],
  }, none)));

  const users = app.findCollectionByNameOrId('users');
  users.fields.add(new Field({ name: 'study_admin', type: 'bool' }));
  app.save(users);

  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) {
    if (!LIMITS.some((m) => m.label === r.label)) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  }
  for (const m of LIMITS) rules.push({ label: m.label, maxRequests: m.maxRequests, duration: m.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) {
    if (!LIMITS.some((m) => m.label === r.label)) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  }
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  const users = app.findCollectionByNameOrId('users');
  users.fields.removeByName('study_admin');
  app.save(users);
  for (const name of ['study_events', 'study_participants', 'study_cohorts', 'study_settings']) app.delete(app.findCollectionByNameOrId(name));
});
