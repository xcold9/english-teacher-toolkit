// Pure text-analysis helpers (no DOM, no network): used by several tools and unit-testable in Node.

export function words(text) {
  return String(text || '').match(/[A-Za-zÀ-ɏ]+(?:['’-][A-Za-zÀ-ɏ]+)*/g) || [];
}

export function sentences(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  // split on . ! ? followed by space + capital/quote/digit; protect common abbreviations
  const protectedText = clean
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e)\./g, (m) => m.replace('.', '\u0001'))
    .replace(/(\d)\.(\d)/g, '$1\u0001$2');
  const parts = protectedText.split(/(?<=[.!?…]["')\]]?)\s+(?=["'(\[]?[A-Z0-9])/);
  return parts.map((s) => s.replace(/\u0001/g, '.').trim()).filter(Boolean);
}

export function countSyllables(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const m = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}

export function readability(text) {
  const ws = words(text);
  const ss = sentences(text);
  const W = ws.length, S = Math.max(ss.length, 1);
  const syl = ws.reduce((a, w) => a + countSyllables(w), 0);
  const chars = ws.reduce((a, w) => a + w.replace(/[^A-Za-z]/g, '').length, 0);
  const complex = ws.filter((w) => countSyllables(w) >= 3).length;
  if (!W) return null;
  const wps = W / S, spw = syl / W;
  const fre = 206.835 - 1.015 * wps - 84.6 * spw;
  const fk = 0.39 * wps + 11.8 * spw - 15.59;
  const fog = 0.4 * (wps + 100 * (complex / W));
  const smog = S >= 3 ? 1.043 * Math.sqrt(complex * (30 / S)) + 3.1291 : null;
  const cli = 0.0588 * (chars / W * 100) - 0.296 * (S / W * 100) - 15.8;
  const ari = 4.71 * (chars / W) + 0.5 * wps - 21.43;
  return { words: W, sentences: S, syllables: syl, chars, complex, wordsPerSentence: wps, syllablesPerWord: spw, fre, fk, fog, smog, cli, ari, avgWordLength: chars / W };
}

export function gradeToCefr(grade, fre) {
  // Approximate mapping from US grade level / Flesch score to CEFR for teaching use.
  if (grade <= 2 || fre >= 90) return 'A1';
  if (grade <= 5 || fre >= 80) return 'A2';
  if (grade <= 8 || fre >= 65) return 'B1';
  if (grade <= 11 || fre >= 50) return 'B2';
  if (grade <= 14 || fre >= 30) return 'C1';
  return 'C2';
}

export function freLabel(fre) {
  if (fre >= 90) return { en: 'Very easy', ar: 'سهل جدًا' };
  if (fre >= 80) return { en: 'Easy', ar: 'سهل' };
  if (fre >= 70) return { en: 'Fairly easy', ar: 'سهل نسبيًا' };
  if (fre >= 60) return { en: 'Standard', ar: 'متوسط' };
  if (fre >= 50) return { en: 'Fairly difficult', ar: 'صعب نسبيًا' };
  if (fre >= 30) return { en: 'Difficult', ar: 'صعب' };
  return { en: 'Very difficult', ar: 'صعب جدًا' };
}

export function stdev(arr) {
  if (arr.length < 2) return 0;
  const m = arr.reduce((a, b) => a + b, 0) / arr.length;
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length);
}

/** Stylometric signals commonly discussed for AI-text screening. Descriptive only, never proof. */
export function styleMetrics(text) {
  const ws = words(text).map((w) => w.toLowerCase());
  const ss = sentences(text);
  const lens = ss.map((s) => words(s).length).filter(Boolean);
  const mean = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0;
  const burst = mean ? stdev(lens) / mean : 0; // coefficient of variation of sentence length
  const uniq = new Set(ws);
  const ttr = ws.length ? uniq.size / ws.length : 0;
  // moving-window TTR (more stable than raw TTR for long texts)
  let mattr = ttr;
  if (ws.length > 100) {
    const win = 50; let sum = 0, n = 0;
    for (let i = 0; i + win <= ws.length; i += 10) { sum += new Set(ws.slice(i, i + win)).size / win; n++; }
    mattr = sum / n;
  }
  const transitions = ['moreover', 'furthermore', 'additionally', 'in conclusion', 'overall', 'ultimately', 'in summary', 'consequently', 'therefore', 'thus', 'nevertheless', 'notably', 'importantly', 'it is important to note', 'in today\'s', 'delve', 'tapestry', 'multifaceted', 'plays a crucial role', 'plays a pivotal role', 'a testament to', 'in the realm of', 'navigate the complexities', 'underscores', 'fostering', 'landscape'];
  const lower = ' ' + String(text).toLowerCase() + ' ';
  let tCount = 0;
  const found = [];
  for (const p of transitions) {
    const re = new RegExp('\\b' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g');
    const c = (lower.match(re) || []).length;
    if (c) { tCount += c; found.push(p + (c > 1 ? ` ×${c}` : '')); }
  }
  const starts = ss.map((s) => (words(s)[0] || '').toLowerCase());
  const startCounts = {}; starts.forEach((w) => { startCounts[w] = (startCounts[w] || 0) + 1; });
  const maxStart = Math.max(0, ...Object.values(startCounts));
  const contractions = (String(text).match(/\b\w+['’](?:t|s|re|ve|ll|d|m)\b/gi) || []).length;
  const firstPerson = (ws.filter((w) => ['i', 'my', 'me', 'we', 'our'].includes(w)) || []).length;
  const commas = (String(text).match(/,/g) || []).length;
  const typos = 0;
  return {
    words: ws.length, sentences: ss.length, meanSentence: mean, burstiness: burst, ttr, mattr,
    transitionHits: tCount, transitionsFound: found, transitionRate: ws.length ? (tCount / ws.length) * 100 : 0,
    repeatedStartShare: ss.length ? maxStart / ss.length : 0, contractions, firstPerson,
    commaRate: ss.length ? commas / ss.length : 0, typos,
    shortestSentence: lens.length ? Math.min(...lens) : 0, longestSentence: lens.length ? Math.max(...lens) : 0,
  };
}
