// Client for the secure /api/ai serverless function. No keys ever live in the browser.
import { store } from './state.js';
import { t } from './i18n.js';

export class AIError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

const AR_NOTE = '\n\nLANGUAGE RULE: Write every explanation, comment, feedback sentence and label value that is meant for the teacher in Arabic. Keep quoted student text, corrections, examples and all English teaching content in English. JSON keys must stay in English.';

export function aiLangName() { return store.aiLang === 'ar' ? 'Arabic' : 'English'; }

/** Strip code fences and parse the first JSON value in the text. */
export function parseJSON(text) {
  let s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try { return JSON.parse(s); } catch { /* try to locate JSON */ }
  const starts = [s.indexOf('{'), s.indexOf('[')].filter((i) => i >= 0);
  if (!starts.length) throw new AIError(t('err.parse'), 'parse');
  const start = Math.min(...starts);
  const end = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  try { return JSON.parse(s.slice(start, end + 1)); } catch { throw new AIError(t('err.parse'), 'parse'); }
}

/**
 * Ask the AI. opts: { json, maxTokens, temperature, explain (default true: apply Arabic-explanations setting) }
 * Returns a string, or a parsed value when json:true.
 */
export async function ai(prompt, opts = {}) {
  const { json = false, maxTokens = 3000, temperature, explain = true } = opts;
  let full = prompt;
  if (json) full += '\n\nReply with ONE valid JSON value only. No markdown fences, no text before or after.';
  if (explain && store.aiLang === 'ar') full += AR_NOTE;
  let res;
  try {
    res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-access-code': store.accessCode || '' },
      body: JSON.stringify({ prompt: full, maxTokens, temperature }),
    });
  } catch {
    throw new AIError(t('err.network'), 'network');
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error page (e.g. local static server) */ }
  if (!res.ok) {
    if (data && data.error === 'not_configured') throw new AIError(t('err.notConfigured'), 'not_configured');
    throw new AIError((data && data.message) || t('err.generic'), (data && data.error) || 'http_' + res.status);
  }
  const text = (data && data.text) || '';
  if (!text.trim()) throw new AIError(t('err.generic'), 'empty');
  return json ? parseJSON(text) : text.trim();
}
