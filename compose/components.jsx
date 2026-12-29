/* ===========================================================================
   Shared UI atoms: notation rendering, symbol palette, expression input,
   feedback, type badge.  Exported to window for the views/app to consume.
   ========================================================================= */
const { useState, useEffect, useRef, useCallback } = React;
const E = window.LC;
const SPEECH = window.LCSpeech || { termToSpeech: () => '', typeToSpeech: () => '' };

// gear outline after Feather's "settings" icon (MIT): the cog and the phone Menu
const GEAR_PATH = 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z';

// S102, S104: one icon set for the interface (the navigation since S102; the
// derivation header, hints, the editor, the share dialogs and the files
// since S104): Feather's outlines
// (feathericons.com, The MIT License, Copyright (c) 2013-2023 Cole Bemis),
// drawn in the text's colour. "tree", "accessibility", "lightbulb"
// and "denotation" (the brackets, for truth conditions) are drawn here in the
// same style; Feather has none of them.
const ICONS = {
  'accessibility': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="7" r="1"/><path d="M7.5 10 12 11l4.5-1M12 11v3.5m0 0-2.5 4m2.5-4 2.5 4"/>',
  'alert-triangle': '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  'align-left': '<line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/>',
  'book': '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  'book-open': '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  'briefcase': '<rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  'check-circle': '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  'command': '<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"/>',
  'copy': '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  'corner-up-left': '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
  'corner-up-right': '<polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/>',
  'denotation': '<path d="M9 3H3.5v18H9M6.7 3v18M15 3h5.5v18H15M17.3 3v18"/>',
  'download': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  'edit': '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  'edit-3': '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  'file-text': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>',
  'folder': '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  'globe': '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  'keyboard': '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M6 9.5h.01M10 9.5h.01M14 9.5h.01M18 9.5h.01M8 15h8"/>',
  'grid': '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  'hash': '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
  'help-circle': '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  'home': '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  'image': '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  'inbox': '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  'info': '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  'key': '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  'layers': '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  'life-buoy': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="4.93" y1="4.93" x2="9.17" y2="9.17"/><line x1="14.83" y1="14.83" x2="19.07" y2="19.07"/><line x1="14.83" y1="9.17" x2="19.07" y2="4.93"/><line x1="4.93" y1="19.07" x2="9.17" y2="14.83"/>',
  'lightbulb': '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.74V16a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-1.26A7 7 0 0 0 12 2z"/>',
  'list': '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  'lock': '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>',
  'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  'chevron-down': '<path d="M6 9l6 6 6-6"/>',
  'chevron-left': '<path d="M15 18l-6-6 6-6"/>',
  'chevron-right': '<path d="M9 18l6-6-6-6"/>',
  'message-square': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  'mail': '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  'map': '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
  'menu': '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  'more-horizontal': '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  'play': '<polygon points="5 3 19 12 5 21 5 3"/>',
  'play-circle': '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>',
  'plus': '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  'printer': '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  'raise': '<path d="M20 11.5V16a4 4 0 0 1-4 4H9.5a4 4 0 0 1-4-4V4M1.8 7.7 5.5 4l3.7 3.7"/>',
  'refresh-cw': '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  'rotate-ccw': '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  'save': '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  'search': '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  'settings': '<circle cx="12" cy="12" r="3"/><path d="' + GEAR_PATH + '"/>',
  'share': '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>',
  'sliders': '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  'trash-2': '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  'tree': '<circle cx="12" cy="4.5" r="2.5"/><circle cx="5" cy="19.5" r="2.5"/><circle cx="19" cy="19.5" r="2.5"/><path d="M10.9 6.8 6.1 17.2M13.1 6.8l4.8 10.4"/>',
  'type-shift': '<path d="M7 4 2.2 12 7 20M17 4l4.8 8L17 20"/><path d="M12 16.8V7.4M8.9 10.4 12 7.3l3.1 3.1"/>',
  'unlock': '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  'upload': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  'upload-cloud': '<polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>',
  'user': '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  'users': '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  'x': '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  'zap': '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
};
function Icon({ name, size, className }) {
  const s = size || 16;
  return <svg className={'ic' + (className ? ' ' + className : '')} viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: ICONS[name] || '' }} />;
}
function ico(name, size) { return <Icon name={name} size={size} />; }
// an icon before a button's text
function icoL(name, size) { return <Icon name={name} size={size || 14} className="ic-l" />; }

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
// `mode` prints in a notation other than the open worksheet's (the editor, S110)
/* S114: point at a variable or its binder in any formula and the two light up
   together (E.toLinkedHTML writes which token is bound by which). The formulas
   of the tree are left to TreeView (useLinks), which also follows a variable
   from node to node. Lit by setting an attribute, never by drawing again. */
const linksOff = () => document.documentElement.getAttribute('data-links') === 'off';
(function pointAtBinders() {
  if (typeof document === 'undefined') return;
  let lit = [], touch = false;
  const off = () => { lit.forEach((x) => x.removeAttribute('data-lk')); lit = []; };
  const light = (t) => {
    off();
    const at = t && !linksOff() && !t.closest('[data-fn]') && t.closest('.lx');
    if (!at) return;
    lit = Array.from(at.querySelectorAll('.lk[data-b="' + t.getAttribute('data-b') + '"]'));
    lit.forEach((x) => x.setAttribute('data-lk', 'a'));
  };
  const el = (e) => (e.target && e.target.closest ? e.target : null);
  document.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; if (!touch) off(); }, true);
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || !el(e)) return;
    const t = e.buttons ? null : e.target.closest('.lk[data-b]');
    if (t || lit.length) light(t);
  });
  document.addEventListener('click', (e) => {
    if (!touch || !el(e)) return;
    const f = e.target.closest('.lx');
    if (f && !f.closest('[data-fn], button, a, [role="button"]') && !e.target.closest('button')) { light(window.ComposeLinks.tokenNear(f, e.clientX, e.clientY, 26, '.lk[data-b]')); return; }
    if (lit.length) off();
  });
})();

// S210: what cannot be read as a formula is shown as it was typed, and never as markup:
// it may come from a file or a class that somebody else has made
const asText = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function Notation({ ast, src, type, className, syntax, mode }) {
  const node = React.useMemo(() => {
    if (ast) return ast;
    // S91: a worksheet read from a Lambda Calculator file reads by that program's conventions
    if (src != null && syntax === 'lc') { const r = E.tryParse(src, undefined, { syntax: 'lc' }); return r.ok ? r.ast : null; }
    if (src != null) { try { return E.parse(E.asciiToUnicode(src)); } catch (e) { return null; } }
    return null;
  }, [ast, src, syntax]);
  const html = React.useMemo(
    () => (node ? E.toLinkedHTML(node, mode) : '<span class="lx-const">' + asText(src || '') + '</span>'),
    [node, src, mode]);
  // S81: the glyphs are an image of a term as far as a screen reader is
  // concerned. role="img" with a spoken label replaces the symbol soup, and
  // is a role that permits a name (a bare span with aria-label is not).
  const spoken = React.useMemo(() => {
    try { return node ? SPEECH.termToSpeech(node) : (src || ''); } catch (e) { return src || ''; }
  }, [node, src]);
  return <span className={'lx ' + (className || '')} role="img" aria-label={spoken || undefined}
    dangerouslySetInnerHTML={{ __html: html }} />;
}

// S159: on a worksheet of the aps idiom the category of SL stands in the place of
// the type, which the book never states. `m` is the meaning it is read off.
const catOf = (m) => (m && E.notation() === 'aps' ? window.LCFormat.slKind(m) : null);
function TypeBadge({ type, m, className }) {
  const cat = catOf(m);
  if (cat) return <span className={'ty-cat ' + (className || '')} data-card={'cat:' + cat}>{window.LCFormat.SL_CAT_SHORT[cat].split(' ').map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<span className="cat-w">{w}</span></React.Fragment>)}</span>;
  const t = typeof type === 'string' ? E.parseType(type) : type;
  const html = E.typeToHTML(t);
  let spoken = '';
  try { spoken = 'type ' + SPEECH.typeToSpeech(t); } catch (e) { spoken = ''; }
  return <span className={'ty ' + (className || '')} role="img" aria-label={spoken || undefined}
    dangerouslySetInnerHTML={{ __html: html }} />;
}

// S159: the word of a leaf, with the index the book writes below it (every_x)
function LeafWord({ set, word }) {
  const ix = window.LCFormat.slIndexed(set, word), ft = ix ? null : window.LCFormat.slFeature(set, word);   // S197: be[PROG]
  return <><Notation {...E.wordSource(ix ? ix.word : ft ? ft.word : word)} />{ix && <sub className="leaf-ix">{ix.index}</sub>}{ft && <sub className="leaf-ft">{ft.feature}</sub>}</>;
}

/* S229: a rule of translation in the book's notation, {α, β} ↝ α′(β′): the index is
   lowered, and the words and the variable u are in italics as the book has them. */
function RuleSchema({ rule }) {
  const set = (s) => s.split(/(_u|\bu\b|\band\b|\bwho(?=_))/).map((x, i) => (x === '_u' ? <sub key={i}><i>u</i></sub> : i % 2 ? <i key={i}>{x}</i> : x));
  return <span className="rule-schema"><span className="rs-side">{set(rule.from)}</span> <span className="rs-to">↝ {set(rule.to)}</span></span>;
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
  // S178: only where the worksheet has them (`ops.traces`)
  { label: 'Events', tag: 'traces', keys: [{ g: 'τ', alias: '\\tau', ins: 'τ', op: 'traces' }, { g: 'χ', alias: '\\chi', ins: 'χ', op: 'traces' }] },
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
// S106: on a touch screen the palette also has the variables and the
// punctuation an answer adds, so a step rarely needs the phone's keyboard.
const TOUCH_KEYS = { keys: [{ g: 'x', ins: 'x' }, { g: 'y', ins: 'y' }, { g: 'z', ins: 'z' }, { g: '.', ins: '.' }, { g: ',', ins: ', ' }, { g: '=', ins: '=' }] };
const TOUCH_KEYS_SL = { keys: [{ g: 'x', ins: 'x' }, { g: 'y', ins: 'y' }, { g: 'z', ins: 'z' }, { g: ',', ins: ', ' }, { g: '=', ins: '=' }] };
// S183: with the letters on keys of their own (`plain`), the palette keeps the
// punctuation. Over the phone's keyboard the keys are one row (`strip`), and
// what that keyboard has behind its 123 comes first.
const TOUCH_MARKS = { keys: TOUCH_KEYS.keys.slice(3) }, TOUCH_MARKS_SL = { keys: TOUCH_KEYS_SL.keys.slice(3) };
const STRIP_ORDER = ['λ', '(', ')', '.', ',', '∀', '∃', '[', ']', '∧', '⊓', '&', '∨', '¬', '→', '↔', 'ι', ':', '='];
function SymbolPalette({ onInsert, enabledOps, idiom, syntax, touch, plain, strip }) {
  const isOn = (op) => op === 'traces' ? !!(enabledOps && enabledOps.traces) : !op || !enabledOps || enabledOps[op] !== false;
  const base = idiom === 'aps' ? SL_PALETTE_GROUPS : syntax === 'lc' ? LC_PALETTE_GROUPS : PALETTE_GROUPS;
  const more = plain ? (idiom === 'aps' ? TOUCH_MARKS_SL : TOUCH_MARKS) : (idiom === 'aps' ? TOUCH_KEYS_SL : TOUCH_KEYS);
  let groups = (touch ? base.concat([more]) : base)
    .map((grp) => ({ ...grp, keys: grp.keys.filter((k) => isOn(k.op)) }))
    .filter((grp) => grp.keys.length > 0);
  if (strip) {
    const at = (k) => { const i = STRIP_ORDER.indexOf(k.g); return i === -1 ? STRIP_ORDER.length : i; };
    groups = [{ keys: groups.flatMap((grp) => grp.keys).map((k, i) => [k, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map((x) => x[0]) }];
  }
  const keyBtn = (s) => (
    <button key={s.g} className="sym-key"
      data-card={(window.ComposeCards && window.ComposeCards.symCard(s.g, s.alias || s.code, idiom)) || undefined}
      title={window.ComposeCards && window.ComposeCards.symCard(s.g, null, idiom) ? undefined : (s.alias ? 'Insert ' + s.g + ', or type ' + s.alias : '')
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
function ExpressionInput({ value, onChange, onSubmit, placeholder, status, apiRef, autoFocus, syntax, go }) {
  const inputRef = useRef(null);
  // S193: after a symbol the cursor stands where it belongs as soon as the text is in
  // the field, before the next key can come. Where a key of the palette has taken the
  // focus it is placed with the focus, a frame later, and never in a text that has
  // changed since.
  const pending = useRef(null);
  const settle = () => {
    const el = inputRef.current, q = pending.current;
    if (!el || !q || el.value !== q.value) return;
    pending.current = null;
    el.setSelectionRange(q.caret, q.caret);
  };
  const put = (next, caret) => {
    const el = inputRef.current, q = { value: next, caret };
    pending.current = q;
    if (next !== value) onChange(next); else if (document.activeElement === el) settle();
    requestAnimationFrame(() => { el.focus(); settle(); if (pending.current === q) pending.current = null; });
  };
  React.useLayoutEffect(() => { if (document.activeElement === inputRef.current) settle(); });
  useEffect(() => {
    if (apiRef) apiRef.current = {
      insert: (txt) => {
        const el = inputRef.current; if (!el) return;
        const s = el.selectionStart ?? value.length, e = el.selectionEnd ?? value.length;
        // S185: in the gaps of a predicate a key goes where the pieces go
        const T = window.LCTiles, r = s === e && T ? T.pressed(value, s, txt) : { value: value.slice(0, s) + txt + value.slice(e), caret: s + txt.length };
        put(r.value, r.caret);
      },
      focus: () => inputRef.current && inputRef.current.focus(),
    };
  }, [value, onChange, apiRef]);
  // WebKit stops scrolling to a field it focuses once a part of it shows (S153)
  useEffect(() => { const el = autoFocus && inputRef.current; if (el) { el.focus(); el.scrollIntoView({ block: 'nearest' }); } }, [autoFocus]);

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
        put(value.slice(0, s) + sym + value.slice(en), s + sym.length);
      }
    }
  }
  return (
    <div className={'entry ' + (status || '')}>
      <input
        ref={inputRef} value={value} placeholder={placeholder || 'Enter an expression…'}
        aria-label={placeholder || 'Enter an expression'}
        spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" enterKeyHint={go ? 'go' : undefined}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
      />
      {showLive && <span className="live lx"><Notation src={value} syntax={syntax} /></span>}
    </div>
  );
}

// S142: a text of the app's with its types, rules and terms as cards (cards.js)
// S146: `sisters` are a node's two daughters, [{ id, type }], where the text is
// the reason a rule is refused at it. The two types the reason ends in are then
// marked with the daughter each belongs to (`data-lit`: the node and its
// colour), and `useLinks` lights that daughter while the type is pointed at.
// S151: a marked word is a button of its own, so that the keyboard reaches its
// card (Enter, Space or I). `plain` is for a text that stands inside a button,
// where the words stay spans: I on that button opens a card that holds them.
function Glossed({ text, sisters, plain }) {
  const types = sisters && sisters.length === 2 && sisters.every((x) => x && x.type !== undefined && x.type !== null) ? sisters.map((x) => window.LC.typeToStr(x.type)) : null;
  const mark = types ? sisters.map((x) => x.id).join(' ') + ' ' + types.join(' ') : '';
  const list = React.useMemo(() => (typeof text === 'string' && window.ComposeCards ? window.ComposeCards.gloss(text, null, types) : null), [text, mark]);
  if (!list) return text === undefined ? null : text;
  return list.map((p, i) => {
    const lit = p.lit !== undefined && sisters ? sisters[p.lit].id + ':' + 'ab'[p.lit] : undefined;
    if (!p.term && !lit) return p.text;
    return p.term && !plain
      ? <button key={i} type="button" className="gl" data-card={p.term} data-lit={lit}>{p.text}</button>
      : <span key={i} className="gl" data-card={p.term || undefined} data-lit={lit}>{p.text}</span>;
  });
}
// What carries a card and is no button, and stands in none, takes the keyboard
// the same way (S151): Enter, Space or I opens its card.
const cardStop = { tabIndex: 0, role: 'button' };
// a card made here and now: the element holds it, and `data-card="*"` (or
// `data-card-key="*"`) says so
const holdCard = (card) => (el) => { if (el) el.composeCard = card; };
function Feedback({ kind, children }) {
  if (!children) return null;
  const icon = kind === 'good' ? '✓' : kind === 'bad' ? '✕' : kind === 'warn' ? ico('alert-triangle', 16) : '›';
  return (
    <div className={'feedback ' + (kind === 'warn' ? 'info warn' : (kind || 'info')) + ' fade-in'}>
      <span className="fi">{icon}</span>
      <div>{children}</div>
    </div>
  );
}

Object.assign(window, { Notation, TypeBadge, LeafWord, RuleSchema, catOf, SymbolPalette, holdCard, cardStop, ExpressionInput, Feedback, PALETTE_GROUPS, SL_PALETTE_GROUPS, LC_PALETTE_GROUPS, DOMAIN_OPS, DEFAULT_OPS });
