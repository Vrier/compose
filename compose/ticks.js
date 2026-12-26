/* ===========================================================================
   COMPOSE — which exercises count as solved (S196).

   A tick is kept with the mark of the tree it was earned on, so that it goes
   when the tree is edited and is there again when the edit is undone. What is
   kept under an exercise's key is a string of marks with a space between them,
   one for each tree it was solved on, or `true`: a tick from before S196 whose
   tree is not known yet, or an exercise that has no tree.

   Ticks are kept in three places (this browser, the account on the server, and
   a class's own store), and what one of them holds is joined with what another
   holds. A joining only ever adds marks and nothing here takes one away: a tick
   on another tree is kept and does not count. A page left open from before S196
   reads any of these values as solved.

   Plain JS, no page needed: test/ticks.mjs runs it.
   =========================================================================== */
(function () {
  /* S150: a mark for the tree of an exercise, made from the bracketed tree.
     Spacing does not count as an edit. The saved steps carry it too. */
  function treeMark(tree) {
    if (typeof tree !== 'string' || !tree.trim()) return null;
    const t = tree.replace(/\s+/g, ' ').replace(/ ?([\[\]]) ?/g, '$1').trim();
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return 't' + (h >>> 0).toString(36);
  }
  const isMap = (s) => !!s && typeof s === 'object' && !Array.isArray(s);
  const marksOf = (v) => (typeof v === 'string' ? v.split(' ').filter(Boolean) : []);

  // two values for one exercise. Marks say more than a plain `true`, which was
  // earned on a tree nobody noted, so they stand in its place.
  function join(a, b) {
    const all = marksOf(a);
    for (const m of marksOf(b)) if (all.indexOf(m) === -1) all.push(m);
    return all.length ? all.join(' ') : !!(a || b);
  }
  // two stores. The first comes back as it is when the second adds nothing.
  function joinAll(a, b) {
    let out = a;
    for (const k of Object.keys(isMap(b) ? b : {})) {
      if (!b[k]) continue;
      const v = join(a[k], b[k]);
      if (v === a[k]) continue;
      if (out === a) out = { ...a };
      out[k] = v;
    }
    return out;
  }
  // a tick from before S196 takes the mark of the tree it meets, as steps do
  function marked(store, marks) {
    let out = store;
    for (const k of Object.keys(store)) {
      if (!store[k] || !marks[k] || marksOf(store[k]).length) continue;
      if (out === store) out = { ...store };
      out[k] = marks[k];
    }
    return out;
  }
  // does it count on this tree? Where no tree is known (a worksheet that is not
  // loaded, a type exercise) a tick counts.
  const counts = (v, mark) => !!v && (!mark || !marksOf(v).length || marksOf(v).indexOf(mark) !== -1);
  // the ticks that count
  function counting(store, marks) {
    let out = store;
    for (const k of Object.keys(store)) {
      if (!store[k] || counts(store[k], marks[k])) continue;
      if (out === store) out = { ...store };
      delete out[k];
    }
    return out;
  }

  window.ComposeTicks = { treeMark, join, joinAll, marked, counts, counting };
})();
