// File handling: lazy-loaded libraries, text extraction, PDF/DOCX/image creation. All client-side.
import { t } from './i18n.js';

/* ---------- lazy library loader ---------- */
const loaded = new Map();
function loadScript(src) {
  if (!loaded.has(src)) {
    loaded.set(src, new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { loaded.delete(src); reject(new Error('Failed to load ' + src)); };
      document.head.append(s);
    }));
  }
  return loaded.get(src);
}
export const libs = {
  async pdfjs() {
    await loadScript('/vendor/pdf.min.js');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js';
    return window.pdfjsLib;
  },
  async mammoth() { await loadScript('/vendor/mammoth.browser.min.js'); return window.mammoth; },
  async docx() { await loadScript('/vendor/docx.umd.js'); return window.docx; },
  async jspdf() { await loadScript('/vendor/jspdf.umd.min.js'); return window.jspdf.jsPDF; },
};

export const MAX_FILE = 25 * 1024 * 1024;
export const ext = (name) => (String(name).split('.').pop() || '').toLowerCase();
export const baseName = (name) => String(name).replace(/\.[^.]+$/, '');

/* ---------- PDF -> structured text ---------- */
/** Returns [{ paragraphs: string[] }] per page, preserving paragraph breaks heuristically. */
export async function extractPdf(file) {
  if (file.size > MAX_FILE) throw new Error('File is larger than 25 MB.');
  const pdfjs = await libs.pdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const rows = [];
    for (const it of content.items) {
      if (!('str' in it) || !it.str) continue;
      const y = it.transform[5], x = it.transform[4], hgt = it.height || Math.abs(it.transform[3]) || 10;
      let row = rows.find((r) => Math.abs(r.y - y) < Math.max(2, hgt * 0.4));
      if (!row) { row = { y, h: hgt, items: [] }; rows.push(row); }
      row.items.push({ x, s: it.str, w: it.width || 0 });
    }
    rows.sort((a, b) => b.y - a.y);
    const lines = rows.map((r) => {
      r.items.sort((a, b) => a.x - b.x);
      let s = '', prevEnd = null;
      for (const i of r.items) {
        if (prevEnd !== null && i.x - prevEnd > 1.5 && !s.endsWith(' ') && !i.s.startsWith(' ')) s += ' ';
        s += i.s; prevEnd = i.x + i.w;
      }
      return { text: s.replace(/\s+/g, ' ').trim(), y: r.y, h: r.h };
    }).filter((l) => l.text);
    const gaps = [];
    for (let i = 1; i < lines.length; i++) gaps.push(lines[i - 1].y - lines[i].y);
    const sorted = gaps.slice().sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 12;
    const paragraphs = [];
    let cur = '';
    lines.forEach((l, i) => {
      if (i > 0 && gaps[i - 1] > median * 1.55) { if (cur) paragraphs.push(cur); cur = l.text; }
      else cur = cur ? (cur.endsWith('-') ? cur.slice(0, -1) + l.text : cur + ' ' + l.text) : l.text;
    });
    if (cur) paragraphs.push(cur);
    pages.push({ paragraphs });
  }
  return pages;
}

/* ---------- any supported document -> plain text ---------- */
export async function readTextFromFile(file) {
  if (!file) throw new Error(t('err.fileRead'));
  if (file.size > MAX_FILE) throw new Error('File is larger than 25 MB.');
  const e = ext(file.name);
  try {
    let text = '';
    if (e === 'docx') {
      const mammoth = await libs.mammoth();
      text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    } else if (e === 'pdf') {
      const pages = await extractPdf(file);
      text = pages.map((p) => p.paragraphs.join('\n\n')).join('\n\n');
    } else if (e === 'rtf') {
      text = (await file.text()).replace(/\\par[d]?/g, '\n').replace(/\{\\[^{}]*\}/g, '').replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
    } else {
      text = await file.text();
    }
    text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) throw new Error(t('err.noText'));
    return text;
  } catch (err) {
    if (err && err.message && (err.message === t('err.noText') || err.message.includes('25 MB'))) throw err;
    console.error(err);
    throw new Error(t('err.fileRead'));
  }
}

/* ---------- PDF creation ---------- */
// block: { t: 'h1'|'h2'|'h3'|'p'|'li'|'space'|'hr'|'pagebreak', text }
const SIMPLE = /^[\u0000-ÿ‐-‟•…€™]*$/;
const RTL = /[֐-ࣿ]/;

export async function makePdf(blocks, { title } = {}) {
  const needsCanvas = blocks.some((b) => b.text && !SIMPLE.test(b.text));
  return needsCanvas ? pdfViaCanvas(blocks, title) : pdfViaText(blocks, title);
}

const STYLE = {
  h1: { size: 20, bold: true, lead: 26, after: 8 },
  h2: { size: 15, bold: true, lead: 20, after: 6, before: 8 },
  h3: { size: 12.5, bold: true, lead: 17, after: 3, before: 4 },
  p: { size: 11, bold: false, lead: 15.5, after: 6 },
  li: { size: 11, bold: false, lead: 15.5, after: 3, indent: 16 },
};

async function pdfViaText(blocks, title) {
  const JsPDF = await libs.jspdf();
  const doc = new JsPDF({ unit: 'pt', format: 'a4' });
  if (title) doc.setProperties({ title });
  const W = 595.28, H = 841.89, M = 56, maxW = W - 2 * M;
  let y = M;
  for (const b of blocks) {
    if (b.t === 'pagebreak') { doc.addPage(); y = M; continue; }
    if (b.t === 'space') { y += 10; continue; }
    if (b.t === 'hr') { doc.setDrawColor(200); doc.line(M, y, W - M, y); y += 10; continue; }
    const s = STYLE[b.t] || STYLE.p;
    y += s.before || 0;
    doc.setFont('helvetica', s.bold ? 'bold' : 'normal');
    doc.setFontSize(s.size);
    const indent = s.indent || 0;
    const text = b.t === 'li' ? b.text : b.text;
    const lines = doc.splitTextToSize(String(text), maxW - indent - (b.t === 'li' ? 10 : 0));
    lines.forEach((ln, i) => {
      if (y + s.lead > H - M) { doc.addPage(); y = M; }
      if (b.t === 'li' && i === 0) doc.text(b.bullet || '•', M + 4, y + s.size);
      doc.text(ln, M + indent + (b.t === 'li' ? 10 : 0) - (b.t === 'li' ? 0 : 0), y + s.size);
      y += s.lead;
    });
    y += s.after || 0;
  }
  return doc.output('blob');
}

async function pdfViaCanvas(blocks, title) {
  const JsPDF = await libs.jspdf();
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const PW = 595.28, PH = 841.89, M = 56, S = 2, maxW = PW - 2 * M;
  const family = '"Noto Sans Arabic","Segoe UI",Arial,"Helvetica Neue",sans-serif';
  const pages = [];
  let cv, ctx, y;
  const newPage = () => {
    cv = document.createElement('canvas'); cv.width = Math.round(PW * S); cv.height = Math.round(PH * S);
    ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.scale(S, S); ctx.fillStyle = '#111'; y = M; pages.push(cv);
  };
  newPage();
  const wrap = (text, width) => {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width <= width) { line = test; continue; }
        if (line) out.push(line);
        if (ctx.measureText(word).width > width) { // very long word: split by characters
          let chunk = '';
          for (const ch of word) { if (ctx.measureText(chunk + ch).width > width) { out.push(chunk); chunk = ch; } else chunk += ch; }
          line = chunk;
        } else line = word;
      }
      out.push(line);
    }
    return out;
  };
  for (const b of blocks) {
    if (b.t === 'pagebreak') { newPage(); continue; }
    if (b.t === 'space') { y += 10; continue; }
    if (b.t === 'hr') { ctx.strokeStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(PW - M, y); ctx.stroke(); y += 10; continue; }
    const s = STYLE[b.t] || STYLE.p;
    y += s.before || 0;
    ctx.font = `${s.bold ? '700 ' : '400 '}${s.size}px ${family}`;
    const rtl = RTL.test(b.text);
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = rtl ? 'right' : 'left';
    ctx.textBaseline = 'alphabetic';
    const indent = s.indent || 0;
    const lines = wrap(b.text, maxW - indent - (b.t === 'li' ? 10 : 0));
    lines.forEach((ln, i) => {
      if (y + s.lead > PH - M) { newPage(); ctx.font = `${s.bold ? '700 ' : '400 '}${s.size}px ${family}`; ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.textAlign = rtl ? 'right' : 'left'; }
      const x = rtl ? PW - M - indent : M + indent + (b.t === 'li' ? 10 : 0);
      if (b.t === 'li' && i === 0) ctx.fillText(b.bullet || '•', rtl ? PW - M : M + 2, y + s.size);
      ctx.fillText(ln, x, y + s.size);
      y += s.lead;
    });
    y += s.after || 0;
  }
  const doc = new JsPDF({ unit: 'pt', format: 'a4' });
  if (title) doc.setProperties({ title });
  pages.forEach((c, i) => {
    if (i) doc.addPage();
    doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, PW, PH);
  });
  return doc.output('blob');
}

/* ---------- DOCX creation ---------- */
export async function makeDocx(blocks) {
  const d = await libs.docx();
  const kids = [];
  const heading = { h1: d.HeadingLevel.HEADING_1, h2: d.HeadingLevel.HEADING_2, h3: d.HeadingLevel.HEADING_3 };
  for (const b of blocks) {
    if (b.t === 'pagebreak') { kids.push(new d.Paragraph({ children: [new d.PageBreak()] })); continue; }
    if (b.t === 'space') { kids.push(new d.Paragraph({})); continue; }
    if (b.t === 'hr') { kids.push(new d.Paragraph({ border: { bottom: { style: d.BorderStyle.SINGLE, size: 6, color: 'BBBBBB', space: 1 } } })); continue; }
    const rtl = RTL.test(b.text || '');
    const opts = {
      children: [new d.TextRun({ text: String(b.text || ''), bold: b.bold || undefined })],
      bidirectional: rtl || undefined,
      pageBreakBefore: b.pageBreakBefore || undefined,
      spacing: { after: 120 },
    };
    if (heading[b.t]) opts.heading = heading[b.t];
    if (b.t === 'li') opts.bullet = { level: 0 };
    kids.push(new d.Paragraph(opts));
  }
  const doc = new d.Document({ sections: [{ children: kids.length ? kids : [new d.Paragraph('')] }] });
  return d.Packer.toBlob(doc);
}

/* ---------- Word -> blocks (keeps headings, lists, paragraphs, tables as text) ---------- */
export async function docxToBlocks(file) {
  const mammoth = await libs.mammoth();
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { ignoreEmptyParagraphs: true });
  const dom = new DOMParser().parseFromString(html, 'text/html');
  const blocks = [];
  const walk = (node) => {
    for (const el of node.children) {
      const tag = el.tagName.toLowerCase();
      const text = el.textContent.replace(/\s+/g, ' ').trim();
      if (/^h[1-6]$/.test(tag)) { if (text) blocks.push({ t: tag === 'h1' ? 'h1' : tag === 'h2' ? 'h2' : 'h3', text }); }
      else if (tag === 'p') { if (text) blocks.push({ t: 'p', text }); }
      else if (tag === 'ul' || tag === 'ol') {
        [...el.children].forEach((li, i) => { const tx = li.textContent.replace(/\s+/g, ' ').trim(); if (tx) blocks.push({ t: 'li', text: tx, bullet: tag === 'ol' ? (i + 1) + '.' : '•' }); });
      } else if (tag === 'table') {
        [...el.querySelectorAll('tr')].forEach((tr) => {
          const row = [...tr.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join('  |  ');
          if (row.replace(/[|\s]/g, '')) blocks.push({ t: 'p', text: row });
        });
        blocks.push({ t: 'space' });
      } else if (el.children.length) walk(el);
      else if (text) blocks.push({ t: 'p', text });
    }
  };
  walk(dom.body);
  if (!blocks.length) throw new Error(t('err.noText'));
  return blocks;
}

export function textToBlocks(text) {
  return String(text).replace(/\r\n?/g, '\n').split(/\n{2,}/).map((p) => p.replace(/\n/g, ' ').trim()).filter(Boolean).map((p) => ({ t: 'p', text: p }));
}

/* ---------- Images ---------- */
export async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(t('err.fileRead')));
      img.src = url;
    });
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}

export async function convertImage(file, mime, quality = 0.92) {
  const bmp = await loadBitmap(file);
  const w = bmp.width || bmp.naturalWidth, hh = bmp.height || bmp.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = hh;
  const ctx = canvas.getContext('2d');
  if (mime === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, hh); }
  ctx.drawImage(bmp, 0, 0);
  const blob = await new Promise((res) => canvas.toBlob(res, mime, quality));
  if (!blob) throw new Error(t('err.fileRead'));
  if (blob.type !== mime) throw new Error(`This browser cannot encode ${mime.split('/')[1].toUpperCase()}. Try PNG or JPG.`);
  return blob;
}

export async function imagesToPdf(files) {
  const JsPDF = await libs.jspdf();
  let doc = null;
  for (const f of files) {
    const bmp = await loadBitmap(f);
    const w = bmp.width || bmp.naturalWidth, hh = bmp.height || bmp.naturalHeight;
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = hh;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, hh); ctx.drawImage(bmp, 0, 0);
    const data = canvas.toDataURL('image/jpeg', 0.92);
    const landscape = w > hh;
    if (!doc) doc = new JsPDF({ unit: 'pt', format: 'a4', orientation: landscape ? 'l' : 'p' });
    else doc.addPage('a4', landscape ? 'l' : 'p');
    const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
    const m = 24, scale = Math.min((pw - 2 * m) / w, (ph - 2 * m) / hh);
    doc.addImage(data, 'JPEG', (pw - w * scale) / 2, (ph - hh * scale) / 2, w * scale, hh * scale);
  }
  return doc.output('blob');
}
