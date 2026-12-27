/* ===========================================================================
   COMPOSE — exercise library (JSON format)
   Each exercise set is stored as a .compose.json file in compose/exercises/.
   This loader fetches them synchronously via XMLHttpRequest (relative URLs),
   falling back to inline text if the fetch fails (e.g. when running offline
   from a standalone HTML bundle).

   The window.LC_FILES object maps exercise-set key → { title, text }
   where `text` is the raw JSON string — parseFile() auto-detects the format.
   =========================================================================== */
(function () {
  'use strict';

  var ORDER = [
    'ch6.1-fa',
    'ch6.2-quant',
    'ch6.3-entries',
    'ch6.8-concord',
    'ch6.9-possessives',
    'ch7.1-adj',
    'ch7.2-adjts',
    'ch7.3-relcl',
    'ch7.4-objraise',
    'ch7.5-objts',
    'ch7.6-pron',
    'ch8.1-defn',
    'ch8.3-gender',
    'ch8.4-definedness',
    'ch9.1-coord',
    'ch9.2-lift',
    'ch9.3-mereology',
    'ch9.4-plural',
    'ch9.5-cumulative',
    'ch9.6-fragment',
    'ch10.1-dav',
    'ch10.2-neodav',
    'ch10.3-conjneg',
    'ch10.4-continuation',
    'ch11.1-times',
    'ch11.2-aspects',
    'ch11.3-future',
    'ch12.1-worlds',
    'ch12.2-modals',
    'ch12.3-intensional',
    'ch12.4-haveto',
    'ch12.5-attitudes',
    'ch12.6-dere',
    'ch12.7-worlds-times',
    'ch13.1-modality',
    'ch13.2-content',
    'ch13.3-fragment',
    'partee-triangle',
    'montague-ptq',
    'stalnaker-conditionals',
    'carlson-bare-plurals',
    'karttunen-questions',
    'kratzer-modality',
    'bach-events',
    'krifka-nominal-reference',
    'hk1-conventions',
    'hk2-fa',
    'hk6-quantifiers',
    'hk7-quantification',
    'hk9-pronouns',
    'hk12-intensions',
    'hk5-relatives',
    'hk4-definites',
    'aps3.2-quantifiers',
    'aps3.3-scope',
    'aps3.4-modifiers',
    'aps3.4-adjectives',
    'aps3.5-relatives',
    'aps3.6-coordination',
    'aps3.7-pronouns',
    'aps4.1-events',
    'aps4.5-states',
    'aps4.6-adverbials',
    'aps5.1-tense',
    'aps5.1-variables',
    'aps5.2-progressive',
    'aps5.3-perfect',
    'aps5.4-review',
    /*if:vfh*/
    'vfh1-intensions',
    'vfh2.1-attitudes',
    'vfh2.2-conditionals',
    'vfh2.3-modals',
    'vfh2.4-backgrounds',
    'vfh3.1-if-and-modals',
    'vfh3.2-restrictors',
    'vfh3.3-ordering',
    'vfh4.1-specificity',
    'vfh4.2-raised-subjects',
    'vfh5.1-world-variables',
    'vfh5.2-more-variables',
    'vfh6.1-tense',
    'vfh6.2-aspect',
    'vfh8.1-interrogatives',
    'vfh8.2-embedded-questions',
    'vfh8.3-how-many'
    /*end:vfh*/
  ];
  window.LC_ORDER = ORDER;

  // If a student build inlined its exercises, use them directly and skip XHR.
  if (window.LC_FILES_INLINE) {
    window.LC_FILES = window.LC_FILES_INLINE;
    return;
  }

  var BUILD = window.COMPOSE_BUILD || {};
  var preload = BUILD.preload || 'cc';

  // "Clean" builds bake in NO textbook content.
  //  • Teacher (authoring) builds get a small sample to open & learn from.
  //  • Student clean builds start empty and prompt to load a problem set.
  //  • BUILD.sample forces the sample in student builds too (hosted root).
  if (preload !== 'cc') {
    var files = {};
    if ((BUILD.role !== 'student' || BUILD.sample) && window.COMPOSE_SAMPLE) {
      files[window.COMPOSE_SAMPLE.key] = {
        title: window.COMPOSE_SAMPLE.title, text: window.COMPOSE_SAMPLE.text, sample: true,
      };
    }
    window.LC_FILES = files;
    return;
  }


  // Load a JSON file synchronously (works from localhost / file server)
  function loadSync(path) {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', path, false);
      xhr.send();
      if (xhr.status === 200 || xhr.status === 0) return xhr.responseText;
    } catch (e) { /* ignore — will fall through to null */ }
    return null;
  }

  const LC_FILES = {};

  ORDER.forEach(key => {
    const path = 'exercises/' + key + '.compose.json';
    const text = loadSync(path);
    if (!text) {
      console.warn('COMPOSE: could not load', path);
      return;
    }
    let title = key;
    try { title = JSON.parse(text).title || key; } catch (e) {}
    LC_FILES[key] = { title, text };
  });

  window.LC_FILES = LC_FILES;
})();
