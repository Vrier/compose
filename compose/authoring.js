/* ===========================================================================
   COMPOSE — the worksheet editor's model (S110)

   Everything the editor knows about a worksheet that is not a view: how a file
   becomes the editor's state, how the state becomes a file again, the set a
   student would get from it, and what is wrong with a tree. Kept free of React
   so test/authoring.mjs can load it.

   Two rules hold here:

     1. A part of a file the author has not touched is written back exactly as
        it was read. Each row, exercise and derivation keeps its source object
        (`src`), the rest of the file is kept as `base`, and a touched part is
        its source with the edited fields replaced. A field this module has
        never heard of therefore survives.
     2. Previews and Test use `worksheetSet`, the set the app builds from the
        written file. There is no second reading of the worksheet.
   =========================================================================== */
(function () {
  const F = window.LCFormat;
  const E = window.LC;
  const Sh = F.SHIFTERS;
  const clean = (o) => { const out = {}; for (const k of Object.keys(o)) if (o[k] !== undefined) out[k] = o[k]; return out; };
  const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const without = (o, keys) => { const out = {}; for (const k of Object.keys(o || {})) if (keys.indexOf(k) === -1) out[k] = o[k]; return out; };
  const isLeaf = (n) => !n.children || !n.children.length;
  const text = (s) => String(s === undefined || s === null ? '' : s).trim();

  // W13c: stable ids, generated at creation time so that live edits never
  // scramble student progress keys (see FORMAT.md).
  const genId = () => Math.random().toString(36).slice(2, 8);

  /* ---- types and declarations -------------------------------------------- */
  // Author-editable variable conventions. Each row binds a set of letters to a
  // semantic type. Defaults follow Coppock & Champollion's extensional
  // fragment; authors can add events (v), worlds (s), times (i), and so on.
  function defaultVars() {
    return [
      { letters: 'x y z', type: 'e' },
      { letters: 'X Y Z P Q R F G H', type: '<e,t>' },
      { letters: 'p q', type: 't' },
    ];
  }
  const normType = (s) => (s || '').replace(/⟨/g, '<').replace(/⟩/g, '>').trim();
  function typeValid(s) { const t = normType(s); if (!t) return false; try { E.parseType(t); return true; } catch (e) { return false; } }

  const STD_E_CONSTS = 'a b c d f g h i j k l m n o p q r s';
  const STD_E = STD_E_CONSTS.split(' ');
  const BARE = /^[A-Za-z][A-Za-z0-9_]*$/;

  // Constant declarations by type: the standard e-letters (a new worksheet's,
  // or a file that declares them all), the author's rows, and the constants
  // typed in the lexicon's Type column, which override both.
  function buildConstMap(consts, lex, std) {
    const byType = std === false ? {} : { e: STD_E.slice() };
    for (const { letters, type } of (consts || [])) {
      const ls = text(letters), ty = normType(type);
      if (!ls || !ty || !typeValid(ty)) continue;
      (byType[ty] = byType[ty] || []).push(...ls.split(/\s+/));
    }
    for (const l of (lex || [])) {
      const ty = normType(text(l.type)), den = E.plainName(text(l.den));
      if (!ty || !typeValid(ty) || !BARE.test(den)) continue;
      for (const k of Object.keys(byType)) if (F.expandList(byType[k].join(' ')).indexOf(den) !== -1) byType[k] = F.expandList(byType[k].join(' ')).filter((s) => s !== den);
      (byType[ty] = byType[ty] || []).push(den);
    }
    const out = {};
    for (const ty of Object.keys(byType)) {
      const u = [...new Set(byType[ty])].filter(Boolean);
      if (u.length) out[ty] = u.join(' ');
    }
    return out;
  }
  // Variable rows → { typeString: "letters" }, merging rows of one type.
  function buildVarMap(vars) {
    const out = {};
    for (const { letters, type } of (vars || [])) {
      const ls = text(letters), ty = normType(type);
      if (!ls || !ty || !typeValid(ty)) continue;
      out[ty] = out[ty] ? out[ty] + ' ' + ls : ls;
    }
    return out;
  }
  // A file's declaration map → editor rows, one per type it can read.
  function declRows(map) {
    if (!map || typeof map !== 'object') return [];
    return Object.keys(map).map((type) => ({ letters: text(map[type]), type: normType(type) })).filter((r) => r.letters && r.type);
  }
  function constRows(map) {
    const rows = declRows(map), e = rows.find((r) => r.type === 'e');
    const have = e ? F.expandList(e.letters) : [];
    if (!STD_E.every((s) => have.indexOf(s) !== -1)) return { rows, std: false };
    const own = have.filter((s) => STD_E.indexOf(s) === -1).join(' ');
    return { rows: rows.map((r) => (r === e ? { letters: own, type: 'e' } : r)).filter((r) => r.letters), std: true };
  }

  /* ---- rules -------------------------------------------------------------- */
  const COMP_KEYS = { fa: 'functionApplication', pm: 'predicateModification', nn: 'nonBranchingNodes', pa: 'predicateAbstraction', ifa: 'intensionalFunctionApplication', efa: 'extensionalizingFunctionApplication' };
  const SL_COMP_KEYS = { merge: 'merge', predcon: 'predCon', idx: 'indexedDaughter', conj: 'conjunction', relpro: 'relPro', evex: 'evExist', nn: 'nonBranchingNodes' };
  const OP_KEYS = ['star', 'oplus', 'leq', 'partial', 'top', 'bot'];
  const allOps = () => Object.fromEntries(OP_KEYS.map((k) => [k, true]));
  // LCData.defaultAllowed fixes the rules of the library's own worksheets by
  // id; for those the file's `rules` are not what the student gets.
  function hasBuiltInRules(id) {
    const D = window.LCData;
    return !!(id && D && !D.defaultAllowed({ id, config: { fromFile: true } }).fromFile);
  }
  // What a file's rules come to: the switches the editor shows.
  function rulesOf(j) {
    const r = (j && j.rules) || {}, idiom = j && j.idiom === 'aps' ? 'aps' : undefined;
    const cfg = F.rulesToConfig(r, '', idiom);
    const on = !idiom && hasBuiltInRules(j && j.id) ? Object.assign({}, cfg, { shift: {} }, window.LCData.defaultAllowed({ id: j.id, config: cfg })) : cfg;
    const rules = {};
    for (const k of Object.keys(idiom ? SL_COMP_KEYS : COMP_KEYS)) rules[k] = !!on[k];
    // Domain operators are left to the worksheet's content until the author
    // or the file sets them (rulesToConfig infers them).
    const explicit = r.operators || r.mereologyOperators !== undefined || r.presuppositionOperators !== undefined;
    rules.ops = !idiom && explicit ? Object.assign({}, cfg.ops) : null;
    return {
      rules,
      shifts: Object.fromEntries(Sh.map((s) => [s.key, !!(on.shift && on.shift[s.key])])),
      behaviour: { qr: !!on.qr, autoNN: !!cfg.autoNN },
      own: !idiom && Array.isArray(r.ownShifts) ? r.ownShifts.filter((d) => d && typeof d === 'object').map(ownOf) : [],
    };
  }
  // S188: the worksheet's own type shifts, one row each: { id, name, from, to, den, says, off }
  const ownOf = (d) => clean({ id: d.id === undefined ? undefined : text(d.id), name: text(d.name), from: text(d.from), to: text(d.to), den: text(d.denotation), says: text(d.says), off: d.off === true ? true : undefined, src: d });
  const ownFields = (o) => clean({ id: o.id, name: text(o.name), from: text(o.from), to: text(o.to), den: text(o.den), says: text(o.says), off: o.off ? true : undefined });
  function writeOwn(o) {
    if (o.src && alike(ownFields(o), ownFields(ownOf(o.src)))) return o.src;
    return clean(Object.assign({}, o.src, { id: o.id, name: text(o.name), from: text(o.from), to: text(o.to) || undefined, denotation: text(o.den), says: text(o.says) || undefined, off: o.off ? true : undefined }));
  }
  const emptyOwn = () => ({ id: genId(), name: '', from: '', to: '', den: '', says: '' });
  // What readOwnShift says of a row, as this worksheet reads it.
  const readOwn = (set, o) => F.readOwnShift(set, { id: o.id, name: o.name, from: o.from, to: o.to, denotation: o.den, says: o.says });
  // The entries of the lexicon a shift applies to, each with what it becomes.
  function ownTried(set, op) {
    const out = [];
    if (!set || !op) return out;
    for (const e of set.lexList) {
      if (!e.term || !e.type || !op.matchFun(e.type)) continue;
      try { const r = F.applyShift(op, e.term, e.type); out.push({ word: e.words[0], term: r.term, type: r.type }); } catch (x) { /* no meaning to show */ }
    }
    return out;
  }
  function writeRules(state) {
    const { rules, shifts, behaviour } = state, idiom = idiomOf(state), src = (state.base && state.base.rules) || {};
    const composition = Object.assign({}, src.composition);
    const keys = idiom ? SL_COMP_KEYS : COMP_KEYS;
    for (const k of Object.keys(keys)) composition[keys[k]] = !!(rules && rules[k]);
    const out = Object.assign({}, src, { composition });
    if (idiom) return out;
    out.typeShifts = Object.keys(shifts || {}).filter((k) => shifts[k]);
    if (state.own && state.own.length) out.ownShifts = state.own.map(writeOwn); else delete out.ownShifts;
    out.quantifierRaising = !!(behaviour && behaviour.qr);
    out.autoResolveNonBranching = !!(behaviour && behaviour.autoNN);
    if (rules && rules.ops) out.operators = Object.assign(allOps(), rules.ops);
    return out;
  }
  const idiomOf = (state) => (state && state.base && state.base.idiom === 'aps' ? 'aps' : undefined);
  // The domain operators in force, whether set or read off the content.
  function opsOf(state) {
    if (state.rules && state.rules.ops) return state.rules.ops;
    const j = writeWorksheet(state);
    return F.rulesToConfig(j.rules, JSON.stringify([j.lexicon, j.exercises, j.domain]), idiomOf(state)).ops;
  }

  /* ---- lexicon ------------------------------------------------------------ */
  function rowOf(e) {
    const words = Array.isArray(e.words) ? e.words.join(',') : text(e.words || e.word);
    return clean({ word: words, den: text(e.denotation || e.den), studentWrites: e.studentWrites === true ? true : undefined, alternative: e.alternative === true ? true : undefined, kind: e.kind });
  }
  const rowFields = (r) => clean({ word: r.word, den: r.den, studentWrites: r.studentWrites ? true : undefined, alternative: r.alternative ? true : undefined, kind: r.kind });
  function writeRow(row) {
    if (row.src && alike(rowFields(row), rowOf(row.src))) return row.src;
    const out = { words: row.word.split(',').map((w) => w.trim()).filter(Boolean) };
    if (row.kind === undefined) out.denotation = row.den.trim();
    Object.assign(out, without(row.src, ['words', 'word', 'denotation', 'den', 'studentWrites', 'alternative']));
    if (row.studentWrites) out.studentWrites = true;
    if (row.alternative) out.alternative = true;
    return out;
  }

  /* ---- exercises ---------------------------------------------------------- */
  const listKey = (g) => (g.derivations ? 'derivations' : g.items || !g.trees ? 'items' : 'trees');
  const sentenceKey = (it) => (it && it.sentence === undefined && it.instructions !== undefined ? 'instructions' : it && it.sentence === undefined && it.gloss !== undefined ? 'gloss' : 'sentence');
  const lines = (a) => (Array.isArray(a) ? a.filter((h) => typeof h === 'string' && h.trim()) : []);
  function itemOf(it) {
    const tgts = Array.isArray(it.targets) ? it.targets.filter(Boolean) : it.target ? [it.target] : [];
    return clean({
      id: it.id, instructions: text(it.sentence || it.instructions || it.gloss), tree: text(it.tree),
      expected: text(it.expected), note: text(it.note),
      targets: tgts.length ? tgts.slice() : undefined, hints: lines(it.hints).length ? lines(it.hints) : undefined,
      targetsMode: it.targetsMode === 'any' ? 'any' : undefined, targetsShown: it.targetsShown === 'count' ? 'count' : undefined, targetsRoutes: it.targetsRoutes === 'both' ? 'both' : undefined, composes: it.composes === false ? false : undefined,
      section: text((it.reading && it.reading.section) || it.section) || undefined,
    });
  }
  // a row with no meaning in it yet, or only a name, is not a target
  const written = (ts) => (ts || []).filter((x) => x && (x.indexOf(':') === -1 ? x.trim() : !/^[^:]*:\s*$/.test(x)));
  const itemFields = (t) => clean({
    id: t.id, instructions: text(t.instructions), tree: text(t.tree), expected: text(t.expected), note: text(t.note),
    targets: written(t.targets).length ? written(t.targets) : undefined, hints: lines(t.hints).length ? lines(t.hints) : undefined,
    targetsMode: t.targetsMode === 'any' ? 'any' : undefined, targetsShown: t.targetsShown === 'count' ? 'count' : undefined, targetsRoutes: t.targetsRoutes === 'both' ? 'both' : undefined, composes: t.composes === false ? false : undefined, section: text(t.section) || undefined,
  });
  // `at` is the place in the exercise of a derivation the file gave no id.
  // Students' saved work is keyed by that place, so it goes without an id until
  // it is moved, and is then given the key it had as its id (S134).
  function writeItem(t, k) {
    const f = itemFields(t), src = t.src, byPlace = !!src && src.id === undefined && t.at === k;
    if (byPlace) delete f.id;
    if (src && alike(f, itemOf(src))) return src;
    const out = Object.assign(src ? {} : { id: undefined, tree: undefined }, without(src, ['target', 'section']));
    out.id = byPlace ? undefined : f.id || genId();
    out.tree = f.tree;
    out[sentenceKey(src)] = f.instructions || undefined;
    out.expected = f.expected || undefined;
    out.note = f.note || undefined;
    out.targets = f.targets; out.hints = f.hints; out.targetsMode = f.targetsMode; out.targetsShown = f.targetsShown; out.targetsRoutes = f.targetsRoutes; out.composes = f.composes;
    const reading = Object.assign({}, src && src.reading, { section: f.section });
    out.reading = f.section || Object.keys(without(src && src.reading, ['section'])).length ? clean(reading) : undefined;
    return clean(out);
  }
  const groupHead = (g) => ({ id: g.id, title: text(g.title), instructions: text(g.instructions) });
  const groupOf = (g) => groupHead({ id: g.id, title: g.title, instructions: g.instructions || g.directions });
  const isWritten = (t) => !!(text(t.tree) || t.src && !text(t.src.tree));
  function writeGroup(g, i) {
    const items = g.trees.filter(isWritten).map(writeItem);
    const src = g.src, head = groupHead(g);
    if (src && src.id === undefined && head.id === 'g' + i) delete head.id;
    if (src && alike(clean(head), clean(groupOf(src)))) return Object.assign({}, src, { [listKey(src)]: items });
    const out = Object.assign(src ? {} : { id: undefined, title: undefined, instructions: undefined }, without(src, ['directions']));
    out.id = g.id || genId();
    out.title = text(g.title) || 'Exercises';
    out.instructions = text(g.instructions) || undefined;
    out[src ? listKey(src) : 'items'] = items;
    return clean(out);
  }

  /* A derivation one place up or down (S206). From the first place of an exercise
     it goes to the end of the one before, and from the last to the start of the
     one after. In the exercise it came from it has the key it had, also when it is
     moved back (`home`), and there are no two derivations of one id in an exercise:
     a new one is given where it would be so.
     → { groups, id, from: exercise, to: exercise }, or null where it is at the end */
  function moveTree(groups, i, k, dir) {
    const from = groups[i], t = from && from.trees[k];
    if (!t) return null;
    if (from.trees[k + dir]) {
      const trees = from.trees.slice();
      trees[k] = trees[k + dir]; trees[k + dir] = t;
      return { groups: groups.map((g, n) => (n === i ? Object.assign({}, g, { trees }) : g)), id: t.id, from: i, to: i };
    }
    const to = groups[i + dir];
    if (!to) return null;
    // its place in the file was a place in the other exercise
    const home = t.home || { group: from.id, id: t.id }, id = home.group === to.id ? home.id : t.id;
    const moved = Object.assign({}, t, { at: undefined, home, id: to.trees.some((x) => x.id === id) ? genId() : id });
    return { id: moved.id, from: i, to: i + dir, groups: groups.map((g, n) => (n === i ? Object.assign({}, g, { trees: g.trees.filter((x) => x !== t) })
      : n === i + dir ? Object.assign({}, g, { trees: dir < 0 ? g.trees.concat([moved]) : [moved].concat(g.trees) }) : g)) };
  }
  // the words of a tree, from the text as far as it is written
  function wordsIn(src) {
    const out = [];
    (function walk(list) { for (const n of list) if (n.word !== undefined) out.push(F.plainLeaf(n.word)); else walk(n.children || []); })(treeSpans(src));
    return out.join(' ');
  }

  /* ---- the whole worksheet ------------------------------------------------ */
  const emptyTree = () => ({ id: genId(), instructions: '', tree: '', expected: '', note: '' });
  const emptyGroup = () => ({ id: genId(), title: '', instructions: '', trees: [emptyTree()] });
  function emptyState() {
    return {
      title: '', lex: [{ word: '', den: '' }], groups: [emptyGroup()],
      vars: defaultVars(), consts: [], std: true,
      rules: { fa: true, pm: true, nn: true, pa: false, ifa: false, ops: allOps() },
      shifts: Object.fromEntries(Sh.map((s) => [s.key, false])),
      behaviour: { qr: false, autoNN: false }, own: [],
      reading: { markdown: '' },
    };
  }

  // S209: a small worksheet to change, for an author with an empty one: a name, a verb of
  // each kind and a sentence with each, all of it right.
  const starterText = () => JSON.stringify({
    compose: 1, title: 'First sentences',
    domain: { constants: { e: 'f s' }, variables: { e: 'x y z', '<e,t>': 'P Q' } },
    lexicon: [
      { words: ['Frodo'], denotation: 'f' },
      { words: ['Sam'], denotation: 's' },
      { words: ['runs'], denotation: 'Lx.run(x)' },
      { words: ['greets'], denotation: 'Ly.Lx.greet(x,y)' },
    ],
    rules: { composition: { functionApplication: true, predicateModification: true, nonBranchingNodes: true } },
    exercises: [{ title: 'A. Names and verbs', items: [
      { sentence: 'Frodo runs.', tree: '[.S [.DP Frodo ] [.VP runs ] ]', targets: ['run(f)'] },
      { sentence: 'Frodo greets Sam.', tree: '[.S [.DP Frodo ] [.VP [.V greets ] [.DP Sam ] ] ]', targets: ['greet(f,s)'] },
    ] }],
  });
  // A copy of a worksheet for the editor: its text, under a title that says so
  function copyText(src, name) {
    try { const j = JSON.parse(src); return JSON.stringify(Object.assign(j, { title: (text(j.title) || name) + ' (copy)' })); } catch (e) { return src; }
  }

  // S210: a small worksheet in a link, `/?editor=1#ws=…`, as the demo on the author's
  // homepage makes one. Anyone can write a link, so what comes out of it is built anew
  // from the fields named here, each a string of a bounded length; notes, hints and
  // whatever else a file may hold do not travel.
  function plainWorksheet(j) {
    const str = (x, n) => (typeof x === 'string' && x.length <= n ? x : ''), list = (x, n) => (Array.isArray(x) ? x.slice(0, n) : []);
    const types = (o) => Object.fromEntries(Object.keys(o && typeof o === 'object' ? o : {}).slice(0, 20).filter((k) => /^[a-z<>,⟨⟩]{1,60}$/.test(k) && str(o[k], 400)).map((k) => [k, o[k]]));
    const d = (j && j.domain) || {}, comp = (j && j.rules && j.rules.composition) || {};
    return {
      compose: 1, title: str(j && j.title, 200),
      domain: { multiLetterNames: true, constants: types(d.constants), variables: types(d.variables) },
      lexicon: list(j && j.lexicon, 60).map((e) => ({ words: list(e && e.words, 8).map((w) => str(w, 60)).filter(Boolean), denotation: str(e && e.denotation, 400) })).filter((e) => e.words.length),
      rules: { composition: Object.fromEntries(['functionApplication', 'predicateModification', 'nonBranchingNodes', 'predicateAbstraction'].map((k) => [k, comp[k] === true])) },
      exercises: list(j && j.exercises, 5).map((g) => ({ title: str(g && g.title, 200), items: list(g && g.items, 20).map((it) => ({ sentence: str(it && it.sentence, 300), tree: str(it && it.tree, 2000) })).filter((it) => it.tree) })),
    };
  }
  // The part of the address after the #
  function toLink(state) {
    const bytes = new TextEncoder().encode(JSON.stringify(plainWorksheet(JSON.parse(generateJSON(state)))));
    let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); });
    return '#ws=' + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  // The worksheet's text, '' for a link that cannot be read, and null for another link
  function fromLink(hash) {
    const m = /^#ws=([\w-]*)$/.exec(hash || ''); if (!m) return /^#ws=/.test(hash || '') ? '' : null;
    if (m[1].length > 60000) return '';
    try {
      const s = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), j = plainWorksheet(JSON.parse(new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0)))));
      return j.lexicon.length || j.exercises.some((g) => g.items.length) ? JSON.stringify(j) : '';
    } catch (e) { return ''; }
  }

  function fromJSON(j) {
    const dom = j.domain || {}, c = constRows(dom.constants);
    const groups = (j.exercises || []).map((g, i) => Object.assign(groupOf(g), {
      // an exercise with no id is keyed by its place, so it takes that key as
      // its id: students' saved work stays where it is
      id: g.id || 'g' + i,
      src: Object.assign({}, g, { [listKey(g)]: [] }),
      trees: (g[listKey(g)] || []).map((it, k) => Object.assign(itemOf(it), it.id ? { src: it } : { id: (g.id || 'g' + i) + 'p' + k, at: k, src: it })),
    }));
    const lex = (j.lexicon || []).map((e) => Object.assign(rowOf(e), { src: e }));
    const reading = j.reading && typeof j.reading.markdown === 'string' ? { markdown: j.reading.markdown, src: without(j.reading, ['markdown']) } : { markdown: '' };
    return Object.assign({
      // everything else in the file, in its own order; null holds a place
      base: Object.assign({}, j, { lexicon: null, exercises: null }, reading.src ? { reading: null } : {}),
      title: text(j.title),
      lex: lex.length ? lex : [{ word: '', den: '' }],
      groups: groups.length ? groups : [emptyGroup()],
      vars: declRows(dom.variables), consts: c.rows, std: c.std, reading,
    }, rulesOf(j));
  }

  // A Lambda Calculator file is rewritten as a COMPOSE worksheet: its entries
  // printed in COMPOSE's notation, its declarations as rows. The previews then
  // show whether each tree survives; what cannot be carried over is reported.
  function fromLC(set) {
    const trees = set.groups.filter((g) => g.kind === 'tree');
    const other = set.groups.filter((g) => g.kind !== 'tree').reduce((n, g) => n + g.problems.length, 0);
    const dot = (g) => trees.indexOf(g);
    const rowsOf = (env, skip) => {
      const by = {};
      for (const sym of Object.keys(env)) {
        if (skip && skip[sym] !== undefined) continue;
        let ty; try { ty = E.typeToStr(env[sym]).replace(/⟨/g, '<').replace(/⟩/g, '>'); E.parseType(ty); } catch (e) { continue; }
        if (/[^a-z<>,]/.test(ty)) continue;       // a type variable or a product
        (by[ty] = by[ty] || []).push(sym);
      }
      return Object.keys(by).map((type) => ({ letters: by[type].join(' '), type }));
    };
    const consts = constRows(Object.fromEntries(rowsOf(set.constEnv).map((r) => [r.type, r.letters])));
    const st = Object.assign(emptyState(), {
      title: set.title || '',
      lex: set.lexList.map((e) => ({ word: (e.words || []).join(','), den: e.term ? E.toStr(e.term) : e.src || '' })),
      groups: trees.map((g) => ({
        id: genId(), title: g.title || 'Exercise ' + (dot(g) + 1), instructions: g.directions || '',
        trees: g.problems.map((p) => ({ id: genId(), instructions: p.gloss || '', tree: p.tree || '', expected: '', note: p.note || '', targets: p.targets ? p.targets.slice() : undefined })),
      })),
      vars: rowsOf(set.typeEnv, set.constEnv), consts: consts.rows, std: consts.std, reading: { markdown: '' },
    });
    const cfg = set.config || {};
    st.rules = { fa: cfg.fa !== false, pm: !!cfg.pm, nn: cfg.nn !== false, pa: !!cfg.pa, ifa: !!cfg.ifa, efa: !!cfg.efa, ops: null };
    st.shifts = Object.fromEntries(Sh.map((s) => [s.key, !!(cfg.shift && cfg.shift[s.key])]));
    st.behaviour = { qr: !!cfg.qr, autoNN: false };
    if (!st.vars.length) st.vars = defaultVars();
    if (!st.lex.length) st.lex = [{ word: '', den: '' }];
    if (!st.groups.length) st.groups = [emptyGroup()];
    st.leftOut = other;
    return st;
  }

  // The text of a file → { state } or { error }, the error a sentence to show.
  function openWorksheet(src) {
    const t = text(src);
    if (!t) return { error: 'The file is empty.' };
    let j = null;
    try { j = JSON.parse(t); } catch (e) { if (t.charAt(0) === '{') return { error: 'The file is not valid JSON: ' + e.message }; }
    if (j && typeof j === 'object') {
      if (j.compose_bundle !== undefined) return { error: 'The file holds a set of worksheets. The editor opens one worksheet at a time.' };
      if (!Array.isArray(j.exercises) && !Array.isArray(j.lexicon)) return { error: 'The file has no lexicon and no exercises, so it is not a COMPOSE worksheet.' };
      try { return { state: fromJSON(j) }; } catch (e) { return { error: 'The worksheet could not be read: ' + e.message }; }
    }
    let set; try { set = F.parseFile(src); } catch (e) { return { error: e.message }; }
    if (!set.lexList.length && !set.groups.some((g) => g.problems.length)) return { error: 'The file holds no exercises COMPOSE can read.' };
    const state = fromLC(set), leftOut = state.leftOut;
    delete state.leftOut;
    return leftOut ? { state, leftOut } : { state };
  }

  function writeWorksheet(state) {
    const base = state.base, b = base || {};
    const out = base ? Object.assign({}, base) : { compose: 1, title: '', domain: null, lexicon: null, rules: null, exercises: null };
    if (!base || text(state.title) !== text(b.title)) out.title = text(state.title) || 'Custom Exercise';

    const dom = b.domain || {}, was = constRows(dom.constants);
    const constants = buildConstMap(state.consts, state.lex, state.std);
    const rowsWanted = state.vars && (state.vars.length || base) ? state.vars : defaultVars();
    const variables = buildVarMap(rowsWanted);
    const domain = base ? Object.assign({}, dom) : { multiLetterNames: true };
    if (!base || !alike(constants, buildConstMap(was.rows, [], was.std))) domain.constants = constants;
    if (!base || !alike(variables, buildVarMap(declRows(dom.variables)))) domain.variables = variables;
    if (b.domain || Object.keys(domain).length) out.domain = domain;

    out.lexicon = state.lex.filter((l) => l.src && alike(rowFields(l), rowOf(l.src)) || text(l.word) && (text(l.den) || l.kind !== undefined)).map(writeRow);
    out.exercises = state.groups.map(writeGroup);

    const now = { rules: state.rules, shifts: state.shifts, behaviour: state.behaviour, own: state.own };
    if (!base || !alike(comparable(now), comparable(rulesOf(b)))) {
      out.rules = writeRules(state);
      // the app fixes the rules of a library worksheet by its id, so a changed
      // set of rules needs the worksheet to be its own
      if (hasBuiltInRules(b.id)) delete out.id;
    }

    const md = (state.reading && state.reading.markdown) || '', rsrc = state.reading && state.reading.src;
    if (md.trim()) out.reading = Object.assign({}, rsrc || { format: 'latex' }, { markdown: md });
    else if (rsrc) delete out.reading;
    return out;
  }
  // rules, shifts and behaviour in a fixed order, off and absent alike
  function comparable(r) {
    const on = (o) => Object.keys(o || {}).filter((k) => k !== 'ops' && o[k]).sort();
    return [on(r.rules), on(r.shifts), on(r.behaviour), r.rules && r.rules.ops ? OP_KEYS.map((k) => r.rules.ops[k] !== false) : null, (r.own || []).map(ownFields)];
  }
  const generateJSON = (state) => JSON.stringify(writeWorksheet(state), null, 2);

  // The set a student gets from the worksheet as it stands.
  function worksheetSet(state) {
    try { return F.parseJSON(writeWorksheet(state), text(state.title)); } catch (e) { return null; }
  }
  // Where a derivation of the state stands in that set (writeGroup leaves out
  // derivations with no tree): { group, problem } as positions, or null.
  function placeIn(state, i, k) {
    const g = state.groups[i], t = g && g.trees[k];
    if (!t || !text(t.tree)) return null;
    return { group: i, problem: g.trees.slice(0, k).filter(isWritten).length };
  }

  // The rules in force on that set, as the app applies them (raising a
  // quantifier brings Predicate Abstraction with it).
  function allowedOn(set) {
    const a = window.LCData.defaultAllowed(set);
    return a.qr ? Object.assign({}, a, { pa: true }) : a;
  }

  // Two states with one signature write the same worksheet and show the same
  // editor: what a saved draft is compared with.
  function signature(state) {
    const s = JSON.stringify([text(state.title), state.lex.map((l) => [rowFields(l), text(l.type)]), state.groups.map((g) => [groupHead(g), g.trees.map(itemFields)]),
      state.vars, state.consts, comparable(state), (state.reading && state.reading.markdown) || '']);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return s.length + ':' + (h >>> 0).toString(36);
  }

  const hasContent = (state) => !!(text(state.title) || state.lex.some((l) => text(l.word) || text(l.den)) || state.groups.some((g) => text(g.title) || text(g.instructions) || g.trees.some((t) => text(t.tree) || text(t.instructions))) || state.reading && text(state.reading.markdown));

  /* ---- what a tree can mean ----------------------------------------------- */
  // S111: every meaning the worksheet's rules give a tree, as a student could
  // derive them: raising any quantifier to any clause (F.applyQR, with the
  // index the app gives it) and shifting any node up to twice, where those are
  // switched on. F.solveTree finds the one meaning that needs neither. Lists
  // are kept short (KEEP meanings a node, TREES raised trees); when a limit or
  // `budget` (ms) cuts the search, `complete` is false and a missing target
  // proves nothing.
  const KEEP = 14, TREES = 60, RAISES = 3;
  const PRONOUN = /^(?:he|him|his|she|her|hers|it|its|they|them|their)(\d+)$/i;
  const isGQ = (t) => E.isFun(t) && t.to === 't' && E.isFun(t.from) && t.from.to === 't';
  function addMeaning(list, m) {
    const ty = E.typeToStr(m.type), str = E.toStr(m.term);
    const i = list.findIndex((x) => x.ty === ty && (x.str === str || E.equivACη(x.term, m.term)));
    if (i !== -1) { if (m.shifts.length < list[i].shifts.length) list[i] = Object.assign(m, { ty, str }); return null; }
    const added = Object.assign(m, { ty, str });
    list.push(added);
    return added;
  }
  function nodeMeanings(root, set, allow, state) {
    const ops = F.shiftersOf(set).filter((s) => allow.shift && allow.shift[s.key]);
    const short = (list) => { list.sort((a, b) => a.shifts.length - b.shifts.length); if (list.length > KEEP) state.complete = false; return list.slice(0, KEEP); };
    function shifted(list) {
      let front = list.slice();
      for (let d = 0; d < 2 && ops.length; d++) {
        const next = [];
        for (const m of front) for (const op of F.applicableShifts(m.type, set)) {
          if (ops.indexOf(op) === -1) continue;
          try { const r = F.applyShift(op, m.term, m.type), a = addMeaning(list, { term: r.term, type: r.type, shifts: m.shifts.concat(op.key), picks: m.picks }); if (a) next.push(a); } catch (e) { /* no such shift here */ }
        }
        front = next;
      }
      return short(list);
    }
    const idxTypes = F.indexTypes(set, root);
    return (function visit(n) {
      if (isLeaf(n)) { const m = n.word ? F.leafMeaning(set, n, idxTypes) : null; if (!m || !m.term || !m.type) return []; const one = (a, i) => ({ shifts: [], term: a.term, type: a.type, ty: E.typeToStr(a.type), str: E.toStr(a.term), picks: i === undefined ? {} : { [n.id]: { word: F.plainLeaf(n.word).replace(/_/g, ' '), as: E.toStr(a.term, 0, set.notation) } } }); return shifted(m.alts ? m.alts.map(one) : [one(m)]); }
      const ixOf = (c) => F.treeIndexOf(set, c), binder = n.children.find((c) => ixOf(c) !== null), idx = binder && ixOf(binder), kids = n.children.filter((c) => ixOf(c) === null), out = [];
      if (Date.now() > state.until) { state.complete = false; return []; }
      if (idx && kids.length === 1) {
        if (allow.pa === false) return [];
        for (const m of visit(kids[0])) addMeaning(out, { term: E.normalize(E.Lam(F.indexVar(set, idx, idxTypes[idx]), m.term)), type: { from: idxTypes[idx] || 'e', to: m.type }, shifts: m.shifts, picks: m.picks });
        return shifted(out);
      }
      const lists = kids.map(visit);
      if (!lists.length || lists.length > 2 || lists.some((l) => !l.length)) return [];
      const combine = (ms) => { for (const r of F.candidateRules(ms).concat(allow.efa ? F.candidateEFA(ms) : [])) if (r.ok && (r.key === 'efa' ? allow.efa : allow[r.key] !== false)) addMeaning(out, { term: r.result.term, type: r.result.type, shifts: ms.reduce((a, m) => a.concat(m.shifts), []), picks: Object.assign({}, ...ms.map((m) => m.picks)) }); };
      if (lists.length === 1) lists[0].forEach((m) => combine([m]));
      else for (const a of lists[0]) for (const b of lists[1]) {
        // S178: a clause inside an attitude verb's has shifts of its own (IND⁺ and EQ in each)
        if (a.shifts.length + b.shifts.length <= (allow.shift && allow.shift.eq ? 8 : 4)) combine([a, b]); else state.complete = false;
      }
      return shifted(short(out));
    })(root);
  }
  function pronounIn(n) {
    if (n.word) { const m = n.word.match(PRONOUN); if (m) return m[1]; }
    for (const c of n.children || []) { const r = pronounIn(c); if (r) return r; }
    return null;
  }
  // S187: `picks` has the entry taken for each word that has several, by leaf.
  // → { list: [{ term, type, raised: n, shifts: [keys], picks }], complete }, the
  // simplest derivation of each meaning first.
  function meaningsOf(src, set, allow, opts) {
    const o = opts || {}, state = { complete: true, until: Date.now() + (o.budget || 1e9) }, list = [];
    if (!text(src) || !set) return { list, complete: false };
    const root = F.parseTree(text(src));
    if (set.idiom === 'aps') {          // the book's own raising, where the worksheet has it (S161)
      const queue = [{ tree: root, raised: 0 }], seen = {}, shape = (t) => JSON.stringify(t, (k, v) => (k === 'id' || k === '__qrIndex' ? undefined : v));
      for (let done = 0; queue.length; done++) {
        if (done >= TREES * 20 || Date.now() > state.until) { state.complete = false; break; }
        const { tree, raised } = queue.shift(), m = F.solveTree(tree, set)[tree.id];
        if (m && m.type === 't' && !list.some((x) => E.equivACη(x.term, m.term))) list.push({ term: m.term, type: m.type, raised, shifts: [] });
        if (!allow.qr) { if (m && !list.length) list.push({ term: m.term, type: m.type, raised, shifts: [] }); continue; }
        for (const n of F.toRaiseSL(tree, set)) for (const s of F.landingSitesSL(tree, n.id)) {
          const t = F.applyQRSL(tree, n.id, s.id, set), k = shape(t);
          if (seen[k]) continue;
          seen[k] = true;
          // S166: beside anything but a formula a quantifier has no scope, whatever is raised after it
          const beside = F.solveTree(t, set)[s.id];
          if (beside && beside.type !== 't') continue;
          if (raised < F.toRaiseSL(root, set).length) queue.push({ tree: t, raised: raised + 1 }); else state.complete = false;
        }
      }
      return { list, complete: state.complete };
    }
    // a name may raise to bind a pronoun, where the exercise asks for more than one reading
    const bind = (o.targets || []).filter(Boolean).length > 1 ? pronounIn(root) : null;
    const queue = [{ tree: root, raised: 0 }], seen = {};
    const shape = (t) => JSON.stringify(t, (k, v) => (k === 'id' ? undefined : v));
    let done = 0;
    while (queue.length) {
      if (done >= TREES || Date.now() > state.until) { state.complete = false; break; }
      const { tree, raised } = queue.shift();
      done++;
      for (const m of nodeMeanings(tree, set, allow, state)) if (!list.some((x) => x.ty === m.ty && (x.str === m.str || E.equivACη(x.term, m.term)))) list.push(Object.assign(m, { raised }));
      if (!allow.qr) continue;
      const sol = F.solveTree(tree, set), next = [];
      (function walk(n, parent) {
        const ty = sol[n.id] && sol[n.id].type, landed = parent && parent.children.some((c) => String(c.id).indexOf('qrlp') === 0);
        if (parent && ty && !landed && parent.children.length > 1) {
          const gq = isGQ(ty), name = ty === 'e' && n.label === 'DP' && bind && !pronounIn(n) && !F.findNodeById(tree, 'qrlp-' + bind);
          if (gq || name) for (const s of F.landingSites(tree, n.id)) {
            next.push(F.applyQR(tree, n.id, s.id, name ? parseInt(bind, 10) : F.raiseIndex(set, tree, n.id)));
          }
        }
        (n.children || []).forEach((c) => walk(c, n));
      })(tree, null);
      for (const t of next) { const k = shape(t); if (seen[k]) continue; seen[k] = true; if (raised < RAISES) queue.push({ tree: t, raised: raised + 1 }); else state.complete = false; }
    }
    const cost = (m) => m.raised + m.shifts.length;
    // a sentence is wanted where there is one, and otherwise the plainest result
    const truth = list.filter((m) => m.type === 't'), least = Math.min.apply(null, list.map(cost));
    // S155: a phrase whose last step is a type shift has a target of the shifted type
    const aims = truth.length ? [] : (o.targets || []).map((t) => F.readTarget(set, t).term).filter(Boolean);
    const out = (truth.length ? truth : list.filter((m) => cost(m) === least || aims.some((t) => F.reachesTarget(set, m.term, t) === true))).sort((a, b) => cost(a) - cost(b));
    // The type shifts of a noun phrase give a tree many meanings nobody is
    // after: they are `far` when a plainer derivation is there.
    const np = (m) => m.shifts.filter((k) => NP_SHIFTS.indexOf(k) !== -1).length;
    out.forEach((m) => { m.far = np(m) > np(out[0]); });
    return { list: out, complete: state.complete };
  }
  const NP_SHIFTS = Sh.filter((s) => s.group === 'NP type-shifting').map((s) => s.key);
  // As it is written into a file: in the worksheet's notation, readable back.
  // S148: a target's label ends at its first colon, so a condition with no binder in
  // it (call(w,p) : ...) is written with ∂, which readTarget keeps in the formula.
  function printMeaning(set, term) {
    const src = E.toStr(term, 0, set.notation);
    if (set.idiom || !term || term.t !== 'def' || !F.readTarget(set, src).label) return src;
    return E.toStr(E.Bin('∧', { t: 'partial', e: term.cond }, term.e), 0, set.notation);
  }

  // A name for one scope reading of the tree, in the library's form: "every >
  // some (linear)". The quantified phrases are put in the order their nouns
  // come up in the formula; '' when that does not tell them apart.
  function scopeName(src, set, term) {
    const root = F.parseTree(text(src)), sol = F.solveTree(root, set), found = [];
    const names = (t, out) => { if (t && typeof t === 'object') { if (t.t === 'sym') out.push(t.name); Object.keys(t).forEach((k) => names(t[k], out)); } return out; };
    (function walk(n) {
      if (sol[n.id] && isGQ(sol[n.id].type)) {
        const w = yieldOf(n)[0], consts = names(sol[n.id].term, []).filter((x) => !/^[xyzuvPQXY]\d*′*$/.test(x));
        found.push({ word: String(w).replace(/[-_].*$/, '').toLowerCase(), consts });
        return;
      }
      (n.children || []).forEach(walk);
    })(root);
    if (found.length < 2 || found.length > 3) return '';
    const order = names(E.normalize(term), []);
    const at = found.map((q) => Math.min.apply(null, q.consts.map((c) => order.indexOf(c)).filter((i) => i !== -1).concat(1e9)));
    if (new Set(at).size !== at.length || at.indexOf(1e9) !== -1) return '';
    const ranked = found.map((q, i) => ({ word: q.word, at: at[i], i })).sort((a, b) => a.at - b.at);
    // a tree given with a phrase already raised: its order is not the sentence's
    const given = (function any(n) {
      const kids = n.children || [];
      return kids.some((c) => sol[c.id] && isGQ(sol[c.id].type)) && kids.some((c) => (c.children || []).some((x) => F.treeIndexOf(set, x) !== null)) || kids.some(any);
    })(root);
    const linear = !given && ranked.every((q, i) => q.i === i), inverse = !given && ranked.every((q, i) => q.i === ranked.length - 1 - i);
    return ranked.map((q) => q.word).join(' > ') + (linear ? ' (linear)' : inverse ? ' (inverse)' : '');
  }
  // S187: names for the readings that differ in the entry of a word, "him as k" in
  // each: what a meaning's `picks` have that the others' do not all share.
  function pickNames(list) {
    const all = list.map((m) => m.picks || {}), ids = Object.keys(Object.assign({}, ...all));
    const telling = ids.filter((id) => new Set(all.map((p) => (p[id] ? p[id].as : ''))).size > 1);
    return all.map((p) => telling.filter((id) => p[id]).map((id) => p[id].word + ' as ' + p[id].as.replace(/:/g, '')).join(', '));
  }
  // S113: where each reading is asked for by raising and by type shifting, the
  // routes that do not reach it: { at: place of the target, route, off }, `off`
  // when the worksheet allows no such step at all.
  function routesMissing(src, set, allow, targets, opts) {
    const scopal = F.shiftersOf(set).filter((s) => s.group === 'Argument raising' || s.own).map((s) => s.key), out = [];
    const without1 = {}; Object.keys(allow.shift || {}).forEach((k) => { without1[k] = allow.shift[k] && scopal.indexOf(k) === -1; });
    const can = { raise: !!allow.qr, shift: scopal.some((k) => allow.shift && allow.shift[k]) };
    const via = { raise: Object.assign({}, allow, { shift: without1 }), shift: Object.assign({}, allow, { qr: false }) };
    for (const route of ['raise', 'shift']) {
      const found = can[route] ? meaningsOf(src, set, via[route], opts) : { list: [], complete: true };
      if (!found.complete) continue;
      (targets || []).forEach((t, at) => {
        const term = F.readTarget(set, t).term;
        if (term && !found.list.some((m) => F.reachesTarget(set, m.term, term) === true)) out.push({ at, route, off: !can[route] });
      });
    }
    return out;
  }
  // The same as messages, each with the switch that would help.
  function routeIssues(src, set, allow, targets, opts) {
    const missing = routesMissing(src, set, allow, targets, opts), out = [];
    const shiftOn = (k) => !!(allow.shift && allow.shift[k]), offer = ['raiseO', 'raiseS'].filter((k) => !shiftOn(k)).map((k) => { const s = Sh.find((x) => x.key === k); return { label: 'Switch ' + s.name + ' on', shift: k }; });
    const named = (route) => listOf(missing.filter((m) => m.route === route).map((m) => { const r = F.readTarget(set, targets[m.at]); return '“' + (r.label.replace(/\s*\([^)]*\)\s*$/, '') || r.formula) + '”'; }));
    const of = (route) => missing.filter((m) => m.route === route);
    if (of('raise').length) out.push(of('raise')[0].off ? { kind: 'noraise', level: 'error', msg: 'The readings are asked for by raising, and Quantifier Raising is switched off for this worksheet.', fixes: [{ label: 'Switch it on', rules: ['qr'] }] }
      : { kind: 'noraise', level: 'error', msg: 'Raising on its own does not reach ' + named('raise') + '.' });
    if (of('shift').length) out.push(Object.assign({ kind: 'noshift', level: 'error', msg: of('shift')[0].off ? 'The readings are asked for by type shifting, and RaiseO and RaiseS are switched off for this worksheet.' : 'Type shifting on its own does not reach ' + named('shift') + '.' }, offer.length ? { fixes: offer } : {}));
    return out;
  }
  const writeTarget = (label, formula) => (text(label) ? text(label).replace(/:/g, '') + ': ' : '') + text(formula);

  // Each target against the meanings found: { label, formula, term, met: index
  // in `found.list` or -1, issue }, the issue in the form of diagnoseTree's.
  function checkTargets(targets, set, found, mode) {
    const list = targets || [], out = [], read = list.map((t) => F.readTarget(set, t)), many = read.filter((r) => r.formula).length > 1;
    read.forEach((r, i) => {
      const row = { label: r.label, formula: r.formula, term: r.term, met: -1, issue: null };
      out.push(row);
      if (!r.formula) return;
      if (!r.term) { row.issue = { kind: 'unread', level: 'error', msg: 'This meaning cannot be read: ' + String(r.err || '').replace(/\.$/, '') + '.' }; return; }
      const twin = read.findIndex((o, k) => k < i && o.term && (mode === 'any' ? F.meetsTarget(o.term, r.term) : F.reachesTarget(set, o.term, r.term)) === true);
      if (twin !== -1) { row.issue = { kind: 'twice', level: 'warn', msg: 'This is the meaning of target ' + (twin + 1) + ' again.' }; return; }
      if (found && found.list.length) {
        row.met = found.list.findIndex((m) => F.meetsTarget(m.term, r.term) === true);
        if (row.met === -1) row.met = found.list.findIndex((m) => F.reachesTarget(set, m.term, r.term) === true);   // S244
        if (row.met === -1) {
          let ty = null; try { ty = E.typeToStr(F.inferType(r.term, set.typeEnv)); } catch (e) { /* no type to compare */ }
          const own = E.typeToStr(found.list[0].type);
          row.issue = !found.complete ? { kind: 'unsure', level: 'info', msg: 'The tree has too many derivations to go through them all here. Test shows whether one of them reaches this meaning.' }
            : { kind: 'unreached', level: 'error', msg: 'No derivation this worksheet allows reaches this meaning.' + (ty && ty !== own ? ' It has type ' + code(ty) + ', and the tree has type ' + code(own) + '.' : '') };
          return;
        }
      }
      if (many && mode !== 'any' && !text(r.label)) row.issue = { kind: 'unnamed', level: 'warn', msg: 'Name this reading. Without a name, students see the formula in the list of readings.' };
    });
    return out;
  }

  /* ---- what is wrong ------------------------------------------------------ */
  // Messages are sentences in which `…` marks notation, to be set in the mono
  // face. Each of its `fixes` is { label, src } with a repaired tree, or an
  // action the editor carries out: { label, add: [words] }, { label, entry:
  // word }, { label, rules: [keys] }, { label, shift: key }, { label, typeOf: word, type }.

  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const count = (n) => NUM[n] || String(n);
  const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const code = (s) => '`' + String(s).replace(/`/g, '') + '`';
  const listOf = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);

  // Brackets, read character by character (F.parseTree tolerates a missing or
  // an extra bracket, so it never reports one).
  function checkBrackets(src) {
    const s = src, open = [];
    let i = 0, end = -1;
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    ws();
    if (s[i] !== '[') {
      const rest = s.slice(i).trim();
      if (!/[\s[\]]/.test(rest)) return null;                 // a single word is a tree
      return { kind: 'nobracket', msg: 'A tree starts with a bracket, as in `[.S Frodo runs ]`.' };
    }
    for (; i < s.length; i++) {
      if (s[i] === '[') { const m = s.slice(i).match(/^\[\s*(\.[^\s[\]]*)?/); open.push({ at: i, name: '[' + (m[1] || '') }); }
      else if (s[i] === ']') { open.pop(); if (!open.length) { end = i + 1; break; } }
    }
    if (open.length) {
      const names = open.map((o) => code(o.name)).slice(0, 4), n = open.length;
      return { kind: 'closing', n, msg: n === 1 ? 'One closing bracket is missing: ' + names[0] + ' is still open.' : upper(count(n)) + ' closing brackets are missing: ' + listOf(names) + (n > 4 ? ' and others' : '') + ' are still open.',
        fixes: [{ label: n === 1 ? 'Close it' : 'Close them', src: s.replace(/\s+$/, '') + ' ]'.repeat(n) }] };
    }
    const rest = s.slice(end).trim();
    if (!rest) return null;
    if (/^[\]\s]+$/.test(rest)) {
      const n = rest.replace(/\s/g, '').length;
      return { kind: 'extra', n, msg: n === 1 ? 'There is one closing bracket too many at the end.' : 'There are ' + count(n) + ' closing brackets too many at the end.', fixes: [{ label: n === 1 ? 'Remove it' : 'Remove them', src: s.slice(0, end) }] };
    }
    const cut = rest.length > 24 ? rest.slice(0, 24).trim() + '…' : rest;
    return { kind: 'after', msg: 'The brackets close before the end, so ' + code(cut) + ' is left out of the tree. A closing bracket comes too early.' };
  }

  const yieldOf = (n) => (isLeaf(n) ? (n.word ? [n.word] : []) : n.children.reduce((a, c) => a.concat(yieldOf(c)), []));
  // a node as the author would point at it: its words, or its label when they are many
  function nodeName(n) {
    const y = yieldOf(n);
    return code(y.length && y.length <= 4 ? y.join(' ') : n.label || y.slice(0, 3).join(' ') + ' …');
  }

  // Distance with transpositions, capped: enough to tell a slip from another word.
  function editDistance(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; for (let j = 1; j <= b.length; j++) d[i][j] = i ? 0 : j; }
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function nearestWord(w, words) {
    let best = null, bd = Infinity;
    for (const x of words) {
      if (x === w) continue;
      const d = x.toLowerCase() === w.toLowerCase() ? 0 : editDistance(w.toLowerCase(), x.toLowerCase());
      const cap = Math.min(w.length, x.length) <= 3 ? 0 : Math.min(w.length, x.length) <= 5 ? 1 : 2;
      if (d <= cap && d < bd) { best = x; bd = d; }
    }
    return best;
  }
  // The tree's source with one word put in place of another, labels untouched.
  function replaceWord(src, from, to) {
    return src.replace(/(\[\s*\.[^\s[\]]*)|([^\s[\]]+)/g, (m, label, word) => (label !== undefined ? label : word === from ? to : m));
  }
  // A word that follows a bracket turned into that node's label.
  function labelWord(src, word) {
    return src.replace(/\[\s*([^\s.[\]][^\s[\]]*)(?=\s)/g, (m, w) => (w === word ? '[.' + w : m));
  }

  const typeStr = (t) => E.typeToStr(t);
  const an = (t) => 'has type ' + code(t);

  // What the tree's words are, before any composing.
  function checkWords(root, set) {
    const unknown = [], noden = [], unread = [], other = [];
    const seen = {}, sl = set.idiom === 'aps';
    // S147: a type written on a trace that cannot be read, or two for one index
    const typed = F.typedLeafIssues(set, root), mistyped = new Set(typed.map((x) => x.word));
    for (const x of typed) if (!other.some((o) => o.msg === x.msg)) other.push({ kind: 'trace-type', msg: x.msg });
    (function walk(n) {
      if (!isLeaf(n)) { n.children.forEach(walk); return; }
      const w = n.word;
      if (w === undefined) { other.push({ kind: 'bare', msg: (n.label ? code(n.label) : 'A bracket') + ' has nothing under it.' }); return; }
      if (!w || seen[w]) return;
      seen[w] = true;
      if (/^\./.test(w)) { other.push({ kind: 'label', msg: code(w) + ' is a label with no bracket of its own, as in ' + code('[' + w + ' … ]') + '.' }); return; }
      if (sl) {
        const lx = set.lex[w];
        if (F.slLeaf(n, set)) return;
        if (lx) { (text(lx.src) ? unread : noden).push({ word: w, err: lx.err }); return; }
        const m = w.match(/^(.+)_([A-Za-z][A-Za-z0-9'’]*)$/), b = m && set.lex[m[1]];
        if (b && b.err) { (text(b.src) ? unread : noden).push({ word: m[1], err: b.err }); return; }
        if (b) { other.push({ kind: 'index', msg: 'The index of ' + code(w) + ' is not a declared variable. Variable types, under the lexicon, declares ' + code(m[2]) + '.' }); return; }
        const base = m && set.typeEnv[m[2]] !== undefined ? m[1] : w;
        unknown.push({ word: base, shown: w });
        return;
      }
      if (mistyped.has(w)) return;
      if (F.traceOf(set, w) || F.treeIndexOf(set, n) !== null || F.isVacuous(set, n) || n.entry != null) return;
      const lx = set.lex[w];
      if (!lx) unknown.push({ word: w, shown: w });
      else if (!lx.term || !lx.type) (text(lx.src) ? unread : noden).push({ word: w, err: lx.err });
    })(root);
    return { unknown, noden, unread, other };
  }

  const RULE_NAME = { fa: 'Function Application', pm: 'Predicate Modification', nn: 'Non-Branching Nodes', pa: 'Predicate Abstraction', ifa: 'Intensional Function Application', efa: 'Extensionalizing Function Application' };
  const BASIC = ['fa', 'pm', 'nn', 'pa', 'ifa'/*if:vfh*/, 'efa'/*end:vfh*/];

  // Which switched-off rules the tree needs: turn on everything in `pool`,
  // then take away what is not needed. null when they do not help.
  function needed(root, set, allow, pool) {
    const on = (picked) => {
      const a = Object.assign({}, allow, { shift: Object.assign({}, allow.shift) });
      for (const p of picked) { if (p.shift) a.shift[p.shift] = true; else a[p.rule] = true; }
      if (a.qr) a.pa = true;
      return a;
    };
    const works = (picked) => F.compositionReach(root, set, on(picked)).failures.length === 0;
    if (!pool.length || !works(pool)) return null;
    let picked = pool.slice();
    for (const p of pool.slice().reverse()) { const less = picked.filter((x) => x !== p); if (less.length && works(less)) picked = less; }
    return picked;
  }
  const offRules = (allow) => BASIC.filter((k) => !allow[k]).map((rule) => ({ rule, name: RULE_NAME[rule] }));
  const offShifts = (set, allow) => F.shiftersOf(set).filter((s) => !(allow.shift && allow.shift[s.key])).map((s) => ({ shift: s.key, name: s.name }));
  const QR = { rule: 'qr', name: 'Quantifier Raising' };

  // The lowest node at which composition stops, in a sentence.
  function whereItStops(root, reach) {
    let at = null;
    (function walk(n) { if (at || isLeaf(n)) return; n.children.forEach(walk); if (!at && reach.failures.indexOf(n.id) !== -1) at = n; })(root);
    if (!at) return null;
    const first = (n) => { const r = reach.reach[n.id]; return r && r.length ? typeStr(r[0]) : null; };
    const kids = at.children.filter((c) => first(c));
    const name = at.label ? code(at.label) : nodeName(at);
    if (kids.length === 1) return { node: at, msg: 'Composition stops at ' + name + ': ' + nodeName(kids[0]) + ' ' + an(first(kids[0])) + ', and no rule of this worksheet carries it up.' };
    return { node: at, msg: 'Composition stops at ' + name + ': ' + listOf(kids.map((k) => nodeName(k) + ' ' + an(first(k)))) + '.' };
  }

  // a numeral has its type, n, without being declared (S148)
  const isUndeclared = (e, set) => !!(e && e.term && e.term.t === 'sym' && !/^\d+$/.test(e.term.name) && set.typeEnv[e.term.name] === undefined);
  function undeclaredIn(node, set) {
    for (const w of yieldOf(node)) if (isUndeclared(set.lex[w], set)) return { word: w, name: set.lex[w].term.name };
    return null;
  }

  /* diagnoseTree(src, set, allow, { composes, lex, targets }) →
       { ok, term, type, issues: [{ kind, level, msg, fixes? }], stops }
     `level` is 'error' (the tree cannot be used as it is), 'warn' (it does not
     do what it says) or 'info'. `stops` is true when composition stops. */
  function diagnoseTree(src, set, allow, opts) {
    const out = { ok: false, issues: [], stops: false };
    const marked = !!(opts && opts.composes === false) && set && set.idiom !== 'aps';
    if (!text(src) || !set) return out;
    const br = checkBrackets(src);
    if (br) { out.issues.push(Object.assign({ level: 'error' }, br)); return out; }
    const root = F.parseTree(text(src));
    const w = checkWords(root, set);
    // a row with no denotation is not in the file yet; it is in the editor
    const rows = ((opts && opts.lex) || []).reduce((a, r) => a.concat(text(r.word).split(',').map((x) => x.trim()).filter(Boolean)), []);
    w.unknown = w.unknown.filter((u) => { if (rows.indexOf(u.word) === -1) return true; w.noden.push(u); return false; });
    const words = set.lexList.reduce((a, e) => a.concat(e.words), []).concat(rows);
    for (const o of w.other) out.issues.push(Object.assign({ level: 'error' }, o));
    // `[S [.DP …` : the first word after a bracket, unknown, with sisters
    const asLabel = {};
    (function walk(n) {
      if (isLeaf(n)) return;
      const c = n.children[0];
      if (!n.label && n.children.length > 1 && c.word && /^[A-Z][A-Za-z]{0,3}[′']?\d*$/.test(c.word) && w.unknown.some((u) => u.word === c.word)) asLabel[c.word] = true;
      n.children.forEach(walk);
    })(root);
    const labels = w.unknown.filter((u) => asLabel[u.word]).map((u) => u.word);
    if (labels.length) {
      const one = labels.length === 1;
      out.issues.push({ kind: 'label', level: 'error', words: labels, msg: listOf(labels.slice(0, 4).map(code)) + (one ? ' has no dot, so it is read as a word.' : ' have no dot, so they are read as words.') + ' A label is written ' + code('[.' + labels[0]) + '.',
        fixes: [{ label: one ? 'Make it a label' : 'Make them labels', src: labels.reduce((x, l) => labelWord(x, l), src) }] });
    }
    // a slip for a word the lexicon has gets a line to itself; the rest share one
    const plain = [];
    for (const u of w.unknown) {
      if (asLabel[u.word]) continue;
      const near = nearestWord(u.word, words);
      if (!near) { plain.push(u.word); continue; }
      out.issues.push({ kind: 'unknown', level: 'error', words: [u.word], near, msg: code(u.word) + ' is not in the lexicon.',
        fixes: [{ label: 'Use ' + code(near), src: replaceWord(src, u.shown, u.shown === u.word ? near : near + u.shown.slice(u.word.length)) }, { label: 'Add ' + code(u.word), add: [u.word] }] });
    }
    if (plain.length) out.issues.push({ kind: 'unknown', level: 'error', words: plain, msg: (plain.length > 6 ? plain.slice(0, 6).map(code).join(', ') + ' and ' + count(plain.length - 6) + ' more' : listOf(plain.map(code))) + (plain.length === 1 ? ' is' : ' are') + ' not in the lexicon.',
      fixes: [{ label: plain.length === 1 ? 'Add it' : 'Add them', add: plain }] });
    w.noden.forEach((u) => out.issues.push({ kind: 'noden', level: 'error', word: u.word, msg: code(u.word) + ' has no denotation yet.', fixes: [{ label: 'Go to the entry', entry: u.word }] }));
    w.unread.forEach((u) => out.issues.push({ kind: 'unread', level: 'error', word: u.word, msg: 'The entry for ' + code(u.word) + ' cannot be read: ' + String(u.err || 'no type').replace(/\.$/, '') + '.', fixes: [{ label: 'Go to the entry', entry: u.word }] }));
    if (out.issues.length) return out;

    const sol = F.solveTree(root, set);
    if (sol[root.id]) { out.ok = true; out.term = sol[root.id].term; out.type = sol[root.id].type; }
    if (set.idiom === 'aps') { diagnoseSL(root, set, sol, out, opts, allow, src); return out; }

    const reach = F.compositionReach(root, set, allow);
    if (reach.failures.length) {
      out.stops = true;
      const stop = whereItStops(root, reach);
      const at = stop && stop.node, wide = at && at.children.filter((c) => F.treeIndexOf(set, c) === null && !F.isVacuous(set, c)).length;
      if (wide > 2) {
        out.issues.push({ kind: 'daughters', level: marked ? 'info' : 'error', msg: (at.label ? code(at.label) : nodeName(at)) + ' has ' + count(wide) + ' daughters. A rule composes one daughter or two.' });
        return out;
      }
      if (marked) { out.issues.push({ kind: 'stops', level: 'info', msg: stop ? stop.msg : 'The tree does not compose.' }); return out; }
      const basic = needed(root, set, allow, offRules(allow));
      const more = basic || needed(root, set, allow, offRules(allow).concat(allow.qr ? [] : [QR]));
      if (more) {
        const names = more.map((r) => r.name);
        out.issues.push({ kind: 'ruleoff', level: 'warn', rules: more.map((r) => r.rule),
          msg: 'This tree needs ' + listOf(names) + ', which ' + (more.length === 1 ? 'is' : 'are') + ' switched off for this worksheet.',
          fixes: [{ label: 'Switch ' + (more.length === 1 ? 'it' : 'them') + ' on', rules: more.map((r) => r.rule) }] });
        return out;
      }
      const shifts = needed(root, set, allow, offShifts(set, allow));
      // a constant nobody declared is read as type t, the usual cause
      const loose = undeclaredIn(at || root, set);
      if (loose) {
        out.issues.push({ kind: 'undeclared', level: 'error', word: loose.word, msg: (stop ? stop.msg + ' ' : '') + code(loose.name) + ' is not a declared constant, so the type of ' + code(loose.word) + ' is a guess.', fixes: [{ label: 'Make ' + code(loose.word) + ' type e', typeOf: loose.word, type: 'e' }] });
        return out;
      }
      out.issues.push({ kind: 'stops', level: 'warn', msg: (stop ? stop.msg : 'The tree does not compose.') + ' If that is intended, tick Does not compose.' });
      if (shifts && shifts.length === 1) out.issues.push({ kind: 'shiftoff', level: 'info', rules: shifts.map((r) => r.shift), msg: 'It composes with the type shift ' + shifts[0].name + ', which is switched off.', fixes: [{ label: 'Switch it on', shift: shifts[0].shift }] });
      return out;
    }
    if (marked) { out.issues.push({ kind: 'composes', level: 'warn', msg: 'The tree is marked Does not compose, and this worksheet’s rules compose it.' }); }
    if (!out.ok) {
      // the search composes it by raising or by a type shift, which the preview does not try
      const fails = (x) => F.compositionReach(root, set, Object.assign({}, allow, x)).failures.length > 0;
      const both = fails({ qr: false, shift: {} }), byQR = both && allow.qr && fails({ qr: false }), byShift = both && !byQR && fails({ shift: {} });
      const used = byShift ? needed(root, set, Object.assign({}, allow, { shift: {} }), F.shiftersOf(set).filter((x) => allow.shift && allow.shift[x.key]).map((x) => ({ shift: x.key, name: x.name }))) : null;
      out.issues.push({ kind: 'byhand', level: 'info', via: byQR ? 'raising' : byShift ? 'shift' : both ? 'either' : undefined,
        msg: byQR ? 'The tree composes once a quantifier is raised.'
          : byShift ? 'The tree composes with ' + (used && used.length === 1 ? 'the type shift ' + used[0].name : 'a type shift') + '.'
          : both ? 'The tree composes once a quantifier is raised or a type is shifted.'
          : 'The tree composes, and its meaning is not worked out here in advance.' });
    }
    return out;
  }

  // The same questions in the aps idiom, whose solver follows the worksheet's
  // rules. There a structure with no translation is an exercise of its own and
  // needs no mark; it is a fault only where a target is given.
  function diagnoseSL(root, set, sol, out, opts, allow, src) {
    if (out.ok) return;
    out.stops = true;
    const target = !!(opts && (opts.targets || []).filter(Boolean).length);
    const off = Object.keys(F.SL_RULES).filter((k) => !set.config[k]);
    const solves = (keys) => { const s2 = Object.assign({}, set, { config: Object.assign({}, set.config, Object.fromEntries(keys.map((k) => [k, true]))) }); return !!F.solveTree(root, s2)[root.id]; };
    let extra = null;
    if (off.length && solves(off)) {
      let picked = off;
      for (const k of off) { const less = picked.filter((x) => x !== k); if (less.length && solves(less)) picked = less; }
      extra = { kind: 'ruleoff', level: target ? 'warn' : 'info', rules: picked, msg: 'This tree needs ' + listOf(picked.map((k) => F.SL_RULES[k].name)) + ', which ' + (picked.length === 1 ? 'is' : 'are') + ' switched off for this worksheet.', fixes: [{ label: 'Switch ' + (picked.length === 1 ? 'it' : 'them') + ' on', rules: picked }] };
    }
    let at = null;
    const done = (n) => !!sol[n.id] || isLeaf(n);
    (function walk(n) { if (at || isLeaf(n)) return; n.children.forEach(walk); if (!at && !sol[n.id] && n.children.every(done)) at = n; })(root);
    const cat = (n) => { const m = sol[n.id], c = m && F.slCategory(m); return c ? nodeName(n) + ' is ' + F.SL_CAT_NAME[c] : null; };
    const kids = at ? at.children.map(cat).filter(Boolean) : [];
    // S161: a base structure, which the student raises into an LF
    // S204: the search takes longer than its time over four phrases, so the plain way is tried first:
    // every phrase to the topmost node, from the outermost in
    const plainly = () => { let t = root; for (let k = 0; k < 9; k++) { const n = F.toRaiseSL(t, set)[0]; if (!n) break; t = F.applyQRSL(t, n.id, F.landingSitesSL(t, n.id)[0].id, set); } const m = F.solveTree(t, set)[t.id]; return !!m && m.type === 't'; };
    if (!extra && allow && allow.qr && F.toRaiseSL(root, set).length && (plainly() || meaningsOf(src, set, allow, { budget: 400 }).list.length)) {
      out.issues.push({ kind: 'byhand', level: 'info', via: 'raising', msg: 'This is a base structure. It has a translation once a phrase is raised, which the student does.' });
      out.stops = false;
      return;
    }
    out.issues.push(extra || { kind: 'stops', level: target ? 'warn' : 'info', msg: at ? 'Translation stops at ' + (at.label ? code(at.label) : nodeName(at)) + (kids.length ? ': ' + listOf(kids) : '') + '.' : 'The tree has no translation.' });
  }

  /* ---- the tree drawn (S112) ---------------------------------------------- */
  // The editor draws a tree from its text and edits the text through the
  // drawing. An edit replaces the characters of the nodes it is about and
  // leaves the rest of the text, its line breaks included, as the author typed
  // it. A node is named by its path: '0.1' is the second daughter of the first
  // piece. The text may be half typed, so it is read as a list of pieces.

  // F.parseTree, keeping where each node stands in the text. The whole of a
  // finished tree is one piece, and its nodes have the ids parseTree gives.
  function treeSpans(src) {
    const s = String(src === undefined || src === null ? '' : src), roots = [];
    let i = 0, nid = 0;
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    function node(path) {
      ws();
      const start = i;
      if (s[i] === '[') {
        i++;
        let label = null, labelAt = [i, i];
        ws();
        if (s[i] === '.') { const a = i; i++; while (i < s.length && !/[\s\][]/.test(s[i])) i++; label = s.slice(a + 1, i); labelAt = [a, i]; }
        const children = [];
        ws();
        while (i < s.length && s[i] !== ']') { children.push(node(path + '.' + children.length)); ws(); }
        const closed = s[i] === ']';
        if (closed) i++;
        return { id: 'k' + (nid++), label, children, path, start, end: i, labelAt, closed };
      }
      while (i < s.length && !/[\s\][=]/.test(s[i])) i++;
      const word = s.slice(start, i), wordAt = [start, i];
      if (s[i] === '=') {
        const end = s.indexOf(';', i), entry = s.slice(i + 1, end < 0 ? s.length : end).trim();
        i = end < 0 ? s.length : end + 1;
        return { id: 'k' + (nid++), word, entry, children: [], path, start, end: i, wordAt };
      }
      return { id: 'k' + (nid++), word, children: [], path, start, end: i, wordAt };
    }
    ws();
    while (i < s.length) { if (s[i] === ']') i++; else roots.push(node(String(roots.length))); ws(); }
    return roots;
  }
  const upOf = (path) => path.split('.').slice(0, -1).join('.');
  const placeOf = (path) => +path.split('.').pop();
  function nodeAt(roots, path) {
    let list = roots, n = null;
    for (const k of path.split('.')) { n = list && list[+k]; if (!n) return null; list = n.children; }
    return n;
  }
  const sistersOf = (roots, path) => { const up = upOf(path); return up ? (nodeAt(roots, up) || { children: [] }).children : roots; };

  // What choosing a node does to the choice. A second node joins the first when
  // the two are next to each other and there is something to join: under a node
  // with two daughters there is not, and the choice moves. `more` (Shift) joins
  // any two sisters with what is between them.
  function chooseNode(roots, chosen, path, more) {
    if (chosen.indexOf(path) !== -1) {
      if (chosen.length === 1) return [];
      const k = placeOf(path), a = placeOf(chosen[0]), z = placeOf(chosen[chosen.length - 1]);
      return k === a ? chosen.slice(1) : k === z ? chosen.slice(0, -1) : [path];
    }
    if (!chosen.length || upOf(chosen[0]) !== upOf(path)) return [path];
    const sisters = sistersOf(roots, path), at = chosen.map(placeOf).concat(placeOf(path)), a = Math.min.apply(null, at), z = Math.max.apply(null, at);
    const next = z - a === chosen.length;
    if (!more && (!next || (upOf(path) && sisters.length <= 2))) return [path];
    return sisters.slice(a, z + 1).map((n) => n.path);
  }

  const cleanLabel = (s) => String(s || '').replace(/[\s.[\]]+/g, '');
  const cleanWord = (s) => String(s || '').replace(/[\s=[\]]+/g, '').replace(/^\.+/, '');
  // The edits. Each gives { src, chosen }: the new text, and the paths to have
  // chosen after it.
  function joinNodes(src, chosen, label) {
    const roots = treeSpans(src), a = nodeAt(roots, chosen[0]), z = nodeAt(roots, chosen[chosen.length - 1]), l = cleanLabel(label);
    if (!a || !z) return { src, chosen };
    return { src: src.slice(0, a.start) + '[' + (l ? '.' + l + ' ' : '') + src.slice(a.start, z.end) + ' ]' + src.slice(z.end), chosen: [chosen[0]] };
  }
  // A new label for a node, or a new word for a leaf. An empty one is no change.
  function renameNode(src, path, name) {
    const n = nodeAt(treeSpans(src), path), to = n && (n.word !== undefined ? cleanWord(name) : cleanLabel(name));
    if (!n || !to) return { src, chosen: [path] };
    if (n.word !== undefined) return { src: src.slice(0, n.wordAt[0]) + to + src.slice(n.wordAt[1]), chosen: [path] };
    const rest = src.slice(n.labelAt[1]);
    return { src: src.slice(0, n.labelAt[0]) + '.' + to + (/^[\s\]]/.test(rest) || !rest ? '' : ' ') + rest, chosen: [path] };
  }
  // Take a node away and leave its daughters in its place.
  function liftNode(src, path) {
    const n = nodeAt(treeSpans(src), path);
    if (!n || !n.children.length) return { src, chosen: [path] };
    return { src: src.slice(0, n.start) + src.slice(n.children[0].start, n.children[n.children.length - 1].end) + src.slice(n.end), chosen: [] };
  }
  // Take nodes away with all that is under them, and with a mother that would
  // be left with nothing.
  function dropNodes(src, chosen) {
    const roots = treeSpans(src);
    let at = chosen.slice();
    while (at.length && upOf(at[0]) && sistersOf(roots, at[0]).length === at.length) at = [upOf(at[0])];
    const a = nodeAt(roots, at[0]), z = nodeAt(roots, at[at.length - 1]);
    if (!a || !z) return { src, chosen: [] };
    const before = src.slice(0, a.start), after = src.slice(z.end);
    const out = /\s$/.test(before) || !before ? before + after.replace(/^[ \t]+/, '') : before + after;
    return { src: out.trim() ? out : '', chosen: [] };
  }
  // The node the caret stands in: the smallest one that holds it.
  function pathAtCaret(roots, at) {
    let hit = null;
    (function walk(list) { for (const n of list) if (n.start <= at && at <= n.end) { hit = n.path; walk(n.children); return; } })(roots);
    return hit;
  }

  // The labels offered: those the worksheet uses most, filled up with the usual
  // ones, always in one order.
  const LABEL_ORDER = ['S', 'TP', 'IP', 'CP', 'DP', 'NP', 'VP', 'vP', 'AP', 'PP', 'D', 'N', 'V', 'A', 'P', 'C', 'T', 'Neg'];
  const LABEL_USUAL = ['S', 'DP', 'NP', 'VP', 'AP', 'CP'];
  function labelsIn(trees, most) {
    const n = {}, max = most || 8;
    for (const src of trees) (function walk(list) { for (const x of list) { if (x.label && /^\p{L}[\p{L}′']{0,6}$/u.test(x.label)) n[x.label] = (n[x.label] || 0) + 1; walk(x.children); } })(treeSpans(src));
    const used = Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, max);
    for (const l of LABEL_USUAL) if (used.length < 6 && used.indexOf(l) === -1) used.push(l);
    const rank = (l) => { const k = LABEL_ORDER.indexOf(l); return k === -1 ? LABEL_ORDER.length : k; };
    return used.map((l, k) => [l, rank(l), k]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]);
  }

  /* treePicture(src, set, allow) → { roots, nodes }: every node of the text,
     mothers first, as { path, node, name, type, state }. `state` is
       'ok'      it has a meaning, of type `type`
       'moved'   its daughters have meanings, and it has one once a phrase is
                 raised or a type shifted: the place where that is needed
       'stops'   its daughters have meanings and it has none
       'unread'  a word with no entry that can be read
       ''        nothing to say yet
     The types are those of LCFormat.compositionReach, which the red X in the
     app and the editor's messages read too. */
  function treePicture(src, set, allow) {
    const roots = treeSpans(src), nodes = [];
    const none = { reach: {}, failures: [] };
    for (const root of roots) {
      let full = none, plain = none, sol = null;
      try {
        if (set && set.idiom === 'aps') sol = F.solveTree(root, set) || {};
        else if (set) { full = F.compositionReach(root, set, allow); plain = F.compositionReach(root, set, Object.assign({}, allow, { qr: false, shift: {} })); }
      } catch (e) { /* half typed: draw it without types */ }
      const has = (n) => (sol ? !!sol[n.id] : !!(full.reach[n.id] && full.reach[n.id].length));
      (function walk(n) {
        const leaf = isLeaf(n), direct = plain.reach[n.id], any = direct && direct.length ? direct : full.reach[n.id];
        const silent = leaf && set && (set.idiom === 'aps' ? !!F.slLeaf(n, set) : F.treeIndexOf(set, n) !== null || F.isVacuous(set, n));
        let state = '';
        if (!set) state = '';
        else if (leaf && n.word !== undefined) state = has(n) ? 'ok' : silent ? '' : 'unread';
        else if (has(n)) state = sol || (direct && direct.length) || n.children.some((c) => (plain.reach[c.id] || []).length === 0 && has(c)) ? 'ok' : 'moved';
        else if (!leaf && n.closed !== false && (sol ? n.children.every((c) => has(c) || isLeaf(c)) : full.failures.indexOf(n.id) !== -1)) state = 'stops';
        nodes.push({ path: n.path, node: n, name: n.word !== undefined ? n.word : n.label || '', type: !sol && any && any.length ? typeStr(any[0]) : '', state });
        n.children.forEach(walk);
      })(root);
    }
    return { roots, nodes };
  }

  /* Where the nodes go: the words on one line at the foot, in the order of the
     sentence, and each node over its daughters. `sizeOf(p)` gives the width a
     node of the picture needs. → { at: { path: { x, y } }, edges, width, height } */
  function treePlaces(picture, sizeOf, opts) {
    const o = Object.assign({ gap: 12, apart: 26, row: 60, foot: 46 }, opts), by = {}, at = {}, edges = [];
    picture.nodes.forEach((p) => { by[p.path] = sizeOf(p); });
    const high = (n) => (n.children.length ? 1 + Math.max.apply(null, n.children.map(high)) : 0);
    const kidsWide = (n) => n.children.reduce((a, c) => a + wide(c), 0) + o.gap * Math.max(0, n.children.length - 1);
    const wide = (n) => Math.max(by[n.path], kidsWide(n));
    const top = Math.max.apply(null, [0].concat(picture.roots.map(high)));
    let x = 0;
    (function place(list, left, gap) {
      for (const n of list) {
        const W = wide(n), k = n.children;
        place(k, left + (W - kidsWide(n)) / 2, o.gap);
        const half = by[n.path] / 2, mid = k.length ? (at[k[0].path].x + at[k[k.length - 1].path].x) / 2 : left + W / 2;
        at[n.path] = { x: Math.min(Math.max(mid, left + half), left + W - half), y: (top - high(n)) * o.row };
        k.forEach((c) => edges.push([n.path, c.path]));
        left += W + gap;
        x = Math.max(x, left - gap);
      }
    })(picture.roots, 0, o.apart);
    return { at, edges, width: x, height: top * o.row + o.foot };
  }

  // S188: what is wrong with one of the worksheet's own type shifts.
  function ownIssues(set, o, all) {
    const r = readOwn(set, o), out = r.problems.map((p) => ({ kind: p.kind, field: p.field, level: 'error', msg: p.msg }));
    if (r.op && r.op.undeclared.length) out.push({ kind: 'undeclared', field: 'den', level: 'warn', msg: listOf(r.op.undeclared.map(code)) + (r.op.undeclared.length === 1 ? ' is not a declared constant' : ' are not declared constants') + ' of this worksheet. A name that no λ or quantifier binds stays in the meaning.' });
    const name = text(o.name).toLowerCase();
    if (name && (Sh.some((s) => s.name.toLowerCase() === name) || (all || []).some((x) => x.id !== o.id && text(x.name).toLowerCase() === name))) out.push({ kind: 'twice', field: 'name', level: 'warn', msg: 'Another type shift is called ' + text(o.name) + ' too. Students tell them apart by their names.' });
    return out;
  }
  // S187: how many entries a row's words have between them, where students choose
  // among them; 0 otherwise. `offerChoice` marks a word's entries so, or no longer.
  function choiceOf(row, lex) {
    const ws = wordsOf(row), mates = lex.filter((r) => text(r.den) && wordsOf(r).some((x) => ws.indexOf(x) !== -1));
    return text(row.den) && mates.length > 1 && mates.some((r) => r.alternative) ? mates.length : 0;
  }
  const offerChoice = (lex, word, on) => lex.map((r) => (wordsOf(r).indexOf(word) === -1 || !!r.alternative === on ? r : Object.assign({}, r, { alternative: on || undefined })));
  // The entry of the set that a row became.
  const entryOf = (row, set) => { const ws = wordsOf(row), den = text(row.den); return (set && ws.length && den && set.lexList.find((x) => x.src === den && x.words[0] === ws[0])) || null; };
  // What is wrong with a row of the lexicon: { level, msg, fixes? } or null.
  function diagnoseRow(row, i, lex, set) {
    const w = text(row.word).split(',')[0].trim(), den = text(row.den);
    if (!w || row.kind !== undefined) return null;
    if (!den) return row.studentWrites ? { kind: 'nokey', level: 'error', msg: 'Students write this entry, so it needs a denotation to be checked against.' } : null;
    const ws = text(row.word).split(',').map((x) => x.trim()).filter(Boolean);
    const e = set && set.lexList.find((x) => x.src === den && x.words[0] === w);
    if (e && e.err) return { kind: 'unread', level: 'error', msg: 'This denotation cannot be read: ' + String(e.err).replace(/\.$/, '') + '.' };
    // S187: the entries of a word marked as alternatives stand beside each other
    const mates = lex.filter((r) => text(r.den) && wordsOf(r).some((x) => ws.indexOf(x) !== -1)), choice = !!(set && set.idiom !== 'aps' && mates.length > 1 && mates.some((r) => r.alternative));
    if (choice && row.studentWrites) return { kind: 'bothways', level: 'warn', msg: 'Students choose among the entries for ' + code(ws[0]) + ', so this one is given and not left for them to write.' };
    const later = !choice && lex.slice(i + 1).find((r) => (text(r.den) || r.kind !== undefined) && text(r.word).split(',').some((x) => ws.indexOf(x.trim()) !== -1));
    if (later) { const dup = ws.find((x) => text(later.word).split(',').some((y) => y.trim() === x)); return { kind: 'twice', level: 'warn', msg: code(dup) + ' has another entry further down, and that one is used.', fixes: set && set.idiom === 'aps' ? undefined : [{ label: 'Let students choose', choose: dup }] }; }
    if (set && set.idiom !== 'aps' && isUndeclared(e, set) && !text(row.type)) {
      return { kind: 'undeclared', level: 'warn', msg: code(e.term.name) + ' is not a declared constant, so its type is a guess.', fixes: [{ label: 'Make it type e', type: 'e' }] };
    }
    return null;
  }

  /* ---- entries from another worksheet (S186) ------------------------------ */
  // An entry is brought over when it means there what it means here: the letters
  // of its formula need the types they had, and a constant or a variable stays
  // one. What this worksheet does not declare yet comes with the entry; what it
  // declares otherwise stops it, with the reason.

  const wordsOf = (row) => text(row && row.word).split(',').map((w) => w.trim()).filter(Boolean);
  // Every name in a formula, bound or free.
  function namesIn(term) {
    const out = new Set();
    (function walk(x) {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (x.t === 'sym') out.add(x.name);
      if (typeof x.v === 'string') out.add(x.v);
      Object.keys(x).forEach((k) => { if (k !== 'o') walk(x[k]); });
    })(term);
    return Array.from(out);
  }
  const asWritten = (ty) => typeStr(ty).replace(/⟨/g, '<').replace(/⟩/g, '>');
  // a letter of both lists is what was declared last, a variable: p in `a-s : e` and `p q : t`
  const isConst = (set, n) => !!set.constEnv && set.constEnv[n] !== undefined && (set.typeEnv[n] === undefined || typeStr(set.typeEnv[n]) === typeStr(set.constEnv[n]));
  const sameEntry = (a, b) => !!(a && b && a.term && b.term && a.type && b.type && typeStr(a.type) === typeStr(b.type) && E.equivACη(a.term, b.term));
  const declare = (rows, name, type) => {
    const at = rows.findIndex((r) => normType(r.type) === type);
    return at === -1 ? rows.concat([{ letters: name, type }]) : rows.map((r, i) => (i === at ? Object.assign({}, r, { letters: text(r.letters) + ' ' + name }) : r));
  };
  const varRows = (state) => (state.vars && (state.vars.length || state.base) ? state.vars : defaultVars());
  const undeclare = (rows, name) => rows.map((r) => { const ls = F.expandList(text(r.letters)); return ls.indexOf(name) === -1 ? r : Object.assign({}, r, { letters: ls.filter((x) => x !== name).join(' ') }); }).filter((r) => text(r.letters) || r.custom);
  function withNames(state, names) {
    let vars = varRows(state), consts = state.consts || [];
    for (const d of names) {
      if (d.instead) { vars = undeclare(vars, d.name); consts = undeclare(consts, d.name); } if (d.constant) consts = declare(consts, d.name, d.type); else vars = declare(vars, d.name, d.type); }
    return Object.assign({}, state, { vars, consts });
  }

  // The names in the entries and the targets, as far as they can be read.
  function namesUsed(state, set, fits) {
    const used = new Set(), add = (term) => namesIn(term).forEach((n) => used.add(n));
    set.lexList.forEach((e) => { if (e.term && (!fits || e.type)) add(e.term); });
    state.groups.forEach((g) => g.trees.forEach((t) => written(t.targets).forEach((x) => { const r = F.readTarget(set, x); if (r.term) add(r.term); })));
    return used;
  }

  // The rows of letters the editor offers with one press.
  const VAR_PRESETS = [
    { label: 'Events', letters: 'e e\u2032 e\u2033', type: 'v' },
    { label: 'Worlds', letters: 'w w\u2032 w\u2033', type: 's' },
    { label: 'Times', letters: 't t\u2032 t\u2033', type: 'i' },
    { label: 'Propositions ⟨s,t⟩', letters: 'p q', type: '<s,t>' },
    { label: 'Gen. quantifier ⟨⟨e,t⟩,t⟩', letters: 'T U', type: '<<e,t>,t>' },
    { label: 'Quant. det ⟨⟨e,t⟩,⟨⟨e,t⟩,t⟩⟩', letters: 'D', type: '<<e,t>,<<e,t>,t>>' },
  ];

  /* S220: the worksheet's variables with letters of a further type, a letter having
     one type. One that is declared otherwise and stands in no entry and no target
     changes its type, and one that is in use stays: the new type has it with a prime. */
  function addLetters(state, letters, type) {
    const set = worksheetSet(Object.assign({}, state, { groups: [] })), used = set ? namesUsed(state, set, true) : new Set();
    const held = (n) => F.expandList(varRows(state).map((r) => text(r.letters)).join(' ')).indexOf(n) !== -1 || used.has(n);
    return F.expandList(letters).reduce((s, name) => {
      let n = name;
      if (used.has(n)) do n += '\u2032'; while (held(n));
      return withNames(s, [{ name: n, type: normType(type), instead: varRows(s).some((r) => F.expandList(text(r.letters)).indexOf(n) !== -1) }]);
    }, state).vars;
  }

  // The words of the worksheet's trees that have no entry yet, in order.
  function wordsWanted(state, set) {
    const out = [];
    if (!set) return out;
    for (const g of state.groups) for (const t of g.trees) {
      if (!text(t.tree) || checkBrackets(t.tree)) continue;
      const w = checkWords(F.parseTree(text(t.tree)), set);
      for (const u of w.unknown.concat(w.noden)) if (out.indexOf(u.word) === -1) out.push(u.word);
    }
    return out;
  }

  // A constant for a name whose own letter is taken: frodo ↝ fr, fro, … frodo.
  function freeConstant(word, taken) {
    const w = String(word).toLowerCase().replace(/[^a-z]/g, '');
    for (let n = 2; n <= w.length; n++) if (!taken(w.slice(0, n))) return w.slice(0, n);
    return null;
  }

  // A formula with its bound variables renamed, { was: is }.
  function rebound(term, by) {
    if (!term || typeof term !== 'object') return term;
    if (Array.isArray(term)) return term.map((x) => rebound(x, by));
    if (term.t === 'sym') return by[term.name] ? Object.assign({}, term, { name: by[term.name] }) : term;
    const out = {};
    Object.keys(term).forEach((k) => { out[k] = k === 'v' && typeof term.v === 'string' ? by[term.v] || term.v : rebound(term[k], by); });
    return out;
  }

  /* entriesOffered(state, from) → { rows } or { error }. `from` is the state of
     the other worksheet (openWorksheet). A row is
       { at, words, den, term, type, status, note, wanted, names, renamed }
     `status` is
       'new'      this worksheet has none of these words
       'differs'  it has another entry for one of them, which this one replaces
       'here'     it has the entry already
       'stopped'  it cannot come over, for the reason in `note`
     `wanted` is true when a tree here has one of the words and no entry for it. */
  function entriesOffered(state, from) {
    const set = worksheetSet(Object.assign({}, state, { groups: [] })), there = worksheetSet(Object.assign({}, from, { groups: [] }));
    if (!set || !there) return { error: 'The worksheet could not be read.' };
    if (idiomOf(state) !== idiomOf(from)) return { error: idiomOf(from) ? 'This worksheet is composed by the rules of A Course in Semantics, and its entries go only into others of that kind.' : 'The worksheet being edited is composed by the rules of A Course in Semantics, and takes entries only from others of that kind.' };
    const want = wordsWanted(state, set), sl = idiomOf(state) === 'aps', used = namesUsed(state, set);
    // in the other worksheet, the entries each name stands in
    const uses = {};
    there.lexList.forEach((e) => namesIn(e.term).forEach((n) => { uses[n] = (uses[n] || 0) + 1; }));
    const given = {};
    const rows = [];
    const hereOf = (w) => (set.lexAlts && set.lexAlts[w]) || (set.lex[w] ? [set.lex[w]] : []);
    from.lex.forEach((row, at) => {
      const words = wordsOf(row);
      if (!words.length || !text(row.den) && row.kind === undefined) return;
      const e = row.kind !== undefined ? there.lex[words[0]] : entryOf(row, there), out = { at, words, den: text(row.den), type: e && e.type ? e.type : null, status: 'new', note: '', names: [], wanted: false };
      rows.push(out);
      const stop = (note) => { out.status = 'stopped'; out.note = note; };
      if (row.kind !== undefined) {
        const same = words.filter((w) => state.lex.some((r) => r.kind === row.kind && wordsOf(r).indexOf(w) !== -1)), other = words.filter((w) => same.indexOf(w) === -1 && set.lex[w]);
        out.words = words.filter((w) => same.indexOf(w) === -1);
        if (!out.words.length) { out.words = words; out.status = 'here'; } else if (other.length) { out.status = 'differs'; out.note = 'Replaces the entry for ' + listOf(other.map(code)) + '.'; }
        out.wanted = out.status !== 'here' && out.words.some((w) => want.indexOf(w) !== -1);
        return;
      }
      if (!e || !e.term || !e.type) { stop('The entry cannot be read in its own worksheet.'); return; }

      // the names it needs
      let term = e.term;
      out.term = term;
      const bare = term.t === 'sym' ? term.name : null;
      if (bare && !sl && isConst(there, bare) && uses[bare] === 1 && !words.some((w) => hereOf(w).some((x) => sameEntry(x, e)))) {
        const type = asWritten(e.type), held = set.lexList.find((x) => x.term && x.term.t === 'sym' && x.term.name === bare && !x.words.some((w) => words.indexOf(w) !== -1));
        const clash = set.typeEnv[bare] !== undefined && (typeStr(set.typeEnv[bare]) !== typeStr(e.type) || !isConst(set, bare));
        if (held || clash) {
          const name = freeConstant(words[0], (n) => set.typeEnv[n] !== undefined || used.has(n) || given[n] || there.typeEnv[n] !== undefined || uses[n]);
          if (name) {
            given[name] = true;
            term = { t: 'sym', name }; out.den = name; out.renamed = { from: bare, to: name }; out.names.push({ name, type, constant: true });
            out.note = 'Comes in as ' + code(name) + ', since ' + code(bare) + ' is ' + (held ? 'the constant of ' + code(held.words[0]) : 'declared otherwise') + ' here.';
          }
        }
      }
      const by = {}, names = namesIn(term), free = new Set(E.freeVars(term));
      if (!out.renamed) for (const n of names) {
        const was = there.typeEnv[n], now = set.typeEnv[n];
        if (was === undefined) continue;
        const constant = isConst(there, n), type = asWritten(was);
        if (now === undefined) { out.names.push({ name: n, type, constant }); continue; }
        if (typeStr(now) === typeStr(was) && (isConst(set, n) === constant || !free.has(n))) continue;      // a binder makes its letter a variable
        // a letter declared here and used nowhere, as a new worksheet's are, is
        // declared again; a bound variable takes another letter of its type
        if (!used.has(n)) { out.names.push({ name: n, type, constant, instead: true }); continue; }
        if (!free.has(n) && !sl) {
          const other = Object.keys(set.typeEnv).find((x) => !isConst(set, x) && typeStr(set.typeEnv[x]) === typeStr(was) && names.indexOf(x) === -1 && Object.keys(by).every((k) => by[k] !== x)
            && (used.has(x) || !uses[x] || typeStr(there.typeEnv[x] || was) === typeStr(was)));   // or another entry may declare it again
          if (other) { by[n] = other; continue; }
        }
        const kind = (c) => (c ? 'a constant' : 'a variable');
        stop(typeStr(now) !== typeStr(was) ? code(n) + ' has type ' + code(typeStr(was)) + ' there and type ' + code(typeStr(now)) + ' here.' : code(n) + ' is ' + kind(constant) + ' there and ' + kind(!constant) + ' here.');
        return;
      }
      if (Object.keys(by).length) { term = rebound(term, by); out.den = printMeaning(set, term); out.note = 'Written here with ' + listOf(Object.keys(by).map((k) => code(by[k]) + ' for ' + code(k))) + '.'; }

      // read here, it has to be the same entry
      const base = withNames(state, out.names), alone = (den) => { const s = worksheetSet(Object.assign({}, base, { groups: [], lex: [{ word: words[0], den }] })); return s && s.lex[words[0]]; };
      const wanted = { term, type: e.type };
      if (!sameEntry(alone(out.den), wanted)) {
        const printed = printMeaning(set, term);
        if (sameEntry(alone(printed), wanted)) out.den = printed;
        else { stop('It would not have the same meaning in this worksheet.'); return; }
      }
      // and what it declares may not change an entry that is here
      if (out.names.some((d) => used.has(d.name) || d.instead)) {
        const after = worksheetSet(Object.assign({}, base, { groups: [] }));
        const moved = after && set.lexList.find((x, i) => x.term && !sameEntry(x, after.lexList[i]));
        if (moved) { stop('It declares ' + listOf(out.names.map((d) => code(d.name))) + ', which would change the entry for ' + code(moved.words[0]) + '.'); return; }
      }

      out.term = term;
      const here = words.filter((w) => hereOf(w).some((x) => sameEntry(x, wanted)));
      // one of several entries stands beside those here that are such themselves (S187)
      const beside = (w) => row.alternative && !!(set.lexAlts && set.lexAlts[w]), other = words.filter((w) => here.indexOf(w) === -1 && !beside(w) && hereOf(w).some((x) => text(x.src)));
      if (here.length === words.length) { out.status = 'here'; out.names = []; out.note = ''; return; }
      out.words = words.filter((w) => here.indexOf(w) === -1);
      if (other.length) { out.status = 'differs'; out.note = 'Replaces the entry for ' + listOf(other.map(code)) + '.' + (out.note ? ' ' + out.note : ''); }
      out.wanted = out.words.some((w) => want.indexOf(w) !== -1);
    });
    return { rows };
  }

  // The state with the rows of `entriesOffered` numbered in `picked` (their `at`)
  // taken in. A word that had an entry loses it to the one that comes.
  function takeEntries(state, from, offered, picked) {
    const rows = offered.filter((r) => picked.indexOf(r.at) !== -1 && (r.status === 'new' || r.status === 'differs'));
    if (!rows.length) return state;
    const names = [];
    rows.forEach((r) => r.names.forEach((d) => { if (!names.some((x) => x.name === d.name)) names.push(d); }));
    const next = withNames(state, names), coming = new Set(rows.reduce((a, r) => a.concat(r.words), []));
    const among = new Set(rows.filter((r) => from.lex[r.at].alternative).reduce((a, r) => a.concat(r.words), []));
    const kept = state.lex.map((l) => { const ws = wordsOf(l), stay = ws.filter((w) => !coming.has(w) || (l.alternative && text(l.den) && among.has(w))); return stay.length === ws.length ? l : stay.length ? Object.assign({}, l, { word: stay.join(',') }) : null; })
      .filter((l) => l && (text(l.word) || text(l.den)));
    next.lex = kept.concat(rows.map((r) => {
      const l = from.lex[r.at], src = l.src ? without(l.src, ['studentWrites', 'type']) : undefined;
      return clean({ word: r.words.join(','), den: r.den, kind: l.kind, alternative: l.alternative, src });
    }));
    return next;
  }

  /* ---- the whole worksheet checked (S186) --------------------------------- */
  // Everything the editor says beside the entries and the trees, in one list,
  // with what belongs to no single place. An item is an issue of diagnoseTree's
  // form with `at`: { title } | { row: i } | { group: i } | { tree: [i, k] } |
  // { notes }. `checkSteps` gives the work in pieces, so that a page can draw
  // between them; `checkWorksheet` does them all.
  function checkSteps(state, opts) {
    const o = opts || {}, set = worksheetSet(Object.assign({}, state, { groups: [] })), allow = set ? allowedOn(set) : {};
    const put = (at, list) => list.filter(Boolean).map((x) => Object.assign({}, x, { at }));
    const steps = [];
    steps.push(() => {
      const out = [];
      if (!set) return put({ title: true }, [{ kind: 'unread', level: 'error', msg: 'The worksheet could not be read.' }]);
      if (!text(state.title)) out.push(...put({ title: true }, [{ kind: 'notitle', level: 'warn', msg: 'The worksheet has no title. Students see “Custom Exercise”.' }]));
      // S219: a letter with two types is read by the order of the file's keys, which a hosted copy does not keep
      const dom = writeWorksheet(state).domain || {};
      for (const d of F.twiceDeclared(dom.variables).concat(F.twiceDeclared(dom.constants))) out.push(...put({ title: true }, [{ kind: 'twotypes', level: 'error', msg: 'The letter ' + code(d.sym) + ' is declared at two types, ' + code(d.types[0]) + ' and ' + code(d.types[1]) + '. Give it one type, or the server refuses the worksheet.' }]));
      state.lex.forEach((row, i) => {
        if (text(row.den) && !text(row.word)) out.push(...put({ row: i }, [{ kind: 'noword', level: 'warn', msg: 'An entry has no word, so the worksheet leaves it out: ' + code(text(row.den)) + '.' }]));
        else out.push(...put({ row: i }, [diagnoseRow(row, i, state.lex, set)]));
      });
      (state.own || []).forEach((o, i) => { if (!idiomOf(state)) out.push(...put({ shift: i }, ownIssues(set, o, state.own))); });
      if (!state.groups.some((g) => g.trees.some((t) => text(t.tree)))) out.push(...put({ group: 0 }, [{ kind: 'noexercise', level: 'error', msg: 'The worksheet has no derivation with a tree, so there is nothing for students to do.' }]));
      return out;
    });
    state.groups.forEach((g, i) => {
      const any = g.trees.some((t) => text(t.tree));
      if (!any && state.groups.some((x) => x.trees.some((t) => text(t.tree)))) steps.push(() => put({ group: i }, [{ kind: 'empty', level: 'warn', msg: 'This exercise has no derivation with a tree. Students see its title with nothing under it.' }]));
      g.trees.forEach((t, k) => {
        if (!text(t.tree)) { if (text(t.instructions) && any) steps.push(() => put({ tree: [i, k] }, [{ kind: 'notree', level: 'warn', msg: 'This derivation has no tree, so the worksheet leaves it out.' }])); return; }
        steps.push(() => put({ tree: [i, k] }, checkDerivation(t, set, allow, state.lex, o)));
      });
    });
    return steps;
  }
  function checkDerivation(t, set, allow, lex, o) {
    if (!set) return [];
    let look; try { look = diagnoseTree(t.tree, set, allow, { composes: t.composes, targets: t.targets, lex }); } catch (e) { return [{ kind: 'read', level: 'error', msg: 'The tree could not be read: ' + e.message }]; }
    const marked = t.composes === false, out = look.issues.filter((x) => x.level !== 'info');
    const targets = written(t.targets), many = targets.length > 1;
    if (t.section && o.sections && o.sections.indexOf(t.section) === -1) out.push({ kind: 'nosection', level: 'warn', msg: 'It is linked to § ' + t.section + ' of the notes, and the notes have no such section.' });
    if (marked || look.stops || out.some((x) => x.level === 'error') || !targets.length) return out;
    try {
      const found = meaningsOf(t.tree, set, allow, { targets, budget: o.budget });
      checkTargets(targets, set, found, t.targetsMode).forEach((c) => { if (c.issue && c.issue.level !== 'info') out.push(Object.assign({}, c.issue, many ? { msg: (c.label ? '“' + c.label + '”: ' : code(c.formula) + ': ') + c.issue.msg } : {})); });
      if (many && t.targetsMode !== 'any' && t.targetsRoutes === 'both' && set.idiom !== 'aps') out.push(...routeIssues(t.tree, set, allow, targets, { targets, budget: o.budget }).filter((x) => x.level !== 'info'));
    } catch (e) { /* the tree's own messages stand */ }
    return out;
  }
  const checkWorksheet = (state, opts) => checkSteps(state, opts).reduce((a, step) => a.concat(step()), []);

  /* ---- Assign & share (S115) ---------------------------------------------- */
  // The worksheets of a hosted version, as rows. A row is the version's own copy
  // of the worksheet, which its instructor may have edited: the library's
  // worksheet of the same key is another one, and never stands in for it.
  const sheetsIn = (bundle) => ((bundle && (bundle.worksheets || bundle.exercises)) || []).filter((w) => w && w.key);
  // S116: the editor's history with a worksheet's key in every step of that
  // worksheet. An undo step without it would save the worksheet a second time.
  // `doc` tells the worksheets in one history apart.
  function keyed(history, doc, editKey) {
    const put = (n) => (n.doc === doc ? { ...n, editKey } : n);
    return { ...history, now: put(history.now), past: history.past.map(put), future: history.future.map(put) };
  }
  // S124: a worksheet's content as one string, whatever the order of its fields,
  // to tell whether the copy on the server is still the one that was opened
  // S223: why the server did not take a version, in words. Its own for a limit are none.
  function saveRefusal(status, j) {
    if (status === 429) return 'Many versions are being saved from this network at once. Wait ten minutes and try again.';
    return (j && (j.error || j.message)) || ('Request failed (' + status + ').');
  }
  function contentStamp(w) {
    if (!w) return null;
    let c = w.content;
    if (c === undefined && typeof w.text === 'string') { try { c = JSON.parse(w.text); } catch (e) { return w.text; } }
    const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x);
    return JSON.stringify(sorted(c));
  }
  function assignedRows(bundle) {
    return sheetsIn(bundle).map((w) => ({ key: w.key, title: w.title || w.key, text: typeof w.text === 'string' ? w.text : JSON.stringify(w.content) }));
  }
  // The bundle to save. `current` is the version's bundle on the server now,
  // `loaded` the one the page was drawn from and `rows` the selection, in order.
  // A worksheet the version has is kept entry and all, one added elsewhere since
  // the page was drawn stays, one taken out elsewhere stays out (S124), and
  // whatever else the bundle holds is kept.
  function assignedBundle(current, loaded, rows, title) {
    const now = sheetsIn(current), before = sheetsIn(loaded), at = (list, key) => list.find((w) => w.key === key);
    const gone = (key) => now.length > 0 && at(before, key) && !at(now, key);
    const worksheets = rows.filter((r) => !gone(r.key)).map((r) => at(now, r.key) || at(before, r.key) || { key: r.key, title: r.title, text: r.text })
      .concat(now.filter((w) => !at(before, w.key) && !rows.some((r) => r.key === w.key)));
    const { exercises: _old, ...rest } = current || {};
    const covers = (c, k) => k === c.prefix || k.indexOf(c.prefix + '.') === 0 || k.indexOf(c.prefix + '-') === 0;
    const chapters = (Array.isArray(rest.chapters) ? rest.chapters : []).filter((c) => c && c.prefix && worksheets.some((w) => covers(c, w.key)));
    return { ...rest, compose_bundle: 1, title: rest.title || title, chapters, worksheets };
  }

  window.ComposeAuthoring = {
    saveRefusal, STD_E_CONSTS, defaultVars, normType, typeValid, genId, emptyTree, emptyGroup, emptyState, starterText, copyText, toLink, fromLink, moveTree, wordsIn, allOps, SL_COMP_KEYS,
    openWorksheet, writeWorksheet, generateJSON, worksheetSet, placeIn, allowedOn, opsOf, idiomOf, hasBuiltInRules, hasContent, signature,
    meaningsOf, printMeaning, scopeName, writeTarget, checkTargets, routesMissing, routeIssues, checkBrackets, diagnoseTree, diagnoseRow, nearestWord, replaceWord,
    treeSpans, treePicture, treePlaces, pathAtCaret, chooseNode, joinNodes, renameNode, liftNode, dropNodes, labelsIn,
    assignedRows, assignedBundle, contentStamp, keyed,
    emptyOwn, readOwn, ownTried, ownIssues,
    pickNames, choiceOf, offerChoice, entryOf,
    VAR_PRESETS, addLetters, entriesOffered, takeEntries, wordsWanted, checkSteps, checkWorksheet,
  };
})();
