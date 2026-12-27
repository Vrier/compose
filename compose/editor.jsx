/* ===========================================================================
   COMPOSE — Exercise File Editor
   Structured GUI for authoring worksheets:
     • Left:   composition rules + type shifts + behaviour toggles
     • Centre: lexicon entries with live type inference
     • Right:  exercise groups with bracketed trees
   How a file becomes the editor's state and back, and what is wrong with a
   tree, are in authoring.js (S110); this file is the views.
   =========================================================================== */

const F  = window.LCFormat;
const Sh = F.SHIFTERS;
const Authoring = window.ComposeAuthoring;
const { defaultVars, normType, typeValid, genId, emptyGroup, emptyTree, emptyState, generateJSON } = Authoring;
/* `E` (window.LC engine) is already declared globally by components.jsx. */

/* ---- helpers -------------------------------------------------------------- */
// Quick-add presets surfaced as chips in the editor.
const VAR_PRESETS = [
  { label: 'Events',        letters: 'e e\u2032 e\u2033', type: 'v' },
  { label: 'Worlds',        letters: 'w w\u2032 w\u2033', type: 's' },
  { label: 'Times',         letters: 't t\u2032 t\u2033', type: 'i' },
  { label: 'Propositions ⟨s,t⟩', letters: 'p q', type: '<s,t>' },
  { label: 'Gen. quantifier ⟨⟨e,t⟩,t⟩', letters: 'T U', type: '<<e,t>,t>' },
  { label: 'Quant. det ⟨⟨e,t⟩,⟨⟨e,t⟩,t⟩⟩', letters: 'D', type: '<<e,t>,<<e,t>,t>>' },
];
// Curated type menu for the variable-types dropdown (value is engine notation).
const TYPE_OPTIONS = [
  { v: 'e', l: 'e: entity' },
  { v: 't', l: 't: truth value' },
  { v: 'v', l: 'v: event' },
  { v: 's', l: 's: world' },
  { v: 'i', l: 'i: time' },
  { v: '<e,t>', l: '⟨e,t⟩: predicate' },
  { v: '<v,t>', l: '⟨v,t⟩: event predicate' },
  { v: '<i,t>', l: '⟨i,t⟩: temporal predicate' },
  { v: '<s,t>', l: '⟨s,t⟩: proposition' },
  { v: '<e,e>', l: '⟨e,e⟩: function on entities' },
  { v: '<e,<e,t>>', l: '⟨e,⟨e,t⟩⟩: transitive relation' },
  { v: '<<e,t>,t>', l: '⟨⟨e,t⟩,t⟩: generalised quantifier' },
  { v: '<<e,t>,<e,t>>', l: '⟨⟨e,t⟩,⟨e,t⟩⟩: predicate modifier' },
  { v: '<<e,t>,<<e,t>,t>>', l: '⟨⟨e,t⟩,⟨⟨e,t⟩,t⟩⟩: determiner' },
  { v: '<s,<e,t>>', l: '⟨s,⟨e,t⟩⟩: property intension' },
];
const TYPE_OPTION_SET = new Set(TYPE_OPTIONS.map(o => o.v));

// Insert a symbol at the caret of whichever editor field is focused.
// execCommand('insertText') keeps undo history and fires React's onChange.
function insertSym(s) {
  const el = document.activeElement;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
    try { document.execCommand('insertText', false, s); } catch (e) {}
  }
}

// One-click lexicon entries for common closed-class items. Denotations use the
// engine's unicode notation; they assume the default variable conventions
// (x y z : e, P Q : ⟨e,t⟩, p q : t).
const LEX_TEMPLATES = [
  { group: 'Determiners', items: [
    { word: 'every,each,all', den: 'λP.λQ.∀x[P(x) → Q(x)]' },
    { word: 'some,a,an',      den: 'λP.λQ.∃x[P(x) ∧ Q(x)]' },
    { word: 'no',             den: 'λP.λQ.¬∃x[P(x) ∧ Q(x)]' },
    { word: 'the',            den: 'λP.ιx[P(x)]' },
  ] },
  { group: 'Connectives', items: [
    { word: 'and', den: 'λp.λq.[p ∧ q]' },
    { word: 'or',  den: 'λp.λq.[p ∨ q]' },
    { word: 'it-is-not-the-case-that', den: 'λp.¬p' },
  ] },
  { group: 'Copula & negation', items: [
    { word: 'is,are,be',   den: 'λP.P' },
    { word: 'isnt,arent',  den: 'λP.λx.¬P(x)' },
  ] },
  { group: 'Pronoun / trace', items: [
    { word: 'he,she,it,him,her', den: 'x' },
  ] },
];

// The words an author adds from a tree: a common one comes with its entry.
function newRow(word, set) {
  const plain = !set || (set.notation === 'cc' && !set.idiom);
  const t = plain && LEX_TEMPLATES.reduce((a, g) => a.concat(g.items), []).find((it) => it.word.split(',').indexOf(word) !== -1);
  return { word, den: t ? t.den : '' };
}

// A message whose `…` marks notation.
// `gloss` gives the words round the code their cards (S142)
function CodeText({ children, gloss }) {
  return String(children).split('`').map((x, i) => (i % 2 ? <code key={i}>{x}</code> : gloss ? <Glossed key={i} text={x} /> : <React.Fragment key={i}>{x}</React.Fragment>));
}
function FeIssue({ issue, onFix, id }) {
  return (
    <div className={'fe-msg ' + issue.level} id={id}>
      <span className="fe-msg-ico">{ico(issue.level === 'info' ? 'info' : 'alert-triangle', 13)}</span>
      <span className="fe-msg-text"><CodeText gloss>{issue.msg}</CodeText></span>
      {issue.fixes && <span className="fe-msg-fixes">{issue.fixes.map((f) => (
        <button key={f.label} type="button" className="fe-msg-fix" onClick={() => onFix(f)}><CodeText>{f.label}</CodeText></button>
      ))}</span>}
    </div>
  );
}

/* ---- a button that opens a menu --------------------------------------------- */
// `items` is a list of { label, glyph, act, says, disabled }, with null for a line
// between two groups. The arrow keys go through it, and Escape goes back to the button.
function FeMenu({ name, title, cls, items, children }) {
  const [open, setOpen] = useState(false);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); ref.current.querySelector('button').focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc, true);
    const first = ref.current.querySelector('[role="menuitem"]:not(:disabled)'); if (first) first.focus();
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const onKey = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = Array.from(ref.current.querySelectorAll('[role="menuitem"]:not(:disabled)')), i = all.indexOf(document.activeElement);
    all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
  };
  return (
    <span className="fe-file-wrap" ref={ref}>
      <button type="button" className={'btn-ghost ' + cls + (open ? ' on' : '')} aria-haspopup="menu" aria-expanded={open} aria-label={name} title={title} onClick={() => setOpen((v) => !v)}>{children}</button>
      {open && (
        <div className="fe-file-menu" role="menu" aria-label={name} onKeyDown={onKey}>
          {items.map((it, i) => (it
            ? <button key={i} type="button" role="menuitem" className="fe-file-item" disabled={it.disabled} onClick={() => { setOpen(false); it.act(); }}>
                {icoL(it.glyph, 16)}<span>{it.label}{it.says && <small>{it.says}</small>}</span></button>
            : <div key={i} className="fe-file-sep" role="separator" />))}
        </div>
      )}
    </span>
  );
}

/* ---- RulesPanel ----------------------------------------------------------- */
const compRules = (idiom) => (idiom === 'aps' ? Object.keys(F.SL_RULES).map((k) => ({ key: k, label: F.SL_RULES[k].name })).concat({ key: 'nn', label: 'Non-Branching Nodes' }) : [
  { key: 'fa', label: 'Function Application', abbr: 'FA' },
  { key: 'pm', label: 'Predicate Modification', abbr: 'PM' },
  { key: 'nn', label: 'Non-Branching Nodes', abbr: 'NN' },
  { key: 'pa', label: 'Predicate Abstraction', abbr: 'PA' },
  { key: 'ifa', label: 'Intensional Function Application', abbr: 'IFA' },
  /*if:vfh*/{ key: 'efa', label: 'Extensionalizing Function Application', abbr: 'EFA' },/*end:vfh*/
]);
// raising a quantifier brings Predicate Abstraction with it (app.jsx, `allowed`)
const rulesOn = (idiom, rules, behaviour) => compRules(idiom).filter((c) => rules[c.key] || (c.key === 'pa' && behaviour.qr));

// S207: what the worksheet allows, on one line over the lexicon and the exercises.
// The switches themselves open under it (RulesPanel).
function RulesLine({ rules, shifts, behaviour, idiom, own, trialSet, open, onOpen }) {
  const on = rulesOn(idiom, rules, behaviour);
  const bad = own.some((o) => Authoring.ownIssues(trialSet, o, own).some((x) => x.level === 'error'));
  const names = Sh.filter((x) => shifts[x.key]).map((x) => x.name).concat(own.filter((o) => !o.off && (o.name || '').trim()).map((o) => o.name.trim()));
  return (
    <div className="fe-rules-line">
      <span className="fe-rules-cap">Rules</span>
      <span className="fe-rules-on">{on.length ? on.map((c) => <span key={c.key} className="fe-rule-abbr" title={c.abbr ? c.label : undefined}>{c.abbr || c.label}</span>) : 'None on'}</span>
      {idiom !== 'aps' && <React.Fragment>
        <span className="fe-rules-part" title={names.length ? names.join(', ') : undefined}>{!names.length ? 'No type shifts' : names.length > 3 ? names.length + ' type shifts' : 'Type shifts: ' + names.join(', ')}
          {bad && <span className="fe-own-bad" title="A type shift of this worksheet cannot be used yet">{ico('alert-triangle', 13)}<span className="sr-only">one cannot be used yet</span></span>}</span>
        <span className="fe-rules-part">{behaviour.qr ? 'Quantifier Raising' : 'No raising'}</span>
      </React.Fragment>}
      <button type="button" className="fe-rules-change" aria-expanded={open} aria-controls="fe-rules" onClick={onOpen}>{open ? 'Close' : 'Change'} <span aria-hidden="true">{open ? '▴' : '▾'}</span><span className="sr-only"> the rules</span></button>
    </div>
  );
}

function RulesPanel({ rules, shifts, behaviour, ops, idiom, setRules, setShifts, setBehaviour, own, setOwn, trialSet, onOwn, pane }) {
  const setOp = (key, val) => setRules(r => ({ ...r, ops: { ...ops, [key]: val } }));
  const COMP = compRules(idiom);
  const BEH = [
    { key: 'qr',          label: 'Quantifier Raising' },
    { key: 'autoNN',      label: 'Auto-resolve non-branching' },
  ];

  // Group shifters by group name
  const shGroups = {};
  Sh.forEach(s => { (shGroups[s.group] = shGroups[s.group] || []).push(s); });
  const [openGrps, setOpenGrps] = useState(() => Object.fromEntries(Object.keys(shGroups).map(g => [g, false])));

  return (
    <div id="fe-rules" {...pane.attrs} className={'fe-rules-panel' + (pane.off ? ' is-off' : '')}>
      <div className="fe-rules-sec">
      <div className="fe-section-head">Composition Rules</div>
      {COMP.map(c => {
        const forced = c.key === 'pa' && behaviour.qr, on = !!rules[c.key] || forced;
        return (
          <label key={c.key} className={'fe-rule-row' + (on ? ' on' : '')} title={forced ? 'Quantifier Raising needs Predicate Abstraction, so it is on.' : undefined}>
            <input type="checkbox" checked={on} disabled={forced} onChange={e => setRules(r => ({ ...r, [c.key]: e.target.checked }))} />
            {c.abbr && <span className="fe-rule-abbr">{c.abbr}</span>}
            <span className="fe-rule-label">{c.label}</span>
          </label>
        );
      })}

      {idiom === 'aps' && <div className="fe-dom-hint">This worksheet is composed by the rules of <i>A Course in Semantics</i>, which has no type shifts and no raising.</div>}
      </div>
      {idiom !== 'aps' && <React.Fragment>
      <div className="fe-rules-sec">
      <div className="fe-section-head">Type Shifting</div>
      {Object.entries(shGroups).map(([grp, list]) => {
        const onN = list.filter(s => shifts[s.key]).length;
        return (
          <div key={grp} className="fe-shift-group">
            <div className="fe-shift-grp-hdr">
              <button type="button" className="fe-sg-open" aria-expanded={!!openGrps[grp]} onClick={() => setOpenGrps(o => ({ ...o, [grp]: !o[grp] }))}>
                <span className="fe-sg-name">{grp}</span>
                <span className="fe-sg-count">{onN}/{list.length}</span>
                <span className="fe-sg-arrow" aria-hidden="true">{openGrps[grp] ? '▾' : '▸'}</span>
              </button>
              <button type="button" className="fe-sg-all" aria-label={(onN === list.length ? 'Switch off all: ' : 'Switch on all: ') + grp} title={onN === list.length ? 'Switch all off' : 'Switch all on'} onClick={() => { const allOn = onN === list.length; setShifts(sh => { const n = { ...sh }; list.forEach(s => n[s.key] = !allOn); return n; }); }}>{onN === list.length ? '−' : '+'}</button>
            </div>
            {openGrps[grp] && list.map(s => (
              <label key={s.key} className={'fe-shift-row' + (shifts[s.key] ? ' on' : '')}>
                <input type="checkbox" checked={!!shifts[s.key]} onChange={e => setShifts(sh => ({ ...sh, [s.key]: e.target.checked }))} />
                <span className="fe-shift-name">{s.name}</span>
              </label>
            ))}
          </div>
        );
      })}

      {/* S188: the worksheet's own */}
      {own.map((o, i) => {
        const bad = Authoring.ownIssues(trialSet, o, own).some((x) => x.level === 'error'), name = (o.name || '').trim() || 'No name yet';
        return (
          <div key={o.id} className={'fe-own-row' + (bad ? ' err' : o.off ? '' : ' on')} data-own={i}>
            <label className={'fe-shift-row' + (o.off ? '' : ' on')}>
              <input type="checkbox" checked={!o.off} onChange={(e) => setOwn((l) => l.map((x, k) => (k === i ? { ...x, off: e.target.checked ? undefined : true } : x)))} />
              <span className="fe-shift-name">{name}</span>
            </label>
            {bad && <span className="fe-own-bad" title="This type shift cannot be used yet">{ico('alert-triangle', 13)}<span className="sr-only">cannot be used yet</span></span>}
            <button type="button" className="fe-own-edit" aria-label={'Change ' + name} title="Change" onClick={() => onOwn(i)}>{ico('edit-3', 14)}</button>
          </div>
        );
      })}
      <button type="button" className="fe-add-btn fe-own-add" onClick={() => onOwn(-1)}>+ Define a type shift</button>
      </div>

      <div className="fe-rules-sec">
      <div className="fe-section-head">Behaviour</div>
      {BEH.map(b => (
        <label key={b.key} className={'fe-rule-row' + (behaviour[b.key] ? ' on' : '')}>
          <input type="checkbox" checked={!!behaviour[b.key]} onChange={e => setBehaviour(bh => ({ ...bh, [b.key]: e.target.checked }))} />
          <span className="fe-rule-label">{b.label}</span>
        </label>
      ))}

      </div>
      <div className="fe-rules-sec">
      <div className="fe-section-head">Domain operators</div>
      <div className="fe-dom-hint">The symbol palette shows the operators ticked here, in this editor and in the worksheet.{rules.ops ? '' : ' They follow what the worksheet uses until a box is changed.'}</div>
      {['Mereology', 'Presupposition'].map(grp => (
        <div key={grp} className="fe-dom-grp">
          <div className="fe-dom-grp-head">{grp}</div>
          {DOMAIN_OPS.filter(o => o.group === grp).map(o => {
            const on = ops[o.key] !== false;
            return (
              <label key={o.key} className={'fe-rule-row' + (on ? ' on' : '')}>
                <input type="checkbox" checked={on} onChange={e => setOp(o.key, e.target.checked)} />
                <span className="fe-rule-abbr">{o.g}</span>
                <span className="fe-rule-label">{o.label}</span>
              </label>
            );
          })}
        </div>
      ))}
      </div>
      </React.Fragment>}
    </div>
  );
}

/* ---- VarTypesPanel: author-editable variable→type conventions ----------- */
function VarTypesPanel({ vars, setVars }) {
  const rows = vars && vars.length ? vars : [];
  const [open, setOpen] = useState(true);
  function upd(i, patch) { setVars(v => v.map((r, j) => j === i ? { ...r, ...patch } : r)); }
  function del(i) { setVars(v => v.filter((_, j) => j !== i)); }
  function add(letters, type) { setVars(v => [...(v || []), { letters: letters || '', type: type || '' }]); }
  const usedTypes = new Set(rows.map(r => normType(r.type)));
  return (
    <div className="fe-vt">
      <button type="button" className="fe-vt-head fe-vt-toggle" onClick={() => setOpen(o => !o)}>
        <span className="fe-vt-title">Variable types</span>
        <span className="fe-vt-sub">{open ? 'letters → type' : rows.length + ' declared'}</span>
        <span className="fe-vt-chev">{open ? '▾' : '▸'}</span>
      </button>
      {open && (<>
      <div className="fe-vt-rows">
        {rows.map((r, i) => {
          const ok = typeValid(r.type);
          let badge = null;
          if (ok) { try { badge = <TypeBadge type={E.parseType(normType(r.type))} />; } catch (e) {} }
          const nt = normType(r.type);
          const isCustom = !!r.custom || (!!nt && !TYPE_OPTION_SET.has(nt));
          return (
            <div key={i} className={'fe-vt-row' + (r.type && !ok ? ' err' : '')}>
              <input className="fe-vt-letters mono" value={r.letters} placeholder="x y z"
                onChange={e => upd(i, { letters: e.target.value })} spellCheck={false} />
              <span className="fe-vt-colon">:</span>
              {isCustom
                ? <span className="fe-vt-custom">
                    <input className="fe-vt-type mono" value={r.type} placeholder="<e,t>" autoFocus={!!r.custom}
                      onChange={e => upd(i, { type: e.target.value })} spellCheck={false} />
                    <button className="fe-vt-back" title="Pick from the list" onClick={() => upd(i, { type: 'e', custom: false })}>☰</button>
                  </span>
                : <select className="fe-vt-sel" value={nt || 'e'} aria-label={'Type of ' + (r.letters || 'this row')}
                    onChange={e => { const val = e.target.value; if (val === '__custom__') upd(i, { custom: true, type: '' }); else upd(i, { type: val, custom: false }); }}>
                    {TYPE_OPTIONS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                    <option value="__custom__">Custom…</option>
                  </select>}
              <span className="fe-vt-badge">{badge || (r.type ? <span className="fe-type-err" title="Unrecognised type">✕</span> : null)}</span>
              <button className="fe-del-btn" onClick={() => del(i)} title="Remove">×</button>
            </div>
          );
        })}
      </div>
      <div className="fe-vt-actions">
        <button className="fe-vt-add" onClick={() => add('', '')}>+ Add row</button>
        {VAR_PRESETS.filter(p => !usedTypes.has(normType(p.type))).map(p => (
          <button key={p.label} className="fe-vt-preset" title={'Add  ' + p.letters + ' : ' + p.type}
            onClick={() => add(p.letters, p.type)}>+ {p.label}</button>
        ))}
      </div>
      <div className="fe-vt-hint">Types: <code>e</code>, <code>t</code>, <code>v</code> events, <code>s</code> worlds, <code>i</code> times, and functions like <code>&lt;e,t&gt;</code> or <code>&lt;&lt;e,t&gt;,t&gt;</code>.</div>
      </>)}
    </div>
  );
}

/* ---- ConstTypesPanel: author-editable constant declarations ------------- */
function ConstTypesPanel({ consts, setConsts, std }) {
  const rows = consts && consts.length ? consts : [];
  const [open, setOpen] = useState(false);
  function upd(i, patch) { setConsts(v => v.map((r, j) => j === i ? { ...r, ...patch } : r)); }
  function del(i) { setConsts(v => v.filter((_, j) => j !== i)); }
  function add(letters, type) { setConsts(v => [...(v || []), { letters: letters || '', type: type || 'e' }]); }
  return (
    <div className="fe-vt">
      <button type="button" className="fe-vt-head fe-vt-toggle" onClick={() => setOpen(o => !o)}>
        <span className="fe-vt-title">Constants</span>
        <span className="fe-vt-sub">{open ? 'symbols → type' : rows.length + ' declared'}</span>
        <span className="fe-vt-chev">{open ? '▾' : '▸'}</span>
      </button>
      {open && (<>
      <div className="fe-vt-rows">
        {rows.map((r, i) => {
          const ok = typeValid(r.type);
          let badge = null;
          if (ok) { try { badge = <TypeBadge type={E.parseType(normType(r.type))} />; } catch (e) {} }
          const nt = normType(r.type);
          const isCustom = !!r.custom || (!!nt && !TYPE_OPTION_SET.has(nt));
          return (
            <div key={i} className={'fe-vt-row' + (r.type && !ok ? ' err' : '')}>
              <input className="fe-vt-letters mono" value={r.letters} placeholder="fi john dog"
                onChange={e => upd(i, { letters: e.target.value })} spellCheck={false} />
              <span className="fe-vt-colon">:</span>
              {isCustom
                ? <span className="fe-vt-custom">
                    <input className="fe-vt-type mono" value={r.type} placeholder="<e,t>" autoFocus={!!r.custom}
                      onChange={e => upd(i, { type: e.target.value })} spellCheck={false} />
                    <button className="fe-vt-back" title="Pick from the list" onClick={() => upd(i, { type: 'e', custom: false })}>☰</button>
                  </span>
                : <select className="fe-vt-sel" value={nt || 'e'} aria-label={'Type of ' + (r.letters || 'this row')}
                    onChange={e => { const val = e.target.value; if (val === '__custom__') upd(i, { custom: true, type: '' }); else upd(i, { type: val, custom: false }); }}>
                    {TYPE_OPTIONS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                    <option value="__custom__">Custom…</option>
                  </select>}
              <span className="fe-vt-badge">{badge || (r.type ? <span className="fe-type-err" title="Unrecognised type">✕</span> : null)}</span>
              <button className="fe-del-btn" onClick={() => del(i)} title="Remove">×</button>
            </div>
          );
        })}
      </div>
      <div className="fe-vt-actions">
        <button className="fe-vt-add" onClick={() => add('', 'e')}>+ Add constant</button>
      </div>
      <div className="fe-vt-hint">Declare constants and their types, as in <code>R : &lt;s,&lt;s,t&gt;&gt;</code>. {std === false ? 'This worksheet declares only the constants listed here.' : <React.Fragment>The letters <code>a</code> to <code>s</code> (without <code>e</code>) are entities already.</React.Fragment>} A type set in the lexicon’s Type column overrides this.</div>
      </>)}
    </div>
  );
}

/* ---- LexiconPanel --------------------------------------------------------- */
function LexiconPanel({ lex, setLex, vars, setVars, consts, setConsts, std, trialSet, goTo, onBring, pane }) {
  // S110: a message on a tree sends the author to the entry it is about
  const tableRef = React.useRef(null);
  React.useEffect(() => {
    if (!goTo || !goTo.n) return;
    const i = lex.findIndex((r) => r.word.split(',').some((w) => w.trim() === goTo.word));
    const el = i >= 0 && tableRef.current && tableRef.current.querySelector('[data-row="' + i + '"] .fe-lex-den');
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus({ preventScroll: true }); }
    // eslint-disable-next-line
  }, [goTo && goTo.n]);

  // S209: a new entry has the cursor. Enter goes from a word to its meaning and on to the
  // next word, and after the last entry it makes another.
  const toRow = React.useRef(-1);
  const field = (i, sel) => tableRef.current.querySelector('[data-row="' + i + '"] ' + sel);
  React.useLayoutEffect(() => {
    const el = toRow.current >= 0 && field(toRow.current, '.fe-lex-word'); if (!el) return;
    toRow.current = -1; el.focus();
  }, [lex]);
  function addRow()    { toRow.current = lex.length; setLex(l => [...l, { word: '', den: '' }]); }
  function onEnter(e, i) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    const den = e.currentTarget.classList.contains('fe-lex-word') && field(i, '.fe-lex-den'), next = field(i + 1, '.fe-lex-word');
    if (den) den.focus(); else if (next) next.focus(); else if (lex[i].word.trim() || lex[i].den.trim()) addRow();
  }
  function delRow(i)   { setLex(l => l.filter((_, j) => j !== i)); }
  function setWord(i, v) { setLex(l => l.map((r, j) => j === i ? { ...r, word: v } : r)); }
  function setDen(i, v)  { setLex(l => l.map((r, j) => j === i ? { ...r, den: v } : r)); }
  function setWrites(i, v) { setLex(l => l.map((r, j) => j === i ? { ...r, studentWrites: v || undefined } : r)); }
  function setType(i, v) { setLex(l => l.map((r, j) => j === i ? { ...r, type: v } : r)); }
  function addEntries(items) {
    setLex(l => {
      const base = (l.length === 1 && !l[0].word.trim() && !l[0].den.trim()) ? [] : l.slice();
      return [...base, ...items.map(it => ({ word: it.word, den: it.den }))];
    });
  }

  return (
    <div {...pane.attrs} className={'fe-lex-panel' + (pane.off ? ' is-off' : '')}>
      <div className="fe-panel-head">
        <span>Lexicon</span>
        <div className="fe-lex-head-actions">
          <details className="fe-tpl">
            <summary className="fe-add-btn">+ Templates</summary>
            <div className="fe-tpl-menu">
              {LEX_TEMPLATES.map(grp => (
                <div key={grp.group} className="fe-tpl-group">
                  <div className="fe-tpl-grp-title">{grp.group}
                    <button className="fe-tpl-all" title={'Add all ' + grp.group.toLowerCase()}
                      onClick={(e) => { e.currentTarget.closest('.fe-tpl').open = false; addEntries(grp.items); }}>+ all</button>
                  </div>
                  {grp.items.map(it => (
                    <button key={it.word} className="fe-tpl-item" title={it.den}
                      onClick={(e) => { e.currentTarget.closest('.fe-tpl').open = false; addEntries([it]); }}>
                      <span className="fe-tpl-word mono">{it.word.split(',')[0]}</span>
                      <span className="fe-tpl-den mono">{it.den}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </details>
          <button type="button" className="fe-add-btn" onClick={onBring} title="Choose entries from the lexicon of another worksheet">+ From a worksheet</button>
          <button className="fe-add-btn" onClick={addRow}>+ Add entry</button>
        </div>
      </div>
      <div className="fe-lex-table" ref={tableRef}>
        <div className="fe-lex-header">
          <span>Word(s)</span><span>Denotation</span><span className="fe-lh-type">Type</span><span></span><span></span>
        </div>
        {lex.map((row, i) => {
          const w0 = row.word.split(',')[0].trim();
          const entry = Authoring.entryOf(row, trialSet), several = trialSet && trialSet.idiom !== 'aps' ? Authoring.choiceOf(row, lex) : 0;
          const issue = Authoring.diagnoseRow(row, i, lex, trialSet);
          const bad = issue && issue.level === 'error';
          return (
            <div key={i} data-row={i} className={'fe-lex-row' + (entry && !bad ? ' ok' : '') + (bad ? ' err' : '')}>
              <input className="fe-lex-word mono" value={row.word} placeholder="e.g. runs,run" enterKeyHint="next" onKeyDown={e => onEnter(e, i)}
                onChange={e => setWord(i, e.target.value)} spellCheck={false} />
              {row.kind !== undefined
                ? <span className="fe-lex-kind">{row.kind}, translated by its rule</span>
                : <input className="fe-lex-den mono" value={row.den} placeholder="e.g. Lx.run(x)" aria-describedby={issue ? 'fe-row-msg-' + i : undefined}
                    enterKeyHint="next" onKeyDown={e => onEnter(e, i)} onChange={e => setDen(i, e.target.value)} spellCheck={false} />}
              <div className="fe-lex-type">
                <input className="fe-lex-typein mono" aria-label="Type" value={row.type || ''} disabled={row.kind !== undefined}
                  placeholder={entry && !entry.err && entry.type ? E.typeToStr(entry.type) : 'type'}
                  title="Declare this entry's type. For a bare-constant denotation this registers the constant at that type, overriding the Constants panel."
                  enterKeyHint="next" onKeyDown={e => onEnter(e, i)} onChange={e => setType(i, e.target.value)} spellCheck={false} />
              </div>
              {/* S109: leave the entry for the student to write */}
              <button type="button" className={'fe-writes-btn' + (row.studentWrites ? ' on' : '')} aria-pressed={!!row.studentWrites} disabled={!!(trialSet && trialSet.idiom === 'aps')}
                aria-label={'Students write the entry for ' + (w0 || 'this word')}
                title={row.studentWrites ? 'Students write this entry. Press to give it to them instead.' : 'Leave this entry for students to write'}
                onClick={() => setWrites(i, !row.studentWrites)}>{ico('edit-3', 15)}</button>
              <button className="fe-del-btn" onClick={() => delRow(i)} title="Remove">×</button>
              {row.studentWrites && !(issue && issue.kind === 'nokey') && <div className="fe-lex-writes">Students write this entry. The denotation above is the answer key.</div>}
              {issue && <FeIssue issue={issue} id={'fe-row-msg-' + i} onFix={(f) => { if (f.type) setType(i, f.type); else if (f.choose) setLex(l => Authoring.offerChoice(l, f.choose, true)); }} />}
              {several > 0 && <div className="fe-lex-writes fe-lex-several"><span>One of {several} entries for {w0}. Students choose between them in the tree.</span>
                <button type="button" className="fe-msg-fix" onClick={() => setLex(l => row.word.split(',').map((w) => w.trim()).filter(Boolean).reduce((a, w) => Authoring.offerChoice(a, w, false), l))}>Offer no choice</button></div>}
            </div>
          );
        })}
      </div>
      <div className="fe-lex-hint">Separate synonyms with commas: <code>runs,run</code>. Enter goes to the next field, and after the last entry adds another. Use <code>L</code>=λ, <code>A</code>=∀, <code>E</code>=∃, <code>&amp;</code>=∧, <code>V</code>=∨, <code>~</code>=¬, <code>-&gt;</code>=→. The pencil leaves an entry for students to write.</div>
      <ConstTypesPanel consts={consts} setConsts={setConsts} std={std} />
      <VarTypesPanel vars={vars} setVars={setVars} />
    </div>
  );
}

/* ---- the tree drawn (S112) ------------------------------------------------- */
// The derivation's tree, drawn from its text under it. Choosing a node, or
// nodes next to each other, opens a bar that changes the text through
// Authoring's edits; what is drawn is always read back from the text.
const DRAW_WORD = { moved: 'after raising or a type shift', stops: 'composition stops here', unread: 'no entry in the lexicon can be read for it' };
// Break a long type after its commas.
const typeLines = (s) => s.split(',').map((x, i) => <React.Fragment key={i}>{i > 0 && <React.Fragment>,<wbr /></React.Fragment>}{x}</React.Fragment>);
function TreeDrawing({ src, set, allow, caret, labels, onEdit }) {
  const picture = React.useMemo(() => Authoring.treePicture(src, set, allow), [src, set, allow]);
  const { roots, nodes } = picture;
  // the choice belongs to the text it was made on; other edits drop it
  const [pick, setPick] = useState({ src: null, chosen: [] });
  const chosen = pick.src === src ? pick.chosen : [];
  const [focus, setFocus] = useState('0');
  const [typed, setTyped] = useState(null);            // what the name field holds while it is no name yet
  const boxRef = React.useRef(null);
  const [W, setW] = useState(0);
  const PAD = 12, phone = !!(boxRef.current && boxRef.current.closest('.is-mobile'));
  React.useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const measure = () => setW(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const places = React.useMemo(() => {
    const TYPE_MAX = 118, levels = nodes.reduce((a, p) => Math.max(a, p.path.split('.').length), 1);
    let lines = 1;
    const sized = {};
    for (const p of nodes) {
      const name = treeTextWidth(p.name || '·', '600 14px Spectral, Georgia, serif') + 22, ty = p.type ? treeTextWidth(p.type, 'italic 11.5px Spectral, Georgia, serif') + 6 : 0;
      lines = Math.max(lines, Math.ceil(ty / TYPE_MAX));
      sized[p.path] = Math.ceil(Math.max(phone ? 44 : 36, name, Math.min(TYPE_MAX, ty)));
    }
    const h = phone ? 34 : 27, under = 14 * lines + 2;
    const put = (apart) => ({ h, under, ...Authoring.treePlaces(picture, (p) => sized[p.path], { gap: 10, apart, row: h + under + (levels > 7 ? 9 : 17), foot: h + under + 2 }) });
    const free = put(26);
    return free.width + PAD * 2 > W ? put(10) : free;           // pieces close up before the drawing scrolls
  }, [picture, phone, W]);
  const inner = places.width + PAD * 2, left = Math.max(PAD, (W - places.width) / 2);
  const here = caret === null || caret === undefined ? null : Authoring.pathAtCaret(roots, caret);
  const stop = nodes.some((p) => p.path === focus) ? focus : '0';      // the one node Tab reaches
  const one = chosen.length === 1 ? nodes.find((p) => p.path === chosen[0]) : null;
  const leaf = one && one.node.word !== undefined;

  // a drawing wider than its box follows the caret in the text
  useEffect(() => {
    const box = boxRef.current, el = here && !chosen.length && box ? box.querySelector('[data-path="' + here + '"]') : null;
    if (!el) return;
    const x = el.offsetLeft - box.clientWidth / 2, y = el.offsetTop, h = el.offsetHeight;
    if (Math.abs(x - box.scrollLeft) > box.clientWidth / 2 - el.offsetWidth) box.scrollLeft = x;
    if (y < box.scrollTop || y + h * 2 > box.scrollTop + box.clientHeight) box.scrollTop = y - box.clientHeight / 2;
    // eslint-disable-next-line
  }, [here, places]);

  const choose = (path, more) => { setTyped(null); setFocus(path); setPick({ src, chosen: Authoring.chooseNode(roots, chosen, path, more) }); };
  const edit = (r) => { setPick(r); if (r.chosen[0]) setFocus(r.chosen[0]); if (r.src !== src) onEdit(r.src); };
  function onKey(e, path) {
    const list = path.split('.'), k = +list.pop(), up = list.join('.'), at = (q) => nodes.some((p) => p.path === q) && q;
    const row = (d) => { const same = nodes.filter((p) => p.path.split('.').length === list.length + 1), i = same.findIndex((p) => p.path === path); return same[i + d] && same[i + d].path; };
    const to = e.key === 'ArrowUp' ? at(up) : e.key === 'ArrowDown' ? at(path + '.0') : e.key === 'ArrowLeft' ? (e.shiftKey ? at(up ? up + '.' + (k - 1) : String(k - 1)) : row(-1)) : e.key === 'ArrowRight' ? (e.shiftKey ? at(up ? up + '.' + (k + 1) : String(k + 1)) : row(1)) : null;
    if (e.key === 'Escape' && chosen.length) { e.preventDefault(); e.stopPropagation(); setPick({ src, chosen: [] }); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && chosen.indexOf(path) !== -1) { e.preventDefault(); edit(Authoring.dropNodes(src, chosen)); return; }
    if (/^Arrow/.test(e.key)) e.preventDefault();
    if (!to) return;
    if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && chosen.indexOf(to) === -1) choose(to, true);
    setFocus(to);
    const el = boxRef.current && boxRef.current.querySelector('[data-path="' + to + '"]');
    if (el) el.focus();
  }
  const say = (p) => [p.name ? (p.node.word !== undefined ? 'word ' : '') + p.name : 'node with no label', p.type && 'type ' + p.type, DRAW_WORD[p.state]].filter(Boolean).join(', ');
  const chips = (act, cls) => labels.filter((l) => !cls || !one || l !== one.name).map((l) => <button key={l} type="button" className={'fe-draw-chip' + (cls || '')} onClick={() => { setTyped(null); act(l); }}>{l}</button>);
  return (
    <div className="fe-draw">
      <div className="fe-draw-box" ref={boxRef} role="group" aria-label="The tree, drawn">
        <div className="fe-draw-in" style={{ width: Math.max(inner, W || inner), height: places.height + PAD * 2 }}>
          <svg aria-hidden="true" width={Math.max(inner, W || inner)} height={places.height + PAD * 2}>
            {places.edges.map(([a, b]) => {
              const p = places.at[a], c = places.at[b], up = nodes.find((x) => x.path === a);
              return <line key={b} x1={left + p.x} y1={PAD + p.y + places.h + (up && up.type ? places.under : 1)} x2={left + c.x} y2={PAD + c.y} />;
            })}
          </svg>
          {nodes.map((p) => {
            const at = places.at[p.path], on = chosen.indexOf(p.path) !== -1;
            return (
              <React.Fragment key={p.path}>
                <button type="button" data-path={p.path} className={'fe-draw-node ' + (p.node.word !== undefined ? 'word' : 'phrase') + (p.state ? ' ' + p.state : '') + (on ? ' on' : '') + (here === p.path && !chosen.length ? ' here' : '')}
                  style={{ left: left + at.x, top: PAD + at.y, height: places.h }} aria-pressed={on} aria-label={say(p)} title={DRAW_WORD[p.state] ? upperFirst(DRAW_WORD[p.state]) : undefined} tabIndex={p.path === stop ? 0 : -1}
                  onFocus={() => setFocus(p.path)} onKeyDown={(e) => onKey(e, p.path)} onClick={(e) => choose(p.path, e.shiftKey)}>{p.name || '·'}</button>
                {p.type && <span className={'fe-draw-type' + (p.state === 'moved' ? ' moved' : '')} aria-hidden="true" style={{ left: left + at.x, top: PAD + at.y + places.h }}>{typeLines(p.type)}</span>}
              </React.Fragment>
            );
          })}
        </div>
      </div>
      {roots.length > 1 && <div className="fe-msg info"><span className="fe-msg-ico">{ico('info', 13)}</span><span className="fe-msg-text">{upperFirst(roots.length < 11 ? ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][roots.length - 2] : roots.length)} pieces to join. Choose neighbours in the drawing and put a node over them.</span></div>}
      {chosen.length > 0 && (
        <div className="fe-draw-bar" role="group" aria-label={one ? 'Change ' + (one.name || 'this node') : 'Change the ' + chosen.length + ' chosen nodes'} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); const f = chosen[0]; setPick({ src, chosen: [] }); const el = boxRef.current.querySelector('[data-path="' + f + '"]'); if (el) el.focus(); } }}>
          <div className="fe-draw-line"><span className="fe-draw-lab">{one ? 'Put over it' : 'Join under'}</span><span className="fe-draw-set">{chips((l) => edit(Authoring.joinNodes(src, chosen, l)))}</span></div>
          {one && (
            <div className="fe-draw-line"><span className="fe-draw-lab">{leaf ? 'Word' : 'Rename to'}</span><span className="fe-draw-set">
              <input className={'fe-draw-name' + (leaf ? ' word' : '')} value={typed !== null ? typed : one.name} aria-label={leaf ? 'Word' : 'Label'} spellCheck={false} autoCapitalize="off" autoCorrect="off"
                onChange={(e) => { const v = e.target.value, r = Authoring.renameNode(src, one.path, v), got = Authoring.treePicture(r.src).nodes.find((p) => p.path === one.path); setTyped(got && got.name === v ? null : v); edit(r); }}
                onBlur={() => setTyped(null)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
              {!leaf && chips((l) => edit(Authoring.renameNode(src, one.path, l)), ' quiet')}
            </span></div>
          )}
          <div className="fe-draw-set">
            {one && !leaf && one.node.children.length > 0 && <button type="button" className="fe-draw-act" onClick={() => edit(Authoring.liftNode(src, one.path))}>Remove only this node</button>}
            <button type="button" className="fe-draw-act del" onClick={() => edit(Authoring.dropNodes(src, chosen))}>{one ? (leaf || !one.node.children.length ? 'Delete' : 'Delete it and its words') : 'Delete ' + (chosen.length === 2 ? 'both' : 'all ' + chosen.length)}</button>
          </div>
        </div>
      )}
    </div>
  );
}
const upperFirst = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

/* ---- ExercisesPanel ------------------------------------------------------- */
// One derivation: its sentence, its tree and what the tree comes to under the
// worksheet's rules (S110: Authoring.diagnoseTree, worked out again only when
// the tree, its marks, the lexicon or the rules change).
// S206: folded, it is one line: how it stands, its sentence, and what is wrong
// with it if anything is. The button that folds it is one element in both states,
// so it keeps the keyboard.
const ROW_STATE = { good: ['check-circle', 'Nothing to put right'], warn: ['alert-triangle', 'To look at'], bad: ['x', 'To put right'], none: ['file-text', 'No tree yet'] };
function DerivationRow({ item, id, set, allow, lex, sections, drawn, labels, open, onFold, moves, onMove, onChange, onFix, onTest, onDuplicate, onDelete }) {
  const targets = JSON.stringify(item.targets || []);
  const look = React.useMemo(() => {
    if (!set) return null;
    try { return Authoring.diagnoseTree(item.tree, set, allow, { composes: item.composes, targets: JSON.parse(targets), lex }); }
    catch (e) { return { ok: false, issues: [{ kind: 'read', level: 'error', msg: 'The tree could not be read: ' + e.message }] }; }
    // `lex` is in step with `set`
    // eslint-disable-next-line
  }, [item.tree, item.composes, targets, set, allow]);
  const has = !!item.tree.trim(), marked = item.composes === false;
  const [caret, setCaret] = useState(null);            // where the text is being edited, while it is
  const means = !!(look && look.ok && !marked && !look.stops);
  const lone = means ? { term: look.term, type: look.type, shifts: [], raised: 0 } : null;      // while nothing else is known
  const notation = set ? set.notation : undefined;
  // S111: every meaning a student could give the tree under these rules, and
  // the targets checked against them, as the app will check an answer
  const nTargets = (item.targets || []).length > 1;
  const found = React.useMemo(() => {
    if (!set || !look || marked || !has || look.issues.some((x) => x.level === 'error') || look.stops) return null;
    try {
      const r = Authoring.meaningsOf(item.tree, set, allow, { targets: JSON.parse(targets).filter(Boolean), budget: 120 });
      const near = r.list.filter((m) => !m.far).map((m) => ({ ...m, name: '' })), far = r.list.filter((m) => m.far);
      if (near.length > 1) {
        const picks = Authoring.pickNames(near);        // S187
        const told = new Set(picks).size === near.length;      // the entries alone tell the readings apart
        near.forEach((m, i) => { m.name = [told ? '' : Authoring.scopeName(item.tree, set, m.term), picks[i]].filter(Boolean).join(', '); });
      }
      near.sort((a, b) => /linear/.test(b.name) - /linear/.test(a.name));      // surface scope first
      return { list: near.concat(far), near: near.length, complete: r.complete };
    } catch (e) { return null; }
    // eslint-disable-next-line
  }, [look, nTargets]);
  const checks = React.useMemo(() => (set && !marked ? Authoring.checkTargets(JSON.parse(targets), set, found, item.targetsMode) : []), [targets, found, item.targetsMode, set, marked]);
  // S113: where each reading is asked for by raising and by type shifting
  const routes = React.useMemo(() => {
    if (!set || !found || !nTargets || item.targetsMode === 'any' || item.targetsRoutes !== 'both' || set.idiom === 'aps') return [];
    try { return Authoring.routeIssues(item.tree, set, allow, JSON.parse(targets).filter(Boolean), { targets: ['x', 'y'], budget: 200 }); } catch (e) { return []; }
    // eslint-disable-next-line
  }, [found, targets, item.targetsMode, item.targetsRoutes]);
  const outOfReach = checks.length === 1 && !!checks[0].issue && checks[0].issue.kind === 'unreached';
  // Put a meaning among the targets: in place of the only one when that one is
  // out of reach, and beside the others otherwise. Two readings get names.
  function useMeanings(ms) {
    const keep = checks.map((c, i) => ({ ...c, src: item.targets[i] })).filter((c) => c.formula && !outOfReach);
    const rows = keep.map((c) => ({ label: c.label, formula: c.formula, src: c.src, m: found.list[c.met] })).concat(ms.map((m) => ({ label: '', formula: Authoring.printMeaning(set, m.term), m })));
    onChange({ targets: rows.map((r) => {
      const label = r.label || (rows.length > 1 && r.m && r.m.name) || '';
      return r.src && label === r.label ? r.src : Authoring.writeTarget(label, r.formula);
    }) });
  }
  const hints = (item.hints || []).filter(Boolean).length;
  const none = !has && (item.instructions || '').trim();
  const shown = found && found.list.length ? found.list : lone ? [lone] : [];
  const nearN = found && found.list.length ? found.near : shown.length;
  const targeted = (i) => checks.some((c) => c.met === i);
  const meaningRow = (m, i) => (
    <div key={i} className="fe-tree-ok">
      <span className="fe-msg-ico" title="A meaning the tree can have under this worksheet's rules">✓</span>
      <span className="fe-means"><Notation ast={m.term} mode={notation} /> <span className="fe-means-ty">: <TypeBadge type={m.type} /></span>
        {(m.raised > 0 || m.shifts.length > 0) && <span className="fe-means-by">{m.raised > 0 && m.shifts.length > 0 ? 'by raising and a type shift' : m.raised > 0 ? 'by raising' : 'by a type shift'}</span>}
        {Object.keys(m.picks || {}).length > 0 && <span className="fe-means-by">{Object.values(m.picks).map((x) => x.word + ' as ' + x.as).join(', ')}</span>}</span>
      {found && (targeted(i) ? <span className="fe-means-tag">target</span>
        : <button type="button" className="fe-msg-fix" onClick={() => useMeanings([m])}>{outOfReach ? 'Use this instead' : checks.some((c) => c.formula) ? 'Use this too' : 'Use this meaning'}</button>)}
    </div>
  );
  const issues = none ? [{ kind: 'notree', level: 'info', msg: 'No tree yet. The worksheet leaves this derivation out until it has one.' }] : ((look && look.issues) || []).filter((x) => !(x.kind === 'byhand' && shown.length) && !(x.kind === 'nobracket' && drawn));      // the drawing says it
  const wrong = issues.concat(checks.map((c) => c.issue).filter(Boolean), routes).filter((x) => x.level !== 'info');
  const worst = wrong.find((x) => x.level === 'error') || wrong[0];
  const stands = !has ? 'none' : worst ? (worst.level === 'error' ? 'bad' : 'warn') : 'good';
  const name = item.instructions.trim() || Authoring.wordsIn(item.tree) || 'Empty derivation';
  const arrow = (dir) => (
    <button className={'fe-gt-btn fe-move-' + (dir < 0 ? 'up' : 'down')} disabled={!moves[dir]} onClick={() => onMove(dir)}
      title={moves[dir] || undefined} aria-label={moves[dir] || (dir < 0 ? 'Move derivation up' : 'Move derivation down')}>{dir < 0 ? '↑' : '↓'}</button>
  );
  const row = (
    <div className="fe-tree-row">
      <button type="button" className="fe-fold" aria-expanded={open} aria-label={open ? 'Fold this derivation' : undefined} title={open ? 'Fold this derivation' : undefined} onClick={onFold}>
        {ico(open ? 'chevron-down' : 'chevron-right', 14)}
        {!open && <span className={'fe-stands ' + stands}>{ico(ROW_STATE[stands][0], 13)}<span className="sr-only">{ROW_STATE[stands][1]}: </span></span>}
        {!open && <span className="fe-fold-name">{name}</span>}
      </button>
      {open && <input className="fe-tree-inst" value={item.instructions} placeholder="Sentence / instructions (optional)…" aria-label="Sentence or instructions"
        onChange={e => onChange({ instructions: e.target.value })} spellCheck={false} />}
      <div className="fe-tree-actions">
        <button className="fe-test-btn" disabled={!has || !set} onClick={onTest} aria-label={open ? undefined : 'Test'} title="Open the worksheet at this derivation, as a student gets it">{open ? <>{icoL('play', 12)}Test</> : ico('play', 12)}</button>
        {arrow(-1)}{arrow(1)}
      </div>
    </div>
  );
  const place = { 'data-deriv': id.replace(/^fe-d-/, ''), 'data-did': item.id };
  if (!open) return (
    <div className="fe-tree-item is-folded" {...place}>
      {row}
      {worst && <div className="fe-msgs"><FeIssue issue={{ ...worst, fixes: [] }} onFix={onFix} /></div>}
    </div>
  );
  return (
    <div className="fe-tree-item" {...place}>
      {row}
      {look && look.stops && marked && <span className="fe-tree-nc" title="Does not compose under this worksheet's rules, as marked: the student sees a red X where composition stops">✕ does not compose</span>}
      <textarea className="fe-tree-input mono" value={item.tree} rows={2} aria-label="Tree" aria-describedby={issues.length || shown.length ? id + '-msg' : undefined}
        placeholder="[.S [.DP Frodo ] [.VP runs ] ]"
        onSelect={e => setCaret(e.currentTarget.selectionStart)} onBlur={() => setCaret(null)}
        onChange={e => onChange({ tree: e.target.value })} spellCheck={false} />
      {drawn && has && <TreeDrawing src={item.tree} set={set} allow={allow} caret={caret} labels={labels} onEdit={(tree) => onChange({ tree })} />}
      {(issues.length > 0 || shown.length > 0) && (
        <div className="fe-msgs" id={id + '-msg'}>
          {shown.slice(0, nearN).map(meaningRow)}
          {nearN > 1 && !shown.slice(0, nearN).some((m, i) => targeted(i)) && <div className="fe-msg info"><span className="fe-msg-fixes"><button type="button" className="fe-msg-fix" onClick={() => useMeanings(shown.slice(0, nearN))}>{nearN === 2 ? 'Use both readings' : 'Use all ' + nearN}</button></span></div>}
          {shown.length > nearN && (
            <details className="fe-means-more"><summary>{shown.length - nearN} more by type-shifting a noun phrase</summary>{shown.slice(nearN).map((m, i) => meaningRow(m, nearN + i))}</details>
          )}
          {issues.map((x, n) => <FeIssue key={x.kind + n} issue={x} onFix={onFix} />)}
        </div>
      )}
      <div className="fe-tree-meta">
        {!marked && <TargetRows id={id} targets={item.targets || []} checks={checks} item={item} set={set} onChange={onChange} />}
        {routes.length > 0 && <div className="fe-msgs">{routes.map((x) => <FeIssue key={x.kind} issue={x} onFix={onFix} />)}</div>}
        {(item.expected || '').trim() && (
          // the check an author could write before targets could be edited
          <div className="fe-exp-field">
            <span className="fe-exp-label">Expected</span>
            <input className="fe-exp-input mono" value={item.expected} aria-label="Expected meaning"
              onChange={e => onChange({ expected: e.target.value })} spellCheck={false} />
            <button type="button" className="fe-msg-fix" onClick={() => onChange({ targets: (item.targets || []).concat(item.expected.trim()), expected: '' })}>Make it a target</button>
          </div>
        )}
        <input className="fe-note-input" value={item.note || ''} placeholder="Teacher note (optional)…"
          onChange={e => onChange({ note: e.target.value })} spellCheck={false} />
        {!(set && set.idiom === 'aps') && (
          <label className="fe-nc-field" title="A structure designed not to compose: the student sees a red X where composition stops, and the derivation is done there.">
            <input type="checkbox" checked={marked} onChange={e => onChange({ composes: e.target.checked ? false : undefined })} />
            <span>Does not compose</span>
          </label>
        )}
        <details className="fe-hints-det">
          <summary className="fe-hints-sum">{icoL('lightbulb', 13)}Hints{hints ? ' (' + hints + ')' : ''}</summary>
          <textarea className="fe-hints-ta mono" rows={3} spellCheck={false}
            placeholder={'One hint per line, revealed in order.\nThe final stage offers "Show answer".'}
            value={(item.hints || []).join('\n')}
            onChange={e => onChange({ hints: e.target.value.split('\n') })} />
        </details>
        {sections && sections.length > 0 && (
          <span className="fe-sec-field">
            <span className="lab">{icoL('file-text', 13)}§</span>
            <select className="fe-sec-sel" value={item.section || ''} title="Link this exercise to a notes section" aria-label="Notes section"
              onChange={e => onChange({ section: e.target.value })}>
              <option value="">none</option>
              {sections.map(s => <option key={s.key} value={s.key}>{s.key} · {s.title.replace(/^\s*§?\s*[0-9.]+\s*/, '').slice(0, 22)}</option>)}
            </select>
          </span>
        )}
        <div className="fe-tree-foot">
          <button type="button" className="fe-foot-btn" onClick={onDuplicate}>{icoL('copy', 13)}Duplicate</button>
          <button type="button" className="fe-foot-btn fe-foot-del" onClick={onDelete}>{icoL('x', 13)}Remove</button>
        </div>
      </div>
    </div>
  );
}

// The meanings a derivation has to reach. A target is kept as the file writes
// it, "name: formula"; a row edits the two halves, and holds what is typed
// until it differs from what the file would give back.
function TargetRows({ id, targets, checks, item, set, onChange }) {
  const many = targets.length > 1, mode = item.targetsMode;
  const upd = (i, str) => onChange({ targets: targets.map((t, k) => (k === i ? str : t)) });
  return (
    <div className="fe-targets" role="group" aria-label={many ? 'Readings to derive' : 'Target meaning'}>
      <div className="fe-targets-head">
        <span className="fe-exp-label">{many ? 'Readings' : 'Target'}</span>
        {!targets.length && <span className="fe-targets-none">None, so any finished derivation counts as solved.</span>}
        {many && (
          <select className="fe-targets-mode" value={mode === 'any' ? 'any' : 'all'} aria-label="Which readings the student derives"
            onChange={(e) => onChange({ targetsMode: e.target.value === 'any' ? 'any' : undefined })}>
            <option value="all">the student derives each one</option>
            <option value="any">any one of them is enough</option>
          </select>
        )}
        <button type="button" className="fe-msg-fix" onClick={() => onChange({ targets: targets.concat('') })}>{targets.length ? '+ Add a reading' : '+ Write a target'}</button>
      </div>
      {targets.map((t, i) => <TargetRow key={i} id={id + '-t' + i} src={t} many={many} check={checks[i]} set={set} n={i + 1} onChange={(s) => upd(i, s)} onDelete={() => onChange({ targets: targets.filter((_, k) => k !== i) })} />)}
      {many && mode !== 'any' && (
        <div className="fe-targets-set">
          <label><span>Students see</span>
            <select className="fe-targets-mode" value={item.targetsShown === 'count' ? 'count' : 'names'} onChange={(e) => onChange({ targetsShown: e.target.value === 'count' ? 'count' : undefined })}>
              <option value="names">the names of the readings</option>
              <option value="count">how many readings there are</option>
            </select></label>
          {!(set && set.idiom === 'aps') && <label><span>Each is derived</span>
            <select className="fe-targets-mode" value={item.targetsRoutes === 'both' ? 'both' : 'any'} onChange={(e) => onChange({ targetsRoutes: e.target.value === 'both' ? 'both' : undefined })}>
              <option value="any">by any route</option>
              <option value="both">by raising and by type shifting</option>
            </select></label>}
        </div>
      )}
    </div>
  );
}
function TargetRow({ id, src, many, check, set, n, onChange, onDelete }) {
  const split = () => { const r = F.readTarget(set, src); return { label: r.label, formula: r.formula }; };
  const [draft, setDraft] = useState(split);
  const typed = Authoring.writeTarget(draft.label, draft.formula);
  const live = typed === src || typed === Authoring.writeTarget(split().label, split().formula) ? draft : split();
  const put = (p) => { const d = { ...live, ...p }; setDraft(d); onChange(Authoring.writeTarget(d.label, d.formula)); };
  const issue = check && check.issue, named = many || !!live.label;
  return (
    <div className="fe-target">
      <div className={'fe-target-row' + (named ? ' named' : '')}>
        {named && <input className="fe-exp-input fe-target-name" value={live.label} placeholder="name, as in every > some" aria-label={'Name of reading ' + n} spellCheck={false} onChange={(e) => put({ label: e.target.value })} />}
        <textarea className="fe-exp-input fe-target-formula mono" rows={1} value={live.formula} placeholder="the meaning to derive" aria-label={(many ? 'Meaning of reading ' : 'Target meaning ') + n} aria-describedby={issue ? id : undefined} spellCheck={false}
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
          onChange={(e) => put({ formula: e.target.value.replace(/\s*\n\s*/g, ' ') })} onBlur={() => { const u = E.asciiToUnicode(live.formula); if (u !== live.formula && E.tryParse(live.formula, set && set.notation).ok) put({ formula: u }); }} />
        {check && check.met !== -1 && <span className="fe-exp-tick" title="A derivation this worksheet allows reaches this meaning">✓</span>}
        <button type="button" className="fe-del-btn" onClick={onDelete} aria-label={'Remove target ' + n} title="Remove">×</button>
      </div>
      {issue && <FeIssue issue={issue} id={id} onFix={() => {}} />}
    </div>
  );
}

const filledTree = (t) => !!((t.tree || '').trim() || (t.instructions || '').trim());
function ExercisesPanel({ groups, setGroups, trialSet, allow, lex, onTest, onFix, sections, folds, onRemoved, pane }) {
  function addGroup()  { setGroups(g => [...g, emptyGroup()]); }
  const titleOf = (g) => '“' + ((g.title || '').trim() || 'Untitled exercise') + '”';
  function delGroup(i) {
    const g = groups[i], n = g.trees.filter(filledTree).length;
    setGroups(x => x.filter((_, j) => j !== i));
    if (n || (g.title || '').trim() || (g.instructions || '').trim()) onRemoved(titleOf(g) + (n ? ' and its ' + (n === 1 ? 'derivation' : n + ' derivations') : '') + (n ? ' were' : ' was') + ' removed.');
  }
  function updGroup(i, patch) { setGroups(g => g.map((x, j) => j === i ? { ...x, ...patch } : x)); }
  function moveGroup(i, dir) { setGroups(g => { const j = i + dir; if (j < 0 || j >= g.length) return g; const n = g.slice(); const [it] = n.splice(i, 1); n.splice(j, 0, it); return n; }); }
  function dupGroup(i) { setGroups(g => { const n = g.slice(); const copy = JSON.parse(JSON.stringify(g[i])); copy.title = (g[i].title || 'Group') + ' (copy)'; copy.id = genId(); copy.trees = (copy.trees || []).map(t => ({ ...t, id: genId(), at: undefined })); n.splice(i + 1, 0, copy); return n; }); }
  function addTree(i)  { const t = emptyTree(); folds.set(t.id, true); setGroups(g => g.map((x, j) => j === i ? { ...x, trees: [...x.trees, t] } : x)); }
  function delTree(i, k) {
    const t = groups[i].trees[k];
    setGroups(g => g.map((x, j) => j === i ? { ...x, trees: x.trees.filter((_, m) => m !== k) } : x));
    if (filledTree(t)) onRemoved('“' + (t.instructions.trim() || Authoring.wordsIn(t.tree) || 'A derivation') + '” was removed.');
  }
  // S206: one place up or down, into the exercise before or after at either end.
  // The arrow keeps the keyboard, or its fellow where it has come to the end.
  const boxRef = React.useRef(null), moved = React.useRef(null);
  function moveTree(i, k, dir) {
    const m = Authoring.moveTree(groups, i, k, dir), was = groups[i].trees[k].id;
    if (!m) return;
    if (m.id !== was) folds.set(m.id, folds.isOpen(was));
    moved.current = { id: m.id, dir };
    setGroups(m.groups);
  }
  React.useLayoutEffect(() => {
    const m = moved.current; moved.current = null;
    const row = m && Array.from(boxRef.current.querySelectorAll('[data-did]')).find((e) => e.getAttribute('data-did') === m.id);
    if (!row) return;
    const [a, b] = m.dir < 0 ? ['.fe-move-up', '.fe-move-down'] : ['.fe-move-down', '.fe-move-up'], el = row.querySelector(a + ':not(:disabled)') || row.querySelector(b);
    el.focus({ preventScroll: true }); row.scrollIntoView({ block: 'nearest' });
  }, [groups]);
  const movesOf = (i, k) => ({
    [-1]: k > 0 ? 'Move derivation up' : i > 0 ? 'Move to the end of ' + titleOf(groups[i - 1]) : '',
    1: k < groups[i].trees.length - 1 ? 'Move derivation down' : i < groups.length - 1 ? 'Move to the start of ' + titleOf(groups[i + 1]) : '',
  });
  const all = groups.reduce((a, g) => a.concat(g.trees.map((t) => t.id)), []), anyOpen = all.some(folds.isOpen);
  // duplicate a single derivation (the exercise a student solves): insert a
  // fresh-id copy right after the original so it appears in the list, editable.
  function dupTree(i, k) { const copyId = genId(); folds.set(copyId, true); setGroups(g => g.map((x, j) => {
    if (j !== i) return x;
    const src = x.trees[k];
    const copy = { ...JSON.parse(JSON.stringify(src)), id: copyId, at: undefined };
    const trees = x.trees.slice(); trees.splice(k + 1, 0, copy);
    return { ...x, trees };
  })); }
  // S112: the drawings, shown unless switched off in this browser
  const [drawn, setDrawn] = useState(() => load('lc2-fe-draw', true) !== false);
  const flipDrawn = () => { save('lc2-fe-draw', !drawn); setDrawn(!drawn); };
  const labels = React.useMemo(() => Authoring.labelsIn(groups.reduce((a, g) => a.concat(g.trees.map((t) => t.tree)), [])), [groups]);
  function updTree(i, k, patch) { setGroups(g => g.map((x, j) => j === i ? { ...x, trees: x.trees.map((t, m) => m === k ? { ...t, ...patch } : t) } : x)); }

  return (
    <div {...pane.attrs} className={'fe-ex-panel' + (pane.off ? ' is-off' : '')} ref={boxRef}>
      <div className="fe-panel-head">
        <span>Exercises</span>
        <div className="fe-lex-head-actions">
          {all.length > 1 && <button type="button" className="fe-foot-btn fe-fold-all" onClick={() => folds.setAll(!anyOpen)}>{anyOpen ? 'Fold all' : 'Open all'}</button>}
          <label className="fe-draw-switch"><input type="checkbox" checked={drawn} onChange={flipDrawn} />Draw the trees</label>
          <button className="fe-add-btn" onClick={addGroup}>+ Add exercise</button>
        </div>
      </div>
      <div className="fe-groups">
        {groups.map((g, i) => (
          <div key={g.id || i} className="fe-group">
            <div className="fe-group-hdr">
              <input className="fe-group-title" value={g.title} placeholder="Exercise title…"
                onChange={e => updGroup(i, { title: e.target.value })} />
              <div className="fe-group-tools">
                <button className="fe-gt-btn" disabled={i === 0} onClick={() => moveGroup(i, -1)} title="Move exercise up" aria-label="Move exercise up">↑</button>
                <button className="fe-gt-btn" disabled={i === groups.length - 1} onClick={() => moveGroup(i, 1)} title="Move exercise down" aria-label="Move exercise down">↓</button>
                <button className="fe-gt-btn" onClick={() => dupGroup(i)} title="Duplicate exercise" aria-label="Duplicate exercise">{ico('copy', 13)}</button>
                <button className="fe-gt-btn fe-gt-del" onClick={() => delGroup(i)} title="Remove exercise" aria-label="Remove exercise">×</button>
              </div>
            </div>
            <textarea className="fe-group-dir" value={g.instructions || ''} rows={1} aria-label="Instructions for this exercise"
              placeholder="Instructions, shown with a type mismatch (optional)…"
              title="Kept with the exercise. Students see them above a derivation marked Does not compose; the app does not show them with other derivations."
              onChange={e => updGroup(i, { instructions: e.target.value })} />
            <div className="fe-trees">
              {g.trees.map((item, k) => (
                <DerivationRow key={item.id || k} id={'fe-d-' + i + '-' + k} item={item} set={trialSet} allow={allow} lex={lex} sections={sections} drawn={drawn} labels={labels}
                  open={folds.isOpen(item.id)} onFold={() => folds.set(item.id, !folds.isOpen(item.id))} moves={movesOf(i, k)} onMove={(dir) => moveTree(i, k, dir)}
                  onChange={(patch) => updTree(i, k, patch)}
                  onFix={(f) => { if (f.src !== undefined) updTree(i, k, { tree: f.src }); else onFix(f); }}
                  onTest={() => onTest(i, k)} onDuplicate={() => dupTree(i, k)} onDelete={() => delTree(i, k)} />
              ))}
            </div>
            <button className="fe-add-tree-btn" onClick={() => addTree(i)}>+ Add derivation</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---- a copy of a worksheet to start from (S209) ----------------------------- */
function CopyWorksheet({ sources, loadSource, onTake, onClose }) {
  const [find, setFind] = useState('');
  const [says, setSays] = useState('');
  const boxRef = React.useRef(null), firstRef = React.useRef(null), asked = React.useRef(0);
  useEffect(() => {
    const opener = document.activeElement;
    if (firstRef.current) firstRef.current.focus();
    return () => { asked.current++; try { if (opener && opener.focus) opener.focus(); } catch (e) {} };
  }, []);
  const q = find.trim().toLowerCase(), shown = (sources || []).filter((w) => !q || (w.title + ' ' + w.coll).toLowerCase().indexOf(q) !== -1);
  const colls = [];
  shown.forEach((w) => { const c = colls.find((x) => x.name === w.coll); if (c) c.list.push(w); else colls.push({ name: w.coll, list: [w] }); });
  async function take(w) {
    const turn = ++asked.current;
    let text = w.text;
    if (!text) {
      setSays('Fetching “' + w.title + '”…');
      try { text = await loadSource(w); } catch (e) { if (turn === asked.current) setSays('“' + w.title + '” could not be fetched. Check your connection and choose it again.'); return; }
      if (turn !== asked.current) return;
    }
    const got = Authoring.openWorksheet(Authoring.copyText(text, w.title));
    if (got.error) setSays('“' + w.title + '” was not opened. ' + got.error); else onTake(got.state);
  }
  return (
    <div className="pal-scrim ul-scrim" onClick={onClose}>
      <div className="ul-dialog fe-bring" ref={boxRef} role="dialog" aria-modal="true" aria-label="Copy a worksheet" onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; } window.composeKeepTabIn(e, boxRef.current); }}>
        <div className="ul-head">
          <div className="ul-title">Copy a worksheet</div>
          <button type="button" className="ul-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="fe-bring-tools">
          <input ref={firstRef} className="fe-exp-input" value={find} placeholder="Find a worksheet…" aria-label="Find a worksheet" spellCheck={false} onChange={(e) => setFind(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && q && shown.length) { e.preventDefault(); take(shown[0]); } }} />
        </div>
        <div role="status" className="fe-bring-says">{says || 'The copy is yours to change. The original stays as it is.'}</div>
        <div className="fe-bring-list">
          {colls.map((c) => (
            <section key={c.name} className="fe-copy-coll" aria-label={c.name}>
              <h3>{c.name}</h3>
              {c.list.map((w) => <button key={w.key} type="button" className="fe-copy-row" onClick={() => take(w)}><span>{w.title}</span>{w.n > 0 && <small>{w.n === 1 ? '1 derivation' : w.n + ' derivations'}</small>}</button>)}
            </section>
          ))}
          {!shown.length && <div className="fe-bring-none">{q ? 'No worksheet has “' + find.trim() + '” in its title.' : 'No worksheets to copy yet.'}</div>}
        </div>
      </div>
    </div>
  );
}

/* ---- entries from another worksheet (S186) --------------------------------- */
// `sources` lists the worksheets there are, { key, title, coll, text }; one of the
// library that is not loaded has no text, and `loadSource` fetches it. What may
// come over, and how it is written here, is Authoring.entriesOffered's to say.
function BringEntries({ state, sources, loadSource, onTake, onClose }) {
  const [key, setKey] = useState('');
  const [from, setFrom] = useState(null);              // { name, state, rows } or { error }
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState([]);
  const [find, setFind] = useState('');
  const boxRef = React.useRef(null), firstRef = React.useRef(null), asked = React.useRef(0);
  useEffect(() => {
    const opener = document.activeElement;
    if (firstRef.current) firstRef.current.focus();
    return () => { try { if (opener && opener.focus) opener.focus(); } catch (e) {} };
  }, []);
  const colls = React.useMemo(() => {
    const by = [];
    (sources || []).forEach((w) => { const c = by.find((x) => x.name === w.coll); if (c) c.list.push(w); else by.push({ name: w.coll, list: [w] }); });
    return by;
  }, [sources]);
  function read(name, text) {
    setFind(''); setPicked([]);
    const got = Authoring.openWorksheet(text);
    if (got.error) { setFrom({ error: '“' + name + '” was not opened. ' + got.error }); return; }
    const offer = Authoring.entriesOffered(state, got.state);
    if (offer.error) { setFrom({ error: offer.error }); return; }
    setFrom({ name, state: got.state, rows: offer.rows });
    setPicked(offer.rows.filter((r) => r.wanted && r.status === 'new').map((r) => r.at));
  }
  async function choose(k) {
    setKey(k); setFrom(null); setPicked([]);
    const w = (sources || []).find((x) => x.key === k), turn = ++asked.current;
    if (!w) return;
    if (w.text) { read(w.title, w.text); return; }
    setBusy(true);
    try { const text = await loadSource(w); if (turn === asked.current) read(w.title, text); }
    catch (e) { if (turn === asked.current) setFrom({ error: '“' + w.title + '” could not be fetched. Check your connection and choose it again.' }); }
    if (turn === asked.current) setBusy(false);
  }
  function fromFile() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,.compose.json,.txt';
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return; asked.current++; setBusy(false); setKey(''); read(f.name, await f.text()); };
    inp.click();
  }
  const rows = (from && from.rows) || [], open = (r) => r.status === 'new' || r.status === 'differs';
  const q = find.trim().toLowerCase();
  const shown = rows.filter((r) => !q || r.words.some((w) => w.toLowerCase().indexOf(q) !== -1) || r.den.toLowerCase().indexOf(q) !== -1)
    .map((r, i) => [r, i]).sort((a, b) => (b[0].wanted - a[0].wanted) || (open(b[0]) - open(a[0])) || a[1] - b[1]).map((x) => x[0]);
  const fresh = shown.filter((r) => r.status === 'new').map((r) => r.at), allIn = fresh.length > 0 && fresh.every((at) => picked.indexOf(at) !== -1);
  const flip = (at) => setPicked((p) => (p.indexOf(at) === -1 ? p.concat([at]) : p.filter((x) => x !== at)));
  const wanted = rows.filter((r) => r.wanted).length;
  const STATUS = { here: 'Already in this worksheet', differs: 'Another entry here', stopped: 'Cannot come over' };
  return (
    <div className="pal-scrim ul-scrim" onClick={onClose}>
      <div className="ul-dialog fe-bring" ref={boxRef} role="dialog" aria-modal="true" aria-label="Entries from another worksheet" onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; } window.composeKeepTabIn(e, boxRef.current); }}>
        <div className="ul-head">
          <div className="ul-title">Entries from another worksheet</div>
          <button type="button" className="ul-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="fe-bring-from">
          <select ref={firstRef} className="fe-vt-sel" value={key} aria-label="Worksheet" onChange={(e) => choose(e.target.value)}>
            <option value="">Choose a worksheet…</option>
            {colls.map((c) => <optgroup key={c.name} label={c.name}>{c.list.map((w) => <option key={w.key} value={w.key}>{w.title}</option>)}</optgroup>)}
          </select>
          <button type="button" className="btn-ghost" onClick={fromFile}>{icoL('upload')}From a file…</button>
        </div>
        <div role="status" className="fe-bring-says">
          {busy ? 'Fetching the worksheet…' : from && from.error ? from.error
            : from ? (rows.length ? rows.length + (rows.length === 1 ? ' entry' : ' entries') + ' in “' + from.name + '”.' + (wanted ? ' Your trees need ' + (wanted === 1 ? 'one of them' : wanted + ' of them') + ', first in the list.' : '') : '“' + from.name + '” has no entries.')
            : 'The declarations an entry needs come with it.'}
        </div>
        {rows.length > 0 && <React.Fragment>
          <div className="fe-bring-tools">
            <input className="fe-exp-input" value={find} placeholder="Find a word…" aria-label="Find a word" spellCheck={false} onChange={(e) => setFind(e.target.value)} />
            {fresh.length > 1 && <button type="button" className="fe-msg-fix" onClick={() => setPicked((p) => (allIn ? p.filter((x) => fresh.indexOf(x) === -1) : p.concat(fresh.filter((x) => p.indexOf(x) === -1))))}>{allIn ? 'Clear the new ones' : 'Choose all ' + fresh.length + ' new'}</button>}
          </div>
          <div className="fe-bring-list" role="group" aria-label="Entries">
            {shown.map((r) => (
              <label key={r.at} className={'fe-bring-row ' + r.status + (picked.indexOf(r.at) !== -1 ? ' on' : '')}>
                <input type="checkbox" checked={picked.indexOf(r.at) !== -1} disabled={!open(r)} onChange={() => flip(r.at)} />
                <span className="fe-bring-word mono">{r.words.join(', ')}{r.wanted && <span className="fe-means-tag">needed</span>}</span>
                <span className="fe-bring-den">{r.term ? <Notation ast={r.term} mode={r.status === 'stopped' ? from.state.base && from.state.base.notation : state.base && state.base.notation} /> : r.den || 'translated by its rule'}</span>
                <span className="fe-bring-type">{r.type && Authoring.idiomOf(state) !== 'aps' ? E.typeToStr(r.type) : ''}</span>
                {(r.note || STATUS[r.status]) && <span className="fe-bring-note"><CodeText>{r.note || STATUS[r.status] + '.'}</CodeText></span>}
              </label>
            ))}
            {!shown.length && <div className="fe-bring-none">No entry has “{find.trim()}” in it.</div>}
          </div>
        </React.Fragment>}
        <div className="fe-bring-foot">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={!picked.length} onClick={() => onTake(Authoring.takeEntries(state, from.state, rows, picked), picked.length, from.name)}>
            {picked.length > 1 ? 'Add ' + picked.length + ' entries' : 'Add entry'}</button>
        </div>
      </div>
    </div>
  );
}

/* ---- a type shift of the worksheet's own (S188) --------------------------- */
const OWN_STARTS = [
  { label: 'Geach', what: 'waits for an argument', o: { name: 'Geach', from: '<σ,τ>', to: '<<e,σ>,<e,τ>>', den: 'Lf.Lg.Lx.f(g(x))' } },
  { label: 'z', what: 'binds a pronoun below (Jacobson)', o: { name: 'z', from: '<σ,<e,τ>>', to: '<<e,σ>,<e,τ>>', den: 'Lf.Lg.Lx.f(g(x))(x)' } },
  { label: 'Lift, any type', what: 'argument to function', o: { name: 'Lift (any type)', from: 'σ', to: '<<σ,t>,t>', den: 'Lx.Lf.f(x)' } },
  { label: 'Unit set', what: 'a meaning to its alternatives', o: { name: 'Unit set', from: 'σ', to: '<σ,t>', den: 'Lx.Ly.(y=x)' } },
];
function ShiftDialog({ set, all, first, onSave, onDelete, onClose }) {
  const [o, setO] = useState(first || Authoring.emptyOwn());
  const boxRef = React.useRef(null), nameRef = React.useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    if (nameRef.current) nameRef.current.focus();
    return () => { try { if (opener && opener.isConnected) opener.focus(); } catch (e) {} };
  }, []);
  const put = (p) => setO((x) => ({ ...x, ...p }));
  const read = React.useMemo(() => Authoring.readOwn(set, o), [set, o]);
  const issues = React.useMemo(() => Authoring.ownIssues(set, o, all), [set, o, all]);
  const tried = React.useMemo(() => Authoring.ownTried(set, read.op), [set, read]);
  const blank = !(o.name || '').trim() && !(o.from || '').trim() && !(o.den || '').trim();
  // nothing is said of a field that has not been reached
  const reached = { name: !!((o.from || '').trim() || (o.den || '').trim()), from: !!((o.from || '').trim() || (o.den || '').trim()), to: true, denotation: !!(o.den || '').trim(), den: true };
  const said = (f) => issues.filter((x) => (x.field === f || (f === 'denotation' && x.field === 'den')) && reached[x.field]);
  const ready = !!read.op && !issues.some((x) => x.level === 'error');
  const typeIn = (key, label, hint, extra) => (
    <div className="fe-own-field">
      <label htmlFor={'own-' + key}>{label}</label>
      <input id={'own-' + key} className="fe-exp-input mono" value={o[key] || ''} placeholder={hint} spellCheck={false} autoComplete="off" autoCapitalize="none" aria-describedby={said(key).length ? 'own-msg-' + key : undefined}
        onChange={(e) => put({ [key]: e.target.value })} onBlur={(e) => { const t = F.readShiftType(e.target.value); if (t) put({ [key]: E.typeToStr(t) }); }} />
      {extra}
      {said(key).map((x) => <FeIssue key={x.kind} id={'own-msg-' + key} issue={x.kind === 'open' ? { ...x, fixes: [{ label: 'Use `' + read.guess + '`' }] } : x} onFix={() => put({ to: read.guess })} />)}
    </div>
  );
  return (
    <div className="pal-scrim ul-scrim">
      <div className="ul-dialog fe-bring fe-own" ref={boxRef} role="dialog" aria-modal="true" aria-label={first ? 'Change a type shift' : 'Define a type shift'} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; } window.composeKeepTabIn(e, boxRef.current); }}>
        <div className="ul-head">
          <div className="ul-title">{first ? 'Change a type shift' : 'Define a type shift'}</div>
          <button type="button" className="ul-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="fe-own-body">
          {!first && blank && <div className="fe-own-starts" role="group" aria-label="Start from">
            <span className="fe-own-lab">Start from</span>
            {OWN_STARTS.map((s) => <button key={s.label} type="button" className="fe-msg-fix" title={s.what} onClick={() => put({ ...s.o, from: E.typeToStr(F.readShiftType(s.o.from)), to: E.typeToStr(F.readShiftType(s.o.to)) })}>{s.label}</button>)}
          </div>}
          <div className="fe-own-field">
            <label htmlFor="own-name">Name</label>
            <input id="own-name" ref={nameRef} className="fe-exp-input" value={o.name || ''} placeholder="as students see it" autoComplete="off" onChange={(e) => put({ name: e.target.value })} />
            {said('name').map((x) => <FeIssue key={x.kind} issue={x} onFix={() => {}} />)}
          </div>
          <div className="fe-own-two">
            {typeIn('from', 'From', '⟨e,t⟩')}
            {typeIn('to', 'To', read.to ? E.typeToStr(read.to) : 'worked out where it can be')}
          </div>
          <div className="fe-own-vars">A Greek letter stands for any type:
            {['σ', 'τ', 'ρ'].map((g) => <button key={g} type="button" className="fe-draw-chip" aria-label={'Put in ' + g} onMouseDown={(e) => e.preventDefault()} onClick={() => insertSym(g)}>{g}</button>)}
          </div>
          <div className="fe-own-field">
            <label htmlFor="own-den">What it does</label>
            <input id="own-den" className="fe-exp-input mono" value={o.den || ''} placeholder="LP.Ex.P(x), a function from the meaning of the node" spellCheck={false} autoComplete="off" autoCapitalize="none" onChange={(e) => put({ den: e.target.value })} />
            {said('denotation').map((x) => <FeIssue key={x.kind} issue={x} onFix={() => {}} />)}
          </div>
          <div className="fe-own-field">
            <label htmlFor="own-says">In words <span className="fe-own-opt">optional, shown to students</span></label>
            <input id="own-says" className="fe-exp-input" value={o.says || ''} placeholder="a predicate becomes a statement that something satisfies it" autoComplete="off" onChange={(e) => put({ says: e.target.value })} />
          </div>
          {read.op && <div className="fe-own-shows" role="status">
            <div className="fe-own-line"><Notation ast={read.op.ast} /> <span className="fe-means-ty">: {read.op.input} → {read.op.output}</span></div>
            {tried.length ? <React.Fragment>
              <div className="fe-own-lab">In your lexicon it applies to {tried.length === 1 ? 'one entry' : tried.length + ' entries'}</div>
              {tried.slice(0, 4).map((x, i) => <div key={i} className="fe-own-tried"><b>{x.word.replace(/_/g, ' ')}</b> <Notation ast={x.term} mode={set && set.notation} /> <TypeBadge type={x.type} /></div>)}
              {tried.length > 4 && <div className="fe-own-lab">and {tried.length - 4} more</div>}
            </React.Fragment> : <div className="fe-own-lab">It applies to no entry of your lexicon. It may still apply to a phrase.</div>}
          </div>}
        </div>
        <div className="fe-bring-foot">
          {first && <button type="button" className="btn-ghost fe-own-del" onClick={onDelete}>{icoL('trash-2')}Delete</button>}
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => onSave(o)}>{first ? 'Save' : 'Add type shift'}</button>
        </div>
      </div>
    </div>
  );
}

/* ---- the whole worksheet checked (S186) ------------------------------------ */
// The work of Authoring.checkSteps, a few steps between two paints, done again a
// moment after each edit while the panel is open. → { items, busy }
const CHECK_OPTS = (sections) => ({ budget: 200, sections: sections.map((x) => x.key) });
function runCheck(state, sections, done) {
  let off = false; const out = [];
  const steps = Authoring.checkSteps(state, CHECK_OPTS(sections));
  (function some() {
    if (off) return;
    const until = Date.now() + 30;
    while (steps.length && Date.now() < until) out.push(...steps.shift()());
    if (steps.length) setTimeout(some, 0); else done(out);
  })();
  return () => { off = true; };
}
function CheckPanel({ state, sections, then, onGo, onFix, onClose, onAnyway }) {
  const [found, setFound] = useState(then ? then.items : null);
  const [busy, setBusy] = useState(!then);
  const headRef = React.useRef(null), seenState = React.useRef(then ? state : null);
  useEffect(() => { if (headRef.current) headRef.current.focus(); }, []);
  useEffect(() => {
    if (seenState.current === state) return undefined;
    const first = seenState.current === null;
    seenState.current = state;
    let stop = null;
    setBusy(true);
    const t = setTimeout(() => { stop = runCheck(state, sections, (items) => { setFound(items); setBusy(false); }); }, first ? 0 : 500);
    return () => { clearTimeout(t); if (stop) stop(); };
    // eslint-disable-next-line
  }, [state]);
  const items = found || [], errors = items.filter((x) => x.level === 'error').length, n = items.length;
  const where = (at) => {
    if (at.tree) { const g = state.groups[at.tree[0]], t = g && g.trees[at.tree[1]]; return t ? (t.instructions || '').trim() || (g.title || 'Exercise ' + (at.tree[0] + 1)) + ', derivation ' + (at.tree[1] + 1) : 'A derivation'; }
    if (at.row !== undefined) { const r = state.lex[at.row]; return 'Lexicon: ' + (r && r.word.trim() || 'row ' + (at.row + 1)); }
    if (at.shift !== undefined) return 'Type shift: ' + ((state.own[at.shift] && state.own[at.shift].name || '').trim() || 'no name');
    if (at.group !== undefined) { const g = state.groups[at.group]; return (g && g.title.trim()) || 'Exercise ' + (at.group + 1); }
    return 'Title';
  };
  const says = found === null ? 'Checking the worksheet…' : !n ? 'Nothing to put right.' : (n === 1 ? 'One thing' : n + ' things') + ' to look at' + (errors && errors < n ? ', ' + (errors === 1 ? 'one of them an error' : errors + ' of them errors') : '') + '.';
  return (
    <section className="fe-check" aria-label="What the check found" aria-busy={busy}>
      <div className="fe-check-head">
        <h2 tabIndex={-1} ref={headRef}>{then && n > 0 ? 'Before students get it' : 'Check'}</h2>
        <span role="status">{says}</span>
        <span className="fe-check-acts">
          {then && <button type="button" className={n ? 'btn-ghost' : 'btn btn-primary'} disabled={busy && !n} onClick={() => onAnyway(items)}>{n ? then.label + ' anyway' : then.label}</button>}
          <button type="button" className="fe-notice-x" aria-label="Close the check" onClick={onClose}>{ico('x', 13)}</button>
        </span>
      </div>
      {n > 0 && <ul className="fe-check-list">
        {items.map((x, i) => (
          <li key={i}>
            <button type="button" className="fe-check-where" onClick={() => onGo(x.at)}>{where(x.at)}</button>
            <FeIssue issue={x} onFix={(f) => onFix(x, f)} />
          </li>
        ))}
      </ul>}
    </section>
  );
}

/* ---- the draft ------------------------------------------------------------- */
// S110. The draft is kept in this browser; its history of undo steps lasts as
// long as the app is open, so it survives Test and leaving the editor. A draft with
// changes saved nowhere else is put aside when something replaces it.
const FE_DRAFT = 'lc2-fe-state', FE_SAVED = 'lc2-fe-saved', FE_ASIDE = 'lc2-fe-aside';
// S137: what the draft in FE_DRAFT is tied to: { doc, editKey, hosted, user }. It is
// read only while `doc` is the draft's own id, so a draft that replaces another
// starts with no ties.
const FE_LINK = 'lc2-fe-link';
const FE_UNDO_MAX = 100;
let feHistory = null;       // { past, future, doc } of the draft in FE_DRAFT
// S206: where the author was in the draft: { doc, folds, scroll, did, rulesOpen, tab },
// so that Test and the way out come back to the same place. A worksheet with more
// derivations than FOLD_OVER opens with each folded to its line.
let fePlace = null;
// the fields the symbols go into
const SYM_FIELDS = '.fe-lex-den, .fe-tree-input, .fe-ex-panel .fe-exp-input.mono';
const FOLD_OVER = 3, FE_SCROLLS = ['.fe-body', '.fe-rules-panel', '.fe-lex-panel', '.fe-ex-panel'];
const foldsOf = (doc, groups) => ({ doc, open: groups.reduce((n, g) => n + g.trees.length, 0) <= FOLD_OVER, by: {} });
const draftName = (state) => (state.title || '').trim() || 'Untitled worksheet';
const isUnsaved = (state) => Authoring.hasContent(state) && Authoring.signature(state) !== load(FE_SAVED, null);

function useDraft({ initialText, initialKey, fresh }) {
  const [first] = useState(() => {
    const kept = load(FE_DRAFT, null);
    const opened = initialText != null ? Authoring.openWorksheet(initialText) : null;
    if (opened && opened.state || fresh) {
      const state = fresh ? emptyState() : opened.state;
      const aside = kept && isUnsaved(kept) && Authoring.signature(kept) !== Authoring.signature(state) ? kept : null;
      return { now: { state, editKey: initialKey || null, doc: genId() }, past: [], future: [], opened: true, aside };
    }
    const h = feHistory || { past: [], future: [] };
    // S137: the kept draft comes back with its id and the key it was saved under,
    // after a reload too, so that a later save finds the worksheet it came from
    const link = load(FE_LINK, null), doc = h.doc || (link && link.doc) || genId();
    const linked = !opened && link && link.doc === doc ? link.editKey : null;
    return { now: { state: kept || emptyState(), editKey: opened ? null : initialKey || linked || null, doc }, past: h.past, future: h.future, error: opened && opened.error };
  });
  const [h, setH] = useState(first);
  const [aside, setAsideRaw] = useState(() => first.aside || load(FE_ASIDE, null));
  const setAside = (st) => { setAsideRaw(st); save(FE_ASIDE, st); };
  const [notice, setNotice] = useState(() => (first.aside ? { kind: 'aside', name: draftName(first.aside) } : first.error ? { kind: 'text', msg: first.error } : null));
  const markSaved = (state) => save(FE_SAVED, Authoring.signature(state));
  useEffect(() => { if (first.opened) markSaved(first.now.state); if (first.aside) save(FE_ASIDE, first.aside); }, []);
  useEffect(() => { save(FE_DRAFT, h.now.state); feHistory = { past: h.past, future: h.future, doc: h.now.doc }; }, [h]);

  // One step per action; a run of typing in one field is one step.
  function change(fn) {
    const el = document.activeElement, t = Date.now();
    const typing = el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && el.type !== 'checkbox' ? { el, t } : null;
    setH((x) => {
      const now = fn(x.now);
      if (now === x.now) return x;
      const join = typing && x.typing && x.typing.el === el && t - x.typing.t < 1500;
      return { now, past: join ? x.past : x.past.concat([x.now]).slice(-FE_UNDO_MAX), future: [], typing };
    });
  }
  const setState = (v) => {
    if (notice && notice.undo) setNotice(null);          // its Undo would undo this edit instead
    change((n) => ({ ...n, state: typeof v === 'function' ? v(n.state) : v }));
  };
  // The key the worksheet was saved under
  const setEditKey = (editKey, doc = h.now.doc) => setH((x) => Authoring.keyed(x, doc, editKey));
  const undo = () => { if (notice && notice.undo) setNotice(null); setH((x) => (x.past.length ? { now: x.past[x.past.length - 1], past: x.past.slice(0, -1), future: [x.now].concat(x.future) } : x)); };
  const redo = () => setH((x) => (x.future.length ? { now: x.future[0], past: x.past.concat([x.now]), future: x.future.slice(1) } : x));
  // Put another worksheet in the editor: one undo step, and the draft it
  // replaces is put aside if it is saved nowhere else.
  function replace(state, msg) {
    const old = h.now.state, keep = isUnsaved(old);
    if (keep) setAside(old);
    change(() => ({ state, editKey: null, doc: genId() }));
    markSaved(state);
    setNotice(msg ? { kind: 'text', msg, undo: Authoring.hasContent(old) } : Authoring.hasContent(old) ? { kind: 'replaced', name: draftName(old), undo: true } : null);
  }
  function backToAside() {
    if (!aside) return;
    const old = h.now.state, st = aside;
    change(() => ({ state: st, editKey: null, doc: genId() }));
    setAside(isUnsaved(old) ? old : null);
    save(FE_SAVED, null);
    setNotice(null);
  }
  return { state: h.now.state, editKey: h.now.editKey, doc: h.now.doc, setState, setEditKey, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0, replace, aside, backToAside, notice, setNotice, markSaved };
}

/* ---- FileEditor (main) ---------------------------------------------------- */
function FileEditor({ onClose, onTest, onSaveToLibrary, onLoadIntoApp, onMinimize, initialText, initialKey, fresh, asPage, hosted, onLeaveHosted, onHostedSaved, onOpenHosted, onRestoreHosted, hostedUser, hostedToken, canShare, shareBusy, onShare, sources, loadSource, files }) {
  const phone = !asPage;
  const draft = useDraft({ initialText, initialKey, fresh });
  const { state, setState, editKey, setEditKey, undo, redo } = draft;
  // S137: a draft that is a hosted worksheet stays one. The app holds `hosted`
  // only while the page is open and drops it when the editor closes, so the tie
  // is kept beside the draft and handed back when the same draft, for the same
  // account, is opened again. Without it the editor offered Host & get code on a
  // worksheet a class already had, and made a second version of it.
  useEffect(() => {
    const was = load(FE_LINK, null);
    if (!hosted && onRestoreHosted && was && was.hosted && was.doc === draft.doc && was.user && was.user === hostedUser) onRestoreHosted(was.hosted);
  }, []);
  useEffect(() => {
    const was = load(FE_LINK, null), same = was && was.doc === draft.doc;
    const tie = hosted ? { hosted, user: hostedUser || null } : same ? { hosted: was.hosted || null, user: was.user || null } : { hosted: null, user: null };
    save(FE_LINK, { doc: draft.doc, editKey: editKey || null, ...tie });
  }, [draft.doc, editKey, hosted, hostedUser]);
  const [savedFlash, setSavedFlash] = useState(false);
  const { title, lex, groups, rules, shifts, behaviour } = state;
  const set = p => setState(s => ({ ...s, ...p }));
  const vars = state.vars && (state.vars.length || state.base) ? state.vars : defaultVars();
  const consts = state.consts || [];
  const reading = state.reading || { markdown: '' };
  const [showReading, setShowReading] = useState(false);
  const ReadingEditorC = window.ReadingEditor;
  const sections = React.useMemo(() => (window.composeReadingSections ? window.composeReadingSections(reading.markdown) : []), [reading.markdown]);
  // Replace the editor's lexicon + exercises with auto-generated ones (overwrite).
  function applyAutogen(res) {
    setFoldState(foldsOf(draft.doc, (res.groups || []).map((g) => ({ trees: g.items || [] }))));
    setState(s => {
      const lex2 = (res.lexicon && res.lexicon.length)
        ? res.lexicon.map(e => ({ word: e.word, den: e.den, ...(e.constType ? { type: e.constType } : {}) }))
        : s.lex;
      const groups2 = (res.groups || []).map(g => ({
        id: genId(), title: g.title || 'Exercises', instructions: '',
        trees: (g.items || []).map(it => ({
          id: genId(), instructions: it.sentence || '', tree: it.tree, expected: it.target || '',
          targets: it.target ? [it.target] : undefined, note: '', section: g.section || '',
        })),
      }));
      const vars2 = res.events ? [...defaultVars(), { letters: 'e e\u2032 e\u2033', type: 'v' }] : (s.vars && s.vars.length ? s.vars : defaultVars());
      return {
        ...s, lex: lex2, groups: groups2.length ? groups2 : s.groups, vars: vars2,
        rules: { ...s.rules, fa: true, pm: true, nn: true },
        shifts: res.events ? { ...s.shifts, 'ec-v': true, ec: true } : s.shifts,
      };
    });
  }

  // The set a student gets from this worksheet, its exercises aside: every
  // preview, type and message reads it (S110).
  const trialSet = React.useMemo(() => Authoring.worksheetSet({ ...state, groups: [] }), [state.base, lex, state.vars, state.consts, state.std, rules, shifts, behaviour, state.own]);
  const allow = React.useMemo(() => (trialSet ? Authoring.allowedOn(trialSet) : {}), [trialSet]);
  const ops = React.useMemo(() => Authoring.opsOf(state), [state]);
  const idiom = Authoring.idiomOf(state);
  const noTrees = groups.every(g => g.trees.every(t => !t.tree.trim()));
  const [goTo, setGoTo] = useState({ word: null, n: 0 });
  const rootRef = React.useRef(null);
  // S207: the rules open under their line, and on a phone one of three tabs is shown
  const [rulesOpen, setRulesOpen] = useState(() => !!(fePlace && fePlace.doc === draft.doc && fePlace.rulesOpen));
  const [tab, setTab] = useState(() => (fePlace && fePlace.doc === draft.doc && fePlace.tab) || (noTrees ? 'lexicon' : 'exercises'));
  const [foldState, setFoldState] = useState(() => (fePlace && fePlace.doc === draft.doc ? fePlace.folds : foldsOf(draft.doc, groups)));
  if (foldState.doc !== draft.doc) setFoldState(foldsOf(draft.doc, groups));          // another worksheet
  const folds = {
    isOpen: (id) => (foldState.by[id] === undefined ? foldState.open : foldState.by[id]),
    set: (id, open) => setFoldState((x) => ({ ...x, by: { ...x.by, [id]: open } })),
    setAll: (open) => setFoldState((x) => ({ ...x, open, by: {} })),
  };

  // S206: back where the author was. The drawings take their width after the first
  // layout, so the place is set once more when they have. It is noted as the author
  // scrolls: by the time the editor goes, the page has laid out what comes in its
  // place, and the columns have another width.
  const placeNow = React.useRef(null);
  placeNow.current = { doc: draft.doc, folds: foldState, rulesOpen, tab, did: placeNow.current && placeNow.current.did };
  React.useLayoutEffect(() => {
    const root = rootRef.current, was = fePlace && fePlace.doc === draft.doc ? fePlace : null;
    const put = () => FE_SCROLLS.forEach((q) => { const el = root.querySelector(q); if (el && was.scroll[q]) el.scrollTop = was.scroll[q]; });
    const scroll = Object.assign({}, was && was.scroll);
    const note = (e) => { const q = FE_SCROLLS.find((x) => e.target.matches && e.target.matches(x)); if (q) scroll[q] = e.target.scrollTop; };
    root.addEventListener('scroll', note, true);
    let frame = 0;
    if (was) {
      put();
      const row = was.did && Array.from(root.querySelectorAll('[data-did]')).find((e) => e.getAttribute('data-did') === was.did);
      if (row) row.querySelector('.fe-test-btn').focus({ preventScroll: true });
      frame = requestAnimationFrame(put);
    }
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('scroll', note, true);
      fePlace = { ...placeNow.current, scroll };
    };
  }, []);

  // Undo and redo, wherever the focus is in the editor. The notes editor and
  // fields outside the editor keep the browser's own.
  const saveKey = React.useRef(null);
  React.useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      if (!e.repeat) saveKey.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  // a worksheet that was just begun has its title chosen, to be typed over
  const [titleN, setTitleN] = useState(0);
  React.useEffect(() => { const el = titleN && rootRef.current.querySelector('.fe-title-input'); if (el) { el.focus({ preventScroll: true }); el.select(); } }, [titleN]);
  React.useEffect(() => {
    if (showReading) return;
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const k = e.key.toLowerCase(), back = k === 'z' && !e.shiftKey, fwd = (k === 'z' && e.shiftKey) || (k === 'y' && !e.shiftKey);
      if (!back && !fwd) return;
      const el = document.activeElement, field = el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
      if (field && rootRef.current && !rootRef.current.contains(el)) return;
      e.preventDefault();
      if (back) undo(); else redo();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // The repairs offered beside a message (Authoring.diagnoseTree)
  function applyFix(f) {
    if (f.add) {
      setState(s => ({ ...s, lex: s.lex.filter((l) => l.word.trim() || l.den.trim()).concat(f.add.map((w) => newRow(w, trialSet))) }));
      const open = f.add.find((w) => !newRow(w, trialSet).den) || f.add[0];
      setTab('lexicon'); setGoTo((g) => ({ word: open, n: g.n + 1 }));
    } else if (f.entry) { setTab('lexicon'); setGoTo((g) => ({ word: f.entry, n: g.n + 1 })); }
    else if (f.typeOf) setState(s => ({ ...s, lex: s.lex.map((l) => (l.word.split(',').some((w) => w.trim() === f.typeOf) ? { ...l, type: f.type } : l)) }));
    else if (f.choose) setState(s => ({ ...s, lex: Authoring.offerChoice(s.lex, f.choose, true) }));
    else if (f.shift && /^own-/.test(f.shift)) setState(s => ({ ...s, own: (s.own || []).map((o) => ('own-' + o.id === f.shift ? { ...o, off: undefined } : o)) }));
    else if (f.shift) setState(s => ({ ...s, shifts: { ...s.shifts, [f.shift]: true } }));
    else if (f.rules) setState(s => ({ ...s, rules: { ...s.rules, ...Object.fromEntries(f.rules.filter((k) => k !== 'qr').map((k) => [k, true])) }, behaviour: f.rules.indexOf('qr') !== -1 ? { ...s.behaviour, qr: true } : s.behaviour }));
  }

  // S207: Save has one meaning at a time. A worksheet of a class goes back to the
  // class (saveToServer), and any other into My worksheets.
  const flash = () => { setSavedFlash(true); clearTimeout(flash._t); flash._t = setTimeout(() => setSavedFlash(false), 1700); };
  const nameNow = () => (title || '').trim() || 'Untitled exercise';
  function saveToLibrary() {
    const key = onSaveToLibrary({ title: nameNow(), text: generateJSON(state), editKey });
    if (!key) return;
    setEditKey(key); draft.markSaved(state); flash();
  }
  // A copy of a worksheet of a class goes under a key of its own: with the class's
  // key the next save to the class could go to another worksheet.
  function keepCopy() {
    if (onSaveToLibrary({ title: nameNow(), text: generateJSON(state), editKey: null })) draft.setNotice({ kind: 'text', msg: 'A copy of “' + nameNow() + '” is in My worksheets. Save still goes to “' + hosted.title + '”.' });
  }
  // Open the worksheet in the app from My worksheets; the editor waits in its tab.
  function loadIntoApp() {
    draft.markSaved(state);
    const key = onLoadIntoApp({ title: nameNow(), text: generateJSON(state), editKey: hosted ? null : editKey, stay: hosted ? editKey : undefined });
    if (!key) save(FE_SAVED, null); else if (!hosted) setEditKey(key);
  }
  // Whether what is on the screen is what was saved, said beside the title
  const savedAs = React.useMemo(() => {
    const stamp = Authoring.contentStamp, was = hosted ? (hosted.base && hosted.base.key === editKey ? hosted.base.stamp : null) : editKey ? stamp((files || []).find((f) => f.key === editKey)) : null;
    return was === null ? 'never' : was === stamp({ text: generateJSON(state) }) ? 'saved' : 'changed';
  }, [state, hosted, editKey, files]);
  // Host & get code gives the worksheet its key in the new version (S116)
  async function share() {
    const key = await onShare({ text: generateJSON(state), title, editKey });
    if (key) { setEditKey(key); draft.markSaved(state); }
  }
  // the draft put aside is a local one, whatever the editor was opened on
  // S186: what the check finds stands between a worksheet and its students, once:
  // the same findings let go the first time do not stop the next save
  const [check, setCheck] = useState(null);            // { then?: { label, go, items } }
  const [checking, setChecking] = useState(false);
  const letGo = React.useRef('');
  const [bring, setBring] = useState(false);
  const [copying, setCopying] = useState(false);
  // S188: the type shift being written: its place, -1 for a new one, or null
  const [ownAt, setOwnAt] = useState(null);
  const own = state.own || [];
  const findings = (items) => JSON.stringify(items.map((x) => [x.kind, x.msg]));
  function checked(label, go) {
    if (checking) return;
    setChecking(true);
    runCheck(state, sections, (items) => {
      setChecking(false);
      if (!items.length || findings(items) === letGo.current) { setCheck(null); go(); return; }
      setShowReading(false);          // ⌘S from the notes: what was found stands under them
      setCheck({ then: { label, go, items }, n: Date.now() });
    });
  }
  // the panel stays over edits, so what goes on is the worksheet as it is by then
  const goRef = React.useRef({});
  goRef.current = { share, save: saveToServer };
  function goToPlace(at) {
    if (at.row !== undefined) setTab('lexicon'); else if (at.tree || at.group !== undefined) setTab('exercises');
    if (at.shift !== undefined) { setOwnAt(at.shift); return; }
    const t = at.tree && groups[at.tree[0]] && groups[at.tree[0]].trees[at.tree[1]];
    if (t) folds.set(t.id, true);
    setGoing({ at });
  }
  // once what was folded is open
  const [going, setGoing] = useState(null);
  React.useLayoutEffect(() => {
    const at = going && going.at, root = rootRef.current; if (!at || !root) return;
    const box = at.row !== undefined ? root.querySelector('[data-row="' + at.row + '"]') : at.tree ? root.querySelector('[data-deriv="' + at.tree.join('-') + '"]') : at.group !== undefined ? root.querySelectorAll('.fe-group')[at.group] : null;
    const row = at.row !== undefined && state.lex[at.row];
    const el = !box ? root.querySelector('.fe-title-input') : box.querySelector(row ? (row.word.trim() ? '.fe-lex-den' : '.fe-lex-word') : at.tree ? '.fe-tree-input' : '.fe-group-title');
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus({ preventScroll: true }); }
  }, [going]);
  // S206: what was removed is said, with its Undo, which takes the keyboard from the button that is gone
  const undoRef = React.useRef(null);
  const removed = (msg) => { draft.setNotice({ kind: 'text', msg, undo: true, at: Date.now() }); };
  React.useEffect(() => { if (draft.notice && draft.notice.at && undoRef.current) undoRef.current.focus({ preventScroll: true }); }, [draft.notice]);
  function fixFound(x, f) {
    const at = x.at;
    if (f.src !== undefined && at.tree) setState((s) => ({ ...s, groups: s.groups.map((g, i) => (i !== at.tree[0] ? g : { ...g, trees: g.trees.map((t, k) => (k !== at.tree[1] ? t : { ...t, tree: f.src })) })) }));
    else if (at.row !== undefined && f.type) setState((s) => ({ ...s, lex: s.lex.map((r, i) => (i === at.row ? { ...r, type: f.type } : r)) }));
    else applyFix(f);
  }
  function goBack() { draft.backToAside(); if (hosted && onLeaveHosted) onLeaveHosted(); }
  // S207: the way out. The draft is kept, and on a computer or a tablet a small tab leads back.
  function leave() {
    if (!phone && Authoring.hasContent(state)) onMinimize({ title: nameNow(), editKey }); else onClose();
  }

  // ---- Save to server (S4/W4, reworked S40): upsert this worksheet into
  // the hosted version's bundle. Visible only when the app opened the editor
  // with a hosted context (My versions ✎ Edit / ?edit=<id>); auth is the
  // in-app account token — the vendored-SDK path died with /edit/:id.
  const [srvMsg, setSrvMsg] = useState(null);
  const [srvBusy, setSrvBusy] = useState(false);
  // S124: `hosted.base` is the copy on the server that this draft goes back to.
  // Where the server has another by now (a second tab, another computer), the
  // save stops and asks. `over` is the answer that this draft replaces it.
  async function saveToServer(over) {
    const H = hosted;
    if (!H) return;
    if (!hostedToken) { setSrvMsg({ kind: 'err', msg: 'Not signed in. Sign in and try again.' }); return; }
    setSrvBusy(true); setSrvMsg(null);
    try {
      const text = generateJSON(state);
      const obj = JSON.parse(text);
      const vr = await fetch('/api/collections/versions/records/' + H.versionId, { headers: { Authorization: hostedToken } });
      if (vr.status === 404) {
        // S137: the version is gone (deleted, or another account's): the draft is a draft again
        save(FE_LINK, { doc: draft.doc, editKey: null, hosted: null, user: null });
        setEditKey(null);
        if (onLeaveHosted) onLeaveHosted();
        setSrvMsg({ kind: 'err', msg: 'Not saved: this version is no longer on the server. The worksheet is kept here as a draft, and Host & get code, under Share, makes a new version of it.' });
        setSrvBusy(false);
        return;
      }
      if (!vr.ok) throw new Error('could not load the version (' + vr.status + ')');
      const v = await vr.json();
      const bundle = (v.bundle && v.bundle.compose_bundle) ? v.bundle : { compose_bundle: 1, title: v.title, chapters: [], worksheets: [] };
      let list = bundle.worksheets || bundle.exercises;
      if (!list) { bundle.worksheets = []; list = bundle.worksheets; }
      let key = editKey;
      if (!key) key = window.composeSlug(obj.title || 'worksheet') + '-' + Math.random().toString(36).slice(2, 6);
      const entry = { key, title: obj.title || key, content: obj };
      const idx = list.findIndex((w) => w && w.key === key);
      const stamp = window.ComposeAuthoring.contentStamp, theirs = idx >= 0 ? stamp(list[idx]) : null, mine = stamp({ content: obj });
      if (over !== true && H.base && H.base.key === key && theirs !== null && theirs !== H.base.stamp && theirs !== mine) {
        setSrvMsg({ kind: 'conflict', msg: 'Not saved: this worksheet has been changed on the server since you opened it, in another tab or on another computer.', version: v, key });
        setSrvBusy(false);
        return;
      }
      // whatever else the bundle keeps with the worksheet stays with it
      if (idx >= 0) { const { text: _t, ...kept } = list[idx]; list[idx] = { ...kept, ...entry }; } else list.push(entry);
      bundle.engineVersion = (window.LC && window.LC.VERSION) || undefined; // W14: grader-version provenance
      const pr = await fetch('/api/collections/versions/records/' + H.versionId, {
        method: 'PATCH', headers: { Authorization: hostedToken, 'Content-Type': 'application/json' },
        // the server refuses a save made over a version it has replaced meanwhile
        body: JSON.stringify({ bundle, basedOn: v.updated }),
      });
      if (pr.status === 409) throw new Error('the version was being saved from somewhere else at the same moment. Save again.');
      if (!pr.ok) {
        let j = null; try { j = await pr.json(); } catch (e2) {}
        throw new Error((j && (j.error || j.message)) || ('request failed (' + pr.status + ')'));
      }
      setEditKey(key); draft.markSaved(state);
      if (onHostedSaved) onHostedSaved({ key, stamp: mine });
      flash();
    } catch (err) {
      setSrvMsg({ kind: 'err', msg: 'Not saved: ' + (err.message || 'unknown error') });
    }
    setSrvBusy(false);
  }

  // Export
  function doExport() {
    const text = generateJSON(state);
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (title || 'exercise').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.compose.json';
    a.click();
    draft.markSaved(state);
  }
  // Import
  function doImport() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,.compose.json,.lbd,.txt';
    inp.onchange = async () => {
      const file = inp.files[0]; if (!file) return;
      const text = await file.text();
      const got = Authoring.openWorksheet(text);
      if (got.error) { draft.setNotice({ kind: 'text', msg: '“' + file.name + '” was not opened. ' + got.error }); return; }
      const n = got.leftOut;
      draft.replace(got.state, n ? 'This Lambda Calculator file was rewritten as a COMPOSE worksheet. ' + (n === 1 ? 'One exercise' : n + ' exercises') + ' on types and conversion ' + (n === 1 ? 'was' : 'were') + ' left out.' : undefined);
      setTab('exercises');
    };
    inp.click();
  }

  // The worksheet as a student gets it, open at one derivation.
  function test(i, k) {
    const place = Authoring.placeIn(state, i, k), set = Authoring.worksheetSet(state);
    const g = place && set && set.groups[place.group], p = g && g.problems[place.problem];
    if (!p) return;
    placeNow.current.did = groups[i].trees[k].id;
    onTest({ set, group: g.id, problem: p.id, title: draftName(state) });
    if (onMinimize) onMinimize({ title: draftName(state), editKey });
  }
  function testFirst() {
    for (let i = 0; i < groups.length; i++) for (let k = 0; k < groups[i].trees.length; k++) if (groups[i].trees[k].tree.trim()) return test(i, k);
  }

  // S207: on a phone the symbols come up with the fields that take them, over the
  // keyboard, and the editor is as high as what the keyboard leaves of the screen.
  const [typing, setTyping] = useState(false);
  React.useEffect(() => {
    if (!phone) return;
    const root = rootRef.current, box = root.parentNode, vv = window.visualViewport;
    const at = () => { const el = document.activeElement; setTyping(!!el && root.contains(el) && el.matches(SYM_FIELDS)); };
    const out = () => setTimeout(() => { if (rootRef.current) at(); }, 0);
    const fit = () => {
      const up = vv && vv.scale === 1 && vv.height < window.innerHeight * 0.85;
      box.style.top = up ? Math.round(vv.offsetTop) + 'px' : ''; box.style.height = up ? Math.round(vv.height) + 'px' : ''; box.style.bottom = up ? 'auto' : '';
    };
    root.addEventListener('focusin', at); root.addEventListener('focusout', out);
    if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
    return () => { root.removeEventListener('focusin', at); root.removeEventListener('focusout', out); if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); } };
  }, []);

  /* ---- the header and what goes with it (S207) ---- */
  const cannot = !trialSet || noTrees, waits = cannot ? 'Give an exercise a tree first' : null;
  const short = phone && hosted;          // the class stands beside it
  const status = srvBusy ? 'Saving…' : srvMsg ? 'Not saved' : savedAs === 'changed' ? 'Changes not saved' : savedAs === 'saved' ? (short ? 'Saved' : hosted ? 'Saved, live for students' : 'Saved in My worksheets') : hosted ? (short ? 'Not saved yet' : 'Not saved to the class yet') : 'Draft, kept in this browser';
  const statusLine = <span className={'fe-page-status' + (srvBusy ? '' : srvMsg ? ' err' : savedAs === 'saved' ? ' ok' : '')} role="status" aria-live="polite"><span className="fe-status-dot" aria-hidden="true" />{status}</span>;
  const titleField = <input className="fe-title-input" value={title} aria-label="Worksheet title" placeholder="Worksheet title…" onChange={e => set({ title: e.target.value })} />;
  const hasNotes = !!(reading.markdown && reading.markdown.trim());
  const doCheck = () => setCheck((c) => (c ? null : { n: Date.now() }));
  const host = { label: 'Host & get code', glyph: 'share', says: 'Puts the worksheet on the server and gives the code and link for students', disabled: shareBusy || checking || noTrees, act: () => checked('Host & get code', () => goRef.current.share()) };
  const fileItems = [
    { label: 'New worksheet', glyph: 'plus', act: () => { draft.replace(emptyState()); setTab('lexicon'); } },
    { label: 'Copy a worksheet…', glyph: 'copy', act: () => setCopying(true), disabled: !(sources || []).length },
    { label: 'Import a worksheet…', glyph: 'upload', act: doImport },
    null,
    ...(hosted ? [{ label: 'Keep a copy in My worksheets', glyph: 'save', act: keepCopy, disabled: cannot }] : []),
    { label: 'Open in the app', glyph: 'play', act: loadIntoApp, disabled: cannot },
    { label: 'Download as .json', glyph: 'download', act: doExport },
    ...(draft.aside ? [null, { label: 'Go back to “' + draftName(draft.aside).slice(0, 28) + '”', glyph: 'corner-up-left', act: goBack }] : []),
  ];
  const undoButtons = (
    <span className="fe-undo">
      <button type="button" className="icon-btn" onClick={undo} disabled={!draft.canUndo} aria-label="Undo" title="Undo (⌘Z)">{ico('corner-up-left', 15)}</button>
      <button type="button" className="icon-btn" onClick={redo} disabled={!draft.canRedo} aria-label="Redo" title="Redo (⇧⌘Z)">{ico('corner-up-right', 15)}</button>
    </span>
  );
  const checkButton = <button type="button" className={'btn-ghost fe-check-btn' + (check ? ' on' : '')} aria-expanded={!!check} title="Look through the whole worksheet for what would stop a student" onClick={doCheck}>{icoL('check-circle')}Check</button>;
  const testButton = <button type="button" className="btn-ghost fe-test-all" disabled={cannot} title={waits || 'Open the worksheet at its first derivation, as a student gets it'} onClick={testFirst}>{icoL('play')}Test</button>;
  const cannotSave = hosted ? srvBusy || checking : cannot;
  const saveNow = () => (hosted ? checked('Save', () => goRef.current.save()) : saveToLibrary());
  // S209: ⌘S is Save. The browser's own box for saving the page stays shut, also where
  // there is nothing to save or a box of the editor's is open.
  saveKey.current = () => {
    if (bring || copying || ownAt !== null) return;
    if (!cannotSave) saveNow();
    else if (!hosted) draft.setNotice({ kind: 'text', msg: 'Not saved yet: give an exercise a tree first. The draft is kept in this browser.' });
  };
  // S209: ways to begin, until something is written
  const begin = (state, where) => { draft.replace(state); setTab(where || 'exercises'); setTitleN((n) => n + 1); };
  const starts = !Authoring.hasContent(state) && (
    <div className="fe-start" role="group" aria-label="Ways to start">
      <span>Start with</span>
      <button type="button" className="fe-msg-fix" onClick={() => begin(Authoring.openWorksheet(Authoring.starterText()).state)}>A small example</button>
      {(sources || []).length > 0 && <button type="button" className="fe-msg-fix" onClick={() => setCopying(true)}>A copy of a worksheet…</button>}
      <button type="button" className="fe-msg-fix" onClick={doImport}>A file…</button>
      <span>or fill in the fields below.</span>
    </div>
  );
  const saveButton = (
    <button type="button" className="btn btn-primary fe-save-btn" disabled={cannotSave} onClick={saveNow}
      title={hosted ? 'Save into “' + hosted.title + '” (⌘S). Students see the change at once' : waits || 'Save into My worksheets, in this browser (⌘S)'}>
      {savedFlash ? <>{icoL('check-circle')}Saved</> : <>{icoL(hosted ? 'upload-cloud' : 'save')}Save</>}</button>
  );
  const TABS = [
    ['rules', 'Rules', rulesOn(idiom, rules, behaviour).length + ' on'],
    ['lexicon', 'Lexicon', lex.filter((l) => l.word.trim()).length],
    ['exercises', 'Exercises', groups.reduce((n, g) => n + g.trees.filter((t) => t.tree.trim()).length, 0)],
  ];
  const paneOf = (k) => (phone ? { off: tab !== k, attrs: { id: 'fe-pane-' + k, role: 'tabpanel', 'aria-labelledby': 'fe-tab-' + k } } : {});
  const onTabKey = (e) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? 2 : 0; if (!by) return;
    const k = TABS[(TABS.findIndex((x) => x[0] === tab) + by) % 3][0];
    setTab(k); document.getElementById('fe-tab-' + k).focus();
  };
  const rulesPanel = (
    <RulesPanel rules={rules} shifts={shifts} behaviour={behaviour} ops={ops} idiom={idiom} own={own} trialSet={trialSet} onOwn={setOwnAt} pane={paneOf('rules')}
      setOwn={(fn) => setState((s) => ({ ...s, own: fn(s.own || []) }))}
      setRules={v => set({ rules: typeof v === 'function' ? v(rules) : v })}
      setShifts={v => set({ shifts: typeof v === 'function' ? v(shifts) : v })}
      setBehaviour={v => set({ behaviour: typeof v === 'function' ? v(behaviour) : v })} />
  );

  /* The editor is a page beside the sidebar (`asPage`), or on a phone the whole
     screen. The panels are the same; what differs is where the buttons stand. */
  const body = (
    <React.Fragment>
        <h1 className="sr-only">Worksheet editor{hosted ? ' · ' + hosted.title : ''}</h1>
        {phone ? (
          <div className="fe-header">
            <button type="button" className="fe-page-back" onClick={leave} aria-label="Leave the editor">{ico('chevron-left', 22)}</button>
            <div className="fe-header-title">{titleField}<div className="fe-page-kicker">{hosted && <span className="fe-page-kicker-label">{hosted.title}</span>}{statusLine}</div></div>
            <FeMenu name="More" cls="fe-file-btn fe-more-btn" items={[
              { label: hasNotes ? 'Notes' : 'Write notes', glyph: 'file-text', act: () => setShowReading(true) },
              ...(canShare ? [hosted ? { label: 'Share', glyph: 'share', says: 'The code, link and QR code for students', disabled: shareBusy, act: share } : host] : []),
              null, ...fileItems]}>{ico('more-horizontal', 20)}</FeMenu>
            {saveButton}
          </div>
        ) : (
          <div className="fe-header">
            <button type="button" className="fe-page-back" onClick={leave} title="Leave the editor. The draft is kept" aria-label="Leave the editor">‹</button>
            <div className="fe-header-left"><div className="fe-header-title">
              <div className="fe-page-kicker"><span className={'fe-page-kicker-label' + (hosted ? '' : ' is-plain')}>{hosted ? hosted.title : 'Worksheet editor'}</span>{statusLine}</div>
              {titleField}
            </div></div>
            <div className="fe-header-right">
              {undoButtons}
              <button type="button" className="btn-ghost" onClick={() => setShowReading(true)} title="Attach or edit notes (Markdown) and link sections to exercises">{icoL('file-text')}Notes{hasNotes ? <span className="fe-reading-dot" /> : null}</button>
              {checkButton}
              {testButton}
              {canShare && (hosted
                ? <button type="button" className="btn-ghost fe-share-btn" disabled={shareBusy} onClick={share} title="The code, link and QR code for students">{icoL('share')}Share</button>
                : <FeMenu name="Share" cls="fe-share-btn" title="Give this worksheet to students" items={[host]}>{icoL('share')}Share <span aria-hidden="true">▾</span></FeMenu>)}
              <FeMenu name="File" cls="fe-file-btn" title="New, import, copy and download" items={fileItems}>{icoL('folder')}File <span aria-hidden="true">▾</span></FeMenu>
              {saveButton}
            </div>
          </div>
        )}
        {phone
          ? <div className="fe-tabs" role="tablist" aria-label="Parts of the worksheet" onKeyDown={onTabKey}>
              {TABS.map(([k, name, n]) => <button key={k} type="button" role="tab" id={'fe-tab-' + k} aria-selected={tab === k} aria-controls={'fe-pane-' + k} tabIndex={tab === k ? 0 : -1} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{name} <small>{n}</small></button>)}
            </div>
          : <RulesLine rules={rules} shifts={shifts} behaviour={behaviour} idiom={idiom} own={own} trialSet={trialSet} open={rulesOpen} onOpen={() => setRulesOpen((v) => !v)} />}
        {!phone && rulesOpen && rulesPanel}
        {starts}
        {srvMsg && srvMsg.kind === 'err' && (
          <div className="fe-notice err" role="alert">
            <span className="fe-msg-ico">{ico('alert-triangle', 14)}</span><span className="fe-msg-text">{srvMsg.msg}</span>
            <button type="button" className="fe-notice-x" aria-label="Dismiss" onClick={() => setSrvMsg(null)}>{ico('x', 13)}</button>
          </div>
        )}
        {srvMsg && srvMsg.kind === 'conflict' && (
          <div className="fe-conflict" role="alert">
            <span>{srvMsg.msg}</span>
            <button type="button" className="btn-ghost" onClick={() => { const m = srvMsg; setSrvMsg(null); if (onOpenHosted) onOpenHosted(m.version, m.key); }}
              title="Open the copy on the server. This draft stays under File.">Open the saved one</button>
            <button type="button" className="btn-ghost" onClick={() => { setSrvMsg(null); saveToServer(true); }}
              title="Replace the copy on the server with this draft">Save mine over it</button>
          </div>
        )}

        {draft.notice && (
          <div className="fe-notice" role="status">
            <span className="fe-msg-ico">{ico('info', 14)}</span>
            <span className="fe-msg-text">{draft.notice.kind === 'aside' ? 'Your draft “' + draft.notice.name + '” had unsaved changes, so it was put aside.'
              : draft.notice.kind === 'replaced' ? '“' + draft.notice.name + '” was replaced.' : draft.notice.msg}</span>
            {draft.notice.kind === 'aside' && <button type="button" className="fe-msg-fix" onClick={goBack}>Go back to it</button>}
            {draft.notice.undo && <button type="button" ref={undoRef} className="fe-msg-fix" onClick={() => { undo(); draft.setNotice(null); }}>Undo</button>}
            <button type="button" className="fe-notice-x" aria-label="Dismiss" onClick={() => draft.setNotice(null)}>{ico('x', 13)}</button>
          </div>
        )}

        {check && <CheckPanel key={check.n} state={state} sections={sections} then={check.then} onGo={goToPlace} onFix={fixFound} onClose={() => setCheck(null)}
          onAnyway={(items) => { letGo.current = findings(items); const go = check.then.go; setCheck(null); go(); }} />}

        {/* Body */}
        <div className="fe-body">
          {phone && rulesPanel}
          <LexiconPanel lex={lex} setLex={v => set({ lex: typeof v === 'function' ? v(lex) : v })}
            vars={vars} setVars={v => set({ vars: typeof v === 'function' ? v(vars) : v })}
            consts={consts} setConsts={v => set({ consts: typeof v === 'function' ? v(consts) : v })}
            std={state.std} trialSet={trialSet} goTo={goTo} onBring={() => setBring(true)} pane={paneOf('lexicon')} />
          <ExercisesPanel groups={groups} setGroups={v => set({ groups: typeof v === 'function' ? v(groups) : v })}
            trialSet={trialSet} allow={allow} lex={lex} onTest={test} onFix={applyFix} sections={sections} folds={folds} onRemoved={removed} pane={paneOf('exercises')} />
        </div>

        {/* the symbols go into the field that has the cursor */}
        {(!phone || typing) && <div className="fe-palette-bar">
          <SymbolPalette enabledOps={ops} onInsert={insertSym} />
        </div>}
        {phone && !typing && <div className="fe-foot">{undoButtons}{checkButton}{testButton}</div>}

        {ownAt !== null && <ShiftDialog key={ownAt} set={trialSet} all={own} first={ownAt >= 0 ? own[ownAt] : null} onClose={() => setOwnAt(null)}
          onSave={(o) => { setState((s) => ({ ...s, own: ownAt >= 0 ? (s.own || []).map((x, k) => (k === ownAt ? o : x)) : (s.own || []).concat([o]) })); setOwnAt(null); }}
          onDelete={() => { setState((s) => ({ ...s, own: (s.own || []).filter((x, k) => k !== ownAt) })); setOwnAt(null); }} />}
        {copying && <CopyWorksheet sources={sources} loadSource={loadSource} onClose={() => setCopying(false)} onTake={(st) => { setCopying(false); begin(st); }} />}
        {bring && <BringEntries state={{ ...state, vars }} sources={(sources || []).filter((w) => w.key !== editKey)} loadSource={loadSource} onClose={() => setBring(false)}
          onTake={(next, n, name) => { setState((s) => ({ ...s, lex: next.lex, vars: next.vars, consts: next.consts })); setBring(false); draft.setNotice({ kind: 'text', msg: (n === 1 ? 'One entry' : n + ' entries') + ' added from “' + name + '”.', undo: true }); }} />}
        {showReading && ReadingEditorC && (
          <ReadingEditorC markdown={reading.markdown} title={(title || '').trim()}
            onChange={(mdv) => set({ reading: { ...reading, markdown: mdv } })}
            onClose={() => setShowReading(false)} onApplyAutogen={applyAutogen} />
        )}
    </React.Fragment>
  );
  if (asPage) return <div className="fe-page" ref={rootRef}>{body}</div>;
  return (
    <div className="modal-backdrop fe-full">
      <div className="modal fe-modal" role="dialog" aria-modal="true" aria-label="Worksheet editor" ref={rootRef}>{body}</div>
    </div>
  );
}

/* ---- User exercise manager (files modal) ---------------------------------- */
function UserExerciseManager({ items, fileKey, custom, instructor, onOpen, onRename, onSetGroup, onEdit, onDelete, onClearAll, onNew }) {
  const [renaming, setRenaming] = useState(null);
  const [draft, setDraft] = useState('');
  if (!instructor && (!items || items.length === 0)) return null;

  const groupNames = [];
  items.forEach(it => { const g = (it.group || '').trim(); if (g && !groupNames.includes(g)) groupNames.push(g); });
  groupNames.sort((a, b) => a.localeCompare(b));
  const ungrouped = items.filter(it => !(it.group || '').trim());

  function commitRename(key) { const t = draft.trim(); if (t) onRename(key, t); setRenaming(null); }
  function pickGroup(key, val) {
    if (val === '__new__') { const name = (window.prompt('Name a group for this exercise:') || '').trim(); if (name) onSetGroup(key, name); }
    else onSetGroup(key, val);
  }
  function exportJson(it) { window.composeDownload(window.composeSlug(it.title) + '.compose.json', it.text, 'application/json'); }

  function renderItem(it) {
    const counts = it.set.groups.reduce((a, g) => a + g.problems.length, 0);
    const active = !custom && it.key === fileKey;
    const isRen = renaming === it.key;
    return (
      <div key={it.key} className="ue-row">
        <div className={'file-card fc-indent ue-item' + (active ? ' fc-active' : '')}>
        <span className="fc-icon" style={{ cursor: 'pointer' }} onClick={() => onOpen(it.key)}>{active ? ico('book-open', 15) : ico('edit-3', 15)}</span>
        <div style={{ flex: 1, minWidth: 0 }} onClick={() => { if (!isRen) onOpen(it.key); }}>
          {isRen
            ? <input className="ue-rename" autoFocus value={draft}
                onChange={e => setDraft(e.target.value)} onClick={e => e.stopPropagation()}
                onKeyDown={e => { if (e.key === 'Enter') commitRename(it.key); if (e.key === 'Escape') setRenaming(null); }}
                onBlur={() => commitRename(it.key)} />
            : <div className="fc-title" style={{ cursor: 'pointer' }}>{it.title}<span className="fc-tag">created</span></div>}
          <div className="fc-meta">{counts} exercise{counts !== 1 ? 's' : ''} · {it.set.lexList.length} entries</div>
        </div>
        {instructor && <div className="ue-actions" onClick={e => e.stopPropagation()}>
          <select className="ue-group-sel" value={(it.group || '')} onChange={e => pickGroup(it.key, e.target.value)} title="Assign to a group">
            <option value="">Ungrouped</option>
            {groupNames.map(g => <option key={g} value={g}>{g}</option>)}
            <option value="__new__">＋ New group…</option>
          </select>
          <button className="ue-btn" title="Download .compose.json" aria-label="Download .compose.json" onClick={() => exportJson(it)}>{ico('download', 14)}</button>
          <button className="ue-btn" title="Rename" aria-label="Rename" onClick={() => { setRenaming(it.key); setDraft(it.title); }}>{ico('edit-3', 14)}</button>
          <button className="ue-btn" title="Edit in exercise editor" aria-label="Edit in exercise editor" onClick={() => onEdit(it.key)}>{ico('edit', 14)}</button>
          <button className="fc-remove" title="Delete" onClick={() => onDelete(it.key)}>✕</button>
        </div>}
        </div>
      </div>
    );
  }

  return (
    <div className="fc-chapter ue-chapter">
      <div className="ue-head">
        <span className="fc-ch-label">{ico('edit-3', 14)}</span>My worksheets
        <span className="fc-ch-count">{items.length}</span>
        {instructor && <span className="ue-head-actions">
          <button className="ue-new-btn" title="Author a new worksheet" onClick={onNew}>+ New</button>
          {items.length > 0 && <button className="ue-clear-btn" title="Remove all created/loaded worksheets" onClick={onClearAll}>Clear all</button>}
        </span>}
      </div>
      {items.length === 0 && instructor && (
        <div className="ue-empty">Nothing here yet. Click <b>+ New</b> to author an exercise in the editor, or drop a <code className="mono">.compose.json</code> / <code className="mono">.txt</code> file onto this panel.</div>
      )}
      {groupNames.map(g => {
        const list = items.filter(it => (it.group || '').trim() === g);
        const anyActive = list.some(it => !custom && it.key === fileKey);
        return (
          <details key={g} className="ue-group" open={anyActive || undefined}>
            <summary className="ue-group-head"><span className="ue-folder">{ico('folder', 14)}</span>{g}<span className="fc-ch-count">{list.length}</span></summary>
            {list.map(renderItem)}
          </details>
        );
      })}
      {ungrouped.map(renderItem)}
    </div>
  );
}
window.UserExerciseManager = UserExerciseManager;

/* ---- Top-level ExerciseEditor --------------------------------------------- */
function ExerciseEditor(props) { return <FileEditor {...props} />; }

window.ExerciseEditor = ExerciseEditor;
// Build a complete .compose.json (string) from an auto-generate result + reading
// markdown — used by the standalone Reading editor (Tools ▸ Reading editor) to
// hand a generated assignment to the exercise editor.
function autogenToComposeJSON(res, markdown, title) {
  const base = emptyState();
  res = res || { lexicon: [], groups: [], events: false };
  const lex = (res.lexicon && res.lexicon.length)
    ? res.lexicon.map(e => ({ word: e.word, den: e.den, ...(e.constType ? { type: e.constType } : {}) }))
    : base.lex;
  const groups = (res.groups || []).map(g => ({
    id: genId(), title: g.title || 'Exercises', instructions: '',
    trees: (g.items || []).map(it => ({
      id: genId(), instructions: it.sentence || '', tree: it.tree, expected: it.target || '',
      targets: it.target ? [it.target] : undefined, note: '', section: g.section || '',
    })),
  }));
  const vars = res.events ? [...defaultVars(), { letters: 'e e\u2032 e\u2033', type: 'v' }] : defaultVars();
  const state = {
    ...base, title: title || '', lex, groups: groups.length ? groups : base.groups, vars,
    rules: { ...base.rules, fa: true, pm: true, nn: true },
    shifts: res.events ? { ...base.shifts, 'ec-v': true, ec: true } : base.shifts,
    reading: { markdown: markdown || '' },
  };
  return generateJSON(state);
}
window.composeAutogenToJSON = autogenToComposeJSON;
// Exposed so the reading editor's auto-generate can check its trees against a
// set built the way the editor builds one.
window.__composeBuildSet = (lex, vars, consts) => Authoring.worksheetSet({ ...emptyState(), lex, vars, consts });
window.__composeDefaultVars = defaultVars;
