// Text utilities (all local): Word Counter, Text Compare, Text-to-Speech Reader, Text Cleaner & Case Converter.
import { h, Chip, Button, Notice } from '../ui.js';
import { tr, fmtNumber } from '../i18n.js';
import { words, sentences, countSyllables } from '../textstats.js';
import { L, section, statGrid, textDownload } from './shared.js';

/* ======================= Word Counter ======================= */
const counter = {
  id: 'word-counter', category: 'text', icon: 'hash', ai: false,
  keywords: 'word count characters sentences paragraphs reading time frequency essay length',
  name: L('Word Counter & Frequency', 'عدّاد الكلمات والتكرار'),
  desc: L('Count words, sentences and reading time, and see the most frequent words in a text.', 'احسب الكلمات والجمل ووقت القراءة واعرض الكلمات الأكثر تكرارًا.'),
  action: L('Count', 'احسب'), actionIcon: 'hash',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 12, label: L('Text', 'النص') },
    { id: 'stop', type: 'checkbox', default: true, label: L('Ignore common words (the, and, of…) in frequency list', 'تجاهل الكلمات الشائعة (the, and, of…) في قائمة التكرار') },
    { id: 'limit', type: 'number', default: 0, min: 0, label: L('Word limit to check against (0 = none)', 'حد الكلمات للمقارنة (0 = بلا حد)') },
  ],
  async run(v) {
    const text = v.text;
    const ws = words(text), low = ws.map((w) => w.toLowerCase());
    const STOP = new Set('the a an and or but of to in on at by for with from as is are was were be been it its this that these those i you he she we they my your his her our their not no so if then than there here have has had do does did will would can could should may might am into about over also just very more most some any'.split(' '));
    const freq = new Map();
    low.forEach((w) => { if (v.stop && STOP.has(w)) return; freq.set(w, (freq.get(w) || 0) + 1); });
    const top = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 25);
    const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
    const syl = ws.reduce((a, w) => a + countSyllables(w), 0);
    return {
      chars: text.length, charsNoSpace: text.replace(/\s/g, '').length, words: ws.length, unique: new Set(low).size, sentences: sentences(text).length, paragraphs,
      readMin: ws.length / 200, speakMin: ws.length / 130, avgWord: ws.length ? ws.join('').length / ws.length : 0, syl, top, limit: Number(v.limit) || 0,
    };
  },
  render(d) {
    const over = d.limit && d.words > d.limit;
    const max = d.top[0] ? d.top[0][1] : 1;
    const mins = (m) => (m < 1 ? '< 1 ' : fmtNumber(Math.round(m))) + ' ' + tr(L('min', 'د'));
    return h('div', { class: 'report' },
      d.limit ? Notice(over ? 'warn' : 'success', tr(over ? L(`${d.words - d.limit} words over the limit of ${d.limit}.`, `زاد النص ${d.words - d.limit} كلمة عن الحد ${d.limit}.`) : L(`Within the limit: ${d.words} of ${d.limit} words.`, `ضمن الحد: ${d.words} من ${d.limit} كلمة.`))) : null,
      statGrid([[tr(L('Words', 'الكلمات')), fmtNumber(d.words)], [tr(L('Characters', 'الأحرف')), fmtNumber(d.chars)], [tr(L('Without spaces', 'بدون مسافات')), fmtNumber(d.charsNoSpace)], [tr(L('Sentences', 'الجمل')), fmtNumber(d.sentences)], [tr(L('Paragraphs', 'الفقرات')), fmtNumber(d.paragraphs)], [tr(L('Unique words', 'كلمات فريدة')), fmtNumber(d.unique)], [tr(L('Reading time', 'وقت القراءة')), mins(d.readMin)], [tr(L('Speaking time', 'وقت التحدث')), mins(d.speakMin)]]),
      section(tr(L('Most frequent words', 'الكلمات الأكثر تكرارًا')), h('div', { class: 'freq' }, d.top.map(([w, c]) => h('div', { class: 'freq-row' }, h('span', { class: 'freq-w', dir: 'auto' }, w), h('span', { class: 'freq-bar' }, h('i', { style: { width: (c / max) * 100 + '%' } })), h('b', null, c))))));
  },
  copy: (d) => `Words: ${d.words}\nCharacters: ${d.chars} (${d.charsNoSpace} without spaces)\nSentences: ${d.sentences}\nParagraphs: ${d.paragraphs}\nUnique words: ${d.unique}\nReading time: ${d.readMin.toFixed(1)} min\n\nTop words:\n${d.top.map(([w, c]) => `${w}: ${c}`).join('\n')}`,
  downloads(d) { return [textDownload(this.copy(d), 'word-count.txt')]; },
};

/* ======================= Text Compare ======================= */
function diffWords(a, b) {
  const A = a.match(/\S+|\s+/g) || [], B = b.match(/\S+|\s+/g) || [];
  const n = A.length, m = B.length;
  if (n * m > 4e6) return null;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push(['=', A[i]]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push(['-', A[i++]]); }
    else { out.push(['+', B[j++]]); }
  }
  while (i < n) out.push(['-', A[i++]]);
  while (j < m) out.push(['+', B[j++]]);
  return out;
}
const compare = {
  id: 'text-compare', category: 'text', icon: 'copy', ai: false,
  keywords: 'compare diff difference draft revision changes track similarity plagiarism original',
  name: L('Text Compare', 'مقارنة النصوص'),
  desc: L('Compare two versions of a text (e.g. a student’s draft and final) and see every change.', 'قارن بين نسختين من نص (مثل مسودة الطالب والنسخة النهائية) وشاهد كل تغيير.'),
  action: L('Compare', 'قارن'), actionIcon: 'copy', wide: true,
  fields: [
    { id: 'a', type: 'textarea', upload: true, required: true, rows: 8, label: L('Original / draft', 'الأصل / المسودة') },
    { id: 'b', type: 'textarea', upload: true, required: true, rows: 8, label: L('Revised / final', 'المعدّل / النهائي') },
  ],
  validate: (v) => (v.a.length + v.b.length > 60000 ? L('Texts are too long to compare (max ~60,000 characters in total).', 'النصوص طويلة جدًا للمقارنة (حتى 60000 حرف إجمالًا).') : null),
  async run(v) {
    const d = diffWords(v.a, v.b);
    if (!d) throw new Error(tr(L('Texts are too long to compare precisely.', 'النصوص طويلة جدًا للمقارنة الدقيقة.')));
    const added = d.filter(([t, s]) => t === '+' && s.trim()).length, removed = d.filter(([t, s]) => t === '-' && s.trim()).length, same = d.filter(([t, s]) => t === '=' && s.trim()).length;
    return { d, added, removed, same, similarity: same + removed ? (same / (same + Math.max(removed, added))) * 100 : 100 };
  },
  render({ d, added, removed, similarity }) {
    return h('div', { class: 'report' },
      h('div', { class: 'chips' }, Chip(`${tr(L('Similarity', 'التشابه'))}: ${Math.round(similarity)}%`, similarity > 85 ? 'good' : 'info'), Chip(`+${added} ${tr(L('added', 'مضافة'))}`, 'good'), Chip(`−${removed} ${tr(L('removed', 'محذوفة'))}`, 'bad')),
      h('div', { class: 'diff-view', dir: 'auto' }, d.map(([t, s]) => (t === '=' ? document.createTextNode(s) : h(t === '+' ? 'ins' : 'del', null, s)))));
  },
  copy: ({ d }) => d.map(([t, s]) => (t === '=' ? s : t === '+' ? `[+${s}+]` : `[-${s}-]`)).join(''),
  downloads(x) { return [textDownload(this.copy(x), 'comparison.txt')]; },
};

/* ======================= Text-to-Speech Reader ======================= */
function voices() { return (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^en/i.test(v.lang)); }
const tts = {
  id: 'text-to-speech', category: 'text', icon: 'volume', ai: false,
  keywords: 'text to speech read aloud listening pronunciation accent voice audio dictation',
  name: L('Read Aloud (Text-to-Speech)', 'قراءة النص بصوت عالٍ'),
  desc: L('Listen to any English text in different accents and speeds for listening and pronunciation practice.', 'استمع إلى أي نص إنجليزي بلهجات وسرعات مختلفة لتدريب الاستماع والنطق.'),
  action: L('Prepare player', 'جهّز المشغّل'), actionIcon: 'volume', saveable: false, print: false,
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 9, label: L('Text to read', 'النص المراد قراءته'), placeholder: L('Paste text to hear it read aloud…', 'الصق نصًا لتسمعه…') },
    { id: 'rate', type: 'range', min: 0.5, max: 1.5, step: 0.1, default: 0.9, unit: '×', label: L('Speed', 'السرعة') },
    { id: 'accent', type: 'select', default: 'any', label: L('Accent', 'اللهجة'), options: [{ value: 'any', label: L('Any English voice', 'أي صوت إنجليزي') }, { value: 'en-US', label: L('American', 'أمريكية') }, { value: 'en-GB', label: L('British', 'بريطانية') }, { value: 'en-AU', label: L('Australian', 'أسترالية') }] },
  ],
  validate: () => (!('speechSynthesis' in window) ? L('Your browser does not support speech synthesis.', 'متصفحك لا يدعم تحويل النص إلى كلام.') : null),
  async run(v) { return { text: v.text.trim(), rate: Number(v.rate) || 0.9, accent: v.accent }; },
  render({ text, rate, accent }) {
    speechSynthesis.cancel();
    const sents = sentences(text);
    let idx = 0, playing = false;
    const view = h('div', { class: 'tts-text', dir: 'auto' }, sents.map((s, i) => h('span', { class: 'tts-s', dataset: { i } }, s + ' ')));
    const status = h('p', { class: 'muted small' });
    const pick = () => { const vs = voices(); return (accent !== 'any' && vs.find((x) => x.lang.replace('_', '-').toLowerCase() === accent.toLowerCase())) || vs[0] || null; };
    const mark = (i) => view.querySelectorAll('.tts-s').forEach((el) => el.classList.toggle('on', Number(el.dataset.i) === i));
    const speak = () => {
      if (idx >= sents.length) { playing = false; mark(-1); btn.querySelector('.btn-label').textContent = tr(L('Play', 'تشغيل')); idx = 0; return; }
      const u = new SpeechSynthesisUtterance(sents[idx]); u.rate = rate; u.lang = accent === 'any' ? 'en-US' : accent;
      const voice = pick(); if (voice) u.voice = voice;
      u.onend = () => { if (playing) { idx++; speak(); } };
      u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') { playing = false; status.textContent = tr(L('Speech failed in this browser.', 'فشل تشغيل الصوت في هذا المتصفح.')); } };
      mark(idx); speechSynthesis.speak(u);
    };
    const btn = Button({ label: tr(L('Play', 'تشغيل')), icon: 'play', variant: 'primary', onClick: () => {
      if (playing) { playing = false; speechSynthesis.cancel(); btn.querySelector('.btn-label').textContent = tr(L('Play', 'تشغيل')); return; }
      playing = true; btn.querySelector('.btn-label').textContent = tr(L('Stop', 'إيقاف')); speechSynthesis.cancel(); speak();
    } });
    const restart = Button({ label: tr(L('From start', 'من البداية')), icon: 'reset', size: 'sm', onClick: () => { speechSynthesis.cancel(); idx = 0; playing = true; btn.querySelector('.btn-label').textContent = tr(L('Stop', 'إيقاف')); speak(); } });
    if (!voices().length) status.textContent = tr(L('No English voice detected yet. Your device may still use its default voice.', 'لم يتم اكتشاف صوت إنجليزي بعد. قد يستخدم جهازك صوته الافتراضي.'));
    return h('div', { class: 'report' }, h('div', { class: 'timer-btns' }, btn, restart), status, view);
  },
  copy: null,
};

/* ======================= Text Cleaner & Case Converter ======================= */
const CASES = {
  none: L('No change', 'بدون تغيير'), sentence: L('Sentence case', 'أول حرف من كل جملة'), lower: L('lowercase', 'أحرف صغيرة'), upper: L('UPPERCASE', 'أحرف كبيرة'), title: L('Title Case', 'أول حرف من كل كلمة'),
};
const SMALL = new Set('a an and as at but by for in nor of on or per the to vs via'.split(' '));
function applyCase(s, mode) {
  if (mode === 'lower') return s.toLowerCase();
  if (mode === 'upper') return s.toUpperCase();
  if (mode === 'sentence') return s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bi\b/g, 'I');
  if (mode === 'title') return s.toLowerCase().replace(/[A-Za-z][A-Za-z'’]*/g, (w, i) => (i > 0 && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)));
  return s;
}
const cleaner = {
  id: 'text-cleaner', category: 'text', icon: 'scissors', ai: false,
  keywords: 'clean text format spaces line breaks pdf paste case upper lower title smart quotes remove',
  name: L('Text Cleaner & Case Converter', 'منظّف النصوص ومحوّل الحروف'),
  desc: L('Fix messy text pasted from PDFs or emails: remove extra spaces and line breaks, and change letter case.', 'أصلح النصوص المنسوخة من PDF أو البريد: أزل المسافات والأسطر الزائدة وغيّر حالة الأحرف.'),
  action: L('Clean text', 'نظّف النص'), actionIcon: 'scissors',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 10, label: L('Messy text', 'النص غير المرتب') },
    { id: 'spaces', type: 'checkbox', default: true, label: L('Collapse multiple spaces and trim lines', 'اختصر المسافات المتعددة وقصّ الأسطر') },
    { id: 'breaks', type: 'checkbox', default: true, label: L('Join broken lines inside paragraphs (PDF copy fix)', 'اجمع الأسطر المكسورة داخل الفقرات (إصلاح نسخ PDF)') },
    { id: 'hyph', type: 'checkbox', default: true, label: L('Repair words split with a hyphen at line ends', 'أصلح الكلمات المقسومة بشرطة في نهاية السطر') },
    { id: 'quotes', type: 'checkbox', default: false, label: L('Convert curly quotes and dashes to plain ones', 'حوّل علامات الاقتباس والشرطات المنحنية إلى عادية') },
    { id: 'blank', type: 'checkbox', default: true, label: L('Remove extra blank lines', 'احذف الأسطر الفارغة الزائدة') },
    { id: 'case', type: 'select', default: 'none', label: L('Letter case', 'حالة الأحرف'), options: Object.entries(CASES).map(([value, label]) => ({ value, label })) },
  ],
  async run(v) {
    let s = v.text.replace(/\r\n?/g, '\n');
    if (v.hyph) s = s.replace(/(\w)-\n(\w)/g, '$1$2');
    if (v.quotes) s = s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...');
    if (v.breaks) s = s.split(/\n{2,}/).map((p) => p.replace(/\n+/g, ' ')).join('\n\n');
    if (v.spaces) s = s.split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n');
    if (v.blank) s = s.replace(/\n{3,}/g, '\n\n');
    s = applyCase(s.trim(), v.case);
    return { out: s, before: v.text.length, after: s.length };
  },
  render({ out, before, after }) {
    return h('div', { class: 'report' }, h('div', { class: 'chips' }, Chip(`${fmtNumber(before)} → ${fmtNumber(after)} ${tr(L('characters', 'حرفًا'))}`, 'good')), h('div', { class: 'corrected', dir: 'auto' }, out));
  },
  copy: ({ out }) => out,
  downloads({ out }) { return [textDownload(out, 'cleaned-text.txt')]; },
};

export default [counter, compare, tts, cleaner];
