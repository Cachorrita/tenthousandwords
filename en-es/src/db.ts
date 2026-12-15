// Data types, the IndexedDB database (via Dexie), settings and the word list.
import Dexie, { type Table } from 'dexie';

export interface Word {
  r: number;            // id: frequency rank in the original (Mexico-weighted) list; extra words 20001+
  w: string;            // dictionary form (verbs: infinitive)
  pos: string;
  en: string;           // main English meaning
  alt: string[];        // other meanings
  d: '' | Dialect;      // regional word (Mexican / mostly Spain / Rioplatense)
  notes: string[];      // e.g. 'Mexican meaning'
  reg?: Register;       // hand-checked register (see scripts/register.csv)
  use?: string;         // usage note shown on the card
  mine?: boolean;       // added by you on the Words page (ids from 100001)
  lit?: string;         // idioms: what the words say word for word (ponerse al día = "to put oneself at the day")
  sp?: string[];        // other accepted spellings (wey for güey)
  f: string[];          // forms merged into this word (tengo, tiene...)
  ex: { es: string; en: string; t: string; id: string }[];  // Tatoeba sentences
  mx: { es: string; t: string; c?: 'AR' | 'ES' }[];        // film lines (Mexican, or Argentine / Spanish when c = 'AR' / 'ES')
  o?: number[];         // learning-order position for each variant: [mx, neutral, es, ar]
}

export type Dialect = 'MX' | 'ES' | 'AR';
export const DIALECT: Record<Dialect, { flag: string; label: string; word: string }> = {
  MX: { flag: '🇲🇽', label: '🇲🇽 Mexican', word: '🇲🇽 Mexican word' },
  ES: { flag: '🇪🇸', label: '🇪🇸 Mostly Spain', word: '🇪🇸 Mostly Spain' },
  AR: { flag: '🇦🇷', label: '🇦🇷 Rioplatense', word: '🇦🇷 Rioplatense word' },
};

// Which kind of Spanish to prioritize: reorders the word list by how common each word is there.
export type Variant = 'neutral' | 'es' | 'mx' | 'ar';
export const VARIANTS: { id: Variant; flag: string; label: string; help: string }[] = [
  { id: 'neutral', flag: '🌎', label: 'Prioritize neutral Spanish', help: 'Words common across Mexico, Spain and Argentina come first. Regional words come later.' },
  { id: 'es', flag: '🇪🇸', label: 'Prioritize Spain Spanish', help: 'Spain’s everyday words (vale, coche, vosotros) move up.' },
  { id: 'mx', flag: '🇲🇽', label: 'Prioritize Mexican Spanish', help: 'Mexico’s everyday words (güey, ahorita, órale) move up.' },
  { id: 'ar', flag: '🇦🇷', label: 'Prioritize Rioplatense Spanish (Argentina and Uruguay)', help: 'Vos, che, pibe, laburo and friends move up.' },
];
const VARIANT_INDEX: Record<Variant, number> = { mx: 0, neutral: 1, es: 2, ar: 3 };

export type Register = 'slur' | 'vulgar' | 'varies' | 'also-slur' | 'also-vulgar';
export const REGISTER_LABEL: Record<Register, string> = {
  slur: 'Slur', vulgar: 'Vulgar', varies: '⚠️ Varies by country', 'also-slur': '⚠️ Also a slur', 'also-vulgar': 'Also vulgar slang',
};
/** Position in the learning order for the chosen kind of Spanish (1 = learned first). */
export const posOf = (w: Word) => w.o?.[VARIANT_INDEX[settings.variant]] ?? w.r;
export const rankLabel = (w: Word) => w.mine ? '✎ mine' : `#${posOf(w)}`;
export const variantFlag = () => VARIANTS.find(v => v.id === settings.variant)!.flag;
export const isOffensive = (w: Word) => w.reg === 'slur' || w.reg === 'vulgar';

export type Pace = 'gentle' | 'standard' | 'fast';
export const PACES: { id: Pace; label: string; help: string }[] = [
  { id: 'gentle', label: 'Gentle', help: 'English → Spanish once a word is well remembered (usually after 2–3 reviews). Fill in the sentence after that, once you can produce the word. Fewest reviews.' },
  { id: 'standard', label: 'Standard', help: 'English → Spanish after you get the reading card right once. Fill in the sentence a review or two later. Most words have all four exercises within about a week.' },
  { id: 'fast', label: 'Fast', help: 'Every exercise unlocks as soon as you’ve seen the word. The most practice, and the most reviews.' },
];
export type CardType = 'read' | 'listen' | 'produce' | 'cloze';
export const CARD_TYPES: CardType[] = ['read', 'listen', 'produce', 'cloze'];
export const CARD_LABEL: Record<CardType, string> = {
  read: 'Spanish → English', listen: 'Listen → write', produce: 'English → Spanish', cloze: 'Fill in the sentence',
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
  variant: Variant;
  skipSpain: boolean;
  skipMexico: boolean;
  skipRio: boolean;
  includeVulgar: boolean;  // vulgar words and slurs: off until you switch them on (see loadExplicit)
  types: Record<'listen' | 'produce' | 'cloze', boolean>;
  pace: Pace;             // how soon English → Spanish and fill-in-the-sentence cards unlock
  voiceURI: string;
  mixVoices: string[];    // downloaded voices that take turns reading the cards
  regionVoices: boolean;  // Mexican words read by a Mexican voice, Spain words by a Spain voice, etc.
  rate: number;
  autoplay: boolean;
  w: number[] | null;   // personal FSRS parameters from the optimizer
  placementDone: boolean;
  queued: number[];
  myWords: Word[];        // words you added yourself (kept with your settings, so backups include them)       // words picked on the Words page to learn next (ids, in the order picked)
  lastBackup: number | null;    // when a backup file was last exported
  backupSnooze: number | null;  // "remind me later" until this time
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 15, maxReviews: 200, retention: 0.9, variant: 'mx', skipSpain: true, skipMexico: false, skipRio: false, includeVulgar: false,
  types: { listen: true, produce: true, cloze: true }, pace: 'standard',
  voiceURI: '', mixVoices: [], regionVoices: true, rate: 0.95, autoplay: true, w: null, placementDone: false, queued: [], myWords: [],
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
  if (patch.variant) applyOrder();
}

// ---- word list ----
export let words: Word[] = [];
export const byRank = new Map<number, Word>();
export const realWords = new Set<string>();             // every known word and form (for grading)
export const byEnglish = new Map<string, Word[]>();     // gloss -> words (to spot synonyms)

const glossKeys = (w: Word) => [w.en, ...w.alt].flatMap(g => g.split(/[;,/]\s*/)).map(g => g.trim().toLowerCase().replace(/^to /, '')).filter(Boolean);

let core: Word[] = [];   // words.json as it came: no vulgar words, slurs or swearing in the examples

async function getJson(file: string) {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res.json();
}

export async function loadWords() {
  core = await getJson('words.json');
  try { await applyExplicit(settings.includeVulgar); }
  catch (e) { console.warn('Vulgar words could not be loaded, carrying on without them.', e); await applyExplicit(false); }
}

/**
 * Vulgar words and slurs live in their own file, words-explicit.json (made by scripts/split-explicit.mjs).
 * This is the only place that requests it, and only when the setting is on. Off: the words are dropped again.
 * Progress on them is kept; their cards wait until the setting is back on.
 */
export async function applyExplicit(on: boolean) {
  if (on) {
    const extra: { words: Word[]; patch: Record<number, Partial<Word>> } = await getJson('words-explicit.json');
    words = [...core.map(w => extra.patch[w.r] ? { ...w, ...extra.patch[w.r] } : w), ...extra.words];
  } else words = core;
  syncMyWords();
}

/** Rebuild the word list's lookups, with your own words (settings.myWords) added at the end. */
export function syncMyWords() {
  words = [...words.filter(w => !w.mine), ...settings.myWords.map(w => ({ ...w, mine: true }))];
  applyOrder();
  byRank.clear(); realWords.clear(); byEnglish.clear();
  for (const w of words) {
    byRank.set(w.r, w);
    realWords.add(w.w);
    for (const f of w.f) realWords.add(f);
    for (const k of glossKeys(w)) { if (!byEnglish.has(k)) byEnglish.set(k, []); byEnglish.get(k)!.push(w); }
  }
}

export const MY_FIRST = 100001;
/** Add or update one of your own words. */
export async function saveMyWord(w: Word) {
  const list = settings.myWords.filter(x => x.r !== w.r);
  await saveSettings({ myWords: [...list, { ...w, mine: true }].sort((a, b) => a.r - b.r) });
  syncMyWords();
}
export function nextMyId() { return Math.max(MY_FIRST - 1, ...settings.myWords.map(w => w.r)) + 1; }
/** Delete one of your own words, with its cards and review history. */
export async function deleteMyWord(r: number) {
  await db.transaction('rw', db.cards, db.logs, async () => {
    await db.cards.where('rank').equals(r).delete();
    await db.logs.where('rank').equals(r).delete();
  });
  await saveSettings({ myWords: settings.myWords.filter(w => w.r !== r), queued: settings.queued.filter(x => x !== r) });
  syncMyWords();
}
/** Sort the word list into the learning order of the chosen kind of Spanish. */
export function applyOrder() { words.sort((a, b) => posOf(a) - posOf(b)); }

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
