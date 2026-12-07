# English Teacher Toolkit

A bilingual (English / Arabic, with proper RTL) web app with **29 working tools** for English teachers.
Static front end + one secure serverless function (`/api/ai`) that calls Groq or the Anthropic API. Built for Vercel.

## The 29 tools

| Category | Tools |
|---|---|
| **Files & Documents** | File Converter (PDF→Word, Word→PDF, DOCX→TXT, TXT→PDF, PDF→TXT, TXT→Word, image format conversion, images→PDF) |
| **Writing & Feedback** | AI Writing Detector · Grammar Checker · Essay Analyzer · Text Summarizer · Text Rewriter · Arabic ⇄ English Translator |
| **Reading & Vocabulary** | Vocabulary Builder · Reading Level Checker · Idiom & Phrasal Verb Explainer · Reading Comprehension Generator |
| **Teaching Content** | Worksheet Generator (PDF) · Quiz Generator · Lesson Plan Generator · Rubric Generator · Writing Prompt Generator · Dialogue Generator · Graded Story Generator · Report Comment Writer · Word Search Maker · Word & Sentence Scramble |
| **Classroom Tools** | Random Student Picker · Group & Pair Maker · Activity Timer · Grade Calculator |
| **Text Utilities** | Word Counter & Frequency · Text Compare · Read Aloud (Text-to-Speech) · Text Cleaner & Case Converter |

**17 tools use the AI** (need `ANTHROPIC_API_KEY`). The other **12 work with no key**: file conversion, Reading Level Checker, Word Search, Scramble, Picker, Group Maker, Timer, Grade Calculator, Word Counter, Text Compare, Read Aloud, Text Cleaner.
File conversion runs **in the browser**: files are never uploaded.

Plus: sidebar navigation (Home, All Tools, Favorites, Recently Used, Saved Results, About, Settings), search + category filter, favorites, history, saved results, dark/light mode, instant EN/AR switch (remembered), loading states, toasts, print/PDF/Word/CSV exports.

## Deploy to Vercel

1. Push this folder to a GitHub repo (or run `npx vercel` inside it).
2. In Vercel: **New Project → import the repo**. No framework preset is needed (`vercel.json` is included).
3. Add the environment variables below under **Settings → Environment Variables**.
4. Deploy. `npm install` automatically copies the conversion libraries into `public/vendor` (postinstall), so nothing else is needed.

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `GROQ_API_KEY` | for the 17 AI tools (or use Anthropic) | Key from https://console.groq.com/keys. Used first if set. Stays on the server. |
| `GROQ_MODEL` | no | Defaults to `llama-3.3-70b-versatile`. |
| `ANTHROPIC_API_KEY` | alternative | Key from https://console.anthropic.com, used only if no Groq key is set. |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-sonnet-5-5`. |
| `ACCESS_CODE` | recommended | If set, AI requests must include this code (users enter it in **Settings → Access code**). Prevents strangers from spending your API credit. |
| `RATE_LIMIT_PER_MINUTE` | no | Per-IP AI requests per minute (default 12). |

See `.env.example`.

> **Important:** a public site with an API key and no `ACCESS_CODE` lets anyone use your credit. Set `ACCESS_CODE` (or add Vercel Firewall / BotID) before sharing the URL widely.

## Run locally

```bash
npm install
cp .env.example .env      # then put your key in .env
npm start                 # http://localhost:3000
```
(`npx vercel dev` also works.)

## Project structure

```
api/ai.js                 Serverless proxy to Anthropic (key, access code, rate limit, validation)
public/index.html         App entry
public/css/styles.css     Design system (light/dark, RTL-safe logical properties, responsive, print)
public/js/main.js         Shell, router, language switcher, theme
public/js/pages.js        Home, All Tools, Favorites, Recent, Saved, About, Settings
public/js/workspace.js    Reusable tool workspace (inputs, run, results, copy/download/save/reset)
public/js/ui.js           Reusable components: ToolCard, Button, fields, toast, markdown
public/js/i18n.js         EN/AR dictionary + RTL switching
public/js/state.js        Favorites / recent / saved / settings (localStorage)
public/js/files.js        PDF/DOCX/image conversion engines (pdf.js, mammoth, docx, jsPDF)
public/js/api.js          Client for /api/ai
public/js/textstats.js    Readability + stylometry (pure functions)
public/js/tools/*.js      One definition object per tool, grouped by category
scripts/copy-vendor.mjs   Copies browser builds of libraries to public/vendor
```

### Adding a tool
Create a definition in `public/js/tools/` (see any existing one): `id, category, icon, name{en,ar}, desc{en,ar}, fields[], run(values, ctx), render(result), copy(), downloads()` and add it to the array exported from that file. The card, workspace, search, favorites and translations all pick it up automatically.

## Honest limitations

- **AI Writing Detector** is an estimate: it combines an AI model's judgment with simple statistics. It cannot prove authorship and the report says so.
- **PDF → Word** converts text and paragraphs only (no images, tables or exact layout). **Word → PDF** converts headings, paragraphs, lists and tables-as-text (no images/fonts). Scanned PDFs need OCR, which is not included.
- Arabic / non-Latin text in generated PDFs is rendered as page images so it displays correctly (it is not selectable).
- Image output formats depend on the browser (PNG/JPG everywhere; WebP in modern browsers).
- Favorites, history and saved results live in the browser (`localStorage`), not an account.
