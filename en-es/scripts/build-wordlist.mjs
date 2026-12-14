// Build a lemmatized Spanish frequency list: conjugated verbs -> infinitive.
import fs from 'node:fs';
const D = process.argv[2];
const OUT = process.argv[3];
const N = +(process.env.N || 10000);
const read = f => fs.readFileSync(`${D}/${f}`, 'utf8').replace(/^﻿/, '');

// --- frequency list
const freq = new Map();
for (const line of read('es_50k.txt').split(/\r?\n/)) {
  const [w, c] = line.trim().split(' ');
  if (w && c) freq.set(w.toLowerCase(), (freq.get(w.toLowerCase()) || 0) + +c);
}

// --- dictionary (hunspell stems, lowercase only = excludes proper names)
const dict = new Set();
for (const line of read('es.dic').split(/\r?\n/).slice(1)) {
  const w = line.split('/')[0].trim();
  if (w && w === w.toLowerCase()) dict.add(w);
}

// --- Jehle verb DB: form -> set of infinitives; also english gloss
const verbEn = new Map();
const jForm = new Map();   // conjugated form -> Set(inf)
const imperative = new Map(); // imperative forms (for clitic stripping)
const participles = new Set(); const partOf = new Map(); partOf.set('habido','haber');
const csv = read('jehle.csv').split(/\r?\n/).slice(1);
const parseCsv = l => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1]);
const add = (m, k, v) => { if (!k) return; k = k.toLowerCase(); for (const p of k.split(/[,\/]+/)) { const t = p.trim().split(/\s+/).pop(); if (t) { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(v); } } };
const addJ = (m, k, v) => { if (!k) return; const toks = k.toLowerCase().trim().split(/\s+/); if (toks.length > 1 && !/^(no|me|te|se|nos|os)$/.test(toks[toks.length-2])) return; add(m, toks.pop(), v); };
for (const l of csv) {
  if (!l.trim()) continue;
  const f = parseCsv(l);
  let [inf, infEn, mood] = f;
  if (inf.endsWith('se')) inf = inf.slice(0, -2);
  if (!verbEn.has(inf) || f[0] === inf) verbEn.set(inf, infEn);
  const forms = f.slice(7, 13);
  for (const x of forms) addJ(jForm, x, inf);
  if (mood === 'Imperativo Afirmativo') for (const x of forms) addJ(imperative, x, inf);
  addJ(jForm, f[13], inf);          // gerund
  participles.add(f[15]?.toLowerCase()); partOf.set(f[15]?.toLowerCase(), inf);
}

verbEn.set('haber', 'to have (auxiliary); there is/are (hay)');
for (const f of 'he has ha hay hemos habéis han había habías habíamos habíais habían hube hubiste hubo hubimos hubisteis hubieron habré habrás habrá habremos habréis habrán habría habrías habríamos habríais habrían haya hayas hayamos hayáis hayan hubiera hubieras hubiéramos hubierais hubieran hubiese hubieses hubiésemos hubieseis hubiesen habiendo'.split(' ')) add(jForm, f, 'haber');
// --- michmech lemma list (fallback for verbs not in Jehle)
const mForm = new Map(); const mLemmas = new Set();
for (const line of read('lemmas_es.txt').split(/\r?\n/)) {
  const [lem, form] = line.split('\t'); if (!lem || !form) continue;
  mLemmas.add(lem); add(mForm, form, lem);
}

const isInf = w => /(ar|er|ir|ír)$/.test(w) && w.length >= 2;
const lemmaFormCount = new Map();
for (const [, ls] of mForm) for (const l of ls) lemmaFormCount.set(l, (lemmaFormCount.get(l) || 0) + 1);
const isVerb = w => verbEn.has(w) || (isInf(w) && (lemmaFormCount.get(w) || 0) >= 15);

// Forms that are far more common as a noun/adverb/etc. than as a verb form.
const KEEP = new Set(`como casa para sobre entre bajo vino río cara nada sal  don vale claro cierto
lista cuenta vista hecho dicho sentido partido era fin paso camino trabajo amor cambio llamada vuelta
mando miedo regreso juego baile  viaje sueño grito beso abrazo pelea dato   cosa
segundo marcha planta pena puerta cierre regalo pago gusto cuidado salida entrada llegada vida
caso hora uso cura carga coste costo fallo error cálculo duda queja    canto
general tomate plata   junto sobra cuento entero medio mono  rato serie obra calma
solo listo alto bote bota cruce corte derecho seguro libre pase tiempo nota sola  papa mapa
este ese aquel esto eso esta esa tanto cuanto cuando donde dónde bien mal mientras menos más
vamos`.split(/\s+/).filter(Boolean));
KEEP.delete('vamos'); // vamos -> ir

const stripAccent = s => s.normalize('NFD').replace(/[́]/g, '').normalize('NFC');
const CLITIC = /(me|te|se|nos|os|lo|la|los|las|le|les)$/;

function verbCandidates(w) {
  if (jForm.has(w)) return [...jForm.get(w)];
  const all = [...(mForm.get(w) || [])];
  const m = all.filter(isVerb);
  if (m.length && m.length === all.length && !mLemmas.has(w)) return m.filter(v => (freq.get(v) || 0) >= 20);
  return [];
}

function clitic(w) {
  // strip up to two clitics: dímelo -> dí -> di; hacerlo -> hacer
  let s = w;
  for (let i = 0; i < 2; i++) {
    const m = s.match(CLITIC); if (!m || s.length - m[1].length < 2) break;
    s = s.slice(0, -m[1].length);
    const base = stripAccent(s);
    if (isInf(base) && isVerb(base)) return [base];
    if (/(ando|iendo|yendo)$/.test(base) && jForm.has(base)) return [...jForm.get(base)];
    const accented = s !== base;
    if (imperative.has(base) && (accented || base.length <= 4)) return [...imperative.get(base)];
    if (accented && jForm.has(base)) return [...jForm.get(base)];
  }
  if (w === 'vámonos' || w === 'vamonos') return ['ir'];
  return [];
}

const sharesStem = (a, b) => { a = stripAccent(a); b = stripAccent(b); let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= Math.max(2, b.length - 2); };
const verbTotal = new Map();
const pureVerbForm = f => !mLemmas.has(f) && [...(mForm.get(f) || [])].every(isVerb);
for (const [f, vs] of jForm) if (pureVerbForm(f)) for (const v of vs) verbTotal.set(v, (verbTotal.get(v) || 0) + (freq.get(f) || 0));
for (const v of verbEn.keys()) verbTotal.set(v, (verbTotal.get(v) || 0) + (freq.get(v) || 0));
const STOP = new Set('no nos os me te se a y o e u una uno unas unos la las lo los le les el un de en que mi tu su ti sí si'.split(' '));
function lemmaOf(w) {
  if (KEEP.has(w)) return { l: [w], verb: false };
  if (isVerb(w) && isInf(w)) return { l: [w], verb: true };
  if (participles.has(w) && partOf.get(w)) {
    const st = w.slice(0, -1), agree = ['a', 'os', 'as'].reduce((t, e) => t + (freq.get(st + e) || 0), 0);
    return agree > 0.15 * freq.get(w) ? { l: [w], verb: false } : { l: [partOf.get(w)], verb: true };
  } // keep participles: used as adjectives
  if (STOP.has(w)) return { l: [w], verb: false };
  let c = verbCandidates(w);
  // a real headword far more frequent than the verb's infinitive is its own word (una/unir, nieve/nevar)
  const nounLem = [...(mForm.get(w) || [])].filter(l => !isVerb(l) && l !== w && sharesStem(w, l) && freq.has(l));
  const nounW = dict.has(w) ? (freq.get(w) || 0) : nounLem.length ? Math.max(...nounLem.map(l => freq.get(l))) : 0;
  if (c.length && nounW && w !== 'haber') c = c.filter(v => v === 'haber' || nounW < 5 * ((verbTotal.get(v) || 0) + 1));
  if (!c.length) { const k = clitic(w); if (k.length && (!dict.has(w) || isInf(k[0]) && /(ar|er|ir)(me|te|se|nos|os|lo|la|los|las|le|les)+$/.test(stripAccent(w)))) c = k; }
  if (!c.length && /(me|te|se|nos|lo|la|los|las|le|les)$/.test(w) && /[áéíóú]/.test(w)) c = clitic(w);
  if (c.length) return { l: c, verb: true };
  // non-verb: merge plural / gender variants into the more frequent base form
  const nm = [...(mForm.get(w) || [])].filter(l => !isVerb(l) && l !== w && sharesStem(w, l) && freq.has(l) && freq.get(l) > freq.get(w) / 5);
  if (nm.length) { nm.sort((a, b) => freq.get(b) - freq.get(a)); return { l: [nm[0]], verb: false }; }
  return { l: [w], verb: false };
}

// --- Mexican weighting (ACTIV-ES Mexico vs Spain transcripts)
const DC = JSON.parse(read('dialect_counts.json'));
const MX = DC.counts.Mexico, ES = DC.counts.Spain, AR = DC.counts.Argentina;
const rate = (c, w) => (DC.counts[c][w] || 0) / DC.totals[c] * 1e6;
const genTotal = [...freq.values()].reduce((a, b) => a + b, 0);
const MEXI = new Set(`güey órale ándale híjole ahorita ahoritita orita chido neta chamba chambear cuate chavo chava morro morra
chela naco gacho pinche chingar chingado chingada chingón chingadera madrazo chafa padrísimo mande popote cacahuate jitomate
papalote apapachar chamaco escuincle chilango fregar fregado fregón aguas guácala chale simón nel carnal compa bronca onda
chance cruda platicar camión carro celular jugo lana changarro chamarra cobija alberca recámara elote mole tianguis
lindo compadre comadre pos ora caray enojar enojado mero chaparro sabroso profe jalar chistoso sonso híjole ratero renta
hablador escuincle torta chismoso chiquito igualito parejo pleito tarugo baboso mugroso gringo chamaco cuate güero morenito
buey wey pendejo pendejada chingada licenciado taco tequila chicharrón pulque chilaquiles tortilla frijol frijoles quesadilla
meterse ándele platiquemos platicando agüitado chavos chavas camioncito ahoritita padrino padrísimo chulo apurarse apúrale
`.split(/\s+/).filter(Boolean));
const dp = (c, w) => (DC.docs[c][w] || 0) / DC.ndocs[c];   // share of films using the word
const SPAIN = new Set(`os vosotros vosotras vuestro vuestra vuestros vuestras joder gilipollas capullo chaval chavala hostia hostias chorrada
mola molar guay móvil ordenador zumo patata patatas tarta enfadar enfadado enfadada conducir pillar coño estupendo vale  
gafas  coche coches  cotilla follar polla currar curro  majo maja ostras flipar cutre gamberro lavabo
furgoneta enhorabuena vídeo apetecer melocotón  bocadillo nevera bañador jersey`.split(/\s+/).filter(Boolean));
const spainLean = w => SPAIN.has(w) || ((DC.docs.Spain[w] || 0) >= 15 && dp('Spain', w) > 4 * dp('Mexico', w) && rate('Spain', w) > 4 * rate('Mexico', w));
function score(w) {
  const g = (freq.get(w) || 0) / genTotal * 1e6, es = rate('Spain', w), ar = rate('Argentina', w);
  let mx = rate('Mexico', w) * Math.min(1, (DC.docs.Mexico[w] || 0) / 12);   // must be spread across many films
  const distinct = MEXI.has(w);
  if (!distinct) mx = Math.min(Math.max(mx, spainLean(w) ? 0 : 0.5 * g), 3 * g);   // older films: don't sink modern words   // ordinary words: Mexican data can lift, but not wildly
  let sc = 0.4 * g + 0.6 * mx;
  // Spain-leaning words: pull down toward their Mexican usage
  if (spainLean(w)) sc *= (SPAIN.has(w) ? Math.max(0.15, Math.min(0.5, 1.5 * dp('Mexico', w) / Math.max(dp('Spain', w), 1e-9))) : Math.max(0.6, 1.5 * dp('Mexico', w) / Math.max(dp('Spain', w), 1e-9)));
  return sc;
}
const valid = w => /^[a-záéíóúüñ]+$/.test(w) &&
  (MEXI.has(w) || dict.has(w) || jForm.has(w) || mForm.has(w) || mLemmas.has(w) || clitic(w).length) &&
  !(w.length === 1 && !'aoyue'.includes(w));

const agg = new Map(); const isV = new Map(); const forms = new Map(); const mxA = new Map(), esA = new Map(), spTot = new Map(), spFreq = new Map();
const allForms = new Set([...freq.keys(), ...Object.keys(MX).filter(w => MX[w] >= 5)]);
for (const w of allForms) {
  if (!valid(w)) continue;
  const c = score(w);
  if (!c) continue;
  const { l, verb } = lemmaOf(w);
  const wt = l.map(x => (freq.get(x) || 0) + 1), tot = wt.reduce((a, b) => a + b, 0);
  for (const [i, x] of l.entries()) {
    agg.set(x, (agg.get(x) || 0) + c * wt[i] / tot);
    spTot.set(x, (spTot.get(x) || 0) + (freq.get(w) || 0) * wt[i] / tot);
    if (spainLean(w)) spFreq.set(x, (spFreq.get(x) || 0) + (freq.get(w) || 0) * wt[i] / tot);
    mxA.set(x, (mxA.get(x) || 0) + rate('Mexico', w) * wt[i] / tot); esA.set(x, (esA.get(x) || 0) + rate('Spain', w) * wt[i] / tot);
    if (verb) isV.set(x, true);
    if (!forms.has(x)) forms.set(x, []);
    if (x !== w && wt[i] / tot > 0.2) forms.get(x).push(w);
  }
}
// Final safety: drop any lemma that isn't a dictionary word or known lemma
const rows = [...agg].filter(([w]) => MEXI.has(w) || dict.has(w) || verbEn.has(w) || isVerb(w))
  .sort((a, b) => b[1] - a[1]).slice(0, N);

function dialectNote(w) {
  const mx = mxA.get(w) || 0, es = esA.get(w) || 0;
  if (MEXI.has(w)) return 'Mexican';
  if (SPAIN.has(w) && !MEXI.has(w)) return 'mostly Spain';
  return '';
}
const esc = s => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
let out = '﻿Rank,Spanish,Type,English (verbs),Mexico/Spain,Score (per million words),Example forms merged in\n';
rows.forEach(([w, c], i) => {
  const v = isV.get(w) || (verbEn.has(w));
  out += [i + 1, w, v ? 'verb' : '', v ? (verbEn.get(w) || '') : '', dialectNote(w), c.toFixed(1),
    (forms.get(w) || []).slice(0, 6).join(' ')].map(x => esc(String(x))).join(',') + '\n';
});
fs.writeFileSync(OUT, out);
if (process.env.DBG) for (const w of process.env.DBG.split(",")) console.log(w, dict.has(w), freq.get(w), [...(jForm.get(w)||[])], [...(mForm.get(w)||[])], JSON.stringify(lemmaOf(w)), [...(jForm.get(w)||[])].map(v=>v+":"+verbTotal.get(v)));
console.log('rows', rows.length, 'verbs', rows.filter(([w]) => isV.get(w)).length);
// Full list of merged forms per word, for the app's data-prep step
fs.writeFileSync(OUT.replace(/\.csv$/, '.forms.json'), JSON.stringify(Object.fromEntries(rows.map(([w]) => [w, forms.get(w) || []]))));
