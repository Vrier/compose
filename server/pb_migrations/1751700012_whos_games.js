/// <reference path="../pb_data/types.d.ts" />
/* ===========================================================================
   Who's on my head? — games people choose to share (S125).

   whos_games   one record per game finished at
                https://www.tstephen.com/whos-on-my-head/ by someone who has
                switched on Share my games there (off by default), sent by
                POST /api/whos/games (pb_hooks/whos_games.pb.js). Nothing says
                who played, and nothing links one game to another. Every API
                rule is null: the games are read in the admin dashboard
                (/_/ → whos_games) and with tools/whos-games/export.mjs.
     gid      a random id made for the one game, so that a game finished again
              after Change my last answer replaces the first
     mode     play (against the program) | help (a real game, with its help)
     result   play: you | it | quit; help: found | told | gave_up
     data     the version of the page's list of players and questions, which
              the numbers in `game` refer to
     game     { card, mine, truth, first, temp, only, repeats, log, yours }:
              players by number, and the questions as [kind, number, answer].
              Since S127 also `hint`: whether the player opened Who it thinks
              you are during the game (null in help mode and in older games)

   The rate limit is ADDED to the rules in force (see 1751700010_feedback.js).
   =========================================================================== */
migrate((app) => {
  const c = new Collection({
    type: 'base',
    name: 'whos_games',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'gid',     type: 'text', required: true, max: 24 },
      { name: 'mode',    type: 'select', required: true, maxSelect: 1, values: ['play', 'help'] },
      { name: 'result',  type: 'select', required: true, maxSelect: 1, values: ['you', 'it', 'quit', 'found', 'told', 'gave_up'] },
      { name: 'data',    type: 'text', required: true, max: 20 },
      { name: 'game',    type: 'json', required: true, maxSize: 8000 },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
    ],
    indexes: [
      'CREATE UNIQUE INDEX `idx_whos_games_gid` ON `whos_games` (`gid`)',
      'CREATE INDEX `idx_whos_games_created` ON `whos_games` (`created`)',
    ],
  });
  app.save(c);

  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  if (!rules.some((r) => r.label === 'POST /api/whos/games')) rules.push({ label: 'POST /api/whos/games', maxRequests: 10, duration: 60 });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
}, (app) => {
  const s = app.settings();
  const rules = [];
  for (const r of s.rateLimits.rules || []) if (r.label !== 'POST /api/whos/games') rules.push({ label: r.label, audience: r.audience, maxRequests: r.maxRequests, duration: r.duration });
  s.rateLimits = { enabled: s.rateLimits.enabled, rules: rules };
  app.save(s);
  app.delete(app.findCollectionByNameOrId('whos_games'));
});
