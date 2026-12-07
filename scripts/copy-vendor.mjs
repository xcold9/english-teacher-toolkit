// Copies browser builds of the conversion libraries from node_modules into public/vendor.
// Runs automatically on Vercel (npm run build) so no CDN is needed at runtime.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public/vendor');
mkdirSync(out, { recursive: true });

const files = [
  ['node_modules/pdfjs-dist/build/pdf.min.js', 'pdf.min.js'],
  ['node_modules/pdfjs-dist/build/pdf.worker.min.js', 'pdf.worker.min.js'],
  ['node_modules/mammoth/mammoth.browser.min.js', 'mammoth.browser.min.js'],
  ['node_modules/docx/build/index.umd.js', 'docx.umd.js'],
  ['node_modules/jspdf/dist/jspdf.umd.min.js', 'jspdf.umd.min.js'],
];

for (const [src, dest] of files) {
  const from = resolve(root, src);
  if (!existsSync(from)) {
    console.error('Missing ' + src + ' - did npm install finish?');
    process.exit(1);
  }
  copyFileSync(from, resolve(out, dest));
  console.log('vendor/' + dest);
}
