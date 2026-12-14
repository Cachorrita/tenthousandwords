// Copies the speech engine's runtime files from node_modules into public/ (they're served as-is, not bundled).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd.wasm', 'public/ort/ort-wasm-simd.wasm'],
  ['node_modules/onnxruntime-web/dist/ort-wasm.wasm', 'public/ort/ort-wasm.wasm'],
  ['node_modules/@diffusionstudio/piper-wasm/build/piper_phonemize.js', 'public/piper/piper_phonemize.js'],
  ['node_modules/@diffusionstudio/piper-wasm/build/piper_phonemize.wasm', 'public/piper/piper_phonemize.wasm'],
  ['node_modules/@diffusionstudio/piper-wasm/build/piper_phonemize.data', 'public/piper/piper_phonemize.data'],
];
for (const [from, to] of files) {
  const src = path.join(app, from), dst = path.join(app, to);
  if (!fs.existsSync(src)) throw new Error(`Missing ${from}: run "npm install" first`);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (!fs.existsSync(dst) || fs.statSync(dst).size !== fs.statSync(src).size) fs.copyFileSync(src, dst);
}
