// App shell: sidebar + top bar (language switcher, theme), hash router, instant re-render on language change.
import { h, clear, IconButton } from './ui.js';
import { icon } from './icons.js';
import { t, tr, setLang, applyDirection } from './i18n.js';
import { store, on } from './state.js';
import { toolById, searchTools } from './tools/index.js';
import { Workspace } from './workspace.js';
import { HomePage, ToolsPage, FavoritesPage, RecentPage, SavedPage, AboutPage, SettingsPage } from './pages.js';

const app = document.getElementById('app');
let navOpen = false;

const NAV = [
  ['home', '#/', 'home'],
  ['tools', '#/tools', 'grid'],
  ['favorites', '#/favorites', 'star'],
  ['recent', '#/recent', 'clock'],
  ['saved', '#/saved', 'bookmark'],
  ['about', '#/about', 'info'],
  ['settings', '#/settings', 'settings'],
];

function parseRoute() {
  const hash = (location.hash || '#/').replace(/^#/, '') || '/';
  const parts = hash.split('?')[0].split('/').filter(Boolean);
  if (!parts.length) return { name: 'home' };
  if (parts[0] === 'tool' && parts[1]) return { name: 'tool', id: decodeURIComponent(parts[1]) };
  return { name: parts[0] };
}

function QuickSearch() {
  const input = h('input', { type: 'search', placeholder: t('nav.searchPlaceholder'), 'aria-label': t('nav.searchPlaceholder'), dir: 'auto', autocomplete: 'off', class: 'quick-input' });
  const panel = h('div', { class: 'quick-panel', hidden: true });
  const box = h('div', { class: 'quick-search' }, icon('search', 18), input, panel);
  const close = () => { panel.hidden = true; };
  input.addEventListener('input', () => {
    clear(panel);
    const q = input.value.trim();
    if (!q) return close();
    const res = searchTools(q, 'all').slice(0, 7);
    if (!res.length) panel.append(h('div', { class: 'quick-empty' }, t('home.noResults')));
    res.forEach((tool) => panel.append(h('a', { href: '#/tool/' + tool.id, class: 'quick-item', dataset: { cat: tool.category }, onclick: () => { input.value = ''; close(); } },
      h('span', { class: 'tc-icon sm' }, icon(tool.icon, 18)), h('span', null, tr(tool.name)))));
    panel.hidden = false;
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { input.value = ''; close(); input.blur(); }
    if (e.key === 'Enter') { const first = panel.querySelector('a'); if (first) first.click(); }
  });
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) close(); });
  return box;
}

function Shell(route, view) {
  const active = route.name === 'tool' ? 'tools' : route.name;
  const sidebar = h('aside', { class: 'sidebar', id: 'sidebar', 'aria-label': t('nav.menu') },
    h('a', { class: 'brand', href: '#/' }, h('span', { class: 'brand-mark' }, icon('logo', 22)), h('span', { class: 'brand-name' }, t('app.name'))),
    h('nav', { class: 'nav' }, NAV.map(([key, href, ic]) =>
      h('a', { href, class: 'nav-link' + (active === (key === 'home' ? 'home' : key) ? ' active' : ''), 'aria-current': active === key ? 'page' : null }, icon(ic, 20), h('span', null, t('nav.' + key))))),
    h('div', { class: 'sidebar-foot' }, icon('sparkles', 16), h('span', null, t('app.tagline'))));

  const themeDark = store.theme === 'dark';
  const langSwitch = h('div', { class: 'lang-switch', role: 'group', 'aria-label': t('nav.language') },
    icon('globe', 16),
    ['en', 'ar'].map((l) => h('button', { type: 'button', class: store.lang === l ? 'on' : '', 'aria-pressed': String(store.lang === l), lang: l, onclick: () => setLang(l) }, l === 'en' ? 'EN' : 'عربي')));

  const topbar = h('header', { class: 'topbar' },
    h('button', { type: 'button', class: 'icon-btn menu-btn', 'aria-label': t('nav.menu'), 'aria-controls': 'sidebar', 'aria-expanded': String(navOpen), onclick: () => { navOpen = !navOpen; shell.classList.toggle('nav-open', navOpen); } }, icon('menu', 22)),
    QuickSearch(),
    h('div', { class: 'topbar-actions' },
      langSwitch,
      IconButton({ icon: themeDark ? 'sun' : 'moon', label: themeDark ? t('nav.toLight') : t('nav.toDark'), onClick: () => { store.theme = themeDark ? 'light' : 'dark'; render(); } })));

  const main = h('main', { class: 'main', id: 'main' }, view);
  const scrim = h('div', { class: 'scrim', onclick: () => { navOpen = false; shell.classList.remove('nav-open'); } });
  const shell = h('div', { class: 'shell' + (navOpen ? ' nav-open' : '') }, sidebar, h('div', { class: 'content' }, topbar, main), scrim);
  return shell;
}

let lastRouteKey = '';
function render() {
  applyDirection();
  const route = parseRoute();
  let view, title = t('app.name');
  switch (route.name) {
    case 'tool': {
      const tool = toolById(route.id);
      if (!tool) { location.hash = '#/tools'; return; }
      view = Workspace(tool, render); title = tr(tool.name) + ' · ' + t('app.name'); break;
    }
    case 'tools': view = ToolsPage(); title = t('tools.title') + ' · ' + t('app.name'); break;
    case 'favorites': view = FavoritesPage(); title = t('fav.title') + ' · ' + t('app.name'); break;
    case 'recent': view = RecentPage(); title = t('recent.title') + ' · ' + t('app.name'); break;
    case 'saved': view = SavedPage(); title = t('saved.title') + ' · ' + t('app.name'); break;
    case 'about': view = AboutPage(); title = t('about.title'); break;
    case 'settings': view = SettingsPage(render); title = t('settings.title') + ' · ' + t('app.name'); break;
    default: view = HomePage();
  }
  const key = location.hash;
  const sameRoute = key === lastRouteKey;
  lastRouteKey = key;
  const scrollY = window.scrollY;
  const shell = Shell(route, view);
  app.replaceChildren(shell);
  document.title = title;
  if (!sameRoute) window.scrollTo(0, 0); else window.scrollTo(0, scrollY);
}

window.addEventListener('hashchange', () => { navOpen = false; render(); });
on('lang', render);
on('favorites', () => { /* cards update themselves in place */ });

document.addEventListener('DOMContentLoaded', () => {});
render();
