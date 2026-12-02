/*!
 * Formatting Poetry Verses — justification engine
 * منسّق أبيات الشعر — محرّك التنسيق
 *
 * GPL-3.0 · https://github.com/fahad4x4/Formatting-poetry-verses
 *
 * Design notes
 * ------------
 * - The core is DOM-free: every width comes from an injected `measure(text)`
 *   callback, so the maths stays independent of the DOM and easy to reason
 *   about or unit-test outside the browser.
 * - The preview and the copied text are both built from one model, so what you
 *   see is exactly what you copy (no string/HTML round-trip, no innerHTML).
 * - All measurement is guarded: a failed measurement (0 / NaN width) never
 *   produces an infinite loop or unbounded recursion, it degrades to
 *   "leave this hemistich as typed".
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api; // for hosts that load this file as CommonJS
  } else if (root) {
    root.PoetryJustifier = api;
    // kept for backwards compatibility with the previous global API
    root.doJustify = function () { api.run(); };
    root.copyToClipboard = function () { api.copy(); };
    if (root.document) {
      if (root.document.readyState === 'loading') {
        root.document.addEventListener('DOMContentLoaded', function () { api.init(); });
      } else {
        api.init();
      }
    }
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var KASHIDA = '\u0640';                       // ـ
  var ARABIC_LETTER = 'اأإآؤئبتثجحخدذرزسشصضطظعغفقكلمنهويةى';
  var NO_FORWARD = 'اأإآؤءدذرزوةى';             // letters that do not join forward
  var ALEF_LIKE = 'اأإآ';
  var LAM = 'ل';
  var ALLAH = 'الله';
  var DIACRITIC = /[\u064B-\u0652\u0670]/;
  var TITLE_RULE = '--------------';
  var UNIT_PROBE = 'ش' + KASHIDA + 'ش';
  var UNIT_PROBE_2 = 'ش' + KASHIDA + KASHIDA + 'ش';

  /* ------------------------------------------------------------------ *
   * Input clean-up
   * ------------------------------------------------------------------ */

  /**
   * Normalises the raw textarea value: CRLF -> LF, collapse runs of spaces,
   * drop leading/trailing blank lines, remove kashida the user may have
   * pasted. `@` and `^` are ordinary characters and are kept.
   */
  function cleanInput(raw) {
    if (typeof raw !== 'string') return '';
    var text = raw.replace(/\r\n?/g, '\n');
    text = text.split(KASHIDA).join('');
    text = text.replace(/[ \t\u00a0]+/g, ' ');
    text = text.split('\n').map(function (line) { return line.trim(); }).join('\n');
    return text.replace(/^\n+/, '').replace(/\n+$/, '');
  }

  /**
   * Splits one verse on the first `=`. A line without `=` is a single
   * hemistich (right is null).
   */
  function splitVerse(line) {
    var i = line.indexOf('=');
    if (i === -1) return { left: line.trim(), right: null };
    return { left: line.slice(0, i).trim(), right: line.slice(i + 1).trim() };
  }

  function parsePoem(text) {
    var src = typeof text === 'string' ? text : '';
    var lines = src.split('\n');
    var verses = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (line === '') { verses.push({ blank: true, left: '', right: null }); continue; }
      var v = splitVerse(line);
      verses.push({ blank: false, left: v.left, right: v.right });
    }
    while (verses.length && verses[verses.length - 1].blank) verses.pop();
    while (verses.length && verses[0].blank) verses.shift();
    return verses;
  }

  /* ------------------------------------------------------------------ *
   * Kashida positions
   * ------------------------------------------------------------------ */

  /**
   * Indexes (insertion point *before* that index) where a tatweel may be
   * inserted. Rules: the previous letter must join forward, the next letter
   * must be an Arabic letter, lam+alef is never split, and the word «الله» is
   * left untouched.
   */
  function slotPositions(text) {
    var slots = [];
    var i = 0;
    var prev = '';
    while (i < text.length) {
      if (text.substr(i, ALLAH.length) === ALLAH) {
        i += ALLAH.length;
        prev = '';
        continue;
      }
      var ch = text.charAt(i);
      if (ARABIC_LETTER.indexOf(ch) !== -1) {
        if (prev && NO_FORWARD.indexOf(prev) === -1 &&
            !(prev === LAM && ALEF_LIKE.indexOf(ch) !== -1)) {
          slots.push(i);
        }
        prev = ch;
      } else {
        if (!DIACRITIC.test(ch)) prev = '';
      }
      i++;
    }
    return slots;
  }

  /** Round-robin so the extra kashida / spaces are spread evenly. */
  function distribute(total, buckets) {
    var out = [];
    for (var i = 0; i < buckets; i++) out.push(0);
    var k = 0;
    while (total > 0 && buckets > 0) {
      out[k % buckets]++;
      k++;
      total--;
      if (k > 100000) break; // hard stop; never reachable with sane input
    }
    return out;
  }

  function insertKashida(text, slots, counts) {
    var add = {};
    for (var i = 0; i < slots.length; i++) add[slots[i]] = counts[i];
    var out = '';
    for (var j = 0; j < text.length; j++) {
      if (add[j]) out += new Array(add[j] + 1).join(KASHIDA);
      out += text.charAt(j);
    }
    return out;
  }

  function spaceGaps(text) {
    var gaps = 0;
    for (var i = 0; i < text.length; i++) if (text.charAt(i) === ' ') gaps++;
    return gaps;
  }

  function insertSpaces(text, counts) {
    var out = '';
    var k = 0;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      out += ch;
      if (ch === ' ') {
        var extra = counts[k] || 0;
        k++;
        out += new Array(extra + 1).join(' ');
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Justification
   * ------------------------------------------------------------------ */

  function positive(n) { return typeof n === 'number' && isFinite(n) && n > 0; }

  /**
   * Repeats the estimate, re-measuring the actual result, until it lands within
   * half a unit. A single arithmetic estimate is not enough: the advance of a
   * tatweel in context can differ slightly from the probe measurement (IBM Plex
   * Sans Arabic shapes it at ~1.7px at 16px, so 3% error over 30 insertions is
   * a visible 2px).
   */
  function settle(text, target, measure, unit, build, startCount) {
    var count = startCount;
    var best = null;
    for (var attempt = 0; attempt < 6; attempt++) {
      var out = build(count);
      var width = measure(out);
      var residual = target - width;
      if (!best || Math.abs(residual) < Math.abs(best.residual)) {
        best = { text: out, width: width, residual: residual };
      }
      if (Math.abs(residual) <= unit / 2) break;
      var step = Math.round(residual / unit);
      if (!step) break;
      var next = count + step;
      if (next <= 0 || next === count) break;
      count = next;
    }
    return best ? { text: best.text, width: best.width } : null;
  }

  function padByKashida(text, target, base, measure) {
    var slots = slotPositions(text);
    if (!slots.length) return null;
    var unit = measure(UNIT_PROBE_2) - measure(UNIT_PROBE);
    if (!positive(unit)) return null;
    var count = Math.round((target - base) / unit);
    if (!isFinite(count) || count <= 0) return null;
    return settle(text, target, measure, unit, function (n) {
      return insertKashida(text, slots, distribute(n, slots.length));
    }, count);
  }

  function padBySpace(text, target, base, measure) {
    var gaps = spaceGaps(text);
    if (!gaps) return null;
    var unit = measure('ش  ش') - measure('ش ش');
    if (!positive(unit)) return null;
    var count = Math.round((target - base) / unit);
    if (!isFinite(count) || count <= 0) return null;
    return settle(text, target, measure, unit, function (n) {
      return insertSpaces(text, distribute(n, gaps));
    }, count);
  }

  /**
   * Stretches one hemistich to `target`. Returns { text, width } and never
   * throws: on any measurement problem the hemistich is returned unchanged.
   */
  function justifyText(text, target, measure, mode) {
    var base = measure(text);
    if (!positive(base) || !positive(target) || target <= base) {
      return { text: text, width: base };
    }
    var result = null;
    if (mode === 'space') {
      result = padBySpace(text, target, base, measure);
    } else {
      result = padByKashida(text, target, base, measure);
      // a hemistich with no joinable letters (a single word of one letter, or
      // Latin text) still benefits from wider word gaps
      if (!result) result = padBySpace(text, target, base, measure);
    }
    return result || { text: text, width: base };
  }

  /**
   * Builds the whole document model.
   * opts: { measure, mode: 'extend'|'space', separator, layout }
   */
  function buildModel(poemText, opts) {
    var measure = opts.measure;
    var mode = opts.mode === 'space' ? 'space' : 'extend';
    var verses = parsePoem(poemText);
    var widest = 0;
    var i, v;

    for (i = 0; i < verses.length; i++) {
      v = verses[i];
      if (v.blank) continue;
      v.leftWidth = v.left ? measure(v.left) : 0;
      v.rightWidth = v.right ? measure(v.right) : 0;
      if (v.left && positive(v.leftWidth) && v.leftWidth > widest) widest = v.leftWidth;
      if (v.right && positive(v.rightWidth) && v.rightWidth > widest) widest = v.rightWidth;
    }

    for (i = 0; i < verses.length; i++) {
      v = verses[i];
      if (v.blank) continue;
      var l = justifyText(v.left, widest, measure, mode);
      var r = v.right === null ? { text: '', width: 0 } : justifyText(v.right, widest, measure, mode);
      v.leftOut = l.text;
      v.rightOut = r.text;
      v.leftOutWidth = l.width;
      v.rightOutWidth = r.width;
    }

    return {
      verses: verses,
      target: widest,
      mode: mode,
      layout: opts.layout === 'one' ? 'one' : 'two',
      separator: opts.separator == null ? '...' : String(opts.separator),
      title: opts.title || '',
      poet: opts.poet || ''
    };
  }

  /* ------------------------------------------------------------------ *
   * Text output (what the Copy button puts on the clipboard)
   * ------------------------------------------------------------------ */

  function toText(model) {
    var lines = [];
    if (model.title) lines.push(model.title, TITLE_RULE);
    if (model.poet) lines.push(model.poet, TITLE_RULE);

    for (var i = 0; i < model.verses.length; i++) {
      var v = model.verses[i];
      if (v.blank) { lines.push(''); continue; }
      if (model.layout === 'one') {
        if (v.leftOut) lines.push(v.leftOut);
        if (v.rightOut) lines.push(v.rightOut);
        if (v.rightOut || v.leftOut) lines.push('');
      } else if (v.rightOut) {
        lines.push(v.leftOut + ' ' + model.separator + ' ' + v.rightOut);
      } else if (v.leftOut) {
        lines.push(v.leftOut);
      }
    }
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines.join('\n');
  }

  /* ------------------------------------------------------------------ *
   * Browser wiring
   * ------------------------------------------------------------------ */

  var el = {};
  var state = { model: null, measure: null, metaTimer: null };

  function measureFactory(probe) {
    return function measure(text) {
      if (!probe) return 0;
      probe.textContent = text == null ? '' : String(text);
      var w = probe.getBoundingClientRect ? probe.getBoundingClientRect().width : 0;
      if (!w) w = probe.clientWidth || 0;
      return w;
    };
  }

  /** Current value of a radio group, falling back to a <select> if present. */
  function radioValue(name, fallback) {
    var checked = document.querySelector('input[name="' + name + '"]:checked');
    if (checked) return checked.value;
    var select = document.getElementById(name);
    if (select && select.value) return select.value;
    return fallback;
  }

  function currentMode() { return radioValue('mode', 'extend') === 'space' ? 'space' : 'extend'; }
  function currentLayout() { return radioValue('layout', 'two') === 'one' ? 'one' : 'two'; }

  function line(cls, text) {
    var d = document.createElement('div');
    d.className = cls;
    d.textContent = text;
    return d;
  }

  function span(cls, text) {
    var s = document.createElement('span');
    s.className = cls;
    s.textContent = text;
    return s;
  }

  function setStatus(msg, kind) {
    if (!el.status) return;
    el.status.textContent = msg || '';
    el.status.className = 'status' + (kind ? ' status-' + kind : '');
  }

  /** "3 verses · 3 with a separator · 0 single" + a hint for lines without `=`. */
  function updateMeta() {
    var verses = parsePoem(cleanInput(el.poetry.value)).filter(function (v) { return !v.blank; });
    var paired = 0;
    for (var i = 0; i < verses.length; i++) if (verses[i].right !== null) paired++;
    var single = verses.length - paired;
    if (el.counts) {
      el.counts.textContent = verses.length
        ? verses.length + ' بيت · ' + paired + ' بفاصل · ' + single + ' بلا فاصل'
        : 'لا يوجد نص بعد';
    }
    if (el.hint) {
      el.hint.textContent = single > 0 ? 'الأسطر بلا = تُنسَّق كشطر واحد' : '';
      el.hint.className = single > 0 ? 'warn' : '';
    }
  }

  function render() {
    if (!el.here) return;
    state.model = buildModel(cleanInput(el.poetry.value), {
      measure: state.measure,
      mode: currentMode(),
      layout: currentLayout(),
      separator: el.separator.value,
      title: el.subject.value.replace(/\r\n?/g, '\n').trim(),
      poet: el.poet.value.replace(/\r\n?/g, '\n').trim()
    });

    var model = state.model;
    var frag = document.createDocumentFragment();

    if (model.title) frag.appendChild(line('poem-title', model.title));
    if (model.poet) frag.appendChild(line('poem-poet', model.poet));

    for (var i = 0; i < model.verses.length; i++) {
      var v = model.verses[i];
      if (v.blank) { frag.appendChild(line('verse verse-blank', '')); continue; }
      if (model.layout === 'one') {
        if (v.leftOut) frag.appendChild(line('verse', v.leftOut));
        if (v.rightOut) frag.appendChild(line('verse', v.rightOut));
        frag.appendChild(line('verse verse-blank', ''));
      } else if (v.rightOut) {
        var row = document.createElement('div');
        row.className = 'verse';
        row.appendChild(span('hemistich', v.leftOut));
        row.appendChild(span('separator', model.separator));
        row.appendChild(span('hemistich', v.rightOut));
        frag.appendChild(row);
      } else {
        frag.appendChild(line('verse verse-single', v.leftOut));
      }
    }

    el.here.textContent = '';
    el.here.appendChild(frag);
    el.output.value = toText(model);
    setStatus('');
    updateMeta();
  }

  function clearAll() {
    if (el.subject) el.subject.value = '';
    if (el.poet) el.poet.value = '';
    el.poetry.value = '';
    if (el.separator) el.separator.value = '...';
    if (el.here) el.here.textContent = '';
    if (el.output) el.output.value = '';
    setStatus('');
    updateMeta();
    el.poetry.focus();
  }

  function copy() {
    var text = el.output.value;
    if (!text) { setStatus('لا يوجد نص لنسخه بعد تنفيذ التنسيق.', 'warn'); return; }
    function ok() { setStatus('تم نسخ النص إلى الحافظة.', 'ok'); }
    function fallback() {
      el.output.focus();
      el.output.select();
      var done = false;
      try { done = document.execCommand('copy'); } catch (e) { done = false; }
      if (done) ok();
      else setStatus('تعذّر النسخ تلقائياً؛ حُدّد النص، فانسخه يدوياً.', 'warn');
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else {
      fallback();
    }
  }

  function init() {
    el = {
      subject: document.getElementById('subject'),
      poet: document.getElementById('poet'),
      poetry: document.getElementById('poetry'),
      separator: document.getElementById('separator'),
      layoutGroup: document.getElementById('layout-group'),
      modeGroup: document.getElementById('mode-group'),
      here: document.getElementById('here'),
      output: document.getElementById('output'),
      status: document.getElementById('copy-status'),
      counts: document.getElementById('counts'),
      hint: document.getElementById('hint'),
      run: document.getElementById('run'),
      clear: document.getElementById('clear'),
      copy: document.getElementById('copy'),
      probe: document.getElementById('measure-probe')
    };
    if (!el.poetry || !el.here) return;

    state.measure = measureFactory(el.probe);

    el.run.addEventListener('click', render);
    el.copy.addEventListener('click', copy);
    if (el.clear) el.clear.addEventListener('click', clearAll);
    if (el.layoutGroup) el.layoutGroup.addEventListener('change', render);
    if (el.modeGroup) el.modeGroup.addEventListener('change', render);
    if (el.separator) el.separator.addEventListener('change', render);

    // counts update while typing, without re-justifying on every keystroke
    el.poetry.addEventListener('input', function () {
      clearTimeout(state.metaTimer);
      state.metaTimer = setTimeout(updateMeta, 180);
    });

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.keyCode === 13)) {
        e.preventDefault();
        render();
      }
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(render, 150);
    });

    updateMeta();
    render();

    // webfont metrics differ from the fallback: re-measure once it is ready
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { render(); });
    }
  }

  return {
    init: init,
    run: render,
    copy: copy,
    cleanInput: cleanInput,
    splitVerse: splitVerse,
    parsePoem: parsePoem,
    slotPositions: slotPositions,
    distribute: distribute,
    insertKashida: insertKashida,
    insertSpaces: insertSpaces,
    justifyText: justifyText,
    buildModel: buildModel,
    toText: toText,
    KASHIDA: KASHIDA,
    TITLE_RULE: TITLE_RULE
  };
});
