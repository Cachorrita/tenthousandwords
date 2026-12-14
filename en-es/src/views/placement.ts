// Placement test: samples words across rank bands to find roughly where your vocabulary runs out,
// then marks what you clearly know as "known" cards that get occasional spot-checks.
import { db, words, saveSettings, posOf, type Word } from '../db';
import { knownRow } from '../srs';
import { wordAllowed } from '../session';
import { speak } from '../speech';
import { h, mount, onKeys, pct } from '../ui';

const BANDS: [number, number][] = [[1, 100], [101, 300], [301, 700], [701, 1500], [1501, 3000], [3001, 5000], [5001, 7500], [7501, 10400]];
const PER_BAND = 8;

export function placementView(root: HTMLElement, done: () => void) {
  const results: { band: number; known: number; tested: number; knownRanks: Set<number>; unknownRanks: Set<number> }[] =
    BANDS.map((_, i) => ({ band: i, known: 0, tested: 0, knownRanks: new Set(), unknownRanks: new Set() }));
  let band = 0, inBand: Word[] = [], idx = 0, misses = 0;

  const sampleBand = (b: number) => {
    const [lo, hi] = BANDS[b];
    const pool = words.filter(w => posOf(w) >= lo && posOf(w) <= hi && wordAllowed(w));
    const picked: Word[] = [];
    while (picked.length < PER_BAND && pool.length) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return picked;
  };

  const intro = () => mount(root, h('div', { class: 'card' },
    h('h2', {}, 'Placement test'),
    h('p', {}, 'You’ll see Spanish words from common to rare. Say whether you know each one, then check the meaning. It takes about 3 minutes and stops on its own when the words get too hard.'),
    h('p', { class: 'muted' }, 'Words you clearly know are marked as known and come back now and then as quick checks. Everything else you’ll learn from scratch, most common first.'),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => { saveSettings({ placementDone: true }).then(done); } }, 'Skip, start from scratch'),
      h('button', { class: 'btn primary', onclick: startBand }, 'Start')),
  ));

  function startBand() {
    if (band >= BANDS.length) return finish();
    inBand = sampleBand(band); idx = 0; misses = 0;
    ask();
  }

  function ask() {
    if (idx >= inBand.length) {
      const r = results[band];
      band++;
      // stop once a band is mostly unknown
      if (r.tested && r.known / r.tested < 0.3) return finish();
      return startBand();
    }
    const w = inBand[idx];
    const progress = h('div', { class: 'muted' }, `Level ${band + 1} of ${BANDS.length} · word ${idx + 1} of ${inBand.length}`);
    const yes = () => check(w);
    const no = () => record(w, false);
    mount(root, h('div', { class: 'card' },
      progress,
      h('div', { class: 'word big' }, h('span', {}, w.w), h('button', { class: 'icon', onclick: () => speak(w.w, false, w) }, '🔊')),
      h('p', { class: 'muted center' }, 'Do you know this word?'),
      h('div', { class: 'actions two' },
        h('button', { class: 'btn again', onclick: no }, 'Don’t know · 1'),
        h('button', { class: 'btn good', onclick: yes }, 'I know it · 2')),
    ));
    onKeys(e => { if (e.key === '1') no(); else if (e.key === '2') yes(); });
  }

  function check(w: Word) {
    const ok = () => record(w, true), wrong = () => record(w, false);
    mount(root, h('div', { class: 'card' },
      h('div', { class: 'word big' }, h('span', {}, w.w)),
      h('div', { class: 'meaning' }, h('div', { class: 'english' }, w.en), w.alt.length ? h('div', { class: 'muted' }, w.alt.join(' · ')) : null),
      h('p', { class: 'muted center' }, 'Is that what you thought?'),
      h('div', { class: 'actions two' },
        h('button', { class: 'btn again', onclick: wrong }, 'No, I was wrong · 1'),
        h('button', { class: 'btn good', onclick: ok }, 'Yes · 2')),
    ));
    onKeys(e => { if (e.key === '1') wrong(); else if (e.key === '2' || e.key === 'Enter') ok(); });
  }

  function record(w: Word, known: boolean) {
    const r = results[band];
    r.tested++;
    if (known) { r.known++; r.knownRanks.add(w.r); } else { r.unknownRanks.add(w.r); misses++; }
    idx++;
    // a band where you've already missed most words doesn't need finishing
    if (misses >= 4 && idx < inBand.length) idx = inBand.length;
    ask();
  }

  async function finish() {
    onKeys(null);
    const now = Date.now();
    const rows = [];
    let total = 0;
    for (const [i, [lo, hi]] of BANDS.entries()) {
      const r = results[i];
      const p = r.tested ? r.known / r.tested : 0;
      const bandWords = words.filter(w => posOf(w) >= lo && posOf(w) <= hi && wordAllowed(w));
      for (const w of bandWords) {
        const testedKnown = r.knownRanks.has(w.r), testedUnknown = r.unknownRanks.has(w.r);
        if (testedUnknown) continue;
        if (testedKnown || p >= 0.85) {
          rows.push(knownRow(w.r, p >= 0.95 ? 60 : testedKnown ? 30 : 20, now));
          total++;
        }
      }
    }
    await db.cards.bulkPut(rows);
    await saveSettings({ placementDone: true });
    mount(root, h('div', { class: 'card' },
      h('h2', {}, 'Results'),
      h('table', { class: 'table' },
        h('tr', {}, h('th', {}, 'Words'), h('th', {}, 'You knew')),
        results.filter(r => r.tested).map(r => h('tr', {}, h('td', {}, `#${BANDS[r.band][0]}–${BANDS[r.band][1]}`), h('td', {}, `${r.known}/${r.tested} (${pct(r.known / r.tested)})`)))),
      h('p', {}, total
        ? `${total.toLocaleString()} words marked as known. They’ll come back as occasional quick checks, spread over the next few weeks.`
        : 'No words marked as known. You’ll start from the most common words.'),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: done }, 'Continue')),
    ));
  }

  intro();
}
