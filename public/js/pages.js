// Page views: Home, All Tools, Favorites, Recently Used, Saved, About, Settings.
import { h, clear, Button, ToolCard, toast, copyText, downloadBlob, CATEGORIES, Chip } from './ui.js';
import { icon } from './icons.js';
import { t, tr, setLang, fmtDate, fmtNumber } from './i18n.js';
import { store, on, clearRecent, deleteSaved, clearAllData } from './state.js';
import { tools, toolById, searchTools } from './tools/index.js';

function pageHead(titleKey, descKey, extra) {
  return h('header', { class: 'page-head' }, h('div', null, h('h1', null, t(titleKey)), h('p', { class: 'muted' }, t(descKey))), extra || null);
}

function SearchBar(value, onInput, placeholder) {
  const input = h('input', { type: 'search', class: 'search-input', placeholder, value: value || '', 'aria-label': placeholder, dir: 'auto', autocomplete: 'off' });
  input.addEventListener('input', () => onInput(input.value));
  return { el: h('div', { class: 'search' }, icon('search', 20), input), input };
}

function CategoryChips(active, onPick) {
  const row = h('div', { class: 'cat-chips', role: 'tablist' });
  const mk = (id, label, count) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(active === id), class: 'cat-chip' + (active === id ? ' on' : ''), dataset: { cat: id },
    onclick: () => onPick(id),
  }, label, h('span', { class: 'cat-count' }, fmtNumber(count)));
  row.append(mk('all', t('home.allCats'), tools.length));
  for (const c of CATEGORIES) row.append(mk(c, t('cat.' + c), tools.filter((x) => x.category === c).length));
  return row;
}

function ToolGrid(list, emptyKey = 'home.noResults') {
  if (!list.length) return h('div', { class: 'empty-block' }, icon('search', 32), h('p', null, t(emptyKey)));
  return h('div', { class: 'tool-grid' }, list.map((tool) => ToolCard(tool)));
}

/** Search + category filter + grid, shared by Home and All Tools. */
function Browser({ initialCat = 'all', showHeading = true } = {}) {
  let q = '', cat = initialCat;
  const host = h('div', { class: 'browser' });
  const gridHost = h('div');
  const countEl = h('span', { class: 'muted small' });
  const chipsHost = h('div');
  const search = SearchBar('', (v) => { q = v; paintGrid(); }, t('home.search'));
  function paintChips() { clear(chipsHost); chipsHost.append(CategoryChips(cat, (c) => { cat = c; paintChips(); paintGrid(); })); }
  function paintGrid() {
    const list = searchTools(q, cat);
    countEl.textContent = t('home.count', { n: fmtNumber(list.length) });
    clear(gridHost); gridHost.append(ToolGrid(list));
  }
  paintChips(); paintGrid();
  host.append(search.el, showHeading ? h('div', { class: 'browser-bar' }, h('h2', null, t('home.categories')), countEl) : h('div', { class: 'browser-bar' }, countEl), chipsHost, gridHost);
  return { el: host, search };
}

export function HomePage() {
  const aiCount = tools.filter((x) => x.ai).length;
  const browser = Browser();
  const recent = store.recent.map(toolById).filter(Boolean).slice(0, 4);
  return h('div', { class: 'page home' },
    h('section', { class: 'hero' },
      h('div', { class: 'hero-copy' },
        h('span', { class: 'eyebrow' }, icon('sparkles', 14), t('app.tagline')),
        h('h1', null, t('home.welcome')),
        h('p', null, t('home.desc')),
        h('div', { class: 'hero-stats' },
          h('div', null, h('b', null, fmtNumber(tools.length)), h('span', null, t('home.stat.tools'))),
          h('div', null, h('b', null, fmtNumber(aiCount)), h('span', null, t('home.stat.ai'))),
          h('div', null, h('b', null, fmtNumber(2)), h('span', null, t('home.stat.langs'))))),
      h('div', { class: 'hero-art', 'aria-hidden': 'true' }, icon('logo', 120))),
    recent.length ? h('section', { class: 'recent-strip' }, h('h2', null, t('home.recentTitle')), h('div', { class: 'recent-row' }, recent.map((tool) =>
      h('a', { class: 'recent-pill', href: '#/tool/' + tool.id, dataset: { cat: tool.category } }, h('span', { class: 'tc-icon sm' }, icon(tool.icon, 18)), tr(tool.name))))) : null,
    browser.el);
}

export function ToolsPage() {
  const b = Browser({ showHeading: false });
  return h('div', { class: 'page' }, pageHead('tools.title', 'tools.desc'), b.el);
}

export function FavoritesPage() {
  const host = h('div');
  const paint = () => { clear(host); host.append(ToolGrid(store.favorites.map(toolById).filter(Boolean), 'fav.empty')); };
  paint();
  const off = on('favorites', paint);
  host._cleanup = off;
  return h('div', { class: 'page' }, pageHead('fav.title', 'fav.desc'), host);
}

export function RecentPage() {
  const host = h('div');
  const paint = () => { clear(host); host.append(ToolGrid(store.recent.map(toolById).filter(Boolean), 'recent.empty')); };
  paint();
  const clearBtn = Button({ label: t('recent.clear'), icon: 'trash', variant: 'ghost', size: 'sm', onClick: () => { clearRecent(); paint(); toast(t('toast.cleared'), 'info'); } });
  return h('div', { class: 'page' }, pageHead('recent.title', 'recent.desc', store.recent.length ? clearBtn : null), host);
}

export function SavedPage() {
  const host = h('div', { class: 'saved-list' });
  const paint = () => {
    clear(host);
    const items = store.saved;
    if (!items.length) { host.append(h('div', { class: 'empty-block' }, icon('bookmark', 32), h('p', null, t('saved.empty')))); return; }
    for (const it of items) {
      const tool = toolById(it.toolId);
      const body = h('pre', { class: 'saved-text', dir: 'auto', hidden: true }, it.text);
      host.append(h('article', { class: 'card saved-item', dataset: { cat: tool ? tool.category : 'text' } },
        h('div', { class: 'saved-head' },
          h('div', { class: 'tc-icon sm' }, icon(tool ? tool.icon : 'file', 18)),
          h('div', null, h('b', { dir: 'auto' }, it.title), h('div', { class: 'muted small' }, fmtDate(it.date))),
          h('div', { class: 'saved-actions' },
            Button({ label: t('saved.view'), size: 'sm', variant: 'ghost', onClick: () => { body.hidden = !body.hidden; } }),
            Button({ label: t('saved.copy'), icon: 'copy', size: 'sm', onClick: () => copyText(it.text) }),
            Button({ label: t('saved.download'), icon: 'download', size: 'sm', onClick: () => downloadBlob(new Blob([it.text], { type: 'text/plain;charset=utf-8' }), (it.title || 'result').replace(/[^\w؀-ۿ -]+/g, '') + '.txt') }),
            Button({ label: t('saved.delete'), icon: 'trash', size: 'sm', variant: 'danger', onClick: () => { deleteSaved(it.id); paint(); } }))),
        body));
    }
  };
  paint();
  return h('div', { class: 'page' }, pageHead('saved.title', 'saved.desc'), host);
}

export function AboutPage() {
  const block = (ic, titleKey, bodyKey, tone) => h('article', { class: 'card about-card' + (tone ? ' ' + tone : '') }, h('div', { class: 'tc-icon' }, icon(ic, 22)), h('div', null, h('h3', null, t(titleKey)), h('p', null, t(bodyKey))));
  return h('div', { class: 'page' },
    pageHead('about.title', 'about.desc'),
    h('div', { class: 'about-grid' },
      block('sparkles', 'about.what.title', 'about.what.body'),
      block('eye', 'about.ai.title', 'about.ai.body'),
      block('checkcircle', 'about.privacy.title', 'about.privacy.body'),
      block('alert', 'about.disclaimer.title', 'about.disclaimer.body', 'warn')),
    h('div', { class: 'cat-legend' }, CATEGORIES.map((c) => h('span', { class: 'chip', dataset: { cat: c } }, t('cat.' + c)))));
}

export function SettingsPage(rerender) {
  const seg = (options, current, onPick) => h('div', { class: 'segmented', role: 'group' }, options.map(([val, label, ic]) =>
    h('button', { type: 'button', class: current === val ? 'on' : '', 'aria-pressed': String(current === val), onclick: () => onPick(val) }, ic ? icon(ic, 16) : null, label)));
  const row = (title, help, control) => h('div', { class: 'setting-row' }, h('div', null, h('b', null, title), help ? h('p', { class: 'muted small' }, help) : null), control);
  const code = h('input', { type: 'password', class: 'input', placeholder: t('settings.accessPlaceholder'), value: store.accessCode, autocomplete: 'off', 'aria-label': t('settings.access') });
  code.addEventListener('change', () => { store.accessCode = code.value.trim(); toast(t('toast.settingsSaved'), 'info', 1800); });
  return h('div', { class: 'page narrow' },
    pageHead('settings.title', 'settings.desc'),
    h('section', { class: 'card settings-card' },
      h('h3', null, t('settings.appearance')),
      row(t('settings.theme'), null, seg([['light', t('settings.light'), 'sun'], ['dark', t('settings.dark'), 'moon']], store.theme, (v) => { store.theme = v; rerender(); })),
      row(t('settings.language'), null, seg([['en', 'English'], ['ar', 'العربية']], store.lang, (v) => setLang(v)))),
    h('section', { class: 'card settings-card' },
      h('h3', null, t('nav.tools')),
      row(t('settings.aiLang'), t('settings.aiLangHelp'), seg([['en', 'English'], ['ar', 'العربية']], store.aiLang, (v) => { store.aiLang = v; toast(t('toast.settingsSaved'), 'info', 1800); rerender(); })),
      row(t('settings.access'), t('settings.accessHelp'), code)),
    h('section', { class: 'card settings-card' },
      h('h3', null, t('settings.data')),
      row(t('settings.clear'), t('settings.clearHelp'), Button({ label: t('saved.delete'), icon: 'trash', variant: 'danger', onClick: () => { if (confirm(t('settings.clearConfirm'))) { clearAllData(); toast(t('toast.cleared'), 'info'); } } }))));
}
