/* ===========================================================================
   COMPOSE — which exercises count as solved (S196).

   A tick is kept with the mark of the tree it was earned on, so that it goes
   when the tree is edited and is there again when the edit is undone. What is
   kept under an exercise's key is a string of marks with a space between them,
   one for each tree it was solved on, or `true`: a tick from before S196 whose
   tree is not known yet, or an exercise that has no tree.

   A reset is kept too (S198), as r1, r2 and so on in front of the marks: how
   often the exercise was reset, and after it what was solved since. Taking the
   tick out would not do, since another place that still has it would bring it
   back. `+` stands for solved, after a reset, on a tree nobody noted.

   Ticks are kept in three places (this browser, the account on the server, and
   a class's own store), and what one of them holds is joined with what another
   holds: the side with more resets holds, and on an equal number the marks of
   both. So the order in which places are joined does not matter, and none of
   them writes over another. A tick on another tree is kept and does not count.
   A page left open from before S196 reads any of these values as solved.

   Plain JS, no page needed: test/ticks.mjs runs it, and the server's hook for
   progress records (limits.pb.js) joins with it.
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
  // what a value says: the resets, the trees it was solved on since, and
  // whether it was solved on one that is not known
  function read(v) {
    const out = { r: 0, marks: [], plain: false };
    if (typeof v !== 'string') { out.plain = !!v; return out; }
    for (const w of v.split(' ')) {
      if (/^r\d+$/.test(w)) out.r = Math.max(out.r, +w.slice(1));
      else if (w === '+') out.plain = true;
      else if (w && out.marks.indexOf(w) === -1) out.marks.push(w);
    }
    return out;
  }
  // Marks say more than a plain tick, so they stand in its place.
  function write(x) {
    if (!x.r) return x.marks.length ? x.marks.join(' ') : x.plain;
    return ['r' + x.r].concat(x.marks.length ? x.marks : x.plain ? ['+'] : []).join(' ');
  }
  const resets = (v) => read(v).r;
  const has = (v) => { const x = read(v); return x.plain || x.marks.length > 0; };

  // two values for one exercise
  function join(a, b) {
    const x = read(a), y = read(b);
    if (x.r !== y.r) return write(x.r > y.r ? x : y);
    return write({ r: x.r, marks: x.marks.concat(y.marks.filter((m) => x.marks.indexOf(m) === -1)), plain: x.plain || y.plain });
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
  const put = (store, key, v) => (store[key] === v ? store : { ...store, [key]: v });
  // solved now, on the tree with this mark (null: an exercise with no tree)
  function solve(store, key, mark) {
    const x = read(store[key]);
    return put(store, key, join(write(x), write({ r: x.r, marks: mark ? [mark] : [], plain: true })));
  }
  // Test and the scratchpad: their ticks stay on the page and are not joined
  const scratch = (key) => /^custom\d*\//.test(key);
  // every exercise of a worksheet, the ones with no tick here too: another
  // browser may have solved them
  function reset(store, keys) {
    const out = { ...store };
    for (const k of keys) if (scratch(k)) delete out[k]; else out[k] = write({ r: read(out[k]).r + 1, marks: [], plain: false });
    return out;
  }
  // what goes to the account
  function shared(store) {
    const out = {};
    for (const k of Object.keys(store)) if (store[k] && !scratch(k)) out[k] = store[k];
    return out;
  }
  // progress brought back from a file: it holds over a reset made since
  function restored(file, here) {
    const out = {};
    for (const k of Object.keys(isMap(here) ? here : {})) { const r = read(here[k]).r; if (r) out[k] = write({ r, marks: [], plain: false }); }
    for (const k of Object.keys(isMap(file) ? file : {})) { const x = read(file[k]); if (file[k]) out[k] = write({ ...x, r: Math.max(x.r, read(out[k]).r) }); }
    return out;
  }
  // a tick from before S196 takes the mark of the tree it meets, as steps do
  function marked(store, marks) {
    let out = store;
    for (const k of Object.keys(store)) {
      const x = read(store[k]);
      if (!marks[k] || !x.plain || x.marks.length) continue;
      if (out === store) out = { ...store };
      out[k] = write({ r: x.r, marks: [marks[k]], plain: false });
    }
    return out;
  }
  // does it count on this tree? Where no tree is known (a worksheet that is not
  // loaded, a type exercise) a tick counts.
  function counts(v, mark) { const x = read(v); return x.marks.length ? !mark || x.marks.indexOf(mark) !== -1 : x.plain; }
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

  const API = { treeMark, has, resets, join, joinAll, solve, reset, shared, restored, marked, counts, counting };
  if (typeof window !== 'undefined') window.ComposeTicks = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
