// Data types, the IndexedDB database (via Dexie), settings and the word list.
import Dexie, { type Table } from 'dexie';

export interface Word {
  r: number;            // frequency rank (Mexico-weighted)
  w: string;            // dictionary form (verbs: infinitive)
  pos: string;
  en: string;           // main English meaning
  alt: string[];        // other meanings
  d: '' | 'MX' | 'ES';  // Mexican / mostly-Spain word
  notes: string[];      // e.g. 'Mexican meaning'
  reg?: Register;       // hand-checked register (see scripts/register.csv)
  use?: string;         // usage note shown on the card
  sp?: string[];        // other accepted spellings (wey for güey)
  f: string[];          // forms merged into this word (tengo, tiene...)
  ex: { es: string; en: string; t: string; id: string }[];  // Tatoeba sentences
  mx: { es: string; t: string }[];                         // Mexican film lines
}

export type Register = 'slur' | 'vulgar' | 'varies' | 'also-slur' | 'also-vulgar';
export const REGISTER_LABEL: Record<Register, string> = {
  slur: 'Slur', vulgar: 'Vulgar', varies: '⚠️ Varies by country', 'also-slur': '⚠️ Also a slur', 'also-vulgar': 'Also vulgar slang',
};
/** Card label: frequency rank, or "Slang" for the extra Mexican slang words (ids 20001+). */
export const rankLabel = (w: Word) => (w.r > 20000 ? '🇲🇽 Slang' : `#${w.r}`);
export const isOffensive = (w: Word) => w.reg === 'slur' || w.reg === 'vulgar';

export type CardType = 'read' | 'listen' | 'produce' | 'cloze';
export const CARD_TYPES: CardType[] = ['read', 'listen', 'produce', 'cloze'];
export const CARD_LABEL: Record<CardType, string> = {
  read: 'Read → English', listen: 'Listen → write', produce: 'English → Spanish', cloze: 'Fill in the sentence',
};

export interface CardRow {
  id: string;           // `${rank}:${type}`
  rank: number;
  type: CardType;
  due: number;          // ms timestamp
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;        // ts-fsrs State: 0 New, 1 Learning, 2 Review, 3 Relearning
  last_review: number | null;
  suspended: 0 | 1;
  seeded: 0 | 1;        // created as "already known" by the placement test
  created: number;
}

export interface LogRow {
  id?: number;
  cardId: string;
  rank: number;
  type: CardType;
  rating: number;       // 1 Again, 2 Hard, 3 Good, 4 Easy
  state: number;        // state before the review
  due: number;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  review: number;       // ms timestamp
  ms: number;           // time taken to answer
  answer?: string;
  verdict?: string;
}

export interface Settings {
  newPerDay: number;
  maxReviews: number;
  retention: number;
  skipSpain: boolean;
  includeVulgar: boolean;
  types: Record<'listen' | 'produce' | 'cloze', boolean>;
  voiceURI: string;
  rate: number;
  autoplay: boolean;
  w: number[] | null;   // personal FSRS parameters from the optimizer
  placementDone: boolean;
  lastBackup: number | null;    // when a backup file was last exported
  backupSnooze: number | null;  // "remind me later" until this time
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 15, maxReviews: 200, retention: 0.9, skipSpain: true, includeVulgar: true,
  types: { listen: true, produce: true, cloze: true },
  voiceURI: '', rate: 0.95, autoplay: true, w: null, placementDone: false,
  lastBackup: null, backupSnooze: null,
};

class AppDB extends Dexie {
  declare cards: Table<CardRow, string>;
  declare logs: Table<LogRow, number>;
  declare meta: Table<{ key: string; value: unknown }, string>;
  constructor() {
    super('spanish-fsrs');
    this.version(1).stores({
      cards: 'id, rank, type, due, state, suspended, created',
      logs: '++id, cardId, rank, review',
      meta: 'key',
    });
  }
}
export const db = new AppDB();

export let settings: Settings = structuredClone(DEFAULT_SETTINGS);
export async function loadSettings() {
  const row = await db.meta.get('settings');
  settings = { ...structuredClone(DEFAULT_SETTINGS), ...(row?.value as Partial<Settings> ?? {}) };
  settings.types = { ...DEFAULT_SETTINGS.types, ...settings.types };
  return settings;
}
export async function saveSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  await db.meta.put({ key: 'settings', value: settings });
}

// ---- word list ----
export let words: Word[] = [];
export const byRank = new Map<number, Word>();
export const realWords = new Set<string>();             // every known word and form (for grading)
export const byEnglish = new Map<string, Word[]>();     // gloss -> words (to spot synonyms)

const glossKeys = (w: Word) => [w.en, ...w.alt].flatMap(g => g.split(/[;,/]\s*/)).map(g => g.trim().toLowerCase().replace(/^to /, '')).filter(Boolean);

export async function loadWords() {
  const res = await fetch(`${import.meta.env.BASE_URL}data/words.json`);
  words = await res.json();
  for (const w of words) {
    byRank.set(w.r, w);
    realWords.add(w.w);
    for (const f of w.f) realWords.add(f);
    for (const k of glossKeys(w)) { if (!byEnglish.has(k)) byEnglish.set(k, []); byEnglish.get(k)!.push(w); }
  }
}
export function synonymsOf(word: Word): Word[] {
  const out = new Set<Word>();
  for (const k of glossKeys(word)) for (const o of byEnglish.get(k) || []) if (o !== word) out.add(o);
  return [...out];
}

// "Today" starts at 4am, so late-night study counts for the same day.
export function dayStart(now = Date.now()) {
  const d = new Date(now);
  if (d.getHours() < 4) d.setDate(d.getDate() - 1);
  d.setHours(4, 0, 0, 0);
  return d.getTime();
}
export const DAY = 86_400_000;
