// Tiny persisted store + event bus. Everything user-specific lives in localStorage.
const PREFIX = 'ett:';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

const listeners = new Map();
export function on(evt, fn) {
  if (!listeners.has(evt)) listeners.set(evt, new Set());
  listeners.get(evt).add(fn);
  return () => listeners.get(evt).delete(fn);
}
export function emit(evt, payload) {
  (listeners.get(evt) || []).forEach((fn) => { try { fn(payload); } catch (e) { console.error(e); } });
}

export const store = {
  get lang() { return read('lang', 'en') === 'ar' ? 'ar' : 'en'; },
  set lang(v) { write('lang', v === 'ar' ? 'ar' : 'en'); },
  get theme() { return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'; },
  set theme(v) { write('theme', v); document.documentElement.dataset.theme = v; },
  get aiLang() { return read('aiLang', 'en'); },
  set aiLang(v) { write('aiLang', v === 'ar' ? 'ar' : 'en'); },
  get accessCode() { return read('accessCode', ''); },
  set accessCode(v) { write('accessCode', String(v || '')); },
  get favorites() { return read('favorites', []); },
  get recent() { return read('recent', []); },
  get saved() { return read('saved', []); },
};

export function isFavorite(id) { return store.favorites.includes(id); }
export function toggleFavorite(id) {
  const list = store.favorites;
  const next = list.includes(id) ? list.filter((x) => x !== id) : [id, ...list];
  write('favorites', next);
  emit('favorites', next);
  return next.includes(id);
}
export function pushRecent(id) {
  const next = [id, ...store.recent.filter((x) => x !== id)].slice(0, 12);
  write('recent', next);
  emit('recent', next);
}
export function clearRecent() { write('recent', []); emit('recent', []); }

export function saveResult(entry) {
  const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: new Date().toISOString(), ...entry };
  item.text = String(item.text || '').slice(0, 40000);
  const next = [item, ...store.saved].slice(0, 60);
  write('saved', next);
  emit('saved', next);
  return item;
}
export function deleteSaved(id) {
  const next = store.saved.filter((s) => s.id !== id);
  write('saved', next);
  emit('saved', next);
}
export function clearAllData() {
  Object.keys(localStorage).filter((k) => k.startsWith(PREFIX) && k !== PREFIX + 'lang' && k !== PREFIX + 'theme').forEach((k) => localStorage.removeItem(k));
  emit('favorites', []); emit('recent', []); emit('saved', []);
}

// In-memory per-tool sessions so inputs/results survive language switches and navigation.
export const sessions = {};
export function sessionFor(toolId) {
  if (!sessions[toolId]) sessions[toolId] = { values: {}, result: null, error: null, running: false };
  return sessions[toolId];
}
