// Generic tool workspace: title, inputs, options, action button, results, copy/download/save/reset.
import { h, clear, Button, IconButton, Spinner, Notice, createField, toast, copyText, downloadBlob } from './ui.js';
import { icon } from './icons.js';
import { t, tr } from './i18n.js';
import { sessionFor, isFavorite, toggleFavorite, pushRecent, saveResult } from './state.js';
import { ai, aiLangName } from './api.js';

export function makeCtx() {
  return { ai, aiLangName, toast, t, tr };
}

export function Workspace(tool, rerender) {
  const session = sessionFor(tool.id);
  const ctx = makeCtx();
  const fieldCtl = {};
  let fieldsHost, resultHost, actionsHost;

  const onChange = (id, v) => { session.values[id] = v; };
  const specs = tool.fields || [];

  // ----- input panel -----
  const inputPanel = h('section', { class: 'panel panel-input', 'aria-label': t('ws.input') });
  fieldsHost = h('div', { class: 'fields' });
  for (const spec of specs) {
    const initial = session.values[spec.id];
    const ctl = createField(spec, initial, onChange, ctx);
    fieldCtl[spec.id] = ctl;
    if (session.values[spec.id] === undefined) session.values[spec.id] = ctl.get();
    fieldsHost.append(ctl.el);
  }
  const runBtn = Button({
    label: tr(tool.action) || t('ws.run'), icon: tool.actionIcon || 'play', variant: 'primary', size: 'lg', block: true, onClick: () => run(),
  });
  const resetBtn = Button({ label: t('ws.reset'), icon: 'reset', variant: 'ghost', onClick: () => reset() });
  inputPanel.append(
    h('div', { class: 'panel-title' }, icon('settings', 18), t('ws.input')),
    fieldsHost,
    h('div', { class: 'action-row' }, runBtn, resetBtn),
    tool.ai ? h('p', { class: 'muted small ai-note' }, icon('sparkles', 14), t('disclaimer.ai')) : null);

  // ----- result panel -----
  const resultPanel = h('section', { class: 'panel panel-result', 'aria-label': t('ws.results') });
  actionsHost = h('div', { class: 'result-actions' });
  resultHost = h('div', { class: 'result-body' });
  resultPanel.append(h('div', { class: 'panel-title' }, icon('sparkles', 18), t('ws.results'), actionsHost), resultHost);

  function paintActions() {
    clear(actionsHost);
    const data = session.result;
    if (data == null || session.running) return;
    const copyStr = tool.copy ? tool.copy(data) : null;
    if (copyStr) actionsHost.append(Button({ label: t('ws.copy'), icon: 'copy', size: 'sm', onClick: () => copyText(copyStr) }));
    const dls = tool.downloads ? tool.downloads(data) : [];
    for (const d of dls) {
      actionsHost.append(Button({
        label: tr(d.label), icon: 'download', size: 'sm', onClick: async (e) => {
          const btn = e.currentTarget; btn.disabled = true;
          try { const blob = await d.blob(); downloadBlob(blob, d.filename); }
          catch (err) { console.error(err); toast(err.message || t('err.generic'), 'error'); }
          finally { btn.disabled = false; }
        },
      }));
    }
    if (copyStr && tool.saveable !== false) {
      actionsHost.append(Button({
        label: t('ws.save'), icon: 'save', size: 'sm', onClick: () => {
          saveResult({ toolId: tool.id, title: tr(tool.name), text: copyStr });
          toast(t('toast.saved'));
        },
      }));
    }
    if (tool.print !== false && tool.copy) actionsHost.append(Button({ label: t('ws.print'), icon: 'print', size: 'sm', variant: 'ghost', onClick: () => printResult() }));
  }

  function printResult() {
    document.body.classList.add('printing');
    resultHost.classList.add('print-target');
    const done = () => { document.body.classList.remove('printing'); resultHost.classList.remove('print-target'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  function paintResult() {
    clear(resultHost);
    if (session.running) { resultHost.append(Spinner(tr(tool.workingLabel))); paintActions(); return; }
    if (session.error) {
      resultHost.append(Notice('error', session.error));
      paintActions();
      return;
    }
    if (session.result == null) {
      resultHost.append(h('div', { class: 'empty' }, h('div', { class: 'empty-ic' }, icon(tool.icon, 40)), h('b', null, t('ws.empty')), h('p', { class: 'muted' }, t('ws.emptyHint'))));
      paintActions();
      return;
    }
    try {
      resultHost.append(tool.render(session.result, ctx, { refresh: paintResult }));
    } catch (e) {
      console.error(e);
      resultHost.append(Notice('error', t('err.generic')));
    }
    paintActions();
  }

  function collect() {
    const values = {};
    for (const spec of specs) values[spec.id] = fieldCtl[spec.id].get();
    return values;
  }

  async function run() {
    if (session.running) return;
    const values = collect();
    Object.assign(session.values, values);
    for (const spec of specs) {
      if (!spec.required) continue;
      const v = values[spec.id];
      const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'string' && !v.trim());
      if (empty) { toast(t('ws.required', { field: tr(spec.label) }), 'error'); const el = fieldCtl[spec.id].el.querySelector('textarea,input,select,.dropzone'); el && el.focus(); return; }
    }
    if (tool.validate) {
      const msg = tool.validate(values);
      if (msg) { toast(tr(msg), 'error'); return; }
    }
    session.running = true; session.error = null; session.result = null;
    runBtn.disabled = true; runBtn.classList.add('is-loading');
    paintResult();
    pushRecent(tool.id);
    try {
      session.result = await tool.run(values, ctx);
      toast(t('toast.done'), 'success', 1800);
    } catch (e) {
      console.error(e);
      session.error = e && e.message ? e.message : t('err.generic');
      toast(session.error, 'error', 5000);
    } finally {
      session.running = false; runBtn.disabled = false; runBtn.classList.remove('is-loading');
      paintResult();
      if (window.matchMedia('(max-width: 900px)').matches) resultPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function reset() {
    session.values = {}; session.result = null; session.error = null;
    for (const spec of specs) {
      const ctl = fieldCtl[spec.id];
      let d = spec.default;
      if (spec.type === 'select' && d === undefined) { const o = typeof spec.options === 'function' ? spec.options(ctx) : spec.options; d = o[0] && o[0].value; }
      if (spec.type === 'file') d = [];
      ctl.set(d === undefined ? '' : d);
      session.values[spec.id] = ctl.get();
    }
    paintResult();
    toast(t('toast.reset'), 'info', 1800);
  }

  paintResult();

  // ----- header -----
  const favBtn = IconButton({
    icon: 'star', label: isFavorite(tool.id) ? t('card.unfav') : t('card.fav'), active: isFavorite(tool.id),
    onClick: () => {
      const on = toggleFavorite(tool.id);
      favBtn.classList.toggle('active', on);
      favBtn.replaceChildren(icon('star', 20, on));
      favBtn.setAttribute('aria-label', on ? t('card.unfav') : t('card.fav'));
      toast(on ? t('toast.favAdded') : t('toast.favRemoved'), 'info', 1800);
    },
  });
  favBtn.replaceChildren(icon('star', 20, isFavorite(tool.id)));

  const header = h('header', { class: 'ws-head', dataset: { cat: tool.category } },
    h('a', { class: 'back-link', href: '#/tools' }, icon('arrow', 16), t('ws.back')),
    h('div', { class: 'ws-title' },
      h('div', { class: 'tc-icon lg' }, icon(tool.icon, 30)),
      h('div', null,
        h('h1', null, tr(tool.name)),
        h('p', { class: 'muted' }, tr(tool.desc))),
      favBtn));

  const layout = tool.wide ? 'ws-grid ws-wide' : 'ws-grid';
  return h('div', { class: 'workspace' }, header, h('div', { class: layout }, inputPanel, resultPanel));
}
