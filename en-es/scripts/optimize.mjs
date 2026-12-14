// Tunes FSRS to your own memory using your review history.
//   1. In the app: Settings → "Export backup" (saves a .json file)
//   2. npm run optimize -- path\to\backup.json
//   3. Paste the printed parameters into Settings → "Personal FSRS parameters"
import fs from 'node:fs';
import { convertCsvToFsrsItems, computeParameters } from '@open-spaced-repetition/binding';

const file = process.argv[2];
if (!file) { console.error('Usage: npm run optimize -- path/to/backup.json'); process.exit(1); }
const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
const logs = (backup.logs || []).filter(l => l.rating >= 1 && l.rating <= 4).sort((a, b) => a.review - b.review);
if (logs.length < 400) console.warn(`Only ${logs.length} reviews so far. The optimizer works best with 1,000+; results may barely change.`);

// FSRS optimizer CSV format: card_id, review_time (ms), review_rating, review_state, review_duration (ms)
const ids = new Map();
const csv = ['card_id,review_time,review_rating,review_state,review_duration',
  ...logs.map(l => {
    if (!ids.has(l.cardId)) ids.set(l.cardId, ids.size + 1);
    return [ids.get(l.cardId), l.review, l.rating, l.state, l.ms || 0].join(',');
  })].join('\n');

const offsetMinutes = -new Date().getTimezoneOffset();
const items = convertCsvToFsrsItems(Buffer.from(csv), 4, offsetMinutes, 'FSRS-6');
console.log(`${logs.length} reviews on ${ids.size} cards → ${items.length} training items`);
if (!items.length) { console.error('Not enough repeat reviews to learn from yet. Try again after a few weeks of study.'); process.exit(1); }

const params = await computeParameters(items, {
  modelVersion: 'FSRS-6', enableShortTerm: true, numRelearningSteps: 1, timeout: 500,
  progress: (cur, total) => { process.stdout.write(`\rOptimizing… ${Math.round((cur / total) * 100)}%`); },
});
console.log('\n\nYour personal FSRS parameters (paste into Settings):\n');
console.log(JSON.stringify(params.map(x => Math.round(x * 10000) / 10000)));
