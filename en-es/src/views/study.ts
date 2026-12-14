// The study session: new-word intros and the four exercise types.
import { Rating, type Grade } from 'ts-fsrs';
import { byRank, realWords, settings, synonymsOf, CARD_LABEL, type CardRow, type Word, REGISTER_LABEL, rankLabel, DIALECT } from '../db';
import { gradeAnswer, normalize, diffSegments, type GradeResult } from '../grading';
import { buildQueue, introduceWord, unlockAfter, unpick, Session } from '../session';
import { commitReview, review, intervalText } from '../srs';
import { requestPersistence } from '../backup';
import { speak, prefetch } from '../speech';
import { h, mount, accentBar, onKeys, pct } from '../ui';

const isTyping = () => document.activeElement instanceof HTMLInputElement;

export async function studyView(root: HTMLElement, goHome: () => void) {
  requestPersistence();
  const session = new Session(await buildQueue());
  const stats = { reviewed: 0, introduced: 0, correct: 0 };
  const header = h('div', { class: 'study-head' });
  const stage = h('div', { class: 'stage' });
  mount(root, header, stage);

  const updateHeader = () => header.replaceChildren(
    h('button', { class: 'link', onclick: () => { onKeys(null); goHome(); } }, '← Done for now'),
    h('span', { class: 'muted' }, `${stats.reviewed + stats.introduced} done · ${session.remaining} to go`),
  );

  const nextItem = () => {
    updateHeader();
    const item = session.next();
    if (!item) return finish();
    if (item.kind === 'intro') showIntro(item.word);
    else showCard(item.row);
  };

  const finish = () => {
    onKeys(null);
    updateHeader();
    mount(stage, h('div', { class: 'card center' },
      h('h2', {}, session.done || stats.reviewed || stats.introduced ? '¡Listo! That’s everything for now.' : 'Nothing due right now.'),
      stats.reviewed ? h('p', {}, `${stats.reviewed} reviews · ${pct(stats.correct / stats.reviewed)} remembered`) : null,
      stats.introduced ? h('p', {}, `${stats.introduced} new words`) : null,
      h('button', { class: 'btn primary', onclick: goHome }, 'Back home'),
    ));
  };

  // ---------- new word ----------
  function showIntro(word: Word) {
    prefetch([word.w, ...word.ex.slice(0, 1).map(e => e.es), ...word.mx.slice(0, 1).map(m => m.es)], word);
    const go = async () => {
      onKeys(null);
      const rows = await introduceWord(word);
      session.insertLater(rows[0], 3);                 // recognise it in a few cards
      if (rows[1]) session.insertLater(rows[1], 7);    // then hear it
      stats.introduced++;
      nextItem();
    };
    mount(stage, h('div', { class: 'card' },
      h('div', { class: 'tag-row' }, h('span', { class: 'badge new' }, 'New word'), h('span', { class: 'muted' }, rankLabel(word))),
      wordBlock(word, true),
      meaningBlock(word),
      examplesBlock(word),
      formsBlock(word),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: go }, 'Got it →')),
    ));
    if (settings.autoplay) speak(word.w, false, word);
    onKeys(e => { if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === ' ' && !isTyping()) { e.preventDefault(); speak(word.w, false, word); } });
  }

  // ---------- a review card ----------
  function showCard(row: CardRow) {
    const word = byRank.get(row.rank);
    if (!word) return nextItem();
    prefetch([word.w, ...word.ex.slice(0, 1).map(e => e.es), ...word.mx.slice(0, 1).map(m => m.es)], word);
    const started = performance.now();
    if (row.type === 'read') return readCard(row, word, started);
    return typedCard(row, word, started);
  }

  function readCard(row: CardRow, word: Word, started: number) {
    const reveal = () => {
      const ms = performance.now() - started;
      const answer = (grade: Grade) => finishCard(row, grade, ms, undefined, 'self');
      mount(stage, h('div', { class: 'card' },
        cardTop(row, word),
        wordBlock(word, true),
        meaningBlock(word),
        examplesBlock(word),
        h('div', { class: 'actions two' },
          gradeButton(row, Rating.Again, 'Missed it', '1', () => answer(Rating.Again)),
          gradeButton(row, Rating.Good, 'Got it', '2', () => answer(Rating.Good)),
        ),
      ));
      onKeys(e => {
        if (e.key === '1') answer(Rating.Again);
        else if (e.key === '2' || e.key === 'Enter') answer(Rating.Good);
        else if (e.key === ' ') { e.preventDefault(); speak(word.w, false, word); }
      });
    };
    mount(stage, h('div', { class: 'card' },
      cardTop(row, word),
      wordBlock(word, true),
      h('p', { class: 'muted center' }, 'Do you know what it means?'),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: reveal }, 'Show answer')),
    ));
    if (settings.autoplay) speak(word.w, false, word);
    onKeys(e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(); } });
  }

  function typedCard(row: CardRow, word: Word, started: number) {
    const input = h('input', { class: 'answer', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: false, placeholder: 'Escribe en español…', lang: 'es' });
    const note = h('p', { class: 'note' });
    let hintUsed = false;
    let prompt: Node, target = word.w, sentence: { es: string; en?: string; t: string; c?: string } | null = null;

    if (row.type === 'listen') {
      prompt = h('div', { class: 'listen' },
        h('button', { class: 'btn big-audio', onclick: () => speak(word.w, false, word) }, '🔊 Play'),
        h('button', { class: 'btn', onclick: () => speak(word.w, true, word) }, '🐢 Slow'),
        h('p', { class: 'muted' }, 'Type the word you hear'));
      setTimeout(() => speak(word.w, false, word), 150);
    } else if (row.type === 'produce') {
      prompt = h('div', {},
        h('div', { class: 'english' }, word.en),
        word.alt.length ? h('div', { class: 'muted' }, `also: ${word.alt.join(' · ')}`) : null,
        h('div', { class: 'muted small' }, [word.pos, word.lit ? 'idiom' : '', word.d ? DIALECT[word.d].word.replace(/word$/, word.pos.includes('phrase') ? 'phrase' : 'word') : '', word.reg ? REGISTER_LABEL[word.reg] : ''].filter(Boolean).join(' · ')),
        h('p', { class: 'muted' }, 'How do you say it in Spanish?'));
    } else {
      sentence = pickSentence(word);
      target = sentence.t;
      const re = new RegExp(`(^|[^\\p{L}])(${escapeRe(sentence.t)})(?=[^\\p{L}]|$)`, 'iu');
      const parts = sentence.es.replace(re, '$1\u0000').split('\u0000');
      const hintBtn: HTMLButtonElement = h('button', { class: 'link', onclick: () => { hintUsed = true; hintBtn.replaceWith(h('span', { class: 'hint' }, `Dictionary form: ${word.w}`)); input.focus(); } }, 'Show hint');
      prompt = h('div', {},
        h('div', { class: 'sentence' }, parts[0], h('span', { class: 'blank' }, '_____'), parts[1] ?? ''),
        sentence.en ? h('div', { class: 'muted' }, sentence.en) : h('div', { class: 'muted' }, `(${word.en})`),
        hintBtn);
    }

    const submit = () => {
      const raw = input.value;
      if (!raw.trim()) { input.focus(); return; }
      const ms = performance.now() - started;
      // Another word that also fits the English? Let them try again without penalty.
      if (row.type === 'produce') {
        const syn = synonymsOf(word).find(o => normalize(o.w) === normalize(raw));
        if (syn && normalize(raw) !== normalize(word.w)) {
          note.textContent = `“${syn.w}” also means that, but this card is for a different word. It starts with “${word.w[0]}”.`;
          hintUsed = true; input.select(); return;
        }
      }
      const result = gradeAnswer(raw, { target, lemma: word.w, lemmaForms: word.f, spellings: target === word.w ? word.sp : undefined, realWords, ms, hintUsed });
      showResult(row, word, raw, target, result, ms, sentence);
    };

    mount(stage, h('div', { class: 'card' },
      cardTop(row, word),
      prompt,
      h('form', { class: 'answer-row', onsubmit: (e: Event) => { e.preventDefault(); submit(); } }, input, h('button', { class: 'btn primary', type: 'submit' }, 'Check')),
      accentBar(input),
      note,
    ));
    input.focus();
    onKeys(e => { if (e.key === ' ' && e.ctrlKey && row.type === 'listen') { e.preventDefault(); speak(word.w, false, word); } });
  }

  function showResult(row: CardRow, word: Word, raw: string, target: string, result: GradeResult, ms: number, sentence: { es: string; en?: string; t: string; c?: string } | null) {
    let rating = result.rating;
    const cls = rating === Rating.Again ? 'again' : rating === Rating.Hard ? 'hard' : 'good';
    const commit = () => finishCard(row, rating, ms, raw, result.verdict);
    const override = rating <= Rating.Hard
      ? h('button', { class: 'btn', onclick: () => { rating = Rating.Good; commit(); } }, 'I was right, count it')
      : null;
    const diff = result.verdict === 'correct' ? null : h('div', { class: 'diff' },
      h('span', { class: 'muted' }, 'You wrote: '),
      ...(() => { const d = diffSegments(normalize(raw), normalize(target)); return [
        h('span', {}, d.yours.map(s => h('span', { class: s.ok ? '' : 'bad' }, s.ch))),
        h('span', { class: 'muted' }, '  ·  Answer: '),
        h('strong', {}, d.correct.map(s => h('span', { class: s.ok ? '' : 'missed' }, s.ch)))]; })());
    mount(stage, h('div', { class: 'card' },
      cardTop(row, word),
      h('div', { class: `verdict ${cls}` }, result.message),
      diff,
      sentence ? h('div', { class: 'sentence done' }, sentence.es) : null,
      sentence ? h('div', { class: 'muted center' }, sentence.en ?? (sentence.c === 'AR' ? '(from an Argentine film)' : sentence.c === 'ES' ? '(from a Spanish film)' : '(from a Mexican film)')) : null,
      wordBlock(word, false),
      meaningBlock(word),
      row.type !== 'cloze' ? examplesBlock(word) : null,
      h('div', { class: 'actions' }, override, h('button', { class: 'btn primary', onclick: commit }, `Continue · next in ${previewInterval(row, rating)}`)),
    ));
    speak(sentence ? sentence.es : target, false, word);
    onKeys(e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
  }

  async function finishCard(row: CardRow, grade: Grade, ms: number, answer: string | undefined, verdict: string) {
    onKeys(null);
    const updated = await commitReview(row, grade, Date.now(), { ms: Math.round(ms), answer, verdict });
    await unpick(row.rank);   // a "Study next" word has had its turn
    stats.reviewed++;
    session.done++;
    if (grade >= Rating.Hard) stats.correct++;
    session.requeue(updated);
    await unlockAfter(updated);
    nextItem();
  }

  nextItem();
}

// ---------- pieces ----------
function cardTop(row: CardRow, word: Word) {
  return h('div', { class: 'tag-row' }, h('span', { class: `badge ${row.type}` }, CARD_LABEL[row.type]), h('span', { class: 'muted' }, rankLabel(word)));
}

function wordBlock(word: Word, big: boolean) {
  return h('div', { class: big ? 'word big' : 'word' },
    h('span', {}, word.w),
    h('button', { class: 'icon', title: 'Play (space)', onclick: () => speak(word.w, false, word) }, '🔊'));
}

function meaningBlock(word: Word) {
  const chips = [
    word.d ? h('span', { class: `chip ${word.d.toLowerCase()}` }, DIALECT[word.d].label) : null,
    word.reg ? h('span', { class: `chip reg-${word.reg}` }, REGISTER_LABEL[word.reg]) : null,
    word.pos ? h('span', { class: 'chip' }, word.pos) : null,
    word.lit ? h('span', { class: 'chip idiom', title: 'The meaning is not word for word' }, '💡 Idiom') : null,
  ];
  return h('div', { class: 'meaning' },
    h('div', { class: 'english' }, word.en),
    word.alt.length ? h('div', { class: 'muted' }, word.alt.join(' · ')) : null,
    h('div', { class: 'chips' }, chips),
    word.lit ? h('div', { class: 'literal muted small' }, 'Literally: ', h('i', {}, `“${word.lit}”`)) : null,
    word.use ? h('div', { class: `usage reg-${word.reg ?? 'clean'}` }, word.use) : null);
}

function examplesBlock(word: Word) {
  const ex = word.ex[0], mx = word.mx[0];
  if (!ex && !mx) return null;
  return h('div', { class: 'examples' },
    ex ? h('div', { class: 'example' },
      h('button', { class: 'icon', onclick: () => speak(ex.es, false, word) }, '🔊'),
      h('div', {}, h('div', {}, ex.es), h('div', { class: 'muted' }, ex.en))) : null,
    mx ? h('div', { class: 'example' },
      h('button', { class: 'icon', onclick: () => speak(mx.es, false, word) }, '🔊'),
      h('div', {}, h('div', {}, mx.es), h('div', { class: 'muted small' }, mx.c === 'AR' ? 'From an Argentine film' : mx.c === 'ES' ? 'From a Spanish film' : 'From a Mexican film'))) : null);
}

function formsBlock(word: Word) {
  if (!word.f.length || word.pos !== 'verb' && word.pos !== 'verb phrase') return null;
  return h('div', { class: 'muted small forms' }, `You'll also see: ${word.f.slice(0, 8).join(', ')}`);
}

function gradeButton(row: CardRow, grade: Grade, label: string, key: string, onclick: () => void) {
  return h('button', { class: `btn ${grade === Rating.Again ? 'again' : 'good'}`, onclick },
    h('span', {}, label), h('span', { class: 'small muted' }, ` ${previewInterval(row, grade)} · ${key}`));
}

function previewInterval(row: CardRow, grade: Grade) {
  const now = Date.now();
  return intervalText(review(row, grade, now, { ms: 0 }).updated.due - now);
}

function pickSentence(word: Word): { es: string; en?: string; t: string; c?: string } {
  const pool = [...word.ex, ...word.mx.map(m => ({ ...m, en: undefined }))];
  // favour translated sentences, but mix in film lines
  const withEn = word.ex.length && Math.random() < 0.7 ? word.ex : pool;
  return withEn[Math.floor(Math.random() * withEn.length)];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

