// The most used Spanish expressions of more than one word (por cierto, de hecho, o sea, a lo mejor, darse cuenta…),
// whatever their English is. Starts from Spanish, so phrases whose English is also several words aren't missed.
//
// Sources (data-src, not committed):
//   es-en.data        Spanish Wiktionary entries with English meanings (doozan/spanish_data, CC-BY-SA)
//   activ/plain       ACTIV-ES film and TV dialogue from Argentina, Mexico and Spain (CC-BY-NC-SA 4.0)
//   sentences.tsv     Tatoeba English–Spanish sentence pairs (CC-BY 2.0 FR)
//   lemmas_es.txt     conjugated form → verb, so "me di cuenta" counts for darse cuenta
// Writes wordlists/spanish_multiword_expressions.csv, most used first, with a count per country.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(here, '../data-src');
const OUT = path.join(here, '../../wordlists/spanish_multiword_expressions.csv');
const MIN_PER_MILLION = 2;   // keep expressions used at least this often
// Asked for by name: always in the list, however rare. dictionary phrase → how to show it
const MUST_INCLUDE = new Map([
  ['poner los cuernos', { show: 'poner los cuernos', english: 'to cheat on (someone), to be unfaithful to' }],
]);

// ---------- dictionary: multi-word headwords ----------
const KEEP_POS = new Set(['adv', 'phrase', 'prep', 'conj', 'interj', 'v', 'adj', 'pron', 'n', 'proverb', 'num', 'det', 'art', 'particle']);
const entries = new Map();   // phrase → { pos, gloss, tags }
{
  const text = fs.readFileSync(path.join(SRC, 'es-en.data'), 'utf8');
  for (const block of text.split('_____\n')) {
    const lines = block.split('\n');
    const head = lines[0]?.trim();
    if (!head || !head.includes(' ') || head.split(' ').length > 6 || /[A-ZÁÉÍÓÚÑ0-9]/.test(head)) continue;
    const pos = (lines.find(l => l.startsWith('pos: ')) ?? '').slice(5).trim();
    if (!KEEP_POS.has(pos)) continue;
    const glosses = lines.filter(l => /^\s+gloss: /.test(l)).map(l => l.replace(/^\s+gloss: /, '').trim());
    const tags = lines.filter(l => /^\s+q: /.test(l)).map(l => l.replace(/^\s+q: /, '').trim());
    // skip "plural of", "alternative form of" and similar
    const real = glosses.filter(g => !/^(plural|feminine|masculine|alternative|obsolete|archaic|misspelling|eye dialect|pronunciation spelling|nonstandard|rare form)( form| spelling)? of /i.test(g));
    if (!real.length) continue;
    const prev = entries.get(head);
    if (prev) { prev.gloss.push(...real); prev.tags.push(...tags); continue; }
    entries.set(head, { pos, gloss: real, tags });
  }
}
console.log(`Dictionary phrases: ${entries.size}`);

// ---------- verbs: conjugated form → infinitive ----------
const lemmaOf = new Map();
for (const line of fs.readFileSync(path.join(SRC, 'lemmas_es.txt'), 'utf8').replace(/^﻿/, '').split('\n')) {
  const [lemma, form] = line.trim().split('\t');
  if (lemma && form && /(ar|er|ir|ír)$/.test(lemma) && !lemmaOf.has(form)) lemmaOf.set(form, lemma);
}

// Phrases led by a verb (darse cuenta, tener que, hacer falta) match any form of the verb, with "se" anywhere nearby.
const byVerb = new Map();     // infinitive → [{ phrase, rest }]
const fixed = new Set();      // everything else must match word for word
for (const [phrase, e] of entries) {
  const words = phrase.split(' ');
  const m = (e.pos === 'v' || e.pos === 'phrase') && words[0].match(/^(.+?(?:ar|er|ir|ír))(se|le|la|lo|las|los|les|nos|te|me)?$/);
  if (m) {
    const rest = words.slice(1);
    if (!byVerb.has(m[1])) byVerb.set(m[1], []);
    byVerb.get(m[1]).push({ phrase, rest });
  } else fixed.add(phrase);
}

// ---------- count in dialogue ----------
const tokenize = s => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(' ').filter(Boolean);
const counts = new Map();     // phrase → { MX, ES, AR, other, tatoeba }
const totals = { MX: 0, ES: 0, AR: 0, other: 0, tatoeba: 0 };
const CLITIC = new Set(['me', 'te', 'se', 'nos', 'os', 'le', 'les', 'lo', 'la', 'los', 'las']);
const scan = (tokens, where) => {
  totals[where] += tokens.length;
  const add = p => { let c = counts.get(p); if (!c) counts.set(p, c = { MX: 0, ES: 0, AR: 0, other: 0, tatoeba: 0 }); c[where]++; };
  for (let i = 0; i < tokens.length; i++) {
    let key = tokens[i];
    for (let n = 2; n <= 6 && i + n <= tokens.length; n++) {
      key += ' ' + tokens[i + n - 1];
      if (fixed.has(key)) add(key);
    }
    // verb phrases: the verb in any form (with clitics attached or before it), then the rest of the phrase
    const tok = tokens[i].replace(/(me|te|se|nos|os|le|les|lo|la|los|las)+$/, '');
    const verb = lemmaOf.get(tokens[i]) ?? lemmaOf.get(tok) ?? (byVerb.has(tokens[i]) ? tokens[i] : byVerb.has(tok) ? tok : null);
    const list = verb && byVerb.get(verb);
    if (!list) continue;
    for (const { phrase, rest } of list) {
      let j = i + 1, ok = true;
      for (const w of rest) {
        if (w === 'se' || w === 'uno') continue;
        while (j < tokens.length && CLITIC.has(tokens[j]) && tokens[j] !== w) j++;   // "darse cuenta" ← "se dio cuenta"
        if (tokens[j] !== w) { ok = false; break; }
        j++;
      }
      if (ok && rest.length) add(phrase);
    }
  }
};
const COUNTRY = { Mexico: 'MX', Spain: 'ES', Argentina: 'AR' };
const plain = path.join(SRC, 'activ/plain');
for (const f of fs.readdirSync(plain)) scan(tokenize(fs.readFileSync(path.join(plain, f), 'utf8')), COUNTRY[f.split('_')[1]] ?? 'other');
for (const line of fs.readFileSync(path.join(SRC, 'sentences.tsv'), 'utf8').split('\n')) {
  const es = line.split('\t')[1];
  if (es) scan(tokenize(es), 'tatoeba');
}
const filmTotal = totals.MX + totals.ES + totals.AR + totals.other;
console.log(`Film dialogue: ${(filmTotal / 1e6).toFixed(1)}M words (MX ${(totals.MX / 1e6).toFixed(1)}M, ES ${(totals.ES / 1e6).toFixed(1)}M, AR ${(totals.AR / 1e6).toFixed(1)}M); Tatoeba ${(totals.tatoeba / 1e6).toFixed(1)}M`);

// ---------- rank ----------
// Phrases that are just ordinary grammar, not something to learn as a unit
const SKIP = new Set(['de la', 'de los', 'de las', 'a la', 'en el', 'en la', 'por el', 'por la', 'que no', 'es que no', 'lo de', 'el de', 'la de',
  'de que', 'a los', 'a las', 'con el', 'con la', 'para el', 'para la', 'en los', 'en las', 'y no', 'no es', 'es un', 'es una', 'hay que no',
  // checked by hand: counted every time the words occur, but the dictionary meaning is a rare idiom (la vida = prostitution)
  ...('la vida|de una|una de|hacerlo con|en la cama|dar algo|a matar|la leche|de la casa|lo más|el caso|de esta|ser de|hacer de|tener por|' +
  'dar cuenta de|abrir puerta|abrir la puerta|en dos|te veo|por todo|caso de|así de|no ya|a lo|el que|eso que|con que|por que|la vieja|' +
  'de la tierra|del tiempo|de forma|estar que|se come|aquí estamos|la mar|en el armario|ver la cara|de días|del mismo|de color|la flauta|' +
  'de tránsito|con leche|de fondo|abajo de|de piedra|de peso|en la luna|mano izquierda|si eso|que si|así sí|en pie|a mandar|cosa de|ir de|' +
  'de cabeza|al aire|de muerte|de miedo|de perros|de gracia|en el aire|bien como|sí soy|a mano|valer más|un huevo|hacer ruido|último momento|' +
  'en ello|de la mano|ser como|ser igual|y bien|en off|de antes|de arriba|de abajo|de mañana|que lo que|el qué|los más|del alma|estar para').split('|')]);
const pm = (c, t) => t ? c / t * 1e6 : 0;
const rows = [];
for (const [phrase, c] of counts) {
  if (SKIP.has(phrase)) continue;
  const film = c.MX + c.ES + c.AR + c.other;
  // average of film dialogue and Tatoeba, per million words
  const score = (pm(film, filmTotal) * 2 + pm(c.tatoeba, totals.tatoeba)) / 3;
  const must = MUST_INCLUDE.get(phrase);
  if (!must && (score < MIN_PER_MILLION || film + c.tatoeba < 10)) continue;
  const e = entries.get(phrase);
  const mx = pm(c.MX, totals.MX), es = pm(c.ES, totals.ES), ar = pm(c.AR, totals.AR);
  const top = Math.max(mx, es, ar), avg = (mx + es + ar) / 3;
  // mostly one country: at least 3× as common as in each of the other two, and used there at least 8 times per million
  const region = [['MX', mx], ['ES', es], ['AR', ar]].find(([, v]) => v === top && v >= 8 && [mx, es, ar].filter(x => x !== v).every(x => v >= 3 * x))?.[0] ?? '';
  const flags = e.tags.filter(t => /vulgar|offensive|derogatory|slang|colloquial|informal|idiomatic|Mexico|Spain|Argentina|Rioplatense|Latin America/i.test(t));
  const PLACEHOLDER = /^(used other than figuratively|synonym of|form of|ellipsis of|infinitive of|reflexive of|comparative of)/i;
  const good = e.gloss.filter(g => !PLACEHOLDER.test(g));
  const english = good.length ? good.slice(0, 3).join('; ')
    : e.gloss.map(g => g.replace(/^synonym of ""?([^"]+)""?.*/i, 'same as "$1"').replace(/^used other than figuratively.*$/i, '(the words mean what they say)')).join('; ');
  if (must) { rows.push({ phrase: must.show, english: must.english, pos: e.pos, score, mx, es, ar, region, tags: [...new Set(flags)].join('; ') }); continue; }
  rows.push({ phrase: phrase === 'haber que' ? 'hay que' : phrase === 'haber de' ? 'haber de (he de)' : phrase, english, pos: e.pos, score, mx, es, ar, region, tags: [...new Set(flags)].join('; ') });
}
rows.sort((a, b) => b.score - a.score);

const esc = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
const head = ['rank', 'spanish', 'english', 'type', 'per_million_words', 'mexico_per_million', 'spain_per_million', 'argentina_per_million', 'mostly_in', 'dictionary_notes'];
fs.writeFileSync(OUT, '﻿' + [head.join(','), ...rows.map((r, i) => [i + 1, r.phrase, r.english, r.pos, r.score.toFixed(1), r.mx.toFixed(1), r.es.toFixed(1), r.ar.toFixed(1), r.region, r.tags].map(esc).join(','))].join('\n') + '\n');
console.log(`Expressions: ${rows.length} → ${path.relative(process.cwd(), OUT)}`);
for (const p of ['poner los cuernos', 'por cierto', 'de hecho', 'o sea', 'a lo mejor', 'darse cuenta', 'tener que', 'sin embargo', 'por lo tanto', 'a pesar de', 'ya que']) {
  const i = rows.findIndex(r => r.phrase === p);
  console.log(p.padEnd(14), i >= 0 ? `#${i + 1}  ${rows[i].score.toFixed(0)}/M  MX ${rows[i].mx.toFixed(0)} ES ${rows[i].es.toFixed(0)} AR ${rows[i].ar.toFixed(0)} ${rows[i].region}` : 'not found');
}
