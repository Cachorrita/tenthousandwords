// Count word forms per country in the ACTIV-ES tagged corpus -> dialect_counts.json
import fs from 'node:fs';
const dir = process.argv[2], out = process.argv[3];
const docs = { Mexico: {}, Spain: {}, Argentina: {} }, ndocs = { Mexico: 0, Spain: 0, Argentina: 0 };
const counts = { Mexico: {}, Spain: {}, Argentina: {} }, totals = { Mexico: 0, Spain: 0, Argentina: 0 };
for (const f of fs.readdirSync(dir)) {
  const c = f.split('_')[1]; if (!counts[c]) continue; ndocs[c]++; const seen = new Set();
  for (const tok of fs.readFileSync(`${dir}/${f}`, 'utf8').split(/\s+/)) {
    const i = tok.lastIndexOf('/'); if (i < 1) continue;
    const tag = tok.slice(i + 1); if (tag === 'PUNC') continue;
    const w = tok.slice(0, i).toLowerCase(); if (!/^[a-záéíóúüñ]+$/.test(w)) continue;
    counts[c][w] = (counts[c][w] || 0) + 1; totals[c]++; if (!seen.has(w)) { seen.add(w); docs[c][w] = (docs[c][w] || 0) + 1; }
  }
}
fs.writeFileSync(out, JSON.stringify({ totals, counts, docs, ndocs }));
console.log(totals);
