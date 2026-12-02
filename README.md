# 📜 Formatting Poetry Verses | منسّق أبيات الشعر

> A browser-based tool that neatly justifies Arabic poetry verses, using spacing or kashida (tatweel), and outputs copy-ready text.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/license-GPL--3.0-blue)
![Version](https://img.shields.io/badge/version-1.2.0-informational)

**[English](#english) | [العربية](#arabic)**

---

<a id="english"></a>

## English

### Overview

Formatting Poetry Verses is a small static web page (HTML, CSS, and plain
JavaScript) for laying out Arabic poems. You type the poem with its two
hemistichs (*sadr* and *ajuz*) separated by `=`, and the tool stretches each
hemistich to the width of the widest one, so the verses line up evenly. The
result appears in a preview and as plain text you can copy and paste into
forums, social media, or documents.

The interface is in Arabic and works right-to-left. There is no server or build
step: everything runs in the browser.

### Features

- **Optional title and poet name**, placed above the poem in the output, each
  followed by a separator line.
- **Hemistich separator**: write `=` between the two halves of a verse; a line
  without `=` is treated as a single-hemistich line.
- **Two justification methods**:
  - **Extended words** (كلمات ممتدة, default): adds kashida/tatweel (`ـ`)
    between connectable Arabic letters. «الله», lam+alef pairs, and letters that
    do not join forward are left untouched.
  - **Spaced words** (كلمات متباعدة): widens the gaps between words.
- **Two layouts**: two columns (default) or one column with a blank line between
  verses.
- **Custom separator** between the hemistichs in the two-column layout
  (default `...`).
- **Input clean-up**: extra spaces, empty leading/trailing lines, and pasted
  kashida are removed before formatting. Nothing else is touched — the poem in
  the textarea is never rewritten.
- **Preview and copy box share one model**, so what you see is exactly what you
  copy; copy feedback is an inline message.
- **Three explicit steps** (poem → formatting → result), with a live count of
  verses and a warning for lines that have no `=`, `Ctrl/⌘ + Enter` to run, and
  a copy button next to the result instead of hidden at the bottom.
- **Typography**: IBM Plex Sans Arabic, self-hosted in `fonts/` (136 KB, woff2,
  two weights, arabic + latin subsets) — no CDN, works offline, and the same
  family is used for the poem, the copy box and the measuring probe.
- **Responsive** from 320px up, **dark-mode aware**, keyboard accessible
  (labelled controls, visible focus, live region for the copy status).
- No dependencies, no tracking, no network calls.

### Accuracy, and what it cannot do

Each hemistich is measured with the same font used to render it, and the padding
is then refined iteratively: the result is re-measured and the kashida count is
corrected until the width lands within **half a tatweel** of the target. In IBM
Plex Sans Arabic a tatweel is only ~1.7px wide at 16px, so the remaining error on
a ~190px hemistich is under a pixel — measured 0.2 / 0.9 / 0.2px on three
consecutive verses, where v1.1.0 had 2.3px and v1.0.0 had 26px.

Known limits, by design:

- Plain text carries characters, not CSS: exact pixel alignment in a
  proportional font is impossible, the last pixels are quantised by the tatweel
  width.
- «الله» and lam+alef combinations are never split, so a hemistich heavy in those
  words can stay slightly narrower than the target.
- A hemistich with no joinable letters (Latin text, a single letter) falls back
  to word spacing; with no spaces either, it stays as typed.
- Only the **first** `=` on a line splits it; any further `=` is a literal
  character.

### Requirements

- Any modern web browser.
- No installation, server, or dependencies.
- Node.js 20+ only if you want to run the tests.

### Installation

```bash
git clone https://github.com/fahad4x4/Formatting-poetry-verses.git
cd Formatting-poetry-verses
```

You can also download the repository as a ZIP from GitHub, or upload the files to
any static web host.

### Usage

1. Open `index.html` in your browser.
2. Optionally enter the poem title and the poet's name.
3. Type the poem, one verse per line, with `=` between the two hemistichs. For
   example:

   ```
   الشطر الأول من البيت = الشطر الثاني من البيت
   ```

4. Choose the separator, the layout, and the justification method.
5. Click **تنفيذ** (Run). Changing the layout, the method, or the separator
   re-formats straight away.
6. Check **معاينة** (Preview), then click **نسخ** (Copy).

### Project structure

```
Formatting-poetry-verses/
├── index.html                    ← the page (three steps, preview, copy box)
├── copy.js                       ← justification core + browser wiring
├── styles.css                    ← styles (light/dark, responsive)
├── fonts/                        ← IBM Plex Sans Arabic, self-hosted woff2
├── tests/core.test.cjs           ← unit tests (node --test)
├── docs/code-review-2026-12-02.md ← the review behind v1.1.0, with measurements
├── CHANGELOG.md                  ← what changed, version by version
├── .github/workflows/test.yml    ← CI: runs the tests on Node 20 and 22
├── package.json                  ← test script only (no dependencies)
├── LICENSE                       ← GNU GPL v3
└── README.md
```

`copy.js` is a DOM-free core (`cleanInput`, `parsePoem`, `slotPositions`,
`justifyText`, `buildModel`, `toText`) that receives a `measure(text)` callback;
the browser layer only wires the DOM to it. That is what makes the tests
possible without a browser.

### Testing

```bash
node --test
```

23 tests: the kashida placement rules (compared against the previous algorithm
on a 31-word corpus), input parsing, the half-tatweel tolerance, degraded
measurement (`0`, `NaN`, constant width), the model, and the plain-text output.

### License

Released under the **GNU General Public License v3.0**. See [LICENSE](LICENSE).

### Author

**Fahad ALGhathbar**: [@fahad4x4](https://github.com/fahad4x4)

---

<a id="arabic"></a>

<div dir="rtl">

## العربية

### نظرة عامة

**منسّق أبيات الشعر** صفحة ويب ثابتة صغيرة (HTML وCSS وJavaScript) لتنسيق
القصائد العربية. تكتب القصيدة وتفصل بين شطري البيت (الصدر والعجز) بعلامة `=`،
فتمدّ الأداة كل شطر إلى عرض أطول شطر لتتساوى الأبيات وتصطف بشكل منتظم. تظهر
النتيجة في معاينة، وكنص عادي جاهز للنسخ واللصق في المنتديات ومواقع التواصل
والمستندات.

واجهة الأداة عربية وتعمل من اليمين إلى اليسار، ولا تحتاج إلى خادم أو خطوات
بناء، إذ يجري كل شيء داخل المتصفح.

### المزايا

- **عنوان القصيدة واسم الشاعر** (اختياريان)، ويظهران أعلى القصيدة يتبع كلًّا
  منهما خط فاصل.
- **فاصل الشطرين**: اكتب `=` بين شطري البيت، والسطر الذي لا يحتوي على `=`
  يُعامل على أنه بيت من شطر واحد.
- **طريقتان للتنسيق**:
  - **كلمات ممتدة** (الافتراضية): تضيف حرف التطويل (الكشيدة `ـ`) بين الحروف
    العربية القابلة للوصل، مع ترك لفظ الجلالة «الله» ولام الألف والحروف التي
    لا تتصل بما بعدها.
  - **كلمات متباعدة**: توسّع المسافات بين الكلمات.
- **شكلان للعرض**: عمودين (الافتراضي)، أو عمود مع سطر فارغ بين الأبيات.
- **رمز فاصل قابل للتخصيص** بين الشطرين في شكل العمودين (الافتراضي `...`).
- **تنظيف المدخلات**: حذف المسافات الزائدة والأسطر الفارغة في البداية والنهاية
  وحروف التطويل الملصوقة. ولا يُغيّر أي شيء آخر: نص القصيدة في المربع لا
  يُعاد كتابته أبداً.
- **المعاينة ومربع النسخ من نموذج واحد**، فما تراه هو ما تنسخه بالضبط، مع
  رسالة حالة داخل الصفحة بعد النسخ.
- **ثلاث خطوات واضحة** (القصيدة ← التنسيق ← النتيجة)، مع عدّاد حيّ للأبيات
  وتنبيه للأسطر التي لا تحوي `=`، والتنفيذ بـ `Ctrl/⌘ + Enter`، وزر النسخ بجوار
  النتيجة بدل أن يكون في آخر الصفحة.
- **الخط**: IBM Plex Sans Arabic مستضاف داخل `fonts/` (136 كيلوبايت، صيغة woff2،
  وزنان، مجموعتا العربية واللاتينية) — بلا CDN ويعمل دون إنترنت، والنص والشعر
  ومربع النسخ وأداة القياس كلها بالخط نفسه.
- **متوافقة مع الجوال** من عرض 320px، وتتبع **الوضع الداكن**، وقابلة للاستخدام
  بلوحة المفاتيح (تسميات صحيحة، تركيز مرئي، منطقة حيّة لحالة النسخ).
- بلا اعتماديات ولا تتبّع ولا أي اتصال بالشبكة.

### دقة المحاذاة وحدودها

يُقاس كل شطر بالخط نفسه المستخدم في عرضه، ثم يُعاد قياس الناتج ويُصحَّح عدد
التطويلات تكرارياً حتى يقع العرض داخل **نصف تطويل** من الهدف. وفي خط IBM Plex
Sans Arabic لا يتجاوز عرض التطويل نحو 1.7px عند خط 16px، فيبقى الخطأ على شطر
بطول 190px أقل من بكسل واحد — والقياس الفعلي 0.2 / 0.9 / 0.2px على ثلاثة أبيات
متتالية، مقابل 2.3px في الإصدار 1.1.0 و26px في الإصدار 1.0.0.

حدود مقصودة:

- النص العادي يحمل حروفاً لا أنماط CSS، لذا لا يمكن بلوغ محاذاة بكسلية تامة في
  خط متناسب؛ آخر البكسلات تُحدَّد بعرض التطويل.
- «الله» ولام الألف لا تُفصلان أبداً، فقد يبقى الشطر الذي يكثر فيه لفظ الجلالة
  أضيق قليلاً من الهدف.
- الشطر الذي لا يحوي حروفاً قابلة للوصل (نص لاتيني أو حرف واحد) يُنسَّق
  بالمسافات، وإن لم يحوِ مسافات يبقى كما هو.
- علامة `=` الأولى فقط في السطر تفصل الشطرين، وما بعدها حرف عادي.

### المتطلبات

- أي متصفح ويب حديث.
- لا حاجة إلى تثبيت أو خادم أو اعتماديات.
- Node.js 20 فأحدث لتشغيل الاختبارات فقط.

### التثبيت

<div dir="ltr">

```bash
git clone https://github.com/fahad4x4/Formatting-poetry-verses.git
cd Formatting-poetry-verses
```

</div>

ويمكنك أيضًا تنزيل المستودع كملف ZIP من GitHub، أو رفع الملفات إلى أي استضافة
للمواقع الثابتة.

### الاستخدام

1. افتح الملف `index.html` في المتصفح.
2. أدخل عنوان القصيدة واسم الشاعر إن رغبت.
3. اكتب القصيدة بيتًا في كل سطر، مع علامة `=` بين الشطرين. مثال:

<div dir="ltr">

```
الشطر الأول من البيت = الشطر الثاني من البيت
```

</div>

4. اختر «الفاصل» و«الشكل» و«كيفية التنسيق».
5. اضغط زر **تنفيذ**. وعند تغيير الشكل أو طريقة التنسيق أو الفاصل يُعاد التنسيق
   فورًا.
6. راجع النتيجة في قسم **معاينة**، ثم اضغط **نسخ** لنسخ النص.

### هيكل المشروع

<div dir="ltr">

```
Formatting-poetry-verses/
├── index.html                    ← the page (three steps, preview, copy box)
├── copy.js                       ← justification core + browser wiring
├── styles.css                    ← styles (light/dark, responsive)
├── fonts/                        ← IBM Plex Sans Arabic, self-hosted woff2
├── tests/core.test.cjs           ← unit tests (node --test)
├── docs/code-review-2026-12-02.md ← the review behind v1.1.0, with measurements
├── CHANGELOG.md                  ← what changed, version by version
├── .github/workflows/test.yml    ← CI: runs the tests on Node 20 and 22
├── package.json                  ← test script only (no dependencies)
├── LICENSE                       ← GNU GPL v3
└── README.md
```

</div>

ملف `copy.js` نواة لا تعرف DOM (`cleanInput` و`parsePoem` و`slotPositions`
و`justifyText` و`buildModel` و`toText`) تتلقى دالة `measure(text)` للقياس،
وطبقة المتصفح تربط الواجهة بها فقط. ولهذا تعمل الاختبارات دون متصفح.

### الاختبارات

<div dir="ltr">

```bash
node --test
```

</div>

23 اختباراً: قواعد مواضع التطويل (مقارنةً بالخوارزمية السابقة على 31 كلمة)،
وتحليل المدخلات، وهامش نصف التطويل، وفشل القياس (`0` و`NaN` وعرض ثابت)،
والنموذج، والنص الناتج.

### الرخصة

المشروع منشور بموجب **رخصة جنو العمومية العامة، الإصدار 3.0 (GPL-3.0)**. راجع
ملف [LICENSE](LICENSE) للنص الكامل.

### المؤلف

**فهد الغثبر (Fahad ALGhathbar)**: [@fahad4x4](https://github.com/fahad4x4)

</div>
