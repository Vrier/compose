/* ===========================================================================
   Shared UI atoms: notation rendering, symbol palette, expression input,
   feedback, type badge.  Exported to window for the views/app to consume.
   ========================================================================= */
const { useState, useEffect, useRef, useCallback } = React;
const E = window.LC;
const SPEECH = window.LCSpeech || { termToSpeech: () => '', typeToSpeech: () => '' };

/* tiny localStorage helpers shared across all view/editor/app scripts.
   Student assignment builds set COMPOSE_CONFIG.assignment.island so each
   distributed assignment keeps its own isolated progress ("its own island"). */
const LC_NS = (function () {
  try {
    const a = window.COMPOSE_CONFIG && window.COMPOSE_CONFIG.assignment;
    if (a && a.island) return a.island + ':';            // assignment (hosted /v page, curated library) → its own island
    const b = window.COMPOSE_BUILD && window.COMPOSE_BUILD.id;
    return b ? ('build-' + b + ':') : '';                 // each prebuilt build keeps its own store
  } catch (e) { return ''; }
})();
function load(key, fallback) { try { const v = localStorage.getItem(LC_NS + key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } }
function save(key, val) { try { localStorage.setItem(LC_NS + key, JSON.stringify(val)); } catch (e) {} }

/* render a parsed AST (or source string) as journal-style HTML */
function Notation({ ast, src, type, className, syntax }) {
  const node = React.useMemo(() => {
    if (ast) return ast;
    // S91: a worksheet read from a Lambda Calculator file reads by that program's conventions
    if (src != null && syntax === 'lc') { const r = E.tryParse(src, undefined, { syntax: 'lc' }); return r.ok ? r.ast : null; }
    if (src != null) { try { return E.parse(E.asciiToUnicode(src)); } catch (e) { return null; } }
    return null;
  }, [ast, src, syntax]);
  const html = React.useMemo(
    () => (node ? E.toHTML(node) : '<span class="lx-const">' + (src || '') + '</span>'),
    [node, src]);
  // S81: the glyphs are an image of a term as far as a screen reader is
  // concerned. role="img" with a spoken label replaces the symbol soup, and
  // is a role that permits a name (a bare span with aria-label is not).
  const spoken = React.useMemo(() => {
    try { return node ? SPEECH.termToSpeech(node) : (src || ''); } catch (e) { return src || ''; }
  }, [node, src]);
  return <span className={'lx ' + (className || '')} role="img" aria-label={spoken || undefined}
    dangerouslySetInnerHTML={{ __html: html }} />;
}

function TypeBadge({ type, className }) {
  const t = typeof type === 'string' ? E.parseType(type) : type;
  const html = E.typeToHTML(t);
  let spoken = '';
  try { spoken = 'type ' + SPEECH.typeToSpeech(t); } catch (e) { spoken = ''; }
  return <span className={'ty ' + (className || '')} role="img" aria-label={spoken || undefined}
    dangerouslySetInnerHTML={{ __html: html }} />;
}

/* clickable symbol reference / palette */
const PALETTE_GROUPS = [
  // S81: `alias` is what can be TYPED. The Ctrl codes stay as a second route,
  // but Ctrl+L and Ctrl+N are taken by the browser on Windows and Linux, so
  // the alias is what the palette shows.
  { keys: [{ g: 'λ', code: '⌃L', alias: 'lambda', ins: 'λ' }, { g: '∀', code: '⌃A', alias: 'forall', ins: '∀' }, { g: '∃', code: '⌃E', alias: 'exists', ins: '∃' }, { g: 'ι', code: '⌃I', alias: 'iota', ins: 'ι' }] },
  { keys: [{ g: '∧', code: '⌃7', alias: '&', ins: '∧' }, { g: '∨', code: '⌃\\', alias: '|', ins: '∨' }, { g: '¬', code: '⌃N', alias: '~', ins: '¬' }, { g: '→', code: '⌃M', alias: '->', ins: '→' }, { g: '↔', code: '⌃B', alias: '<->', ins: '↔' }] },
  { label: 'Mereology', tag: 'mereology', keys: [{ g: '∗', code: '\\star', alias: '\\star', ins: '∗', op: 'star' }, { g: '⊕', code: '⌃O', alias: '\\oplus', ins: '⊕', op: 'oplus' }, { g: '≤', code: '<=', alias: '<=', ins: '≤', op: 'leq' }] },
  { label: 'Presupposition', tag: 'presup', keys: [{ g: '∂', code: '⌃D', alias: '\\partial', ins: '∂', op: 'partial' }, { g: '⊤', code: '\\top', alias: '\\top', ins: '⊤', op: 'top' }, { g: '⊥', code: '\\bot', alias: '\\bot', ins: '⊥', op: 'bot' }] },
  { keys: [{ g: '[', ins: '[' }, { g: ']', ins: ']' }, { g: '(', ins: '(' }, { g: ')', ins: ')' }] },
];
// S86: the palette for the aps idiom, the symbols of the book's logic SL. A
// quantifier is typed [∃x: φ]; ⊓ has the alias ^ and the whole words forall,
// exists and lambda convert as in the default palette.
const SL_PALETTE_GROUPS = [
  { keys: [{ g: '∀', code: '⌃A', alias: 'forall', ins: '∀' }, { g: '∃', code: '⌃E', alias: 'exists', ins: '∃' }, { g: 'No', ins: 'No' }, { g: 'The', ins: 'The' }, { g: 'λ', alias: 'lambda', ins: 'λ' }] },
  { keys: [{ g: '⊓', alias: '^', ins: '⊓' }, { g: '&', alias: '&', ins: '&' }, { g: '¬', code: '⌃N', alias: '~', ins: '¬' }] },
  { keys: [{ g: '[', ins: '[' }, { g: ']', ins: ']' }, { g: ':', ins: ': ' }, { g: '(', ins: '(' }, { g: ')', ins: ')' }] },
];
// Operators belonging to the mereology layer (§10): the symbol palette hides this
// Canonical, individually-gateable domain operators. The editor exposes one
// checkbox per entry; the symbol palette (editor + workspace) shows an operator
// only when its key is enabled. Order/labels drive the Domain-operators UI.
const DOMAIN_OPS = [
  { key: 'star',    g: '∗', group: 'Mereology',      label: 'Pluralization star (∗)' },
  { key: 'oplus',   g: '⊕', group: 'Mereology',      label: 'Sum / join (⊕)' },
  { key: 'leq',     g: '≤', group: 'Mereology',      label: 'Parthood (≤)' },
  { key: 'partial', g: '∂', group: 'Presupposition', label: 'Partiality operator (∂)' },
  { key: 'top',     g: '⊤', group: 'Presupposition', label: 'Definite truth (⊤)' },
  { key: 'bot',     g: '⊥', group: 'Presupposition', label: 'Definite falsity (⊥)' },
];
const DEFAULT_OPS = Object.fromEntries(DOMAIN_OPS.map((o) => [o.key, true]));
// S91: the palette for a worksheet read from a Lambda Calculator file shows
// that program's spellings (L A E I for the binders, V for ∨, << for ⊆, …).
const LC_PALETTE_GROUPS = [
  { keys: [{ g: 'λ', alias: 'L', ins: 'λ' }, { g: '∀', alias: 'A', ins: '∀' }, { g: '∃', alias: 'E', ins: '∃' }, { g: 'ι', alias: 'I', ins: 'ι' }] },
  { keys: [{ g: '∧', alias: '&', ins: '∧' }, { g: '∨', alias: 'V', ins: '∨' }, { g: '¬', alias: '~', ins: '¬' }, { g: '→', alias: '->', ins: '→' }, { g: '↔', alias: '<->', ins: '↔' }, { g: '≠', alias: '!=', ins: '≠' }] },
  { label: 'Sets', keys: [{ g: '⊆', alias: '<<', ins: '⊆' }, { g: '∩', alias: '^^', ins: '∩' }, { g: '∪', alias: 'VV', ins: '∪' }, { g: '∅', alias: '\\emptyset', ins: '∅' }] },
  { label: 'Mereology', tag: 'mereology', keys: [{ g: '⊕', alias: '+', ins: '⊕', op: 'oplus' }, { g: '≤', alias: '<:', ins: '≤', op: 'leq' }] },
  { keys: [{ g: '[', ins: '[' }, { g: ']', ins: ']' }, { g: '(', ins: '(' }, { g: ')', ins: ')' }] },
];
// A gateable palette key is shown only when its operator is enabled. Keys with
// no `op` (logical constants, brackets) are always shown.
function SymbolPalette({ onInsert, enabledOps, idiom, syntax }) {
  const isOn = (op) => !op || !enabledOps || enabledOps[op] !== false;
  const groups = (idiom === 'aps' ? SL_PALETTE_GROUPS : syntax === 'lc' ? LC_PALETTE_GROUPS : PALETTE_GROUPS)
    .map((grp) => ({ ...grp, keys: grp.keys.filter((k) => isOn(k.op)) }))
    .filter((grp) => grp.keys.length > 0);
  const keyBtn = (s) => (
    <button key={s.g} className="sym-key"
      title={(s.alias ? 'Insert ' + s.g + ', or type ' + s.alias : '')
             + (s.code ? ' (' + s.code + ')' : '')}
      aria-label={'Insert ' + s.g + (s.alias ? ', or type ' + s.alias : '')}
      onMouseDown={(e) => { e.preventDefault(); onInsert(s.ins); }}>
      <span aria-hidden="true">{s.g}</span>
      {(s.alias || s.code) && <span className="hint" aria-hidden="true">{s.alias || s.code}</span>}
    </button>
  );
  return (
    <div className="palette">
      <span className="palette-tip" title="Click a symbol to insert it, or type the ASCII alias shown under it. The Ctrl shortcuts also work where the browser does not reserve them.">Click a symbol, or type the alias under it</span>
      {groups.map((grp, gi) => (
        <React.Fragment key={gi}>
          {gi > 0 && <span className="sep" />}
          <div className="grp">{grp.keys.map(keyBtn)}</div>
        </React.Fragment>
      ))}
    </div>
  );
}

/* expression input with live unicode preview + parse feedback.
   exposes an imperative-ish API via a ref object {insert} */
function ExpressionInput({ value, onChange, onSubmit, placeholder, status, apiRef, autoFocus, syntax }) {
  const inputRef = useRef(null);
  useEffect(() => {
    if (apiRef) apiRef.current = {
      insert: (txt) => {
        const el = inputRef.current; if (!el) return;
        const s = el.selectionStart ?? value.length, e = el.selectionEnd ?? value.length;
        const nv = value.slice(0, s) + txt + value.slice(e);
        onChange(nv);
        requestAnimationFrame(() => { el.focus(); const p = s + txt.length; el.setSelectionRange(p, p); });
      },
      focus: () => inputRef.current && inputRef.current.focus(),
    };
  }, [value, onChange, apiRef]);
  useEffect(() => { if (autoFocus && inputRef.current) inputRef.current.focus(); }, [autoFocus]);

  const live = value ? (syntax === 'lc' ? E.lcToUnicode(value) : E.asciiToUnicode(value)) : '';
  const showLive = live && live !== value;
  // Ctrl/⌘ + key → insert the real unicode symbol at the cursor
  const CTRL_MAP = { l:'λ', a:'∀', e:'∃', i:'ι', n:'¬', m:'→', b:'↔', '7':'∧', '\\':'∨', '.':'·', d:'∂', o:'⊕' };
  function handleKey(e) {
    if (e.key === 'Enter') { e.preventDefault(); onSubmit && onSubmit(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const sym = CTRL_MAP[e.key.toLowerCase()];
      if (sym) {
        e.preventDefault();
        const el = inputRef.current;
        const s = el.selectionStart ?? value.length, en = el.selectionEnd ?? value.length;
        const nv = value.slice(0, s) + sym + value.slice(en);
        onChange(nv);
        requestAnimationFrame(() => { el.focus(); const p = s + sym.length; el.setSelectionRange(p, p); });
      }
    }
  }
  return (
    <div className={'entry ' + (status || '')}>
      <input
        ref={inputRef} value={value} placeholder={placeholder || 'Enter an expression…'}
        aria-label={placeholder || 'Enter an expression'}
        spellCheck={false} autoCapitalize="off" autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
      />
      {showLive && <span className="live lx"><Notation src={value} syntax={syntax} /></span>}
    </div>
  );
}

function Feedback({ kind, children }) {
  if (!children) return null;
  const icon = kind === 'good' ? '✓' : kind === 'bad' ? '✕' : '›';
  return (
    <div className={'feedback ' + (kind || 'info') + ' fade-in'}>
      <span className="fi">{icon}</span>
      <div>{children}</div>
    </div>
  );
}

Object.assign(window, { Notation, TypeBadge, SymbolPalette, ExpressionInput, Feedback, PALETTE_GROUPS, SL_PALETTE_GROUPS, LC_PALETTE_GROUPS, DOMAIN_OPS, DEFAULT_OPS });
