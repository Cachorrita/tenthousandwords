// Multi-word expressions for the app (por cierto, de hecho, darse cuenta, tener hambre…).
// Sources: wordlists/spanish_multiword_expressions.csv (made by spanish-multiword.mjs: common Spanish expressions)
// and wordlists/english_words_multiword_spanish.csv (made by english-multiword.mjs: one English word, several Spanish ones).
// Each phrase keeps a fixed id from 30001 up (scripts/phrase-ids.json), so adding phrases never shifts anyone's progress.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { IDIOMS, IDIOM_EN } from './idioms.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const LISTS = path.join(here, '../../wordlists');
const IDS = path.join(here, 'phrase-ids.json');
const parseCsv = file => fs.readFileSync(file, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/).slice(1)
  .map(l => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map(x => x.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));

// Checked by hand: the words are counted every time they occur but the dictionary meaning is a rare idiom, or it's just two words side by side
const NOT_A_PHRASE = new Set(('palabra de honor|tiempo ha|de canto|a gloria|en negro|la crema|el hueso|la semilla|de cara|al dinero|a cien|' +
  'de espalda|en el bote|de boca|de viejo|a la sombra|de caballo|de culo|de raza|de prueba|al paso|para luego|no va más|a cero|a ellas|en poco|' +
  'del tipo|de onda|de madre|pedazo de pan|niña bonita|obra social|dos puntos|a la mano|de cuidado|en tierra|ya no ya|con la vida|a nado|' +
  'en familia|al tiempo|de fuera|de esperar|tal que|en el día|por exceso|de por medio|al oído|el día de hoy|de lujo|de seguro|cómo de|' +
  'de los nervios|verdad es que|bien que|mal que|si ya|pues ya|qué sé|y que no|cuando no|de la nada|abrir paso|de pago|a sus pies|en sueños|y medio|del brazo|a la vista|de gracia|en orden|asunto de|cara a').split('|'));
// One English word → Spanish phrase: weak or duplicate ones left out
const SKIP_EN = new Set('couple anywhere warmer sterling stein eyeball accountable override lumber babysit thoroughly dislike uptown entitle starship horsepower supposed realize'.split(' '));
const EXPLICIT = /\b(fuck\w*|shit\w*|cunt|dick|cock|pussy|ass|asshole|bitch|bastard|bollocks|piss\w*|wank\w*)\b/i;
// Glosses fixed by hand (the dictionary's first meaning was crude or misleading)
const EN_FIX = new Map([
  ["es que", "it's that…, the thing is"],
  ["a ver", "let's see"],
  ["me gusta", "I like it"],
  ["más que", "more than"],
  ["ya está", "that's it, done"],
  ["a ti", "you (to you); you too"],
  ["dónde está", "where is…?"],
  ["de verdad", "really, for real"],
  ["lo mismo", "the same"],
  ["en casa", "at home"],
  ["a casa", "home (going home)"],
  ["buenas noches", "good night; good evening"],
  ["y eso", "and that; what about that?"],
  ["sí que", "really, sure (emphasis)"],
  ["no sé qué", "something or other"],
  ["deber de", "must (probably)"],
  ["buenas tardes", "good afternoon"],
  ["tu madre", "your mother! (insult)"],
  ["así es", "that's right"],
  ["para eso", "for that"],
  ["estar de acuerdo", "to agree"],
  ["qué tiene", "so what?; what's wrong with it?"],
  ["como para", "enough to"],
  ["a propósito", "on purpose; by the way"],
  ["cómo se llama", "what's it called?; what's his/her name?"],
  ["qué cosa", "what?"],
  ["favor de", "please (on signs)"],
  ["más alto", "higher; louder"],
  ["en medio", "in the middle"],
  ["tan pronto", "as soon as"],
  ["frente a", "in front of; facing"],
  ["a través de", "through, across"],
  ["pero bueno", "come on!, well really!"],
  ["ay ay ay", "oh dear"],
  ["a ver si", "let's see if; I hope"],
  ["un momento", "just a moment"],
  ["casarse con", "to marry"],
  ["dejar de", "to stop (doing something)"],
  ["hacer caso", "to listen to, to pay attention to"],
  ["igual que", "just like, the same as"],
  ["de una vez", "once and for all; right now"],
  ["en eso", "just then"],
  ["ahí va", "there it goes; wow!"],
  ["ya ves", "you see"],
  ["a punto", "ready"],
  ["y si", "what if"],
  ["y ya", "and that's it"],
  ["por algo", "for a reason"],
  ["en paz", "in peace; alone"],
  ["cómo no", "of course, sure"],
  ["a menudo", "often"],
  ['a sí mismo', 'to himself, to itself'],
  ['qué me dices', "you don't say!, really?"],
  ['hacerse pis', 'to need to pee; to wet oneself'],
]);
const NUMBER = /^(cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|quinientos|mil|millones?|y)( |$)/;

export function buildPhrases({ read, SRC, formToLemma, register, dictGloss }) {
  // ---------- the list ----------
  const list = [];   // { w, en, alt, pos, region, tags }
  const seen = new Set();
  for (const r of parseCsv(path.join(LISTS, 'spanish_multiword_expressions.csv'))) {
    const [, w, en, pos, , , , , region, tags] = r;
    if (NOT_A_PHRASE.has(w) || w.split(' ').every(x => NUMBER.test(x + ' ')) || seen.has(w)) continue;
    seen.add(w);
    const [first, ...rest] = en.split(/;\s+/);
    const fixed = EN_FIX.get(w) ?? IDIOM_EN[w];
    list.push({ w, en: fixed ?? first, alt: fixed ? [] : rest.slice(0, 2), pos, region, tags });
  }
  for (const r of parseCsv(path.join(LISTS, 'english_words_multiword_spanish.csv'))) {
    const [, english, w] = r;
    if (SKIP_EN.has(english) || seen.has(w)) continue;
    seen.add(w);
    const g = dictGloss(w);
    const verbLed = /^(tener|estar) /.test(w);
    list.push({ w, en: g ?? (verbLed ? `to be ${english}` : english), alt: [], pos: /^\S+(ar|er|ir)(se)? /.test(w) ? 'v' : 'phrase', region: '', tags: '' });
  }

  // ---------- fixed ids ----------
  const ids = fs.existsSync(IDS) ? JSON.parse(fs.readFileSync(IDS, 'utf8')) : {};
  let next = Math.max(30000, ...Object.values(ids)) + 1;
  for (const p of list) if (!ids[p.w]) ids[p.w] = next++;
  fs.writeFileSync(IDS, JSON.stringify(ids, null, 1) + '\n');

  // ---------- matching inside a sentence ----------
  const lemmaOf = new Map();
  for (const line of read('lemmas_es.txt').split('\n')) {
    const [lemma, form] = line.trim().split('\t');
    if (lemma && form && /(ar|er|ir|ír)$/.test(lemma) && !lemmaOf.has(form)) lemmaOf.set(form, lemma);
  }
  const verbOf = tok => lemmaOf.get(tok) ?? lemmaOf.get(tok.replace(/(me|te|se|nos|os|le|les|lo|la|los|las)+$/, '')) ?? null;
  const matchers = list.map(p => {
    const words = p.w.split(' ');
    const m = words[0].match(/^(.+?(?:ar|er|ir|ír))(se|le|la|lo|las|los|les|nos|te|me)?$/);
    return m && (p.pos === 'v' || p.pos === 'phrase')
      ? { verb: m[1], rest: words.slice(1).filter(x => x !== 'se') }
      : { fixed: words };
  });
  const byFirst = new Map();   // first word / infinitive → phrase indexes
  matchers.forEach((m, i) => { const k = m.verb ?? m.fixed[0]; if (!byFirst.has(k)) byFirst.set(k, []); byFirst.get(k).push(i); });
  // returns [[phraseIndex, start, end], …] for a token list
  const find = tokens => {
    const hits = [];
    for (let i = 0; i < tokens.length; i++) {
      const cands = [...(byFirst.get(tokens[i]) ?? []), ...((v => v && v !== tokens[i] ? byFirst.get(v) ?? [] : [])(verbOf(tokens[i])))];
      for (const k of cands) {
        const m = matchers[k];
        if (m.fixed) {
          if (m.fixed[0] === 'qué' && tokens[i - 1] === 'por') continue;   // "por qué me dices" is not "qué me dices"
          if (m.fixed.every((w, j) => tokens[i + j] === w)) hits.push([k, i, i + m.fixed.length]);
        } else {
          if (tokens[i] !== m.verb && verbOf(tokens[i]) !== m.verb) continue;
          if (m.rest.every((w, j) => tokens[i + 1 + j] === w)) hits.push([k, i, i + 1 + m.rest.length]);
        }
      }
    }
    return hits;
  };
  const WORD = /[a-záéíóúüñ]+/g;

  // ---------- counts per country (for the learning order and the flag) and film lines ----------
  const C = ['Mexico', 'Spain', 'Argentina'];
  const count = list.map(() => ({ Mexico: 0, Spain: 0, Argentina: 0, docs: { Mexico: 0, Spain: 0, Argentina: 0 }, all: 0, tat: 0 }));
  const totals = { Mexico: 0, Spain: 0, Argentina: 0, all: 0, tat: 0 }, ndocs = { Mexico: 0, Spain: 0, Argentina: 0 };
  const films = list.map(() => []);
  const known = t => formToLemma.has(t);
  const detok = s => { const t = s.replace(/\s+([,.;:!?…])/g, '$1').replace(/([¿¡])\s+/g, '$1').replace(/\s+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  const dir = path.join(SRC, 'activ', 'plain');
  for (const f of fs.readdirSync(dir)) {
    const c = f.split('_')[1];
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    const inDoc = new Set();
    for (const raw of text.split(/(?<=[.?!])\s+(?=[^.?!])/)) {
      const tokens = raw.toLowerCase().match(WORD) || [];
      totals.all += tokens.length; if (C.includes(c)) totals[c] += tokens.length;
      for (const [k, a, b] of find(tokens)) {
        count[k].all++; if (C.includes(c)) { count[k][c]++; inDoc.add(k); }
        // a usable example line: short, no names or rare words, no vosotros
        if (!C.includes(c) || films[k].filter(l => l.c === c).length >= 15 || tokens.length < 4 || tokens.length > 13) continue;
        if (/['"]/.test(raw) || /\b[A-Z]{2,}\b/.test(raw) || /\b(vosotros|vosotras|vuestr[oa]s?|os)\b/.test(raw) || /\w(áis|éis)\b/.test(raw)) continue;
        if (tokens.some((t, i) => (i < a || i >= b) && !known(t))) continue;   // the phrase itself may hold words the list lacks (mames)
        const span = new RegExp(tokens.slice(a, b).join('[^a-záéíóúüñ]+'), 'i').exec(raw)?.[0];
        if (span) films[k].push({ es: detok(raw), t: span, c, s: Math.abs(tokens.length - 7) });
      }
    }
    if (C.includes(c)) { ndocs[c]++; for (const k of inDoc) count[k].docs[c]++; }
  }
  // Tatoeba: counts and example sentences with English
  const ex = list.map(() => []);
  for (const line of read('sentences.tsv').split(/\r?\n/)) {
    const [en, es, attr, q1, q2] = line.split('\t');
    if (!es) continue;
    const tokens = es.toLowerCase().match(WORD) || [];
    totals.tat += tokens.length;
    const hits = find(tokens);
    if (!hits.length) continue;
    const vos = /\b(vosotros|vosotras|vuestr[oa]s?|os)\b/i.test(es) || /\w(áis|éis)\b/.test(es);
    for (const [k, a, b] of hits) {
      count[k].tat++;
      if (vos || tokens.length < 3 || tokens.length > 14 || ex[k].length >= 40) continue;
      const span = new RegExp(tokens.slice(a, b).join('[^a-záéíóúüñ]+'), 'i').exec(es)?.[0];
      if (span) ex[k].push({ es, en, t: span, id: (attr.match(/#\d+/g) || []).join(' '), s: Math.abs(tokens.length - 7) * 0.25 - ((+q1 || 0) + (+q2 || 0)) * 0.15 });
    }
  }

  // ---------- register: from the dictionary's notes and the hand-checked words inside the phrase ----------
  // swear phrases built from words that are only sometimes rude (hostia = communion wafer)
  const VULGAR = new Set(['de huevos', 'la hostia', 'de la hostia', 'qué hostia', 'hostia puta']);
  const registerOf = p => {
    if (VULGAR.has(p.w)) return 'vulgar';
    const groups = new Set();
    for (const t of p.w.split(' ')) {
      // the word itself first (puta is vulgar), its dictionary form only if it isn't listed (cago → cagar)
      const R = register.get(t) ?? [...(formToLemma.get(t) ?? [])].map(l => register.get(l)).find(Boolean);
      if (R) groups.add(R.g);
    }
    if (groups.has('slur') || /\b(ethnic slur|homophobic)\b/i.test(p.tags)) return 'slur';
    if (groups.has('vulgar') || /\bvulgar\b/i.test(p.tags)) return 'vulgar';
    if (/\b(offensive|derogatory)\b/i.test(p.tags) || EXPLICIT.test(p.en)) return 'vulgar';
    return undefined;
  };

  // ---------- records ----------
  const pm = (n, t) => t ? n / t * 1e6 : 0;
  const missing = Object.keys(IDIOMS).filter(w => !seen.has(w));
  if (missing.length) console.warn('idioms not in the phrase list:', missing.join(', '));
  return list.map((p, k) => {
    const c = count[k];
    const d = p.region === 'MX' ? 'MX' : p.region === 'ES' ? 'ES' : p.region === 'AR' ? 'AR' : '';
    // film lines: the phrase's own country first, then Mexico
    const prefer = d === 'ES' ? 'Spain' : d === 'AR' ? 'Argentina' : 'Mexico';
    const fl = films[k].sort((x, y) => (x.c === prefer ? 0 : 1) - (y.c === prefer ? 0 : 1) || x.s - y.s);
    const mx = []; for (const l of fl) if (!mx.some(m => m.es === l.es) && mx.length < 12) mx.push({ es: l.es, t: l.t, ...(l.c === 'Argentina' ? { c: 'AR' } : l.c === 'Spain' ? { c: 'ES' } : {}) });
    const exs = ex[k].sort((x, y) => x.s - y.s).slice(0, 12).map(({ s, ...e }) => e);
    const forms = [...new Set([...exs.slice(0, 3), ...mx.slice(0, 3)].map(e => e.t.toLowerCase()).filter(t => t !== p.w))].slice(0, 10);
    const reg = registerOf(p);
    const R = {}, D = {}, N = {};
    for (const cc of C) { R[cc] = pm(c[cc], totals[cc]); N[cc] = c.docs[cc]; D[cc] = N[cc] / Math.max(1, ndocs[cc]); }
    const G = (pm(c.all, totals.all) * 2 + pm(c.tat, totals.tat)) / 3;
    return {
      r: ids[p.w], w: p.w, pos: p.pos === 'v' ? 'verb phrase' : 'phrase', en: p.en, alt: p.alt, d, notes: [],
      ...(reg ? { reg } : {}), ...(IDIOMS[p.w] ? { lit: IDIOMS[p.w] } : {}), f: forms, ex: exs, mx,
      _stats: { G, R, D, N },
    };
  });
}
