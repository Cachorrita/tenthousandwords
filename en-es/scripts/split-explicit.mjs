// Splits the finished word list in two, so the normal site never contains vulgar words or slurs:
//   words.json           loaded by everyone. No vulgar words or slurs, and no swearing in examples, notes or meanings.
//   words-explicit.json  fetched only when "Vulgar words and slurs" is switched on in Settings:
//     words: the vulgar words and slurs themselves
//     patch: the full version of ordinary words that had something removed (id → the original fields)
// Expects each word to come in with more example candidates than needed, best first; both files keep the best KEEP.
const KEEP = 3;

// English that marks a meaning, note or translation as explicit
const EN = /\b(\w*fuck\w*|\w*shit\w*|cunts?|bitch\w*|fagg?ots?|fags?|whor(e|es|ing|ehouse)|assholes?|arseholes?|arse|ass-kisser|badass|dumbass|dick(s|head)?|pussy|sluts?|retards?|wetback|nigg\w*|wank\w*|jerk(ing|ed)? off|piss\w*|cum|horny|blowjobs?|motherf\w*|erection|orgasm|semen|vulva|tits?|boobs?|knockers|crap|goddam\w*|cock|sexually (penetrate|pleasure)|oral sex)\b/i;
const EN_SENTENCE = /\b(ass|bastards?|damn\w*|balls|sucks?|screwed)\b/i;   // only in example sentences
const FINE = new Set(['erección', 'orgasmo', 'semen', 'mito', 'gallo', 'palomo']);    // dictionary words whose own meaning is neutral

// Spanish that rules an example line out, besides the tagged words and their forms
const ES_EXTRA = ('cojón cojones hostia hostias polla pollas chocho chochos panocha capullo capullos mames mamen mamada mamadas putada putadas ' +
  'putear puto putos puta putas putita hijoputa pinches pendejada pendejadas pendeja pendejas pendejos cabrones cabronazo chingados chingadas chingadazo ' +
  'chinga chingas chingue chinguen chingo culos culito mierdas pedorro güevos maricones mariquitas marimacha marimacho jotos huevones huevona coños ' +
  'joda jodas jodan jode jodes joden jodido jodida jodidos jodidas jodiendo jódete jodete jodió pelotudos pelotuda boludos boluda pija pijas concha tetas verga vergas carajos').split(' ');

// Ordinary words whose headline meaning mixes in an explicit one
const CLEAN_EN = {
  __proto__: null,   // "constructor" is a Spanish word too
  coger: 'to take, to grab', corrida: 'run; bullfight', capullo: 'cocoon, bud', panocha: 'raw brown sugar', polla: 'young hen',
  hostia: 'communion wafer', chocho: 'lupin bean', cabrear: 'to annoy, to make angry', burdel: 'brothel', 'prostíbulo': 'brothel',
  machote: 'a tough man', meca: 'mecca',
};
const HARMLESS = new Set(['concha', 'joda']);   // seashell, party: ruled out of example lines, but fine as words to learn
const CAREFUL = 'Careful: this word can be rude or hurtful in some countries or situations. Turn on “Vulgar words and slurs” in Settings to see how.';

export function splitExplicit(all) {
  const explicit = all.filter(w => w.reg === 'slur' || w.reg === 'vulgar');
  const bad = new Set(ES_EXTRA);
  for (const w of explicit) for (const f of [w.w, ...w.f]) if (!f.includes(' ')) bad.add(f.toLowerCase());
  const rudeEs = s => (s.toLowerCase().match(/[a-záéíóúüñ]+/g) || []).some(t => bad.has(t));
  const trim = w => ({ ...w, ex: w.ex.slice(0, KEEP), mx: w.mx.slice(0, KEEP) });

  const patch = {}, problems = [];
  const words = all.filter(w => !explicit.includes(w)).map(w => {
    const full = trim(w), c = { ...full };
    const double = !!w.reg;   // also-slur, also-vulgar, varies
    c.ex = w.ex.filter(e => !rudeEs(e.es) && !EN.test(e.en) && !EN_SENTENCE.test(e.en)).slice(0, KEEP);
    c.mx = double ? [] : w.mx.filter(e => !rudeEs(e.es)).slice(0, KEEP);   // film lines have no English to check a double meaning against
    c.en = CLEAN_EN[w.w] ?? w.en;
    c.alt = w.alt.filter(a => !EN.test(a) && !rudeEs(a));
    if (double) { delete c.reg; c.use = CAREFUL; }
    else if (w.use && (EN.test(w.use) || rudeEs(w.use))) delete c.use;
    if (w.lit && EN.test(w.lit)) delete c.lit;
    if (((EN.test(c.en) && !FINE.has(w.w)) || rudeEs(w.w)) && !CLEAN_EN[w.w] && !HARMLESS.has(w.w)) problems.push(`${w.w} = ${c.en}`);
    if (typeof c.en !== 'string' || !c.en) problems.push(`${w.w} has no meaning`);
    const diff = {};
    for (const k of ['en', 'alt', 'reg', 'use', 'lit', 'ex', 'mx']) if (JSON.stringify(c[k]) !== JSON.stringify(full[k])) diff[k] = full[k];
    if (Object.keys(diff).length) patch[w.r] = diff;
    return c;
  });
  if (problems.length) throw new Error('Explicit words left in the normal list. Tag them, or give a clean meaning:\n  ' + problems.join('\n  '));
  return { words, explicit: { words: explicit.map(trim), patch } };
}
