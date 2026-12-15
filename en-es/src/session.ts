// Builds a study session: due reviews (most-likely-forgotten first) mixed with new words in rank order,
// and handles cards that come back later in the same session (learning steps).
import { State } from 'ts-fsrs';
import { db, settings, saveSettings, words, byRank, dayStart, type CardRow, type CardType, type Word, isOffensive } from './db';
import { newRow, retrievability } from './srs';

export type QueueItem =
  | { kind: 'intro'; word: Word }
  | { kind: 'card'; row: CardRow };

const enabledType = (t: CardType) => t === 'read' || settings.types[t];

/** Regional words the learner chose to skip (never for the region they prioritize). Applies to reviews too. */
export function regionSkipped(w: Word) {
  return (settings.skipSpain && settings.variant !== 'es' && w.d === 'ES') ||
    (settings.skipMexico && settings.variant !== 'mx' && w.d === 'MX') ||
    (settings.skipRio && settings.variant !== 'ar' && w.d === 'AR');
}

export function wordAllowed(w: Word) {
  if (regionSkipped(w)) return false;
  if (!settings.includeVulgar && isOffensive(w)) return false;
  return true;
}

export async function todayCounts(now = Date.now()) {
  const start = dayStart(now);
  const logs = await db.logs.where('review').aboveOrEqual(start).toArray();
  const introduced = await db.cards.where('created').aboveOrEqual(start).filter(c => c.type === 'read' && !c.seeded).count();
  return { reviews: logs.length, introduced, again: logs.filter(l => l.rating === 1).length };
}

export async function dueCards(now = Date.now()) {
  const rows = await db.cards.where('due').belowOrEqual(now).filter(c => !c.suspended && enabledType(c.type)).toArray();
  return rows.filter(r => { const w = byRank.get(r.rank); return w && !regionSkipped(w) && (r.type !== 'cloze' || w.ex.length || w.mx.length); });
}

/** Words you picked on the Words page ("Study next"), in the order you picked them.
 *  New ones get introduced; ones you've started have all their cards reviewed now, even if they aren't due. */
export async function queuedWords() {
  const fresh: Word[] = [], cards: CardRow[] = [];
  if (!settings.queued.length) return { fresh, cards };
  const keep: number[] = [];
  for (const r of settings.queued) {
    const w = byRank.get(r); if (!w) { keep.push(r); continue; }   // a vulgar word while they're switched off: it waits
    const rows = (await db.cards.where('rank').equals(r).toArray()).filter(c => !c.suspended && enabledType(c.type));
    const all = await db.cards.where('rank').equals(r).count();
    if (!all) fresh.push(w);
    else if (rows.length) cards.push(...rows.sort((a, b) => CARD_ORDER.indexOf(a.type) - CARD_ORDER.indexOf(b.type)));
    else continue;   // skipped since: drop it
    keep.push(r);
  }
  if (keep.length !== settings.queued.length) await saveSettings({ queued: keep });
  return { fresh, cards };
}
const CARD_ORDER: CardType[] = ['read', 'listen', 'produce', 'cloze'];

/** Take a word off the "Study next" list (once it's been introduced or reviewed). */
export async function unpick(rank: number) {
  if (settings.queued.includes(rank)) await saveSettings({ queued: settings.queued.filter(r => r !== rank) });
}

export async function nextNewWords(n: number) {
  if (n <= 0) return [];
  const started = new Set((await db.cards.orderBy('rank').uniqueKeys()) as number[]);
  for (const r of settings.queued) started.add(r);   // picked words come separately
  const out: Word[] = [];
  for (const w of words) {
    if (out.length >= n) break;
    if (!started.has(w.r) && wordAllowed(w)) out.push(w);
  }
  return out;
}

export async function overview(now = Date.now()) {
  const [due, today, queued] = await Promise.all([dueCards(now), todayCounts(now), queuedWords()]);
  // words you picked yourself always come, even past the daily limits
  const newLeft = Math.max(0, settings.newPerDay - today.introduced, queued.fresh.length);
  const reviewsLeft = Math.max(0, settings.maxReviews - today.reviews);
  const dueIds = new Set(due.map(c => c.id));
  const pickedExtra = queued.cards.filter(c => !dueIds.has(c.id)).length;   // picked cards that weren't due anyway
  return { due: Math.min(due.length, reviewsLeft) + pickedExtra, dueTotal: due.length + pickedExtra, newLeft,
    queued: queued.fresh.length + new Set(queued.cards.map(c => c.rank)).size, today };
}

export async function buildQueue(now = Date.now()): Promise<QueueItem[]> {
  const { newLeft, today } = await overview(now);
  const reviewsLeft = Math.max(0, settings.maxReviews - today.reviews);
  const picked = await queuedWords();
  const pickedIds = new Set(picked.cards.map(c => c.id));
  const due = (await dueCards(now)).filter(c => !pickedIds.has(c.id));
  // Cards in learning come first (they're on a short timer), then reviews by lowest recall chance.
  const learning = due.filter(r => r.state === State.Learning || r.state === State.Relearning).sort((a, b) => a.due - b.due);
  const reviews = due.filter(r => r.state === State.Review).sort((a, b) => retrievability(a, now) - retrievability(b, now));
  const fresh = due.filter(r => r.state === State.New).sort((a, b) => a.rank - b.rank);
  const reviewItems: QueueItem[] = [...learning, ...reviews, ...fresh].slice(0, Math.max(reviewsLeft, learning.length)).map(row => ({ kind: 'card', row }));
  const newItems: QueueItem[] = [...picked.fresh, ...(await nextNewWords(newLeft - picked.fresh.length))].map(word => ({ kind: 'intro', word }));
  // Mix: a new word after every 3 reviews (words you picked come straight away: their cards, then the new ones).
  const out: QueueItem[] = picked.cards.map(row => ({ kind: 'card', row }));
  for (let i = 0; i < picked.fresh.length; i++) out.push(newItems.shift()!);
  while (reviewItems.length || newItems.length) {
    for (let i = 0; i < 3 && reviewItems.length; i++) out.push(reviewItems.shift()!);
    if (newItems.length) out.push(newItems.shift()!);
  }
  return out;
}

const hasSentence = (w: Word) => w.ex.length > 0 || w.mx.length > 0;

/** Create the first cards for a word you just met. (Fast pace: every exercise at once; they come up from the next session.) */
export async function introduceWord(word: Word, now = Date.now()) {
  const rows = [newRow(word.r, 'read', now)];
  if (settings.types.listen) rows.push(newRow(word.r, 'listen', now));
  const later: CardRow[] = [];
  if (settings.pace === 'fast') {
    if (settings.types.produce) later.push(newRow(word.r, 'produce', now));
    if (settings.types.cloze && hasSentence(word)) later.push(newRow(word.r, 'cloze', now));
  }
  await db.cards.bulkPut([...rows, ...later]);
  await unpick(word.r);
  return rows;
}

/** After a successful review, unlock the next exercise types for that word (see PACES in db.ts). Returns newly created rows.
 *  Stability = days until recall drops to 90%. A first "Good" gives about 2–3 days. */
export async function unlockAfter(row: CardRow, now = Date.now()) {
  if (row.state !== State.Review) return [];
  const word = byRank.get(row.rank);
  if (!word) return [];
  const pace = settings.pace;
  const want: CardType[] = [];
  if (row.type === 'read') {
    if (settings.types.listen) want.push('listen');
    if (settings.types.produce && (pace !== 'gentle' || row.stability >= 3)) want.push('produce');
    if (settings.types.cloze && hasSentence(word) && (pace === 'fast' || (pace === 'standard' && row.stability >= 3))) want.push('cloze');
  }
  if (row.type === 'produce' && settings.types.cloze && row.stability >= 7 && hasSentence(word)) want.push('cloze');
  const created: CardRow[] = [];
  for (const t of want) {
    const id = `${row.rank}:${t}`;
    if (!(await db.cards.get(id))) { const r = newRow(row.rank, t, now); await db.cards.put(r); created.push(r); }
  }
  return created;
}

/** Session queue that lets cards come back a few cards later (learning steps, new-word quizzes). */
type Slot = QueueItem & { after?: number };
export class Session {
  items: Slot[];
  served = 0;
  done = 0;
  constructor(items: QueueItem[]) { this.items = items; }
  next(now = Date.now()): QueueItem | undefined {
    if (!this.items.length) return undefined;
    const ready = (it: Slot) => (it.after ?? 0) <= this.served && (it.kind === 'intro' || it.row.due <= now + 60_000);
    let idx = this.items.findIndex(ready);
    // nothing ready: take whatever becomes ready soonest rather than leave you waiting
    if (idx < 0) idx = this.items.reduce((best, it, i) => ((it.after ?? 0) < (this.items[best].after ?? 0) ? i : best), 0);
    this.served++;
    return this.items.splice(idx, 1)[0];
  }
  private later(row: CardRow, gap: number) {
    this.items.unshift({ kind: 'card', row, after: this.served + gap });
  }
  /** Put a card back if it's due again within 30 minutes (learning steps). */
  requeue(row: CardRow, now = Date.now()) {
    if (row.due - now > 30 * 60_000) return;
    this.later(row, row.due - now < 2 * 60_000 ? 3 : 8);
  }
  /** New cards created during the session (e.g. the first quiz on a word just introduced). */
  insertLater(row: CardRow, gap: number) { this.later(row, gap); }
  get remaining() { return this.items.length; }
}
