// Shared exercise model used by Worksheet, Quiz and Reading Comprehension tools.
// A question: { type: 'mcq'|'tf'|'fill'|'short'|'essay'|'vocab'|'inference', question, options?: string[], answer, explanation? }
import { h, Button } from '../ui.js';
import { tr } from '../i18n.js';
import { makePdf, makeDocx } from '../files.js';
import { L } from './shared.js';

const LETTERS = 'ABCDEFGH';

export function normalizeQuestions(list) {
  return (Array.isArray(list) ? list : []).filter((q) => q && q.question).map((q) => {
    let type = String(q.type || '').toLowerCase();
    if (!['mcq', 'tf', 'fill', 'short', 'essay', 'vocab', 'inference'].includes(type)) type = Array.isArray(q.options) && q.options.length ? 'mcq' : 'short';
    if (type === 'vocab' && Array.isArray(q.options) && q.options.length) type = 'mcq';
    const options = Array.isArray(q.options) ? q.options.map((o) => String(o).replace(/^\s*[A-Da-d][).:]\s+/, '')) : [];
    let answer = q.answer === undefined || q.answer === null ? '' : String(q.answer);
    if (type === 'mcq') {
      const m = answer.trim().match(/^([A-Ha-h])(?:[).:\s]|$)/);
      if (m) answer = m[1].toUpperCase();
      else { const i = options.findIndex((o) => o.trim().toLowerCase() === answer.trim().toLowerCase()); if (i >= 0) answer = LETTERS[i]; }
    }
    if (type === 'tf') answer = /^t/i.test(answer.trim()) ? 'True' : /^f/i.test(answer.trim()) ? 'False' : answer;
    return { type, question: String(q.question), options, answer, explanation: q.explanation ? String(q.explanation) : '' };
  });
}

export function answerText(q) {
  if (q.type === 'mcq') {
    const i = LETTERS.indexOf(q.answer);
    return i >= 0 && q.options[i] ? `${q.answer}) ${q.options[i]}` : q.answer;
  }
  return q.answer;
}

/** Interactive DOM list of questions with a show/hide answers toggle. */
export function QuestionList(sections, { startShowKey = false } = {}) {
  let show = startShowKey;
  const host = h('div', { class: 'qlist' });
  const toggle = Button({ label: tr(L('Show answers', 'إظهار الإجابات')), icon: 'eye', size: 'sm', onClick: () => { show = !show; host.classList.toggle('show-key', show); upd(); } });
  const upd = () => { toggle.querySelector('.btn-label').textContent = show ? tr(L('Hide answers', 'إخفاء الإجابات')) : tr(L('Show answers', 'إظهار الإجابات')); };
  host.classList.toggle('show-key', show);
  upd();
  let n = 0;
  host.append(h('div', { class: 'qtoolbar' }, toggle));
  for (const sec of sections) {
    const box = h('section', { class: 'qsec' });
    if (sec.heading) box.append(h('h4', { dir: 'auto' }, sec.heading));
    if (sec.instructions) box.append(h('p', { class: 'muted', dir: 'auto' }, sec.instructions));
    if (sec.wordBank && sec.wordBank.length) box.append(h('div', { class: 'wordbank', dir: 'auto' }, h('b', null, tr(L('Word bank: ', 'بنك الكلمات: '))), sec.wordBank.join('  ·  ')));
    for (const q of sec.questions) {
      n++;
      const item = h('div', { class: 'q' }, h('div', { class: 'q-text', dir: 'auto' }, h('b', null, n + '. '), q.question));
      if (q.type === 'mcq') item.append(h('ol', { class: 'q-opts', type: 'A', dir: 'auto' }, q.options.map((o, i) => h('li', { class: LETTERS[i] === q.answer ? 'is-answer' : '' }, o))));
      if (q.type === 'tf') item.append(h('div', { class: 'q-opts tf' }, h('span', { class: q.answer === 'True' ? 'is-answer' : '' }, 'True'), h('span', { class: q.answer === 'False' ? 'is-answer' : '' }, 'False')));
      if (q.type === 'short' || q.type === 'essay' || q.type === 'inference') item.append(h('div', { class: 'q-lines' }, h('i'), q.type === 'essay' ? h('i') : null, q.type === 'essay' ? h('i') : null));
      item.append(h('div', { class: 'q-key', dir: 'auto' }, h('b', null, tr(L('Answer: ', 'الإجابة: '))), answerText(q), q.explanation ? h('div', { class: 'q-exp' }, q.explanation) : null));
      box.append(item);
    }
    host.append(box);
  }
  return host;
}

/** Build PDF/DOCX blocks. sections: [{heading, instructions, wordBank, questions}] */
export function exerciseBlocks({ title, subtitle, instructions, passage, glossary, sections, key = false, nameLine = true }) {
  const b = [{ t: 'h1', text: title + (key ? ' — Answer Key' : '') }];
  if (subtitle) b.push({ t: 'p', text: subtitle });
  if (nameLine && !key) b.push({ t: 'p', text: 'Name: ______________________   Date: ______________   Score: ________' });
  if (instructions && !key) b.push({ t: 'p', text: instructions });
  if (passage && !key) {
    b.push({ t: 'hr' });
    String(passage).split(/\n{2,}|\n/).filter((s) => s.trim()).forEach((p) => b.push({ t: 'p', text: p.trim() }));
    b.push({ t: 'hr' });
    if (glossary && glossary.length) {
      b.push({ t: 'h3', text: 'Glossary' });
      glossary.forEach((g) => b.push({ t: 'li', text: `${g.word}: ${g.definition}` }));
    }
  }
  let n = 0;
  for (const sec of sections) {
    if (sec.heading) b.push({ t: 'h2', text: sec.heading });
    if (sec.instructions && !key) b.push({ t: 'p', text: sec.instructions });
    if (sec.wordBank && sec.wordBank.length && !key) b.push({ t: 'p', text: 'Word bank: ' + sec.wordBank.join('  |  ') });
    for (const q of sec.questions) {
      n++;
      if (key) {
        b.push({ t: 'p', text: `${n}. ${answerText(q)}${q.explanation ? '  (' + q.explanation + ')' : ''}` });
        continue;
      }
      b.push({ t: 'p', text: `${n}. ${q.question}` });
      if (q.type === 'mcq') q.options.forEach((o, i) => b.push({ t: 'li', text: o, bullet: LETTERS[i] + ')' }));
      else if (q.type === 'tf') b.push({ t: 'p', text: '          True        /        False' });
      else if (q.type === 'fill') { /* blank is inside the sentence */ }
      else b.push({ t: 'p', text: '_'.repeat(70) }, ...(q.type === 'essay' ? [{ t: 'p', text: '_'.repeat(70) }, { t: 'p', text: '_'.repeat(70) }, { t: 'p', text: '_'.repeat(70) }] : []));
    }
  }
  return b;
}

export function exerciseDownloads(meta, slug) {
  const mk = (key, kind) => async () => {
    const blocks = exerciseBlocks({ ...meta, key });
    return kind === 'pdf' ? makePdf(blocks, { title: meta.title }) : makeDocx(blocks);
  };
  return [
    { label: L('Student sheet (PDF)', 'ورقة الطالب (PDF)'), filename: slug + '.pdf', blob: mk(false, 'pdf') },
    { label: L('Answer key (PDF)', 'مفتاح الإجابات (PDF)'), filename: slug + '-answer-key.pdf', blob: mk(true, 'pdf') },
    { label: L('Editable (Word)', 'قابل للتعديل (Word)'), filename: slug + '.docx', blob: mk(false, 'docx') },
  ];
}

export function exerciseText(meta) {
  const lines = [meta.title, ''];
  if (meta.instructions) lines.push(meta.instructions, '');
  if (meta.passage) lines.push(meta.passage, '');
  let n = 0;
  const key = [];
  for (const sec of meta.sections) {
    if (sec.heading) lines.push('== ' + sec.heading + ' ==');
    if (sec.instructions) lines.push(sec.instructions);
    if (sec.wordBank && sec.wordBank.length) lines.push('Word bank: ' + sec.wordBank.join(', '));
    for (const q of sec.questions) {
      n++;
      lines.push(`${n}. ${q.question}`);
      if (q.type === 'mcq') q.options.forEach((o, i) => lines.push(`   ${LETTERS[i]}) ${o}`));
      key.push(`${n}. ${answerText(q)}${q.explanation ? ' — ' + q.explanation : ''}`);
    }
    lines.push('');
  }
  lines.push('== ANSWER KEY ==', ...key);
  return lines.join('\n');
}

export function slugify(s) { return String(s || 'worksheet').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'worksheet'; }
