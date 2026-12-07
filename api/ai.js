// Vercel serverless function: secure proxy to the AI provider (Groq or Anthropic).
// The API key lives only in server-side environment variables.

const MAX_PROMPT_CHARS = 40000;
const hits = new Map(); // ip -> [timestamps]; best-effort per instance

const SYSTEM = `You are the AI engine of "English Teacher Toolkit", a platform that helps teachers of English as a first or second language.
Follow the user's task exactly. Be accurate, practical and classroom-appropriate.
When asked for JSON, reply with ONE valid JSON value only: no markdown fences, no commentary.
When asked for prose, use clean Markdown (headings, short lists, bold for key terms).
Never invent facts about the text you are given; quote the student's text exactly when asked to.`;

function rateLimited(ip) {
  const limit = Number(process.env.RATE_LIMIT_PER_MINUTE || 12);
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > limit;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method_not_allowed', message: 'Use POST.' });
  }

  // Provider: Groq if GROQ_API_KEY is set, otherwise Anthropic.
  const groqKey = process.env.GROQ_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  const provider = groqKey ? 'groq' : anthropicKey ? 'anthropic' : null;
  if (!provider) {
    return res.status(503).json({
      error: 'not_configured',
      message: 'The AI service is not configured. Set GROQ_API_KEY (or ANTHROPIC_API_KEY) in your Vercel environment variables.',
    });
  }

  const access = process.env.ACCESS_CODE;
  if (access && req.headers['x-access-code'] !== access) {
    return res.status(401).json({
      error: 'access_code',
      message: 'A valid access code is required. Enter it in Settings.',
    });
  }

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (rateLimited(ip)) {
    return res.status(429).json({ error: 'rate_limited', message: 'Too many requests. Please wait a minute and try again.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const prompt = body && typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) return res.status(400).json({ error: 'bad_request', message: 'Missing prompt.' });
  if (prompt.length > MAX_PROMPT_CHARS) {
    return res.status(413).json({ error: 'too_long', message: `Input is too long (max ${MAX_PROMPT_CHARS} characters).` });
  }
  const maxTokens = Math.min(Math.max(Number(body.maxTokens) || 3000, 256), 6000);
  const temperature = typeof body.temperature === 'number' ? Math.min(Math.max(body.temperature, 0), 1) : 0.4;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55000);
  try {
    let upstream, data, text, stop;
    if (provider === 'groq') {
      upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + groqKey },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
          max_tokens: Math.min(maxTokens, 32000),
          temperature,
          messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }],
        }),
      });
      data = await upstream.json().catch(() => ({}));
      const choice = data && data.choices && data.choices[0];
      text = choice && choice.message ? choice.message.content || '' : '';
      stop = choice && choice.finish_reason;
    } else {
      upstream = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
          max_tokens: maxTokens,
          temperature,
          system: SYSTEM,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      data = await upstream.json().catch(() => ({}));
      text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
      stop = data.stop_reason;
    }
    if (!upstream.ok) {
      const detail = data && data.error && (data.error.message || data.error);
      console.error('AI provider error', provider, upstream.status, detail);
      const msg = upstream.status === 401
        ? 'The server API key was rejected. Check the key in your Vercel environment variables.'
        : upstream.status === 429
          ? 'The AI provider is rate limiting requests. Try again shortly.'
          : (typeof detail === 'string' && detail) || 'The AI provider returned an error.';
      return res.status(502).json({ error: 'upstream', message: msg });
    }
    return res.status(200).json({ text, stop });
  } catch (err) {
    const aborted = err && err.name === 'AbortError';
    console.error('AI handler failure', err);
    return res.status(aborted ? 504 : 500).json({
      error: aborted ? 'timeout' : 'server_error',
      message: aborted ? 'The AI took too long. Try shorter input.' : 'Unexpected server error.',
    });
  } finally {
    clearTimeout(timer);
  }
}
