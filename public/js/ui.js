// Reusable UI building blocks: DOM helper, buttons, toasts, markdown, fields, tool cards.
import { icon } from './icons.js';
import { t, tr } from './i18n.js';
import { isFavorite, toggleFavorite } from './state.js';

/* ---------- DOM helper ---------- */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  append(el, children);
  return el;
}
export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function uid() { return 'f' + Math.random().toString(36).slice(2, 9); }

/* ---------- Buttons ---------- */
export function Button({ label, icon: ic, variant = 'secondary', size = 'md', onClick, title, disabled, type = 'button', block } = {}) {
  const btn = h('button', {
    type,
    class: `btn btn-${variant} btn-${size}${block ? ' btn-block' : ''}`,
    title: title || null,
    disabled: disabled || null,
    onclick: onClick,
  });
  if (ic) btn.append(icon(ic, size === 'sm' ? 16 : 18));
  if (label) btn.append(h('span', { class: 'btn-label' }, label));
  return btn;
}

export function IconButton({ icon: ic, label, onClick, active }) {
  return h('button', { type: 'button', class: 'icon-btn' + (active ? ' active' : ''), 'aria-label': label, title: label, onclick: onClick }, icon(ic, 20));
}

/* ---------- Feedback ---------- */
export function toast(message, kind = 'success', ms = 3200) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const ic = kind === 'error' ? 'alert' : kind === 'info' ? 'info' : 'check';
  const el = h('div', { class: `toast toast-${kind}` }, icon(ic, 18), h('span', { dir: 'auto' }, message));
  host.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 250); }, ms);
}

export function Spinner(label) {
  return h('div', { class: 'loading' },
    h('div', { class: 'spinner', role: 'progressbar', 'aria-label': label || t('ws.running') }),
    h('div', { class: 'loading-text' }, label || t('ws.running')),
    h('div', { class: 'skeleton-stack', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
}

export function Notice(kind, children) {
  const ic = kind === 'error' ? 'alert' : kind === 'warn' ? 'alert' : kind === 'success' ? 'checkcircle' : 'info';
  return h('div', { class: `notice notice-${kind}`, role: kind === 'error' ? 'alert' : null }, icon(ic, 18), h('div', null, children));
}

export function Chip(text, tone) { return h('span', { class: 'chip' + (tone ? ' chip-' + tone : '') }, text); }

export function Meter(percent, label, tone) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  return h('div', { class: 'meter' + (tone ? ' meter-' + tone : '') },
    h('div', { class: 'meter-top' }, h('span', null, label || ''), h('b', null, p + '%')),
    h('div', { class: 'meter-bar' }, h('i', { style: { width: p + '%' } })));
}

/* ---------- Clipboard / download ---------- */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(t('toast.copied'));
    return true;
  } catch {
    try {
      const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
      ta.value = text; document.body.append(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      if (ok) { toast(t('toast.copied')); return true; }
    } catch { /* fall through */ }
    toast(t('toast.copyFail'), 'error');
    return false;
  }
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
  toast(t('toast.downloaded'), 'info', 1800);
}

/* ---------- Markdown (safe: input is escaped first) ---------- */
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');
}
export function mdToHtml(src) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let list = null; // 'ul' | 'ol'
  let para = [];
  const flushPara = () => { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } };
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) { flushPara(); closeList(); continue; }
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { flushPara(); closeList(); const n = Math.min(m[1].length + 1, 5); out.push(`<h${n}>${inline(m[2])}</h${n}>`); continue; }
    if (/^\s*([-*_])\1\1+\s*$/.test(line)) { flushPara(); closeList(); out.push('<hr>'); continue; }
    if (line.startsWith('>')) { flushPara(); closeList(); out.push('<blockquote>' + inline(line.replace(/^>\s?/, '')) + '</blockquote>'); continue; }
    if (line.includes('|') && lines[i + 1] && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flushPara(); closeList();
      const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const head = cells(line); i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(cells(lines[i])); i++; }
      i--;
      out.push('<div class="table-wrap"><table><thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>' +
        rows.map((r) => '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>');
      continue;
    }
    if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) { flushPara(); if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(m[1]) + '</li>'); continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(m[1]) + '</li>'); continue; }
    closeList(); para.push(line.trim());
  }
  flushPara(); closeList();
  return out.join('');
}
export function Markdown(src) { return h('div', { class: 'md', dir: 'auto', html: mdToHtml(src) }); }

/* ---------- Form fields ---------- */
function labelRow(spec, forId) {
  return h('div', { class: 'field-head' },
    h('label', { for: forId, class: 'field-label' }, tr(spec.label), spec.required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    spec.help ? h('span', { class: 'field-help' }, tr(spec.help)) : null);
}

/**
 * Build a field from a declarative spec. Returns { el, get(), set(v) }.
 * Supported types: text, textarea (optional upload:true), select, number, range, checkbox, file.
 */
export function createField(spec, initial, onChange, ctx) {
  const id = uid();
  const emit = (v) => onChange && onChange(spec.id, v);
  let value = initial !== undefined ? initial : spec.default;
  const wrap = h('div', { class: `field field-${spec.type}${spec.wide ? ' field-wide' : ''}` });

  if (spec.type === 'textarea') {
    const ta = h('textarea', { id, rows: spec.rows || 8, placeholder: tr(spec.placeholder) || '', dir: 'auto', spellcheck: spec.spellcheck === false ? 'false' : 'true' });
    ta.value = value ?? '';
    const counter = h('span', { class: 'counter' });
    const upd = () => {
      const words = (ta.value.trim().match(/\S+/g) || []).length;
      counter.textContent = t('ws.words', { n: words }) + ' · ' + t('ws.chars', { n: ta.value.length });
    };
    ta.addEventListener('input', () => { value = ta.value; upd(); emit(value); });
    upd();
    const head = labelRow(spec, id);
    if (spec.upload) {
      const input = h('input', { type: 'file', accept: '.txt,.md,.docx,.pdf,.rtf,.csv', hidden: true });
      input.addEventListener('change', async () => {
        const f = input.files && input.files[0];
        if (!f) return;
        try {
          const { readTextFromFile } = await import('./files.js');
          const txt = await readTextFromFile(f);
          ta.value = txt; value = txt; upd(); emit(value);
          toast(t('toast.fileLoaded', { name: f.name }));
        } catch (e) { toast(e.message || t('err.fileRead'), 'error'); }
        input.value = '';
      });
      head.append(Button({ label: t('ws.upload'), icon: 'upload', size: 'sm', variant: 'ghost', onClick: () => input.click() }), input);
    }
    wrap.append(head, ta, counter);
    return { el: wrap, get: () => ta.value, set: (v) => { ta.value = v ?? ''; value = ta.value; upd(); } };
  }

  if (spec.type === 'select') {
    const sel = h('select', { id });
    const opts = typeof spec.options === 'function' ? spec.options(ctx) : spec.options;
    for (const o of opts) sel.append(h('option', { value: o.value }, tr(o.label)));
    if (value === undefined && opts[0]) value = opts[0].value;
    sel.value = value;
    sel.addEventListener('change', () => { value = sel.value; emit(value); spec.onChange && spec.onChange(value); });
    wrap.append(labelRow(spec, id), sel);
    return { el: wrap, get: () => sel.value, set: (v) => { sel.value = v; value = v; } };
  }

  if (spec.type === 'number' || spec.type === 'text') {
    const inp = h('input', {
      id, type: spec.type === 'number' ? 'number' : 'text', dir: 'auto',
      placeholder: tr(spec.placeholder) || '',
      min: spec.min ?? null, max: spec.max ?? null, step: spec.step ?? null,
    });
    inp.value = value ?? '';
    inp.addEventListener('input', () => { value = spec.type === 'number' ? (inp.value === '' ? '' : Number(inp.value)) : inp.value; emit(value); });
    wrap.append(labelRow(spec, id), inp);
    return { el: wrap, get: () => (spec.type === 'number' ? (inp.value === '' ? '' : Number(inp.value)) : inp.value), set: (v) => { inp.value = v ?? ''; value = v; } };
  }

  if (spec.type === 'range') {
    const out = h('output', { class: 'range-out' });
    const inp = h('input', { id, type: 'range', min: spec.min ?? 0, max: spec.max ?? 100, step: spec.step ?? 1 });
    inp.value = value ?? spec.min ?? 0;
    const upd = () => { out.textContent = inp.value + (spec.unit || ''); };
    inp.addEventListener('input', () => { value = Number(inp.value); upd(); emit(value); });
    upd();
    wrap.append(labelRow(spec, id), h('div', { class: 'range-row' }, inp, out));
    return { el: wrap, get: () => Number(inp.value), set: (v) => { inp.value = v; value = v; upd(); } };
  }

  if (spec.type === 'checkbox') {
    const cb = h('input', { id, type: 'checkbox' });
    cb.checked = !!value;
    cb.addEventListener('change', () => { value = cb.checked; emit(value); });
    wrap.append(h('label', { class: 'check', for: id }, cb, h('span', null, tr(spec.label))));
    return { el: wrap, get: () => cb.checked, set: (v) => { cb.checked = !!v; value = !!v; } };
  }

  if (spec.type === 'file') {
    let files = Array.isArray(value) ? value : [];
    const input = h('input', { id, type: 'file', hidden: true, accept: spec.accept || null, multiple: spec.multiple || null });
    const list = h('ul', { class: 'file-list' });
    const drop = h('div', { class: 'dropzone', tabindex: '0', role: 'button' },
      icon('upload', 28), h('div', { class: 'dz-title' }, t('ws.dropHere')),
      spec.accept ? h('div', { class: 'dz-sub' }, spec.acceptLabel || spec.accept) : null);
    const render = () => {
      clear(list);
      files.forEach((f, i) => list.append(h('li', null,
        icon('file', 16), h('span', { class: 'fname', dir: 'auto' }, f.name), h('span', { class: 'fsize' }, fmtSize(f.size)),
        h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': t('ws.remove'), title: t('ws.remove'), onclick: () => { files = files.filter((_, j) => j !== i); value = files; emit(files); render(); } }, icon('x', 14)))));
    };
    const take = (fl) => {
      const arr = Array.from(fl || []);
      files = spec.multiple ? files.concat(arr) : arr.slice(0, 1);
      value = files; emit(files); render();
      spec.onFiles && spec.onFiles(files);
    };
    drop.addEventListener('click', () => input.click());
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files); });
    input.addEventListener('change', () => { take(input.files); input.value = ''; });
    render();
    wrap.append(labelRow(spec, id), drop, input, list);
    return { el: wrap, get: () => files, set: (v) => { files = Array.isArray(v) ? v : []; value = files; render(); } };
  }

  throw new Error('Unknown field type ' + spec.type);
}

export function fmtSize(n) {
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}

/* ---------- Tool card ---------- */
export const CATEGORIES = ['files', 'writing', 'reading', 'create', 'classroom', 'text'];

export function ToolCard(tool, { onOpen, onFavChange } = {}) {
  const fav = isFavorite(tool.id);
  const star = h('button', {
    type: 'button', class: 'star' + (fav ? ' on' : ''), 'aria-pressed': String(fav),
    'aria-label': fav ? t('card.unfav') : t('card.fav'), title: fav ? t('card.unfav') : t('card.fav'),
    onclick: (e) => {
      e.stopPropagation();
      const on = toggleFavorite(tool.id);
      star.classList.toggle('on', on);
      star.setAttribute('aria-pressed', String(on));
      star.setAttribute('aria-label', on ? t('card.unfav') : t('card.fav'));
      star.replaceChildren(icon('star', 18, on));
      toast(on ? t('toast.favAdded') : t('toast.favRemoved'), 'info', 1800);
      onFavChange && onFavChange(tool.id, on);
    },
  }, icon('star', 18, fav));
  const open = () => onOpen ? onOpen(tool) : (location.hash = '#/tool/' + tool.id);
  return h('article', { class: 'card tool-card', dataset: { cat: tool.category }, onclick: open },
    h('div', { class: 'tc-top' },
      h('div', { class: 'tc-icon' }, icon(tool.icon, 24)),
      h('div', { class: 'tc-badges' }, tool.ai ? h('span', { class: 'badge badge-ai' }, icon('sparkles', 12), t('badge.ai')) : h('span', { class: 'badge' }, t('badge.local')), star)),
    h('h3', { class: 'tc-name' }, tr(tool.name)),
    h('p', { class: 'tc-desc' }, tr(tool.desc)),
    h('div', { class: 'tc-foot' },
      h('span', { class: 'tc-cat' }, t('cat.' + tool.category)),
      Button({ label: t('card.open'), icon: 'arrow', variant: 'primary', size: 'sm', onClick: (e) => { e.stopPropagation(); open(); } })));
}
