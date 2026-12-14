// Thin wrapper around ts-fsrs: converts between stored rows and ts-fsrs cards,
// applies a rating, and computes how likely you are to remember a card right now.
import { fsrs, generatorParameters, createEmptyCard, default_w, State, type Card, type Grade, type FSRS } from 'ts-fsrs';
import { db, settings, DAY, type CardRow, type CardType, type LogRow } from './db';

let scheduler: FSRS;
export function makeScheduler(): FSRS {
  const w = settings.w && settings.w.length === default_w.length ? settings.w : undefined;
  scheduler = fsrs(generatorParameters({
    request_retention: settings.retention,
    maximum_interval: 3650,
    enable_fuzz: true,
    enable_short_term: true,
    learning_steps: ['1m', '10m'],
    relearning_steps: ['10m'],
    ...(w ? { w } : {}),
  }));
  return scheduler;
}

const toCard = (r: CardRow): Card => ({
  due: new Date(r.due), stability: r.stability, difficulty: r.difficulty, scheduled_days: r.scheduled_days,
  learning_steps: r.learning_steps, reps: r.reps, lapses: r.lapses, state: r.state as State,
  last_review: r.last_review ? new Date(r.last_review) : undefined,
});

export function newRow(rank: number, type: CardType, now = Date.now()): CardRow {
  const c = createEmptyCard(new Date(now));
  return {
    id: `${rank}:${type}`, rank, type, due: now, stability: c.stability, difficulty: c.difficulty,
    scheduled_days: c.scheduled_days, learning_steps: c.learning_steps, reps: 0, lapses: 0, state: State.New,
    last_review: null, suspended: 0, seeded: 0, created: now,
  };
}

/** A card for a word the placement test says you already know. */
export function knownRow(rank: number, stability: number, now = Date.now()): CardRow {
  const row = newRow(rank, 'read', now);
  const firstCheck = 3 + Math.random() * stability * 1.5;   // spread spot-checks out
  return {
    ...row, state: State.Review, stability, difficulty: 4, reps: 1, seeded: 1,
    last_review: now, due: now + firstCheck * DAY, scheduled_days: Math.round(firstCheck),
  };
}

/** Apply a rating; returns the updated row and a log entry. */
export function review(row: CardRow, grade: Grade, now: number, extra: Pick<LogRow, 'ms' | 'answer' | 'verdict'>) {
  const { card, log } = scheduler.next(toCard(row), new Date(now), grade);
  const updated: CardRow = {
    ...row, due: card.due.getTime(), stability: card.stability, difficulty: card.difficulty,
    scheduled_days: card.scheduled_days, learning_steps: card.learning_steps, reps: card.reps, lapses: card.lapses,
    state: card.state, last_review: card.last_review ? card.last_review.getTime() : now,
  };
  const entry: LogRow = {
    cardId: row.id, rank: row.rank, type: row.type, rating: log.rating, state: log.state, due: log.due.getTime(),
    stability: log.stability, difficulty: log.difficulty, scheduled_days: log.scheduled_days,
    learning_steps: log.learning_steps, review: log.review.getTime(), ...extra,
  };
  return { updated, entry };
}

export async function commitReview(row: CardRow, grade: Grade, now: number, extra: Pick<LogRow, 'ms' | 'answer' | 'verdict'>) {
  const { updated, entry } = review(row, grade, now, extra);
  await db.transaction('rw', db.cards, db.logs, async () => {
    await db.cards.put(updated);
    await db.logs.add(entry);
  });
  return updated;
}

/** Chance (0–1) you'd remember the card now, using the FSRS-6 forgetting curve. */
export function retrievability(row: CardRow, now = Date.now()) {
  if (row.state === State.New || !row.last_review || row.stability <= 0) return 0;
  const w = settings.w && settings.w.length === default_w.length ? settings.w : default_w;
  const decay = w[20];
  const factor = Math.pow(0.9, -1 / decay) - 1;
  const t = Math.max(0, (now - row.last_review) / DAY);
  return Math.pow(1 + factor * t / row.stability, -decay);
}

export function intervalText(ms: number) {
  const m = ms / 60_000;
  if (m < 60) return `${Math.max(1, Math.round(m))} min`;
  const h = m / 60;
  if (h < 24) return `${Math.round(h)} h`;
  const d = h / 24;
  if (d < 45) return `${Math.round(d)} day${Math.round(d) === 1 ? '' : 's'}`;
  if (d < 365) return `${Math.round(d / 30)} months`;
  return `${(d / 365).toFixed(1)} years`;
}
