// Writing & feedback tools: AI Writing Detector, Grammar Checker, Essay Analyzer, Summarizer, Rewriter, Translator.
import { h, Notice, Meter, Chip, Markdown, copyText, Button } from '../ui.js';
import { t, tr, fmtNumber } from '../i18n.js';
import { styleMetrics, words } from '../textstats.js';
import { L, LEVELS, section, bulletList, highlight, statGrid, toneFor, clamp, numberOr, textDownload } from './shared.js';

const wc = (s) => (String(s).match(/\S+/g) || []).length;

/* ======================= AI Writing Detector ======================= */
function localScore(m) {
  let s = 50;
  const notes = [];
  if (m.sentences >= 5) {
    if (m.burstiness < 0.25) { s += 18; notes.push(L('Very uniform sentence lengths', 'أطوال الجمل متجانسة جدًا')); }
    else if (m.burstiness < 0.35) { s += 8; notes.push(L('Fairly uniform sentence lengths', 'أطوال الجمل متجانسة نسبيًا')); }
    else if (m.burstiness > 0.6) { s -= 14; notes.push(L('Highly varied sentence lengths (human-like)', 'أطوال الجمل متنوعة جدًا (أقرب للكتابة البشرية)')); }
    else if (m.burstiness > 0.45) { s -= 6; notes.push(L('Natural variation in sentence length', 'تنوع طبيعي في أطوال الجمل')); }
  }
  if (m.transitionRate > 1.2) { s += 14; notes.push(L('Many formal transition / stock phrases', 'كثرة عبارات الربط الرسمية والعبارات الجاهزة')); }
  else if (m.transitionRate > 0.6) { s += 6; notes.push(L('Some formal transition phrases', 'بعض عبارات الربط الرسمية')); }
  else if (m.transitionHits === 0) { s -= 4; }
  if (m.words > 200 && m.contractions === 0) { s += 5; notes.push(L('No contractions in a long text', 'لا توجد اختصارات في نص طويل')); }
  else if (m.contractions >= 3) { s -= 6; notes.push(L('Uses contractions (informal, human-like)', 'يستخدم اختصارات (غير رسمي وأقرب للبشر)')); }
  if (m.firstPerson >= 3) { s -= 4; notes.push(L('Personal voice (I / my / we)', 'صوت شخصي (أنا / لي / نحن)')); }
  if (m.repeatedStartShare > 0.3) { s += 6; notes.push(L('Many sentences start with the same word', 'كثير من الجمل تبدأ بالكلمة نفسها')); }
  return { score: clamp(Math.round(s), 5, 95), notes };
}

const DISCLAIMER = L(
  'Disclaimer: AI-writing detection is not 100% accurate and cannot prove authorship. Results can be wrong, and writing by non-native speakers is sometimes wrongly flagged. Use this report only as one signal, together with drafts, classroom writing samples and a conversation with the student.',
  'تنبيه: كشف الكتابة المولّدة بالذكاء الاصطناعي ليس دقيقًا بنسبة 100% ولا يمكنه إثبات التأليف. قد تكون النتائج خاطئة، وقد تُصنَّف كتابة غير الناطقين بالإنجليزية خطأً على أنها آلية. استخدم هذا التقرير كمؤشر واحد فقط إلى جانب المسودات وعينات الكتابة الصفية والحوار مع الطالب.');

const detector = {
  id: 'ai-writing-detector', category: 'writing', icon: 'eye', ai: true,
  keywords: 'ai detector chatgpt plagiarism authenticity student essay gpt',
  name: L('AI Writing Detector', 'كاشف الكتابة بالذكاء الاصطناعي'),
  desc: L('Estimate how likely an essay is AI-generated, with an explained report.', 'قدّر احتمال أن يكون المقال مولّدًا بالذكاء الاصطناعي مع تقرير موضّح.'),
  action: L('Analyze text', 'حلّل النص'), actionIcon: 'eye',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 12, label: L('Student writing', 'كتابة الطالب'), placeholder: L('Paste the essay here or upload a .txt / .docx / .pdf file (at least 80 words)…', 'الصق المقال هنا أو ارفع ملف .txt / .docx / .pdf (80 كلمة على الأقل)…') },
    { id: 'writer', type: 'select', default: 'esl', label: L('Writer background', 'خلفية الكاتب'), options: [{ value: 'esl', label: L('English learner (ESL/EFL)', 'متعلم للإنجليزية (لغة ثانية)') }, { value: 'native', label: L('Native / fluent speaker', 'ناطق أصلي / متمكن') }, { value: 'unknown', label: L('Unknown', 'غير معروف') }] },
  ],
  validate: (v) => (wc(v.text) < 80 ? L('Please provide at least 80 words for a meaningful analysis.', 'يرجى إدخال 80 كلمة على الأقل للحصول على تحليل ذي معنى.') : null),
  async run(v, ctx) {
    const text = v.text.trim().slice(0, 14000);
    const m = styleMetrics(text);
    const local = localScore(m);
    const prompt = `You are assisting a teacher who is screening a student text for signs of AI generation. Be careful, balanced and honest about uncertainty. Many human writers (especially English learners) write plainly or formulaically, so do NOT treat simple or error-free text as proof of AI. Do not accuse; describe evidence.

Writer background: ${v.writer}.
Statistical signals already computed from the text (for your reference): ${JSON.stringify({ words: m.words, sentences: m.sentences, avgSentenceLength: +m.meanSentence.toFixed(1), sentenceLengthVariation: +m.burstiness.toFixed(2), lexicalDiversity: +m.mattr.toFixed(2), stockTransitionsFound: m.transitionsFound, contractions: m.contractions })}

Return JSON:
{"likelihood": integer 0-100 (probability the text was AI-generated),
 "verdict": "likely_human" | "mixed" | "likely_ai",
 "confidence": "low" | "medium" | "high",
 "summary": "2-4 sentence plain-language explanation for the teacher",
 "indicators": [{"signal": "short name", "evidence": "exact short quote from the text or a precise description", "points_to": "ai" | "human" | "neutral", "explanation": "why this matters, one sentence"}],
 "limitations": "one or two sentences about why this estimate might be wrong for this writer",
 "next_steps": ["practical, fair steps a teacher could take (e.g. compare with in-class writing, ask the student to explain choices)"]}
Give 4 to 8 indicators, mixing AI-leaning and human-leaning evidence where it exists.

TEXT:
"""
${text}
"""`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 2200, temperature: 0.2 });
    const aiScore = clamp(Math.round(numberOr(r.likelihood, 50)), 0, 100);
    const overall = Math.round(aiScore * 0.7 + local.score * 0.3);
    return { r, aiScore, local, overall, m };
  },
  render(d) {
    const { r, aiScore, local, overall, m } = d;
    const tone = overall >= 65 ? 'bad' : overall >= 40 ? 'warn' : 'good';
    const verdict = { likely_human: L('Likely human-written', 'يُرجَّح أنه بشري'), mixed: L('Mixed / uncertain', 'مختلط / غير مؤكد'), likely_ai: L('Likely AI-generated', 'يُرجَّح أنه مولّد آليًا') }[r.verdict] || L('Uncertain', 'غير مؤكد');
    const conf = { low: L('Low confidence', 'ثقة منخفضة'), medium: L('Medium confidence', 'ثقة متوسطة'), high: L('High confidence', 'ثقة عالية') }[r.confidence] || null;
    const ind = Array.isArray(r.indicators) ? r.indicators : [];
    const pt = { ai: L('Suggests AI', 'يشير إلى الآلة'), human: L('Suggests human', 'يشير إلى البشر'), neutral: L('Neutral', 'محايد') };
    return h('div', { class: 'report' },
      Notice('warn', tr(DISCLAIMER)),
      h('div', { class: 'gauge-card' },
        h('div', { class: 'gauge ' + tone, style: { '--p': overall } }, h('div', { class: 'gauge-in' }, h('b', null, overall + '%'), h('span', null, tr(L('AI likelihood', 'احتمال الآلة'))))),
        h('div', { class: 'gauge-side' },
          h('div', { class: 'chips' }, Chip(tr(verdict), tone), conf ? Chip(tr(conf)) : null),
          Meter(aiScore, tr(L('AI model assessment', 'تقييم نموذج الذكاء الاصطناعي')), toneFor(100 - aiScore)),
          Meter(local.score, tr(L('Statistical writing signals', 'مؤشرات الكتابة الإحصائية')), toneFor(100 - local.score)))),
      section(tr(L('Summary', 'الملخص')), Markdown(r.summary || '')),
      section(tr(L('Indicators found', 'المؤشرات المرصودة')), h('div', { class: 'ind-list' }, ind.map((i) =>
        h('article', { class: 'ind ind-' + (i.points_to || 'neutral') },
          h('div', { class: 'ind-top' }, h('b', { dir: 'auto' }, i.signal), Chip(tr(pt[i.points_to] || pt.neutral), i.points_to === 'ai' ? 'bad' : i.points_to === 'human' ? 'good' : null)),
          i.evidence ? h('blockquote', { dir: 'auto' }, i.evidence) : null,
          h('p', { dir: 'auto' }, i.explanation))))),
      section(tr(L('Writing statistics', 'إحصاءات الكتابة')), statGrid([
        [tr(L('Words', 'الكلمات')), fmtNumber(m.words)], [tr(L('Sentences', 'الجمل')), fmtNumber(m.sentences)],
        [tr(L('Avg. sentence length', 'متوسط طول الجملة')), fmtNumber(m.meanSentence, 1)],
        [tr(L('Sentence variation', 'تنوع الجمل')), fmtNumber(m.burstiness, 2), tr(L('higher = more varied', 'الأعلى = أكثر تنوعًا'))],
        [tr(L('Lexical diversity', 'تنوع المفردات')), fmtNumber(m.mattr, 2)], [tr(L('Stock phrases', 'عبارات جاهزة')), fmtNumber(m.transitionHits)],
      ]), local.notes.length ? bulletList(local.notes.map(tr)) : null,
      m.transitionsFound.length ? h('p', { class: 'muted small', dir: 'auto' }, tr(L('Stock phrases found: ', 'العبارات الجاهزة المرصودة: ')) + m.transitionsFound.join(', ')) : null),
      r.limitations ? section(tr(L('Limitations', 'القيود')), Markdown(r.limitations)) : null,
      Array.isArray(r.next_steps) && r.next_steps.length ? section(tr(L('Suggested next steps', 'الخطوات المقترحة')), bulletList(r.next_steps)) : null);
  },
  copy(d) {
    const { r, overall, aiScore, local } = d;
    return `AI WRITING DETECTION REPORT\nEstimated AI likelihood: ${overall}% (AI model: ${aiScore}%, statistical signals: ${local.score}%)\nVerdict: ${r.verdict} (${r.confidence} confidence)\n\n${r.summary}\n\nINDICATORS\n${(r.indicators || []).map((i) => `- [${i.points_to}] ${i.signal}: ${i.evidence || ''} ${i.explanation}`).join('\n')}\n\nLIMITATIONS\n${r.limitations || ''}\n\nNEXT STEPS\n${(r.next_steps || []).map((s) => '- ' + s).join('\n')}\n\n${DISCLAIMER.en}`;
  },
  downloads(d) { return [textDownload(this.copy(d), 'ai-detection-report.txt')]; },
};

/* ======================= Grammar Checker ======================= */
const TYPE_TONE = { grammar: 'bad', spelling: 'warn', punctuation: 'info', style: 'good' };
const TYPE_LABEL = { grammar: L('Grammar', 'القواعد'), spelling: L('Spelling', 'الإملاء'), punctuation: L('Punctuation', 'علامات الترقيم'), style: L('Style', 'الأسلوب') };

const grammar = {
  id: 'grammar-checker', category: 'writing', icon: 'checkcircle', ai: true,
  keywords: 'grammar spelling punctuation proofread correct mistakes errors',
  name: L('Grammar Checker', 'مدقق القواعد'),
  desc: L('Find grammar, spelling and punctuation errors and learn why each fix is needed.', 'اكتشف أخطاء القواعد والإملاء والترقيم وافهم سبب كل تصحيح.'),
  action: L('Check text', 'دقّق النص'), actionIcon: 'checkcircle',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 11, label: L('Text to check', 'النص المراد تدقيقه'), placeholder: L('Paste or type text (up to about 1,500 words)…', 'الصق أو اكتب النص (حتى 1500 كلمة تقريبًا)…') },
    { id: 'variety', type: 'select', default: 'neutral', label: L('English variety', 'نوع الإنجليزية'), options: [{ value: 'neutral', label: L('Any / neutral', 'أي / محايد') }, { value: 'US', label: L('American', 'أمريكية') }, { value: 'UK', label: L('British', 'بريطانية') }] },
    { id: 'level', type: 'select', default: 'learner', label: L('Explanation style', 'أسلوب الشرح'), options: [{ value: 'learner', label: L('Simple (for learners)', 'مبسّط (للمتعلمين)') }, { value: 'teacher', label: L('Technical (for teachers)', 'تقني (للمعلمين)') }] },
    { id: 'style', type: 'checkbox', default: false, label: L('Also suggest style improvements', 'اقترح أيضًا تحسينات أسلوبية') },
  ],
  validate: (v) => (v.text.length > 10000 ? L('Please check up to about 1,500 words at a time.', 'يرجى تدقيق ما يصل إلى 1500 كلمة تقريبًا في كل مرة.') : null),
  async run(v, ctx) {
    const prompt = `Proofread the text below as an expert English teacher. Preserve the author's meaning and voice. English variety: ${v.variety}. ${v.style ? 'Include a few genuine style improvements (type "style").' : 'Do NOT report style preferences; only real errors.'}
Explanations must be ${v.level === 'learner' ? 'short, simple and encouraging, naming the rule in plain words' : 'precise, naming the grammatical rule or convention'}.

Return JSON:
{"corrected_text": "the full corrected text, same paragraphs",
 "issues": [{"type": "grammar" | "spelling" | "punctuation" | "style", "original": "EXACT snippet copied from the text (a few words, enough to locate it)", "correction": "the corrected snippet", "explanation": "why the correction is needed"}],
 "overall_comment": "one or two encouraging sentences with the main pattern to work on"}
List issues in the order they appear. If there are no errors, return an empty issues array and the unchanged text.

TEXT:
"""
${v.text.trim()}
"""`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 5000, temperature: 0.1 });
    r.issues = (Array.isArray(r.issues) ? r.issues : []).filter((i) => i && i.original && i.correction);
    return { r, original: v.text.trim() };
  },
  render({ r, original }) {
    const counts = {};
    r.issues.forEach((i) => { counts[i.type] = (counts[i.type] || 0) + 1; });
    const tabs = h('div', { class: 'chips' }, r.issues.length ? Object.keys(TYPE_LABEL).filter((k) => counts[k]).map((k) => Chip(`${tr(TYPE_LABEL[k])}: ${counts[k]}`, TYPE_TONE[k])) : Chip(tr(L('No errors found', 'لم يُعثر على أخطاء')), 'good'));
    return h('div', { class: 'report' },
      tabs,
      r.overall_comment ? Markdown(r.overall_comment) : null,
      section(tr(L('Corrected text', 'النص المصحّح')), h('div', { class: 'corrected', dir: 'auto' }, r.corrected_text || original),
        Button({ label: t('ws.copy'), icon: 'copy', size: 'sm', onClick: () => copyText(r.corrected_text || original) })),
      r.issues.length ? section(tr(L('Your text with issues marked', 'نصك مع تمييز الأخطاء')), highlight(original, r.issues.map((i) => ({ text: i.original, tone: i.type === 'spelling' ? 'warn' : i.type === 'style' ? 'good' : i.type === 'punctuation' ? 'info' : 'bad', title: i.explanation })))) : null,
      r.issues.length ? section(`${tr(L('Corrections', 'التصحيحات'))} (${r.issues.length})`, h('div', { class: 'issue-list' }, r.issues.map((i, n) =>
        h('article', { class: 'issue issue-' + i.type },
          h('div', { class: 'issue-top' }, h('span', { class: 'issue-n' }, n + 1), Chip(tr(TYPE_LABEL[i.type] || TYPE_LABEL.grammar), TYPE_TONE[i.type])),
          h('div', { class: 'diff', dir: 'auto' }, h('del', null, i.original), h('span', { class: 'arrow' }, '→'), h('ins', null, i.correction)),
          h('p', { dir: 'auto' }, i.explanation))))) : null);
  },
  copy: ({ r }) => `${r.corrected_text}\n\n--- Corrections ---\n${r.issues.map((i, n) => `${n + 1}. [${i.type}] ${i.original} → ${i.correction}\n   ${i.explanation}`).join('\n')}`,
  downloads(d) { return [textDownload(this.copy(d), 'grammar-check.txt')]; },
};

/* ======================= Essay Analyzer ======================= */
const essay = {
  id: 'essay-analyzer', category: 'writing', icon: 'clipboard', ai: true,
  keywords: 'essay feedback structure coherence vocabulary clarity grade marking',
  name: L('Essay Analyzer', 'محلل المقالات'),
  desc: L('Score structure, clarity, vocabulary and coherence, and highlight weak sentences.', 'قيّم البنية والوضوح والمفردات والترابط وأبرز الجمل الضعيفة.'),
  action: L('Analyze essay', 'حلّل المقال'), actionIcon: 'clipboard',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 12, label: L('Student essay', 'مقال الطالب'), placeholder: L('Paste the essay or upload a file…', 'الصق المقال أو ارفع ملفًا…') },
    { id: 'type', type: 'select', default: 'general', label: L('Essay type', 'نوع المقال'), options: [{ value: 'general', label: L('Any type', 'أي نوع') }, { value: 'argumentative', label: L('Argumentative / opinion', 'جدلي / رأي') }, { value: 'narrative', label: L('Narrative', 'سردي') }, { value: 'descriptive', label: L('Descriptive', 'وصفي') }, { value: 'expository', label: L('Expository / informative', 'تفسيري / معلوماتي') }, { value: 'compare', label: L('Compare & contrast', 'مقارنة وتباين') }] },
    { id: 'level', type: 'select', default: 'B1', label: L("Student's level", 'مستوى الطالب'), options: LEVELS },
    { id: 'topic', type: 'text', label: L('Essay prompt / topic (optional)', 'موضوع المقال (اختياري)'), placeholder: L('e.g. Should homework be banned?', 'مثال: هل يجب منع الواجبات المنزلية؟') },
  ],
  validate: (v) => (wc(v.text) < 40 ? L('Please provide at least 40 words.', 'يرجى إدخال 40 كلمة على الأقل.') : v.text.length > 14000 ? L('Please analyze up to about 2,000 words at a time.', 'يرجى تحليل ما يصل إلى 2000 كلمة تقريبًا في كل مرة.') : null),
  async run(v, ctx) {
    const prompt = `You are an experienced English writing teacher giving constructive, specific, encouraging feedback to a student at CEFR level ${v.level}. Essay type: ${v.type}.${v.topic ? ' Prompt/topic: ' + v.topic + '.' : ''} Judge the writing relative to the student's level, not a native-speaker standard.

Return JSON:
{"overall_score": integer 0-100,
 "grade_band": "short label such as 'Developing', 'Competent', 'Strong'",
 "scores": {"structure": 0-10, "clarity": 0-10, "vocabulary": 0-10, "coherence": 0-10, "grammar": 0-10, "content": 0-10},
 "score_notes": {"structure": "one sentence", "clarity": "one sentence", "vocabulary": "one sentence", "coherence": "one sentence", "grammar": "one sentence", "content": "one sentence"},
 "strengths": ["specific strengths, 3-5 items"],
 "areas_to_improve": ["specific improvements, 3-5 items"],
 "weak_sentences": [{"sentence": "EXACT sentence copied from the essay", "problem": "what is weak (vague, run-on, unclear, repetitive, off-topic, ...)", "suggestion": "a stronger rewritten version at the student's level"}],
 "paragraph_feedback": [{"paragraph": 1, "comment": "short comment"}],
 "teacher_comment": "a warm 3-5 sentence comment addressed to the student",
 "next_steps": ["3 concrete practice tasks"]}
Give 3 to 7 weak sentences.

ESSAY:
"""
${v.text.trim()}
"""`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 4000, temperature: 0.3 });
    return { r, text: v.text.trim() };
  },
  render({ r, text }) {
    const keys = ['structure', 'clarity', 'vocabulary', 'coherence', 'grammar', 'content'];
    const names = { structure: L('Structure', 'البنية'), clarity: L('Clarity', 'الوضوح'), vocabulary: L('Vocabulary', 'المفردات'), coherence: L('Coherence', 'الترابط'), grammar: L('Grammar', 'القواعد'), content: L('Content & ideas', 'المحتوى والأفكار') };
    const overall = clamp(Math.round(numberOr(r.overall_score, 0)), 0, 100);
    const weak = Array.isArray(r.weak_sentences) ? r.weak_sentences : [];
    return h('div', { class: 'report' },
      h('div', { class: 'gauge-card' },
        h('div', { class: 'gauge ' + toneFor(overall), style: { '--p': overall } }, h('div', { class: 'gauge-in' }, h('b', null, overall), h('span', null, '/ 100'))),
        h('div', { class: 'gauge-side' }, r.grade_band ? h('div', { class: 'chips' }, Chip(r.grade_band, toneFor(overall))) : null,
          ...keys.map((k) => Meter(clamp(numberOr(r.scores && r.scores[k]) * 10, 0, 100), `${tr(names[k])} (${numberOr(r.scores && r.scores[k])}/10)`, toneFor(numberOr(r.scores && r.scores[k]) * 10))))),
      r.teacher_comment ? section(tr(L('Teacher comment', 'تعليق المعلم')), Markdown(r.teacher_comment)) : null,
      section(tr(L('Detailed scores', 'الدرجات التفصيلية')), h('ul', { class: 'blist' }, keys.filter((k) => r.score_notes && r.score_notes[k]).map((k) => h('li', { dir: 'auto' }, h('b', null, tr(names[k]) + ': '), r.score_notes[k])))),
      h('div', { class: 'two-col' },
        section(tr(L('Strengths', 'نقاط القوة')), bulletList(r.strengths, 'good')),
        section(tr(L('Areas to improve', 'جوانب التحسين')), bulletList(r.areas_to_improve, 'warn'))),
      weak.length ? section(tr(L('Essay with weak sentences highlighted', 'المقال مع تمييز الجمل الضعيفة')), highlight(text, weak.map((w) => ({ text: w.sentence, tone: 'warn', title: w.problem })))) : null,
      weak.length ? section(`${tr(L('Weak sentences & suggestions', 'الجمل الضعيفة والمقترحات'))} (${weak.length})`, h('div', { class: 'issue-list' }, weak.map((w, n) =>
        h('article', { class: 'issue' }, h('div', { class: 'issue-top' }, h('span', { class: 'issue-n' }, n + 1), Chip(w.problem, 'warn')),
          h('div', { class: 'diff stack', dir: 'auto' }, h('del', null, w.sentence), h('ins', null, w.suggestion)))))) : null,
      Array.isArray(r.paragraph_feedback) && r.paragraph_feedback.length ? section(tr(L('Paragraph by paragraph', 'فقرة بفقرة')), h('ul', { class: 'blist' }, r.paragraph_feedback.map((p) => h('li', { dir: 'auto' }, h('b', null, `${tr(L('Paragraph', 'الفقرة'))} ${p.paragraph}: `), p.comment)))) : null,
      Array.isArray(r.next_steps) && r.next_steps.length ? section(tr(L('Practice next', 'تدريب قادم')), bulletList(r.next_steps)) : null);
  },
  copy({ r }) {
    const k = r.scores || {};
    return `ESSAY FEEDBACK\nOverall: ${r.overall_score}/100 (${r.grade_band || ''})\nStructure ${k.structure}/10 · Clarity ${k.clarity}/10 · Vocabulary ${k.vocabulary}/10 · Coherence ${k.coherence}/10 · Grammar ${k.grammar}/10 · Content ${k.content}/10\n\n${r.teacher_comment || ''}\n\nSTRENGTHS\n${(r.strengths || []).map((s) => '- ' + s).join('\n')}\n\nTO IMPROVE\n${(r.areas_to_improve || []).map((s) => '- ' + s).join('\n')}\n\nWEAK SENTENCES\n${(r.weak_sentences || []).map((w, i) => `${i + 1}. "${w.sentence}"\n   Problem: ${w.problem}\n   Better: ${w.suggestion}`).join('\n')}\n\nNEXT STEPS\n${(r.next_steps || []).map((s) => '- ' + s).join('\n')}`;
  },
  downloads(d) { return [textDownload(this.copy(d), 'essay-feedback.txt')]; },
};

/* ======================= Text Summarizer ======================= */
const summarizer = {
  id: 'text-summarizer', category: 'writing', icon: 'alignleft', ai: true,
  keywords: 'summary summarize shorten abstract condense key points',
  name: L('Text Summarizer', 'ملخّص النصوص'),
  desc: L('Summarize long English texts in a short, medium or detailed version.', 'لخّص النصوص الإنجليزية الطويلة بصيغة قصيرة أو متوسطة أو مفصلة.'),
  action: L('Summarize', 'لخّص'), actionIcon: 'alignleft',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 12, label: L('Text to summarize', 'النص المراد تلخيصه'), placeholder: L('Paste an article, story or chapter, or upload a file…', 'الصق مقالًا أو قصة أو فصلًا، أو ارفع ملفًا…') },
    { id: 'length', type: 'select', default: 'medium', label: L('Summary length', 'طول الملخص'), options: [{ value: 'short', label: L('Short (2–3 sentences)', 'قصير (2–3 جمل)') }, { value: 'medium', label: L('Medium (one paragraph)', 'متوسط (فقرة واحدة)') }, { value: 'detailed', label: L('Detailed (sections + key points)', 'مفصّل (أقسام ونقاط رئيسية)') }] },
    { id: 'level', type: 'select', default: 'same', label: L('Reading level of the summary', 'مستوى قراءة الملخص'), options: [{ value: 'same', label: L('Keep original level', 'حافظ على المستوى الأصلي') }, { value: 'A2', label: L('Simple (A2)', 'مبسّط (A2)') }, { value: 'B1', label: L('Intermediate (B1)', 'متوسط (B1)') }, { value: 'B2', label: L('Upper-intermediate (B2)', 'فوق المتوسط (B2)') }] },
  ],
  validate: (v) => (wc(v.text) < 30 ? L('Please paste at least 30 words.', 'يرجى لصق 30 كلمة على الأقل.') : v.text.length > 36000 ? L('The text is too long. Please summarize up to about 6,000 words at a time.', 'النص طويل جدًا. لخّص ما يصل إلى 6000 كلمة تقريبًا في كل مرة.') : null),
  async run(v, ctx) {
    const spec = { short: 'Write exactly 2 to 3 sentences.', medium: 'Write one well-organized paragraph of 80 to 130 words.', detailed: 'Write a structured summary in Markdown: a one-sentence "Main idea", then "Key points" as a bulleted list of 5-8 points, then a short "Conclusion". Use headings.' }[v.length];
    const prompt = `Summarize the text below faithfully. Do not add information that is not in the text. ${spec} ${v.level !== 'same' ? `Write the summary in clear English at CEFR level ${v.level}.` : ''}
Output only the summary in Markdown, in English (the summary itself is always English).

TEXT:
"""
${v.text.trim()}
"""`;
    const out = await ctx.ai(prompt, { maxTokens: 1800, temperature: 0.2, explain: false });
    return { out, inWords: wc(v.text), outWords: wc(out) };
  },
  render({ out, inWords, outWords }) {
    return h('div', { class: 'report' },
      h('div', { class: 'chips' }, Chip(`${tr(L('Original', 'الأصل'))}: ${fmtNumber(inWords)} ${tr(L('words', 'كلمة'))}`), Chip(`${tr(L('Summary', 'الملخص'))}: ${fmtNumber(outWords)} ${tr(L('words', 'كلمة'))}`, 'good'), Chip(`${Math.round((outWords / Math.max(inWords, 1)) * 100)}% ${tr(L('of original', 'من الأصل'))}`)),
      Markdown(out));
  },
  copy: (d) => d.out,
  downloads(d) { return [textDownload(d.out, 'summary.txt')]; },
};

/* ======================= Text Rewriter ======================= */
const rewriter = {
  id: 'text-rewriter', category: 'writing', icon: 'edit', ai: true,
  keywords: 'rewrite paraphrase simplify tone formal informal adapt level',
  name: L('Text Rewriter', 'معيد صياغة النصوص'),
  desc: L('Rewrite text in simpler or more advanced English, adjusting tone and vocabulary while keeping the meaning.', 'أعد كتابة النص بإنجليزية أبسط أو أكثر تقدمًا مع ضبط النبرة والمفردات والحفاظ على المعنى.'),
  action: L('Rewrite', 'أعد الصياغة'), actionIcon: 'edit',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 9, label: L('Original text', 'النص الأصلي'), placeholder: L('Paste the text you want to rewrite…', 'الصق النص الذي تريد إعادة صياغته…') },
    { id: 'target', type: 'select', default: 'simpler', label: L('Goal', 'الهدف'), options: [{ value: 'simpler', label: L('Simpler English', 'إنجليزية أبسط') }, { value: 'advanced', label: L('More advanced English', 'إنجليزية أكثر تقدمًا') }, { value: 'A2', label: L('Level A2', 'مستوى A2') }, { value: 'B1', label: L('Level B1', 'مستوى B1') }, { value: 'B2', label: L('Level B2', 'مستوى B2') }, { value: 'C1', label: L('Level C1', 'مستوى C1') }] },
    { id: 'tone', type: 'select', default: 'neutral', label: L('Tone', 'النبرة'), options: [{ value: 'neutral', label: L('Neutral', 'محايدة') }, { value: 'friendly', label: L('Friendly', 'ودّية') }, { value: 'formal', label: L('Formal', 'رسمية') }, { value: 'academic', label: L('Academic', 'أكاديمية') }, { value: 'persuasive', label: L('Persuasive', 'إقناعية') }, { value: 'casual', label: L('Casual', 'عفوية') }] },
    { id: 'length', type: 'select', default: 'same', label: L('Length', 'الطول'), options: [{ value: 'same', label: L('About the same', 'مماثل تقريبًا') }, { value: 'shorter', label: L('Shorter', 'أقصر') }, { value: 'longer', label: L('Longer', 'أطول') }] },
    { id: 'keep', type: 'text', label: L('Words to keep unchanged (optional)', 'كلمات تبقى كما هي (اختياري)'), placeholder: L('e.g. photosynthesis, chlorophyll', 'مثال: photosynthesis, chlorophyll') },
    { id: 'explain', type: 'checkbox', default: true, label: L('List the main changes I made', 'اعرض أهم التغييرات التي أجريتها') },
  ],
  validate: (v) => (v.text.length > 12000 ? L('Please rewrite up to about 1,800 words at a time.', 'يرجى إعادة صياغة ما يصل إلى 1800 كلمة تقريبًا في كل مرة.') : null),
  async run(v, ctx) {
    const goal = v.target === 'simpler' ? 'Make it simpler: shorter sentences, common words, clear structure.' : v.target === 'advanced' ? 'Make it more advanced and sophisticated: richer vocabulary, varied sentence structures, precise collocations.' : `Rewrite it so it is appropriate for CEFR level ${v.target} learners.`;
    const prompt = `Rewrite the text below. ${goal} Tone: ${v.tone}. Length: ${v.length === 'same' ? 'about the same length' : v.length}. PRESERVE THE ORIGINAL MEANING and all facts; do not add new information. ${v.keep ? 'Keep these words/phrases exactly as they are: ' + v.keep + '.' : ''}
Return JSON: {"rewritten": "the full rewritten text (English, keep paragraph breaks as \\n\\n)", "changes": ${v.explain ? '["3-6 short bullet points describing the main vocabulary/structure changes"]' : '[]'}, "level_estimate": "CEFR level of the rewritten text"}

TEXT:
"""
${v.text.trim()}
"""`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 3500, temperature: 0.5 });
    return { r, original: v.text.trim() };
  },
  render({ r, original }) {
    return h('div', { class: 'report' },
      h('div', { class: 'chips' }, r.level_estimate ? Chip(`${tr(L('Estimated level', 'المستوى التقديري'))}: ${r.level_estimate}`, 'good') : null, Chip(`${fmtNumber(wc(original))} → ${fmtNumber(wc(r.rewritten))} ${tr(L('words', 'كلمة'))}`)),
      section(tr(L('Rewritten text', 'النص المعاد صياغته')), h('div', { class: 'corrected', dir: 'auto' }, r.rewritten)),
      Array.isArray(r.changes) && r.changes.length ? section(tr(L('What changed', 'ما الذي تغيّر')), bulletList(r.changes)) : null,
      h('details', { class: 'orig' }, h('summary', null, tr(L('Show original text', 'عرض النص الأصلي'))), h('div', { class: 'hl-text', dir: 'auto' }, original)));
  },
  copy: ({ r }) => r.rewritten,
  downloads(d) { return [textDownload(d.r.rewritten, 'rewritten-text.txt')]; },
};

/* ======================= Translator ======================= */
const translator = {
  id: 'ar-en-translator', category: 'writing', icon: 'languages', ai: true,
  keywords: 'translate arabic english translation bilingual',
  name: L('Arabic ⇄ English Translator', 'المترجم عربي ⇄ إنجليزي'),
  desc: L('Translate between Arabic and English with notes on tricky vocabulary.', 'ترجم بين العربية والإنجليزية مع ملاحظات حول المفردات الصعبة.'),
  action: L('Translate', 'ترجم'), actionIcon: 'languages',
  fields: [
    { id: 'text', type: 'textarea', upload: true, required: true, rows: 9, label: L('Text', 'النص'), placeholder: L('Type or paste Arabic or English text…', 'اكتب أو الصق نصًا عربيًا أو إنجليزيًا…') },
    { id: 'dir', type: 'select', default: 'auto', label: L('Direction', 'الاتجاه'), options: [{ value: 'auto', label: L('Detect automatically', 'اكتشاف تلقائي') }, { value: 'en-ar', label: L('English → Arabic', 'من الإنجليزية إلى العربية') }, { value: 'ar-en', label: L('Arabic → English', 'من العربية إلى الإنجليزية') }] },
    { id: 'register', type: 'select', default: 'natural', label: L('Style', 'الأسلوب'), options: [{ value: 'natural', label: L('Natural', 'طبيعي') }, { value: 'formal', label: L('Formal', 'رسمي') }, { value: 'literal', label: L('Close to the source', 'قريب من الأصل') }, { value: 'classroom', label: L('Simple classroom language', 'لغة صفية مبسطة') }] },
    { id: 'notes', type: 'checkbox', default: true, label: L('Add notes on key vocabulary and tricky choices', 'أضف ملاحظات عن المفردات الرئيسية والاختيارات الصعبة') },
  ],
  validate: (v) => (v.text.length > 10000 ? L('Please translate up to about 1,500 words at a time.', 'يرجى ترجمة ما يصل إلى 1500 كلمة تقريبًا في كل مرة.') : null),
  async run(v, ctx) {
    const d = v.dir === 'auto' ? 'Detect whether the source is Arabic or English and translate into the other language.' : v.dir === 'en-ar' ? 'Translate from English into Arabic (Modern Standard Arabic).' : 'Translate from Arabic into English.';
    const prompt = `${d} Style: ${v.register}. Be accurate and idiomatic; keep names, numbers and formatting.
Return JSON: {"source_language": "English" | "Arabic", "translation": "the full translation, written in the TARGET language only", "notes": ${v.notes ? '[{"term": "source term or phrase", "note": "short note on meaning, nuance or why this translation was chosen"}]' : '[]'}}
Give at most 6 notes. The "translation" field must always be in the target language, never in any other language.

TEXT:
"""
${v.text.trim()}
"""`;
    const r = await ctx.ai(prompt, { json: true, maxTokens: 3500, temperature: 0.2 });
    return { r };
  },
  render({ r }) {
    return h('div', { class: 'report' },
      r.source_language ? h('div', { class: 'chips' }, Chip(`${tr(L('Source', 'المصدر'))}: ${r.source_language}`)) : null,
      h('div', { class: 'corrected big', dir: 'auto' }, r.translation),
      Array.isArray(r.notes) && r.notes.length ? section(tr(L('Notes', 'ملاحظات')), h('ul', { class: 'blist' }, r.notes.map((n) => h('li', { dir: 'auto' }, h('b', null, n.term + ': '), n.note)))) : null);
  },
  copy: ({ r }) => r.translation,
  downloads(d) { return [textDownload(d.r.translation, 'translation.txt')]; },
};

export default [detector, grammar, essay, summarizer, rewriter, translator];
