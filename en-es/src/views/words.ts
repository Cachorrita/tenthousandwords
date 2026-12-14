// Browse/search the 10,000 words, see your status, mark words as known or skip them.
import { State } from 'ts-fsrs';
import { db, words, REGISTER_LABEL, rankLabel, type CardRow, type Register, type Word } from '../db';
import { knownRow, retrievability } from '../srs';
import { stripAccents } from '../grading';
import { speak } from '../speech';
import { h, mount, onKeys, pct } from '../ui';

export async function wordsView(root: HTMLElement) {
  onKeys(null);
  const cardsByRank = new Map<number, CardRow[]>();
  for (const c of await db.cards.toArray()) { if (!cardsByRank.has(c.rank)) cardsByRank.set(c.rank, []); cardsByRank.get(c.rank)!.push(c); }

  const status = (w: Word) => {
    const cs = cardsByRank.get(w.r);
    if (!cs) return 'new';
    if (cs.every(c => c.suspended)) return 'skipped';
    const read = cs.find(c => c.type === 'read');
    return read && read.state === State.Review ? 'known' : 'learning';
  };

  const search = h('input', { type: 'search', placeholder: 'Search Spanish or English…', class: 'search' });
  const filter = h('select', {}, ['all', 'new', 'learning', 'known', 'skipped'].map(v => h('option', { value: v }, v[0].toUpperCase() + v.slice(1))));
  const regFilter = h('select', { title: 'Register' },
    h('option', { value: '' }, 'All words'),
    (Object.keys(REGISTER_LABEL) as Register[]).map(r => h('option', { value: r }, REGISTER_LABEL[r].replace('⚠️ ', ''))));
  const list = h('div', { class: 'word-list' });

  const render = () => {
    const q = stripAccents(search.value.trim().toLowerCase());
    const f = filter.value;
    const out: Word[] = [];
    for (const w of words) {
      if (out.length >= 150) break;
      if (f !== 'all' && status(w) !== f) continue;
      if (regFilter.value && w.reg !== regFilter.value) continue;
      if (q && !stripAccents(w.w).includes(q) && !w.en.toLowerCase().includes(q) && !w.f.some(x => stripAccents(x) === q)) continue;
      out.push(w);
    }
    list.replaceChildren(...out.map(row), out.length >= 150 ? h('p', { class: 'muted small center' }, 'Showing the first 150. Search to narrow it down.') : h('span'));
  };

  const row = (w: Word) => {
    const st = status(w);
    const read = cardsByRank.get(w.r)?.find(c => c.type === 'read');
    const markKnown = async () => {
      const r = knownRow(w.r, 30);
      await db.cards.put(r);
      cardsByRank.set(w.r, [...(cardsByRank.get(w.r) || []).filter(c => c.type !== 'read'), r]);
      render();
    };
    const toggleSkip = async () => {
      const cs = cardsByRank.get(w.r);
      if (!cs) {   // never studied: create a suspended card so it's skipped
        const r: CardRow = { ...knownRow(w.r, 1), state: State.New, suspended: 1, seeded: 1 };
        await db.cards.put(r); cardsByRank.set(w.r, [r]);
      } else {
        const to: 0 | 1 = st === 'skipped' ? 0 : 1;
        for (const c of cs) { c.suspended = to; await db.cards.put(c); }
      }
      render();
    };
    return h('div', { class: `word-row ${st}` },
      h('span', { class: 'muted small rank' }, rankLabel(w)),
      h('button', { class: 'icon', onclick: () => speak(w.w) }, '🔊'),
      h('span', { class: 'w' }, w.w, w.d === 'MX' ? ' 🇲🇽' : w.d === 'ES' ? ' 🇪🇸' : ''),
      h('span', { class: 'en muted' }, w.en),
      h('span', { class: `status small ${st}` }, st === 'known' && read ? `known · ${pct(retrievability(read))}` : st),
      h('span', { class: 'row-actions' },
        st === 'new' ? h('button', { class: 'link small', onclick: markKnown }, 'I know it') : null,
        h('button', { class: 'link small', onclick: toggleSkip }, st === 'skipped' ? 'Unskip' : 'Skip')));
  };

  search.addEventListener('input', render);
  filter.addEventListener('change', render);
  regFilter.addEventListener('change', render);
  mount(root, h('div', { class: 'card' }, h('div', { class: 'row-between filters' }, search, filter, regFilter), list));
  render();
  search.focus();
}
