// Grades a typed Spanish answer and turns it into an FSRS rating.
//   exact → Good (Easy if quick) · missing accent / small typo / wrong verb form → Hard
//   accent that changes the meaning, typo that makes another real word, n for ñ, wrong word → Again
import { Rating, type Grade } from 'ts-fsrs';

export type Verdict = 'correct' | 'accent' | 'typo' | 'form' | 'meaning-accent' | 'real-word' | 'enye' | 'wrong';
export interface GradeResult { rating: Grade; verdict: Verdict; message: string }

export const normalize = (s: string) =>
  s.normalize('NFC').toLowerCase().trim().replace(/^[¿¡"'.,;:!?\s]+|["'.,;:!?\s]+$/g, '').replace(/\s+/g, ' ');

/** Remove accents and ü's dots, but keep ñ (it's a different letter). */
export const stripAccents = (s: string) =>
  s.normalize('NFD').replace(/[́̀̈]/g, '').normalize('NFC');

/** Edit distance that counts a swap of two neighbouring letters as one mistake. */
export function editDistance(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

export interface GradeContext {
  target: string;          // the exact answer wanted (for fill-in cards, the form in the sentence)
  lemma: string;           // dictionary form
  lemmaForms: string[];    // other forms of the same word
  spellings?: string[];    // accepted alternative spellings of the target
  realWords: Set<string>;  // every Spanish word/form we know of
  ms: number;              // how long the answer took
  hintUsed?: boolean;
}

export function gradeAnswer(raw: string, ctx: GradeContext): GradeResult {
  const a = normalize(raw), t = normalize(ctx.target);
  const cap = (r: GradeResult): GradeResult => (ctx.hintUsed && r.rating > Rating.Hard ? { ...r, rating: Rating.Hard, message: r.message + ' (hint used, so it counts as Hard)' } : r);

  if (!a) return { rating: Rating.Again, verdict: 'wrong', message: 'No answer' };
  if (a === t) {
    const quick = ctx.ms < 2500 + 120 * t.length;
    return cap({ rating: quick ? Rating.Easy : Rating.Good, verdict: 'correct', message: quick ? 'Correct, and fast!' : 'Correct!' });
  }
  // Accepted alternative spelling (wey for güey)
  if (ctx.spellings?.some(s => normalize(s) === a))
    return cap({ rating: Rating.Good, verdict: 'correct', message: `Correct! (also spelled “${ctx.target}”)` });
  // Right word, different form (only matters when a specific form was asked for)
  const forms = new Set([ctx.lemma, ...ctx.lemmaForms].map(normalize));
  if (forms.has(a)) {
    const msg = t === normalize(ctx.lemma) ? `Right word! Give the dictionary form: “${ctx.target}”` : `Right word, wrong form: this sentence needs “${ctx.target}”`;
    return { rating: Rating.Hard, verdict: 'form', message: msg };
  }
  // n instead of ñ
  if (t.includes('ñ') && stripAccents(a) === stripAccents(t).replace(/ñ/g, 'n'))
    return { rating: Rating.Again, verdict: 'enye', message: `ñ and n are different letters: “${ctx.target}”` };
  // Only accents differ
  if (stripAccents(a) === stripAccents(t)) {
    if (ctx.realWords.has(a)) return { rating: Rating.Again, verdict: 'meaning-accent', message: `The accent changes the meaning: “${a}” is a different word from “${ctx.target}”` };
    return cap({ rating: Rating.Hard, verdict: 'accent', message: `Almost! Watch the accent: “${ctx.target}”` });
  }
  // One small typo in a longer word
  if (t.length >= 5 && editDistance(stripAccents(a), stripAccents(t)) === 1) {
    if (ctx.realWords.has(a)) return { rating: Rating.Again, verdict: 'real-word', message: `“${a}” is a different word. The answer is “${ctx.target}”` };
    return cap({ rating: Rating.Hard, verdict: 'typo', message: `Small typo: “${ctx.target}”` });
  }
  return { rating: Rating.Again, verdict: 'wrong', message: `The answer is “${ctx.target}”` };
}

/** Character-level diff: marks letters in your answer that don't belong, and letters of the answer you missed. */
export function diffSegments(answer: string, target: string) {
  const a = answer, b = target, eq = (x: string, y: string) => x.toLowerCase() === y.toLowerCase();
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    dp[i][j] = eq(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const yours: { ch: string; ok: boolean }[] = [], correct: { ch: string; ok: boolean }[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && eq(a[i], b[j])) { yours.push({ ch: a[i], ok: true }); correct.push({ ch: b[j], ok: true }); i++; j++; }
    else if (j < b.length && (i >= a.length || dp[i][j + 1] >= dp[i + 1][j])) { correct.push({ ch: b[j], ok: false }); j++; }
    else { yours.push({ ch: a[i], ok: false }); i++; }
  }
  return { yours, correct };
}
