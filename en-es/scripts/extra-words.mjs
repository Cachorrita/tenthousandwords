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

// Rioplatense (Argentina and Uruguay) words the frequency list missed. In the Mexican order they go
// at the very end; in the other orders they're placed by how common they are in each region.
// country = which films to take example lines from.
const AR = { d: 'AR', country: 'Argentina', after: 99999 };
EXTRA_WORDS.push(
  { ...AR, id: 20101, w: 'boludo', pos: 'noun', en: 'dude; idiot', f: ['boluda', 'boludos', 'boludas'], reg: 'vulgar',
    use: 'Argentina\'s most famous word. Between friends it means "dude" ("che, boludo"); otherwise "idiot". Mildly vulgar (from "bolas", balls).' },
  { ...AR, id: 20102, w: 'pelotudo', pos: 'noun', en: 'idiot, jerk', f: ['pelotuda', 'pelotudos', 'pelotudas'], reg: 'vulgar',
    use: 'A stronger "boludo". Almost always an insult.' },
  { ...AR, id: 20103, w: 'pibe', pos: 'noun', en: 'kid, boy; young guy', f: ['piba', 'pibes', 'pibas'],
    use: '"Un pibe" = a kid or young guy; "una piba" = a girl or young woman. Friendly, not rude.' },
  { ...AR, id: 20104, w: 'laburo', pos: 'noun', en: 'job, work', f: ['laburos'], use: 'Everyday word for "trabajo" in Argentina and Uruguay.' },
  { ...AR, id: 20105, w: 'laburar', pos: 'verb', en: 'to work', f: ['laburás', 'labura', 'laburan', 'laburando', 'laburé', 'laburó', 'laburamos'],
    use: 'Everyday word for "trabajar" in Argentina and Uruguay.' },
  { ...AR, id: 20106, w: 'quilombo', pos: 'noun', en: 'mess, chaos; fuss', f: ['quilombos'],
    use: '"¡Qué quilombo!" = what a mess! Very common. It originally meant "brothel", so it\'s informal.' },
  { ...AR, id: 20107, w: 'guita', pos: 'noun', en: 'money (slang)', f: [], use: 'Slang for "dinero", like "plata".' },
  { ...AR, id: 20108, w: 'joda', pos: 'noun', en: 'joke; party, fun', f: ['jodas'],
    use: '"Es joda" = I\'m kidding. "Ir de joda" = to go partying. Informal, not crude in Argentina.' },
  { ...AR, id: 20109, w: 'mate', pos: 'noun', en: 'mate (herbal tea)', f: ['mates'], only: /\b(el|un|los|unos|del|al|tomar|tomamos|tomás|tomá|tomando|cebar|cebá|ceba|otro)\s+mates?\b/i,
    use: 'The national drink of Argentina and Uruguay: shared from one gourd with a metal straw (bombilla).' },
  { ...AR, id: 20110, w: 'nena', pos: 'noun', en: 'little girl; (affectionate) girl, babe', f: ['nenas'], split: 'nene' },
  { ...AR, id: 20111, w: 'cana', pos: 'noun', en: 'the cops; jail (slang); grey hair', f: ['canas'],
    use: '"La cana" = the police. "Ir en cana" = to go to jail. Everywhere else "una cana" is just a grey hair.' },
  { ...AR, id: 20112, w: 'pavada', pos: 'noun', en: 'silly thing, nonsense', f: ['pavadas'], use: '"No digas pavadas" = don\'t talk nonsense.' },
  { ...AR, id: 20113, w: 'chabón', pos: 'noun', en: 'guy, dude', f: ['chabona', 'chabones'], use: 'Casual "guy", like Mexico\'s "güey" or "cuate".' },
  { ...AR, id: 20114, w: 'remera', pos: 'noun', en: 'T-shirt', f: ['remeras'], use: 'Mexico: playera. Spain: camiseta.' },
  { ...AR, id: 20115, w: 'piola', pos: 'adjective', en: 'cool, nice; clever', f: ['piolas'], use: '"Es un tipo piola" = he\'s a cool guy.' },
  { ...AR, id: 20116, w: 'macana', pos: 'noun', en: 'shame, bummer; nonsense', f: ['macanas'],
    use: '"¡Qué macana!" = what a shame. In Mexico a macana is a police baton.' },
  { ...AR, id: 20117, w: 'copado', pos: 'adjective', en: 'cool, great', f: ['copada', 'copados', 'copadas'], use: 'Argentina\'s "chido" or "guay".' },
  { ...AR, id: 20118, w: 'birra', pos: 'noun', en: 'beer (slang)', f: ['birras'], use: 'Also used in Spain.' },
  { ...AR, id: 20119, w: 'posta', pos: 'adverb', en: 'for real, truly (slang)', f: [], use: '"¿Posta?" = really? "Te lo digo posta" = I mean it.' },
  { ...AR, id: 20120, w: 'pucho', pos: 'noun', en: 'cigarette; cigarette butt', f: ['puchos'] },
  { ...AR, id: 20121, w: 'bancar', pos: 'verb', en: 'to put up with, stand; to support', f: ['bancás', 'bancá', 'bancame', 'bancando', 'bancó', 'bancamos', 'bancarme', 'bancarte'],
    use: '"No te banco" = I can\'t stand you. "Te banco" = I\'ve got your back.' },
  { ...AR, id: 20122, w: 'trucho', pos: 'adjective', en: 'fake, dodgy', f: ['trucha', 'truchos', 'truchas'] },
);

// More Rioplatense: common in the Argentine films, plus classic slang the (older) films barely use.
EXTRA_WORDS.push(
  { ...AR, id: 20123, w: 'chau', pos: 'interjection', en: 'bye', f: [], use: 'The everyday goodbye in Argentina and Uruguay (from Italian "ciao"). Mexico uses "adiós" or "nos vemos" more.' },
  { ...AR, id: 20124, w: 'tarado', pos: 'adjective', en: 'idiot, moron', f: ['tarada', 'tarados', 'taradas'], use: 'A common, fairly mild insult.' },
  { ...AR, id: 20125, w: 'cagada', pos: 'noun', en: 'screw-up, mess; bummer', f: ['cagadas'], reg: 'vulgar',
    use: '"¡Qué cagada!" = what a screw-up / what a bummer. Crude (from "cagar", to shit) but very common.' },
  { ...AR, id: 20126, w: 'orto', pos: 'noun', en: 'ass; (good) luck', f: ['ortos'], reg: 'vulgar',
    use: '"¡Qué orto!" = what luck! "Como el orto" = like crap. Vulgar.' },
  { ...AR, id: 20127, w: 'boludez', pos: 'noun', en: 'stupid thing, nonsense', f: ['boludeces'], reg: 'vulgar',
    use: '"No digas boludeces" = don\'t talk nonsense. "Es una boludez" = it\'s nothing / it\'s silly. Mildly vulgar, like "boludo".' },
  { ...AR, id: 20128, w: 'sorete', pos: 'noun', en: 'turd; jerk', f: ['soretes'], reg: 'vulgar', use: 'Vulgar insult for a contemptible person.' },
  { ...AR, id: 20129, w: 'nafta', pos: 'noun', en: 'gasoline, petrol', f: [], use: 'Mexico and Spain: gasolina.' },
  { ...AR, id: 20130, w: 'bombacha', pos: 'noun', en: 'panties', f: ['bombachas'], use: 'Mexico: calzones. Spain: bragas.' },
  { ...AR, id: 20131, w: 'canilla', pos: 'noun', en: 'tap, faucet; shin', f: ['canillas'], use: 'Mexico: llave. Spain: grifo.' },
  { ...AR, id: 20132, w: 'despelote', pos: 'noun', en: 'mess, chaos', f: [], use: 'Like "quilombo" or "lío".' },
  { ...AR, id: 20133, w: 'atorrante', pos: 'noun', en: 'bum, layabout; rascal', f: ['atorrantes'], use: 'Can be an insult or affectionate ("¡qué atorrante!" = you rascal).' },
  { ...AR, id: 20134, w: 'papelón', pos: 'noun', en: 'embarrassment, disgrace', f: ['papelones'], use: '"¡Qué papelón!" = how embarrassing! "Hacer un papelón" = to make a fool of yourself.' },
  { ...AR, id: 20135, w: 'guacho', pos: 'noun', en: 'jerk; orphan; kid', f: ['guacha', 'guachos', 'guachas'],
    use: 'In Argentina an insult ("jerk") or, affectionately, "kid". "Guacha" can also mean a hot girl. In Mexico "guacho" is slang for a soldier.' },
  { ...AR, id: 20136, w: 'pajero', pos: 'noun', en: 'wanker; lazy person', f: ['pajera', 'pajeros', 'pajeras'], reg: 'vulgar', use: 'Vulgar (from "paja", masturbation). Also used for someone lazy.' },
  { ...AR, id: 20137, w: 'cagón', pos: 'noun', en: 'coward, chicken', f: ['cagona', 'cagones'], reg: 'vulgar', use: 'Crude but common: "no seas cagón" = don\'t be a chicken.' },
  { ...AR, id: 20138, w: 'morocho', pos: 'adjective', en: 'dark-haired, brunette', f: ['morocha', 'morochos', 'morochas'], use: 'Also an affectionate nickname. Mexico: moreno or prieto.' },
  { ...AR, id: 20139, w: 'careta', pos: 'noun', en: 'mask; (slang) posh, fake', f: ['caretas'], use: 'In Argentine slang a "careta" is someone posh or fake, or someone who doesn\'t do drugs.' },
  { ...AR, id: 20140, w: 'desubicado', pos: 'adjective', en: 'out of line, inappropriate', f: ['desubicada', 'desubicados', 'desubicadas'], use: '"¡Qué desubicado!" = that was out of line.' },
  { ...AR, id: 20141, w: 'chancho', pos: 'noun', en: 'pig; dirty person', f: ['chancha', 'chanchos', 'chanchas'], use: 'Mexico: puerco, cochino. Spain: cerdo.' },
  { ...AR, id: 20142, w: 'mucama', pos: 'noun', en: 'maid', f: ['mucamas'] },
  { ...AR, id: 20143, w: 'bardo', pos: 'noun', en: 'mess, trouble', f: [], use: '"Se armó bardo" = things got messy. "Hacer bardo" = to make trouble.' },
  { ...AR, id: 20144, w: 'groso', pos: 'adjective', en: 'awesome; a great person', f: ['grosa', 'grosos', 'grosas'], use: '"¡Qué groso!" = how awesome! / what a legend!' },
  { ...AR, id: 20145, w: 'zarpado', pos: 'adjective', en: 'over the top; amazing', f: ['zarpada', 'zarpados', 'zarpadas'], split: 'zarpar', use: '"Zarpado" = amazing or out of line, depending on context.' },
  { ...AR, id: 20146, w: 'garpar', pos: 'verb', en: 'to pay (slang)', f: ['garpa', 'garpás', 'garpó', 'garpé', 'garpar'], use: 'Lunfardo: "pagar" with its syllables swapped.' },
  { ...AR, id: 20147, w: 'morfar', pos: 'verb', en: 'to eat (slang)', f: ['morfa', 'morfás', 'morfé', 'morfó', 'morfamos', 'morfi'], use: 'Lunfardo for "comer". "El morfi" = food, grub.' },
  { ...AR, id: 20148, w: 'fiaca', pos: 'noun', en: 'laziness', f: [], use: '"Tengo fiaca" = I can\'t be bothered.' },
  { ...AR, id: 20149, w: 'afanar', pos: 'verb', en: 'to steal, rip off (slang)', f: ['afanó', 'afanaron', 'afanás', 'afano'], use: '"Me afanaron el celu" = they stole my phone. In Spain "afanarse" means to work hard.' },
  { ...AR, id: 20150, w: 'cheto', pos: 'adjective', en: 'posh, snobby', f: ['cheta', 'chetos', 'chetas'], use: 'Mexico: fresa. Spain: pijo.' },
  { ...AR, id: 20151, w: 'subte', pos: 'noun', en: 'subway, metro', f: [], use: 'The Buenos Aires underground. Mexico: metro.' },
  { ...AR, id: 20152, w: 'frutilla', pos: 'noun', en: 'strawberry', f: ['frutillas'], use: 'Mexico and Spain: fresa.' },
  { ...AR, id: 20153, w: 'palta', pos: 'noun', en: 'avocado', f: ['paltas'], use: 'Mexico and Spain: aguacate.' },
  { ...AR, id: 20154, w: 'birome', pos: 'noun', en: 'ballpoint pen', f: ['biromes'], use: 'Named after its Hungarian-Argentine inventor, Bíró. Mexico: pluma. Spain: bolígrafo.' },
  { ...AR, id: 20155, w: 'pochoclo', pos: 'noun', en: 'popcorn', f: ['pochoclos'], use: 'Mexico: palomitas.' },
  { ...AR, id: 20156, w: 'chamuyar', pos: 'verb', en: 'to sweet-talk; to talk nonsense', f: ['chamuyo', 'chamuyás', 'chamuyando', 'chamuyó', 'chamuyero'], use: '"El chamuyo" = smooth talk or BS.' },
  { ...AR, id: 20157, w: 'porteño', pos: 'adjective', en: 'from Buenos Aires', f: ['porteña', 'porteños', 'porteñas'] },
  { ...AR, id: 20158, w: 'gallego', pos: 'noun', en: 'Galician; (Argentina) any Spaniard', f: ['gallega', 'gallegos', 'gallegas'],
    use: 'In Argentina and Uruguay "gallego" is used for anyone from Spain, because so many immigrants came from Galicia.' },
  { ...AR, id: 20159, w: 'tano', pos: 'noun', en: 'Italian (slang)', f: ['tana', 'tanos', 'tanas'], use: 'Short for "napolitano". Affectionate in Argentina, where many people have Italian roots.' },
  { ...AR, id: 20160, w: 'bondi', pos: 'noun', en: 'bus (slang)', f: ['bondis'], use: 'Slang for "colectivo", the city bus.' },
);

for (const x of EXTRA_WORDS) if (!x.country) { x.country = 'Mexico'; x.d ??= 'MX'; }

// Rioplatense words already in the list: show the Argentine flag on them.
export const RIO_WORDS = ['vos', 'che', 'pileta', 'heladera', 'ómnibus', 'colectivo', 'campera', 'boliche'];

// "Vos" verb forms (Argentina and Uruguay): accepted as forms of these verbs.
export const VOS_FORMS = {
  ser: ['sos'], tener: ['tenés', 'tené'], querer: ['querés', 'queré'], poder: ['podés'], saber: ['sabés', 'sabé'],
  decir: ['decís', 'decí'], venir: ['venís', 'vení'], mirar: ['mirás', 'mirá'], andar: ['andás', 'andá'], hacer: ['hacés', 'hacé'],
  hablar: ['hablás', 'hablá'], pensar: ['pensás', 'pensá'], creer: ['creés'], salir: ['salís', 'salí'], poner: ['ponés', 'poné'],
  dejar: ['dejás', 'dejá'], esperar: ['esperás', 'esperá'], escuchar: ['escuchás', 'escuchá'], contar: ['contás', 'contá'],
  sentir: ['sentís'], vivir: ['vivís', 'viví'], conocer: ['conocés', 'conocé'], entender: ['entendés', 'entendé'],
  necesitar: ['necesitás'], parecer: ['parecés'], tomar: ['tomás', 'tomá'], llamar: ['llamás', 'llamá'], callar: ['callate'],
  ir: ['vas'], dar: ['das'], estar: ['estás'], ver: ['ves'], quedar: ['quedás', 'quedate'], volver: ['volvés', 'volvé'],
  seguir: ['seguís', 'seguí'], traer: ['traés', 'traé'], comer: ['comés', 'comé'], dormir: ['dormís'], jugar: ['jugás', 'jugá'],
  trabajar: ['trabajás'], perder: ['perdés'], buscar: ['buscás', 'buscá'], sentar: ['sentate'], fijar: ['fijate'], acordar: ['acordás', 'acordate'],
};
