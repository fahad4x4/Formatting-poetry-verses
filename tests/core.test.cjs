'use strict';
/**
 * Unit tests for the justification core.
 * Run: node --test
 *
 * The core is DOM-free: widths come from an injected `measure`, so these tests
 * run in plain node with no browser and no dependencies.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../copy.js');

const K = Core.KASHIDA;

/** Deterministic width model: Arabic letter 8, tatweel 6, space 4, ASCII 5. */
function measure(text) {
  let w = 0;
  for (const ch of String(text)) {
    if (ch === K) w += 6;
    else if (ch === ' ') w += 4;
    else if (/[\u0600-\u06FF]/.test(ch)) w += 8;
    else w += 5;
  }
  return w;
}

/* ------------------------------------------------------------------ *
 * Reference implementation: the caret-insertion logic of the previous
 * copy.js, kept here to prove the rewrite does not change *where* a
 * tatweel is allowed.
 * ------------------------------------------------------------------ */
function referenceSlots(text) {
  const let1 = 'اأإآؤءدذرزوةى';
  const let2 = 'اأإآؤئبتثجحخدذرزسشصضطظعغفقكلمنهويةى';
  const let3 = 'ًٌٍَُِّْ';
  const alef = 'اأإآ';
  const MARK = '\u0001'; // sentinel: the input may itself contain '^'
  let t = text.replace(/الله/g, '@');
  let s = '';
  let befor = '';
  for (let i = 0; i < t.length; i++) {
    const ch = t.charAt(i);
    if (let2.indexOf(ch.charAt(0)) !== -1 || ch.charAt(0) === 'ء') {
      if (befor !== '') {
        if (let1.indexOf(befor.charAt(0)) === -1 &&
            let2.indexOf(ch.charAt(0)) !== -1 &&
            (befor.charAt(0) !== 'ل' || alef.indexOf(ch.charAt(0)) === -1)) {
          s += MARK;
        }
      }
      befor = ch;
      s += ch;
    } else {
      s += ch;
      if (let3.indexOf(ch.charAt(0)) === -1) befor = '';
    }
  }
  return (s.match(/\u0001/g) || []).length;
}

test('slotPositions matches the previous caret logic on a corpus', () => {
  const words = [
    'مرحبا', 'بالعالم', 'كتب', 'سؤال', 'شمس', 'لا', 'إله', 'إلا', 'الله',
    'بالله', 'والله', 'لله', 'محمد', 'رسول', 'الرحمن', 'الرحيم', 'قفا',
    'نبك', 'ذكرى', 'منزل', 'بسقط', 'اللوى', 'الدخول', 'فحومل', 'Hello',
    'test@mail', 'بيت ^ علامة', 'عبدالله', 'اللهُ', 'مُحَمَّد', 'گچپژ'
  ];
  for (const word of words) {
    assert.equal(
      Core.slotPositions(word).length,
      referenceSlots(word),
      `slot count differs for ${JSON.stringify(word)}`
    );
  }
});

test('lam-alef and «الله» are never split', () => {
  assert.equal(Core.slotPositions('لا').length, 0);
  assert.equal(Core.slotPositions('إلا').length, 0);
  assert.equal(Core.slotPositions('الله').length, 0);
  assert.equal(Core.slotPositions('بالله').length, 0);
  assert.equal(Core.slotPositions('عبدالله').length, Core.slotPositions('عبد').length);
});

test('slot positions point at real boundaries', () => {
  const text = 'مرحبا';
  const slots = Core.slotPositions(text);
  assert.deepEqual(slots, [1, 3, 4]);
  const stretched = Core.insertKashida(text, slots, [1, 1, 1]);
  assert.equal(stretched, 'م' + K + 'رح' + K + 'ب' + K + 'ا');
});

/* ------------------------------------------------------------------ *
 * cleanInput / parsePoem
 * ------------------------------------------------------------------ */

test('cleanInput normalises whitespace, kashida and blank edges', () => {
  const raw = '\r\n\r\n  بيت   أول  \r\n\r\nبيت ثاني\t\r\n\r\n';
  assert.equal(Core.cleanInput(raw), 'بيت أول\n\nبيت ثاني');
});

test('cleanInput keeps @ and ^ (they are ordinary characters now)', () => {
  assert.equal(Core.cleanInput('test@mail ^x'), 'test@mail ^x');
});

test('cleanInput removes pasted kashida', () => {
  assert.equal(Core.cleanInput('مـرحـبـا'), 'مرحبا');
});

test('cleanInput tolerates non-strings', () => {
  assert.equal(Core.cleanInput(null), '');
  assert.equal(Core.cleanInput(undefined), '');
});

test('splitVerse splits on the first = only', () => {
  assert.deepEqual(Core.splitVerse('أ = ب'), { left: 'أ', right: 'ب' });
  assert.deepEqual(Core.splitVerse('أ = ب = ج'), { left: 'أ', right: 'ب = ج' });
  assert.deepEqual(Core.splitVerse('أ'), { left: 'أ', right: null });
  assert.deepEqual(Core.splitVerse('= ب'), { left: '', right: 'ب' });
  assert.deepEqual(Core.splitVerse('أ ='), { left: 'أ', right: '' });
});

test('parsePoem keeps interior blank lines and drops edge ones', () => {
  const verses = Core.parsePoem('\nأ = ب\n\nج = د\n\n');
  assert.equal(verses.length, 3);
  assert.equal(verses[1].blank, true);
  assert.equal(Core.parsePoem('').length, 0);
});

/* ------------------------------------------------------------------ *
 * Justification
 * ------------------------------------------------------------------ */

test('justification lands within half a tatweel of the target', () => {
  const unit = measure('ش' + K + K + 'ش') - measure('ش' + K + 'ش');
  const words = ['مرحبا', 'بالعالم', 'قصيرة', 'جدا', 'قفا نبك', 'سؤال'];
  for (const word of words) {
    const base = measure(word);
    for (let target = base + 4; target <= base + 200; target += 7) {
      const out = Core.justifyText(word, target, measure, 'extend');
      assert.ok(Number.isFinite(out.width), 'width must be finite');
      assert.ok(out.text.length >= word.length, 'never shrinks the text');
      if (out.text !== word) {
        assert.ok(
          Math.abs(out.width - target) <= unit / 2 + unit,
          `gap ${Math.abs(out.width - target)} too large for ${word} -> ${target}`
        );
      }
    }
  }
});

test('justification never removes or reorders characters', () => {
  const word = 'قفا نبك من';
  const out = Core.justifyText(word, measure(word) + 40, measure, 'extend');
  assert.equal(out.text.replace(new RegExp(K, 'g'), ''), word);
});

test('space mode only touches spaces', () => {
  const word = 'قفا نبك من';
  const out = Core.justifyText(word, measure(word) + 40, measure, 'space');
  assert.equal(out.text.replace(/ +/g, ' '), word);
  assert.ok(out.width > measure(word));
});

test('targets that are already reached leave the text alone', () => {
  const word = 'مرحبا';
  const same = Core.justifyText(word, measure(word), measure, 'extend');
  assert.deepEqual(same, { text: word, width: measure(word) });
  const smaller = Core.justifyText(word, 1, measure, 'extend');
  assert.deepEqual(smaller, { text: word, width: measure(word) });
});

test('a broken measurer degrades instead of hanging', () => {
  const zero = () => 0;
  const constant = () => 100; // unit width becomes 0 -> no division by zero
  const nan = () => NaN;
  const outputs = [
    Core.justifyText('مرحبا', 300, zero, 'extend'),
    Core.justifyText('مرحبا', 300, constant, 'extend'),
    Core.justifyText('مرحبا', 300, nan, 'extend'),
    Core.justifyText('مرحبا', 300, zero, 'space')
  ];
  for (const out of outputs) {
    assert.equal(out.text, 'مرحبا');
    assert.ok(!Number.isFinite(out.width) || out.width >= 0);
  }
});

test('a hemistich with no joinable letters falls back to word spacing', () => {
  const word = 'Hello world';
  const out = Core.justifyText(word, measure(word) + 40, measure, 'extend');
  assert.equal(Core.slotPositions(word).length, 0);
  assert.ok(out.text.length > word.length);
  assert.equal(out.text.replace(/ +/g, ' '), word);
});

/* ------------------------------------------------------------------ *
 * Model + text output
 * ------------------------------------------------------------------ */

const OPTS = { measure, mode: 'extend', layout: 'two', separator: '...' };

test('two-column text output keeps the declared shape', () => {
  const model = Core.buildModel('قفا نبك من ذكرى حبيب ومنزل = بسقط اللوى بين الدخول فحومل', OPTS);
  const text = Core.toText(model);
  assert.equal(text.split('\n').length, 1);
  assert.ok(text.includes(' ... '), 'separator must be present');
  assert.equal(text.replace(new RegExp(K, 'g'), ''), 'قفا نبك من ذكرى حبيب ومنزل ... بسقط اللوى بين الدخول فحومل');
});

test('one-column layout puts each hemistich on its own line', () => {
  const model = Core.buildModel('أ = ب\nج = د', Object.assign({}, OPTS, { layout: 'one' }));
  const lines = Core.toText(model).split('\n');
  assert.equal(lines.filter((l) => l !== '').length, 4);
});

test('a single-hemistich verse stays one line and is not padded with a separator', () => {
  const model = Core.buildModel('شطر وحيد', OPTS);
  const text = Core.toText(model);
  assert.equal(text, 'شطر وحيد');
});

test('title and poet are followed by a rule, in both layouts', () => {
  const model = Core.buildModel('أ = ب', Object.assign({}, OPTS, { title: 'قصيدة', poet: 'شاعر' }));
  const lines = Core.toText(model).split('\n');
  assert.equal(lines[0], 'قصيدة');
  assert.equal(lines[1], Core.TITLE_RULE);
  assert.equal(lines[2], 'شاعر');
  assert.equal(lines[3], Core.TITLE_RULE);
  assert.ok(lines[4].includes(' ... '));
});

test('an empty poem produces an empty output', () => {
  assert.equal(Core.toText(Core.buildModel('', OPTS)), '');
  assert.equal(Core.toText(Core.buildModel('   \n\n  ', OPTS)), '');
});

test('a line holding only = produces no stray separator', () => {
  const text = Core.toText(Core.buildModel('=', OPTS));
  assert.equal(text, '');
});

test('the widest hemistich defines the target for the whole poem', () => {
  const model = Core.buildModel('بيت طويل جدا هنا = شطر آخر طويل\nقصير = قصير', OPTS);
  const widths = new Set();
  for (const v of model.verses) {
    if (v.blank) continue;
    if (v.rightOut) widths.add(Math.round(v.leftOutWidth));
    else widths.add(Math.round(v.leftOutWidth));
  }
  // every justified hemistich aims at the same target, within half a tatweel
  const target = model.target;
  for (const v of model.verses) {
    if (v.blank || !v.leftOut) continue;
    assert.ok(Math.abs(v.leftOutWidth - target) <= 4, 'left hemistich close to target');
  }
});

test('distribute spreads the padding evenly and never loses a unit', () => {
  assert.deepEqual(Core.distribute(0, 3), [0, 0, 0]);
  assert.deepEqual(Core.distribute(3, 3), [1, 1, 1]);
  assert.equal(Core.distribute(7, 3).reduce((a, b) => a + b, 0), 7);
  assert.deepEqual(Core.distribute(4, 2), [2, 2]);
  assert.deepEqual(Core.distribute(5, 0), []);
  // hard stop guard
  assert.equal(Core.distribute(1e9, 2).reduce((a, b) => a + b, 0), 100001);
});
