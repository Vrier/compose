/* ===========================================================================
   COMPOSE: the value of a formula in a small finite model (2.0, S172).

   evaluate(term, model, opts) reads the terms compose/engine.js builds and
   returns true, false, UNDEF, an entity (a string), a number or a function.
   It changes nothing in the engine. Exposed as window.ComposeModel.

   A model
     e       the atoms, e.g. ['a', 'b', 'c']
     sums    true: the individuals are closed under sum, written 'a+b';
             a list of sorts (['e', 'v']) closes each of them
     s       the worlds
     v       the events
     i       the last point of a time line 0..i; a time is an interval 'm..n'
     names   constant -> value; a constant not listed names the atom, world or
             event of its name
     preds   predicate -> list of tuples in the engine's order of arguments,
             P(x, y) being P(x)(y); a bare string stands for a tuple of one
     funcs   function -> its table: { argument: value } for one argument, or a
             list of tuples whose last member is the value. AGENT of type
             ⟨v,e⟩ is { e1: 'a', e2: 'b' }. Where the table has no row the
             function has no value, and what is built on it is undefined.

   opts
     g          an assignment, variable -> value
     types      variable or constant -> type (a worksheet's typeEnv)
     constants  the constants among them (a worksheet's constEnv)
     idiom      'aps': the logic SL of Altshuler, Parsons & Schwarzschild is
                unfolded first, and a formula with a free variable is
                undefined (their §2.3.3) where elsewhere it is an error

   Types. The model says what sort each constant is of (signature), and the
   type of a bound variable is inferred from its scope by LCFormat.inferType
   under that signature and opts.types. A function carries the sort of its
   argument, so ⊕, |·|, ∗ and the set relations range over the right domain,
   and ⊆ is inclusion of times, of sets or parthood by what it relates.

   Undefinedness follows Coppock & Champollion ch. 8: functions and connectives
   are strict (weak Kleene), a quantifier is undefined if its scope is undefined
   for some value, ∂φ is undefined unless φ is true, ι is undefined unless one
   value and no other makes its scope true.
   ========================================================================= */
(function () {
  'use strict';
  // browser: the scripts before this one; Node and PocketBase: the sibling modules
  const need = (f) => (typeof require === 'function' ? require : module.require)(f);
  const E = (typeof window !== 'undefined') ? window.LC : need('./engine.js');
  const F = (typeof window !== 'undefined') ? window.LCFormat : need('./lcformat.js');

  const UNDEF = Object.freeze({ undefined: true, toString: () => '#' });
  const und = (x) => x === UNDEF;

  /* What a model may hold. The server's validator and the editor read these;
     domain() refuses what is far beyond them, so that a page never hangs. */
  const LIMITS = { e: 12, sums: 4, s: 8, v: 8, i: 8 };
  const HARD = { sums: 10, i: 40 };

  // ---- sums: a sum is its atoms, sorted, joined by + -------------------------
  const atoms = (x) => String(x).split('+');
  const sum = (xs) => [...new Set(xs.flatMap(atoms))].sort().join('+');
  const partOf = (x, y) => { const b = new Set(atoms(y)); return atoms(x).every((a) => b.has(a)); };

  // ---- times: an interval of a finite line, 'm..n' ---------------------------
  const isTime = (x) => typeof x === 'string' && /^\d+\.\.\d+$/.test(x);
  const span = (x) => String(x).split('..').map(Number);
  const before = (x, y) => span(x)[1] < span(y)[0];
  const inside = (x, y) => { const a = span(x), b = span(y); return b[0] <= a[0] && a[1] <= b[1]; };

  // ---- sorts ------------------------------------------------------------------
  const SORTS = ['e', 's', 'v'];
  const list = (model, k) => (Array.isArray(model[k]) ? model[k] : []);
  const sumsIn = (model, ty) => (model.sums === true ? ty === 'e' : Array.isArray(model.sums) ? model.sums.indexOf(ty) !== -1 : model.sums === ty);
  /* The sort of a value: e, s, v, i, n or t, and null for a function or for a
     string that is in none of the model's domains. */
  function sortOf(model, x) {
    if (typeof x === 'number') return 'n';
    if (typeof x === 'boolean') return 't';
    if (typeof x !== 'string') return null;
    if (isTime(x)) return 'i';
    const as = atoms(x);
    for (const k of SORTS) {
      const dom = list(model, k);
      if (as.every((a) => dom.indexOf(a) !== -1) && (as.length === 1 || sumsIn(model, k))) return k;
    }
    return null;
  }
  function domain(model, ty) {
    if (ty === 'e' || ty === 's' || ty === 'v') {
      const at = list(model, ty);
      if (!sumsIn(model, ty)) return at;
      if (at.length > HARD.sums) throw new Error('too many atoms for their sums (' + at.length + ')');
      const out = [];
      for (let m = 1; m < 1 << at.length; m++) out.push(sum(at.filter((_, k) => m & (1 << k))));
      return out.sort((x, y) => atoms(x).length - atoms(y).length || (x < y ? -1 : 1));
    }
    if (ty === 't') return [true, false];
    if (ty === 'i') {
      if (!(model.i >= 0)) return [];
      if (model.i > HARD.i) throw new Error('the time line is too long (' + model.i + ')');
      const out = [];
      for (let a = 0; a <= model.i; a++) for (let b = a; b <= model.i; b++) out.push(a + '..' + b);
      return out;
    }
    throw new Error('no finite domain for type ' + typeStr(ty));
  }
  const typeStr = (t) => { try { return typeof t === 'string' ? t : E.typeToStr(t); } catch (x) { return JSON.stringify(t); } };

  // ---- the tables of a model --------------------------------------------------
  const rowsOf = (tuples) => tuples.map((r) => (Array.isArray(r) ? r : [r]).map((x) => (typeof x === 'string' && !isTime(x) ? sum([x]) : x)));
  const tableOf = (t) => (Array.isArray(t) ? rowsOf(t) : Object.keys(t || {}).map((k) => rowsOf([[k, t[k]]])[0]));
  const keyOf = (xs) => xs.map(String).join('\u0001');
  /* The sort of each column, or null where a column mixes sorts or holds
     something that is in no domain. */
  function columns(model, rows) {
    if (!rows.length) return null;
    const out = [];
    for (let k = 0; k < rows[0].length; k++) {
      const s = sortOf(model, rows[0][k]);
      if (!s || rows.some((r) => r.length !== rows[0].length || sortOf(model, r[k]) !== s)) return null;
      out.push(s);
    }
    return out;
  }
  const curried = (sorts, to) => sorts.reduceRight((t, s) => ({ from: s, to: t }), to);
  /* The type of every constant the model fixes: its atoms, worlds and events,
     its names, its predicates and its functions. An empty predicate has none. */
  function signature(model) {
    const sig = {};
    for (const k of SORTS) for (const a of list(model, k)) sig[a] = k;
    for (const n of Object.keys(model.names || {})) { const s = sortOf(model, model.names[n]); if (s) sig[n] = s; }
    for (const n of Object.keys(model.preds || {})) {
      const p = model.preds[n]; if (!Array.isArray(p)) continue;
      const c = columns(model, rowsOf(p)); if (c) sig[n] = curried(c, 't');
    }
    for (const n of Object.keys(model.funcs || {})) {
      const c = columns(model, tableOf(model.funcs[n])); if (c && c.length > 1) sig[n] = curried(c.slice(0, -1), c[c.length - 1]);
    }
    return sig;
  }

  // an empty predicate of any arity: false when it is asked for a truth value
  const nothing = (x) => (und(x) ? UNDEF : nothing); nothing.empty = true;
  const truth = (x) => (x === nothing ? false : x);
  function predicate(rows, sorts) {
    const n = rows[0].length, set = new Set(rows.map(keyOf));
    const take = (got) => {
      const f = (x) => { if (und(x)) return UNDEF; const next = got.concat([x]); return next.length === n ? set.has(keyOf(next)) : take(next); };
      f.arity = n - got.length; if (sorts) f.sort = sorts[got.length];
      return f;
    };
    return take([]);
  }
  function table(rows, sorts) {
    const n = rows[0].length - 1, map = new Map(rows.map((r) => [keyOf(r.slice(0, n)), r[n]]));
    const take = (got) => {
      const f = (x) => { if (und(x)) return UNDEF; const next = got.concat([x]); if (next.length < n) return take(next); const k = keyOf(next); return map.has(k) ? map.get(k) : UNDEF; };
      f.arity = n - got.length; if (sorts) f.sort = sorts[got.length];
      return f;
    };
    return take([]);
  }
  function constant(name, model) {
    if (model.names && name in model.names) { const x = model.names[name]; return typeof x === 'string' && !isTime(x) ? sum([x]) : x; }
    if (model.preds && name in model.preds) {
      const p = model.preds[name]; if (typeof p === 'function') return p;
      const rows = rowsOf(p); return rows.length ? predicate(rows, columns(model, rows)) : nothing;
    }
    if (model.funcs && name in model.funcs) {
      const rows = tableOf(model.funcs[name]); if (!rows.length || rows[0].length < 2) return (x) => UNDEF;
      return table(rows, columns(model, rows));
    }
    for (const k of SORTS) if (list(model, k).indexOf(name) !== -1) return name;
    if (/^\d+$/.test(name)) return Number(name);
    if (name === '⊤') return true;
    if (name === '⊥') return false;
    if (name === '∅') return nothing;
    return undefined;
  }

  // ---- the types of bound variables ------------------------------------------
  const BASIC = (t) => typeof t === 'string';
  const readType = (t) => (typeof t === 'string' && t.length > 1 ? E.parseType(t) : t);
  /* inferType reads ⊆ as inclusion of times or of sets, and the engine reads ⊑
     as the same operator. For typing, each ⊆ is tried as parthood (any atomic
     sort) first and as written second, so that y ⊑ x relates individuals. */
  function withInclusion(term, pick) {
    let k = 0;
    const go = (e) => {
      if (!e || typeof e !== 'object') return e;
      if (Array.isArray(e)) return e.map(go);
      let out = e;
      for (const key of Object.keys(e)) {
        const c = e[key]; if (!c || typeof c !== 'object') continue;
        const d = go(c); if (d !== c) { if (out === e) out = Object.assign({}, e); out[key] = d; }
      }
      if (e.t === 'bin' && e.op === '⊆') { const op = pick(k++); if (op !== '⊆') { if (out === e) out = Object.assign({}, e); out.op = op; } }
      return out;
    };
    const out = go(term); return { term: out, n: k };
  }
  function inferSoft(term, env) {
    const tryIt = (pick) => { const w = withInclusion(term, pick); try { return { type: F.inferType(w.term, env, { lc: true }), n: w.n }; } catch (x) { return { n: w.n }; } };
    const a = tryIt(() => '≤'); if (a.type || !a.n) return a.type || null;
    const b = tryIt(() => '⊆'); if (b.type) return b.type;
    if (a.n > 6) return null;
    for (let m = 1; m < (1 << a.n) - 1; m++) { const c = tryIt((k) => (m & (1 << k) ? '⊆' : '≤')); if (c.type) return c.type; }
    return null;
  }
  const unprimed = (v) => v.replace(/['’′\d_₀-₉]+$/, '');
  /* The type of every bound variable of a term, and for each operator that
     ranges over a domain the variables in scope where it stands. */
  function analyse(term, env, declared) {
    const vt = new Map(), scope = new Map();
    const go = (e, ctx) => {
      if (!e || typeof e !== 'object') return;
      if (e.t === 'quant' || e.t === 'lam') {
        // x′ and x₁ are of the type declared for x where they have none of their own
        let ty = declared[e.v] === undefined && declared[unprimed(e.v)] !== undefined && !e.vt ? declared[unprimed(e.v)] : undefined;
        if (ty === undefined) {
          // an outer variable of the same name says nothing about this one
          const around = Object.assign({}, env, ctx);
          if (ctx[e.v] !== undefined) { if (env[e.v] !== undefined) around[e.v] = env[e.v]; else delete around[e.v]; }
          const fn = inferSoft({ t: 'lam', v: e.v, body: e.body, vt: e.vt }, around);
          ty = fn && fn.from !== undefined ? fn.from : null;
          if (ty && ty.var) ty = null;
        }
        vt.set(e, ty);
        const c2 = Object.assign({}, ctx); if (ty) c2[e.v] = ty; else delete c2[e.v];
        if (e.dom) go(e.dom, c2);
        go(e.body, c2); return;
      }
      if (e.t === 'star' || e.t === 'gsum' || e.t === 'card' || e.t === 'bin') scope.set(e, ctx);
      for (const k of ['fn', 'arg', 'e', 'cond', 'l', 'r']) if (e[k] && typeof e[k] === 'object') go(e[k], ctx);
    };
    go(term, {});
    return { vt, scope, env };
  }
  const analysed = new WeakMap();
  function analysis(term, model, opts) {
    const env = signature(model), declared = {}, types = opts.types || {}, g = opts.g || {};
    for (const k of Object.keys(g)) { const s = sortOf(model, g[k]); if (s) env[k] = s; }
    for (const k of Object.keys(types)) if (types[k] !== undefined && types[k] !== null) env[k] = declared[k] = readType(types[k]);
    const key = Object.keys(env).sort().map((k) => k + ':' + typeStr(env[k])).join(' ');
    let by = analysed.get(term); if (!by) analysed.set(term, (by = new Map()));
    let a = by.get(key); if (!a) by.set(key, (a = analyse(term, env, declared)));
    return a;
  }
  const unfolded = new WeakMap();
  function ready(term, opts) {
    if (opts.idiom !== 'aps') return term;
    let u = unfolded.get(term); if (!u) unfolded.set(term, (u = E.slUnfold(term)));
    return u;
  }
  /* The sort a quantifier's variable ranges over, or an error that says why
     there is none. */
  function sortOfVar(node, info) {
    const t = info.vt.get(node);
    if (t === undefined || t === null) throw new Error('the variable ' + node.v + ' has no type');
    if (!BASIC(t)) throw new Error('a quantifier over functions (' + node.v + ')');
    return t;
  }

  // ---- evaluation --------------------------------------------------------------
  function evaluate(term, model, opts) {
    opts = opts || {};
    term = ready(term, opts);
    return run(term, model, opts, analysis(term, model, opts), opts.g || {});
  }
  function run(term, model, opts, info, g0) {
    const types = opts.types || {}, consts = opts.constants || null, freeUndef = opts.free === 'undefined' || (opts.free === undefined && opts.idiom === 'aps');
    const isVariable = (n) => (types[n] !== undefined || types[unprimed(n)] !== undefined) && !(consts && consts[n] !== undefined);
    // what a function ranges over: the sort it carries, or the type of the term it came from
    const rangeOf = (f, node, sub) => {
      if (f && f.sort) return f.sort;
      const t = inferSoft(sub, Object.assign({}, info.env, info.scope.get(node) || {}));
      if (t && t.from !== undefined && BASIC(t.from)) return t.from;
      throw new Error('nothing says what ' + E.toStr(sub) + ' ranges over');
    };
    // a constant is read from the model once, so that what is worked out of it can be kept
    const known = new Map(), starred = new WeakMap();
    const constantOf = (name) => { if (!known.has(name)) known.set(name, constant(name, model)); return known.get(name); };
    const members = (f, node, sub) => (f === nothing ? [] : domain(model, rangeOf(f, node, sub)).filter((d) => truth(f(d)) === true));
    const ev = (e, g) => {
      switch (e.t) {
        case 'sym': {
          if (e.name in g) return g[e.name];
          const c = constantOf(e.name); if (c !== undefined) return c;
          if (freeUndef && isVariable(e.name)) return UNDEF;
          throw new Error(isVariable(e.name) ? 'the variable ' + e.name + ' is free and has no value' : 'the model says nothing about ' + e.name);
        }
        case 'lam': {
          const f = (x) => {
            if (und(x)) return UNDEF;
            const g2 = Object.assign({}, g, { [e.v]: x });
            if (e.dom && truth(ev(e.dom, g2)) !== true) return UNDEF;
            return ev(e.body, g2);
          };
          const t = info.vt.get(e); if (BASIC(t)) f.sort = t;
          return f;
        }
        case 'app': {
          const f = ev(e.fn, g), x = ev(e.arg, g);
          if (und(f) || und(x)) return UNDEF;
          if (typeof f !== 'function') throw new Error('applied something that is no function');
          return f(x);
        }
        case 'not': { const x = truth(ev(e.e, g)); return und(x) ? UNDEF : !x; }
        case 'partial': return truth(ev(e.e, g)) === true ? true : UNDEF;
        case 'def': return truth(ev(e.cond, g)) === true ? ev(e.e, g) : UNDEF;
        case 'bin': return binary(e, ev(e.l, g), ev(e.r, g));
        case 'quant': return quantifier(e, g);
        case 'star': return star(e, ev(e.e, g));
        case 'gsum': {
          const P = ev(e.e, g); if (und(P)) return UNDEF;
          const xs = members(P, e, e.e); return xs.length ? sum(xs) : UNDEF;
        }
        case 'card': {
          const x = ev(e.e, g); if (und(x)) return UNDEF;
          return typeof x === 'function' ? members(x, e, e.e).length : atoms(x).length;
        }
        default: throw new Error('no clause for ' + e.t);
      }
    };
    const quantifier = (e, g) => {
      const dom = domain(model, sortOfVar(e, info));
      const vals = dom.map((d) => truth(ev(e.body, Object.assign({}, g, { [e.v]: d }))));
      if (e.q === 'ι') { const yes = dom.filter((_, k) => vals[k] === true); return yes.length === 1 && !vals.some(und) ? yes[0] : UNDEF; }
      if (vals.some(und)) return UNDEF;
      return e.q === '∀' ? vals.every((v) => v === true) : vals.some((v) => v === true);
    };
    const binary = (e, x, y) => {
      const op = e.op;
      if (und(x) || und(y)) return UNDEF;
      if (op === '∧' || op === '∨' || op === '→' || op === '↔') {
        x = truth(x); y = truth(y);
        if (typeof x !== 'boolean' || typeof y !== 'boolean') throw new Error(op + ' joins two formulas');
        return op === '∧' ? x && y : op === '∨' ? x || y : op === '→' ? !x || y : x === y;
      }
      const fx = typeof x === 'function', fy = typeof y === 'function';
      if (fx || fy) {
        if (!fx || !fy) { if (op === '=' || op === '≠') return (op === '≠'); throw new Error(op + ' between a set and something that is no set'); }
        if (op === '∩' || op === '∪' || op === '⊓') {
          const f = (d) => { const a = truth(x(d)), b = truth(y(d)); return und(a) || und(b) ? UNDEF : op === '∪' ? a || b : a && b; };
          const s = x.sort || y.sort; if (s) f.sort = s;
          return f;
        }
        const xs = members(x, e, x === nothing ? e.r : e.l), ys = members(y, e, y === nothing ? e.l : e.r);
        const sub = xs.every((d) => ys.indexOf(d) !== -1), sup = ys.every((d) => xs.indexOf(d) !== -1);
        switch (op) {
          case '=': return sub && sup;
          case '≠': return !(sub && sup);
          case '⊆': case '≤': return sub;
          case '⊊': return sub && !sup;
          case '⊄': return !sub;
          case '⊇': case '≥': return sup;
          case '⊋': return sup && !sub;
          case '⊅': return !sup;
          default: throw new Error('no clause for ' + op + ' between sets');
        }
      }
      if (op === '=') return x === y;
      if (op === '≠') return x !== y;
      const sx = sortOf(model, x), sy = sortOf(model, y);
      if (sx !== sy || !sx) throw new Error(op + ' between ' + (sx || 'something in no domain') + ' and ' + (sy || 'something in no domain'));
      const num = sx === 'n', time = sx === 'i', whole = sx === 'e' || sx === 'v' || sx === 's';
      switch (op) {
        case '⊕': if (whole) return sum([x, y]); break;
        case '·': if (num) return x * y; break;
        case '<': if (num) return x < y; if (time) return before(x, y); break;
        case '>': if (num) return x > y; if (time) return before(y, x); break;
        case '≤': if (num) return x <= y; if (time) return inside(x, y); if (whole) return partOf(x, y); break;
        case '⊆': if (time) return inside(x, y); if (whole) return partOf(x, y); break;
        case '≥': if (num) return x >= y; if (whole) return partOf(y, x); break;
      }
      throw new Error('no clause for ' + op + ' between two of type ' + sx);
    };
    /* ∗P: closure under sum, of a predicate or, as in Coppock & Champollion
       §9.4, of a two-place one. What P is true of is found once. */
    const star = (e, P) => {
      if (und(P)) return UNDEF;
      if (P === nothing) return nothing;
      if (starred.has(P)) return starred.get(P);
      const s1 = rangeOf(P, e, e.e), D1 = domain(model, s1);
      const two = P.arity !== undefined ? P.arity > 1 : D1.length > 0 && typeof P(D1[0]) === 'function' && P(D1[0]) !== nothing;
      let ext = null, pairs = null;
      const f = (x) => {
        if (und(x)) return UNDEF;
        if (!two) {
          if (!ext) ext = D1.filter((d) => truth(P(d)) === true);
          const yes = ext.filter((d) => partOf(d, x));
          return yes.length > 0 && sum(yes) === x;
        }
        const h = (y) => {
          if (und(y)) return UNDEF;
          if (!pairs) {
            pairs = [];
            for (const a of D1) { const Pa = P(a); if (typeof Pa !== 'function' || Pa === nothing) continue; for (const b of domain(model, Pa.sort || s1)) if (truth(Pa(b)) === true) pairs.push([a, b]); }
          }
          const got = pairs.filter((p) => partOf(p[0], x) && partOf(p[1], y));
          return got.length > 0 && sum(got.map((p) => p[0])) === x && sum(got.map((p) => p[1])) === y;
        };
        h.sort = s1; h.arity = 1;
        return h;
      };
      f.sort = s1; f.arity = two ? 2 : 1;
      starred.set(P, f);
      return f;
    };
    return truth(ev(term, g0));
  }

  /* The members of a set the student has to tap: the values a one-place
     function is true of. The sort is read off the function where ty is left out. */
  function extension(term, model, ty, opts) {
    if (ty && typeof ty === 'object' && opts === undefined) { opts = ty; ty = null; }
    opts = opts || {};
    const f = evaluate(term, model, opts);
    if (f === false || f === nothing) return [];
    if (typeof f !== 'function') throw new Error('this is no set');
    if (!ty) ty = f.sort;
    if (!ty) { const t = inferSoft(ready(term, opts), analysis(ready(term, opts), model, opts).env); ty = t && BASIC(t.from) ? t.from : null; }
    if (!ty) throw new Error('nothing says what this set ranges over');
    return domain(model, ty).filter((x) => truth(f(x)) === true);
  }
  /* Why a quantified formula has its value: the value of its variable that
     settles it. A false ∀ has a counterexample, a true ∃ a witness, and either
     may have a value for which its scope is undefined. */
  function because(term, model, opts) {
    opts = opts || {};
    term = ready(term, opts);
    if (term.t !== 'quant') return null;
    const info = analysis(term, model, opts), g = opts.g || {};
    const at = (d) => run(term.body, model, opts, info, Object.assign({}, g, { [term.v]: d }));
    const dom = domain(model, sortOfVar(term, info)), bad = dom.find((d) => und(at(d)));
    if (bad !== undefined) return { v: term.v, value: bad, kind: 'undefined' };
    if (term.q === '∀') { const c = dom.find((d) => at(d) === false); return c === undefined ? null : { v: term.v, value: c, kind: 'counterexample' }; }
    const w = dom.find((d) => at(d) === true);
    return w === undefined ? null : { v: term.v, value: w, kind: 'witness' };
  }
  // a value as a golden file or a message writes it
  const show = (v) => (v === true ? 'T' : v === false ? 'F' : v === UNDEF ? '#' : typeof v === 'function' ? 'a function' : String(v));

  /* What is wrong with a model, as the parser's diagnostics are: a level, a
     path and a sentence. An error is a model no formula can be trusted in; a
     warning is a function with no value somewhere. opts.types adds the check
     that each constant is of the type the worksheet declares. */
  function issues(model, opts) {
    const out = [], say = (level, path, message) => out.push({ level, path, message });
    opts = opts || {};
    if (!model || typeof model !== 'object' || Array.isArray(model)) { say('error', '', 'a model is an object'); return out; }
    const NAME = /^[^\s+.,()[\]{}]+$/, seen = {};
    for (const k of SORTS) {
      if (model[k] === undefined) continue;
      if (!Array.isArray(model[k])) { say('error', k, '"' + k + '" is a list of names'); continue; }
      if (model[k].length > LIMITS[k]) say('error', k, model[k].length + ' in "' + k + '": the limit is ' + LIMITS[k]);
      if (sumsIn(model, k) && model[k].length > LIMITS.sums) say('error', k, model[k].length + ' atoms with their sums: the limit is ' + LIMITS.sums);
      model[k].forEach((a, n) => {
        const p = k + '[' + n + ']';
        if (typeof a !== 'string' || !NAME.test(a) || /^\d+$/.test(a)) say('error', p, JSON.stringify(a) + ' cannot be a name: a name has no space, +, full stop, comma or bracket, and is not a number');
        else if (seen[a]) say('error', p, a + ' is already in "' + seen[a] + '"');
        else seen[a] = k;
      });
    }
    if (model.sums !== undefined && model.sums !== true && model.sums !== false && ![].concat(model.sums).every((s) => s === 'e' || s === 'v')) say('error', 'sums', '"sums" is true, or a list of e and v');
    if (model.i !== undefined && !(Number.isInteger(model.i) && model.i >= 0)) say('error', 'i', '"i" is the last point of the time line, a whole number from 0');
    else if (model.i > LIMITS.i) say('error', 'i', 'a time line to ' + model.i + ': the limit is ' + LIMITS.i);
    const inTime = (x) => !isTime(x) || (Number.isInteger(model.i) && span(x)[0] <= span(x)[1] && span(x)[1] <= model.i);
    const placed = (x) => sortOf(model, x) !== null && inTime(x);
    const taken = {};
    const claim = (n, where) => {
      if (taken[n]) say('error', where + '.' + n, n + ' is in "' + taken[n] + '" too');
      else if (seen[n]) say('error', where + '.' + n, n + ' is the name of something in "' + seen[n] + '"');
      taken[n] = taken[n] || where;
    };
    for (const n of Object.keys(model.names || {})) {
      claim(n, 'names');
      if (!placed(model.names[n])) say('error', 'names.' + n, n + ' names ' + JSON.stringify(model.names[n]) + ', which is in no domain of the model');
    }
    const checkRows = (where, n, rows, min) => {
      const p = where + '.' + n; let ok = true;
      rows.forEach((r, k) => {
        if (r.length !== rows[0].length || r.length < min) { say('error', p + '[' + k + ']', 'the rows of ' + n + ' differ in length, or are too short'); ok = false; }
        r.forEach((x) => { if (!placed(x)) { say('error', p + '[' + k + ']', JSON.stringify(x) + ' is in no domain of the model'); ok = false; } });
      });
      if (ok && rows.length && !columns(model, rows)) { say('error', p, 'a column of ' + n + ' holds things of more than one sort'); ok = false; }
      return ok;
    };
    for (const n of Object.keys(model.preds || {})) {
      claim(n, 'preds');
      const p = model.preds[n]; if (typeof p === 'function') continue;
      if (!Array.isArray(p)) { say('error', 'preds.' + n, n + ' is a list of tuples'); continue; }
      checkRows('preds', n, rowsOf(p), 1);
    }
    for (const n of Object.keys(model.funcs || {})) {
      claim(n, 'funcs');
      const t = model.funcs[n];
      if (!t || typeof t !== 'object') { say('error', 'funcs.' + n, n + ' is a table: an object from argument to value, or a list of tuples that end in the value'); continue; }
      const rows = tableOf(t);
      if (!rows.length) { say('warn', 'funcs.' + n, n + ' has no value anywhere'); continue; }
      if (!checkRows('funcs', n, rows, 2)) continue;
      const args = rows.map((r) => keyOf(r.slice(0, -1)));
      if (new Set(args).size !== args.length) { say('error', 'funcs.' + n, n + ' has two values for one argument'); continue; }
      const cols = columns(model, rows).slice(0, -1);
      // every argument has a value, where the arguments are of sorts with a domain
      let all = [[]];
      try { for (const s of cols) { const d = domain(model, s); all = all.flatMap((a) => d.map((x) => a.concat([x]))); if (all.length > 4096) break; } } catch (x) { all = []; }
      const missing = all.length <= 4096 ? all.filter((a) => args.indexOf(keyOf(a)) === -1) : [];
      if (missing.length) say('warn', 'funcs.' + n, n + ' has no value for ' + missing.slice(0, 3).map((a) => a.join(', ')).join('; ') + (missing.length > 3 ? ' and ' + (missing.length - 3) + ' more' : ''));
    }
    if (opts.types) {
      const sig = signature(model);
      for (const n of Object.keys(sig)) {
        const want = opts.types[n]; if (want === undefined || want === null) continue;
        if (opts.constants && opts.constants[n] === undefined) continue;
        if (typeStr(readType(want)) !== typeStr(sig[n])) say('error', (model.names && n in model.names ? 'names.' : model.preds && n in model.preds ? 'preds.' : model.funcs && n in model.funcs ? 'funcs.' : '') + n, n + ' is declared of type ' + typeStr(readType(want)) + ' and the model makes it ' + typeStr(sig[n]));
      }
    }
    return out;
  }

  const MODEL_API = { UNDEF, LIMITS, evaluate, extension, because, domain, signature, sortOf, issues, show,
    atoms, sum, partOf, span, before, inside };
  if (typeof window !== 'undefined') window.ComposeModel = MODEL_API;
  if (typeof module !== 'undefined' && module.exports) module.exports = MODEL_API;
})();
