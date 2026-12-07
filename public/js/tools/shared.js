// Helpers shared by tool definitions.
import { h, Chip, Markdown } from '../ui.js';
import { icon } from '../icons.js';
import { tr } from '../i18n.js';

export const L = (en, ar) => ({ en, ar });

export const LEVELS = [
  { value: 'A1', label: L('A1 · Beginner', 'A1 · مبتدئ') },
  { value: 'A2', label: L('A2 · Elementary', 'A2 · أساسي') },
  { value: 'B1', label: L('B1 · Intermediate', 'B1 · متوسط') },
  { value: 'B2', label: L('B2 · Upper-intermediate', 'B2 · فوق المتوسط') },
  { value: 'C1', label: L('C1 · Advanced', 'C1 · متقدم') },
  { value: 'C2', label: L('C2 · Proficient', 'C2 · إتقان') },
];

export const COUNT_OPTIONS = (list) => list.map((n) => ({ value: String(n), label: { en: String(n), ar: String(n) } }));

export function section(title, ...children) {
  return h('section', { class: 'rsec' }, title ? h('h4', null, title) : null, ...children);
}

export function bulletList(items, cls) {
  const arr = (items || []).filter(Boolean);
  if (!arr.length) return null;
  return h('ul', { class: 'blist ' + (cls || '') }, arr.map((x) => h('li', { dir: 'auto' }, typeof x === 'string' ? x : JSON.stringify(x))));
}

/** Wrap each snippet's first unused occurrence in <mark>. items: [{ text, tone, title }] */
export function highlight(text, items) {
  const src = String(text);
  const spots = [];
  let cursor = 0;
  const lower = src.toLowerCase();
  for (const it of items) {
    const needle = String(it.text || '').trim();
    if (!needle) continue;
    let idx = src.indexOf(needle, cursor);
    if (idx < 0) idx = src.indexOf(needle);
    if (idx < 0) idx = lower.indexOf(needle.toLowerCase());
    if (idx < 0) continue;
    if (spots.some((s) => idx < s.end && idx + needle.length > s.start)) continue;
    spots.push({ start: idx, end: idx + needle.length, it });
    cursor = idx + needle.length;
  }
  spots.sort((a, b) => a.start - b.start);
  const nodes = [];
  let pos = 0;
  for (const s of spots) {
    if (s.start > pos) nodes.push(src.slice(pos, s.start));
    nodes.push(h('mark', { class: 'hl hl-' + (s.it.tone || 'warn'), title: s.it.title || null }, src.slice(s.start, s.end)));
    pos = s.end;
  }
  if (pos < src.length) nodes.push(src.slice(pos));
  return h('div', { class: 'hl-text', dir: 'auto' }, nodes);
}

export function statGrid(items) {
  return h('div', { class: 'stat-grid' }, items.map(([label, value, hint]) =>
    h('div', { class: 'stat' }, h('b', null, value), h('span', null, label), hint ? h('small', null, hint) : null)));
}

export function toneFor(score) { return score >= 70 ? 'good' : score >= 45 ? 'warn' : 'bad'; }

export function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

export function numberOr(n, d = 0) { const x = Number(n); return Number.isFinite(x) ? x : d; }

export function mdBlock(text) { return Markdown(text); }

export function textDownload(text, filename) {
  return { label: L('Download .txt', 'تنزيل .txt'), filename, blob: () => new Blob([text], { type: 'text/plain;charset=utf-8' }) };
}

export function pill(text, tone) { return Chip(text, tone); }
export { icon, tr };
