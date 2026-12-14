// Progress: coverage of the most common words, retention, review history and upcoming workload.
import { State } from 'ts-fsrs';
import { db, dayStart, settings, DAY, CARD_TYPES, CARD_LABEL, byRank, posOf } from '../db';
import { h, mount, onKeys, pct } from '../ui';

export async function statsView(root: HTMLElement) {
  onKeys(null);
  const [cards, logs] = await Promise.all([db.cards.toArray(), db.logs.toArray()]);
  const now = Date.now(), today = dayStart(now);
  const read = cards.filter(c => c.type === 'read');
  const knownRanks = new Set(read.filter(c => c.state === State.Review).map(c => c.rank));
  const solid = read.filter(c => c.state === State.Review && c.stability >= 21).length;

  const coverage = [500, 1000, 2000, 5000, 10000].map(n => {
    let k = 0; for (const r of knownRanks) { const w = byRank.get(r); if (w && posOf(w) <= n) k++; }
    return { n, k, p: k / n };
  });

  const recent = logs.filter(l => l.review >= now - 30 * DAY && l.state === State.Review);
  const retention = recent.length ? recent.filter(l => l.rating > 1).length / recent.length : null;

  const days = Array.from({ length: 14 }, (_, i) => {
    const s = today - (13 - i) * DAY;
    return { label: new Date(s).toLocaleDateString(undefined, { weekday: 'short' }), n: logs.filter(l => l.review >= s && l.review < s + DAY).length };
  });
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const s = today + i * DAY;
    return { label: i === 0 ? 'Today' : new Date(s).toLocaleDateString(undefined, { weekday: 'short' }), n: cards.filter(c => !c.suspended && c.state !== State.New && (i === 0 ? c.due < s + DAY : c.due >= s && c.due < s + DAY)).length };
  });

  const bars = (data: { label: string; n: number }[]) => {
    const max = Math.max(1, ...data.map(d => d.n));
    return h('div', { class: 'chart' }, data.map(d => h('div', { class: 'col' },
      h('div', { class: 'val small' }, d.n ? String(d.n) : ''),
      h('div', { class: 'colbar', style: `height:${(d.n / max) * 100}%` }),
      h('div', { class: 'small muted' }, d.label))));
  };

  mount(root,
    h('div', { class: 'card' },
      h('h3', {}, 'Vocabulary'),
      h('p', {}, `${knownRanks.size.toLocaleString()} words known · ${solid.toLocaleString()} solid (remembered for 3+ weeks)`),
      coverage.map(c => h('div', { class: 'cov' },
        h('div', { class: 'row-between small' }, h('span', {}, `Top ${c.n.toLocaleString()} words`), h('span', {}, `${c.k.toLocaleString()} · ${pct(c.p)}`)),
        h('div', { class: 'bar' }, h('div', { class: 'fill', style: `width:${c.p * 100}%` }))))),
    h('div', { class: 'card' },
      h('h3', {}, 'Memory'),
      h('p', {}, retention === null ? 'Retention: not enough reviews yet.' : `Retention (last 30 days): ${pct(retention)} of reviews remembered. Target: ${pct(settings.retention)}.`),
      h('table', { class: 'table' },
        h('tr', {}, h('th', {}, 'Exercise'), h('th', {}, 'Learning'), h('th', {}, 'Review'), h('th', {}, 'Total')),
        CARD_TYPES.map(t => {
          const cs = cards.filter(c => c.type === t);
          return h('tr', {}, h('td', {}, CARD_LABEL[t]), h('td', {}, String(cs.filter(c => c.state === State.Learning || c.state === State.Relearning || c.state === State.New).length)), h('td', {}, String(cs.filter(c => c.state === State.Review).length)), h('td', {}, String(cs.length)));
        }))),
    h('div', { class: 'card' }, h('h3', {}, 'Reviews, last 14 days'), bars(days)),
    h('div', { class: 'card' }, h('h3', {}, 'Coming up'), bars(forecast)),
  );
}
