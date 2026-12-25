/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   COMPOSE — what is kept is deleted in time (S189). The periods are the ones
   /privacy/ gives (build/privacy-body.html): change both together.

   Every sign-in, and every page opened signed in (auth-refresh), notes the day
   on the account. It is written past the hooks and once a day at most.

   Every night at 03:40, after the backup at 03:00:
     feedback   marked done a year ago or more
     users      unused for three years, with their progress and enrolments
                (they cascade). Never an account that has versions, belongs to
                DACE, or reads the feedback or the study's log.
   At most 200 of each a night, so that a clock gone wrong is noticed first.
   =========================================================================== */
onRecordAuthRequest((e) => {
  e.next();
  try {
    $app.db().newQuery("UPDATE users SET last_used = strftime('%Y-%m-%d 00:00:00.000Z', 'now') WHERE id = {:id} AND last_used < strftime('%Y-%m-%d 00:00:00.000Z', 'now')").bind({ id: e.record.id }).execute();
  } catch (err) { $app.logger().warn('retention: the day of use was not noted', 'error', String(err)); }
}, 'users');

cronAdd('compose_retention', '40 3 * * *', () => {
  const back = (years) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - years); return d.toISOString().replace('T', ' '); };
  let messages = 0, accounts = 0;

  for (const r of $app.findRecordsByFilter('feedback', "state = 'done' && done_at != '' && done_at < {:t}", 'done_at', 200, 0, { t: back(1) })) {
    try { $app.delete(r); messages++; } catch (err) { $app.logger().error('retention: a message was not deleted', 'error', String(err)); }
  }

  const idle = arrayOf(new DynamicModel({ id: '' }));
  $app.db().newQuery(`SELECT u.id FROM users u
    WHERE u.last_used != '' AND u.last_used < {:t} AND u.created < {:t}
      AND NOT (u.judge OR u.dace_admin OR u.feedback_admin OR u.study_admin)
      AND NOT EXISTS (SELECT 1 FROM versions v WHERE v.owner = u.id)
      AND NOT EXISTS (SELECT 1 FROM dace_events d WHERE d.user = u.id)
    ORDER BY u.last_used LIMIT 200`).bind({ t: back(3) }).all(idle);
  for (const row of idle) {
    try { $app.delete($app.findRecordById('users', row.id)); accounts++; } catch (err) { $app.logger().error('retention: an account was not deleted', 'error', String(err)); }
  }
  if (messages || accounts) $app.logger().info('retention', 'messages', messages, 'accounts', accounts);
});
