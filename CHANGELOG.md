# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [1.2.0] — 2026-12-02

Interface refresh: the page is now built around three steps, set in IBM Plex
Sans Arabic, and the justification is calibrated until it lands within half a
tatweel. **No colour token changed** — every hex value in the light and dark
palettes is exactly the same as in 1.1.0.

### Changed

- **Typography**: IBM Plex Sans Arabic, self-hosted in `fonts/` (two weights,
  arabic + latin subsets, 136 KB of woff2). No CDN, no network call: the page
  keeps working offline and from `file://`. The same family is used for the
  interface, the poem, the copy box and the measuring probe.
- **UI/UX**: the form became three labelled steps (1 القصيدة · 2 التنسيق ·
  3 النتيجة) with numbered chips; the two layout/method `<select>`s became
  segmented radio groups; the copy button moved next to the result instead of
  sitting at the bottom; a live counter reads «3 بيت · 3 بفاصل · 0 بلا فاصل»
  and warns when lines have no `=`; `Ctrl/⌘ + Enter` runs the formatting; a
  «مسح» button clears the form; the poem preview shows an empty state.
- **Accessibility**: radio groups are real `fieldset`/`legend`, the copy status
  is a `role="status"` region, focus is visible on the segmented controls, and
  the measuring probe is clipped instead of being parked off-screen.

### Fixed

- **Justification is calibrated, not estimated.** A single `round(gap / unit)`
  assumed the tatweel advance measured in isolation equals its advance in
  context. IBM Plex shapes a tatweel at ~1.7px at 16px, so a 3% error over 30
  insertions showed up as a ~4px offset between hemistichs. The result is now
  re-measured and corrected until it is within half a unit: measured 0.2 / 0.9 /
  0.2px on three consecutive verses (2.3px in 1.1.0, 26px in 1.0.0).
- **Horizontal page overflow.** The measuring probe sat at `left: -9999px`, so
  the document scroll width was ~10,000px on every screen; it is now a
  zero-size, `overflow: hidden` box. The step grid also used an automatic
  minimum size (`max-content`), which let the unwrapped poem widen the cards and
  push the layout sideways at 390px; it is now `minmax(0, 1fr)`.
- Progressively re-renders once `document.fonts.ready` resolves, so the first
  paint (fallback metrics) is corrected as soon as the webfont is measured.

### Added

- `.kbd` shortcut hint, `prefers-reduced-motion` support, and a `fonts/` folder
  with the OFL-licensed IBM Plex Sans Arabic files.

## [1.1.0] — 2026-12-02

Rewrite of the justification engine and the page after a full code review of
v1.0.0 (see [`docs/code-review-2026-12-02.md`](docs/code-review-2026-12-02.md)).
The behaviour the tool is known for — `=` between hemistichs, tatweel or word
spacing, two-column or one-column output, copy-ready text — is unchanged.

### Fixed

- **Verse alignment was off by tens of pixels.** Widths were measured with the
  measuring probe at `11pt` while the preview was rendered at the browser
  default `16px`, because `element.style.fontSize = 11` (a number, no unit) is
  an invalid CSS value and was silently ignored. Both now use one shared font
  (`.poem-font`) and one measuring element.
  *Measured before: 477.7px vs 451.8px between two consecutive verses.
  After: 213.4px vs 211.1px (2.3px on a 213px hemistich).*
- **The sub-tatweel correction never worked.** The filler was an **empty**
  `<span>` carrying `letter-spacing`; letter-spacing is applied to character
  boxes, so an empty inline element contributes nothing (measured: `0px` of
  effect for `letter-spacing:40pt`). Padding is now rounded to the nearest
  tatweel/space instead of floored, which halves the worst-case error and needs
  no invisible span.
- **Possible page hang / stack overflow.** `Math.floor(gap / extendWidth)` with
  `extendWidth === 0` produced `Infinity`, which fed the recursive `extend()`
  and threw `InternalError: too much recursion`; the `nbsp` look-up loop was
  `while (1)` with no upper bound. Every measurement is now guarded
  (`isFinite`, `> 0`), and a failed measurement degrades to "leave the
  hemistich as typed".
- **Mobile layout.** Added `<meta name="viewport">`, replaced the control
  `<table>` with a flex row, fluid widths from 320px up. Poetry lines no longer
  wrap (which destroyed the alignment); the preview and the copy box scroll
  horizontally instead.
- **`@` and `^` were silently deleted from the user's poem** (they were
  internal markers in the old renderer). Only pasted kashida is removed now,
  as documented.
- **The poem textarea was rewritten** with ` = ` inserted around every `=`.
  The input is no longer touched.
- Changing the **separator** now re-renders immediately, like the other
  controls (previously it required pressing «تنفيذ»).
- The separator field is wide enough to show its value (`size="1"` → `size="4"`).
- Preview and copied text can no longer disagree: both are built from the same
  model. Previously a literal `<br>` or `&nbsp;` typed by the user became a line
  break in the preview and stayed literal in the copied text.
- A line containing only `=` no longer produces a stray lone separator.
- `line-height` was `14.08px` for a `16px` font (diacritics collided between
  verses); the poem font now uses `line-height: 2`.
- Copy feedback is an inline status message instead of `alert()` printing the
  whole poem.

### Changed

- `copy.js` is now a DOM-free core (`cleanInput`, `parsePoem`, `slotPositions`,
  `justifyText`, `buildModel`, `toText`) with an injected `measure()` callback.
  The browser wiring is a thin layer on top, so the same code is unit-tested in
  Node.
- Rendering uses DOM nodes and `textContent` only — no `innerHTML`, no
  string/regex round-trip, no generated-markup token language. This removes the
  last XSS surface and the tag-stripping regexes that could eat user text.
- One-column layout now puts a blank line after **every** verse, including
  single-hemistich verses.
- Dead code removed: `getColor()` (called the removed `showModalDialog` API and
  a missing `colors.htm`), the unused `for (seli…)` option loop, the unused
  `path`, and the entire unused rich-HTML output branch that concatenated
  `subject.value` / `poet.value` unescaped.
- CSS rewritten: removed the dead `#header`, `#poetry-form`, `#preview`,
  `#output` selectors and the conflicting `textarea { width: 100% }` /
  `textarea, input { width: 70% }` rules, added focus styles, a dark-mode
  palette and reduced-motion-friendly transitions.

### Added

- Unit tests (`node --test`, 23 tests) covering the kashida rules, the
  input parser, the justification tolerance, degraded measurement, the model and
  the text output. One test compares `slotPositions()` against the previous
  caret algorithm on a 31-word corpus to prove the stretch positions did not
  change.
- GitHub Actions workflow (`.github/workflows/test.yml`) running the tests on
  Node 20 and 22.
- Documentation of the review and of the measurements in `docs/`.

### Accessibility

- `<html lang="ar" dir="rtl">`, real `<label for>` for every control, a
  `role="status"` live region for copy feedback, `aria-live` on the preview,
  `aria-hidden` on the measuring probe, visible `:focus-visible` outlines, and
  the copy box is a labelled `readonly` textarea.

## [1.0.0] — 2025

Initial public version: `=` separated hemistichs, tatweel or space
justification, two layouts, preview and copy button.
