// Classroom tools (all instant, local): Random Picker, Group Maker, Class Timer, Grade Calculator.
import { h, Chip, Button, Notice, Meter } from '../ui.js';
import { tr, fmtNumber } from '../i18n.js';
import { L, section, statGrid, textDownload } from './shared.js';

const lines = (s) => String(s || '').split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ======================= Random Picker ======================= */
const picker = {
  id: 'random-picker', category: 'classroom', icon: 'users', ai: false,
  keywords: 'random student picker names choose volunteer draw lottery',
  name: L('Random Student Picker', 'اختيار طالب عشوائي'),
  desc: L('Fairly pick one or more students, with an option to avoid repeats.', 'اختر طالبًا أو أكثر بعدالة مع خيار تجنب التكرار.'),
  action: L('Pick', 'اختر'), actionIcon: 'shuffle',
  saveable: false, print: false,
  fields: [
    { id: 'names', type: 'textarea', required: true, rows: 8, label: L('Student names (one per line)', 'أسماء الطلاب (اسم في كل سطر)'), placeholder: L('Sara\nOmar\nLayla', 'Sara\nOmar\nLayla') },
    { id: 'count', type: 'number', default: 1, min: 1, max: 50, label: L('How many to pick', 'عدد المختارين') },
    { id: 'norepeat', type: 'checkbox', default: true, label: L('Do not pick the same student twice until everyone has been picked', 'لا تكرر الطالب حتى يُختار الجميع') },
  ],
  validate(v) { const n = lines(v.names); return Number(v.count) > n.length ? L('You asked for more picks than there are students.', 'طلبت عددًا أكبر من عدد الطلاب.') : null; },
  async run(v) {
    const names = [...new Set(lines(v.names))];
    const key = 'ett:picked:' + names.join('|');
    let used = [];
    if (v.norepeat) { try { used = JSON.parse(sessionStorage.getItem(key) || '[]'); } catch { used = []; } }
    let pool = names.filter((n) => !used.includes(n));
    let reset = false;
    if (pool.length < Number(v.count)) { pool = names; used = []; reset = true; }
    const picked = shuffle(pool).slice(0, Number(v.count));
    if (v.norepeat) { try { sessionStorage.setItem(key, JSON.stringify(used.concat(picked))); } catch { /* ignore */ } }
    return { picked, left: names.filter((n) => !used.concat(picked).includes(n)).length, total: names.length, reset };
  },
  render({ picked, left, total, reset }) {
    return h('div', { class: 'report' },
      h('div', { class: 'picked' }, picked.map((n) => h('div', { class: 'picked-name', dir: 'auto' }, n))),
      reset ? Notice('info', tr(L('Everyone has been picked, so the list was reset.', 'تم اختيار الجميع، لذلك أُعيد ضبط القائمة.'))) : null,
      h('p', { class: 'muted' }, tr(L(`${left} of ${total} students not picked yet in this round.`, `${left} من ${total} طلاب لم يُختاروا بعد في هذه الجولة.`))));
  },
  copy: ({ picked }) => picked.join('\n'),
};

/* ======================= Group Maker ======================= */
const groups = {
  id: 'group-maker', category: 'classroom', icon: 'layers', ai: false,
  keywords: 'groups teams pairs random split students collaborative',
  name: L('Group & Pair Maker', 'مُنشئ المجموعات والأزواج'),
  desc: L('Split your class into balanced random groups or pairs, keeping separated students apart.', 'قسّم صفك إلى مجموعات أو أزواج عشوائية متوازنة مع الفصل بين الطلاب المحددين.'),
  action: L('Make groups', 'كوّن المجموعات'), actionIcon: 'users',
  fields: [
    { id: 'names', type: 'textarea', required: true, rows: 8, label: L('Student names (one per line)', 'أسماء الطلاب (اسم في كل سطر)') },
    { id: 'by', type: 'select', default: 'groups', label: L('Split by', 'التقسيم حسب'), options: [{ value: 'groups', label: L('Number of groups', 'عدد المجموعات') }, { value: 'size', label: L('Students per group', 'عدد الطلاب في المجموعة') }] },
    { id: 'n', type: 'number', default: 4, min: 1, max: 30, label: L('Number', 'العدد') },
    { id: 'apart', type: 'textarea', rows: 3, label: L('Keep apart (optional, one pair per line: Ali - Omar)', 'افصل بين (اختياري، زوج في كل سطر: Ali - Omar)'), placeholder: L('Ali - Omar', 'Ali - Omar') },
  ],
  validate(v) { const n = lines(v.names).length; return !(Number(v.n) >= 1) ? L('Enter a number of 1 or more.', 'أدخل رقمًا 1 أو أكثر.') : n < 2 ? L('Enter at least 2 students.', 'أدخل طالبين على الأقل.') : null; },
  async run(v) {
    const names = [...new Set(lines(v.names))];
    const k = v.by === 'groups' ? Math.min(Number(v.n), names.length) : Math.max(1, Math.ceil(names.length / Number(v.n)));
    const apart = String(v.apart || '').split('\n').map((l) => l.split(/\s*[-–,]\s*/).map((x) => x.trim()).filter(Boolean)).filter((p) => p.length === 2);
    const conflicts = (g, name) => apart.some(([a, b]) => (a === name && g.includes(b)) || (b === name && g.includes(a)));
    let best = null, bestBad = Infinity;
    for (let attempt = 0; attempt < 300; attempt++) {
      const gs = Array.from({ length: k }, () => []);
      shuffle(names).forEach((name, i) => gs[i % k].push(name));
      const bad = apart.filter(([a, b]) => gs.some((g) => g.includes(a) && g.includes(b))).length;
      if (bad < bestBad) { best = gs; bestBad = bad; if (!bad) break; }
    }
    return { groups: best, unresolved: bestBad };
  },
  render({ groups: gs, unresolved }) {
    return h('div', { class: 'report' },
      unresolved ? Notice('warn', tr(L(`${unresolved} "keep apart" rule(s) could not be satisfied.`, `تعذّر تحقيق ${unresolved} من قواعد الفصل.`))) : null,
      h('div', { class: 'group-grid' }, gs.map((g, i) => h('article', { class: 'card group' }, h('h4', null, `${tr(L('Group', 'المجموعة'))} ${i + 1}`, h('small', null, ` (${g.length})`)), h('ul', null, g.map((n) => h('li', { dir: 'auto' }, n)))))));
  },
  copy: ({ groups: gs }) => gs.map((g, i) => `Group ${i + 1}: ${g.join(', ')}`).join('\n'),
  downloads(d) { return [textDownload(this.copy(d), 'groups.txt')]; },
};

/* ======================= Class Timer ======================= */
let timerHandle = null;
function beep() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC();
    [0, 0.35, 0.7].forEach((d) => { const o = ac.createOscillator(); const g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(0.2, ac.currentTime + d); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d + 0.3); o.start(ac.currentTime + d); o.stop(ac.currentTime + d + 0.3); });
  } catch { /* audio not available */ }
}
const timer = {
  id: 'class-timer', category: 'classroom', icon: 'timer', ai: false,
  keywords: 'timer countdown stopwatch activity time clock',
  name: L('Activity Timer', 'مؤقّت الأنشطة'),
  desc: L('A big countdown timer with a sound alert for pair work, quizzes and games.', 'مؤقت تنازلي كبير مع تنبيه صوتي لعمل الأزواج والاختبارات والألعاب.'),
  action: L('Start timer', 'ابدأ المؤقت'), actionIcon: 'play', saveable: false, print: false,
  fields: [
    { id: 'minutes', type: 'number', default: 5, min: 0, max: 180, label: L('Minutes', 'الدقائق') },
    { id: 'seconds', type: 'number', default: 0, min: 0, max: 59, label: L('Seconds', 'الثواني') },
    { id: 'sound', type: 'checkbox', default: true, label: L('Play a sound when time is up', 'شغّل صوتًا عند انتهاء الوقت') },
  ],
  validate(v) { return (Number(v.minutes) || 0) * 60 + (Number(v.seconds) || 0) <= 0 ? L('Set a time greater than zero.', 'اضبط وقتًا أكبر من صفر.') : null; },
  async run(v) { return { total: (Number(v.minutes) || 0) * 60 + (Number(v.seconds) || 0), sound: v.sound }; },
  render({ total, sound }) {
    clearInterval(timerHandle);
    let left = total, running = true, endAt = Date.now() + total * 1000;
    const disp = h('div', { class: 'timer-display', role: 'timer', 'aria-live': 'off' });
    const bar = h('i', { style: { width: '100%' } });
    const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    const upd = () => { disp.textContent = fmt(left); bar.style.width = (total ? (left / total) * 100 : 0) + '%'; disp.classList.toggle('low', left <= 10 && left > 0); };
    const tick = () => {
      if (!running) return;
      left = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      upd();
      if (left <= 0) { clearInterval(timerHandle); running = false; disp.classList.add('done'); disp.textContent = tr(L("Time's up!", 'انتهى الوقت!')); if (sound) beep(); pb.querySelector('.btn-label').textContent = tr(L('Restart', 'إعادة')); }
    };
    const pb = Button({ label: tr(L('Pause', 'إيقاف مؤقت')), icon: 'pause', variant: 'primary', onClick: () => {
      if (left <= 0) { left = total; endAt = Date.now() + total * 1000; running = true; disp.classList.remove('done'); upd(); timerHandle = setInterval(tick, 250); pb.querySelector('.btn-label').textContent = tr(L('Pause', 'إيقاف مؤقت')); return; }
      if (running) { running = false; pb.querySelector('.btn-label').textContent = tr(L('Resume', 'متابعة')); }
      else { endAt = Date.now() + left * 1000; running = true; pb.querySelector('.btn-label').textContent = tr(L('Pause', 'إيقاف مؤقت')); }
    } });
    const add = (s) => Button({ label: (s > 0 ? '+' : '') + s + 's', size: 'sm', onClick: () => { left = Math.max(1, left + s); endAt = Date.now() + left * 1000; total = Math.max(total, left); upd(); } });
    upd(); timerHandle = setInterval(tick, 250);
    return h('div', { class: 'report timer' }, disp, h('div', { class: 'meter-bar big' }, bar), h('div', { class: 'timer-btns' }, pb, add(-30), add(30), add(60)));
  },
  copy: null,
};

/* ======================= Grade Calculator ======================= */
const gradeCalc = {
  id: 'grade-calculator', category: 'classroom', icon: 'calc', ai: false,
  keywords: 'grade score percentage average marks calculator weighted gradebook',
  name: L('Grade Calculator', 'حاسبة الدرجات'),
  desc: L('Convert scores to percentages and letter grades, with class statistics and a CSV export.', 'حوّل الدرجات إلى نسب مئوية وتقديرات مع إحصاءات الصف وتصدير CSV.'),
  action: L('Calculate', 'احسب'), actionIcon: 'calc', wide: true,
  fields: [
    { id: 'max', type: 'number', default: 100, min: 1, label: L('Maximum score', 'الدرجة العظمى') },
    { id: 'pass', type: 'number', default: 50, min: 0, max: 100, label: L('Passing percentage', 'نسبة النجاح') },
    { id: 'scores', type: 'textarea', required: true, rows: 9, label: L('Scores (Name, Score — one per line)', 'الدرجات (الاسم، الدرجة — في كل سطر)'), placeholder: L('Sara, 87\nOmar, 64\nLayla, 45', 'Sara, 87\nOmar, 64\nLayla, 45'), help: L('A line with only a number is also fine', 'يمكن كتابة الرقم فقط في السطر') },
  ],
  validate(v) {
    const rows = parseScores(v.scores);
    if (!rows.length) return L('No valid scores found. Use "Name, 85" on each line.', 'لم يتم العثور على درجات صالحة. استخدم "الاسم، 85" في كل سطر.');
    const bad = rows.find((r) => r.score > Number(v.max) || r.score < 0);
    return bad ? L(`"${bad.name}" has a score outside 0–${v.max}.`, `الدرجة عند "${bad.name}" خارج النطاق 0–${v.max}.`) : null;
  },
  async run(v) {
    const max = Number(v.max) || 100, pass = Number(v.pass) || 50;
    const rows = parseScores(v.scores).map((r) => ({ ...r, pct: (r.score / max) * 100 }));
    rows.forEach((r) => { r.letter = letter(r.pct); });
    const pcts = rows.map((r) => r.pct).sort((a, b) => a - b);
    const mean = pcts.reduce((a, b) => a + b, 0) / pcts.length;
    const median = pcts.length % 2 ? pcts[(pcts.length - 1) / 2] : (pcts[pcts.length / 2 - 1] + pcts[pcts.length / 2]) / 2;
    const sd = Math.sqrt(pcts.reduce((a, b) => a + (b - mean) ** 2, 0) / pcts.length);
    const dist = {}; rows.forEach((r) => { dist[r.letter] = (dist[r.letter] || 0) + 1; });
    return { rows, mean, median, sd, high: pcts[pcts.length - 1], low: pcts[0], passRate: (rows.filter((r) => r.pct >= pass).length / rows.length) * 100, dist, max, pass };
  },
  render(d) {
    const tone = (p) => (p >= 80 ? 'good' : p >= d.pass ? 'warn' : 'bad');
    return h('div', { class: 'report' },
      statGrid([[tr(L('Students', 'الطلاب')), fmtNumber(d.rows.length)], [tr(L('Average', 'المتوسط')), fmtNumber(d.mean, 1) + '%'], [tr(L('Median', 'الوسيط')), fmtNumber(d.median, 1) + '%'], [tr(L('Highest', 'الأعلى')), fmtNumber(d.high, 1) + '%'], [tr(L('Lowest', 'الأدنى')), fmtNumber(d.low, 1) + '%'], [tr(L('Std. deviation', 'الانحراف المعياري')), fmtNumber(d.sd, 1)]]),
      Meter(d.passRate, tr(L('Pass rate', 'نسبة النجاح')), d.passRate >= 70 ? 'good' : d.passRate >= 50 ? 'warn' : 'bad'),
      section(tr(L('Grade distribution', 'توزيع التقديرات')), h('div', { class: 'chips' }, ['A', 'B', 'C', 'D', 'F'].map((l) => Chip(`${l}: ${d.dist[l] || 0}`, l === 'F' ? 'bad' : l === 'A' ? 'good' : null)))),
      h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, [L('Student', 'الطالب'), L('Score', 'الدرجة'), '%', L('Grade', 'التقدير')].map((x) => h('th', null, typeof x === 'string' ? x : tr(x))))),
        h('tbody', null, d.rows.map((r) => h('tr', null, h('td', { dir: 'auto' }, r.name), h('td', null, `${r.score}/${d.max}`), h('td', null, fmtNumber(r.pct, 1) + '%'), h('td', null, Chip(r.letter, tone(r.pct)))))))));
  },
  copy: (d) => `Name\tScore\tPercent\tGrade\n` + d.rows.map((r) => `${r.name}\t${r.score}/${d.max}\t${r.pct.toFixed(1)}%\t${r.letter}`).join('\n') + `\n\nAverage ${d.mean.toFixed(1)}%  Median ${d.median.toFixed(1)}%  Pass rate ${d.passRate.toFixed(0)}%`,
  downloads(d) { return [{ label: L('CSV (Excel)', 'CSV (Excel)'), filename: 'grades.csv', blob: () => new Blob(['﻿' + 'Name,Score,Max,Percent,Grade\n' + d.rows.map((r) => [`"${r.name.replace(/"/g, '""')}"`, r.score, d.max, r.pct.toFixed(1), r.letter].join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }) }]; },
};
function letter(p) { return p >= 90 ? 'A' : p >= 80 ? 'B' : p >= 70 ? 'C' : p >= 60 ? 'D' : 'F'; }
function parseScores(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const m = l.match(/^(.*?)[\s,;:\t]+(-?\d+(?:[.,]\d+)?)\s*$/) || l.match(/^()(-?\d+(?:[.,]\d+)?)\s*$/);
    if (!m) return null;
    return { name: m[1].trim().replace(/[,;:]+$/, '') || `#${i + 1}`, score: Number(m[2].replace(',', '.')) };
  }).filter(Boolean);
}

export default [picker, groups, timer, gradeCalc];
