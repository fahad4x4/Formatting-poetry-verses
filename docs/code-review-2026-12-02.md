# Code review — 2026-12-02

Full review of v1.0.0 (`index.html`, `styles.css`, `copy.js`) and the fixes
released in **v1.1.0**. Every claim below was reproduced before being fixed;
measurements come from a real browser, not from reading code.

> **English summary.** The tool worked and had no XSS hole after PR #1, but
> verse alignment drifted by ~26px because the measuring probe used `11pt` while
> the preview rendered at `16px` (`style.fontSize = 11` is invalid CSS and was
> ignored). The sub-tatweel correction could never work (letter-spacing on an
> empty span has no effect — measured `0px` for `40pt`). A zero-width
> measurement fed a recursive function and threw
> `InternalError: too much recursion`, and a `while (1)` width loop had no upper
> bound. The layout also collapsed below ~500px. v1.1.0 fixes all of it and adds
> 23 unit tests plus CI; alignment error went from ~26px to ≤2.3px.

## Scope and method

| Step | Tool |
|---|---|
| HTML validity | `tidy -q -e index.html` (27 warnings, all obsolete presentational markup) |
| Unit behaviour of the justification functions | `node`, with `copy.js` loaded inside a stubbed DOM |
| Real rendering, widths, font sizes | Firefox headless (`--headless --screenshot`), measuring `getBoundingClientRect()` inside the page |
| Extreme/broken measurement | forced `extendWidth = 0`, `spaceWidth = 0`, `textWidth = 0`, `NaN` |

Tested on: Firefox (headless, Linux), PHP-free static page, no build step.

## Findings

Severity: **S1** breaks the core feature · **S2** broken edge case or bad UX ·
**S3** maintainability · **S4** markup/a11y polish.
“Location” refers to **v1.0.0** line numbers.

| # | Sev | Location | Finding | Evidence | Fixed in 1.1.0 |
|---|---|---|---|---|---|
| 1 | S1 | `copy.js:333` | `here.style.fontSize = fsize` assigns a number → invalid CSS, ignored, so the preview renders at 16px while `#testWidth` measures at 11pt (14.67px). | Computed `#here` font-size = `16px`; probe font = `11pt`. Verse widths 477.7px vs 451.8px (26px drift). | Shared `.poem-font` class for preview, copy box and probe. |
| 2 | S1 | `copy.js:181` | Residual gap filled with `letter-spacing` on an **empty** span → no effect. | Span with `letter-spacing:40pt` added `0px`. Gap of 38.3px left unfilled at target 300. | Padding rounded to nearest tatweel/space; no hidden span. |
| 3 | S1 | `copy.js:181,186` | `(w - width) / extendWidth` with `extendWidth = 0` → `Infinity` → `extend(Infinity)` recursion. | `justifyBYextend(...,0)` → `InternalError: too much recursion`. Same for `spaceWidth = 0`. | `positive()`/`isFinite()` guards; degrade to unchanged text. |
| 4 | S1 | `copy.js:250` | `while (1) { nbsp += "&nbsp;"; if (textWidth(nbsp) > 12) break; }` — no upper bound. | A measurer returning 0 (hidden probe, font fallback, extension) loops forever. | Loop removed with the new renderer. |
| 5 | S2 | `index.html:1-8` | No `<meta name="viewport">`, no `lang`, control layout is a fixed-width `<table>`. | At 390px the third control («كيفية التنسيق») is off-screen; page scrolls horizontally. | Viewport meta, flex layout, fluid widths, 320px+ breakpoint. |
| 6 | S2 | `copy.js:236` | `txt.replace(/[\^@ـ]/g,"")` deletes `@` and `^` from the poem silently (`ـ` removal is documented, the other two are not). | `test@mail ^x` → `testmail x`. | Only kashida is stripped; `@` and `^` are ordinary characters. |
| 7 | S2 | `copy.js:243` | `poetry.value = txt.replace(/=/g," = ")` rewrites the user's input. | Textarea content changes after «تنفيذ». | Input is never mutated. |
| 8 | S2 | `index.html:31` | Separator field `size="1"` (shows one character) and its `onchange` only sets `ibchar` without re-rendering, unlike the other controls. | — | `size="4"`, `change` → re-render. |
| 9 | S2 | `copy.js:335` | `lineHeight = "14.0833px"` for a 16px font → diacritics collide between verses. | Visual. | `line-height: 2` on the poem font. |
| 10 | S2 | `copy.js:351` | Copy box font `11px` vs preview `16px`; the two never matched. | Computed `#poetryAderlee` = `11px`. | Same `.poem-font` for both. |
| 11 | S2 | `copy.js:5` | `alert("تم نسخ النص بنجاح: " + text)` prints the whole poem in a blocking dialog. | — | Inline `role="status"` message. |
| 12 | S2 | `renderSafe` | Preview and copy were built from the same HTML string with different un-escaping, so a literal `<br>`/`&nbsp;` typed by the user became a line break/nbsp in the preview but stayed literal in the copy. The tag-stripping regexes (`/<di[^>]+>/`) could also eat user text. | Title `سطر<br>ثاني` → preview break, copy literal. | One model, DOM for preview, plain text for copy. |
| 13 | S2 | `doJustify` | A line containing only `=` rendered a lone separator `...`. | `doJustify("=")` → `" ... "`. | Empty verses are skipped. |
| 14 | S3 | `copy.js:126` | `strReplace(text, a, b, count)` with a negative `count` replaces **every** occurrence (loop terminates by `indexOf` only). | `strReplace("a^b^c^","^","X",-3)` → `aXbXcX`. | Function removed. |
| 15 | S3 | `copy.js:70` | `getColor()` calls `showModalDialog()` (removed from all browsers) and opens a missing `colors.htm`; never called. | Dead function. | Removed. |
| 16 | S3 | `copy.js:63` | `for (seli…)` creates two `OPTION` elements per iteration and never inserts them. | Dead loop. | Removed. |
| 17 | S3 | `copy.js:309-317` | The rich-HTML `<table>` output is built and thrown away; the block interpolates `subject.value`/`poet.value` **unescaped** — a ready XSS hole if anyone reconnects it. Also the source of ~10 unused variables (`poetrystyle`, `titlestyle`, `middlestyle`, `fcolor*`, `bkimage*`, `obstyle*`, `pLine`, `pAlign`). | Dead code. | Removed. |
| 18 | S3 | `copy.js:229-232` | `dif` is measured on an empty 1pt span **before** the measuring font is applied, so it is always 0, and `tw -= dif` is a no-op. | Logged `dif = 0`. | Removed. |
| 19 | S3 | `copy.js:24,34,72,127,309` | Implicit globals (`pLine`, `pAlign`, `defaultFont`, `c`, `len2`, `HTML`, `HTML2`, `seli`, `oOption`); no `'use strict'`. | — | IIFE + `'use strict'`, no globals except the public API. |
| 20 | S3 | `styles.css` | Dead selectors `#header`, `#poetry-form`, `#preview`, `#output` (nothing in the markup uses them); conflicting width rules `textarea{width:100%}` then `textarea,input{width:70%}`; `input{width:70%}` also hit the separator and probe inputs. | — | Rewritten. |
| 21 | S4 | `index.html:8,11,26,28,53-56` | Obsolete markup: `<body background bgcolor>`, `align`, `<center>`, `<font>`, `nowrap`, `cellpadding`/`cellspacing`, and invented attributes `side` / `rows` on `<input>`. | `tidy`: 27 warnings. | HTML5 markup only. |
| 22 | S4 | `index.html` | No `<label>` for separator/layout/method, no live region, hidden «Testing» table exposed to screen readers, no focus styles, `lang` missing. | — | Labels, `aria-live`, `aria-hidden`, `:focus-visible`, `lang="ar"`. |
| 23 | S4 | `copy.js` | No tests, no CI; the repo had no way to detect the above regressions. | — | 23 node tests + GitHub Actions. |

## Measurements before / after

Poem used: three verses of Imru' al-Qais; two-column layout; tatweel mode;
390px and 1000px viewports gave the same numbers.

| Metric | v1.0.0 | v1.1.0 |
|---|---|---|
| Preview font vs measuring font | 16px vs 11pt (14.67px) | identical (16px) |
| Copy box font | 11px | 16px |
| Verse 1: left vs right hemistich | 477.7 vs 451.8 px (**26.0**) | 213.4 vs 211.1 px (**2.3**) |
| Verse 2 | — (same run, 5.7% drift) | 209.4 vs 209.0 px (**0.3**) |
| Verse 3 | — | 210.8 vs 209.5 px (**1.2**) |
| Effect of the “fine correction” span | `0px` | not used |
| `extendWidth = 0` | `InternalError: too much recursion` | text returned unchanged |
| `textWidth → 0` | infinite `while (1)` loop | text returned unchanged |
| 390px viewport | control off-screen, alignment broken by wrapping | full layout, alignment kept, preview scrolls |

Tolerance is now **half a tatweel** per hemistich (≈2px at 16px), which is the
best a plain-text output can do: the copied string carries characters, not CSS,
so the last few pixels are quantised by the tatweel width.

## Verification

```
node --test          # 23 tests, Node 20+ (also runs in CI on 20 and 22)
tidy -q -e index.html # no warnings after the rewrite
```

Browser checks after the rewrite: alignment 2-column / 1-column, tatweel / space
mode, single-hemistich lines, title + poet, empty input, `=`-only line, mobile
390px, copy box parity. Screenshots were taken with headless Firefox.

## Known limitations (unchanged by design)

- Plain text cannot be pixel-perfect in a proportional font; alignment relies on
  characters (tatweel or spaces), so the residual is quantised.
- «الله» and lam+alef combinations are never split, so a hemistich heavy in those
  words can stay slightly narrower than the target.
- A hemistich with no joinable letters (Latin text, a single letter) falls back
  to word spacing; with no spaces either, it stays as typed.
- Only the **first** `=` on a line splits it; the rest are literal characters.
