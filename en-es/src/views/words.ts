// Browse/search the words and phrases, see your status, mark words as known or skip them.
import { State } from 'ts-fsrs';
import { db, settings, saveSettings, words, REGISTER_LABEL, rankLabel, DIALECT, type CardRow, type Register, type Word } from '../db';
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

  const search = h('input', { type: 'search', placeholder: 'Search…', title: 'Search Spanish or English', class: 'search' });
  const filter = h('select', { title: 'Status' }, ['all', 'new', 'picked', 'learning', 'known', 'skipped'].map(v => h('option', { value: v }, v === 'picked' ? 'Study next' : v[0].toUpperCase() + v.slice(1))));
  const regFilter = h('select', { title: 'Register' },
    h('option', { value: '' }, 'All words'),
    h('option', { value: 'single' }, 'Single words'),
    h('option', { value: 'phrase' }, 'Phrases'),
    h('option', { value: 'idiom' }, 'Idioms'),
    (Object.keys(REGISTER_LABEL) as Register[]).map(r => h('option', { value: r }, REGISTER_LABEL[r].replace('⚠️ ', ''))));
  // Order: most common first (the learning order), or alphabetical the Spanish way (ñ after n, accents ignored)
  const sort = h('select', { title: 'Order' },
    h('option', { value: 'freq' }, 'Most common'),
    h('option', { value: 'az' }, 'A → Z'),
    h('option', { value: 'za' }, 'Z → A'));
  sort.value = localStorage.getItem('words-sort') ?? 'freq';
  if (!sort.value) sort.value = 'freq';
  const collator = new Intl.Collator('es', { sensitivity: 'base' });
  let alpha: Word[] | null = null;   // sorted once, when first needed
  const ordered = () => {
    if (sort.value === 'freq') return words;
    alpha ??= [...words].sort((a, b) => collator.compare(a.w, b.w) || a.w.localeCompare(b.w, 'es'));
    return sort.value === 'za' ? [...alpha].reverse() : alpha;
  };
  const list = h('div', { class: 'word-list' });

  // Show words in pages of 150; more load as you scroll near the bottom, all the way to the last word.
  const PAGE = 150;
  let matches: Word[] = [], shown = 0;
  const more = h('p', { class: 'muted small center' });
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) showMore(); }, { rootMargin: '800px' });
  const showMore = () => {
    if (shown >= matches.length) return;
    const next = matches.slice(shown, shown + PAGE);
    shown += next.length;
    const rows = next.map(row);
    more.before(...rows);
    requestAnimationFrame(() => rows.forEach(fitCheck));
    more.textContent = shown < matches.length ? `Showing ${shown.toLocaleString()} of ${matches.length.toLocaleString()} · scroll for more` : `${matches.length.toLocaleString()} word${matches.length === 1 ? '' : 's'}`;
  };
  // A meaning too long for its line gets a ▾ button next to the status that shows all of it.
  const fitCheck = (r: HTMLElement) => {
    const en = r.querySelector<HTMLElement>('.en'), btn = r.querySelector<HTMLElement>('.expand');
    if (!en || !btn || r.classList.contains('open')) return;
    btn.classList.toggle('hidden', !en.querySelector('.lit') && en.scrollWidth <= en.clientWidth + 1);   // idioms always have more to show
  };
  let resizeTimer = 0;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => list.querySelectorAll<HTMLElement>('.word-row').forEach(fitCheck), 150); };
  window.addEventListener('resize', onResize);
  new MutationObserver((_, mo) => { if (!root.contains(list)) { window.removeEventListener('resize', onResize); mo.disconnect(); } }).observe(root, { childList: true });

  const render = (keep = false) => {
    const q = stripAccents(search.value.trim().toLowerCase());
    const f = filter.value;
    const target = keep ? Math.max(shown, PAGE) : PAGE;
    matches = ordered().filter(w =>
      (f === 'all' || (f === 'picked' ? status(w) !== 'skipped' && settings.queued.includes(w.r) : status(w) === f)) &&
      (!regFilter.value || (regFilter.value === 'phrase' ? w.w.includes(' ') : regFilter.value === 'idiom' ? !!w.lit : regFilter.value === 'single' ? !w.w.includes(' ') : w.reg === regFilter.value)) &&
      (!q || stripAccents(w.w).includes(q) || w.en.toLowerCase().includes(q) || w.f.some(x => stripAccents(x) === q)));
    shown = 0;
    list.replaceChildren(more);
    while (shown < target && shown < matches.length) showMore();
    if (!matches.length) more.textContent = 'No words match.';
    io.disconnect(); io.observe(more);
  };

  const row = (w: Word) => {
    const st = status(w);
    const read = cardsByRank.get(w.r)?.find(c => c.type === 'read');
    const markKnown = async () => {
      const r = knownRow(w.r, 30);
      await db.cards.put(r);
      cardsByRank.set(w.r, [...(cardsByRank.get(w.r) || []).filter(c => c.type !== 'read'), r]);
      render(true);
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
      render(true);
    };
    // put a new word at the front of the study queue (or take it out again)
    const picked = st !== 'skipped' && settings.queued.includes(w.r);
    const togglePick = async () => {
      await saveSettings({ queued: picked ? settings.queued.filter(r => r !== w.r) : [...settings.queued, w.r] });
      render(true);
    };
    const expand: HTMLButtonElement = h('button', {
      class: 'expand hidden', title: 'Show the full meaning', 'aria-expanded': 'false',
      onclick: () => {
        const open = rowEl.classList.toggle('open');
        expand.textContent = open ? '▴' : '▾';
        expand.title = open ? 'Show less' : 'Show the full meaning';
        expand.setAttribute('aria-expanded', String(open));
      },
    }, '▾');
    const rowEl = h('div', { class: `word-row ${st}${picked ? ' picked' : ''}` },
      h('span', { class: 'muted small rank' }, rankLabel(w)),
      h('button', { class: 'icon', onclick: () => speak(w.w, false, w) }, '🔊'),
      h('span', { class: 'w' }, w.w, w.d ? ' ' + DIALECT[w.d].flag : ''),
      h('span', { class: 'en muted' }, w.en, w.lit ? h('span', { class: 'lit' }, ` · 💡 idiom, literally “${w.lit}”`) : null),
      h('span', { class: `status small ${st}` }, h('span', {}, picked ? '★ next up' : st === 'known' && read ? `known · ${pct(retrievability(read))}` : st), expand),
      h('span', { class: 'row-actions' },
        st !== 'skipped' ? h('button', { class: 'link small', title: picked ? 'Take it out of the study queue' : st === 'new' ? 'Learn this word in your next study session' : 'Review this word in your next study session, even if it isn’t due', onclick: togglePick }, picked ? 'Unpick' : 'Study next') : null,
        st === 'new' ? h('button', { class: 'link small', onclick: markKnown }, 'I know it') : null,
        h('button', { class: 'link small', onclick: toggleSkip }, st === 'skipped' ? 'Unskip' : 'Skip')));
    return rowEl;
  };

  search.addEventListener('input', () => render());
  filter.addEventListener('change', () => render());
  regFilter.addEventListener('change', () => render());
  sort.addEventListener('change', () => { localStorage.setItem('words-sort', sort.value); render(); });
  mount(root, h('div', { class: 'card' }, h('div', { class: 'row-between filters' }, search, filter, regFilter, sort), list));
  render();
  search.focus();
}
