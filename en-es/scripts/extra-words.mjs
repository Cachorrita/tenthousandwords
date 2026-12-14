// Mexican slang the frequency list missed (subtitles are mostly neutral/Spain Spanish).
// Each word gets a fixed id from 20001 up, so adding words never shifts anyone's progress.
// `after` places it in the learning order: it's introduced right after the word with that rank.
// reg/use follow the same groups as register.csv. `split` = forms to take away from another word
// (e.g. perra was merged into perro, but means something different).
export const EXTRA_WORDS = [
  { id: 20001, w: 'chido', after: 1200, pos: 'adjective', en: 'cool, great', f: ['chida', 'chidos', 'chidas'],
    use: 'Mexico\'s everyday "cool": "¡Qué chido!" = how cool! Not vulgar.' },
  { id: 20002, w: 'güero', after: 1500, pos: 'adjective', en: 'blond; light-skinned', f: ['güera', 'güeros', 'güeras'], sp: ['guero', 'guera'],
    use: 'Also a friendly way to call someone, even strangers: "¿Qué le damos, güera?" at a market stall.' },
  { id: 20003, w: 'nalgas', after: 2000, pos: 'noun', en: 'butt, buttocks', f: ['nalga'],
    use: 'The normal everyday word in Mexico, not crude. "Culo" is the vulgar one.' },
  { id: 20004, w: 'vieja', after: 800, pos: 'noun', en: 'old woman; (informal) wife, girlfriend', f: ['viejas'], split: 'viejo',
    use: '"Mi vieja" = my wife/girlfriend or my mom, depending on context. Can sound disrespectful when talking about women in general ("las viejas").' },
  { id: 20005, w: 'perra', after: 1500, pos: 'noun', en: 'female dog', f: ['perras'], split: 'perro', reg: 'also-vulgar',
    use: 'Also an insult for a woman ("bitch").' },
  { id: 20006, w: 'huevón', after: 3000, pos: 'adjective', en: 'lazy; lazy bum', f: ['huevona', 'huevones', 'huevonas'], sp: ['güevón', 'guevon'], reg: 'vulgar',
    use: 'Mildly vulgar (from "huevos"). "No seas huevón" = don\'t be lazy.' },
  { id: 20007, w: 'culero', after: 2500, pos: 'adjective', en: 'asshole, jerk; mean', f: ['culera', 'culeros', 'culeras'], reg: 'vulgar',
    use: 'Strong Mexican insult: "¡Qué culero!" = what a jerk / how mean. Also "cowardly" in some regions.' },
  { id: 20008, w: 'cabrona', after: 2500, pos: 'noun', en: 'bitch; badass woman', f: ['cabronas'], split: 'cabrón', reg: 'vulgar',
    use: 'Insult or praise depending on tone: "Es bien cabrona" can mean she\'s tough and impressive.' },
  { id: 20009, w: 'naco', after: 3000, pos: 'adjective', en: 'tacky, low-class', f: ['naca', 'nacos', 'nacas'], reg: 'slur',
    use: 'Classist and often racist insult in Mexico, aimed at poor, Indigenous or brown people. Very common, and hurtful.' },
  { id: 20010, w: 'zorra', after: 3500, pos: 'noun', en: 'vixen, female fox', f: ['zorras'], split: 'zorro', reg: 'also-slur',
    use: 'Also a misogynist insult for a woman ("slut").' },
  { id: 20011, w: 'joto', after: 3500, pos: 'noun', en: 'faggot (gay man)', f: ['jotos', 'jotito'], reg: 'slur',
    use: 'Homophobic slur, very common in Mexico. Some LGBTQ+ Mexicans have reclaimed it, but from others it\'s an insult.' },
  { id: 20012, w: 'panocha', after: 5000, pos: 'noun', en: 'vulva, pussy (Mexico); raw brown sugar', f: [], reg: 'varies',
    use: 'In most of Mexico and Central America it\'s vulgar slang for the vulva. In some regions (and in Colombia) it\'s also a raw-sugar sweet, also called piloncillo.' },
];

// Accepted alternative spellings for words already in the list.
export const EXTRA_SPELLINGS = {
  'güey': ['wey', 'guey'],
};
