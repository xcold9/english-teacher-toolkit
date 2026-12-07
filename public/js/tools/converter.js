// Tool: File Converter. Real in-browser conversion; files are never uploaded.
import { h, Notice, Button, downloadBlob, fmtSize, Chip } from '../ui.js';
import { icon } from '../icons.js';
import { t } from '../i18n.js';
import {
  extractPdf, readTextFromFile, makePdf, makeDocx, docxToBlocks, textToBlocks, convertImage, imagesToPdf, baseName, ext,
} from '../files.js';

const IMG = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'avif', 'ico'];

const MODES = {
  pdf2docx: { from: ['pdf'], label: { en: 'PDF → Word (.docx)', ar: 'PDF ← Word (.docx)' } },
  docx2pdf: { from: ['docx'], label: { en: 'Word (.docx) → PDF', ar: 'Word (.docx) ← PDF' } },
  docx2txt: { from: ['docx'], label: { en: 'Word (.docx) → TXT', ar: 'Word (.docx) ← TXT' } },
  txt2pdf: { from: ['txt', 'md', 'csv'], label: { en: 'TXT → PDF', ar: 'TXT ← PDF' } },
  pdf2txt: { from: ['pdf'], label: { en: 'PDF → TXT', ar: 'PDF ← TXT' } },
  txt2docx: { from: ['txt', 'md', 'csv'], label: { en: 'TXT → Word (.docx)', ar: 'TXT ← Word (.docx)' } },
  img2img: { from: IMG, label: { en: 'Image → PNG / JPG / WebP', ar: 'صورة ← PNG / JPG / WebP' } },
  img2pdf: { from: IMG, label: { en: 'Images → one PDF', ar: 'صور ← ملف PDF واحد' } },
};
// Arabic labels: arrows are written so the visual order stays "source to target" in RTL.
MODES.pdf2docx.label.ar = 'من PDF إلى Word (.docx)';
MODES.docx2pdf.label.ar = 'من Word (.docx) إلى PDF';
MODES.docx2txt.label.ar = 'من Word (.docx) إلى TXT';
MODES.txt2pdf.label.ar = 'من TXT إلى PDF';
MODES.pdf2txt.label.ar = 'من PDF إلى TXT';
MODES.txt2docx.label.ar = 'من TXT إلى Word (.docx)';
MODES.img2img.label.ar = 'تحويل الصور إلى PNG / JPG / WebP';
MODES.img2pdf.label.ar = 'دمج الصور في ملف PDF واحد';

const IMG_OUT = { png: ['image/png', 'png'], jpeg: ['image/jpeg', 'jpg'], webp: ['image/webp', 'webp'] };
const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain;charset=utf-8' };

export default [{
  id: 'file-converter',
  category: 'files',
  icon: 'convert',
  ai: false,
  keywords: 'pdf word docx txt image png jpg webp convert upload download',
  name: { en: 'File Converter', ar: 'محوّل الملفات' },
  desc: { en: 'Convert PDF, Word, TXT and images, right in your browser.', ar: 'حوّل ملفات PDF وWord وTXT والصور مباشرة داخل متصفحك.' },
  action: { en: 'Convert', ar: 'تحويل' },
  actionIcon: 'convert',
  saveable: false,
  print: false,
  fields: [
    {
      id: 'mode', type: 'select', default: 'pdf2docx', label: { en: 'Conversion', ar: 'نوع التحويل' },
      options: Object.entries(MODES).map(([value, m]) => ({ value, label: m.label })),
    },
    {
      id: 'files', type: 'file', multiple: true, required: false, label: { en: 'Files', ar: 'الملفات' },
      accept: '.pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.avif,.ico',
      acceptLabel: 'PDF · DOCX · TXT · PNG · JPG · WebP · GIF · BMP · SVG · AVIF',
    },
    {
      id: 'text', type: 'textarea', rows: 5, label: { en: 'Or paste text (for TXT → PDF / Word)', ar: 'أو الصق نصًا (لتحويل TXT إلى PDF / Word)' },
      placeholder: { en: 'Paste text here if you do not have a .txt file…', ar: 'الصق النص هنا إن لم يكن لديك ملف .txt…' },
    },
    {
      id: 'imgFormat', type: 'select', default: 'png', label: { en: 'Image output format', ar: 'صيغة إخراج الصور' },
      options: [{ value: 'png', label: { en: 'PNG (lossless)', ar: 'PNG (بدون فقد)' } }, { value: 'jpeg', label: { en: 'JPG (smaller)', ar: 'JPG (أصغر حجمًا)' } }, { value: 'webp', label: { en: 'WebP (smallest)', ar: 'WebP (الأصغر)' } }],
    },
    { id: 'quality', type: 'range', min: 40, max: 100, step: 1, default: 92, unit: '%', label: { en: 'Image quality (JPG / WebP)', ar: 'جودة الصورة (JPG / WebP)' } },
  ],
  validate(v) {
    const m = MODES[v.mode];
    const files = v.files || [];
    const textMode = v.mode === 'txt2pdf' || v.mode === 'txt2docx';
    if (!files.length && !(textMode && String(v.text || '').trim())) {
      return { en: textMode ? 'Upload a .txt file or paste some text.' : 'Please upload at least one file.', ar: textMode ? 'ارفع ملف .txt أو الصق نصًا.' : 'يرجى رفع ملف واحد على الأقل.' };
    }
    const bad = files.find((f) => !m.from.includes(ext(f.name)));
    if (bad) return { en: `"${bad.name}" does not match this conversion. Expected: ${m.from.join(', ').toUpperCase()}.`, ar: `الملف "${bad.name}" لا يناسب هذا التحويل. الصيغ المطلوبة: ${m.from.join(', ').toUpperCase()}.` };
    return null;
  },
  async run(v) {
    const files = v.files || [];
    const out = [];
    const notes = [];
    let text = null;
    const single = files[0];
    switch (v.mode) {
      case 'pdf2docx': {
        for (const f of files) {
          const pages = await extractPdf(f);
          const blocks = [];
          pages.forEach((p, i) => p.paragraphs.forEach((para, j) => blocks.push({ t: 'p', text: para, pageBreakBefore: i > 0 && j === 0 })));
          if (!blocks.length) throw new Error(t('err.noText'));
          out.push({ name: baseName(f.name) + '.docx', blob: await makeDocx(blocks), type: 'docx', from: f.name });
        }
        notes.push({ en: 'Text and paragraphs are converted. Images, tables and exact page layout are not preserved.', ar: 'يتم تحويل النص والفقرات. لا يتم الحفاظ على الصور والجداول والتنسيق الدقيق للصفحات.' });
        break;
      }
      case 'docx2pdf': {
        for (const f of files) {
          const blocks = await docxToBlocks(f);
          out.push({ name: baseName(f.name) + '.pdf', blob: await makePdf(blocks, { title: baseName(f.name) }), type: 'pdf', from: f.name });
        }
        notes.push({ en: 'Headings, paragraphs, lists and tables (as text) are converted. Images and advanced formatting are not included.', ar: 'يتم تحويل العناوين والفقرات والقوائم والجداول (كنص). لا تُضمَّن الصور والتنسيقات المتقدمة.' });
        break;
      }
      case 'docx2txt': {
        for (const f of files) {
          const txt = await readTextFromFile(f);
          text = txt;
          out.push({ name: baseName(f.name) + '.txt', blob: new Blob([txt], { type: MIME.txt }), type: 'txt', from: f.name });
        }
        break;
      }
      case 'pdf2txt': {
        for (const f of files) {
          const txt = await readTextFromFile(f);
          text = txt;
          out.push({ name: baseName(f.name) + '.txt', blob: new Blob([txt], { type: MIME.txt }), type: 'txt', from: f.name });
        }
        break;
      }
      case 'txt2pdf':
      case 'txt2docx': {
        const sources = files.length ? files : [{ name: 'text.txt', _text: v.text }];
        for (const f of sources) {
          const txt = f._text !== undefined ? String(f._text) : await f.text();
          if (!txt.trim()) throw new Error(t('err.noText'));
          const blocks = textToBlocks(txt);
          if (v.mode === 'txt2pdf') out.push({ name: baseName(f.name) + '.pdf', blob: await makePdf(blocks, { title: baseName(f.name) }), type: 'pdf', from: f.name });
          else out.push({ name: baseName(f.name) + '.docx', blob: await makeDocx(blocks), type: 'docx', from: f.name });
        }
        if (v.mode === 'txt2pdf') notes.push({ en: 'Arabic and other non-Latin text is rendered as page images so it displays correctly (not selectable).', ar: 'يتم عرض النص العربي وغير اللاتيني كصور للصفحات ليظهر بشكل صحيح (غير قابل للتحديد).' });
        break;
      }
      case 'img2img': {
        const [mime, extn] = IMG_OUT[v.imgFormat] || IMG_OUT.png;
        for (const f of files) {
          const blob = await convertImage(f, mime, (v.quality || 92) / 100);
          out.push({ name: baseName(f.name) + '.' + extn, blob, type: 'image', from: f.name });
        }
        break;
      }
      case 'img2pdf': {
        out.push({ name: files.length === 1 ? baseName(single.name) + '.pdf' : 'images.pdf', blob: await imagesToPdf(files), type: 'pdf', from: files.map((f) => f.name).join(', ') });
        break;
      }
      default: throw new Error('Unknown conversion');
    }
    return { out, notes, text, previews: v.mode === 'img2img' ? out.map((o) => URL.createObjectURL(o.blob)) : [] };
  },
  render(data) {
    const wrap = h('div', { class: 'convert-result' },
      Notice('success', h('b', null, { en: 'Conversion complete', ar: 'اكتمل التحويل' }[document.documentElement.lang] || 'Conversion complete')));
    data.out.forEach((o, i) => {
      wrap.append(h('div', { class: 'file-card' },
        data.previews[i] ? h('img', { src: data.previews[i], alt: '', class: 'file-thumb' }) : h('span', { class: 'tc-icon sm' }, icon('file', 20)),
        h('div', { class: 'file-meta' }, h('b', { dir: 'auto' }, o.name), h('div', { class: 'muted small' }, fmtSize(o.blob.size), ' · ', Chip(o.type.toUpperCase()))),
        Button({ label: t('saved.download').replace(' .txt', ''), icon: 'download', variant: 'primary', size: 'sm', onClick: () => downloadBlob(o.blob, o.name) })));
    });
    if (data.out.length > 1) {
      wrap.append(Button({ label: document.documentElement.lang === 'ar' ? 'تنزيل الكل' : 'Download all', icon: 'download', onClick: async () => { for (const o of data.out) { downloadBlob(o.blob, o.name); await new Promise((r) => setTimeout(r, 400)); } } }));
    }
    const ar = document.documentElement.lang === 'ar';
    data.notes.forEach((n) => wrap.append(Notice('info', ar ? n.ar : n.en)));
    if (data.text) wrap.append(h('pre', { class: 'preview-text', dir: 'auto' }, data.text.slice(0, 3000) + (data.text.length > 3000 ? '\n…' : '')));
    return wrap;
  },
  copy: (data) => data.text || null,
  downloads: (data) => (data.out.length > 1 ? [] : []),
}];
