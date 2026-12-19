/* ===========================================================================
   COMPOSE — data layer
   Loads the five authentic exercise files through LCFormat and exposes a small
   API (parsed sets, lexicon lookup, applicable rules) to the React views.
   ========================================================================= */
(function () {
  'use strict';
  const F = window.LCFormat;
  const FILES = window.LC_FILES;

  const CHAPTERS = [
    { prefix: 'ch6',  label: '§6', title: 'Function Application & Quantifiers', family: 'cc' },
    { prefix: 'ch7',  label: '§7', title: 'Adjectives, Relatives & Pronouns', family: 'cc' },
    { prefix: 'ch8',  label: '§8', title: 'Definites & Possessives', family: 'cc' },
    { prefix: 'ch10', label: '§9', title: 'Coordination & Plurals', family: 'cc' },
    { prefix: 'ch11', label: '§10', title: 'Event Semantics', family: 'cc' },
    { prefix: 'ch12', label: '§11', title: 'Tense & Aspect', family: 'cc' },
    { prefix: 'ch13', label: '§12', title: 'Intensional Semantics', family: 'cc' },
    { prefix: 'partee', label: '★', title: 'Partee 1986 — NP Type-Shifting' },
    { prefix: 'montague', label: '★', title: 'Montague 1973 — PTQ' },
    { prefix: 'hk1',  label: '§1',  title: 'Conventions', family: 'hk' },
    { prefix: 'hk2',  label: '§2',  title: 'Function Application', family: 'hk' },
    { prefix: 'hk4',  label: '§4',  title: 'Definites', family: 'hk' },
    { prefix: 'hk5',  label: '§5',  title: 'Relative Clauses', family: 'hk' },
    { prefix: 'hk6',  label: '§6',  title: 'Quantifiers', family: 'hk' },
    { prefix: 'hk7',  label: '§7',  title: 'Quantification', family: 'hk' },
    { prefix: 'hk9',  label: '§9',  title: 'Pronouns', family: 'hk' },
    { prefix: 'hk12', label: '§12', title: 'Intensions', family: 'hk' },
    { prefix: 'aps3', label: '§3', title: 'Sentences and Determiner Phrases', family: 'aps' },
    { prefix: 'aps4', label: '§4', title: 'Events and States', family: 'aps' },
    { prefix: 'aps5', label: '§5', title: 'Tense and Aspect', family: 'aps' },
  ];
  // Hosted versions (W3): the serving route can append picker chapters for
  // instructor worksheets whose keys match no built-in prefix — without this
  // they would be invisible in the picker (verified S3).
  if (Array.isArray(window.COMPOSE_CHAPTERS_EXTRA)) {
    for (const c of window.COMPOSE_CHAPTERS_EXTRA) {
      if (c && c.prefix && !CHAPTERS.some((x) => x.prefix === c.prefix)) CHAPTERS.push({ prefix: c.prefix, label: c.label || '📚', title: c.title || c.prefix });
    }
  }
  const ORDER = window.LC_ORDER || [];
  const SETS = {};
  const LIBRARY = [];
  for (const key of ORDER) {
    if (!FILES[key]) continue;
    const set = F.parseFile(FILES[key].text, FILES[key].title);
    set.key = key;
    SETS[key] = set;
    LIBRARY.push({ key, title: FILES[key].title, set });
  }
  // Include any files not in the canonical ORDER (e.g. the bundled sample in
  // "clean" builds) so they still appear in the library.
  for (const key of Object.keys(FILES)) {
    if (SETS[key]) continue;
    try {
      const set = F.parseFile(FILES[key].text, FILES[key].title);
      set.key = key;
      SETS[key] = set;
      LIBRARY.push({ key, title: FILES[key].title, set, sample: !!FILES[key].sample });
    } catch (e) { /* skip unparseable */ }
  }

  // pre-solve every tree so the UI can offer "reveal", validate answers, and
  // know each node's target meaning without recomputing on every render.
  function solveProblem(set, problem) {
    if (problem.kind !== 'tree') return null;
    const root = F.parseTree(problem.tree);
    const solution = F.solveTree(root, set);
    return { root, solution };
  }

  function ruleName(abbr) {
    return { FA: 'Function Application', PM: 'Predicate Modification', NN: 'Non-branching Node',
      PA: 'Predicate Abstraction', IFA: 'Intensional Function Application',
      fa: 'Function Application', pm: 'Predicate Modification',
      nn: 'Non-branching Node', ifa: 'Intensional Function Application' }[abbr] || abbr;
  }

  window.LCData = {
    SETS, LIBRARY, ORDER, CHAPTERS,
    parseTree: F.parseTree,
    solveTree: F.solveTree,
    solveProblem,
    applicable: F.applicable,
    candidateRules: F.candidateRules,
    inferType: F.inferType,
    ruleName,
    SHIFTERS: F.SHIFTERS,
    applicableShifts: F.applicableShifts,
    applyShift: F.applyShift,
    allSNodes: F.allSNodes,
    isDominatedBy: F.isDominatedBy,
    applyQR: F.applyQR,
    // Lambda Calculator files (S91)
    isLC: F.isLC, parseIn: F.parseIn, printIn: F.printIn, traceOf: F.traceOf, treeIndexOf: F.treeIndexOf,
    isVacuous: F.isVacuous, indexTypes: F.indexTypes, candidateFC: F.candidateFC,
    readType: F.readType, typeAlphaEqual: F.typeAlphaEqual, conversionStep: F.conversionStep,
    compositionReach: F.compositionReach,
    defaultAllowed(set) {
      const k = (set && set.id) || (set && set.key) || '';
      const allOff = () => Object.fromEntries(F.SHIFTERS.map(s => [s.key, false]));
      const only = (...keys) => Object.fromEntries(F.SHIFTERS.map(s => [s.key, keys.includes(s.key)]));
      const allOn  = () => Object.fromEntries(F.SHIFTERS.map(s => [s.key, true]));
      // ops always rides along from set.config (S14.2): explicit worksheet
      // `rules.operators` if given, otherwise inferred from the content —
      // this is what hides mereology/presup palette keys on sets that
      // don't use them, INCLUDING the built-ins matched by id below.
      const base = (extra={}) => ({ fa:true, pm:true, nn:true, pa:false, ifa:false, autoNN:false, autoCompose:false, collapseResolved:false, showSpans:true, qr:false, faHint:false, ...(set && set.config && set.config.ops ? { ops: set.config.ops } : {}), ...extra });

      // Per-exercise-set defaults — gated tightly, one mechanism at a time
      // Chapter 6
      if (k === 'ch6-fa')      return base({ pm:false, pa:false, shift: allOff() });
      if (k === 'ch6-quant')   return base({ pm:false, pa:false, shift: allOff() });
      if (k === 'ch6-neg')     return base({ pm:false, pa:false, shift: allOff() });
      // Chapter 7
      if (k === 'ch7-adj')     return base({ pm:true,  pa:false, shift: allOff() });
      if (k === 'ch7-adjts')   return base({ pm:false, pa:false, shift: only('mod') });
      if (k === 'ch7-relcl')   return base({ pm:true,  pa:true,  shift: allOff() });
      if (k === 'ch7-objraise')return base({ pm:true,  pa:true,  shift: allOff(), qr:true });
      if (k === 'ch7-objts')   return base({ pm:true,  pa:true,  shift: only('raiseO','raiseS'), qr:false, autoNN:true });   // S91: PA for the relative clause, as the worksheet's own rules have it
      if (k === 'ch7-pron')    return base({ pm:true,  pa:true,  shift: allOff(), qr:true });
      // Chapter 8 — definite descriptions
      if (k === 'ch8-poss')    return base({ pm:false, pa:true,  shift: allOff(), qr:true });
      if (k === 'ch8-definedness') return base({ pm:false, pa:false, shift: allOff(), qr:false });
      // Chapter 10 — coordination & plurals
      if (k === 'ch10-coord')      return base({ pm:true,  pa:false, shift: only('lift'), qr:false });
      if (k === 'ch10-lift')       return base({ pm:true,  pa:true,  shift: only('lift'), qr:true });
      if (k === 'ch10-mereology')  return base({ pm:true,  pa:false, qr:false });
      if (k === 'ch10-plural')     return base({ pm:true,  pa:false, qr:false });
      if (k === 'ch10-cumulative') return base({ pm:true,  pa:true,  qr:true });
      if (k === 'ch10-fragment')   return base({ pm:true,  pa:true,  shift: only('raiseO'), qr:true });
      if (k === 'ch8-defn')     return base({ pm:true,  pa:true,  shift: only('iota'), qr:true });
      // Chapter 11
      if (k === 'ch11-dav')    return base({ pm:true,  pa:true,  shift: only('ec-v'), qr:true });
      if (k === 'ch11-neodav') return base({ pm:true,  pa:true,  shift: only('ec-v'), qr:true });
      if (k === 'ch11-cont')   return base({ pm:false, pa:false, shift: only('qc','raiseTheta'), qr:false });
      if (k === 'ch11-conjneg') return base({ pm:true,  pa:false, shift: only('ec-v'), qr:false });
      // Chapter 12 — tense & aspect (EC closes the time; QR for quantified DPs)
      if (k === 'ch12-tense')      return base({ pm:false, pa:true,  shift: only('ec-i'), qr:true });
      if (k === 'ch12-perfect')  return base({ pm:false, pa:true,  shift: only('ec-i'), qr:true });
      if (k === 'ch12-future')   return base({ pm:true,  pa:true,  shift: only('ec-i'), qr:true });
      // Chapter 13 — intensional semantics (IFA is the new rule; QR for de re / quantified DPs)
      if (k === 'ch13-worlds')   return base({ pm:true,  pa:true,  ifa:false, shift: allOff(),       qr:true  });
      if (k === 'ch13-modals')   return base({ pm:false, pa:false, ifa:true,  shift: allOff(),       qr:false });
      if (k === 'ch13-intensional') return base({ pm:false, pa:false, ifa:true,  shift: allOff(),    qr:true  });
      if (k === 'ch13-attitudes')   return base({ pm:false, pa:false, ifa:true,  shift: allOff(),    qr:true  });
      if (k === 'ch13-dere')        return base({ pm:false, pa:true,  ifa:true,  shift: allOff(),    qr:true  });
      if (k === 'ch13-worlds-times')return base({ pm:false, pa:true,  ifa:true,  shift: only('ec-i'),qr:true  });
      if (k === 'ch13-haveto')      return base({ pm:false, pa:true,  ifa:true,  shift: allOff(),     qr:true  });
      // Partee 1986 — the NP type-shifting triangle
      if (k === 'partee-triangle') return base({ pm:true, pa:false, shift: only('lift','lower','ident','iota','aop','be'), qr:false });
      if (k === 'montague-ptq')    return base({ pm:false, pa:true, shift: only('lift','lower'), qr:true });
      // Custom / loaded sets that carry an embedded rule config (native JSON format)
      if (set && set.config) return base(set.config);
      // Fallback: all composition rules, no type shifting
      return base({ pm:true, pa:true, shift: allOff() });
    },
    // parse a raw file's text into a playable set, with a basic health summary
    loadText(text, title) {
      const set = F.parseFile(text, title);
      let trees = 0, solved = 0;
      for (const g of set.groups) if (g.kind === 'tree') for (const p of g.problems) {
        trees++;
        try { const r = F.parseTree(p.tree); if (F.solveTree(r, set)[r.id]) solved++; } catch (e) {}
      }
      const probs = set.groups.reduce((a, g) => a + g.problems.length, 0);
      return { set, summary: { trees, solved, problems: probs, lex: set.lexList.length } };
    },
  };
})();
