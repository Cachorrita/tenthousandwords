// Browse/search the words and phrases, see your status, mark words as known or skip them.
import { State } from 'ts-fsrs';
import { db, settings, saveSettings, saveMyWord, deleteMyWord, nextMyId, words, REGISTER_LABEL, rankLabel, DIALECT, type CardRow, type Register, type Word } from '../db';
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
    h('option', { value: 'mine' }, 'My words'),
    h('option', { value: 'single' }, 'Single words'),
    h('option', { value: 'phrase' }, 'Phrases'),
    h('option', { value: 'idiom' }, 'Idioms'),
    (settings.includeVulgar ? Object.keys(REGISTER_LABEL) as Register[] : []).map(r => h('option', { value: r }, REGISTER_LABEL[r].replace('⚠️ ', ''))));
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
      (!regFilter.value || (regFilter.value === 'mine' ? !!w.mine : regFilter.value === 'phrase' ? w.w.includes(' ') : regFilter.value === 'idiom' ? !!w.lit : regFilter.value === 'single' ? !w.w.includes(' ') : w.reg === regFilter.value)) &&
      (!q || stripAccents(w.w).includes(q) || w.en.toLowerCase().includes(q) || w.f.some(x => stripAccents(x) === q)));
    shown = 0;
    list.replaceChildren(more);
    while (shown < target && shown < matches.length) showMore();
    if (!matches.length) more.textContent = regFilter.value === 'mine' && !q ? 'You haven’t added any words yet. Use “＋ Add a word” above.' : 'No words match.';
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
        w.mine ? h('button', { class: 'link small', title: 'Edit', 'aria-label': 'Edit', onclick: () => openForm(w) }, '✎') : null,
        w.mine ? h('button', { class: 'link small', onclick: async () => {
          if (!confirm(`Delete “${w.w}” and its progress? This can’t be undone.`)) return;
          await deleteMyWord(w.r); cardsByRank.delete(w.r); alpha = null; render(true);
        } , title: 'Delete', 'aria-label': 'Delete' }, '🗑') : null,
        st !== 'skipped' ? h('button', { class: 'link small', title: picked ? 'Take it out of the study queue' : st === 'new' ? 'Learn this word in your next study session' : 'Review this word in your next study session, even if it isn’t due', onclick: togglePick }, picked ? 'Unpick' : 'Study next') : null,
        st === 'new' ? h('button', { class: 'link small', onclick: markKnown }, 'I know it') : null,
        h('button', { class: 'link small', onclick: toggleSkip }, st === 'skipped' ? 'Unskip' : 'Skip')));
    return rowEl;
  };

  search.addEventListener('input', () => render());
  filter.addEventListener('change', () => render());
  regFilter.addEventListener('change', () => render());
  sort.addEventListener('change', () => { localStorage.setItem('words-sort', sort.value); render(); });
  // ---------- your own words ----------
  const formBox = h('div', {});
  const openForm = (edit?: Word) => {
    const field = (label: string, input: HTMLElement, help = '') => h('label', { class: 'field' }, h('span', {}, label), input, help ? h('small', { class: 'muted' }, help) : null);
    const es = h('input', { type: 'text', lang: 'es', autocapitalize: 'off', spellcheck: false, value: edit?.w ?? search.value.trim(), placeholder: 'e.g. chamba' });
    const en = h('input', { type: 'text', value: edit?.en ?? '', placeholder: 'e.g. job, work' });
    const exEs = h('input', { type: 'text', lang: 'es', value: edit?.ex[0] ? edit.ex[0].es.replace(edit.ex[0].t, `*${edit.ex[0].t}*`) : '', placeholder: 'e.g. Tengo mucha chamba hoy.' });
    const exEn = h('input', { type: 'text', value: edit?.ex[0]?.en ?? '', placeholder: 'e.g. I have a lot of work today.' });
    const where = h('select', {}, [['', 'Everywhere'], ['MX', '🇲🇽 Mexico'], ['ES', '🇪🇸 Spain'], ['AR', '🇦🇷 Argentina']].map(([v, l]) => h('option', { value: v, selected: (edit?.d ?? '') === v }, l)));
    const note = h('input', { type: 'text', value: edit?.use ?? '', placeholder: 'Anything you want to remember about it' });
    const next = h('input', { type: 'checkbox', checked: !edit });
    const msg = h('p', { class: 'note' });
    let confirmedDup = false;
    const save = async () => {
      const w = es.value.trim().replace(/\s+/g, ' '), meaning = en.value.trim();
      if (!w || !meaning) { msg.textContent = 'Type the Spanish and what it means.'; return; }
      // the example's blank: the word itself, or the form marked *like this*
      let sentence = exEs.value.trim(), t = '';
      const star = sentence.match(/\*([^*]+)\*/);
      if (star) { t = star[1].trim(); sentence = sentence.replace(/\*([^*]+)\*/, '$1'); }
      else if (sentence) {
        const m = sentence.match(new RegExp(`(^|[^\\p{L}])(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=[^\\p{L}]|$)`, 'iu'));
        if (m) t = m[2];
        else { msg.textContent = `The example doesn’t contain “${w}”. If it uses another form, put it between stars: “Mañana *voy* al cine.”`; return; }
      }
      const dup = words.find(o => o !== edit && stripAccents(o.w.toLowerCase()) === stripAccents(w.toLowerCase()));
      if (dup && !confirmedDup) {
        msg.textContent = `“${dup.w}” is already in the list (${rankLabel(dup)}: ${dup.en}). Press ${edit ? 'Save changes' : 'Add word'} again to keep yours anyway.`;
        confirmedDup = true; return;
      }
      const r = edit?.r ?? nextMyId();
      await saveMyWord({
        r, w, en: meaning, alt: [], pos: w.includes(' ') ? 'phrase' : '', d: where.value as Word['d'], notes: [],
        ...(note.value.trim() ? { use: note.value.trim() } : {}),
        f: t && t.toLowerCase() !== w.toLowerCase() ? [t.toLowerCase()] : [],
        ex: sentence ? [{ es: sentence, en: exEn.value.trim(), t: t || w, id: '' }] : [], mx: [],
      });
      if (next.checked && !settings.queued.includes(r)) await saveSettings({ queued: [...settings.queued, r] });
      formBox.replaceChildren(); alpha = null;
      regFilter.value = 'mine'; search.value = ''; render();
    };
    formBox.replaceChildren(h('div', { class: 'my-word form' },
      h('h3', {}, edit ? `Edit “${edit.w}”` : 'Add your own word'),
      field('Spanish', es, 'A word or a phrase.'),
      field('Meaning in English', en),
      field('Example sentence (optional)', exEs, 'Lets you practise it in a sentence. If the sentence uses another form, mark it with stars: “Ayer *chambeé* mucho.”'),
      field('The example in English (optional)', exEn),
      field('Where is it used?', where),
      field('Note (optional)', note),
      edit ? null : h('label', { class: 'check' }, next, h('span', {}, 'Study it next'), h('small', { class: 'muted' }, 'Learn it at the start of your next study session.')),
      msg,
      h('div', { class: 'actions left' },
        h('button', { class: 'btn primary', onclick: save }, edit ? 'Save changes' : 'Add word'),
        h('button', { class: 'btn', onclick: () => formBox.replaceChildren() }, 'Cancel'))));
    es.focus();
    formBox.scrollIntoView({ block: 'nearest' });
  };
  const addBtn = h('button', { class: 'link small', onclick: () => openForm() }, '＋ Add a word');

  mount(root, h('div', { class: 'card' }, h('div', { class: 'row-between filters' }, search, filter, regFilter, sort),
    h('div', { class: 'add-row' }, addBtn), formBox, list));
  render();
  search.focus();
}
