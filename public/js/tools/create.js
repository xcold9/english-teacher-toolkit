// Teaching-content tools: Worksheet, Quiz, Lesson Plan, Rubric, Writing Prompts, Dialogue, Story, Report Comments,
// Word Search (local), Word Scramble (local).
import { h, Chip, Markdown, Button, Notice } from '../ui.js';
import { t, tr } from '../i18n.js';
import { makePdf, makeDocx } from '../files.js';
import { L, LEVELS, section, bulletList, textDownload } from './shared.js';
import { normalizeQuestions, QuestionList, exerciseDownloads, exerciseText, slugify } from './exercise.js';

const wc = (s) => (String(s).match(/\S+/g) || []).length;
const NUMS = (arr) => arr.map((n) => ({ value: String(n), label: { en: String(n), ar: String(n) } }));
const DIFF = [{ value: 'easy', label: L('Easy', 'سهل') }, { value: 'medium', label: L('Medium', 'متوسط') }, { value: 'hard', label: L('Hard', 'صعب') }];

/* ======================= Worksheet Generator ======================= */
const WS_TYPES = {
  grammar: L('Grammar exercises', 'تمارين القواعد'),
  vocabulary: L('Vocabulary exercises', 'تمارين المفردات'),
  reading: L('Reading comprehension', 'الفهم القرائي'),
  writing: L('Writing exercises', 'تمارين الكتابة'),
};

const worksheet = {
  id: 'worksheet-generator', category: 'create', icon: 'filetext', ai: true,
  keywords: 'worksheet exercises printable homework practice grammar vocabulary reading writing pdf',
  name: L('Worksheet Generator', 'مولّد أوراق العمل'),
  desc: L('Generate printable grammar, vocabulary, reading or writing worksheets and export them as PDF.', 'أنشئ أوراق عمل قابلة للطباعة للقواعد والمفردات والقراءة والكتابة وصدّرها بصيغة PDF.'),
  action: L('Generate worksheet', 'أنشئ ورقة العمل'), actionIcon: 'filetext', wide: true,
  fields: [
    { id: 'kind', type: 'select', default: 'grammar', label: L('Worksheet type', 'نوع ورقة العمل'), options: Object.entries(WS_TYPES).map(([value, label]) => ({ value, label })) },
    { id: 'topic', type: 'text', required: true, label: L('Topic / focus', 'الموضوع / التركيز'), placeholder: L('e.g. Present perfect vs past simple  |  Food vocabulary  |  A day at the zoo', 'مثال: المضارع التام مقابل الماضي البسيط  |  مفردات الطعام') },
    { id: 'level', type: 'select', default: 'B1', label: L('Level', 'المستوى'), options: LEVELS },
    { id: 'difficulty', type: 'select', default: 'medium', label: L('Difficulty', 'الصعوبة'), options: DIFF },
    { id: 'items', type: 'select', default: '12', label: L('Number of questions', 'عدد الأسئلة'), options: NUMS([6, 8, 10, 12, 15, 20]) },
    { id: 'age', type: 'select', default: 'teen', label: L('Learner age', 'عمر المتعلمين'), options: [{ value: 'kids', label: L('Children (7–11)', 'أطفال (7–11)') }, { value: 'teen', label: L('Teenagers', 'مراهقون') }, { value: 'adult', label: L('Adults', 'بالغون') }] },
    { id: 'key', type: 'checkbox', default: true, label: L('Include answer key', 'أضف مفتاح الإجابات') },
  ],
  async run(v, ctx) {
    const plan = {
      grammar: 'Create 3 to 4 sections with varied grammar exercises on the focus: e.g. "fill" (gap-fill; the blank is written as ______ inside the sentence, put the correct word in "answer"), "mcq" (4 options), error correction as "short" (answer = corrected sentence), sentence transformation as "short".',
      vocabulary: 'Create 3 to 4 sections: a matching-style section expressed as "mcq" definitions, "fill" with a word bank (provide "wordBank"), a context section, and a "short" section where learners write a sentence with a given word.',
      reading: 'First write a short original passage (120-250 words) fitting the level and put it in "passage". Then create 2 sections of questions about it: "mcq"/"tf" and "short". Questions must be answerable from the passage.',
      writing: 'Create 3 sections of writing exercises: sentence building/combining ("short" with a model answer), a guided paragraph task ("essay" with a model answer and scaffolding in the question), and a creative or functional writing task ("essay"). Include useful phrases in the instructions.',
    }[v.kind];
    const prompt = `Create a classroom worksheet for ${v.age === 'kids' ? 'children aged 7-11' : v.age === 'adult' ? 'adult learners' : 'teenage learners'}. Type: ${WS_TYPES[v.kind].en}. Topic: ${v.topic}. CEFR level ${v.level}. Difficulty ${v.difficulty}. Total of exactly ${v.items} questions across all sections.
${plan}
Return JSON: {"title": "", "instructions": "one-sentence overall instructions for students", "passage": "" (only for reading), "sections": [{"heading": "", "instructions": "", "wordBank": ["optional words"], "questions": [{"type": "mcq"|"tf"|"fill"|"short"|"essay", "question": "", "options": ["mcq only, no letters"], "answer": "mcq: letter A-D; tf: True/False; otherwise the correct answer", "explanation": "very short"}]}]}
All content in English, accurate, with unambiguous answers.`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 5000, temperature: 0.5, explain: false });
    const sections = (r.sections || []).map((s) => ({ heading: s.heading || '', instructions: s.instructions || '', wordBank: Array.isArray(s.wordBank) ? s.wordBank : [], questions: normalizeQuestions(s.questions) })).filter((s) => s.questions.length);
    if (!sections.length) throw new Error(t('err.parse'));
    return { title: r.title || v.topic, instructions: r.instructions || '', passage: r.passage || '', sections, level: v.level, includeKey: v.key, subtitle: `${WS_TYPES[v.kind].en} · CEFR ${v.level}` };
  },
  render(d) {
    const total = d.sections.reduce((a, s) => a + s.questions.length, 0);
    return h('div', { class: 'report worksheet-preview' },
      h('div', { class: 'chips' }, Chip(d.level, 'good'), Chip(`${total} ${tr(L('questions', 'سؤالًا'))}`)),
      h('h3', { dir: 'auto' }, d.title), d.instructions ? h('p', { dir: 'auto' }, d.instructions) : null,
      d.passage ? h('div', { class: 'passage', dir: 'auto' }, String(d.passage).split(/\n+/).filter(Boolean).map((p) => h('p', null, p))) : null,
      QuestionList(d.sections));
  },
  copy: (d) => exerciseText(d),
  downloads(d) {
    const list = exerciseDownloads({ title: d.title, subtitle: d.subtitle, instructions: d.instructions, passage: d.passage, sections: d.sections }, slugify(d.title));
    return d.includeKey ? list : list.filter((x) => !/answer-key/.test(x.filename));
  },
};

/* ======================= Quiz Generator ======================= */
const quiz = {
  id: 'quiz-generator', category: 'create', icon: 'help', ai: true,
  keywords: 'quiz test exam multiple choice true false fill in the blank questions answer key assessment',
  name: L('Quiz Generator', 'مولّد الاختبارات'),
  desc: L('Create multiple-choice, true/false and fill-in-the-blank quizzes with an answer key.', 'أنشئ اختبارات اختيار من متعدد وصح/خطأ وإكمال الفراغات مع مفتاح الإجابات.'),
  action: L('Generate quiz', 'أنشئ الاختبار'), actionIcon: 'help', wide: true,
  fields: [
    { id: 'topic', type: 'textarea', required: true, rows: 5, upload: true, label: L('Topic or source text', 'الموضوع أو النص المصدر'), placeholder: L('e.g. Modal verbs of obligation  |  or paste a text to base the quiz on', 'مثال: الأفعال الناقصة للإلزام  |  أو الصق نصًا لبناء الاختبار عليه') },
    { id: 'level', type: 'select', default: 'B1', label: L('Level', 'المستوى'), options: LEVELS },
    { id: 'mcq', type: 'select', default: '5', label: L('Multiple-choice questions', 'أسئلة الاختيار من متعدد'), options: NUMS([0, 3, 5, 8, 10]) },
    { id: 'tf', type: 'select', default: '5', label: L('True / false questions', 'أسئلة صح / خطأ'), options: NUMS([0, 3, 5, 8, 10]) },
    { id: 'fill', type: 'select', default: '5', label: L('Fill-in-the-blank', 'أسئلة إكمال الفراغ'), options: NUMS([0, 3, 5, 8, 10]) },
    { id: 'difficulty', type: 'select', default: 'medium', label: L('Difficulty', 'الصعوبة'), options: DIFF },
    { id: 'explain', type: 'checkbox', default: true, label: L('Add short explanations to the answers', 'أضف شرحًا قصيرًا للإجابات') },
  ],
  validate: (v) => (Number(v.mcq) + Number(v.tf) + Number(v.fill) === 0 ? L('Choose at least one question type.', 'اختر نوعًا واحدًا على الأقل من الأسئلة.') : v.topic.length > 12000 ? L('Source text is too long.', 'النص المصدر طويل جدًا.') : null),
  async run(v, ctx) {
    const prompt = `Create an English quiz at CEFR level ${v.level}, difficulty ${v.difficulty}, based on: "${v.topic.trim()}".
Exact counts: ${v.mcq} multiple-choice ("mcq", 4 options, exactly one correct, plausible distractors), ${v.tf} true/false ("tf"), ${v.fill} fill-in-the-blank ("fill": a sentence with ______ where the missing word/phrase goes; "answer" is the missing text; avoid answers that have several valid forms).
Return JSON: {"title": "", "sections": [{"heading": "Multiple choice"|"True or False"|"Fill in the blanks", "instructions": "", "questions": [{"type": "mcq"|"tf"|"fill", "question": "", "options": [], "answer": "mcq: letter A-D; tf: True or False; fill: the missing text", "explanation": ${v.explain ? '"one short sentence"' : '""'}}]}]}
Omit sections whose count is 0. Vary the correct letters. Questions must be factually and grammatically correct.`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 5000, temperature: 0.5, explain: false });
    const sections = (r.sections || []).map((s) => ({ heading: s.heading || '', instructions: s.instructions || '', wordBank: [], questions: normalizeQuestions(s.questions) })).filter((s) => s.questions.length);
    if (!sections.length) throw new Error(t('err.parse'));
    return { title: r.title || 'Quiz', sections, level: v.level, subtitle: `CEFR ${v.level}` };
  },
  render(d) {
    const total = d.sections.reduce((a, s) => a + s.questions.length, 0);
    return h('div', { class: 'report' }, h('div', { class: 'chips' }, Chip(d.level, 'good'), Chip(`${total} ${tr(L('questions', 'سؤالًا'))}`)), h('h3', { dir: 'auto' }, d.title), QuestionList(d.sections));
  },
  copy: (d) => exerciseText(d),
  downloads(d) { return exerciseDownloads({ title: d.title, subtitle: d.subtitle, sections: d.sections }, slugify(d.title)); },
};

/* ======================= Lesson Plan ======================= */
const lessonPlan = {
  id: 'lesson-plan-generator', category: 'create', icon: 'calendar', ai: true,
  keywords: 'lesson plan objectives activities warm up procedure timing esl efl',
  name: L('Lesson Plan Generator', 'مولّد خطط الدروس'),
  desc: L('Build a timed lesson plan with objectives, activities, materials and assessment.', 'أنشئ خطة درس مؤقتة بالأهداف والأنشطة والمواد والتقييم.'),
  action: L('Create lesson plan', 'أنشئ خطة الدرس'), actionIcon: 'calendar',
  fields: [
    { id: 'topic', type: 'text', required: true, label: L('Lesson topic / language focus', 'موضوع الدرس / التركيز اللغوي'), placeholder: L('e.g. Giving directions', 'مثال: إعطاء الاتجاهات') },
    { id: 'level', type: 'select', default: 'A2', label: L('Level', 'المستوى'), options: LEVELS },
    { id: 'minutes', type: 'select', default: '45', label: L('Lesson length', 'مدة الدرس'), options: [{ value: '30', label: L('30 min', '30 دقيقة') }, { value: '45', label: L('45 min', '45 دقيقة') }, { value: '60', label: L('60 min', '60 دقيقة') }, { value: '90', label: L('90 min', '90 دقيقة') }] },
    { id: 'size', type: 'select', default: 'medium', label: L('Class size', 'حجم الصف'), options: [{ value: 'small', label: L('Small (under 10)', 'صغير (أقل من 10)') }, { value: 'medium', label: L('Medium (10–25)', 'متوسط (10–25)') }, { value: 'large', label: L('Large (25+)', 'كبير (25+)') }] },
    { id: 'skills', type: 'select', default: 'integrated', label: L('Main skill', 'المهارة الرئيسية'), options: [{ value: 'integrated', label: L('Integrated skills', 'مهارات متكاملة') }, { value: 'speaking', label: L('Speaking', 'المحادثة') }, { value: 'listening', label: L('Listening', 'الاستماع') }, { value: 'reading', label: L('Reading', 'القراءة') }, { value: 'writing', label: L('Writing', 'الكتابة') }, { value: 'grammar', label: L('Grammar', 'القواعد') }, { value: 'vocabulary', label: L('Vocabulary', 'المفردات') }] },
    { id: 'resources', type: 'select', default: 'basic', label: L('Available resources', 'الموارد المتاحة'), options: [{ value: 'basic', label: L('Board and paper only', 'سبورة وورق فقط') }, { value: 'tech', label: L('Projector / internet', 'جهاز عرض / إنترنت') }, { value: 'devices', label: L('Student devices', 'أجهزة للطلاب') }] },
  ],
  async run(v, ctx) {
    const prompt = `Write a practical English lesson plan. Topic: ${v.topic}. CEFR ${v.level}. Duration ${v.minutes} minutes (stage timings MUST add up to exactly ${v.minutes}). Class size: ${v.size}. Main skill: ${v.skills}. Resources: ${v.resources}.
Return JSON: {"title": "", "objectives": ["SMART objectives starting 'By the end of the lesson students will be able to…'"], "materials": [""], "anticipated_problems": [{"problem": "", "solution": ""}], "stages": [{"name": "Warm-up|Lead-in|Presentation|Controlled practice|Freer practice|Production|Wrap-up…", "minutes": number, "interaction": "T-S|S-S|pairs|groups|individual", "procedure": "step-by-step what teacher and students do", "purpose": ""}], "assessment": "how to check learning", "homework": "", "extension": "optional extension for fast finishers"}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 4500, temperature: 0.5, explain: false });
    if (!Array.isArray(r.stages) || !r.stages.length) throw new Error(t('err.parse'));
    return r;
  },
  render(r) {
    const total = r.stages.reduce((a, s) => a + (Number(s.minutes) || 0), 0);
    return h('div', { class: 'report' },
      h('h3', { dir: 'auto' }, r.title), h('div', { class: 'chips' }, Chip(`${total} ${tr(L('min', 'د'))}`, 'good')),
      section(tr(L('Objectives', 'الأهداف')), bulletList(r.objectives)),
      section(tr(L('Materials', 'المواد')), bulletList(r.materials)),
      section(tr(L('Procedure', 'الإجراءات')), h('div', { class: 'timeline' }, r.stages.map((s) => h('article', { class: 'tl-item' },
        h('div', { class: 'tl-time' }, h('b', null, s.minutes), h('span', null, tr(L('min', 'د')))),
        h('div', null, h('h5', { dir: 'auto' }, s.name, s.interaction ? h('small', null, ' · ' + s.interaction) : null), h('p', { dir: 'auto' }, s.procedure), s.purpose ? h('p', { class: 'muted small', dir: 'auto' }, s.purpose) : null))))),
      Array.isArray(r.anticipated_problems) && r.anticipated_problems.length ? section(tr(L('Anticipated problems', 'المشكلات المتوقعة')), h('ul', { class: 'blist' }, r.anticipated_problems.map((p) => h('li', { dir: 'auto' }, h('b', null, p.problem + ' → '), p.solution)))) : null,
      r.assessment ? section(tr(L('Assessment', 'التقييم')), Markdown(r.assessment)) : null,
      r.homework ? section(tr(L('Homework', 'الواجب')), Markdown(r.homework)) : null,
      r.extension ? section(tr(L('Extension', 'نشاط إضافي')), Markdown(r.extension)) : null);
  },
  copy: (r) => `${r.title}\n\nOBJECTIVES\n${(r.objectives || []).map((o) => '- ' + o).join('\n')}\n\nMATERIALS\n${(r.materials || []).map((o) => '- ' + o).join('\n')}\n\nPROCEDURE\n${r.stages.map((s, i) => `${i + 1}. ${s.name} (${s.minutes} min, ${s.interaction || ''})\n   ${s.procedure}\n   Purpose: ${s.purpose || ''}`).join('\n')}\n\nANTICIPATED PROBLEMS\n${(r.anticipated_problems || []).map((p) => `- ${p.problem} -> ${p.solution}`).join('\n')}\n\nASSESSMENT\n${r.assessment || ''}\n\nHOMEWORK\n${r.homework || ''}\n\nEXTENSION\n${r.extension || ''}`,
  downloads(r) {
    const text = this.copy(r);
    return [textDownload(text, slugify(r.title) + '.txt'), { label: L('Word (.docx)', 'Word (.docx)'), filename: slugify(r.title) + '.docx', blob: () => makeDocx([{ t: 'h1', text: r.title }, ...text.split('\n').filter((l) => l.trim()).map((l) => (/^[A-Z ]{5,}$/.test(l) ? { t: 'h2', text: l } : { t: 'p', text: l }))]) }];
  },
};

/* ======================= Rubric Generator ======================= */
const rubric = {
  id: 'rubric-generator', category: 'create', icon: 'table', ai: true,
  keywords: 'rubric grading criteria assessment marking scheme speaking writing project',
  name: L('Rubric Generator', 'مولّد معايير التقييم'),
  desc: L('Create a clear grading rubric for writing, speaking or projects.', 'أنشئ جدول معايير تقييم واضحًا للكتابة أو المحادثة أو المشاريع.'),
  action: L('Create rubric', 'أنشئ المعيار'), actionIcon: 'table', wide: true,
  fields: [
    { id: 'task', type: 'text', required: true, label: L('Task being assessed', 'المهمة المراد تقييمها'), placeholder: L('e.g. 150-word opinion essay  |  3-minute presentation', 'مثال: مقال رأي من 150 كلمة  |  عرض تقديمي من 3 دقائق') },
    { id: 'level', type: 'select', default: 'B1', label: L('Level', 'المستوى'), options: LEVELS },
    { id: 'levels', type: 'select', default: '4', label: L('Performance levels', 'مستويات الأداء'), options: NUMS([3, 4, 5]) },
    { id: 'criteria', type: 'select', default: '5', label: L('Criteria', 'عدد المعايير'), options: NUMS([3, 4, 5, 6]) },
    { id: 'points', type: 'select', default: 'points', label: L('Scoring', 'التقدير'), options: [{ value: 'points', label: L('Points per level', 'درجات لكل مستوى') }, { value: 'labels', label: L('Labels only', 'مسميات فقط') }] },
  ],
  async run(v, ctx) {
    const prompt = `Create an analytic rubric for this English task: "${v.task}" (CEFR ${v.level}). ${v.criteria} criteria × ${v.levels} performance levels ordered from highest to lowest. ${v.points === 'points' ? 'Give points for each level (highest level = max points).' : 'Do not use numeric points.'} Descriptors must be observable, concise and parallel across levels.
Return JSON: {"title": "", "levels": [{"name": "Excellent", "points": number or null}], "criteria": [{"name": "", "weight": "optional e.g. 20%", "descriptors": ["one descriptor per level, same order as levels"]}], "total_points": number or null}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 3500, temperature: 0.3, explain: false });
    if (!Array.isArray(r.levels) || !Array.isArray(r.criteria) || !r.criteria.length) throw new Error(t('err.parse'));
    return r;
  },
  render(r) {
    return h('div', { class: 'report' }, h('h3', { dir: 'auto' }, r.title), h('div', { class: 'table-wrap' }, h('table', { class: 'rubric' },
      h('thead', null, h('tr', null, h('th', null, tr(L('Criteria', 'المعيار'))), r.levels.map((l) => h('th', { dir: 'auto' }, l.name, l.points != null ? h('small', null, ` (${l.points})`) : null)))),
      h('tbody', null, r.criteria.map((c) => h('tr', null, h('th', { dir: 'auto' }, c.name, c.weight ? h('small', null, ' ' + c.weight) : null), r.levels.map((_, i) => h('td', { dir: 'auto' }, (c.descriptors || [])[i] || ''))))))),
      r.total_points != null ? h('p', { class: 'muted' }, `${tr(L('Total points', 'مجموع الدرجات'))}: ${r.total_points}`) : null);
  },
  copy: (r) => `${r.title}\n\n| Criteria | ${r.levels.map((l) => l.name + (l.points != null ? ` (${l.points})` : '')).join(' | ')} |\n|${'---|'.repeat(r.levels.length + 1)}\n${r.criteria.map((c) => `| ${c.name}${c.weight ? ' ' + c.weight : ''} | ${r.levels.map((_, i) => (c.descriptors || [])[i] || '').join(' | ')} |`).join('\n')}`,
  downloads(r) {
    return [textDownload(this.copy(r), slugify(r.title) + '.txt'), { label: L('CSV (Excel)', 'CSV (Excel)'), filename: slugify(r.title) + '.csv', blob: () => new Blob(['﻿' + [['Criteria', ...r.levels.map((l) => l.name + (l.points != null ? ` (${l.points})` : ''))], ...r.criteria.map((c) => [c.name, ...r.levels.map((_, i) => (c.descriptors || [])[i] || '')])].map((row) => row.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }) }];
  },
};

/* ======================= Writing Prompts ======================= */
const prompts = {
  id: 'writing-prompts', category: 'create', icon: 'pen', ai: true,
  keywords: 'writing prompts topics ideas journal essay creative speaking starters',
  name: L('Writing Prompt Generator', 'مولّد موضوعات الكتابة'),
  desc: L('Get fresh writing and speaking prompts by genre, level and theme.', 'احصل على موضوعات كتابة ومحادثة جديدة حسب النوع والمستوى والمحور.'),
  action: L('Generate prompts', 'أنشئ الموضوعات'), actionIcon: 'pen',
  fields: [
    { id: 'theme', type: 'text', label: L('Theme (optional)', 'المحور (اختياري)'), placeholder: L('e.g. technology, friendship, environment', 'مثال: التكنولوجيا، الصداقة، البيئة') },
    { id: 'genre', type: 'select', default: 'mixed', label: L('Genre', 'النوع'), options: [{ value: 'mixed', label: L('Mixed', 'متنوع') }, { value: 'narrative', label: L('Narrative / story', 'سردي / قصة') }, { value: 'opinion', label: L('Opinion / argumentative', 'رأي / جدلي') }, { value: 'descriptive', label: L('Descriptive', 'وصفي') }, { value: 'letter', label: L('Letters & emails', 'رسائل وبريد') }, { value: 'journal', label: L('Journal / reflection', 'يوميات / تأمل') }, { value: 'speaking', label: L('Speaking prompts', 'موضوعات محادثة') }] },
    { id: 'level', type: 'select', default: 'B1', label: L('Level', 'المستوى'), options: LEVELS },
    { id: 'count', type: 'select', default: '8', label: L('How many', 'العدد'), options: NUMS([5, 8, 10, 15]) },
    { id: 'scaffold', type: 'checkbox', default: true, label: L('Add sentence starters and useful vocabulary', 'أضف بدايات جمل ومفردات مفيدة') },
  ],
  async run(v, ctx) {
    const prompt = `Generate ${v.count} original, engaging writing prompts for English learners at CEFR level ${v.level}. Genre: ${v.genre}. ${v.theme ? 'Theme: ' + v.theme + '.' : 'Vary the themes.'} Use age-neutral, classroom-appropriate topics. Suggest a target length suitable for the level.
Return JSON: {"prompts": [{"prompt": "", "genre": "", "length": "e.g. 80-100 words", ${v.scaffold ? '"starters": ["2 sentence starters"], "vocabulary": ["4-6 useful words/phrases"],' : ''} "tip": "one short tip for the writer"}]}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 3500, temperature: 0.9, explain: false });
    const list = (r.prompts || []).filter((p) => p && p.prompt);
    if (!list.length) throw new Error(t('err.parse'));
    return { list };
  },
  render({ list }) {
    return h('div', { class: 'report' }, list.map((p, i) => h('article', { class: 'vcard' },
      h('div', { class: 'vtop' }, h('span', { class: 'issue-n' }, i + 1), p.genre ? Chip(p.genre) : null, p.length ? Chip(p.length, 'info') : null),
      h('p', { class: 'vdef', dir: 'auto' }, p.prompt),
      p.starters && p.starters.length ? h('p', { class: 'small', dir: 'auto' }, h('b', null, tr(L('Starters: ', 'بدايات: '))), p.starters.join('  ·  ')) : null,
      p.vocabulary && p.vocabulary.length ? h('p', { class: 'small', dir: 'auto' }, h('b', null, tr(L('Useful words: ', 'كلمات مفيدة: '))), p.vocabulary.join(', ')) : null,
      p.tip ? h('p', { class: 'small muted', dir: 'auto' }, p.tip) : null)));
  },
  copy: ({ list }) => list.map((p, i) => `${i + 1}. ${p.prompt} [${p.genre || ''}, ${p.length || ''}]${p.starters ? '\n   Starters: ' + p.starters.join(' / ') : ''}${p.vocabulary ? '\n   Vocabulary: ' + p.vocabulary.join(', ') : ''}${p.tip ? '\n   Tip: ' + p.tip : ''}`).join('\n\n'),
  downloads(d) { return [textDownload(this.copy(d), 'writing-prompts.txt')]; },
};

/* ======================= Dialogue Generator ======================= */
const dialogue = {
  id: 'dialogue-generator', category: 'create', icon: 'chat', ai: true,
  keywords: 'dialogue conversation role play speaking script listening',
  name: L('Dialogue Generator', 'مولّد الحوارات'),
  desc: L('Create realistic leveled dialogues for role-play, listening and speaking practice.', 'أنشئ حوارات واقعية بمستوى محدد للتمثيل والاستماع والمحادثة.'),
  action: L('Write dialogue', 'اكتب الحوار'), actionIcon: 'chat',
  fields: [
    { id: 'situation', type: 'text', required: true, label: L('Situation', 'الموقف'), placeholder: L('e.g. Ordering food at a restaurant', 'مثال: طلب الطعام في مطعم') },
    { id: 'level', type: 'select', default: 'A2', label: L('Level', 'المستوى'), options: LEVELS },
    { id: 'turns', type: 'select', default: '10', label: L('Lines in the dialogue', 'عدد الأسطر'), options: NUMS([6, 8, 10, 14, 20]) },
    { id: 'speakers', type: 'select', default: '2', label: L('Speakers', 'المتحدثون'), options: NUMS([2, 3, 4]) },
    { id: 'register', type: 'select', default: 'neutral', label: L('Register', 'مستوى الرسمية'), options: [{ value: 'neutral', label: L('Neutral', 'محايد') }, { value: 'informal', label: L('Informal / friends', 'غير رسمي / أصدقاء') }, { value: 'formal', label: L('Formal / professional', 'رسمي / مهني') }] },
    { id: 'extras', type: 'checkbox', default: true, label: L('Add key phrases and comprehension questions', 'أضف عبارات رئيسية وأسئلة فهم') },
  ],
  async run(v, ctx) {
    const prompt = `Write a natural dialogue for English learners (CEFR ${v.level}). Situation: ${v.situation}. ${v.speakers} speakers, about ${v.turns} lines total, ${v.register} register. Use realistic, useful language, not textbook-stiff.
Return JSON: {"title": "", "speakers": ["names"], "lines": [{"speaker": "", "text": ""}], "key_phrases": [{"phrase": "", "meaning": "simple explanation"}], "questions": [{"question": "", "answer": ""}]}${v.extras ? ' Give 4-6 key phrases and 4 comprehension questions.' : ' Leave key_phrases and questions as empty arrays.'}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 3000, temperature: 0.8, explain: false });
    if (!Array.isArray(r.lines) || !r.lines.length) throw new Error(t('err.parse'));
    return r;
  },
  render(r) {
    return h('div', { class: 'report' }, h('h3', { dir: 'auto' }, r.title),
      h('div', { class: 'dialogue' }, r.lines.map((l) => h('p', { dir: 'auto' }, h('b', null, l.speaker + ': '), l.text))),
      r.key_phrases && r.key_phrases.length ? section(tr(L('Key phrases', 'عبارات رئيسية')), h('ul', { class: 'blist' }, r.key_phrases.map((k) => h('li', { dir: 'auto' }, h('b', null, k.phrase + ': '), k.meaning)))) : null,
      r.questions && r.questions.length ? section(tr(L('Comprehension questions', 'أسئلة الفهم')), QuestionList([{ questions: normalizeQuestions(r.questions.map((q) => ({ type: 'short', question: q.question, answer: q.answer }))) }])) : null);
  },
  copy: (r) => `${r.title}\n\n${r.lines.map((l) => `${l.speaker}: ${l.text}`).join('\n')}\n\nKEY PHRASES\n${(r.key_phrases || []).map((k) => `- ${k.phrase}: ${k.meaning}`).join('\n')}\n\nQUESTIONS\n${(r.questions || []).map((q, i) => `${i + 1}. ${q.question}\n   Answer: ${q.answer}`).join('\n')}`,
  downloads(d) { return [textDownload(this.copy(d), 'dialogue.txt')]; },
};

/* ======================= Story Generator ======================= */
const story = {
  id: 'story-generator', category: 'create', icon: 'layers', ai: true,
  keywords: 'story short story reader graded reader narrative fiction characters',
  name: L('Graded Story Generator', 'مولّد القصص المتدرجة'),
  desc: L('Write a short story at the right reading level, with vocabulary support and questions.', 'اكتب قصة قصيرة بمستوى القراءة المناسب مع دعم للمفردات وأسئلة.'),
  action: L('Write story', 'اكتب القصة'), actionIcon: 'layers',
  fields: [
    { id: 'idea', type: 'text', required: true, label: L('Story idea', 'فكرة القصة'), placeholder: L('e.g. A lost dog finds a new home', 'مثال: كلب ضائع يجد منزلًا جديدًا') },
    { id: 'level', type: 'select', default: 'A2', label: L('Level', 'المستوى'), options: LEVELS },
    { id: 'length', type: 'select', default: '200', label: L('Length', 'الطول'), options: [{ value: '100', label: L('~100 words', '~100 كلمة') }, { value: '200', label: L('~200 words', '~200 كلمة') }, { value: '350', label: L('~350 words', '~350 كلمة') }, { value: '500', label: L('~500 words', '~500 كلمة') }] },
    { id: 'genre', type: 'select', default: 'any', label: L('Genre', 'النوع'), options: [{ value: 'any', label: L('Any', 'أي نوع') }, { value: 'adventure', label: L('Adventure', 'مغامرة') }, { value: 'mystery', label: L('Mystery', 'غموض') }, { value: 'funny', label: L('Funny', 'كوميدي') }, { value: 'fantasy', label: L('Fantasy', 'خيال') }, { value: 'realistic', label: L('Everyday life', 'حياة يومية') }] },
    { id: 'target', type: 'text', label: L('Target words to include (optional)', 'كلمات مستهدفة لتضمينها (اختياري)'), placeholder: L('e.g. journey, brave, suddenly', 'مثال: journey, brave, suddenly') },
  ],
  async run(v, ctx) {
    const prompt = `Write an original short story for English learners at CEFR level ${v.level}: about ${v.length} words, genre ${v.genre}, idea: "${v.idea}". Use vocabulary and grammar suited to the level, a clear beginning-middle-end, and a satisfying ending. ${v.target ? 'Naturally include these target words: ' + v.target + '.' : ''} Content must be suitable for school.
Return JSON: {"title": "", "story": "paragraphs separated by \\n\\n", "glossary": [{"word": "", "definition": ""}] (4-8 words), "questions": [{"type": "short"|"mcq"|"tf", "question": "", "options": [], "answer": "", "explanation": ""}] (5 comprehension questions)}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 4000, temperature: 0.9, explain: false });
    if (!r.story) throw new Error(t('err.parse'));
    const qs = normalizeQuestions(r.questions);
    return { title: r.title || 'Story', story: r.story, glossary: r.glossary || [], sections: [{ heading: 'Questions', questions: qs }] };
  },
  render(r) {
    return h('div', { class: 'report' }, h('h3', { dir: 'auto' }, r.title), h('div', { class: 'chips' }, Chip(`${wc(r.story)} ${tr(L('words', 'كلمة'))}`, 'good')),
      h('div', { class: 'passage', dir: 'auto' }, r.story.split(/\n+/).filter(Boolean).map((p) => h('p', null, p))),
      r.glossary.length ? section(tr(L('Glossary', 'المعجم')), h('ul', { class: 'blist' }, r.glossary.map((g) => h('li', { dir: 'auto' }, h('b', null, g.word + ': '), g.definition)))) : null,
      r.sections[0].questions.length ? section(tr(L('Questions', 'الأسئلة')), QuestionList(r.sections)) : null);
  },
  copy: (r) => exerciseText({ title: r.title, passage: r.story, sections: r.sections }),
  downloads(r) { return exerciseDownloads({ title: r.title, passage: r.story, glossary: r.glossary, sections: r.sections }, slugify(r.title)); },
};

/* ======================= Report Card Comments ======================= */
const comments = {
  id: 'report-comments', category: 'create', icon: 'mail', ai: true,
  keywords: 'report card comments feedback parents student progress remarks',
  name: L('Report Comment Writer', 'كاتب تعليقات التقارير'),
  desc: L('Turn a few notes into polished, personal report-card comments for each student.', 'حوّل بضع ملاحظات إلى تعليقات تقارير مصقولة وشخصية لكل طالب.'),
  action: L('Write comments', 'اكتب التعليقات'), actionIcon: 'mail', wide: true,
  fields: [
    { id: 'notes', type: 'textarea', required: true, rows: 9, label: L('Student notes (one student per line)', 'ملاحظات الطلاب (طالب في كل سطر)'), placeholder: L('Sara: strong speaker, forgets homework, spelling needs work\nOmar: quiet but improving, great reading', 'Sara: strong speaker, forgets homework, spelling needs work\nOmar: quiet but improving, great reading'), help: L('Use first names only', 'استخدم الأسماء الأولى فقط') },
    { id: 'tone', type: 'select', default: 'warm', label: L('Tone', 'النبرة'), options: [{ value: 'warm', label: L('Warm & encouraging', 'دافئة ومشجعة') }, { value: 'professional', label: L('Professional & balanced', 'مهنية ومتوازنة') }, { value: 'direct', label: L('Direct & concise', 'مباشرة وموجزة') }] },
    { id: 'length', type: 'select', default: 'medium', label: L('Length per comment', 'طول كل تعليق'), options: [{ value: 'short', label: L('1–2 sentences', 'جملة أو جملتان') }, { value: 'medium', label: L('3–4 sentences', '3–4 جمل') }, { value: 'long', label: L('5–6 sentences', '5–6 جمل') }] },
    { id: 'goal', type: 'checkbox', default: true, label: L('End with one next-step goal', 'اختم بهدف واحد للخطوة القادمة') },
  ],
  validate: (v) => (v.notes.split('\n').filter((l) => l.trim()).length > 40 ? L('Please enter up to 40 students at a time.', 'يرجى إدخال 40 طالبًا كحد أقصى في كل مرة.') : null),
  async run(v, ctx) {
    const prompt = `Write English-subject report card comments. Tone: ${v.tone}. Length: ${v.length === 'short' ? '1-2' : v.length === 'long' ? '5-6' : '3-4'} sentences each. ${v.goal ? 'End each with one specific next-step goal.' : ''} Use only the facts in the teacher's notes; do not invent grades, incidents or behaviour. Refer to each student by first name; avoid clichés and repetition across comments; frame weaknesses constructively.
Return JSON: {"comments": [{"student": "", "comment": ""}]} in the same order as the notes.

NOTES:
${v.notes.trim()}`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 5000, temperature: 0.7, explain: false });
    const list = (r.comments || []).filter((c) => c && c.comment);
    if (!list.length) throw new Error(t('err.parse'));
    return { list };
  },
  render({ list }) {
    return h('div', { class: 'report' }, list.map((c) => h('article', { class: 'vcard' }, h('b', { dir: 'auto' }, c.student), h('p', { dir: 'auto' }, c.comment))));
  },
  copy: ({ list }) => list.map((c) => `${c.student}: ${c.comment}`).join('\n\n'),
  downloads(d) { return [textDownload(this.copy(d), 'report-comments.txt')]; },
};

/* ======================= Word Search (local) ======================= */
function buildWordSearch(wordsIn, size, diagonals, backwards, seed) {
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const dirs = [[0, 1], [1, 0]];
  if (diagonals) dirs.push([1, 1], [-1, 1]);
  const all = dirs.slice();
  if (backwards) dirs.forEach(([a, b]) => all.push([-a, -b]));
  const grid = Array.from({ length: size }, () => Array(size).fill(''));
  const placed = [], failed = [];
  const sorted = wordsIn.slice().sort((a, b) => b.length - a.length);
  for (const word of sorted) {
    let ok = false;
    for (let attempt = 0; attempt < 400 && !ok; attempt++) {
      const [dr, dc] = all[Math.floor(rnd() * all.length)];
      const r0 = Math.floor(rnd() * size), c0 = Math.floor(rnd() * size);
      const r1 = r0 + dr * (word.length - 1), c1 = c0 + dc * (word.length - 1);
      if (r1 < 0 || r1 >= size || c1 < 0 || c1 >= size) continue;
      let fits = true;
      for (let i = 0; i < word.length; i++) { const ch = grid[r0 + dr * i][c0 + dc * i]; if (ch && ch !== word[i]) { fits = false; break; } }
      if (!fits) continue;
      for (let i = 0; i < word.length; i++) grid[r0 + dr * i][c0 + dc * i] = word[i];
      placed.push({ word, r: r0, c: c0, dr, dc }); ok = true;
    }
    if (!ok) failed.push(word);
  }
  const solution = grid.map((row) => row.map((c) => !!c));
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (!grid[r][c]) grid[r][c] = A[Math.floor(rnd() * 26)];
  return { grid, placed, failed, solution };
}

const wordSearch = {
  id: 'word-search-maker', category: 'create', icon: 'wordgrid', ai: false,
  keywords: 'word search puzzle game vocabulary printable find words grid',
  name: L('Word Search Maker', 'صانع بحث الكلمات'),
  desc: L('Turn your vocabulary list into a printable word-search puzzle with an answer key.', 'حوّل قائمة مفرداتك إلى لغز بحث كلمات قابل للطباعة مع مفتاح الحل.'),
  action: L('Make puzzle', 'أنشئ اللغز'), actionIcon: 'wordgrid', saveable: true,
  fields: [
    { id: 'words', type: 'textarea', required: true, rows: 7, label: L('Words (one per line or comma-separated)', 'الكلمات (واحدة في كل سطر أو مفصولة بفواصل)'), placeholder: L('apple\nbanana\ncherry', 'apple\nbanana\ncherry') },
    { id: 'title', type: 'text', default: 'Word Search', label: L('Puzzle title', 'عنوان اللغز') },
    { id: 'size', type: 'select', default: '15', label: L('Grid size', 'حجم الشبكة'), options: NUMS([10, 12, 15, 18, 20]) },
    { id: 'diag', type: 'checkbox', default: true, label: L('Allow diagonal words', 'السماح بالكلمات القطرية') },
    { id: 'back', type: 'checkbox', default: false, label: L('Allow backwards words (harder)', 'السماح بالكلمات المعكوسة (أصعب)') },
  ],
  validate(v) {
    const ws = v.words.split(/[\n,;]+/).map((w) => w.trim()).filter(Boolean);
    if (ws.length < 3) return L('Enter at least 3 words.', 'أدخل 3 كلمات على الأقل.');
    if (ws.some((w) => !/^[A-Za-z][A-Za-z '-]*$/.test(w))) return L('Use English letters only (A–Z).', 'استخدم الأحرف الإنجليزية فقط (A–Z).');
    const size = Number(v.size);
    const long = ws.find((w) => w.replace(/[^A-Za-z]/g, '').length > size);
    return long ? L(`"${long}" is longer than the grid. Increase the grid size.`, `الكلمة "${long}" أطول من الشبكة. زد حجم الشبكة.`) : null;
  },
  async run(v) {
    const original = v.words.split(/[\n,;]+/).map((w) => w.trim()).filter(Boolean);
    const clean = [...new Set(original.map((w) => w.toUpperCase().replace(/[^A-Z]/g, '')))].filter(Boolean);
    const res = buildWordSearch(clean, Number(v.size), v.diag, v.back, (Date.now() & 0xffff) + 7);
    return { ...res, title: v.title || 'Word Search', size: Number(v.size), list: original };
  },
  render(d) {
    const mk = (showSol) => h('div', { class: 'ws-grid-puz', style: { '--n': d.size } }, d.grid.flatMap((row, r) => row.map((ch, c) => h('span', { class: showSol && d.solution[r][c] ? 'sol' : '' }, ch))));
    let sol = false; const host = h('div'); const draw = () => { host.replaceChildren(mk(sol)); };
    draw();
    return h('div', { class: 'report puzzle' }, h('h3', null, d.title), host,
      Button({ label: tr(L('Toggle solution', 'إظهار / إخفاء الحل')), icon: 'eye', size: 'sm', onClick: () => { sol = !sol; draw(); } }),
      section(tr(L('Find these words', 'ابحث عن هذه الكلمات')), h('div', { class: 'chips' }, d.placed.map((p) => Chip(p.word.toLowerCase())))),
      d.failed.length ? Notice('warn', tr(L(`Could not fit: ${d.failed.join(', ')}. Increase the grid size.`, `تعذّر وضع: ${d.failed.join(', ')}. زد حجم الشبكة.`))) : null);
  },
  copy: (d) => `${d.title}\n\n${d.grid.map((r) => r.join(' ')).join('\n')}\n\nWORDS: ${d.placed.map((p) => p.word).join(', ')}`,
  downloads(d) {
    const blocksFor = (sol) => {
      const lines = d.grid.map((row, r) => row.map((ch, c) => (sol && !d.solution[r][c] ? '·' : ch)).join('  '));
      return [{ t: 'h1', text: d.title + (sol ? ' — Solution' : '') }, ...lines.map((l) => ({ t: 'p', text: l })), { t: 'h3', text: 'Words' }, { t: 'p', text: d.placed.map((p) => p.word.toLowerCase()).join('   •   ') }];
    };
    return [{ label: L('Puzzle (PDF)', 'اللغز (PDF)'), filename: 'word-search.pdf', blob: () => makePdf(blocksFor(false), { title: d.title }) }, { label: L('Solution (PDF)', 'الحل (PDF)'), filename: 'word-search-solution.pdf', blob: () => makePdf(blocksFor(true), { title: d.title }) }];
  },
};

/* ======================= Word / Sentence Scramble (local) ======================= */
function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function scrambleWord(w) { if (w.length < 4) return w; let s = w; for (let k = 0; k < 8 && s === w; k++) s = shuffle(w.split('')).join(''); return s; }
function scrambleSentence(sent) { const toks = sent.trim().replace(/[.!?]+$/, '').split(/\s+/); if (toks.length < 3) return sent; let s = toks.join(' '); for (let k = 0; k < 8 && s === toks.join(' '); k++) s = shuffle(toks).join(' / '); return s; }

const scramble = {
  id: 'scramble-maker', category: 'create', icon: 'shuffle', ai: false,
  keywords: 'scramble jumbled words sentences unscramble anagram puzzle order',
  name: L('Word & Sentence Scramble', 'مبعثر الكلمات والجمل'),
  desc: L('Make unscramble-the-word or put-the-sentence-in-order exercises instantly.', 'أنشئ تمارين ترتيب الحروف أو ترتيب الجمل فورًا.'),
  action: L('Scramble', 'بعثر'), actionIcon: 'shuffle',
  fields: [
    { id: 'items', type: 'textarea', required: true, rows: 8, label: L('Words or sentences (one per line)', 'الكلمات أو الجمل (واحدة في كل سطر)'), placeholder: L('She goes to school every day.\nelephant', 'She goes to school every day.\nelephant') },
    { id: 'mode', type: 'select', default: 'auto', label: L('Mode', 'النمط'), options: [{ value: 'auto', label: L('Automatic (words / sentences)', 'تلقائي (كلمات / جمل)') }, { value: 'letters', label: L('Scramble letters', 'بعثرة الحروف') }, { value: 'order', label: L('Scramble word order', 'بعثرة ترتيب الكلمات') }] },
  ],
  validate: (v) => (v.items.split('\n').filter((l) => l.trim()).length > 60 ? L('Please enter up to 60 lines.', 'يرجى إدخال 60 سطرًا كحد أقصى.') : null),
  async run(v) {
    const rows = v.items.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
      const isSentence = /\s/.test(line);
      const mode = v.mode === 'auto' ? (isSentence ? 'order' : 'letters') : v.mode;
      return { answer: line, scrambled: mode === 'order' ? scrambleSentence(line) : line.split(/\s+/).map(scrambleWord).join(' ') };
    });
    return { rows };
  },
  render({ rows }) {
    let show = false;
    const host = h('div', { class: 'qlist' });
    const btn = Button({ label: tr(L('Show answers', 'إظهار الإجابات')), icon: 'eye', size: 'sm', onClick: () => { show = !show; host.classList.toggle('show-key', show); btn.querySelector('.btn-label').textContent = show ? tr(L('Hide answers', 'إخفاء الإجابات')) : tr(L('Show answers', 'إظهار الإجابات')); } });
    host.append(h('div', { class: 'qtoolbar' }, btn));
    rows.forEach((r, i) => host.append(h('div', { class: 'q' }, h('div', { class: 'q-text scr', dir: 'auto' }, h('b', null, (i + 1) + '. '), r.scrambled), h('div', { class: 'q-key', dir: 'auto' }, h('b', null, tr(L('Answer: ', 'الإجابة: '))), r.answer))));
    return h('div', { class: 'report' }, host);
  },
  copy: ({ rows }) => rows.map((r, i) => `${i + 1}. ${r.scrambled}`).join('\n') + '\n\nANSWERS\n' + rows.map((r, i) => `${i + 1}. ${r.answer}`).join('\n'),
  downloads({ rows }) {
    const blocks = (key) => [{ t: 'h1', text: 'Unscramble' + (key ? ' — Answers' : '') }, ...(key ? [] : [{ t: 'p', text: 'Name: ______________________   Date: ______________' }]), ...rows.map((r, i) => ({ t: 'p', text: key ? `${i + 1}. ${r.answer}` : `${i + 1}. ${r.scrambled}\n______________________________________________` }))];
    return [{ label: L('Worksheet (PDF)', 'ورقة العمل (PDF)'), filename: 'scramble.pdf', blob: () => makePdf(blocks(false)) }, { label: L('Answers (PDF)', 'الإجابات (PDF)'), filename: 'scramble-answers.pdf', blob: () => makePdf(blocks(true)) }];
  },
};

export default [worksheet, quiz, lessonPlan, rubric, prompts, dialogue, story, comments, wordSearch, scramble];
