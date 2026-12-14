// Assembles the whole website: the start page at the root, and this app in /en-es/.
//   ../site-src/   start page (index.html, favicon.svg)
//   dist/          this app's build (npm run build)
//   ../docs/       result, served by GitHub Pages
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '..');
const startPage = path.resolve(app, '../site-src');
const out = path.resolve(app, '../docs');

if (!fs.existsSync(path.join(app, 'dist/index.html'))) throw new Error('Run "npm run build" first');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(startPage, out, { recursive: true });
fs.cpSync(path.join(app, 'dist'), path.join(out, 'en-es'), { recursive: true });
fs.writeFileSync(path.join(out, '.nojekyll'), '');   // serve files as-is on GitHub Pages
console.log('Site ready in', path.relative(process.cwd(), out));
