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
   S185: a predicate of several places comes with a gap for each, love(, ),
   and the cursor in the first. A name put in after a gap that is filled goes
   into the next one, ⇥ goes to the next gap before it steps out, a comma
   typed before the comma that stands there moves past it, and ⌫ in an empty
   gap goes back to the one before.

   Pure functions over the engine's printed form, tested without a browser in
   test/a11y.mjs, section C:
     tokens(s), tokensAt(s)   the printed term in pieces (a binder with its
                              variable, a name, a symbol, a bracket), the
                              second with character offsets { text, s, e }
     names(terms, E)          where the notation prints a name differently from
                              the name the parser reads: printed → name (since
                              S101 the hk notation reads its plain w back as the
                              world w0, so that needs no entry here)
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
     pressed(value, s, text)  the field after a key of the palette, by the same
                              rules: { value, caret }
     stepOut(value, s)        the cursor in the next empty gap of the brackets
                              it is in, or past the next closing bracket
     nextGap(value, s)        that gap, or -1
     typeOver(value, typed, caret)  a comma or a bracket typed in front
                              of the one that stands there: { value, caret }, or
                              null for any other typing
     deleteBack(value, s, e)  ⌫ by pieces: after a closing bracket it steps
                              inside; then a name, a symbol, a binder with its
                              dot, and an emptied predicate with its brackets
     speak(token)             a token's spoken name
   The answer as pieces (S96), for arranging it in place:
     loose(text)              an answer being built, read by its shape: its
                              tokens and the spans a selection can take
     loosePiece(L, i)         the piece a tap on token i selects
     offsets(L, a, b), tokensIn(L, s, e)   tokens ↔ character offsets
     removeSpan(value, s, e)  the answer without s..e { value, caret, map }
     moveSpan(value, s, e, at)  s..e moved to the place at
     convertTyped(value, caret, toUnicode)  & ~ -> \lambda … become their
                              symbols once the next character is typed
   =========================================================================== */
(function () {
  const BINDERS = { 'λ': 'lambda', '∀': 'for all', '∃': 'exists', 'ι': 'iota' };
  const NAME = /^[A-Za-zτχ][A-Za-z0-9_'‘’′]*/;
  const WORD_END = /[A-Za-zτχ0-9_'‘’′]$/;
  const WORD_START = /^[A-Za-zτχ0-9_]/;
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
  const isName = (t) => /^[A-Za-zτχ0-9]/.test(t);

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

  // S185: where a piece put in at s belongs. Nothing can follow a finished
  // argument but an operator, so a name, a predicate, a binder or a negation goes
  // into the next gap.
  function placeFor(value, s, ins) {
    if (!/[A-Za-zτχ0-9_'‘’′)\]]$/.test(value.slice(0, s)) || !/^[A-Za-zτχ0-9λ∀∃ι¬∂]/.test(ins)) return s;
    const m = value.slice(s).match(/^(?:, *(?=[,)])|\)\((?=[,)]))/);
    return m ? s + m[0].length : s;
  }
  // a key of the palette, which puts its text in as it stands
  function pressed(value, s, txt) {
    const ch = txt.trim(); // the comma's key brings a space with it
    const over = Array.from(ch).length === 1 && typeOver(value, value.slice(0, s) + ch + value.slice(s), s + 1);
    if (over) return over;
    const at = placeFor(value, s, txt);
    return { value: value.slice(0, at) + txt + value.slice(at), caret: at + txt.length };
  }
  function insert(value, s, e, piece) {
    value = String(value || '');
    if (s == null) s = value.length;
    if (e == null) e = s;
    if (s === e) s = e = placeFor(value, s, piece.insert);
    let before = value.slice(0, s), after = value.slice(e);
    let ins = piece.insert;
    let caret = ins.length + (piece.caret || 0);
    if (/ $/.test(before) && /^ /.test(ins)) { ins = ins.slice(1); caret--; }
    if (WORD_END.test(before) && WORD_START.test(ins)) { ins = ' ' + ins; caret++; }
    if (WORD_END.test(ins) && !piece.caret && WORD_START.test(after)) ins += ' ';
    if (/ $/.test(ins) && /^ /.test(after)) after = after.slice(1);
    return { value: before + ins + after, caret: before.length + caret };
  }

  // S168: one daughter's whole formula put in beside the other's. Merge writes
  // α′(β′), so the second goes into parentheses, and the student's choice is which
  // stands in front. Null where the answer is not just the one formula.
  function beside(value, s, e, piece, models) {
    const v = String(value || '').trim(), q = String(piece.insert || '').trim();
    const whole = models.map((M) => (M && M.toks.length ? pieceOf(M, 0, M.toks.length - 1).insert.trim() : null));
    if (!v || !q || s !== e || whole.length !== 2) return null;
    if (!((v === whole[0] && q === whole[1]) || (v === whole[1] && q === whole[0]))) return null;
    const front = s >= String(value).trimEnd().length ? v + '(' + q + ')' : s <= String(value).length - String(value).trimStart().length ? q + '(' + v + ')' : null;
    return front && { value: front, caret: front.length };
  }

  function nextGap(value, s) {
    const v = String(value || '');
    let depth = 0;
    for (let k = s; k < v.length; k++) {
      const c = v[k];
      if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') { if (!depth) return /^\)\( *[,)]/.test(v.slice(k)) ? k + 2 : -1; depth--; }
      else if (c === ',' && !depth) { const m = v.slice(k).match(/^, *(?=[,)])/); if (m) return k + m[0].length; }
    }
    return -1;
  }
  function stepOut(value, s) {
    const gap = nextGap(value, s);
    if (gap > -1) return gap;
    const rest = String(value || '').slice(s);
    const m = rest.search(/[)\]]/);
    return m < 0 ? String(value || '').length : s + m + 1;
  }
  function typeOver(value, typed, caret) {
    const at = caret - 1, ch = typed[at];
    if (',)('.indexOf(ch) < 0 || !ch || typed.length !== value.length + 1 || typed.slice(0, at) + typed.slice(caret) !== value) return null;
    if (ch === ',') { const m = value.slice(at).match(/^, *(?=[,)])/); return m && !/[(,] *$/.test(value.slice(0, at)) ? { value, caret: at + m[0].length } : null; }
    if (ch === '(') return /\)$/.test(value.slice(0, at)) && /^\( *[,)]/.test(value.slice(at)) ? { value, caret } : null;
    let depth = 0;
    for (const c of value) { if (c === '(') depth++; else if (c === ')') depth--; }
    return value[at] === ')' && depth === 0 ? { value, caret } : null;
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
    if ((m = before.match(/[A-Za-zτχ][A-Za-z0-9_'‘’′]*\($/)) && /^[, ]*\)/.test(after)) return { value: before.slice(0, -m[0].length) + after.replace(/^[, ]*\)(\([, ]*\))*/, ''), caret: s - m[0].length };
    // S185: an empty gap: back to the end of the one before it
    if ((m = before.match(/, *$/)) && /^ *[,)]/.test(after)) return { value, caret: s - m[0].length };
    if (/[(\[]$/.test(before) && /^[)\]]/.test(after)) return { value: before.slice(0, -1) + after.slice(1), caret: s - 1 };
    if ((m = before.match(/[λ∀∃ι][A-Za-z][A-Za-z0-9_'‘’′]*(\.|: )$/))) return { value: before.slice(0, -m[0].length) + after, caret: s - m[0].length };
    if ((m = before.match(/ ?[∧∨→↔=≠<>≤⊆⊕⊓&] $/)) || (m = before.match(/[,:] $/))) return { value: before.slice(0, -m[0].length) + after, caret: s - m[0].length };
    if ((m = before.match(/[A-Za-zτχ][A-Za-z0-9_'‘’′]*$/))) return { value: before.slice(0, -m[0].length) + after, caret: s - m[0].length };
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
  // S114: which binder each token of the formula is bound by, as the linked
  // printer numbers them: { b, n } by the place of the token. The two print the
  // same names in the same order; where they do not (No x is one binder and two
  // tokens) nothing is linked.
  function boundIn(term, toks, E) {
    const named = [], out = {};
    if (!E.toLinkedHTML) return out;
    E.toLinkedHTML(term).split('<span class="lk"').slice(1).forEach((h) => {
      const at = h.indexOf('>'), a = h.slice(0, at), text = h.slice(at + 1).replace(/<[^>]*>/g, '').trim();
      if (/^[A-Za-zτχ0-9λ∀∃ι]/.test(text)) named.push({ b: (a.match(/data-b="(\d+)"/) || [])[1], n: (a.match(/data-n="([^"]*)"/) || [])[1] });
    });
    const mine = toks.map((t, i) => i).filter((i) => isName(toks[i].text) || isBinder(toks[i].text));
    if (mine.length === named.length) mine.forEach((i, k) => { if (named[k].b) out[i] = named[k]; });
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
    let bound = {};
    try { bound = boundIn(term, toks, E); } catch (e) { bound = {}; }
    return { text, toks, spans, map: map || {}, bound };
  }

  function smallest(M, a, b, strict) {
    for (const x of M.spans) {
      if (x.a <= a && x.b >= b && !(strict && x.a === a && x.b === b)) return x;
    }
    return null;
  }
  // S185: the brackets of a predicate with a gap for each of its places. `i` is
  // the opening bracket; a second pair after the first, Visited(Jill)(Jack), counts
  function gapsAfter(tk, i) {
    let text = '', n = 0;
    while (tk[i] && tk[i].text === '(') {
      let depth = 0, commas = 0;
      for (; i < tk.length; i++) {
        const c = tk[i].text;
        if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') { if (--depth === 0) { i++; break; } }
        else if (c === ',' && depth === 1) commas++;
      }
      text += '(' + ', '.repeat(commas) + ')'; n += commas + 1;
    }
    return { text, n, first: 1 };
  }
  function pieceAt(M, i) {
    const tk = M.toks, t = tk[i] && tk[i].text;
    if (t == null) return null;
    const prev = tk[i - 1] && tk[i - 1].text, next = tk[i + 1] && tk[i + 1].text;
    if (isBinder(t)) return binderPiece(M, i);
    if ((t === '.' || t === ':') && prev && isBinder(prev)) return binderPiece(M, i - 1);
    if (isName(t)) {
      const v = valueOf(t, M.map);
      if (next === '(') { const g = gapsAfter(tk, i + 1); return { a: i, b: i, kind: 'functor', insert: v + g.text, caret: g.first - g.text.length, gaps: g.text, spoken: speak(t) + (g.n > 1 ? ', with ' + g.n + ' gaps' : ', with brackets') }; }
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

  // ---- the answer as pieces (S96) ------------------------------------------
  // The answer is arranged in place: its pieces are selected, widened, moved
  // and removed. An answer being built need not read as a term yet, so its
  // pieces come from its shape alone: a binder with its dot or colon and the
  // rest of its bracket, a predicate with its brackets, a bracketed group, an
  // operator, a name, the whole.
  function loose(text) {
    text = String(text || '');
    const toks = tokensAt(text);
    const spans = [];
    const add = (a, b) => { if (a <= b && !spans.some((x) => x.a === a && x.b === b)) spans.push({ a, b }); };
    const close = new Array(toks.length).fill(-1), open = new Array(toks.length).fill(-1);
    const stack = [];
    toks.forEach((t, i) => {
      if (t.text === '(' || t.text === '[') stack.push(i);
      else if ((t.text === ')' || t.text === ']') && stack.length) { const o = stack.pop(); close[o] = i; open[i] = o; }
    });
    const endOfGroup = (i) => { // the last token before the bracket that closes the group i is in
      let depth = 0;
      for (let k = i; k < toks.length; k++) {
        const t = toks[k].text;
        if (t === '(' || t === '[') depth++;
        else if (t === ')' || t === ']') { if (depth === 0) return k - 1; depth--; }
      }
      return toks.length - 1;
    };
    toks.forEach((t, i) => {
      if (close[i] > -1) {
        add(i, close[i]);
        // a predicate or a quantifier with its brackets, and what it applies to
        let a = i, b = close[i];
        if (i > 0 && (isName(toks[i - 1].text) || toks[i - 1].text === '∂')) a = i - 1;
        else if (i > 0 && open[i - 1] > -1) a = open[i - 1];
        while (b + 1 < toks.length && close[b + 1] > -1 && toks[b + 1].text === '(') { b = close[b + 1]; add(a, b); }
        add(a, close[i]);
        add(a, b);
      }
      if (isBinder(t.text)) {
        const n = toks[i + 1] && toks[i + 1].text;
        add(i, n === '.' || n === ':' ? i + 1 : i);
        add(i, endOfGroup(i));
      }
      if (BINARY.indexOf(t.text) > -1) {
        add(i, i);
        // the whole conjunction (or other chain) inside its bracket
        let a = i, b = i, depth = 0;
        for (a = i - 1; a >= 0; a--) { const x = toks[a].text; if (x === ')' || x === ']') depth++; else if (x === '(' || x === '[') { if (!depth) break; depth--; } else if (!depth && (x === '.' || x === ':')) break; }
        depth = 0;
        for (b = i + 1; b < toks.length; b++) { const x = toks[b].text; if (x === '(' || x === '[') depth++; else if (x === ')' || x === ']') { if (!depth) break; depth--; } }
        add(a + 1, b - 1);
      }
      if ('()[]'.indexOf(t.text) < 0) add(i, i); // a bracket goes with its pair
    });
    if (toks.length) add(0, toks.length - 1);
    spans.sort((x, y) => (x.b - x.a) - (y.b - y.a) || x.a - y.a);
    return { text, toks, spans, open, close };
  }
  // the piece a tap on token i of the answer selects
  function loosePiece(L, i) {
    const t = L.toks[i] && L.toks[i].text;
    if (t == null) return null;
    const prev = L.toks[i - 1] && L.toks[i - 1].text, next = L.toks[i + 1] && L.toks[i + 1].text;
    if (isBinder(t)) return { a: i, b: next === '.' || next === ':' ? i + 1 : i };
    if ((t === '.' || t === ':') && prev && isBinder(prev)) return { a: i - 1, b: i };
    if ((isName(t) || t === '∂') && next === '(' && L.close[i + 1] > -1) return { a: i, b: L.close[i + 1] };
    if (L.close[i] > -1) return { a: i, b: L.close[i] };
    if (L.open[i] > -1) return { a: L.open[i], b: i };
    return { a: i, b: i };
  }
  // character offsets of the pieces a..b, and back
  const offsets = (L, a, b) => [L.toks[a].s, L.toks[b].e];
  function tokensIn(L, s, e) {
    let a = -1, b = -1;
    L.toks.forEach((t, i) => { if (t.s >= s && t.e <= e) { if (a < 0) a = i; b = i; } });
    return a < 0 ? null : { a, b };
  }
  // take s..e out of the answer, with the space beside it when it leaves two
  function removeSpan(value, s, e) {
    value = String(value || '');
    let a = s, b = e;
    if (value[a - 1] === ' ' && (value[b] === ' ' || b >= value.length)) a--;
    else if (a === 0 && value[b] === ' ') b++;
    const out = value.slice(0, a) + value.slice(b);
    const map = (o) => (o <= a ? o : o >= b ? o - (b - a) : a);
    return { value: out, caret: a, map };
  }
  // move s..e to the place `at` (an offset in the answer as it is)
  function moveSpan(value, s, e, at) {
    value = String(value || '');
    if (at >= s && at <= e) return { value, caret: e };
    const piece = value.slice(s, e).trim();
    const r = removeSpan(value, s, e);
    const lone = tokens(piece);
    const ins = lone.length === 1 && BINARY.indexOf(lone[0]) > -1 ? ' ' + piece + ' ' : piece;
    const p = r.map(at);
    return insert(r.value, p, p, { insert: ins });
  }
  // the ASCII ways of typing a symbol (& ~ -> <-> \lambda …) become the symbol
  // as soon as the character after them is typed: never while a word is still
  // being typed, so \lambda is not taken for \l
  function convertTyped(value, caret, toUnicode) {
    value = String(value || '');
    const last = value[caret - 1];
    if (!toUnicode || (last && /[A-Za-z0-9_]/.test(last))) return { value, caret };
    const out = toUnicode(value);
    if (out === value) return { value, caret };
    return { value: out, caret: toUnicode(value.slice(0, caret)).length };
  }

  const API = { tokens, tokensAt, names, model, pieceAt, pieceOf, grow, cover, insert, pressed, beside, stepOut, nextGap, typeOver, deleteBack, speak, loose, loosePiece, offsets, tokensIn, removeSpan, moveSpan, convertTyped };
  if (typeof window !== 'undefined') window.LCTiles = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
