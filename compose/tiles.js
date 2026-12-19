/* ===========================================================================
   COMPOSE — tiles for building an answer on a phone (S92).

   On a phone the step that asks for the β-reduced result (or the modified
   predicate, the abstraction, a written-out translation) offers tiles in
   place of the keyboard: the pieces of the unreduced term and of the result,
   each once, to be tapped in order. The phone keyboard then never covers the
   tree, and no symbol has to be found on it. Typing stays available.

   Pure functions over the engine's printed form, so they can be tested
   without a browser (test/a11y.mjs, section C):
     tokens(s)               the printed term cut into tiles: a binder with its
                             variable (λx, ∀y), a name, a symbol, a bracket
     tileSet(sources, more)  the tiles to offer: every token of the sources and
                             of `more` (the result), once each, ordered binders,
                             names, variables, symbols, brackets
     names(terms, E)         where the notation prints a name differently from
                             the name the parser reads (H&K's evaluation world
                             w0 is printed w), the printed form mapped to the
                             name, so a tile can show one and mean the other
     join(tiles, names)      the tiles as text the parser reads, with a space
                             only where two names would otherwise run together
     speak(tile)             a tile's spoken name for its aria-label
   =========================================================================== */
(function () {
  const BINDERS = { 'λ': 'lambda', '∀': 'for all', '∃': 'exists', 'ι': 'iota' };
  const NAME = /^[A-Za-z][A-Za-z0-9_'‘’′]*/;
  const SYMBOLS = {
    '∧': 'and', '∨': 'or', '¬': 'not', '→': 'implies', '↔': 'if and only if',
    '=': 'equals', '≠': 'not equal', '<': 'less than', '>': 'greater than',
    '≤': 'part of', '⊆': 'subset of', '⊕': 'join', '⊓': 'meet', '∗': 'star',
    '∂': 'presupposing', '⊤': 'true', '⊥': 'false', '&': 'and',
    '(': 'open bracket', ')': 'close bracket', '[': 'open square bracket',
    ']': 'close square bracket', ',': 'comma', '.': 'dot', ':': 'colon',
  };
  const PUNCT = '()[].,:';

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

  function kind(t) {
    if (BINDERS[Array.from(t)[0]]) return 0;
    if (/^[A-Za-z]/.test(t)) return /^[A-Za-z][0-9'‘’′]*$/.test(t) ? 2 : 1;
    if (/^[0-9]/.test(t)) return 2;
    if (PUNCT.indexOf(t) > -1) return 4;
    return 3;
  }

  function tileSet(sources, more) {
    const seen = new Map();
    const add = (s) => tokens(s).forEach((t) => { if (!seen.has(t)) seen.set(t, seen.size); });
    (sources || []).forEach(add);
    (more || []).forEach(add);
    ['(', ')'].forEach((t) => { if (!seen.has(t)) seen.set(t, seen.size); });
    // brackets keep their pairs together, in a fixed order
    const rank = (t) => (kind(t) === 4 ? PUNCT.indexOf(t) : seen.get(t));
    return Array.from(seen.keys()).sort((a, b) => (kind(a) - kind(b)) || (rank(a) - rank(b)));
  }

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
      // only where the printed name reads back as some other name: the
      // aps quantifier symbols print as No, The and read back as themselves
      let r = null;
      try { r = E.tryParse(printed); } catch (e) { r = null; }
      if (r && r.ok && r.ast && r.ast.t === 'sym' && r.ast.name !== n) out[printed] = n;
    });
    return out;
  }

  function value(t, map) {
    if (!map) return t;
    const first = Array.from(t)[0];
    if (BINDERS[first] && t.length > first.length) {
      const v = t.slice(first.length);
      return first + (map[v] || v);
    }
    return map[t] || t;
  }

  function join(tiles, map) {
    let out = '';
    for (const tile of tiles || []) {
      const t = value(tile, map);
      if (out && /[A-Za-z0-9_'‘’′]$/.test(out) && /^[A-Za-z0-9_]/.test(t)) out += ' ';
      out += t;
    }
    return out;
  }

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

  const API = { tokens, tileSet, names, join, speak };
  if (typeof window !== 'undefined') window.LCTiles = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
