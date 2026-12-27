/* ============================================================================
   lingdown.js — the COMPOSE notes renderer. (Internal name only; the input
   format is NOT a dialect — it is the LaTeX formal semanticists already
   write, S14.)

   INPUT = a Markdown skeleton (# headings, blank-line paragraphs, *em*,
   **strong**, - lists, [^a] footnotes) with all linguistics content in LaTeX:

     Examples    \ex … \xe   ·   \pex … \a … \xe        (expex)
                 \ex. … \a. …                             (linguex)
                 \begin{exe} \ex … \begin{xlist} …        (gb4e)
                 judgments as leading tokens: * ? ?? # % ✓
                 labels \ex<lab> / \label{lab}; refs \ref{lab}, (\ref{lab})
     Glosses     \begingl \gla … // \glb … // \glft '…' // \endgl
     Trees       \Tree [.S [.NP …]]                        (qtree)
                 \begin{forest} [S{den} [NP …]] \end{forest}
     Denotation  \llbracket dog \rrbracket, \den{…}, \sv{…}, ⟦…⟧ (stmaryrd)
     Math        $…$, \(…\), $$…$$, \[…\] — \lambda, \forall, ⟨e,t⟩ …
     Derivations \begin{derivation}  ⟦expr⟧ = term : type  \end{derivation}
     AVMs        \begin{avm} attr: val (or attr & val \\) \end{avm}
     IPA         \textipa{…} (common tipa subset)
     Prose LaTeX \section{…}, \emph/\textit/\textbf/\textsc/\texttt,
                 itemize/enumerate, \footnote{…}, \href{#g.p}{label}

   Rendering is native (no KaTeX/MathJax): trees, examples, glosses and math
   reuse the same typesetting the app itself uses. Unknown commands degrade
   to visible source. All author text passes through escapeHtml (S5 audit).
   window.Lingdown = { render, renderInto, layoutWithin, mathHtml, inlineMd,
   parseDoc } — parseDoc is DOM-free and exported for node tests.
   ========================================================================== */
(function () {
  const SVGNS = 'http://www.w3.org/2000/svg';
  let UIDC = 0;

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---- logic / math notation → Unicode + sub/sup HTML --------------------- */
  // Commands go by their whole name (S191): \top is not \to and a p, and \infty,
  // which is not here, stays as it was written.
  const COMMANDS = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
    theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
    sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    forall: '∀', exists: '∃', neg: '¬', lnot: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨',
    to: '→', rightarrow: '→', leftrightarrow: '↔', Rightarrow: '⇒', Leftrightarrow: '⇔', mapsto: '↦',
    models: '⊨', vdash: '⊢', equiv: '≡', square: '□', Box: '□', Diamond: '◇', diamond: '◇',
    in: '∈', notin: '∉', subseteq: '⊆', subset: '⊂', cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅', setminus: '∖',
    leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '∼',
    sqsubseteq: '⊑', sqcap: '⊓', sqcup: '⊔', oplus: '⊕', otimes: '⊗', ast: '∗', star: '∗',
    top: '⊤', bot: '⊥', partial: '∂', circ: '∘', cdot: '·', times: '×', mid: '|', colon: ':',
    langle: '⟨', rangle: '⟩', llbracket: '⟦', rrbracket: '⟧',
    ldots: '…', dots: '…', cdots: '⋯', prime: '′', quad: ' ', qquad: '  ',
  };
  // what stands against the next letter: λx, ∀x, ¬run(x)
  const TIGHT = new Set(['lambda', 'forall', 'exists', 'iota', 'neg', 'lnot', 'square', 'Box', 'Diamond', 'diamond', 'partial']);
  // doesn't, Sam's: an apostrophe within a word, where a prime is P' or x'
  const apostrophes = (w) => w.replace(/([A-Za-z])'(?=[a-z])/g, '$1’');
  // [[every man]] is ⟦every man⟧. The brackets of a formula that happen to meet, as in
  // Ex[man(x) & Ay[love(x,y)]], stay brackets (S191).
  function denotationBrackets(src) {
    const s = src.split('');
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i] !== '[' || s[i + 1] !== '[' || /[\w'′)₀-₉]/.test(s[i - 1] || '')) continue;
      let d = 2, j = i + 2;
      for (; j < s.length; j++) { if (s[j] === '[') d++; else if (s[j] === ']' && --d === 1) break; }
      if (s[j] === ']' && s[j + 1] === ']') { s[i] = '⟦'; s[i + 1] = ''; s[j] = '⟧'; s[j + 1] = ''; }
    }
    return s.join('');
  }
  function mathHtml(raw) {
    let s = denotationBrackets(String(raw));
    s = s.replace(/⟦[^⟦⟧]*⟧/g, apostrophes);
    // arrows (longest first), before angle-bracket types
    s = s.replace(/<->/g, '↔').replace(/<=>/g, '↔').replace(/\|->/g, '↦').replace(/->/g, '→').replace(/=>/g, '⇒');
    // angle-bracket semantic types, innermost-out; x <= y and x < y are no types
    let prev;
    do { prev = s; s = s.replace(/<(?![=\s])([^<>]*)>/g, '⟨$1⟩'); } while (s !== prev);
    // \text{…} / \mathrm{…} / \mathcal{…} … unwrap to their content
    s = s.replace(/\\(?:text|mathrm|mathit|mathbf|mathcal|mathsf|textit|textrm)\{([^{}]*)\}/g, '$1');
    // thin/negative spaces + escaped braces
    s = s.replace(/\\[,;:!]/g, ' ').replace(/\\\{/g, '{').replace(/\\\}/g, '}');
    s = s.replace(/\\([A-Za-z]+)([ \t]*)/g, (m, name, sp) => (Object.prototype.hasOwnProperty.call(COMMANDS, name) ? COMMANDS[name] + (TIGHT.has(name) ? '' : sp) : m));
    // bare word forms, and the letters of the lexicon: Lx.run(x), Ax[…], Ex[…]
    s = s.replace(/(^|[^\\A-Za-z])(lambda|forall|exists|iota)\b[ \t]*/g, (m, b, name) => b + COMMANDS[name]);
    s = s.replace(/(^|[^\\A-Za-z0-9_])((?:L[A-Za-z](?:_?[0-9]+)?['′]*\.)+)/g, (m, b, run) => b + run.replace(/L(?=[A-Za-z])/g, (l, at) => (at === 0 || run[at - 1] === '.' ? 'λ' : l)));
    s = s.replace(/(^|[^\\A-Za-z0-9_])([AE])(?=[A-Za-z](?:_?[0-9]+)?['′]*\[)/g, (m, b, q) => b + (q === 'A' ? '∀' : '∃'));
    s = s.replace(/\{\}/g, '');
    s = s.replace(/([⟨⟦])[ \t]+/g, '$1').replace(/[ \t]+([⟩⟧])/g, '$1');
    // connectives
    s = s.replace(/\/\\/g, '∧').replace(/\\\//g, '∨');
    s = s.replace(/>=/g, '≥').replace(/<=/g, '≤').replace(/!=/g, '≠');
    s = s.replace(/~/g, (m, at, all) => (/[!=<>]/.test(all[at - 1] || '') ? m : '¬'));
    // escape any leftover specials, THEN add tag-based sub/sup
    s = escapeHtml(s);
    s = s.replace(/_\{([^}]*)\}/g, '<sub>$1</sub>').replace(/_([A-Za-z0-9'])/g, '<sub>$1</sub>');
    s = s.replace(/\^\{([^}]*)\}/g, '<sup>$1</sup>').replace(/\^([A-Za-z0-9'])/g, '<sup>$1</sup>');
    s = s.replace(/'/g, '′');
    return s;
  }

  /* ---- tipa → IPA (common subset; unknown characters pass through) ------- */
  const TIPA = {
    '@': 'ə', 'A': 'ɑ', 'E': 'ɛ', 'I': 'ɪ', 'O': 'ɔ', 'U': 'ʊ', 'V': 'ʌ', 'Y': 'ʏ',
    '&': 'æ', '9': 'œ', '2': 'ø', '7': 'ɤ', '1': 'ɨ', '0': 'ɵ', '6': 'ɐ', '3': 'ɜ',
    'S': 'ʃ', 'Z': 'ʒ', 'T': 'θ', 'D': 'ð', 'N': 'ŋ', 'R': 'ʁ', 'G': 'ɣ', 'B': 'β',
    'P': 'ʔ', '?': 'ʔ', 'H': 'ɥ', 'L': 'ʎ', 'M': 'ɱ', 'J': 'ɲ', 'W': 'ʍ', 'X': 'χ',
    ':': 'ː', '"': 'ˈ', '%': 'ˌ',
  };
  function tipaHtml(src) {
    let out = '';
    for (const ch of String(src)) out += TIPA[ch] !== undefined ? TIPA[ch] : ch;
    return '<span class="ld-ipa">' + escapeHtml(out) + '</span>';
  }

  /* ---- Leipzig glossing abbreviations (common subset) --------------------- */
  const LEIPZIG = {
    '1': 'first person', '2': 'second person', '3': 'third person',
    SG: 'singular', PL: 'plural', DU: 'dual', PAUC: 'paucal',
    NOM: 'nominative', ACC: 'accusative', GEN: 'genitive', DAT: 'dative',
    ERG: 'ergative', ABS: 'absolutive', INS: 'instrumental', LOC: 'locative',
    ABL: 'ablative', VOC: 'vocative', COM: 'comitative', PART: 'partitive',
    NEG: 'negation', PST: 'past', PRS: 'present', PRES: 'present', FUT: 'future',
    PFV: 'perfective', IPFV: 'imperfective', PRF: 'perfect', PROG: 'progressive',
    HAB: 'habitual', AOR: 'aorist', COND: 'conditional', SBJV: 'subjunctive',
    IMP: 'imperative', IND: 'indicative', IRR: 'irrealis', REAL: 'realis',
    M: 'masculine', F: 'feminine', N: 'neuter',
    DEF: 'definite', INDF: 'indefinite', ART: 'article', DET: 'determiner',
    DEM: 'demonstrative', POSS: 'possessive', AUX: 'auxiliary', COP: 'copula',
    REL: 'relative', COMP: 'complementizer', TOP: 'topic', FOC: 'focus',
    Q: 'question / interrogative', WH: 'wh-word', REFL: 'reflexive',
    RECP: 'reciprocal', CAUS: 'causative', PASS: 'passive', ACT: 'active',
    MID: 'middle', APPL: 'applicative', ANTIP: 'antipassive',
    PTCP: 'participle', INF: 'infinitive', GER: 'gerund', CVB: 'converb',
    NMLZ: 'nominalizer', VBZ: 'verbalizer', CL: 'classifier', CLF: 'classifier',
    DECL: 'declarative', SUBJ: 'subject', OBJ: 'object', ANIM: 'animate',
    INAN: 'inanimate', PROX: 'proximal', DIST: 'distal', EVID: 'evidential',
    MIR: 'mirative', EMPH: 'emphatic', HON: 'honorific', PL3: 'third person plural',
  };
  function expandAbbr(run) {
    if (LEIPZIG[run]) return LEIPZIG[run];
    let m = run.match(/^([123])(SG|PL|DU)$/);          // 3SG, 1PL …
    if (m) return LEIPZIG[m[1]] + ' ' + LEIPZIG[m[2]];
    const parts = []; let i = 0;                         // greedy multi-letter decomposition
    while (i < run.length) {
      let hit = null;
      for (let j = run.length; j >= i + 2; j--) { const sub = run.slice(i, j); if (LEIPZIG[sub]) { hit = [sub, j]; break; } }
      if (!hit && /[123]/.test(run[i])) hit = [run[i], i + 1];
      if (!hit) return null;                             // unknown → no tooltip (stay honest)
      parts.push(LEIPZIG[hit[0]]); i = hit[1];
    }
    return parts.join(' · ');
  }
  function glossAbbr(tok) {
    return escapeHtml(tok).replace(/([0-9]*[A-Z][A-Z0-9]*)/g, (m) => {
      const exp = expandAbbr(m);
      return '<span class="ld-sc' + (exp ? ' ld-gloss-known' : '') + '"' +
        (exp ? ' title="' + exp.replace(/"/g, '&quot;') + '"' : '') + '>' + m + '</span>';
    });
  }

  /* ---- per-render document context (cross-refs + footnotes) --------------- */
  function newCtx() {
    const uid = 'ld' + (++UIDC);
    return {
      uid, labels: {}, exSeq: 0, exNum: 0, parentNum: 0, subLetter: 0,
      fnDefs: {}, footnotes: [], fnByLabel: {}, noFn: false,
      fnRef(id, text) {
        if (this.fnByLabel[id] != null) return this.fnByLabel[id];
        const num = this.footnotes.length + 1; this.fnByLabel[id] = num;
        this.footnotes.push({ num, text: text || '', backOnce: id }); return num;
      },
      fnInline(text) { const num = this.footnotes.length + 1; this.footnotes.push({ num, text }); return num; },
    };
  }

  /* ---- inline layer: Markdown skeleton + LaTeX text commands (S14) -------- */
  function inlineMd(text, ctx) {
    // What is typeset is held aside and put back at the end. One may stand in another,
    // $x$ in an \emph in a \footnote (S191), so each keeps its source as well: a note
    // is typeset at the end of the document, from what was written.
    const stash = [], srcs = [];
    const HELD = /\u0000(\d+)\u0000/g;
    const back = (list) => (x) => { let t = x; while (t.search(HELD) >= 0) t = t.replace(HELD, (m, i) => list[+i]); return t; };
    const put = back(stash), written = back(srcs);
    const hold = (html, src) => { stash.push(html); srcs.push(src); return '\u0000' + (stash.length - 1) + '\u0000'; };
    let s = String(text).replace(/\u0000/g, '');
    // \* \$ \% … are the signs themselves
    s = s.replace(/\\([*$%&#_])/g, (m, c) => hold(escapeHtml(c), m));
    // protected spans first, so their contents are never reinterpreted
    const math = (c) => '<span class="ld-math">' + mathHtml(written(c)) + '</span>';
    s = s.replace(/\$([^$]+)\$/g, (m, c) => hold(math(c), m));
    s = s.replace(/\\\(([\s\S]+?)\\\)/g, (m, c) => hold(math(c), m));
    s = s.replace(/\\llbracket([\s\S]+?)\\rrbracket/g, (m, c) => hold(math('⟦' + c.trim() + '⟧'), m));
    s = s.replace(/\\(?:den|sv)\{((?:[^{}]|\{[^{}]*\})*)\}/g, (m, c) => hold(math('⟦' + c.trim() + '⟧'), m));
    s = s.replace(/\\textipa\{([^{}]*)\}/g, (m, c) => hold(tipaHtml(written(c)), m));
    // S103: in a code span, ^w, ^w' and ^{…} are superscripts (⟦α⟧^w), as they read
    const supIn = (h) => h.replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>').replace(/\^([A-Za-z0-9]+'*)/g, '<sup>$1</sup>');
    s = s.replace(/`([^`]+)`/g, (m, c) => hold('<code>' + supIn(escapeHtml(written(c))) + '</code>', m));
    // text commands, from the inside out
    const TEXT = { emph: ['<em>', '</em>'], textit: ['<em>', '</em>'], textbf: ['<strong>', '</strong>'], textsc: ['<span class="ld-sc">', '</span>'], texttt: ['<code>', '</code>'] };
    let prev;
    do { prev = s; s = s.replace(/\\(emph|textit|textbf|textsc|texttt)\{([^{}]*)\}/g, (m, k, c) => hold(TEXT[k][0] + escapeHtml(c) + TEXT[k][1], m)); } while (s !== prev);
    // \href{#g.p}{label}: a link to a derivation (S10 anchors)
    s = s.replace(/\\href\{#([^}]*)\}\{([^}]*)\}/g, (m, tgt, label) =>
      hold('<a class="ld-deriv-link" href="#' + escapeHtml(written(tgt)).replace(/"/g, '&quot;') + '">' + escapeHtml(label || tgt) + '</a>', m));
    if (ctx && !ctx.noFn) {
      // \footnote{…} (LaTeX) and ^[…] / [^id] (skeleton)
      const mark = (num) => '<sup class="ld-fn-ref"><a id="' + ctx.uid + '-fnref-' + num + '" data-target="' + ctx.uid + '-fn-' + num + '">' + num + '</a></sup>';
      s = s.replace(/\\footnote\{([^{}]*)\}/g, (m, t) => hold(mark(ctx.fnInline(written(t).trim())), m));
      s = s.replace(/\^\[([^\]]+)\]/g, (m, t) => hold(mark(ctx.fnInline(written(t).trim())), m));
      s = s.replace(/\[\^([\w-]+)\]/g, (m, id) => hold(mark(ctx.fnRef(id, ctx.fnDefs[id] || '')), m));
    }
    if (ctx) {
      // \getfullref{lab} → "(3)" · \ref{lab} / \getref{lab} → "3"
      s = s.replace(/\\getfullref\{([\w:.-]+)\}/g, (m, lab) => ctx.labels[lab]
        ? hold('<a class="ld-xref" data-target="' + ctx.labels[lab].anchor + '">(' + ctx.labels[lab].display + ')</a>', m) : m);
      s = s.replace(/\\(?:ref|getref)\{([\w:.-]+)\}/g, (m, lab) => ctx.labels[lab]
        ? hold('<a class="ld-xref" data-target="' + ctx.labels[lab].anchor + '">' + ctx.labels[lab].display + '</a>', m) : m);
    }
    s = escapeHtml(s);
    s = s.replace(/\*\*((?:[^*]|\*(?!\*)[^*]+\*(?!\*))+)\*\*/g, '<strong>$1</strong>'); // S205: italics may stand inside
    s = s.replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>');
    return put(s);
  }

  /* ======================== TREES ======================================== */
  function parseBracket(src) {
    let i = 0; const n = src.length;
    const ws = () => { while (i < n && /\s/.test(src[i])) i++; };
    function parseNode() {
      ws(); if (src[i] !== '[') return null; i++; ws();
      let label = '';
      while (i < n && !/[\s\[\]{]/.test(src[i])) label += src[i++];
      if (label.charAt(0) === '.') label = label.slice(1); // qtree \Tree [.S …] form
      let den = null;
      if (src[i] === '{') { i++; den = ''; let d = 1; while (i < n && d > 0) { const ch = src[i]; if (ch === '{') d++; else if (ch === '}') { d--; if (d === 0) { i++; break; } } den += ch; i++; } }
      const node = { label, den, children: [], terminal: null, roof: false };
      let buf = '';
      const flush = () => {
        let t = buf.trim(); buf = '';
        if (!t) return;
        let roof = false;
        if (/^<.*>$/.test(t)) { roof = true; t = t.slice(1, -1).trim(); }
        if (node.children.length === 0 && node.terminal === null) { node.terminal = t; node.roof = roof; }
        else node.children.push({ label: '', den: null, children: [], terminal: t, roof });
      };
      while (i < n) {
        ws();
        if (src[i] === ']') { i++; break; }
        if (src[i] === '[') { flush(); const c = parseNode(); if (c) node.children.push(c); }
        else { let tok = ''; while (i < n && src[i] !== '[' && src[i] !== ']') tok += src[i++]; buf += tok; }
      }
      flush();
      return node;
    }
    return parseNode();
  }

  function treeDom(node) {
    const el = document.createElement('div'); el.className = 'ld-node';
    const box = document.createElement('div'); box.className = 'ld-box';
    if (node.label === '' && node.terminal != null) {
      box.classList.add('ld-word'); box.innerHTML = mathHtml(apostrophes(node.terminal));
      el.appendChild(box); return el;
    }
    let inner = '';
    if (node.label !== '') inner += '<span class="ld-cat">' + mathHtml(node.label) + '</span>';
    if (node.den) inner += '<span class="ld-den">' + mathHtml(node.den) + '</span>';
    box.innerHTML = inner || '&middot;';
    el.appendChild(box);
    let kids = node.children.slice();
    if (node.terminal != null) kids = [{ label: '', den: null, children: [], terminal: node.terminal, roof: node.roof }];
    if (kids.length) {
      const row = document.createElement('div'); row.className = 'ld-children';
      kids.forEach((k) => { const ke = treeDom(k); if (k.roof && k.label === '') ke.dataset.roof = '1'; /* the roof is over the words, not over their phrase */ row.appendChild(ke); });
      el.appendChild(row);
    }
    return el;
  }

  function svgEl(tag, attrs) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  function layoutTree(tree) {
    const forest = tree.querySelector('.ld-forest');
    const svg = tree.querySelector('.ld-edges');
    if (!forest || !svg) return;
    const fr = forest.getBoundingClientRect();
    if (fr.width === 0) return;
    const W = forest.scrollWidth, H = forest.scrollHeight;
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    forest.querySelectorAll('.ld-node').forEach((nd) => {
      const kids = nd.querySelector(':scope > .ld-children');
      if (!kids) return;
      const pb = nd.querySelector(':scope > .ld-box').getBoundingClientRect();
      const px = pb.left + pb.width / 2 - fr.left, py = pb.bottom - fr.top;
      kids.querySelectorAll(':scope > .ld-node').forEach((ch) => {
        const cb = ch.querySelector(':scope > .ld-box').getBoundingClientRect();
        const ctop = cb.top - fr.top;
        if (ch.dataset.roof) {
          const l = cb.left - fr.left + 2, r = cb.right - fr.left - 2;
          svg.appendChild(svgEl('path', { d: 'M' + px + ' ' + py + ' L' + l + ' ' + ctop + ' L' + r + ' ' + ctop + ' Z', class: 'ld-roof' }));
        } else {
          const cx = cb.left + cb.width / 2 - fr.left;
          svg.appendChild(svgEl('line', { x1: px, y1: py, x2: cx, y2: ctop }));
        }
      });
    });
  }

  function renderTree(src) {
    const node = parseBracket(src);
    const tree = document.createElement('div'); tree.className = 'ld-tree';
    const forest = document.createElement('div'); forest.className = 'ld-forest';
    const svg = svgEl('svg', { class: 'ld-edges' });
    forest.appendChild(svg);
    if (node) forest.appendChild(treeDom(node));
    tree.appendChild(forest);
    return tree;
  }

  /* ======================== EXAMPLES ===================================== */
  // Prescan: assign continuous numbers + labels + anchors, return a model.
  /* ---- example numbering (pass 1) + rendering --------------------------- */
  function numberExamples(items, ctx) {
    items.forEach((it) => {
      if (it.sub) {
        ctx.subLetter += 1;
        const L = String.fromCharCode(96 + ctx.subLetter);
        it.shown = L + '.'; it.display = (ctx.parentNum || ctx.exNum) + L;
      } else {
        ctx.exNum += 1; ctx.parentNum = ctx.exNum; ctx.subLetter = 0;
        it.shown = '(' + ctx.exNum + ')'; it.display = '' + ctx.exNum;
      }
      it.anchor = ctx.uid + '-ex-' + (++ctx.exSeq);
      if (it.label) ctx.labels[it.label] = { display: it.display, anchor: it.anchor };
    });
  }
  function renderExamplesModel(items, ctx) {
    const wrap = document.createElement('div'); wrap.className = 'ld-ex';
    items.forEach((it) => {
      const row = document.createElement('div'); row.className = 'ld-ex-row' + (it.sub ? ' sub' : '');
      row.id = it.anchor;
      row.innerHTML = '<span class="ld-ex-num">' + it.shown + '</span>' +
        '<span class="ld-ex-judge">' + escapeHtml(it.judge) + '</span>' +
        '<span class="ld-ex-txt">' + inlineMd(it.text, ctx) + '</span>';
      if (it.gloss) row.querySelector('.ld-ex-txt').appendChild(renderGlossModel(it.gloss));
      wrap.appendChild(row);
    });
    return wrap;
  }

  /* ======================== GLOSSES ====================================== */
  function renderGlossModel(g) {
    const wrap = document.createElement('div'); wrap.className = 'ld-gloss';
    const srcToks = String(g.src || '').trim().split(/\s+/);
    const glToks = String(g.gl || '').trim().split(/\s+/);
    const cols = Math.max(srcToks.length, glToks.length);
    const grid = document.createElement('div'); grid.className = 'ld-gloss-grid';
    for (let c = 0; c < cols; c++) {
      const cell = document.createElement('div'); cell.className = 'ld-gloss-col';
      cell.innerHTML = '<span class="ld-gloss-s">' + inlineMd(srcToks[c] || '') + '</span>' +
        '<span class="ld-gloss-g">' + glossAbbr(glToks[c] || '') + '</span>';
      grid.appendChild(cell);
    }
    wrap.appendChild(grid);
    if (g.trans) { const t = document.createElement('div'); t.className = 'ld-gloss-t'; t.innerHTML = '‘' + inlineMd(g.trans) + '’'; wrap.appendChild(t); }
    return wrap;
  }

  /* ======================== DERIVATIONS ================================== */
  function renderDeriv(src) {
    const wrap = document.createElement('div'); wrap.className = 'ld-deriv';
    src.split('\n').forEach((raw) => {
      if (!raw.trim()) { const sp = document.createElement('div'); sp.className = 'ld-deriv-gap'; wrap.appendChild(sp); return; }
      const indent = (raw.match(/^\s*/)[0] || '').length;
      let expr = raw.trim().replace(/\s{2,}/g, ' '), type = null;
      const m = expr.match(/^(.*\S)\s+:\s+(\S.*)$/);
      if (m) { expr = m[1]; type = m[2]; }
      const row = document.createElement('div'); row.className = 'ld-deriv-row';
      if (indent) row.style.paddingLeft = (indent * 0.55) + 'em';
      row.innerHTML = '<span class="ld-deriv-e">' + mathHtml(expr) + '</span>' +
        (type !== null ? '<span class="ld-deriv-t">' + mathHtml(type) + '</span>' : '');
      wrap.appendChild(row);
    });
    return wrap;
  }

  /* ======================== AVM ========================================== */
  function parseAvm(str) {
    let s = str.trim();
    if (s[0] !== '[') s = '[' + s + ']';
    let i = 0;
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    function block() {
      ws(); if (s[i] === '[') i++; const rows = [];
      while (i < s.length) {
        ws(); if (s[i] === ']') { i++; break; }
        let attr = '';
        while (i < s.length && s[i] !== ':' && s[i] !== ']' && s[i] !== '[') attr += s[i++];
        attr = attr.trim();
        if (s[i] === ':') { i++; ws(); }
        let val;
        if (s[i] === '[') val = block();
        else { let v = ''; while (i < s.length && s[i] !== '\n' && s[i] !== ']' && s[i] !== '[') v += s[i++]; val = v.trim(); }
        if (attr || (typeof val === 'string' ? val : val.length)) rows.push([attr, val]);
      }
      return rows;
    }
    return block();
  }
  function avmDom(rows) {
    const m = document.createElement('div'); m.className = 'ld-avm';
    rows.forEach(([a, v]) => {
      const r = document.createElement('div'); r.className = 'ld-avm-row';
      const an = document.createElement('span'); an.className = 'ld-avm-attr'; an.innerHTML = glossAbbr(a);
      const vn = document.createElement('span'); vn.className = 'ld-avm-val';
      if (Array.isArray(v)) vn.appendChild(avmDom(v)); else vn.innerHTML = mathHtml(v);
      r.appendChild(an); r.appendChild(vn); m.appendChild(r);
    });
    return m;
  }

  /* ======================== BLOCK DISPATCH + MARKDOWN ==================== */
  function renderBlock(p, ctx) {
    try {
      if (p.type === 'tree') return renderTree(p.body);
      if (p.type === 'ex') return renderExamplesModel(p.items, ctx);
      if (p.type === 'gloss') return renderGlossModel(p.gl);
      if (p.type === 'deriv') return renderDeriv(p.body);
      if (p.type === 'avm') { const w = document.createElement('div'); w.className = 'ld-avm-wrap'; w.appendChild(avmDom(parseAvm(p.body))); return w; }
      if (p.type === 'mathblock') { const d = document.createElement('div'); d.className = 'ld-math ld-math-display'; d.innerHTML = mathHtml(p.body); return d; }
    } catch (e) { /* fall through to visible source */ }
    const pre = document.createElement('pre'); pre.className = 'ld-code'; pre.textContent = p.body || ''; return pre;
  }

  // LaTeX prose niceties → the Markdown skeleton renderMarkdown understands. A heading
  // is a block of its own (S191), whatever stands on the lines round it.
  const inCode = (all, at) => { const from = all.lastIndexOf('\n', at - 1) + 1; return (all.slice(from, at).split('`').length - 1) % 2 === 1; };
  function preprocessProse(text) {
    const HEADS = { section: '#', subsection: '##', subsubsection: '###' };
    return String(text)
      .replace(/^[ \t]*\\(section|subsection|subsubsection)\*?\{((?:[^{}]|\{[^{}]*\})*)\}[ \t]*/gm, (m, k, t) => '\n' + HEADS[k] + ' ' + t + '\n')
      .replace(/^(#{1,3}[ \t]+\S.*)$/gm, '\n$1\n')
      .replace(/\\(?:item(?![A-Za-z])|(?:begin|end)\{(?:itemize|enumerate)\})/g, (m, at, all) => (inCode(all, at) ? m : '\n' + m + (m === '\\item' ? '' : '\n')))
      // an enumerate is numbered (S181); the line before a list stays apart from it
      .replace(/^[ \t]*\\begin\{enumerate\}([\s\S]*?)\\end\{enumerate\}/gm, (m, body) => { let n = 0; return '\n' + body.replace(/^[ \t]*\\item\s+/gm, () => (++n) + '. ').replace(/\n\s*\n/g, '\n').trim() + '\n'; })
      .replace(/^[ \t]*\\begin\{itemize\}([\s\S]*?)\\end\{itemize\}/gm, (m, body) => '\n' + body.replace(/^[ \t]*\\item\s+/gm, '- ').replace(/\n\s*\n/g, '\n').trim() + '\n')
      .replace(/^[ \t]*\\noindent(?![A-Za-z])[ \t]*/gm, '');
  }

  // S181: a block whose first line is "- item" or "1. item" is a list. A line without
  // a mark of its own goes on with the item above it.
  function listItems(lines) {
    const first = lines[0].trim(), num = /^(\d{1,2})[.)]\s/.exec(first), mark = num ? /^\d{1,2}[.)]\s+/ : /^[-*]\s+/;
    if (!mark.test(first)) return null;
    const out = [];
    lines.forEach((l) => { const t = l.trim(); if (mark.test(t)) out.push(t.replace(mark, '')); else if (t) out[out.length - 1] += ' ' + t; });
    out.numbered = !!num; out.start = num ? Number(num[1]) : 1;
    return out;
  }

  // The blocks of a stretch of prose, in order (DOM-free). A list may stand right
  // under a line of text; a number does only from 1, since a year can start a line.
  function proseBlocks(text) {
    const out = [];
    const block = (t) => {
      const h = /^(#{1,3})\s+([\s\S]+)/.exec(t);
      if (h) { out.push({ type: 'h' + h[1].length, text: h[2] }); return; }
      const lines = t.split('\n'), items = listItems(lines);
      if (items) { out.push({ type: items.numbered ? 'ol' : 'ul', items: items.slice(), start: items.start }); return; }
      const at = lines.findIndex((l, i) => i > 0 && /^\s*(?:-|1[.)])\s+\S/.test(l));
      if (at > 0) { block(lines.slice(0, at).join('\n')); block(lines.slice(at).join('\n')); return; }
      out.push({ type: 'p', text: t.replace(/\n/g, ' ') });
    };
    preprocessProse(text).split(/\n[ \t]*\n+/).forEach((b) => { const t = b.trim(); if (t) block(t); });
    return out;
  }

  function renderMarkdown(text, root, ctx) {
    proseBlocks(text).forEach((b) => {
      if (b.items) {
        const el = document.createElement(b.type); el.className = b.type === 'ol' ? 'ld-ul ld-ol' : 'ld-ul';
        if (b.type === 'ol' && b.start !== 1) el.setAttribute('start', b.start);
        b.items.forEach((x) => { const li = document.createElement('li'); li.innerHTML = inlineMd(x, ctx); el.appendChild(li); });
        root.appendChild(el); return;
      }
      const el = document.createElement(b.type === 'p' ? 'p' : 'div'); el.className = 'ld-' + b.type;
      el.innerHTML = inlineMd(b.text, ctx); root.appendChild(el);
    });
  }

  // pull "[^id]: text" definition lines out of a prose part, into ctx.fnDefs
  function stripFnDefs(text, ctx) {
    return text.split('\n').filter((l) => {
      const m = l.match(/^\s*\[\^([\w-]+)\]:\s*(.*)$/);
      if (m) { ctx.fnDefs[m[1]] = m[2]; return false; }
      return true;
    }).join('\n');
  }

  function renderFootnotes(ctx) {
    const wrap = document.createElement('div'); wrap.className = 'ld-footnotes';
    const hr = document.createElement('div'); hr.className = 'ld-fn-rule'; wrap.appendChild(hr);
    ctx.noFn = true;
    ctx.footnotes.forEach((fn) => {
      const row = document.createElement('div'); row.className = 'ld-fn'; row.id = ctx.uid + '-fn-' + fn.num;
      row.innerHTML = '<span class="ld-fn-n">' + fn.num + '</span>' +
        '<span class="ld-fn-b">' + inlineMd(fn.text || '', ctx) +
        ' <a class="ld-fn-back" data-target="' + ctx.uid + '-fnref-' + fn.num + '" title="Back to text">↩</a></span>';
      wrap.appendChild(row);
    });
    ctx.noFn = false;
    return wrap;
  }

  /* ============= LaTeX-aware document scanner (S14, DOM-free) ============ */
  // judgments may be glued to the text (*Every hobbit sleep) — real expex
  // habit; single * guards against ** so bold markup can't be eaten
  const EX_JUDGE = /^(\*\?|\?\*|\?\?|\*(?!\*)|\?|#|%|✓|!)\s*(?=\S)/;
  function exItem(sub, raw) {
    const item = { sub: !!sub, judge: '', text: '', label: null, gloss: null };
    let t = String(raw || '').trim();
    const lm = t.match(/^<([\w:.-]+)>\s*/);
    if (lm) { item.label = lm[1]; t = t.slice(lm[0].length); }
    t = t.replace(/\\label\{([\w:.-]+)\}\s*/g, (m, l) => { if (!item.label) item.label = l; return ''; });
    const jm = t.match(EX_JUDGE);
    if (jm) { item.judge = jm[1]; t = t.slice(jm[0].length); }
    item.text = t.trim();
    return item;
  }
  function parseGl(body) {
    const g = { src: '', gl: '', trans: null };
    let m;
    if ((m = body.match(/\\gla\s+([\s\S]*?)\/\//))) g.src = m[1].trim();
    if ((m = body.match(/\\glb\s+([\s\S]*?)\/\//))) g.gl = m[1].trim();
    if ((m = body.match(/\\glft\s+([\s\S]*?)\/\//))) g.trans = m[1].trim().replace(/^['"‘’“”]+|['"‘’“”]+$/g, '');
    return g;
  }
  function glossFromChunk(item, chunk) {
    const gm = chunk.match(/\\begingl([\s\S]*?)\\endgl/);
    if (gm) item.gloss = parseGl(gm[1]);
    return item;
  }
  // What opens or closes a block gets a line of its own (S191), so that \ex … \xe and
  // \begin{forest} … \end{forest} may be written on one line, as in a handout.
  const ENVS = 'exe|xlist|forest|derivation|deriv|avm';
  function onOwnLines(md) {
    const own = new RegExp('\\\\(?:xe(?![A-Za-z])|begingl(?![A-Za-z])|endgl(?![A-Za-z])|(?:begin|end)\\{(?:' + ENVS + ')\\})', 'g');
    let s = String(md).replace(/\r\n?/g, '\n').replace(own, (m, at, all) => {
      if (inCode(all, at)) return m;
      const before = all.slice(all.lastIndexOf('\n', at - 1) + 1, at), after = all.slice(at + m.length).split('\n', 1)[0];
      return (before.trim() ? '\n' : '') + m + (after.trim() ? '\n' : '');
    });
    // in an exe, each \ex begins a line
    s = s.replace(/\\begin\{exe\}[\s\S]*?\\end\{exe\}/g, (m) => m.replace(/[ \t]+(?=\\ex\s)/g, '\n'));
    return s;
  }
  function parseDoc(md) {
    const out = [];
    const lines = onOwnLines(md).split('\n');
    let prose = [];
    const flush = () => { if (prose.join('\n').trim()) out.push({ type: 'prose', text: prose.join('\n') }); prose = []; };
    let i = 0; const n = lines.length;
    const until = (endRe) => { const buf = []; while (i < n && !endRe.test(lines[i])) buf.push(lines[i++]); i++; return buf.join('\n'); };
    const bracketDepth = (str) => { let d = 0; for (const ch of str) { if (ch === '[') d++; else if (ch === ']') d--; } return d; };
    while (i < n) {
      const line = lines[i]; const t = line.trim(); let m;
      // ---- expex \pex … \a … \xe -----------------------------------------
      if ((m = t.match(/^\\pex(?:<([\w:.-]+)>)?\s*(.*)$/))) {
        flush(); i++;
        const body = (m[2] || '') + '\n' + until(/^\s*\\xe\b/);
        const items = [];
        const chunks = ('\n' + body).split(/\s\\a(?![A-Za-z.])\s*/);
        const main = exItem(false, (m[1] ? '<' + m[1] + '> ' : '') + chunks[0].trim());
        glossFromChunk(main, chunks[0] || '');
        if (main.gloss) main.text = main.text.replace(/\\begingl[\s\S]*$/, '').trim();
        items.push(main);
        for (let k = 1; k < chunks.length; k++) {
          const it = exItem(true, chunks[k].replace(/\\begingl[\s\S]*?\\endgl/, '').trim());
          glossFromChunk(it, chunks[k]);
          items.push(it);
        }
        out.push({ type: 'ex', items });
        continue;
      }
      // ---- expex \ex … \xe (NOT linguex "\ex.") ----------------------------
      if ((m = t.match(/^\\ex(?:<([\w:.-]+)>)?(?![a-zA-Z.])\s*(.*)$/))) {
        flush(); i++;
        const body = ((m[2] || '') + '\n' + until(/^\s*\\xe\b/)).trim();
        const item = exItem(false, (m[1] ? '<' + m[1] + '> ' : '') + body.replace(/\\begingl[\s\S]*?\\endgl/, '').replace(/\n+/g, ' ').trim());
        glossFromChunk(item, body);
        out.push({ type: 'ex', items: [item] });
        continue;
      }
      // ---- linguex \ex. … \a. … --------------------------------------------
      if (/^\\ex\./.test(t)) {
        flush();
        const items = [exItem(false, t.replace(/^\\ex\.\s*/, ''))];
        i++;
        while (i < n && /^\s*\\[a-z]\.\s/.test(lines[i])) { items.push(exItem(true, lines[i].trim().replace(/^\\[a-z]\.\s*/, ''))); i++; }
        out.push({ type: 'ex', items });
        continue;
      }
      // ---- gb4e \begin{exe} … \end{exe} -------------------------------------
      if (/^\\begin\{exe\}/.test(t)) {
        flush(); i++;
        const body = until(/^\s*\\end\{exe\}/);
        const items = []; let sub = false;
        body.split('\n').forEach((l) => {
          const s2 = l.trim();
          if (/^\\begin\{xlist\}/.test(s2)) { sub = true; return; }
          if (/^\\end\{xlist\}/.test(s2)) { sub = false; return; }
          const em = s2.match(/^\\ex\s+(.*)$/);
          if (em) items.push(exItem(sub, em[1]));
          else if (s2 && items.length) items[items.length - 1].text += ' ' + s2;
        });
        if (items.length) out.push({ type: 'ex', items });
        continue;
      }
      // ---- standalone gloss --------------------------------------------------
      if (/^\\begingl\b/.test(t)) {
        flush(); i++;
        out.push({ type: 'gloss', gl: parseGl(until(/^\s*\\endgl\b/)) });
        continue;
      }
      // ---- trees: qtree \Tree [.S …] and forest ------------------------------
      if (/^\\Tree\b/.test(t)) {
        flush();
        let buf = line.replace(/^\s*\\Tree\s*/, ''); i++;
        while (i < n && (bracketDepth(buf) > 0 || !buf.trim())) { buf += '\n' + lines[i]; i++; }
        out.push({ type: 'tree', body: buf });
        continue;
      }
      if (/^\\begin\{forest\}/.test(t)) {
        flush(); i++;
        let body = until(/^\s*\\end\{forest\}/);
        const first = body.indexOf('[');
        if (first > 0) body = body.slice(first); // strip forest option preamble
        out.push({ type: 'tree', body });
        continue;
      }
      // ---- derivations / avm / display math ----------------------------------
      if (/^\\begin\{(derivation|deriv)\}/.test(t)) {
        flush(); i++;
        out.push({ type: 'deriv', body: until(/^\s*\\end\{(derivation|deriv)\}/) });
        continue;
      }
      if (/^\\begin\{avm\}/.test(t)) {
        flush(); i++;
        let body = until(/^\s*\\end\{avm\}/);
        body = body.replace(/\\\\/g, '\n').replace(/[ \t]*&[ \t]*/g, ' : ');
        out.push({ type: 'avm', body });
        continue;
      }
      if (/^\$\$/.test(t)) {
        flush();
        let rest = t.replace(/^\$\$\s*/, '');
        if (/\$\$\s*$/.test(rest) && rest.replace(/\$\$\s*$/, '').trim()) { out.push({ type: 'mathblock', body: rest.replace(/\$\$\s*$/, '').trim() }); i++; continue; }
        i++;
        const body = (rest ? rest + '\n' : '') + until(/\$\$\s*$/);
        out.push({ type: 'mathblock', body: body.trim() });
        continue;
      }
      if (/^\\\[/.test(t)) {
        flush();
        let rest = t.replace(/^\\\[\s*/, '');
        if (/\\\]\s*$/.test(rest)) { out.push({ type: 'mathblock', body: rest.replace(/\\\]\s*$/, '').trim() }); i++; continue; }
        i++;
        const body = (rest ? rest + '\n' : '') + until(/\\\]\s*$/);
        out.push({ type: 'mathblock', body: body.trim() });
        continue;
      }
      prose.push(line); i++;
    }
    flush();
    return out;
  }

  function render(md) {
    const ctx = newCtx();
    const root = document.createElement('div'); root.className = 'ld-doc';
    root.dataset.uid = ctx.uid;
    const parts = parseDoc(md);
    // pass 1 — number examples (fills labels both ways) + pull footnote defs
    parts.forEach((p) => {
      if (p.type === 'ex') numberExamples(p.items, ctx);
      else if (p.type === 'prose') p.text = stripFnDefs(p.text, ctx);
    });
    // pass 2 — render
    parts.forEach((p) => {
      if (p.type === 'prose') renderMarkdown(p.text, root, ctx);
      else root.appendChild(renderBlock(p, ctx));
    });
    if (ctx.footnotes.length) root.appendChild(renderFootnotes(ctx));
    return root;
  }

  function layoutWithin(el) { el.querySelectorAll('.ld-tree').forEach(layoutTree); }

  // gentle in-container scroll to a cross-ref / footnote target (no scrollIntoView)
  function scrollToTarget(root, id) {
    const t = root.querySelector('#' + (window.CSS && CSS.escape ? CSS.escape(id) : id));
    if (!t) return;
    let sc = t.parentElement;
    while (sc && sc !== document.body) {
      const o = getComputedStyle(sc).overflowY;
      if ((o === 'auto' || o === 'scroll') && sc.scrollHeight > sc.clientHeight + 2) break;
      sc = sc.parentElement;
    }
    if (sc && sc !== document.body) {
      const sr = sc.getBoundingClientRect(), tr = t.getBoundingClientRect();
      sc.scrollTop += (tr.top - sr.top) - 28;
    }
    t.classList.remove('ld-flash'); void t.offsetWidth; t.classList.add('ld-flash');
    setTimeout(() => t.classList.remove('ld-flash'), 1300);
  }

  function renderInto(md, container) {
    container.innerHTML = '';
    const el = render(md); container.appendChild(el);
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-target]');
      if (a && el.contains(a)) { e.preventDefault(); scrollToTarget(el, a.getAttribute('data-target')); }
    });
    requestAnimationFrame(() => layoutWithin(el));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layoutWithin(el));
    return el;
  }

  if (typeof window !== 'undefined') {
    let raf;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => document.querySelectorAll('.ld-tree').forEach(layoutTree));
    });
    window.Lingdown = { render, renderInto, layoutWithin, mathHtml, inlineMd, parseDoc };
  }
  if (typeof module !== 'undefined' && module.exports) {
    // DOM-free surface for node tests (W13-style footer)
    module.exports = { parseDoc, mathHtml, tipaHtml, listItems, preprocessProse, proseBlocks, inlineMd, newCtx };
  }
})();
