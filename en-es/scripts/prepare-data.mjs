// Builds public/data/words.json for the app from the ranked word list,
// the Wiktionary-based dictionary, Tatoeba sentences and the Mexican film transcripts.
//   node scripts/prepare-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTRA_WORDS, EXTRA_SPELLINGS, RIO_WORDS, VOS_FORMS } from './extra-words.mjs';
import { buildPhrases } from './phrases.mjs';
import { splitExplicit } from './split-explicit.mjs';

const CANDIDATES = 12;   // example lines kept per word until the split picks the best ones for each file

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const SRC = path.join(ROOT, 'data-src');
const OUT = path.join(ROOT, 'public', 'data', 'words.json');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/^﻿/, '');

// ---------- word list ----------
const parseCsvLine = l => { const r = []; l.replace(/("(?:[^"]|"")*"|[^,]*)(,|$)/g, (m, a, sep) => { if (m !== '' || sep) r.push(a.replace(/^"|"$/g, '').replace(/""/g, '"')); return ''; }); return r; };
const rows = read('words_mx.csv').split(/\r?\n/).slice(1).filter(Boolean).map(parseCsvLine);
const forms = JSON.parse(read('words_mx.forms.json'));
const words = rows.map(r => ({ r: +r[0], w: r[1], verb: r[2] === 'verb', verbEn: r[3], dialect: r[4] === 'Mexican' ? 'MX' : r[4] === 'mostly Spain' ? 'ES' : '' }));
const rankOf = new Map(words.map(x => [x.w, x.r]));

// form -> lemmas (for finding the word inside sentences)
const formToLemma = new Map();
const addForm = (f, l) => { if (!formToLemma.has(f)) formToLemma.set(f, new Set()); formToLemma.get(f).add(l); };
for (const x of words) { addForm(x.w, x.w); for (const f of forms[x.w] || []) addForm(f, x.w); }

// ---------- dictionary ----------
const dict = new Map(); // headword -> [{pos, glosses:[{text, q}]}]
{
  let cur = null, head = null;
  for (const line of read('es-en.data').split(/\r?\n/)) {
    if (line === '_____') { head = null; cur = null; continue; }
    if (head === null) { head = line.trim(); continue; }
    let m;
    if ((m = line.match(/^pos: (.+)$/))) { cur = { pos: m[1].trim(), glosses: [] }; if (!dict.has(head)) dict.set(head, []); dict.get(head).push(cur); }
    else if (cur && (m = line.match(/^  gloss: (.+)$/))) cur.glosses.push({ text: m[1].trim(), q: '' });
    else if (cur && cur.glosses.length && (m = line.match(/^    q: (.+)$/))) cur.glosses[cur.glosses.length - 1].q = m[1].trim();
  }
}
const SKIP_Q = /\b(obsolete|archaic|dated|rare|historical|uncommon|nonstandard|eye dialect|misspelling)\b/i;
const FORM_OF = /\b(form|plural|singular|feminine|masculine|inflection|conjugation|participle|gerund|imperative|indicative|subjunctive|preterite|diminutive|augmentative|superlative|spelling|abbreviation|apocopic|contraction|clipping|initialism|acronym|synonym) of\b|^alternative\b|^obsolete\b/i;
function clean(t) {
  return t.replace(/\{\{[^}]*\}\}/g, '').replace(/\s*\([^)]*\)/g, '').replace(/\s*\[[^\]]*\]/g, '').replace(/["“”]/g, '').replace(/\s+/g, ' ').replace(/[,;:\s]+$/, '').trim();
}
function shorten(t) {
  const parts = t.split(/;\s*/).map(s => s.trim()).filter(Boolean);
  let s = parts.slice(0, 2).join('; ');
  if (s.length > 60) s = parts[0];
  if (s.length > 60) s = s.split(/,\s*/).slice(0, 3).join(', ');
  return s;
}
function glossesFor(x) {
  let entries = dict.get(x.w) || [];
  if (x.verb) entries = [...entries.filter(e => e.pos === 'v'), ...entries.filter(e => e.pos !== 'v')];
  else entries = [...entries.filter(e => e.pos !== 'v'), ...entries.filter(e => e.pos === 'v')];
  const cands = [];
  let i = 0;
  for (const e of entries) {
    if (/^(prop|name|suffix|prefix)/.test(e.pos)) continue;
    for (const g of e.glosses) {
      i++;
      if (SKIP_Q.test(g.q) || /^(the )?(name of the )?letter\b/i.test(g.text)) continue;
      let raw = g.text;
      if (FORM_OF.test(raw)) { const m = raw.match(/:\s*(.+)$/); if (!m) continue; raw = m[1]; }   // 'diminutive of "ahora": now, right now'
      const text = shorten(clean(raw));
      if (text.length > 60) continue;
      if (!text || text.length < 2) continue;
      const mx = /\bMexico\b/.test(g.q) ? 3 : /\b(Latin America|Central America|Americas|North America)\b/.test(g.q) ? 2 : 0;
      const spain = /\bSpain\b/.test(g.q) && !mx ? (x.dialect === 'ES' ? 0 : 4) : 0;
      const other = !mx && !spain && /\b(Argentina|Rioplatense|Chile|Peru|Colombia|Venezuela|Cuba|Puerto Rico|Dominican|Caribbean|Bolivia|Ecuador|Paraguay|Uruguay|Philippines|Equatorial Guinea|Costa Rica|Honduras|Nicaragua|Panama|Guatemala|El Salvador|Andes|Canary)\b/.test(g.q) ? 3 : 0;
      const vulgar = /\b(vulgar|offensive|derogatory)\b/i.test(g.q);
      cands.push({ text, score: i - 2.5 * mx + 3 * spain + 3 * other, mx: mx === 3, vulgar, pos: e.pos, idx: i });
    }
  }
  if (!cands.length) return null;
  // Main sense stays first unless it's regional to somewhere else; Mexican senses come next.
  const first = cands.filter(c => c.score < 30).sort((a, b) => a.idx - b.idx)[0] || cands[0];
  const rest = cands.filter(c => c !== first).sort((a, b) => a.score - b.score);
  const out = [first];
  for (const c of rest) {
    if (out.length >= 3) break;
    if (out.some(o => o.text.toLowerCase() === c.text.toLowerCase())) continue;
    if (c.score > first.score + 8 && !c.mx) continue;
    if (c.pos !== first.pos && !c.mx && !(x.verb && c.pos === 'v')) continue;   // far-down senses are noise
    out.push(c);
  }
  return out;
}
const POS = { v: 'verb', n: 'noun', adj: 'adjective', adv: 'adverb', prep: 'preposition', conj: 'conjunction', pron: 'pronoun', interj: 'interjection', art: 'article', num: 'number', determiner: 'determiner', det: 'determiner', particle: 'particle', contraction: 'contraction' };

// ---------- Tatoeba sentences (with English) ----------
const tatoeba = new Map(); // lemma -> [{es, en, t, s}]
{
  for (const line of read('sentences.tsv').split(/\r?\n/)) {
    const [en, es, attr, q1, q2, tags] = line.split('\t');
    if (!es || !tags) continue;
    if (/\b(vosotros|vosotras|vuestr[oa]s?|os)\b/i.test(es) || /\w(áis|éis)\b/.test(es)) continue;   // Spain-only grammar
    const nWords = es.split(/\s+/).length;
    if (nWords < 3 || nWords > 14) continue;
    const id = (attr.match(/#\d+/g) || []).join(' ');
    const used = new Map(); // lemma -> form
    for (const grp of tags.split(' :').map(s => s.replace(/^:/, ''))) {
      const items = grp.split(',').slice(1);
      for (const it of items) {
        if (it.includes(' ')) continue;
        const [form, lemma] = it.split('|');
        const L = (lemma || form).toLowerCase();
        if (rankOf.has(L) && !used.has(L)) used.set(L, form);
      }
    }
    if (!used.size) continue;
    // how hard is the rest of the sentence? (highest rank among the other words)
    const tokens = es.toLowerCase().match(/[a-záéíóúüñ]+/g) || [];
    const ranks = tokens.map(t => { const ls = formToLemma.get(t); return ls ? Math.min(...[...ls].map(l => rankOf.get(l))) : 12000; });
    for (const [L, form] of used) {
      if (form.toLowerCase() !== L && !(forms[L] || []).includes(form.toLowerCase())) continue;
      if (!new RegExp(`(^|[^a-záéíóúüñ])${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-záéíóúüñ]|$)`, 'i').test(es)) continue;
      const others = ranks.filter((r, i) => tokens[i] !== form.toLowerCase());
      const hard = others.length ? Math.max(...others) : 0;
      const quality = (+q1 || 0) + (+q2 || 0);
      const s = Math.log10(hard + 10) * 3 + Math.abs(nWords - 7) * 0.25 - quality * 0.15;
      if (!tatoeba.has(L)) tatoeba.set(L, []);
      const arr = tatoeba.get(L);
      arr.push({ es, en, t: form, s, id });
      if (arr.length > 40) { arr.sort((a, b) => a.s - b.s); arr.length = 20; }
    }
  }
}

// ---------- Mexican film lines ----------
const films = new Map(); // lemma -> [{es, t, s}]
{
  const dir = path.join(SRC, 'activ', 'plain');
  const detok = s => {
    let t = s.replace(/\s+([,.;:!?…])/g, '$1').replace(/([¿¡])\s+/g, '$1').replace(/\s+'\s+/g, "'").replace(/\s+/g, ' ').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  for (const f of fs.readdirSync(dir)) {
    if (!f.includes('_Mexico_')) continue;
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const raw of text.split(/(?<=[.?!])\s+(?=[^.?!])/)) {
      if (/['"]/.test(raw) || /\b[A-Z]{2,}\b/.test(raw) || /\b(vosotros|vosotras|vuestr[oa]s?|os)\b/.test(raw) || /\w(áis|éis|aos|eos|íos)\b/.test(raw)) continue;
      const tokens = raw.match(/[a-záéíóúüñ]+/g) || [];
      if (tokens.length < 4 || tokens.length > 12) continue;
      const lemmaHits = tokens.map(t => formToLemma.get(t));
      if (lemmaHits.some(h => !h)) continue;   // skip lines with names/rare words
      const ranks = lemmaHits.map(h => Math.min(...[...h].map(l => rankOf.get(l))));
      const es = detok(raw);
      tokens.forEach((tok, i) => {
        for (const L of lemmaHits[i]) {
          const others = ranks.filter((_, j) => j !== i);
          const s = Math.log10(Math.max(...others) + 10) * 3 + Math.abs(tokens.length - 7) * 0.25;
          if (!films.has(L)) films.set(L, []);
          const arr = films.get(L);
          if (arr.some(a => a.es === es)) continue;
          arr.push({ es, t: tok, s });
          if (arr.length > 30) { arr.sort((a, b) => a.s - b.s); arr.length = 15; }
        }
      });
    }
  }
}

// Core words the dictionary file doesn't cover
const MANUAL = {
  a: ['preposition', 'to; at', ['personal a (before people)']], lo: ['pronoun', 'it; him', ['the (lo + adjective)']], su: ['determiner', 'his; her; its; their; your (usted)', []],
  eso: ['pronoun', 'that', []], esto: ['pronoun', 'this', []], esta: ['determiner', 'this (feminine)', []], esa: ['determiner', 'that (feminine)', []],
  tu: ['determiner', 'your (informal)', []], 'él': ['pronoun', 'he; him', []], muy: ['adverb', 'very', []], 'mí': ['pronoun', 'me (after a preposition)', []],
  ti: ['pronoun', 'you (after a preposition)', []], 'sólo': ['adverb', 'only, just', []], gran: ['adjective', 'great; big', []], 'algún': ['determiner', 'some, any', []],
  unas: ['determiner', 'some (feminine)', []], 'quizás': ['adverb', 'maybe, perhaps', []], primer: ['adjective', 'first', []], tercer: ['adjective', 'third', []],
  'través': ['noun', 'a través de: through, across', []], poquito: ['adverb', 'a little bit', []], respecto: ['noun', 'respecto a: regarding, about', []],
  vos: ['pronoun', 'you (informal, Central America / Argentina)', []], embarazada: ['adjective', 'pregnant', []], seguida: ['noun', 'en seguida: right away', []],
  jovencito: ['noun', 'young man', []], sonso: ['adjective', 'silly, foolish', []], hermanito: ['noun', 'little brother', []], 'cuán': ['adverb', 'how (very)', []],
  igualito: ['adjective', 'exactly the same', []], frijoles: ['noun', 'beans', []], 'chófer': ['noun', 'driver, chauffeur', []], ratito: ['noun', 'a little while', []],
  momentito: ['noun', 'just a moment', []], futbol: ['noun', 'soccer', []], bajito: ['adjective', 'short; quiet (voice)', []], 'riquísimo': ['adjective', 'delicious', []],
  'pequeñito': ['adjective', 'tiny', []], antemano: ['adverb', 'de antemano: beforehand', []], hurtadillas: ['adverb', 'a hurtadillas: sneakily', []],
  primeramente: ['adverb', 'firstly', []], derechito: ['adverb', 'straight ahead', []], mayorcito: ['adjective', 'grown-up', []], 'chiquitín': ['noun', 'little one', []],
  orita: ['adverb', 'right now (= ahorita)', []], 'vídeo': ['noun', 'video', []], sida: ['noun', 'AIDS', []], carnet: ['noun', 'ID card; license', []],
  cuclillas: ['adverb', 'en cuclillas: squatting', []], comillas: ['noun', 'quotation marks', []], doquier: ['adverb', 'por doquier: everywhere', []],
  escabullir: ['verb', 'to slip away, sneak off', []], entrometer: ['verb', 'to meddle', []], 'mesita': ['noun', 'small table', []], 'patitas': ['noun', 'little feet / paws', []],
  'pelis': ['noun', 'movies (informal)', []], 'panecillo': ['noun', 'bread roll', []], 'higiénico': ['adjective', 'hygienic (papel higiénico: toilet paper)', []],
  'champaña': ['noun', 'champagne', []], 'quimio': ['noun', 'chemo', []], 'sexy': ['adjective', 'sexy', []], 'etc': ['abbreviation', 'etc.', []],
  'pequeñín': ['noun', 'little one', []], 'grandísimo': ['adjective', 'huge', []], 'bocaza': ['noun', 'big mouth', []], 'tejano': ['adjective', 'Texan', []],
  'mejicano': ['adjective', 'Mexican (older spelling)', []], 'chavos': ['noun', 'kids, guys (Mexico)', []], 'uy': ['interjection', 'oops; wow', []], 'hum': ['interjection', 'hmm', []],
};
// ---------- hand-checked register (slurs, vulgar words, double meanings) ----------
// scripts/register.csv: rank,word,group,english,note,check (made by register-table.mjs, reviewed by hand)
const register = new Map();
{
  const csvFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'register.csv');
  const lines = fs.readFileSync(csvFile, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/).slice(1).filter(Boolean);
  for (const l of lines) { const [, w, g, en, note] = parseCsvLine(l); register.set(w, { g, en, note }); }
}
// ---------- assemble ----------
let noGloss = 0;
const out = words.map(x => {
  const g = glossesFor(x);
  let en, alt = [], pos = x.verb ? 'verb' : '', notes = [];
  if (g) {
    en = g[0].text;
    alt = g.slice(1).filter(c => !c.vulgar).map(c => c.text);   // vulgar side senses only appear via the register's notes
    pos = x.verb ? 'verb' : (POS[g[0].pos] || g[0].pos);
    if (g.some(c => c.mx && !c.vulgar)) notes.push('Mexican meaning');
  } else if (MANUAL[x.w]) {
    [pos, en, alt] = MANUAL[x.w];
  } else if (x.verbEn) {
    en = x.verbEn.split(/;\s*/)[0];
  } else { en = ''; noGloss++; }
  let reg, use;
  const R = register.get(x.w);
  if (R) {
    reg = R.g; use = R.note || undefined;
    en = R.en; alt = [];
    // keep harmless extra meanings only; the slang side is explained in the usage note
    const EXPLICIT = /\b(fuck|shit|cunt|pussy|snatch|twat|cock|dick|prick|penis|vagina|vulva|testic|balls|semen|cum|masturbat|wank|jerk off|horny|randy|whore|slut|prostitut|faggot|fag|queer|homosexual|gay|ass|arse|butt|anus|sex|intercourse|orgasm|erect|tit|boob|breast|retard|wetback)\b/i;
    if (reg === 'clean' || reg.startsWith('also-')) alt = (g || []).slice(1).filter(c => !c.vulgar && !EXPLICIT.test(c.text) && c.text.toLowerCase() !== en.toLowerCase()).map(c => c.text).slice(0, 2);
  }
  const ex = (tatoeba.get(x.w) || []).sort((a, b) => a.s - b.s).slice(0, CANDIDATES).map(({ es, en, t, id }) => ({ es, en, t, id }));
  const mx = (films.get(x.w) || []).sort((a, b) => a.s - b.s).slice(0, CANDIDATES).map(({ es, t }) => ({ es, t }));
  return { r: x.r, w: x.w, pos, en, alt, d: x.dialect, notes, ...(reg && reg !== 'clean' ? { reg } : {}), ...(use ? { use } : {}), f: forms[x.w] || [], ex, mx };
});
const usable = out.filter(o => o.en).slice(0, 10000);

// ---------- extra words: Mexican slang (ids 20001+) and Rioplatense (20101+) ----------
{
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, m => '\\' + m);
  const tatoebaLines = read('sentences.tsv').split(/\r?\n/).map(l => l.split('\t')).filter(c => c[1]);
  const filmLines = { Mexico: [], Argentina: [] };
  for (const file of fs.readdirSync(path.join(SRC, 'activ', 'plain'))) {
    const c = file.split('_')[1]; if (!filmLines[c]) continue;
    for (const raw of fs.readFileSync(path.join(SRC, 'activ', 'plain', file), 'utf8').split(/(?<=[.?!])\s+(?=[^.?!])/)) filmLines[c].push(raw);
  }
  // vos verb forms (sos, tenés, querés…) count as forms of their verbs
  for (const [v, fs_] of Object.entries(VOS_FORMS)) {
    const o = usable.find(o => o.w === v); if (!o) { console.warn('vos: no verb', v); continue; }
    for (const x of fs_) { if (!o.f.includes(x)) o.f.push(x); if (!formToLemma.has(x)) formToLemma.set(x, new Set()); formToLemma.get(x).add(v); }
  }
  // ...and vos forms found in the Argentine films: pará, decime, ponete, pasás, hagás…
  {
    const DCv = JSON.parse(read('dialect_counts.json'));
    const rate = (c, w) => (DCv.counts[c][w] || 0) / DCv.totals[c] * 1e6;
    const verbs = new Map(usable.filter(o => o.pos === 'verb').map(o => [o.w, o]));
    const formOf = new Map(); for (const o of verbs.values()) for (const x of o.f) if (!formOf.has(x)) formOf.set(x, o.w);
    const known = new Set(usable.flatMap(o => [o.w, ...o.f]));
    const plain = t => t.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
    const CL = /(me|te|le|lo|la|nos|les|los|las|se)$/;
    const toVerb = t => {
      const bases = [t]; let b = t;
      for (let i = 0; i < 2; i++) { const m = b.match(CL); if (!m || b.length - m[1].length < 3) break; b = b.slice(0, -m[1].length); bases.push(b); }
      for (const [i, base] of bases.entries()) {
        const accented = /[áéí]s?$/.test(base);
        if (!accented && i === 0) continue;               // plain words need a final accent (pará) or a clitic (decime)
        const p = plain(base);
        if (/s$/.test(p) && accented) {                    // present: pasás -> pasas -> pasar
          if (formOf.has(p)) return formOf.get(p);
          const st = p.slice(0, -2), v = p.slice(-2, -1);
          for (const inf of v === 'a' ? [st + 'ar'] : v === 'e' ? [st + 'er'] : [st + 'ir', st + 'ír']) if (verbs.has(inf)) return inf;
        } else if (/[aei]$/.test(p)) {                      // imperative: pará, decí(me), poné(te)
          const st = p.slice(0, -1), v = p.slice(-1);
          for (const inf of v === 'a' ? [st + 'ar'] : v === 'e' ? [st + 'er'] : [st + 'ir', st + 'ír']) if (verbs.has(inf)) return inf;
          if (i > 0 && formOf.has(p)) return formOf.get(p);
        }
      }
      return null;
    };
    let n = 0;
    for (const t in DCv.counts.Argentina) {
      if (known.has(t) || (DCv.docs.Argentina[t] || 0) < 2) continue;
      if (rate('Argentina', t) <= 2 * Math.max(rate('Mexico', t), rate('Spain', t))) continue;
      const v = toVerb(t); if (!v) continue;
      verbs.get(v).f.push(t); n++;
      if (!formToLemma.has(t)) formToLemma.set(t, new Set()); formToLemma.get(t).add(v);
    }
    console.log(`vos forms found in Argentine films: ${n}`);
  }
  for (const x of EXTRA_WORDS) for (const v of [x.w, ...x.f]) { if (!formToLemma.has(v)) formToLemma.set(v, new Set()); formToLemma.get(v).add(x.w); }
  const rankOfLemma = l => rankOf.get(l) ?? 12000;
  const rankOfToken = t => { const ls = formToLemma.get(t); return ls ? Math.min(...[...ls].map(rankOfLemma)) : 12000; };
  const byW = new Map(usable.map(o => [o.w, o]));
  for (const x of EXTRA_WORDS) {
    const forms = [x.w, ...x.f];
    const re = new RegExp(`(^|[^a-záéíóúüñ])(${forms.map(esc).join('|')})(?=[^a-záéíóúüñ]|$)`, 'i');
    const ex = [];
    for (const [en, es] of tatoebaLines) {
      const n = es.split(/\s+/).length, m = es.match(re);
      if (!m || n < 3 || n > 14 || /\b(vosotros|vosotras|vuestr[oa]s?|os)\b/i.test(es) || (x.only && !x.only.test(es))) continue;
      const others = (es.toLowerCase().match(/[a-záéíóúüñ]+/g) || []).filter(t => t !== m[2].toLowerCase()).map(rankOfToken);
      ex.push({ es, en, t: m[2], s: Math.log10(Math.max(0, ...others) + 10) * 3 + Math.abs(n - 7) * 0.25, id: '' });
    }
    const mx = [];
    for (const raw of filmLines[x.country]) {
      if (x.only && !x.only.test(raw)) continue;
      if (/['"]/.test(raw) || /\b[A-Z]{2,}\b/.test(raw) || /\w(áis|éis)\b/.test(raw)) continue;
      const tokens = raw.toLowerCase().match(/[a-záéíóúüñ]+/g) || [];
      if (tokens.length < 4 || tokens.length > 12) continue;
      const hit = tokens.find(t => forms.includes(t));
      if (!hit || tokens.some(t => t !== hit && !formToLemma.has(t))) continue;
      let es = raw.replace(/\s+([,.;:!?…])/g, '$1').replace(/([¿¡])\s+/g, '$1').replace(/\s+/g, ' ').trim();
      es = es.charAt(0).toUpperCase() + es.slice(1);
      if (!mx.some(m => m.es === es)) mx.push({ es, t: hit, ...(x.country === 'Argentina' ? { c: 'AR' } : {}), s: Math.log10(Math.max(...tokens.filter(t => t !== hit).map(rankOfToken)) + 10) * 3 + Math.abs(tokens.length - 7) * 0.25 });
    }
    // take the form away from the word it had been merged into
    const from = x.split && byW.get(x.split);
    if (from) {
      const gone = new Set(forms);
      from.f = from.f.filter(v => !gone.has(v));
      const keep = new Set([from.w, ...from.f]);
      from.ex = from.ex.filter(e => keep.has(e.t.toLowerCase()));
      from.mx = from.mx.filter(e => keep.has(e.t.toLowerCase()));
    }
    const rec = {
      r: x.id, w: x.w, pos: x.pos, en: x.en, alt: [], d: x.d, notes: x.d === 'MX' ? ['Mexican meaning'] : [],
      ...(x.reg ? { reg: x.reg } : {}), ...(x.use ? { use: x.use } : {}), ...(x.sp ? { sp: x.sp } : {}),
      f: x.f, ex: ex.sort((a, b) => a.s - b.s).slice(0, CANDIDATES).map(({ es, en, t, id }) => ({ es, en, t, id })),
      mx: mx.sort((a, b) => a.s - b.s).slice(0, CANDIDATES).map(({ s, ...m }) => m),
    };
    const at = x.after >= 99999 ? -1 : usable.findIndex(o => o.r < 20000 && o.r > x.after);
    usable.splice(at < 0 ? usable.length : at, 0, rec);
    console.log(`extra: ${x.w} (${x.reg || 'clean'}) after #${x.after}: ${rec.ex.length} sentences, ${rec.mx.length} film lines`);
  }
  for (const [w, sp] of Object.entries(EXTRA_SPELLINGS)) { const o = usable.find(o => o.w === w); if (o) o.sp = sp; }
  for (const w of RIO_WORDS) { const o = usable.find(o => o.w === w); if (o) o.d = 'AR'; else console.warn('rio: missing', w); }
}

// ---------- multi-word expressions (ids 30001+): por cierto, de hecho, darse cuenta… ----------
const phraseRecs = buildPhrases({
  read, SRC, formToLemma, register,
  dictGloss: w => {
    const g = (dict.get(w) || []).flatMap(e => e.glosses).find(g => !FORM_OF.test(g.text) && !SKIP_Q.test(g.q));
    return g ? shorten(clean(g.text)) : null;
  },
});
for (const o of phraseRecs) { o.en = shorten(clean(o.en)); o.alt = o.alt.map(a => shorten(clean(a))).filter(a => a && a !== o.en); }
console.log(`phrases: ${phraseRecs.length} (${phraseRecs.filter(o => o.reg).length} vulgar/slur, ${phraseRecs.filter(o => o.d).length} regional), with sentences: ${phraseRecs.filter(o => o.ex.length).length}, with film lines: ${phraseRecs.filter(o => o.mx.length).length}`);

// ---------- learning order for each kind of Spanish ----------
// o = [Mexican, neutral, Spain, Rioplatense] positions. Mexican is the list's own order (built by build-wordlist.mjs).
// Neutral takes the middle of the three regional scores. The regional ones mix the general subtitle frequency (OpenSubtitles) with that region's film dialogue (ACTIV-ES),
// and push words that belong to another region further down.
{
  const gen = new Map();
  for (const line of read('es_50k.txt').split(/\r?\n/)) { const [w, c] = line.trim().split(' '); if (w && c) gen.set(w.toLowerCase(), (gen.get(w.toLowerCase()) || 0) + +c); }
  const genTotal = [...gen.values()].reduce((a, b) => a + b, 0);
  const DC = JSON.parse(read('dialect_counts.json'));
  const C = ['Mexico', 'Spain', 'Argentina'], TAG = { Mexico: 'MX', Spain: 'ES', Argentina: 'AR' };
  const stats = o => {
    let G, R = {}, D = {}, N = {};
    if (o._stats) ({ G, R, D, N } = o._stats);   // phrases: counted in phrases.mjs
    else {
      const forms = [...new Set([o.w, ...o.f])];
      G = forms.reduce((a, f) => a + (gen.get(f) || 0), 0) / genTotal * 1e6;
      for (const c of C) {
        R[c] = forms.reduce((a, f) => a + (DC.counts[c][f] || 0), 0) / DC.totals[c] * 1e6;
        N[c] = Math.max(0, ...forms.map(f => DC.docs[c][f] || 0));
        D[c] = N[c] / DC.ndocs[c];
      }
    }
    const lean = {};
    for (const c of C) {
      const others = C.filter(x => x !== c);
      lean[c] = o.d === TAG[c] || (N[c] >= 8 && D[c] > 3 * Math.max(...others.map(x => D[x])) && R[c] > 3 * Math.max(...others.map(x => R[x])));
    }
    return { G, R, D, N, lean };
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const spread = (s, c) => s.R[c] * Math.min(1, s.N[c] / 12);
  const regional = (s, c) => {
    const otherLean = C.filter(x => x !== c && s.lean[x]);
    let sc = 0.4 * s.G + 0.6 * clamp(spread(s, c), otherLean.length ? 0 : 0.5 * s.G, s.lean[c] ? Infinity : 3 * s.G);
    if (!s.lean[c]) for (const x of otherLean) sc *= Math.max(0.15, Math.min(1, 1.5 * s.D[c] / Math.max(s.D[x], 1e-9)));
    return sc;
  };
  // neutral = the middle of the three regions: a word has to be common in at least two of them to rank high
  const neutral = s => C.map(c => regional(s, c)).sort((a, b) => a - b)[1];
  // phrases join the Mexican order where their Mexican score fits among the words' scores
  {
    const wordScores = usable.map(o => regional(stats(o), 'Mexico')).sort((a, b) => b - a);
    const ph = phraseRecs.map(o => [regional(stats(o), 'Mexico'), o]).sort((a, b) => b[0] - a[0]);
    const merged = []; let j = 0;
    usable.forEach((o, i) => { while (j < ph.length && ph[j][0] > wordScores[i]) merged.push(ph[j++][1]); merged.push(o); });
    while (j < ph.length) merged.push(ph[j++][1]);
    usable.splice(0, usable.length, ...merged);
  }
  const S = usable.map(stats);
  const posOf = scores => { const idx = scores.map((v, i) => i).sort((a, b) => scores[b] - scores[a] || a - b); const p = []; idx.forEach((i, k) => (p[i] = k + 1)); return p; };
  const pN = posOf(S.map(neutral)), pE = posOf(S.map(s => regional(s, 'Spain'))), pA = posOf(S.map(s => regional(s, 'Argentina')));
  usable.forEach((o, i) => { o.o = [i + 1, pN[i], pE[i], pA[i]]; delete o._stats; });
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const split = splitExplicit(usable);
fs.writeFileSync(OUT, JSON.stringify(split.words));
fs.writeFileSync(path.join(path.dirname(OUT), 'words-explicit.json'), JSON.stringify(split.explicit));
console.log(`split: ${split.words.length} ordinary words, ${split.explicit.words.length} vulgar words and slurs, ${Object.keys(split.explicit.patch).length} ordinary words with a fuller version in the explicit file`);
console.log(`register: ${register.size} words, `+`words: ${usable.length} (incl. ${EXTRA_WORDS.length} extra slang) (dropped ${noGloss} with no English), with Tatoeba examples: ${usable.filter(o => o.ex.length).length}, with film lines: ${usable.filter(o => o.mx.length).length}`);
console.log(`size: ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB`);
