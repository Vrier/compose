/* ===========================================================================
   COMPOSE — sentences with more than one reading (S113)

   A derivation with several targets, all of them wanted, asks for each reading
   of one tree. The student raises and shifts as they see fit, and whichever
   reading the derivation reaches is the one found: there is no reading to
   choose before deriving it. This file holds what that takes apart from the
   views: how the work is stored, which slot a finished derivation fills, how
   it was reached, and what is kept for the next one. Kept free of React so
   test/readings.mjs can load it.

   The work of such a derivation is stored where any other's is, in its
   `meanings` and `lf`:

     meanings    the derivation in hand, node id → meaning, and beside it
       __found   [{ t, route, tree, meanings }], the readings found: the place
                 of the target, how it was reached ('raise', 'shift', 'mixed'
                 or 'plain'), and the finished derivation (`tree` is null when
                 nothing was raised)
       __now     the place in __found of the derivation in hand, once it has
                 been entered there and until it is changed
     lf          { trees: { single }, history: { single } }, the raised tree of
                 the derivation in hand, as for every other derivation
   =========================================================================== */
(function () {
  const F = window.LCFormat;
  const isLeaf = (n) => !n.children || !n.children.length;
  const OWN = ['__found', '__now', '__scopes', '__done'];
  const ROUTES = ['raise', 'shift'];
  // the type shifts that fix scope; Closure and the noun-phrase shifts do not
  const SCOPE_SHIFTS = F.SHIFTERS.filter((s) => s.group === 'Argument raising').map((s) => s.key);

  // S188: a worksheet's own shifts count too, since what they do is not known here
  const counts = (s) => SCOPE_SHIFTS.indexOf(s.op) !== -1 || /^own-/.test(String(s.op));
  const targetsOf = (problem) => ((problem && problem.targets) || []);
  const has = (problem) => targetsOf(problem).length > 1 && problem.targetsMode !== 'any';
  const byBoth = (problem) => problem.targetsRoutes === 'both';
  const total = (problem) => targetsOf(problem).length * (byBoth(problem) ? ROUTES.length : 1);

  /* ---- the tree ----------------------------------------------------------- */
  // S161: `qradj-` and `qrv-` are the raises of the aps idiom, which add no binder:
  // the phrase, the node it is adjoined to, and the copy of its index
  const isRaise = (n) => /^(qrs|qradj)-/.test(String(n.id)) && n.children.length === 2;
  const chainOf = (m) => (m && m.shifted ? (m.shiftChain && m.shiftChain.length ? m.shiftChain : [{ op: m.op, rule: m.rule }]) : []);
  // The words under a node, with a gap where a phrase was raised from. An index
  // and a binder that raising put there are not words.
  function wordsOf(n) {
    if (isLeaf(n)) return /^(qrt|qrv)-/.test(String(n.id)) ? ['_'] : /^qridx-/.test(String(n.id)) || !n.word ? [] : [F.plainLeaf(n.word).replace(/_[a-z]['’]?$/, '').replace(/_/g, ' ')];
    return n.children.reduce((a, c) => a.concat(wordsOf(c)), []);
  }
  const phrase = (n) => wordsOf(n).join(' ');

  // S187: the entry chosen for a word that has several, also under a type shift
  const chosen = (m) => { const b = m && m.shifted && m.baseMeaning ? m.baseMeaning : m; return b && b.alt !== undefined ? b : null; };
  // How a derivation was reached: { route, raises: [{ phrase, over }], shifts:
  // [{ names, on }], picks: [{ word, as }], how }. The raises are told from the lowest landing site up,
  // which is an order that gives the tree, whatever order the student took.
  function wayOf(base, tree, meanings) {
    const raises = [], shifts = [], picks = [], root = tree || base;
    (function walk(n) {
      (n.children || []).forEach(walk);
      const c = isLeaf(n) && chosen(meanings && meanings[n.id]);
      if (c) picks.push({ word: phrase(n), as: window.LC.toStr(c.term) });
      const ops = chainOf(meanings && meanings[n.id]).filter(counts);
      if (ops.length) shifts.push({ names: ops.map((s) => (F.SHIFTERS.find((x) => x.key === s.op) || {}).name || s.rule), on: phrase(n) });
      if (!isRaise(n)) return;
      const dp = n.children[0], sister = n.children[1], own = /^qradj-/.test(String(n.id)), clause = own ? sister : sister.children && sister.children[1];
      const sites = own ? F.landingSitesSL(base, dp.id).length : F.allSNodes(base).filter((s) => F.isDominatedBy(base, s.id, dp.id)).length;
      raises.push({ phrase: phrase(dp), over: clause && isRaise(clause) ? '' : clause && sites > 1 ? phrase(clause) : null });
    })(root);
    const how = raises.map((r, i) => (i ? 'then ' + r.phrase + (r.over === '' ? ' over it' : ' raised') : r.phrase + ' raised') + (r.over ? ' over ⟨' + r.over + '⟩' : ''))
      .concat(shifts.map((s) => s.names.join(', then ') + ' on ' + s.on)).concat(picks.map((x) => x.word + ' as ' + x.as)).join(', ');
    return { raises, shifts, picks, how: how || 'composed as it stands', route: raises.length ? (shifts.length ? 'mixed' : 'raise') : shifts.length ? 'shift' : 'plain' };
  }

  // What stays for the next derivation: the nodes that were composed before
  // anything was raised or shifted at them or below them. A derivation that
  // raised and shifted nothing would stay whole, and be the same one again: it
  // keeps what raising a quantifier phrase leaves, so its phrases stay.
  // S155: a shift that has nothing to do with scope (IND on a θ-head, FREE-R on a noun)
  // stays too, so that it is not done again for the other reading.
  const LEXICAL = F.SHIFTERS.filter((s) => /^(Thematic roles|Possession)$/.test(s.group)).map((s) => s.key);
  const stays = (m) => !m.shifted || chainOf(m).every((s) => LEXICAL.indexOf(s.op) !== -1);
  const isGQ = (m) => { const t = m && m.type; return !!t && typeof t === 'object' && t.to === 't' && !!t.from && t.from.to === 't'; };
  function keptOf(base, tree, meanings) {
    const out = {}, now = tree || base;
    (function walk(n) {
      const m = meanings[n.id], cur = F.findNodeById(now, n.id);
      const kids = (n.children || []).map(walk).every(Boolean);
      const same = !!cur && (cur.children || []).length === (n.children || []).length && (cur.children || []).every((c, i) => c.id === n.children[i].id);
      if (!kids || !same || (m && !stays(m)) || chosen(m)) return false;      // S187: a word with several entries asks again
      if (isLeaf(n)) { if (m) out[n.id] = m; return true; }
      if (!m) return false;
      out[n.id] = m;
      return true;
    })(base);
    if (out[base.id]) {
      let any = false;
      (function walk(n) {
        if (isLeaf(n)) return false;
        const over = n.children.map(walk).some(Boolean);
        if (over) { delete out[n.id]; any = true; }
        return over || isGQ(out[n.id]) && F.isDominatedBy(base, base.id, n.id);
      })(base);
      if (!any) delete out[base.id];
    }
    return out;
  }

  // The nodes a raise leaves as they were: every node but those over a trace
  // it put in. Their meanings were worked out with the phrase in place.
  function afterRaise(before, after, meanings) {
    const old = {}, out = {};
    (function ids(n) { old[n.id] = true; (n.children || []).forEach(ids); })(before);
    (function walk(n) {
      const moved = (n.children || []).map(walk).some(Boolean) || (/^(qrt|qrv)-/.test(String(n.id)) && !old[n.id]);
      if (!moved && meanings[n.id]) out[n.id] = meanings[n.id];
      return moved;
    })(after);
    return out;
  }

  /* ---- the store ---------------------------------------------------------- */
  // Before S113 the student chose a reading first, and each had its own
  // derivation: meanings.__scopes[i], lf.trees[i], and __done, the readings
  // confirmed. Those become readings found, and an unfinished one the
  // derivation in hand.
  function open(problem, meanings, lf) {
    const ms = meanings || {}, trees = (lf && lf.trees) || {}, history = (lf && lf.history) || {};
    if (!ms.__scopes && !ms.__done) {
      const now = {};
      Object.keys(ms).forEach((k) => { if (OWN.indexOf(k) === -1) now[k] = ms[k]; });
      const found = (ms.__found || []).filter((f) => f && f.t < targetsOf(problem).length);
      return { now, found, at: ms.__now !== undefined && found[ms.__now] ? ms.__now : null, lf: lf || {}, upgraded: false };
    }
    const base = F.parseTree(problem.tree), scopes = ms.__scopes || [], done = ms.__done || [];
    const some = (m) => !!m && Object.keys(m).length > 0;
    const found = done.filter((t) => t < targetsOf(problem).length && some(scopes[t]))
      .map((t) => ({ t, tree: trees[t] || null, meanings: scopes[t], route: wayOf(base, trees[t], scopes[t]).route }));
    const i = scopes.findIndex((m, t) => done.indexOf(t) === -1 && (some(m) || trees[t]));
    return { now: i === -1 ? {} : scopes[i] || {}, found, at: null, upgraded: true,
      lf: i === -1 ? {} : { trees: { single: trees[i] || null }, history: { single: history[i] || [] } } };
  }
  // S119: a step filled in by Show answer is marked `given`, also under a type
  // shift put on it later. A derivation that holds one is not the student's own:
  // it solves nothing and finds no reading. Working the step again takes the
  // mark away. A word's own meaning is never a step.
  const give = (solution, isStep) => {
    const out = {};
    Object.keys(solution).forEach((id) => { if (solution[id]) out[id] = isStep(id) ? Object.assign({}, solution[id], { given: true }) : solution[id]; });
    return out;
  };
  const hasGiven = (meanings) => Object.keys(meanings || {}).some((id) => { const m = meanings[id]; return OWN.indexOf(id) === -1 && !!m && !!(m.given || (m.baseMeaning && m.baseMeaning.given)); });
  const pack = (now, found, at) => Object.assign({}, now, found.length ? { __found: found } : {}, at !== null && at !== undefined ? { __now: at } : {});

  /* ---- the slots ---------------------------------------------------------- */
  const filled = (problem, found, t, route) => found.some((f) => f.t === t && (!byBoth(problem) || f.route === route));
  // Which reading a finished derivation gives:
  //   { kind: 'new', t, unchecked }  it fills a slot that is open; `unchecked`
  //                                  when the target cannot be compared
  //   { kind: 'again', t, at }       a reading there already is
  //   { kind: 'route', t }           a reading, by neither route on its own
  //   { kind: 'none' }               no reading of this exercise
  function judge(problem, set, found, term, route) {
    const got = targetsOf(problem).map((x) => F.reachesTarget(set, term, F.readTarget(set, x).term));
    const open1 = (t) => !filled(problem, found, t, route);
    const hits = got.map((g, t) => (g === true ? t : -1)).filter((t) => t !== -1);
    if (hits.length) {
      if (byBoth(problem) && ROUTES.indexOf(route) === -1) return { kind: 'route', t: hits[0] };
      const t = hits.find(open1);
      if (t !== undefined) return { kind: 'new', t };
      return { kind: 'again', t: hits[0], at: found.findIndex((f) => f.t === hits[0] && (!byBoth(problem) || f.route === route)) };
    }
    const blind = got.findIndex((g, t) => g === 'target-error' && open1(t));
    return blind === -1 ? { kind: 'none' } : { kind: 'new', t: blind, unchecked: true };
  }
  // `every > some (linear)` is shown as its name and a small tag
  const nameOf = (problem, set, t) => { const r = F.readTarget(set, targetsOf(problem)[t]); return r.label.replace(/\s*\([^)]*\)\s*$/, '').trim() || r.formula; };
  // One slot for each reading, in the order of the file; where only their
  // number is given, in the order they were found, and the open ones unnamed.
  function slots(problem, set, found) {
    const n = targetsOf(problem).length, all = Array.from({ length: n }, (_, t) => t), hidden = problem.targetsShown === 'count';
    const seen = found.map((f) => f.t).filter((t, i, a) => a.indexOf(t) === i);
    const order = hidden ? seen.concat(all.filter((t) => seen.indexOf(t) === -1)) : all;
    return order.map((t, k) => {
      const mine = found.map((f, at) => Object.assign({ at }, f)).filter((f) => f.t === t), known = !hidden || mine.length > 0;
      const lines = byBoth(problem) ? ROUTES.map((route) => { const hit = mine.find((f) => f.route === route); return { route, at: hit ? hit.at : null }; }) : null;
      const r = known ? F.readTarget(set, targetsOf(problem)[t]) : null;
      return { t: known ? t : null, name: known ? nameOf(problem, set, t) : 'Reading ' + (k + 1), tag: r ? r.sublabel : '', formula: r ? r.formula : '', term: r ? r.term : null, at: mine.length ? mine[0].at : null, lines, done: lines ? lines.every((l) => l.at !== null) : mine.length > 0 };
    });
  }
  const count = (problem, found) => slotsOf(problem).filter(([t, route]) => filled(problem, found, t, route)).length;
  const slotsOf = (problem) => targetsOf(problem).reduce((a, _, t) => a.concat(byBoth(problem) ? ROUTES.map((r) => [t, r]) : [[t, null]]), []);
  // for the lists: { got, of }, or null for any other derivation
  function tally(problem, work) {
    if (!has(problem)) return null;
    const ms = (work && work.meanings) || {};
    return { got: count(problem, open(problem, ms, work && work.lf).found), of: total(problem) };
  }

  window.ComposeReadings = { has, byBoth, total, count, tally, open, pack, judge, slots, nameOf, wayOf, keptOf, afterRaise, give, hasGiven, ROUTES, SCOPE_SHIFTS };
})();
