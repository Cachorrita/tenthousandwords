// Find the most common English words whose usual Spanish translation is more than one word
// (despite → a pesar de, therefore → por lo tanto, weekend → fin de semana).
//
// Sources (in data-src/en-words, not committed):
//   en_50k.txt     English word frequencies from OpenSubtitles 2018 (hermitdave/FrequencyWords, CC-BY-SA 4.0)
//   en-es.sqlite3  WikDict English→Spanish, built from Wiktionary translation tables (CC-BY-SA)
//   ../sentences.tsv  Tatoeba English–Spanish sentence pairs with Spanish lemmas (CC-BY 2.0 FR)
//
// For each English word: candidates = Wiktionary translations + Spanish phrases that keep turning up in the
// Spanish side of sentence pairs that contain the English word. The usual translation is the candidate found in
// the most of those sentence pairs. Words whose usual translation is more than one word are written out.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, '../data-src');
const OUT = path.join(here, '../../wordlists/english_words_multiword_spanish.csv');
const TOP = 10000;
const SAMPLE = 1500;
const ONLY = process.env.ONLY?.split(',');   // check a few words quickly: ONLY=despite,therefore node …
// English grammar words with no word-for-word Spanish (they turn into verb endings): left out
// checked by hand: the phrase came from one film line, not the word itself
const NOT_REALLY = new Set(('quit suicide bet license penalty drunken spade raincoat below safely mercy ' +
  'jolly clack chevy drummer ramp flor sora knickers anti forcibly relentless eldest freelance naught derange subconscious ' +
  'hereby swat sideways eavesdrop unsuccessful positively persona flak bison emerald lifeline heavyweight ' +
  'ufo thirteen eighteen july upper devote register cuisine spicy indifferent accommodate farewell pat sensitive sooner ' +
  'oath mass routine audio lead center cup credit post overtime hence sprung foley freeman outnumber unseen grin').split(' '));
const GRAMMAR = new Set('will would shall should could can may might must cannot do does did'.split(' '));
// Words that look like an inflected form but are words of their own
const KEEP = new Set(('news means thanks clothes glasses pants jeans series species politics physics always perhaps sometimes besides towards ' +
  'afterwards whereas evening morning nothing something anything everything during building meeting feeling wedding painting ceiling ' +
  'beginning ending supposed used married tired scared worried interested excited bored surprised embarrassed ashamed naked indeed ' +
  'hundred red bed need seed speed').split(' '));

const db = new DatabaseSync(path.join(SRC, 'en-words/en-es.sqlite3'), { readOnly: true });
// the tables have no index, so read them into memory once
const SIMPLE = new Set(db.prepare('select written_rep from simple_translation').all().map(r => r.written_rep));
const SENSES = new Map();
for (const r of db.prepare('select written_rep, trans_list from translation order by importance desc, score desc').all()) {
  if (!SENSES.has(r.written_rep)) SENSES.set(r.written_rep, []);
  SENSES.get(r.written_rep).push(r);
}

// ---------- English top words, folded to dictionary forms ----------
const FRAGMENTS = new Set('s t ll m re ve d don didn doesn isn wasn weren aren couldn wouldn shouldn won haven hasn hadn ain gonna wanna gotta mustn needn o y em ya ok'.split(' '));
const IRREGULAR = Object.fromEntries(Object.entries({
  be: 'is are was were been am being', have: 'has had having', do: 'does did done doing', go: 'went gone goes going',
  say: 'said says',  get: 'got gotten', make: 'made', know: 'knew known', think: 'thought', take: 'took taken',
  come: 'came', see: 'saw seen', tell: 'told', find: 'found', give: 'gave given', leave: 'left', feel: 'felt',
  keep: 'kept', bring: 'brought', buy: 'bought', man: 'men', woman: 'women', child: 'children', mean: 'meant',
  hear: 'heard', let: 'lets', put: 'puts', run: 'ran', sit: 'sat', stand: 'stood', lose: 'lost', pay: 'paid',
  meet: 'met', send: 'sent', spend: 'spent', build: 'built', hold: 'held', write: 'wrote written', speak: 'spoke spoken',
  break: 'broke broken', choose: 'chose chosen', drive: 'drove driven', eat: 'ate eaten', fall: 'fell fallen',
  forget: 'forgot forgotten', fly: 'flew flown', begin: 'began begun', drink: 'drank drunk', sing: 'sang sung',
  swim: 'swam swum', throw: 'threw thrown', wear: 'wore worn', win: 'won', sleep: 'slept', teach: 'taught',
  catch: 'caught', fight: 'fought', sell: 'sold', understand: 'understood', steal: 'stole stolen', wake: 'woke woken',
  hide: 'hid hidden', bite: 'bit bitten', shoot: 'shot', ride: 'rode ridden', rise: 'rose risen', foot: 'feet', tooth: 'teeth',
  mouse: 'mice', good: 'better best', bad: 'worse worst', become: 'became', ring: 'rang rung', sink: 'sank sunk',
  shake: 'shook shaken', freeze: 'froze frozen', blow: 'blew blown', grow: 'grew grown', draw: 'drew drawn', swear: 'swore sworn',
  tear: 'tore torn', lie: 'lay lain', lead: 'led', feed: 'fed', bleed: 'bled', flee: 'fled', dig: 'dug', hang: 'hung', stick: 'stuck',
  strike: 'struck', spin: 'spun', seek: 'sought', forgive: 'forgave forgiven', arise: 'arose arisen',
}).flatMap(([base, forms]) => forms.split(' ').map(f => [f, base])));

const entry = w => SIMPLE.has(w);
const baseOf = form => {
  if (IRREGULAR[form]) return IRREGULAR[form];
  if (KEEP.has(form)) return entry(form) ? form : null;
  const tries = [];
  const dbl = /([bcdfgklmnprstvz])\1$/;
  if (form.endsWith('ies')) tries.push(form.slice(0, -3) + 'y');
  if (form.endsWith('es')) tries.push(form.slice(0, -2));
  if (form.endsWith('s')) tries.push(form.slice(0, -1));
  if (form.endsWith('ied')) tries.push(form.slice(0, -3) + 'y');
  if (form.endsWith('ed')) { const b = form.slice(0, -2); tries.push(b, b + 'e'); if (dbl.test(b)) tries.push(b.slice(0, -1)); }
  if (form.endsWith('ing')) { const b = form.slice(0, -3); tries.push(b, b + 'e'); if (dbl.test(b)) tries.push(b.slice(0, -1)); }
  // an inflected form counts as its base word (sleeping → sleep, days → day)
  return tries.find(t => t.length >= 3 && entry(t)) ?? (entry(form) || !tries.length ? form : null);
};

const lemmas = [];            // in frequency order
const formsOf = new Map();    // lemma → English forms seen
for (const line of fs.readFileSync(path.join(SRC, 'en-words/en_50k.txt'), 'utf8').split('\n')) {
  const form = line.split(' ')[0]?.trim();
  if (!form || !/^[a-z]+$/.test(form) || FRAGMENTS.has(form) || (form.length === 1 && form !== 'a' && form !== 'i')) continue;
  const base = baseOf(form);
  if (!base) continue;
  if (!formsOf.has(base)) {
    if (lemmas.length >= TOP) continue;   // past the cut-off: only collect more forms of words already in
    formsOf.set(base, new Set([base])); lemmas.push(base);
  }
  formsOf.get(base).add(form);
}
console.log(`English words: ${lemmas.length} (up to ${lemmas.at(-1)})`);

// ---------- Tatoeba pairs ----------
const norm = s => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()
  .replace(/(^| )sólo(?= |$)/g, '$1solo');   // the old accented spelling counts as the same word
const pairs = [];
const capital = new Map();   // word → [times capitalized mid-sentence, times seen mid-sentence]
for (const line of fs.readFileSync(path.join(SRC, 'sentences.tsv'), 'utf8').split('\n')) {
  const c = line.split('\t');
  if (c.length < 6) continue;
  for (const w of c[1].normalize('NFC').split(/[^\p{L}]+/u).slice(1)) {
    if (!w) continue;
    const k = w.toLowerCase(), a = capital.get(k) ?? [0, 0];
    a[1]++; if (/^\p{Lu}/u.test(w)) a[0]++;
    capital.set(k, a);
  }
  const en = new Set(norm(c[0]).replace(/'/g, ' ').split(' '));
  const es = ' ' + norm(c[1]) + ' ';
  const lem = new Set();
  for (const tok of c[5].split(' ')) {   // ":v,tengas|tener" → tener
    const body = tok.slice(tok.indexOf(',') + 1);
    for (const part of body.split(',')) { const l = part.split('|').at(-1); if (l) lem.add(l.toLowerCase()); }
  }
  pairs.push({ en, es, lem });
}
console.log(`Sentence pairs: ${pairs.length}`);
const isName = w => { const a = capital.get(w); return !!a && a[1] >= 3 && a[0] / a[1] >= 0.6; };

// Index English word → pair numbers
const byEn = new Map();
pairs.forEach((p, i) => { for (const w of p.en) { let a = byEn.get(w); if (!a) byEn.set(w, a = []); a.push(i); } });

// Spanish 2–4 word phrases: how many pairs each appears in (for spotting phrases the dictionary lacks)
const STOP = new Set('el la los las un una unos unas y o que de a en se lo le les me te nos mi tu su es no'.split(' '));
const OPEN_END = new Set('alguna alguno algún algunos algunas todas todos toda todo cada si cualquier ningún ninguna otra otro'.split(' '));
const UNI_SKIP = new Set('como pero más muy bien tan hay'.split(' '));   // too common to be a translation on their own
const FUNC = new Set('de a al del en con por para sin que el la los las un una lo mi tu su se y o'.split(' '));
const NOISY = new Set('estoy estás está estamos están estaba estabas estábamos estaban estaré estará yo tú él ella nosotros ellos ellas usted ustedes uno dos tres cuatro cinco seis siete ocho nueve diez'.split(' '));
const phraseCount = new Map();
const phrasesIn = p => {
  const t = p.es.trim().split(' '), out = new Set();
  for (const w of t) if (!STOP.has(w) && !OPEN_END.has(w) && !FUNC.has(w) && !UNI_SKIP.has(w) && w.length > 2) out.add(w);
  for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= t.length; i++) {
    const g = t.slice(i, i + n);
    if (STOP.has(g.at(-1)) && !['de', 'a', 'que', 'no'].includes(g.at(-1))) continue;   // (ya no)
    if (g.every(x => STOP.has(x))) continue;
    if (OPEN_END.has(g.at(-1))) continue;   // de todas → wait for de todas formas
    if (g.some(x => NOISY.has(x) || isName(x)) || ['me', 'te', 'le', 'nos', 'les', 'que'].includes(g[0])) continue;
    if (['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'mi', 'tu', 'su', 'mis', 'tus', 'sus', 'este', 'esta', 'ese', 'esa', 'es', 'no'].includes(g[0])) continue;
    out.add(g.join(' '));
  }
  return out;
};
for (const p of pairs) { p.ph = phrasesIn(p); for (const g of p.ph) phraseCount.set(g, (phraseCount.get(g) ?? 0) + 1); }

// ---------- matching a Spanish candidate in a sentence ----------
const clean = t => t.replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[¡!¿?.,;:"“”]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const candidatesOf = lemma => {
  const out = [];
  for (const r of SENSES.get(lemma) ?? []) for (const raw of r.trans_list.split(' | ')) {
    if (/[+]|comp\./.test(raw)) continue;
    // "de alguna manera/forma" means de alguna manera or de alguna forma
    const parts = raw.split(/\u200b?\/\u200b?/);
    const first = clean(parts[0]).split(' ');
    const alts = parts.map((x, j) => j > 0 && first.length > 1 && clean(x).split(' ').length === 1 ? [...first.slice(0, -1), clean(x)].join(' ') : x);
    for (const alt of alts) {
      const c = clean(alt).replace(/^(el|la|los|las|un|una|unos|unas) (?=\S)/, '');
      if (c && !/^[\p{Lu}]/u.test(alt.trim()) && c.split(' ').length <= 5 && !out.includes(c)) out.push(c);
    }
  }
  return out;
};
const matches = (cand, p) => {
  if (p.es.includes(` ${cand} `)) return true;
  const words = cand.split(' ');
  let first = words[0];
  if (first.length > 4 && /(ar|er|ir)se$/.test(first)) first = first.slice(0, -2);   // darse → dar
  if (!p.lem.has(first)) return false;
  if (words.length === 1) return true;
  const rest = words.slice(1).filter(w => w !== 'se');
  return rest.length === 0 || p.es.includes(` ${rest.join(' ')} `);
};

// ---------- each English word ----------
const rows = [];
lemmas.forEach((lemma, idx) => {
  if (idx % 1000 === 0) console.log(`… ${idx}`);
  if (ONLY && !ONLY.includes(lemma)) return;
  if (GRAMMAR.has(lemma) || NOT_REALLY.has(lemma) || isName(lemma)) return;
  const ids = new Set();
  for (const f of formsOf.get(lemma)) for (const i of byEn.get(f) ?? []) ids.add(i);
  // very common words: an evenly spread sample of 3,000 pairs is plenty
  if (ids.size > SAMPLE) { const all = [...ids], step = all.length / SAMPLE; ids.clear(); for (let j = 0; j < SAMPLE; j++) ids.add(all[Math.floor(j * step)]); }
  const n = ids.size;
  const wik = candidatesOf(lemma);
  // phrases unusually tied to this English word (≥ 40% of their sentence pairs contain it)
  const found = [];
  if (n >= 5) {
    const local = new Map();
    for (const i of ids) for (const g of pairs[i].ph) local.set(g, (local.get(g) ?? 0) + 1);
    for (const [g, k] of local) if (k >= Math.max(4, n * 0.15) && k / phraseCount.get(g) >= 0.25) {
      const t = g.replace(/ (de|a|que|del|al|en|con|por|para)$/, '');   // both: vaso (de) / a pesar de
      for (const x of [t, g]) if (!found.includes(x)) found.push(x);
    }
  }
  // the words inside a phrase found this way are candidates too (a nadie → nadie)
  for (const g of [...found]) for (const w of g.split(' ')) if (!STOP.has(w) && !OPEN_END.has(w) && !FUNC.has(w) && !UNI_SKIP.has(w) && w.length > 2 && !found.includes(w)) found.push(w);
  const all = [...wik.map(c => c.replace(/(^| )sólo(?= |$)/g, '$1solo')), ...found.filter(g => !wik.includes(g))];
  const scored = [...new Set(all)].map(c => {
    const hit = new Set();
    for (const i of ids) if (matches(c, pairs[i])) hit.add(i);
    return { c, k: hit.size, hit, words: c.split(' ').length, multi: c.includes(' '), fromDict: wik.includes(c) };
  }).sort((a, b) => b.k - a.k || (a.fromDict === b.fromDict ? 0 : a.fromDict ? -1 : 1));
  const without = (a, b) => { let k = 0; for (const i of a.hit) if (!b.hit.has(i)) k++; return k; };
  const inside = (short, long) => ` ${long.c} `.includes(` ${short.c} `) && long.c !== short.c;
  // If the winner is nearly always part of a longer phrase, the phrase is the real translation
  // (repente → de repente, cuenta → darse cuenta de). Repeat while a longer phrase still fits.
  let best = scored[0];
  for (let guard = 0; best && guard < 4; guard++) {
    const longer = scored.filter(l => inside(best, l) && l.k >= 2 && without(best, l) < best.k * 0.35 &&
        (l.fromDict || l.c.split(" ").filter(w => !best.c.split(" ").includes(w)).every(w => FUNC.has(w) || OPEN_END.has(w))))
      .sort((a, b) => b.words - a.words || b.k - a.k)[0];
    if (longer) { best = longer; continue; }
    // several phrases together (al extranjero + en el extranjero): take the most common of them
    const group = scored.filter(l => inside(best, l) && l.k >= 2);
    const union = new Set(group.flatMap(l => [...l.hit]));
    if (group.length > 1 && without(best, { hit: union }) < best.k * 0.35) { best = group.sort((a, b) => b.k - a.k)[0]; continue; }
    break;
  }
  // the best one-word option, counting only sentences where it's used without the phrase
  // (skipping pieces of other phrases: vez in en vez de)
  const fragment = x => {
    const holders = scored.filter(l => inside(x, l) && l.k >= 2);
    return holders.length > 0 && without(x, { hit: new Set(holders.flatMap(l => [...l.hit])) }) < x.k * 0.35;
  };
  const single = best && scored.filter(x => !x.multi && x !== best && !fragment(x)).map(x => ({ c: x.c, k: without(x, best) }))
    .sort((a, b) => b.k - a.k)[0];
  // a phrase found only in the sentences needs enough evidence (no one-off sentence fragments)
  if (best?.multi && !best.fromDict && (best.k < 6 || n < 15)) best = scored.find(x => x.fromDict && x.k >= 3) ?? null;
  // de algodón, vaso de, después de: one real word plus small words, and that word is used alone too → one word
  if (best?.multi) {
    const content = best.c.split(' ').filter(w => !FUNC.has(w));
    if (content.length === 1) {
      const words = best.c.split(' '), coreWord = content[0];
      const core = scored.find(x => x.c === coreWord);
      // the word on its own is a translation and is often used without any of these phrases (después de → después)
      const phrasesWithCore = scored.filter(l => l.multi && l.c.split(' ').includes(coreWord));
      const alone = core ? without(core, { hit: new Set(phrasesWithCore.flatMap(l => [...l.hit])) }) : 0;
      if (wik.includes(coreWord) && (!core || alone >= core.k * 0.3)) return;
      if (wik.includes(coreWord) && words.length === 2 && words[0] === 'de') return;   // de seda, de jamón: the noun is the word
      if (words[0] === coreWord && !wik.includes(best.c)) return;             // supongo que, tipo de
      if (core && without(core, best) >= best.k * 0.3 && !wik.includes(best.c)) return;
    }
  }
  // a one-word translation used about as often as the phrase: the word doesn't need a phrase (what → qué)
  if (best?.multi && single && single.k >= best.k * 0.85) return;
  const dictFirst = wik[0] ?? '';
  let spanish, basis;
  if (best && best.k >= 3) { spanish = best.c; basis = 'sentences'; }
  else if (dictFirst && n < 10) { spanish = best?.k ? best.c : dictFirst; basis = 'dictionary'; }   // too few example sentences to tell
  else return;
  if (spanish.split(' ').length < 2) return;
  // English comparatives are one word, Spanish uses más + adjective (bigger → más grande)
  if (/(er|est)$/.test(lemma) && spanish.includes('más ')) spanish = spanish.slice(spanish.indexOf('más ')).split(' ').slice(0, 2).join(' ');
  rows.push({
    rank: idx + 1, english: lemma, spanish,
    share: n ? Math.round((best?.c === spanish ? best.k : 0) / n * 100) : 0,
    sentences: n, basis,
    single: single && single.k > 0 && best?.c === spanish ? `${single.c} (${Math.round(single.k / n * 100)}%)` : '',
    others: scored.filter(s => s.multi && s.c !== spanish && s.k > 0).slice(0, 3).map(s => s.c).join(' / ') || wik.filter(c => c !== spanish).slice(0, 3).join(' / '),
  });
});

const esc = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
const head = ['english_rank', 'english', 'spanish', 'how_sure', 'share_of_sentences', 'sentence_pairs', 'best_one_word_option', 'other_phrases'];
const sure = r => r.basis === 'dictionary' ? 'dictionary only' : r.share >= 30 && r.sentences >= 10 ? 'high' : 'medium';
if (!ONLY) fs.writeFileSync(OUT, '﻿' + [head.join(','), ...rows.map(r => [r.rank, r.english, r.spanish, sure(r), r.basis === 'dictionary' ? '' : r.share + '%', r.sentences, r.single, r.others].map(esc).join(','))].join('\n') + '\n');
console.log(`Multi-word: ${rows.length} → ${path.relative(process.cwd(), OUT)}`);
for (const w of ONLY ?? ['despite', 'therefore', 'weekend', 'maybe', 'already', 'realize', 'instead', 'sometimes', 'however', 'cat', 'need']) {
  const r = rows.find(x => x.english === w);
  console.log(w.padEnd(10), r ? `${r.spanish}  [${sure(r)} ${r.share}% of ${r.sentences}]  single: ${r.single}` : '(one word)');
}
