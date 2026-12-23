/* ===========================================================================
   COMPOSE — what the routes of the Feedback received page share (S145,
   feedback.pb.js). The page is for accounts with users.feedback_admin, which
   only the admin dashboard sets (users_guard.pb.js pins it).
   =========================================================================== */
const STATES = ['new', 'planned', 'done'], KINDS = ['problem', 'idea', 'other'];

function mayRead(e) {
  return !!e.auth && e.auth.collection().name === 'users' && e.auth.getBool('feedback_admin');
}

function told(r) {
  let context = null;
  try { context = JSON.parse(r.getString('context') || 'null'); } catch (err) { /* none */ }
  return {
    id: r.id, kind: r.getString('kind'), message: r.getString('message'), email: r.getString('email'), context: context,
    state: r.getString('state'), note: r.getString('note'), seen: r.getBool('seen'), created: r.getString('created'),
  };
}

function counts(app) {
  const out = {};
  for (const s of STATES) out[s] = app.countRecords('feedback', $dbx.hashExp({ state: s }));
  return out;
}

module.exports = { STATES, KINDS, mayRead, told, counts };
