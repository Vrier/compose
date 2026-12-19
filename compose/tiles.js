/* ===========================================================================
   COMPOSE — answer tiles (S92, reworked S93; pieces of the formula, S95).

   A step that asks for a result (the β-reduced term, the modified predicate,
   the abstraction, an aps translation written out) can make the formula it
   starts from selectable: the unreduced term, the two sisters, the sentence
   to abstract over, the daughters. A tap selects a piece of it, the next tap
   on the selection widens it to the part of the formula around it, and the
   piece is dragged into the answer field or put in at the cursor. Only the
   formula on screen offers pieces; what the result adds (the conjunction of
   Predicate Modification, a new binder) is typed. A predicate on its own
   comes with its brackets and leaves the cursor between them, and a binder
   with its dot; ⇥ steps out past the next closing bracket. On by default on
   a phone, where the field then keeps the phone keyboard down until it is
   asked for.

   Pure functions over the engine's printed form, tested without a browser in
   test/a11y.mjs, section C:
     tokens(s), tokensAt(s)   the printed term in pieces (a binder with its
                              variable, a name, a symbol, a bracket), the
                              second with character offsets { text, s, e }
     names(terms, E)          where the notation prints a name differently from
                              the name the parser reads (hk prints the
                              evaluation world w0 as w): printed → name
     model(term, E, names)    the formula as printed, its tokens, and the spans
                              a selection can take: every sub-term that prints
                              in one stretch, and every bracketed group that
                              is not an argument list { text, toks, spans }
     pieceAt(M, i)            the piece a tap on token i selects: a binder with
                              its dot or colon, a predicate with its brackets,
                              a name, an operator, or else the smallest span
                              around the token
     grow(M, a, b)            the smallest span strictly around a..b, or null
     cover(M, a, b, c, d)     the smallest span around both a..b and c..d
     pieceOf(M, a, b)         the piece for the selection a..b:
                              { a, b, kind, insert, caret, spoken }
     insert(value, s, e, piece)  the field after a piece goes in at the
                              selection s..e: { value, caret }; a space is added
                              only where two names would run together
     stepOut(value, s)        the cursor past the next closing bracket
     deleteBack(value, s, e)  ⌫ by pieces: after a closing bracket it steps
                              inside; then a name, a symbol, a binder with its
                              dot, and an emptied predicate with its brackets
     speak(token)             a token's spoken name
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

  function tokensAt(s) {
    const out = [];
    const str = String(s || '');
    let i = 0;
    const push = (text) => { out.push({ text, s: i, e: i + text.length }); i += text.length; };
    while (i < str.length) {
      const ch = String.fromCodePoint(str.codePointAt(i));
      if (/\s/.test(ch)) { i += ch.length; continue; }
      const rest = str.slice(i);
      if (BINDERS[ch]) {
        const m = rest.slice(ch.length).match(NAME);
        push(m ? ch + m[0] : ch);
        continue;
      }
      const name = rest.match(NAME);
      if (name) { push(name[0]); continue; }
      const num = rest.match(/^[0-9]+/);
      if (num) { push(num[0]); continue; }
      push(ch);
    }
    return out;
  }
  const tokens = (s) => tokensAt(s).map((t) => t.text);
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

  function insert(value, s, e, piece) {
    value = String(value || '');
    if (s == null) s = value.length;
    if (e == null) e = s;
    let before = value.slice(0, s), after = value.slice(e);
    let ins = piece.insert;
    let caret = ins.length + (piece.caret || 0);
    if (/ $/.test(before) && /^ /.test(ins)) { ins = ins.slice(1); caret--; }
    if (WORD_END.test(before) && WORD_START.test(ins)) { ins = ' ' + ins; caret++; }
    if (WORD_END.test(ins) && !piece.caret && WORD_START.test(after)) ins += ' ';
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

  // ---- the formula as pieces (S95) ----------------------------------------
  // Where a sub-term sits in the printed formula: print the formula with the
  // sub-term swapped for a placeholder, and what is around the placeholder is
  // what is around the sub-term. A sub-term that does not print in one
  // stretch (the inner application of f(a, b), the inner λ of λxλy) has none.
  const HOLE = 'qzqHole';
  function subterms(term) {
    const out = [];
    (function walk(x, path) {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach((y, i) => walk(y, path.concat(i))); return; }
      if (x.t && path.length) out.push({ path, ast: x });
      for (const k in x) if (x[k] && typeof x[k] === 'object') walk(x[k], path.concat(k));
    })(term, []);
    return out;
  }
  function model(term, E, map) {
    const text = E.toStr(term);
    const toks = tokensAt(text);
    const first = new Map(), last = new Map();
    toks.forEach((t, i) => { first.set(t.s, i); last.set(t.e, i); });
    const spans = [];
    const add = (cs, ce, ast) => {
      while (cs < ce && /\s/.test(text[cs])) cs++;
      while (ce > cs && /\s/.test(text[ce - 1])) ce--;
      const a = first.get(cs), b = last.get(ce);
      if (a == null || b == null || a > b) return;
      const old = spans.find((x) => x.a === a && x.b === b);
      if (old) { if (!old.ast && ast) old.ast = ast; return; }
      spans.push({ a, b, ast: ast || null });
    };
    add(0, text.length, term);
    for (const { path, ast } of subterms(term)) {
      let copy;
      try { copy = JSON.parse(JSON.stringify(term)); } catch (e) { break; }
      let o = copy;
      for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
      o[path[path.length - 1]] = { t: 'sym', name: HOLE };
      let r;
      try { r = E.toStr(copy); } catch (e) { continue; }
      const at = r.indexOf(HOLE);
      if (at < 0 || r.indexOf(HOLE, at + 1) > -1) continue;
      const pre = r.slice(0, at), suf = r.slice(at + HOLE.length);
      if (!text.startsWith(pre) || !text.endsWith(suf) || text.length < pre.length + suf.length) continue;
      const cs = pre.length, ce = text.length - suf.length;
      // the stretch is that sub-term only if it prints as it: the aps notation
      // prints a quantifier's scope without its λ
      let own = '';
      try { own = E.toStr(ast); } catch (e) { own = ''; }
      const here = text.slice(cs, ce).trim();
      add(cs, ce, here === own || here === '(' + own + ')' ? ast : null);
      // a sub-term in brackets the printer added: the inside is a span too
      if (text[cs] === '(' && text[ce - 1] === ')') {
        const inner = text.slice(cs + 1, ce - 1);
        let same = false;
        try { same = inner === E.toStr(ast); } catch (e) { same = false; }
        if (same) add(cs + 1, ce - 1, ast);
      }
    }
    // bracketed groups that are not argument lists: [∃x: Bottle(x)] in the
    // aps notation, a bracketed conjunction
    const stack = [];
    toks.forEach((t, i) => {
      if (t.text === '(' || t.text === '[') stack.push(i);
      else if ((t.text === ')' || t.text === ']') && stack.length) {
        const o = stack.pop();
        const prev = toks[o - 1] && toks[o - 1].text;
        if (toks[o].text === '[' || !(prev && (isName(prev) || prev === ')' || prev === ']' || prev === '∂'))) add(toks[o].s, t.e, null);
      }
    });
    spans.sort((x, y) => (x.b - x.a) - (y.b - y.a) || x.a - y.a);
    return { text, toks, spans, map: map || {} };
  }

  function smallest(M, a, b, strict) {
    for (const x of M.spans) {
      if (x.a <= a && x.b >= b && !(strict && x.a === a && x.b === b)) return x;
    }
    return null;
  }
  function pieceAt(M, i) {
    const tk = M.toks, t = tk[i] && tk[i].text;
    if (t == null) return null;
    const prev = tk[i - 1] && tk[i - 1].text, next = tk[i + 1] && tk[i + 1].text;
    if (isBinder(t)) return binderPiece(M, i);
    if ((t === '.' || t === ':') && prev && isBinder(prev)) return binderPiece(M, i - 1);
    if (isName(t)) {
      const v = valueOf(t, M.map);
      if (next === '(') return { a: i, b: i, kind: 'functor', insert: v + '()', caret: -1, spoken: speak(t) + ', with brackets' };
      return { a: i, b: i, kind: 'name', insert: v, spoken: speak(t) };
    }
    if (BINARY.indexOf(t) > -1) return { a: i, b: i, kind: 'symbol', insert: ' ' + t + ' ', spoken: speak(t) };
    if ((t === '¬' || t === '∗' || t === '⊕') && next !== '(') return { a: i, b: i, kind: 'symbol', insert: t, spoken: speak(t) };
    if (t === '∂' && next === '(') return { a: i, b: i, kind: 'functor', insert: '∂()', caret: -1, spoken: speak(t) + ', with brackets' };
    const x = smallest(M, i, i, false);
    return x ? spanPiece(M, x.a, x.b) : { a: i, b: i, kind: 'symbol', insert: t, spoken: speak(t) };
  }
  function binderPiece(M, i) {
    const t = M.toks[i].text, next = M.toks[i + 1] && M.toks[i + 1].text;
    const first = Array.from(t)[0], v = t.slice(first.length);
    const after = next === ':' ? ': ' : '.';
    const withDot = next === '.' || next === ':';
    return { a: i, b: withDot ? i + 1 : i, kind: 'binder', insert: first + valueOf(v, M.map) + after, spoken: speak(t) };
  }
  function spanPiece(M, a, b) {
    let ins = '';
    for (let k = a; k <= b; k++) {
      if (k > a) ins += M.text.slice(M.toks[k - 1].e, M.toks[k].s);
      const t = M.toks[k].text;
      if (isBinder(t)) { const f = Array.from(t)[0]; ins += f + valueOf(t.slice(f.length), M.map); }
      else ins += isName(t) ? valueOf(t, M.map) : t;
    }
    const x = M.spans.find((y) => y.a === a && y.b === b);
    let spoken = '';
    const S = typeof window !== 'undefined' && window.LCSpeech;
    try { if (x && x.ast && S && S.termToSpeech) spoken = S.termToSpeech(x.ast); } catch (e) { spoken = ''; }
    if (!spoken) spoken = M.toks.slice(a, b + 1).map((t) => speak(t.text)).join(' ');
    return { a, b, kind: 'piece', insert: ins, spoken };
  }
  function pieceOf(M, a, b) {
    const p = pieceAt(M, a);
    if (p && p.a === a && p.b === b) return p;
    return spanPiece(M, a, b);
  }
  function grow(M, a, b) {
    const x = smallest(M, a, b, true);
    return x ? { a: x.a, b: x.b } : null;
  }
  function cover(M, a, b, c, d) {
    const x = smallest(M, Math.min(a, c), Math.max(b, d), false);
    return x ? { a: x.a, b: x.b } : { a: 0, b: M.toks.length - 1 };
  }

  const API = { tokens, tokensAt, names, model, pieceAt, pieceOf, grow, cover, insert, stepOut, deleteBack, speak };
  if (typeof window !== 'undefined') window.LCTiles = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
