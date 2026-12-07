// Reading & vocabulary tools: Vocabulary Builder, Reading Level Checker, Idiom Explainer, Reading Comprehension.
import { h, Notice, Meter, Chip, Markdown, Button, copyText } from '../ui.js';
import { t, tr, fmtNumber } from '../i18n.js';
import { readability, sentences, words, countSyllables, gradeToCefr, freLabel } from '../textstats.js';
import { makePdf } from '../files.js';
import { L, LEVELS, section, bulletList, statGrid, clamp, numberOr, textDownload } from './shared.js';
import { normalizeQuestions, QuestionList, exerciseDownloads, exerciseText, slugify } from './exercise.js';

const wc = (s) => (String(s).match(/\S+/g) || []).length;

/* ======================= Vocabulary Builder ======================= */
const TIER = { easy: L('Easy', 'سهل'), medium: L('Medium', 'متوسط'), hard: L('Challenging', 'صعب') };

const vocab = {
  id: 'vocabulary-builder', category: 'reading', icon: 'book', ai: true,
  keywords: 'vocabulary words definitions synonyms antonyms examples word list glossary',
  name: L('Vocabulary Builder', 'منشئ المفردات'),
  desc: L('Generate word lists with definitions, examples, synonyms and antonyms, sorted by difficulty.', 'أنشئ قوائم مفردات بالتعريفات والأمثلة والمرادفات والأضداد مرتبة حسب الصعوبة.'),
  action: L('Build word list', 'أنشئ قائمة المفردات'), actionIcon: 'book',
  fields: [
    { id: 'source', type: 'select', default: 'topic', label: L('Words come from', 'مصدر الكلمات'), options: [{ value: 'topic', label: L('A topic or theme', 'موضوع أو محور') }, { value: 'text', label: L('A text I paste (pick key words)', 'نص ألصقه (اختيار الكلمات الرئيسية)') }, { value: 'list', label: L('My own word list', 'قائمة كلماتي الخاصة') }] },
    { id: 'input', type: 'textarea', upload: true, required: true, rows: 7, label: L('Topic, text or words', 'الموضوع أو النص أو الكلمات'), placeholder: L('e.g. Travel and airports  |  paste a passage  |  one word per line', 'مثال: السفر والمطارات  |  الصق نصًا  |  كلمة في كل سطر') },
    { id: 'level', type: 'select', default: 'B1', label: L('Learner level', 'مستوى المتعلم'), options: LEVELS },
    { id: 'count', type: 'select', default: '15', label: L('Number of words', 'عدد الكلمات'), options: ['10', '15', '20', '25', '30'].map((n) => ({ value: n, label: { en: n, ar: n } })) },
  ],
  validate: (v) => (v.input.length > 12000 ? L('Input is too long.', 'المدخل طويل جدًا.') : null),
  async run(v, ctx) {
    const how = v.source === 'topic' ? `Choose ${v.count} useful words on the topic "${v.input.trim()}".` : v.source === 'text' ? `Choose the ${v.count} most useful words from the text for learners to study (skip names and very basic words).` : `Use exactly the words in the teacher's list (max ${v.count}): ${v.input.trim()}`;
    const prompt = `Create a vocabulary list for English learners around CEFR level ${v.level}. ${how}
Spread the words across difficulty tiers relative to the learners ("easy", "medium", "hard").
Return JSON: {"title": "short list title", "words": [{"word": "", "pos": "noun|verb|adjective|adverb|phrase...", "tier": "easy"|"medium"|"hard", "cefr": "A1-C2", "definition": "clear learner-friendly English definition", "example": "natural example sentence", "synonyms": ["1-3 synonyms"], "antonyms": ["0-2 antonyms"], "arabic": "short Arabic translation"}]}
Definitions and examples must be in English at or just below level ${v.level}. Use [] when no true synonym/antonym exists.

${v.source === 'text' ? 'TEXT:\n"""\n' + v.input.trim() + '\n"""' : ''}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 4500, temperature: 0.4, explain: false });
    const list = (Array.isArray(r.words) ? r.words : []).filter((w) => w && w.word);
    if (!list.length) throw new Error(t('err.parse'));
    const order = { easy: 0, medium: 1, hard: 2 };
    list.sort((a, b) => (order[a.tier] ?? 1) - (order[b.tier] ?? 1));
    return { title: r.title || v.input.trim().slice(0, 40), list };
  },
  render({ title, list }) {
    const groups = ['easy', 'medium', 'hard'].map((k) => [k, list.filter((w) => (w.tier || 'medium') === k)]).filter(([, a]) => a.length);
    return h('div', { class: 'report' },
      h('div', { class: 'chips' }, Chip(`${list.length} ${tr(L('words', 'كلمة'))}`, 'good'), ...groups.map(([k, a]) => Chip(`${tr(TIER[k])}: ${a.length}`))),
      ...groups.map(([k, arr]) => section(tr(TIER[k]), h('div', { class: 'vocab-grid' }, arr.map((w) =>
        h('article', { class: 'vcard tier-' + k },
          h('div', { class: 'vtop' }, h('b', { class: 'vword' }, w.word), w.pos ? h('i', { class: 'vpos' }, w.pos) : null, w.cefr ? Chip(w.cefr) : null),
          h('p', { class: 'vdef', dir: 'auto' }, w.definition),
          h('p', { class: 'vex', dir: 'auto' }, '“' + w.example + '”'),
          h('div', { class: 'vsyn' },
            w.synonyms && w.synonyms.length ? h('span', null, h('b', null, tr(L('Synonyms: ', 'مرادفات: '))), w.synonyms.join(', ')) : null,
            w.antonyms && w.antonyms.length ? h('span', null, h('b', null, tr(L('Antonyms: ', 'أضداد: '))), w.antonyms.join(', ')) : null,
            w.arabic ? h('span', { dir: 'rtl', class: 'ar-tr' }, w.arabic) : null)))))));
  },
  copy({ title, list }) {
    return `${title}\n\n` + list.map((w) => `${w.word} (${w.pos || ''}, ${w.cefr || ''}, ${w.tier})\n  Definition: ${w.definition}\n  Example: ${w.example}\n  Synonyms: ${(w.synonyms || []).join(', ') || '-'}\n  Antonyms: ${(w.antonyms || []).join(', ') || '-'}${w.arabic ? '\n  Arabic: ' + w.arabic : ''}`).join('\n\n');
  },
  downloads(d) {
    const slug = slugify(d.title);
    return [
      { label: L('PDF', 'PDF'), filename: slug + '.pdf', blob: () => makePdf([{ t: 'h1', text: d.title }, ...['easy', 'medium', 'hard'].flatMap((k) => { const a = d.list.filter((w) => (w.tier || 'medium') === k); return a.length ? [{ t: 'h2', text: { easy: 'Easy', medium: 'Medium', hard: 'Challenging' }[k] }, ...a.flatMap((w) => [{ t: 'h3', text: `${w.word}${w.pos ? ' (' + w.pos + ')' : ''}` }, { t: 'p', text: w.definition }, { t: 'p', text: 'Example: ' + w.example }, { t: 'p', text: `Synonyms: ${(w.synonyms || []).join(', ') || '-'}   Antonyms: ${(w.antonyms || []).join(', ') || '-'}` }])] : []; })], { title: d.title }) },
      { label: L('CSV (flashcards)', 'CSV (بطاقات)'), filename: slug + '.csv', blob: () => new Blob(['﻿' + 'term,definition,example,synonyms,antonyms,level\n' + d.list.map((w) => [w.word, w.definition, w.example, (w.synonyms || []).join('; '), (w.antonyms || []).join('; '), w.cefr || ''].map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }) },
    ];
  },
};

/* ======================= Reading Level Checker (local) ======================= */
const COMMON_LONG = new Set('everything something important together different tomorrow yesterday family another interesting remember children favorite favourite wonderful everyone anything computer umbrella chocolate animal animals holiday vegetable vegetables banana september october november december beautiful sometimes understand afternoon grandmother grandfather birthday celebrate yesterday delicious television telephone potato tomato elephant dinosaur adventure especially experience education information president government community together between because probably usually actually generally basically absolutely definitely immediately'.split(' '));

function hardWordsOf(text) {
  const out = new Map();
  const re = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  let m;
  while ((m = re.exec(text))) {
    const w = m[0], low = w.toLowerCase();
    const prev = text.slice(Math.max(0, m.index - 2), m.index);
    const midSentenceCap = /^[A-Z]/.test(w) && !/(^|[.!?]\s|\n)$/.test(prev) && m.index > 0;
    if (midSentenceCap) continue;
    const syl = countSyllables(low);
    if ((syl >= 3 && low.length >= 7 || low.length >= 11) && !COMMON_LONG.has(low)) out.set(low, { word: low, syl, count: (out.get(low)?.count || 0) + 1 });
  }
  return out;
}

function rlHighlight(text, hard, level) {
  const frag = document.createDocumentFragment();
  const maxLen = { A1: 10, A2: 14, B1: 20, B2: 25, C1: 32, C2: 45 }[level] || 25;
  text.split(/\n+/).filter((p) => p.trim()).forEach((para) => {
    const p = h('p', { class: 'hl-para', dir: 'auto' });
    sentences(para).forEach((s, i) => {
      const long = words(s).length > maxLen;
      const span = h('span', { class: 'sent' + (long ? ' sent-long' : ''), title: long ? tr(L(`Long sentence (${words(s).length} words)`, `جملة طويلة (${words(s).length} كلمة)`)) : null });
      let last = 0;
      const re = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g; let m;
      while ((m = re.exec(s))) {
        if (hard.has(m[0].toLowerCase())) {
          if (m.index > last) span.append(s.slice(last, m.index));
          span.append(h('mark', { class: 'hl hl-warn' }, m[0]));
          last = m.index + m[0].length;
        }
      }
      span.append(s.slice(last));
      p.append(span, ' ');
    });
    frag.append(p);
  });
  return h('div', { class: 'hl-text' }, frag);
}

const readingLevel = {
  id: 'reading-level-checker', category: 'reading', icon: 'activity', ai: false,
  keywords: 'readability flesch kincaid lexile cefr grade level difficulty complexity',
  name: L('Reading Level Checker', 'فاحص مستوى القراءة'),
  desc: L('Measure text difficulty, estimate its English level and highlight hard words and long sentences.', 'قِس صعوبة النص وقدّر مستواه بالإنجليزية وأبرز الكلمات الصعبة والجمل الطويلة.'),
  action: L('Check level', 'افحص المستوى'), actionIcon: 'activity',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 12, label: L('Text', 'النص'), placeholder: L('Paste a reading text or upload a file…', 'الصق نص قراءة أو ارفع ملفًا…') },
    { id: 'target', type: 'select', default: 'B1', label: L('My students’ level (to flag long sentences)', 'مستوى طلابي (لتمييز الجمل الطويلة)'), options: LEVELS },
  ],
  validate: (v) => (wc(v.text) < 20 ? L('Please provide at least 20 words.', 'يرجى إدخال 20 كلمة على الأقل.') : null),
  async run(v) {
    const text = v.text.trim();
    const r = readability(text);
    const grades = [r.fk, r.fog, r.ari, r.cli, r.smog].filter((x) => x !== null && Number.isFinite(x));
    const grade = Math.max(0, grades.reduce((a, b) => a + b, 0) / grades.length);
    const cefr = gradeToCefr(grade, r.fre);
    const hard = hardWordsOf(text);
    const top = [...hard.values()].sort((a, b) => b.count - a.count || b.syl - a.syl).slice(0, 20);
    const sents = sentences(text).map((s) => ({ s, n: words(s).length })).sort((a, b) => b.n - a.n);
    return { r, grade, cefr, hard, top, longest: sents.slice(0, 3), text, target: v.target };
  },
  render(d) {
    const { r, grade, cefr, top, longest, hard, text, target } = d;
    const order = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    const diff = order.indexOf(cefr) - order.indexOf(target);
    const verdict = diff <= -1 ? { tone: 'success', msg: L(`This text is easier than your students’ level (${target}). Good for fluency practice.`, `هذا النص أسهل من مستوى طلابك (${target}). مناسب لتدريب الطلاقة.`) }
      : diff === 0 ? { tone: 'success', msg: L(`This text matches your students’ level (${target}).`, `هذا النص يناسب مستوى طلابك (${target}).`) }
        : { tone: 'warn', msg: L(`This text is above your students’ level (${target}). Pre-teach vocabulary or simplify it.`, `هذا النص أعلى من مستوى طلابك (${target}). درّس المفردات مسبقًا أو بسّطه.`) };
    const f = (x, d2 = 1) => (x === null || !Number.isFinite(x) ? '—' : fmtNumber(x, d2));
    return h('div', { class: 'report' },
      h('div', { class: 'level-hero' },
        h('div', { class: 'level-badge' }, h('b', null, cefr), h('span', null, 'CEFR')),
        h('div', null, h('h3', null, `${tr(L('Estimated grade level', 'المستوى الدراسي التقديري'))}: ${f(grade)}`), h('p', { class: 'muted' }, tr(freLabel(r.fre)) + ` · ${tr(L('Flesch score', 'درجة فليش'))} ${f(r.fre, 0)}`))),
      Notice(verdict.tone, tr(verdict.msg)),
      Meter(clamp(r.fre, 0, 100), tr(L('Reading ease (higher = easier)', 'سهولة القراءة (الأعلى = أسهل)')), r.fre >= 60 ? 'good' : r.fre >= 40 ? 'warn' : 'bad'),
      section(tr(L('Statistics', 'الإحصاءات')), statGrid([
        [tr(L('Words', 'الكلمات')), fmtNumber(r.words)], [tr(L('Sentences', 'الجمل')), fmtNumber(r.sentences)],
        [tr(L('Words / sentence', 'كلمات / جملة')), f(r.wordsPerSentence)], [tr(L('Syllables / word', 'مقاطع / كلمة')), f(r.syllablesPerWord, 2)],
        [tr(L('Complex words (3+ syl.)', 'كلمات معقدة (3+ مقاطع)')), fmtNumber(r.complex)], [tr(L('Avg. word length', 'متوسط طول الكلمة')), f(r.avgWordLength)],
        ['Flesch-Kincaid', f(r.fk)], ['Gunning Fog', f(r.fog)], ['SMOG', f(r.smog)], ['Coleman-Liau', f(r.cli)], ['ARI', f(r.ari)],
      ])),
      section(tr(L('Highlighted text', 'النص مع التمييز')), h('p', { class: 'muted small' }, tr(L('Yellow = difficult words · Underlined = sentences longer than usual for this level', 'أصفر = كلمات صعبة · مسطّر = جمل أطول من المعتاد لهذا المستوى'))), rlHighlight(text, hard, target)),
      top.length ? section(`${tr(L('Difficult words', 'الكلمات الصعبة'))} (${hard.size})`, h('div', { class: 'chips' }, top.map((w) => Chip(w.word + (w.count > 1 ? ' ×' + w.count : '') + ' · ' + w.syl + '♪', 'warn')))) : null,
      section(tr(L('Longest sentences', 'أطول الجمل')), h('ol', { class: 'blist' }, longest.map((s) => h('li', { dir: 'auto' }, h('b', null, `${s.n} ${tr(L('words', 'كلمة'))}: `), s.s.length > 220 ? s.s.slice(0, 220) + '…' : s.s)))));
  },
  copy({ r, grade, cefr, top, longest }) {
    return `READING LEVEL REPORT\nEstimated CEFR: ${cefr}\nGrade level: ${grade.toFixed(1)}\nFlesch reading ease: ${r.fre.toFixed(0)}\nWords: ${r.words}, sentences: ${r.sentences}, words/sentence: ${r.wordsPerSentence.toFixed(1)}\nFlesch-Kincaid ${r.fk.toFixed(1)}, Fog ${r.fog.toFixed(1)}, ARI ${r.ari.toFixed(1)}, Coleman-Liau ${r.cli.toFixed(1)}\n\nDIFFICULT WORDS\n${top.map((w) => w.word).join(', ')}\n\nLONGEST SENTENCES\n${longest.map((s) => `(${s.n} words) ${s.s}`).join('\n')}`;
  },
  downloads(d) { return [textDownload(this.copy(d), 'reading-level-report.txt')]; },
};

/* ======================= Idiom & Phrasal Verb Explainer ======================= */
const idioms = {
  id: 'idiom-explainer', category: 'reading', icon: 'quote', ai: true,
  keywords: 'idioms phrasal verbs collocations expressions meaning slang',
  name: L('Idiom & Phrasal Verb Explainer', 'شارح التعابير والأفعال المركبة'),
  desc: L('Explain idioms, phrasal verbs and collocations with examples, usage notes and common mistakes.', 'اشرح التعابير والأفعال المركبة والمتلازمات اللفظية مع أمثلة وملاحظات استخدام وأخطاء شائعة.'),
  action: L('Explain', 'اشرح'), actionIcon: 'quote',
  fields: [
    { id: 'items', type: 'textarea', required: true, rows: 6, label: L('Expressions (one per line)', 'التعابير (واحد في كل سطر)'), placeholder: L('break the ice\nlook forward to\nbite the bullet', 'break the ice\nlook forward to\nbite the bullet') },
    { id: 'level', type: 'select', default: 'B1', label: L('Explain for level', 'اشرح لمستوى'), options: LEVELS },
    { id: 'arabic', type: 'checkbox', default: true, label: L('Include an Arabic equivalent / translation', 'أضف مرادفًا أو ترجمة بالعربية') },
  ],
  validate: (v) => (v.items.split('\n').filter((l) => l.trim()).length > 12 ? L('Please enter up to 12 expressions.', 'يرجى إدخال 12 تعبيرًا كحد أقصى.') : null),
  async run(v, ctx) {
    const prompt = `Explain each English expression below for learners at CEFR level ${v.level}.
Return JSON: {"items": [{"expression": "", "type": "idiom"|"phrasal verb"|"collocation"|"other", "meaning": "simple English meaning", "register": "formal|neutral|informal|slang", "examples": ["3 natural example sentences"], "usage_note": "grammar or usage tip (e.g. separable/inseparable, fixed word order)", "common_mistake": "one typical learner mistake and its correction", "similar": ["1-3 similar expressions"], "arabic": ${v.arabic ? '"Arabic equivalent or translation"' : '""'}}]}
If an expression is not a real English expression, say so in "meaning" and suggest the closest real one.

EXPRESSIONS:
${v.items.trim()}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 4500, temperature: 0.3, explain: false });
    const list = (r.items || []).filter((i) => i && i.expression);
    if (!list.length) throw new Error(t('err.parse'));
    return { list };
  },
  render({ list }) {
    return h('div', { class: 'report' }, list.map((i) => h('article', { class: 'vcard' },
      h('div', { class: 'vtop' }, h('b', { class: 'vword' }, i.expression), i.type ? Chip(i.type) : null, i.register ? Chip(i.register, 'info') : null),
      h('p', { class: 'vdef', dir: 'auto' }, i.meaning),
      i.arabic ? h('p', { class: 'ar-tr', dir: 'rtl' }, i.arabic) : null,
      bulletList((i.examples || []).map((e) => '“' + e + '”')),
      i.usage_note ? h('p', { class: 'small', dir: 'auto' }, h('b', null, tr(L('Usage: ', 'الاستخدام: '))), i.usage_note) : null,
      i.common_mistake ? h('p', { class: 'small', dir: 'auto' }, h('b', null, tr(L('Common mistake: ', 'خطأ شائع: '))), i.common_mistake) : null,
      i.similar && i.similar.length ? h('p', { class: 'small', dir: 'auto' }, h('b', null, tr(L('Similar: ', 'مشابه: '))), i.similar.join(', ')) : null)));
  },
  copy: ({ list }) => list.map((i) => `${i.expression} (${i.type}, ${i.register})\n  Meaning: ${i.meaning}${i.arabic ? '\n  Arabic: ' + i.arabic : ''}\n  Examples:\n${(i.examples || []).map((e) => '   - ' + e).join('\n')}\n  Usage: ${i.usage_note || ''}\n  Common mistake: ${i.common_mistake || ''}`).join('\n\n'),
  downloads(d) { return [textDownload(this.copy(d), 'expressions.txt')]; },
};

/* ======================= Reading Comprehension Generator ======================= */
const comprehension = {
  id: 'reading-comprehension', category: 'reading', icon: 'bookopen', ai: true,
  keywords: 'reading passage comprehension questions text story article',
  name: L('Reading Comprehension Generator', 'مولّد أسئلة الفهم القرائي'),
  desc: L('Create a leveled reading passage (or use your own) with glossary and comprehension questions.', 'أنشئ نص قراءة بمستوى محدد (أو استخدم نصك) مع معجم صغير وأسئلة فهم.'),
  action: L('Generate', 'أنشئ'), actionIcon: 'bookopen',
  fields: [
    { id: 'source', type: 'select', default: 'generate', label: L('Passage', 'النص'), options: [{ value: 'generate', label: L('Write a passage about a topic', 'اكتب نصًا عن موضوع') }, { value: 'own', label: L('Use my own passage', 'استخدم نصي الخاص') }] },
    { id: 'input', type: 'textarea', upload: true, required: true, rows: 7, label: L('Topic or passage', 'الموضوع أو النص'), placeholder: L('e.g. The history of tea  |  or paste your passage', 'مثال: تاريخ الشاي  |  أو الصق نصك') },
    { id: 'level', type: 'select', default: 'B1', label: L('Level', 'المستوى'), options: LEVELS },
    { id: 'length', type: 'select', default: '200', label: L('Passage length (generated)', 'طول النص (عند الإنشاء)'), options: [{ value: '120', label: L('~120 words', '~120 كلمة') }, { value: '200', label: L('~200 words', '~200 كلمة') }, { value: '300', label: L('~300 words', '~300 كلمة') }, { value: '400', label: L('~400 words', '~400 كلمة') }] },
    { id: 'count', type: 'select', default: '8', label: L('Number of questions', 'عدد الأسئلة'), options: ['5', '6', '8', '10', '12'].map((n) => ({ value: n, label: { en: n, ar: n } })) },
    { id: 'mix', type: 'select', default: 'mixed', label: L('Question types', 'أنواع الأسئلة'), options: [{ value: 'mixed', label: L('Mixed (MCQ, true/false, short answer)', 'متنوعة (اختيار، صح/خطأ، إجابة قصيرة)') }, { value: 'mcq', label: L('Multiple choice only', 'اختيار من متعدد فقط') }, { value: 'short', label: L('Short answer only', 'إجابة قصيرة فقط') }, { value: 'skills', label: L('Literal + inference + vocabulary', 'حرفي + استنتاجي + مفردات') }] },
  ],
  validate: (v) => (v.input.length > 14000 ? L('Passage is too long.', 'النص طويل جدًا.') : null),
  async run(v, ctx) {
    const mix = { mixed: 'a mix of "mcq" (4 options), "tf" and "short" questions', mcq: 'only "mcq" questions with 4 options each', short: 'only "short" answer questions', skills: 'questions of type "short" (literal), "inference" and "vocab" (vocabulary in context, 4 options, type "mcq")' }[v.mix];
    const passage = v.source === 'generate' ? `Write an original passage (about ${v.length} words) on the topic: "${v.input.trim()}". Level CEFR ${v.level}, engaging and classroom-appropriate, with a title.` : `Use this passage exactly as given (add a short title if it has none):\n"""\n${v.input.trim()}\n"""`;
    const prompt = `Create a reading comprehension lesson for English learners at CEFR level ${v.level}.
${passage}
Then write ${v.count} comprehension questions: ${mix}. Questions must be answerable from the passage and ordered as they appear in it.
Return JSON: {"title": "", "passage": "full passage; paragraphs separated by \\n\\n", "glossary": [{"word": "", "definition": "simple definition"}] (4-8 harder words from the passage), "questions": [{"type": "mcq"|"tf"|"short"|"inference", "question": "", "options": ["only for mcq: 4 options without letters"], "answer": "mcq: letter A-D; tf: True or False; others: model answer", "explanation": "one short sentence pointing to the passage"}]}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 4500, temperature: 0.5, explain: false });
    const qs = normalizeQuestions(r.questions);
    if (!r.passage || !qs.length) throw new Error(t('err.parse'));
    return { title: r.title || 'Reading comprehension', passage: String(r.passage), glossary: Array.isArray(r.glossary) ? r.glossary : [], sections: [{ heading: 'Questions', questions: qs }], level: v.level };
  },
  render(d) {
    return h('div', { class: 'report' },
      h('div', { class: 'chips' }, Chip(d.level, 'good'), Chip(`${wc(d.passage)} ${tr(L('words', 'كلمة'))}`), Chip(`${d.sections[0].questions.length} ${tr(L('questions', 'أسئلة'))}`)),
      h('h3', { dir: 'auto' }, d.title),
      h('div', { class: 'passage', dir: 'auto' }, d.passage.split(/\n{2,}|\n/).filter((p) => p.trim()).map((p) => h('p', null, p))),
      d.glossary.length ? section(tr(L('Glossary', 'المعجم')), h('ul', { class: 'blist' }, d.glossary.map((g) => h('li', { dir: 'auto' }, h('b', null, g.word + ': '), g.definition)))) : null,
      section(tr(L('Questions', 'الأسئلة')), QuestionList(d.sections)));
  },
  copy: (d) => exerciseText({ title: d.title, passage: d.passage, sections: d.sections }),
  downloads(d) { return exerciseDownloads({ title: d.title, passage: d.passage, glossary: d.glossary, sections: d.sections }, slugify(d.title)); },
};

export default [vocab, readingLevel, idioms, comprehension];
