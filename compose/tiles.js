/* ===========================================================================
   COMPOSE — answer tiles (S92, reworked S93).

   A step that asks for a result (the β-reduced term, the modified predicate,
   the abstraction, an aps translation written out) can show tiles under the
   answer field: the pieces of the unreduced term and of the result. A tile is
   tapped (or clicked) to insert it at the cursor, or dragged to a place in the
   field; the field stays an ordinary text field, so typing works throughout.
   A predicate tile brings its brackets and leaves the cursor between them,
   and a binder tile brings its dot, so brackets and dots are never placed by
   hand; ⇥ steps out past the next closing bracket. On by default on a phone,
   where the field then keeps the phone keyboard down until it is asked for.

   Pure functions over the engine's printed form, tested without a browser in
   test/a11y.mjs, section C:
     tokens(s)                the printed term in pieces: a binder with its
                              variable (λx), a name, a symbol, a bracket
     names(terms, E)          where the notation prints a name differently from
                              the name the parser reads (hk prints the
                              evaluation world w0 as w): printed → name
     palette(sources, more, names)
                              the tiles for a step, once each, in the order
                              binders, predicates, names, symbols, brackets:
                              { key, kind, face, insert, caret, spoken }
     insert(value, s, e, tile)  the field after a tile goes in at the selection
                              s..e: { value, caret }; a space is added only
                              where two names would run together
     stepOut(value, s)        the cursor past the next closing bracket
     deleteBack(value, s, e)  ⌫ by pieces: after a closing bracket it steps
                              inside; then a name, a symbol, a binder with its
                              dot, and an emptied predicate with its brackets
     plan(printed, palette)   the taps that build `printed` from its palette
                              (for the test): tile keys, and 'out' for ⇥
     speak(token)             a piece's spoken name
   =========================================================================== */
(function () {
  const BINDERS = { 'λ': 'lambda', '∀': 'for all', '∃': 'exists', 'ι': 'iota' };
  const NAME = /^[A-Za-z][A-Za-z0-9_'‘’′]*/;
  const WORD_END = /[A-Za-z0-9_'‘’′]$/;
  const WORD_START = /^[A-Za-z0-9_]/;
  const SYMBOLS = {
    '∧': 'and', '∨': 'or', '¬': 'not', '→': 'implies', '↔': 'if and only if',
    '=': 'equals', '≠': 'not equal', '<': 'less than', '>': 'greater than',
    '≤': 'part of', '⊆': 'subset of', '⊕': 'join', '⊓': 'meet', '∗': 'star',
    '∂': 'presupposing', '⊤': 'true', '⊥': 'false', '&': 'and',
    '(': 'open bracket', ')': 'close bracket', '[': 'open square bracket',
    ']': 'close square bracket', ',': 'comma', '.': 'dot', ':': 'colon',
  };
  const BINARY = '∧∨→↔=≠<>≤⊆⊕⊓&';

  function tokens(s) {
    const out = [];
    const chars = Array.from(String(s || ''));
    let i = 0;
    const rest = () => chars.slice(i).join('');
    while (i < chars.length) {
      const ch = chars[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (BINDERS[ch]) {
        const m = chars.slice(i + 1).join('').match(NAME);
        if (m) { out.push(ch + m[0]); i += 1 + Array.from(m[0]).length; continue; }
        out.push(ch); i++; continue;
      }
      const name = rest().match(NAME);
      if (name) { out.push(name[0]); i += Array.from(name[0]).length; continue; }
      const num = rest().match(/^[0-9]+/);
      if (num) { out.push(num[0]); i += num[0].length; continue; }
      out.push(ch); i++;
    }
    return out;
  }
  const isBinder = (t) => !!BINDERS[Array.from(t)[0]] && Array.from(t).length > 1;
  const isName = (t) => /^[A-Za-z0-9]/.test(t);

  function names(terms, E) {
    const out = {};
    const seen = new Set();
    (function walk(x) {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (x.t === 'sym' && typeof x.name === 'string') seen.add(x.name);
      if (typeof x.v === 'string') seen.add(x.v);
      for (const k in x) if (x[k] && typeof x[k] === 'object') walk(x[k]);
    })(terms);
    seen.forEach((n) => {
      let printed = n;
      try { printed = E.toStr({ t: 'sym', name: n }); } catch (e) { printed = n; }
      if (printed === n || seen.has(printed)) return;
      // only where the printed name reads back as some other name: the aps
      // quantifier symbols print as No, The and read back as themselves
      let r = null;
      try { r = E.tryParse(printed); } catch (e) { r = null; }
      if (r && r.ok && r.ast && r.ast.t === 'sym' && r.ast.name !== n) out[printed] = n;
    });
    return out;
  }
  const valueOf = (t, map) => (map && map[t]) || t;

  function sayName(n) {
    const S = typeof window !== 'undefined' && window.LCSpeech;
    return S && S.sayName ? S.sayName(n) : String(n);
  }
  function speak(t) {
    const first = Array.from(t)[0];
    if (BINDERS[first]) return t.length > 1 ? BINDERS[first] + ' ' + sayName(t.slice(first.length)) : BINDERS[first];
    if (SYMBOLS[t]) return SYMBOLS[t];
    return sayName(t);
  }

  function palette(sources, more, map) {
    const found = new Map();
    let n = 0;
    const add = (key, tile) => { if (!found.has(key)) found.set(key, Object.assign({ key, order: n++ }, tile)); };
    (sources || []).concat(more || []).forEach((s) => {
      const t = tokens(s);
      t.forEach((tok, i) => {
        const prev = t[i - 1], next = t[i + 1];
        if (isBinder(tok)) {
          // a binder brings what follows it in the printed term: a dot, or in
          // the aps notation the colon of [∃x: …]
          const first = Array.from(tok)[0], v = tok.slice(first.length);
          const after = next === ':' ? ': ' : '.';
          add('b:' + tok, { kind: 'binder', face: tok + (after === '.' ? '' : ':'), insert: first + valueOf(v, map) + after, spoken: speak(tok) });
        } else if (isName(tok)) {
          if (next === '(') add('f:' + tok, { kind: 'functor', face: tok, insert: valueOf(tok, map) + '()', caret: -1, spoken: speak(tok) + ', with brackets' });
          else add('n:' + tok, { kind: 'name', face: tok, insert: valueOf(tok, map), spoken: speak(tok) });
        } else if (tok === '(') {
          if (!(prev && isName(prev))) add('g:()', { kind: 'group', face: '( )', insert: '()', caret: -1, spoken: 'brackets' });
        } else if (tok === '[') {
          add('g:[]', { kind: 'group', face: '[ ]', insert: '[]', caret: -1, spoken: 'square brackets' });
        } else if (tok === ')' || tok === ']') {
          // brought by their predicate or pair
        } else if ((tok === '.' || tok === ':') && prev && isBinder(prev)) {
          // brought by its binder
        } else {
          const ins = tok === ',' ? ', ' : tok === ':' ? ': ' : BINARY.indexOf(tok) > -1 ? ' ' + tok + ' ' : tok;
          add('o:' + tok, { kind: 'symbol', face: tok, insert: ins, spoken: speak(tok) });
        }
      });
    });
    const rank = { binder: 0, functor: 1, name: 2, symbol: 3, group: 4 };
    return Array.from(found.values()).sort((a, b) => (rank[a.kind] - rank[b.kind]) || (a.order - b.order));
  }

  function insert(value, s, e, tile) {
    value = String(value || '');
    if (s == null) s = value.length;
    if (e == null) e = s;
    let before = value.slice(0, s), after = value.slice(e);
    let ins = tile.insert;
    let caret = ins.length + (tile.caret || 0);
    if (/ $/.test(before) && /^ /.test(ins)) { ins = ins.slice(1); caret--; }
    if (WORD_END.test(before) && WORD_START.test(ins)) { ins = ' ' + ins; caret++; }
    if (WORD_END.test(ins) && !tile.caret && WORD_START.test(after)) ins += ' ';
    if (/ $/.test(ins) && /^ /.test(after)) after = after.slice(1);
    return { value: before + ins + after, caret: before.length + caret };
  }

  function stepOut(value, s) {
    const rest = String(value || '').slice(s);
    const m = rest.search(/[)\]]/);
    return m < 0 ? String(value || '').length : s + m + 1;
  }

  function deleteBack(value, s, e) {
    value = String(value || '');
    if (s == null) s = value.length;
    if (e == null) e = s;
    if (e > s) return { value: value.slice(0, s) + value.slice(e), caret: s };
    if (s === 0) return { value, caret: 0 };
    const before = value.slice(0, s), after = value.slice(s);
    let m;
    // a closing bracket belongs to its predicate or pair: step inside it
    if (/[)\]]$/.test(before)) return { value, caret: s - 1 };
    if ((m = before.match(/[A-Za-z][A-Za-z0-9_'‘’′]*\($/)) && /^\)/.test(after)) return { value: before.slice(0, -m[0].length) + after.slice(1), caret: s - m[0].length };
    if (/[(\[]$/.test(before) && /^[)\]]/.test(after)) return { value: before.slice(0, -1) + after.slice(1), caret: s - 1 };
    if ((m = before.match(/[λ∀∃ι][A-Za-z][A-Za-z0-9_'‘’′]*(\.|: )$/))) return { value: before.slice(0, -m[0].length) + after, caret: s - m[0].length };
    if ((m = before.match(/ ?[∧∨→↔=≠<>≤⊆⊕⊓&] $/)) || (m = before.match(/[,:] $/))) return { value: before.slice(0, -m[0].length) + after, caret: s - m[0].length };
    if ((m = before.match(/[A-Za-z][A-Za-z0-9_'‘’′]*$/))) return { value: before.slice(0, -m[0].length) + after, caret: s - m[0].length };
    const chars = Array.from(before);
    const last = chars.pop();
    return { value: chars.join('') + after, caret: s - last.length };
  }

  function plan(printed, pal) {
    const t = tokens(printed);
    const by = {};
    pal.forEach((p) => { by[p.key] = p; });
    const out = [];
    for (let i = 0; i < t.length; i++) {
      const tok = t[i], prev = t[i - 1], next = t[i + 1];
      if (isBinder(tok)) { out.push('b:' + tok); if (next === '.' || next === ':') i++; }
      else if (isName(tok)) {
        if (next === '(') { out.push('f:' + tok); i++; }
        else out.push('n:' + tok);
      }
      else if (tok === '(') out.push('g:()');
      else if (tok === '[') out.push('g:[]');
      else if (tok === ')' || tok === ']') out.push('out');
      else out.push('o:' + tok);
    }
    const missing = out.filter((k) => k !== 'out' && !by[k]);
    return { steps: out, missing };
  }

  function build(steps, pal) {
    const by = {};
    pal.forEach((p) => { by[p.key] = p; });
    let value = '', caret = 0;
    for (const k of steps) {
      if (k === 'out') { caret = stepOut(value, caret); continue; }
      const r = insert(value, caret, caret, by[k]);
      value = r.value; caret = r.caret;
    }
    return value;
  }

  const API = { tokens, names, palette, insert, stepOut, deleteBack, plan, build, speak };
  if (typeof window !== 'undefined') window.LCTiles = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
