// Hand-checked register tags. Source of truth for slurs, vulgar words and double meanings.
// Writes register.csv for review (Excel-friendly). prepare-data.mjs reads register.csv.
//
// Groups:
//   slur      main meaning is a slur (attacks people for who they are)
//   vulgar    main meaning is vulgar (swearing, sex, body)
//   varies    normal in some countries, vulgar in others
//   also-slur everyday word that is also used as a slur in Mexico
//   also-vulgar everyday word with a well-known vulgar slang use in Mexico
//   clean     everyday word: vulgar side senses removed (note = optional usage tip)
// english = what the card shows as the meaning. check = "?" where your call is needed.
import fs from 'node:fs';

const R = [
  // ---------- slur ----------
  ['maricón', 'slur', 'faggot (gay man)', 'Homophobic slur. Straight men also throw it at each other meaning "coward" or "jerk", but it stays offensive.'],
  ['marica', 'slur', 'fag, sissy', 'Homophobic slur; also "wimp". In Colombia and Venezuela friends say it like "dude", but not in Mexico.'],
  ['puto', 'slur', 'faggot; fucking (intensifier)', 'In Mexico mainly a homophobic insult (the infamous stadium chant). Also a swear intensifier: "puto tráfico". Very offensive.', '?'],
  ['mujerzuela', 'slur', 'slut, loose woman', 'Misogynist insult for women.'],
  ['ramera', 'slur', 'harlot, whore', 'Old-fashioned, insulting word for a woman. Sounds literary or biblical today.', '?'],

  // ---------- vulgar ----------
  ['pendejo', 'vulgar', 'idiot, dumbass, asshole', 'Mexico\'s most common insult. Literally "pubic hair". "No seas pendejo" = don\'t be an idiot.'],
  ['pinche', 'vulgar', 'fucking, damn (before a noun)', 'Everyday Mexican intensifier: "pinche tráfico". Mildly vulgar, extremely common.'],
  ['chingar', 'vulgar', 'to fuck (with), to screw up, to bother', 'Core Mexican swear verb. "¡Chinga tu madre!" is one of the strongest insults. "No chingues" = no way / stop it.'],
  ['chingada', 'vulgar', 'hell ("vete a la chingada" = go to hell)', '"Me lleva la chingada" = damn it. "A la chingada" = to hell with it.'],
  ['chingado', 'vulgar', 'damn it!; fucked', '"¡Chingado!" = damn it! Very common exclamation.'],
  ['chingadera', 'vulgar', 'crap, bullshit; a dirty trick', '"¿Qué es esta chingadera?" = what is this crap?'],
  ['chingón', 'vulgar', 'awesome, badass; really good at something', 'Positive but vulgar: "está chingón" = it\'s awesome. "Eres bien chingón" = you\'re great at this.'],
  ['cabrón', 'vulgar', 'bastard; badass; dude (among friends)', 'An insult or, between friends, "dude". "Está cabrón" = it\'s tough. "Qué cabrón" = how impressive / what a jerk, depending on tone.'],
  ['verga', 'vulgar', 'dick, cock', 'Very vulgar. Also in expressions: "a la verga" = fuck off / damn, "me vale verga" = I don\'t give a fuck.'],
  ['culo', 'vulgar', 'ass, butt', 'Crude. Mexicans usually say "nalgas" for butt; "culo" sounds rude. "Culero" (asshole) comes from it.'],
  ['mierda', 'vulgar', 'shit', '"¡Mierda!" = shit! "Una mierda" = crap.'],
  ['cagar', 'vulgar', 'to shit; to screw up', '"La cagaste" = you screwed up. Very common.'],
  ['mear', 'vulgar', 'to piss', 'Crude. Neutral words: "orinar", "hacer pipí".'],
  ['pedo', 'vulgar', 'fart; problem; drunk', 'Mildly crude but everywhere in Mexico: "¿qué pedo?" = what\'s up?, "no hay pedo" = no problem, "estar pedo" = to be drunk.'],
  ['joder', 'vulgar', 'to annoy, to screw (someone) over', '"No jodas" = no way / stop bugging me. In Spain "¡joder!" = fuck!'],
  ['puta', 'vulgar', 'whore; fucking (in swears)', 'Base of many swears: "puta madre", "hijo de puta". Calling a woman "puta" is a misogynist insult.', '?'],
  ['carajo', 'vulgar', 'damn, hell ("¡carajo!")', '"Vete al carajo" = go to hell. Moderately vulgar.'],
  ['coño', 'vulgar', 'cunt; damn! (Spain, Caribbean)', 'A typically Spanish/Caribbean swear. Mexicans recognize it but rarely use it.'],
  ['follar', 'vulgar', 'to fuck (Spain)', 'Spain only. In Mexico people say "coger".'],
  ['gilipollas', 'vulgar', 'jerk, dickhead (Spain)', 'Spain only.'],
  ['gilipollez', 'vulgar', 'stupid bullshit (Spain)', 'Spain only.'],
  ['cojonudo', 'vulgar', 'fucking great (Spain)', 'Spain only. From "cojones" (balls).'],
  ['puñetero', 'vulgar', 'damn, bloody (Spain)', 'Spain. Literally "wanker".'],
  ['lameculos', 'vulgar', 'ass-kisser', 'Mexicans more often say "lambiscón" (not vulgar).'],
  ['teta', 'vulgar', 'tit, boob', 'Mildly vulgar. Mexicans also say "chichis". Neutral: "pecho", "seno".'],
  ['manuela', 'vulgar', 'wank (slang)', 'Also a normal woman\'s name. As slang, "hacerse una manuela" = to jerk off.'],
  ['mamón', 'vulgar', 'arrogant jerk, show-off', 'Mexico. Mildly vulgar (from "mamar"). "No seas mamón" = don\'t be a jerk.'],
  ['cachondo', 'vulgar', 'horny, sexy', 'Sexual. In Spain also "funny".'],

  // ---------- varies by country ----------
  ['coger', 'varies', 'to take, to grab; to fuck (Mexico)', 'In Mexico and most of Latin America it means "to have sex". Say "agarrar" or "tomar" instead. In Spain, Colombia and the Caribbean it\'s a normal word for "to take".'],
  ['concha', 'varies', 'seashell; concha (sweet bread)', 'In Mexico a concha is a classic sweet bread. In Argentina, Chile and Peru it\'s very vulgar (cunt).'],
  ['bicho', 'varies', 'bug, creepy-crawly', 'Normal in Mexico. In Puerto Rico it\'s vulgar (dick).'],
  ['polla', 'varies', 'young hen; (Spain) cock', 'In Spain very vulgar (dick). In Latin America it can mean a betting pool or lottery.'],
  ['hostia', 'varies', 'communion wafer; (Spain) fuck!, wow!', 'In Spain one of the most common swears ("¡hostia!"). In Mexico it\'s just the communion wafer.'],
  ['capullo', 'varies', 'cocoon, bud; (Spain) dick, jerk', 'Vulgar in Spain only.'],
  ['chocho', 'varies', 'lupin bean; (Spain) pussy', 'Vulgar in Spain. In Mexico "chocho" is also slang for a pill.'],
  ['corrida', 'varies', 'run; bullfight; (Spain) orgasm, cum', 'In Spain "corrida" is also vulgar slang for orgasm. "Corrida de toros" = bullfight everywhere.'],
  ['pijo', 'varies', 'posh, snobby (Spain)', 'Spain slang. In parts of Latin America it\'s a vulgar word for penis.'],

  // ---------- also used as a slur ----------
  ['indio', 'also-slur', 'Indian (from India); Indigenous person', 'In Mexico often used as a racist insult ("pinche indio"). For Indigenous people say "indígena".', '?'],
  ['puñal', 'also-slur', 'dagger', 'Mexico: also a homophobic slur for a gay man.'],
  ['jota', 'also-slur', 'the letter J; jota (folk dance)', 'Mexico: "joto/jota" is a homophobic slur.'],
  ['mariquita', 'also-slur', 'ladybug', 'Also a homophobic slur ("sissy").'],
  ['mariposa', 'also-slur', 'butterfly', 'Also slang for a gay man, often mocking.'],
  ['invertido', 'also-slur', 'upside down, inverted', 'As a noun, an old homophobic term for a gay man.'],
  ['mojado', 'also-slur', 'wet', 'Also "wetback": a slur for undocumented Mexican migrants in the US.'],
  ['retrasado', 'also-slur', 'delayed, late', 'Also "retard": an ableist insult.'],
  ['negro', 'also-slur', 'black', 'As a word for Black people it\'s common in Mexico, but tone matters and it can be offensive. "Mi negro/negra" is also a term of endearment.', '?'],
  ['negrito', 'also-slur', 'little black one (nickname)', 'Often an affectionate nickname, but can be condescending or racist toward Black people.', '?'],
  ['moro', 'also-slur', 'Moor; Muslim (historical)', 'In Spain often a racist term for North Africans and Arabs.'],

  // ---------- everyday word, also vulgar slang in Mexico ----------
  ['madre', 'also-vulgar', 'mother', 'Many Mexican swears use it: "me vale madre" = I don\'t care, "¡qué poca madre!" = how shameless, "a toda madre" = awesome, "chinga tu madre" = very offensive.', '?'],
  ['huevo', 'also-vulgar', 'egg', '"Huevos" also means balls (testicles). "¡A huevo!" = hell yes. Mexicans often say "blanquillos" for eggs to avoid the joke.'],
  ['leche', 'also-vulgar', 'milk', 'Also slang for semen. "Qué leche" = how lucky (Mexico).'],
  ['chaqueta', 'also-vulgar', 'jacket', 'In Mexico "hacerse una chaqueta" = to jerk off. The jacket meaning is still normal.'],
  ['paja', 'also-vulgar', 'straw', '"Hacerse una paja" = to jerk off. Also "filler, nonsense".'],
  ['parar', 'also-vulgar', 'to stop; to stand up', 'In Mexico "se le paró" can mean he got an erection.'],
  ['caliente', 'also-vulgar', 'hot (temperature)', '"Estoy caliente" = I\'m horny! For feeling hot say "tengo calor".'],
  ['polvo', 'also-vulgar', 'dust; powder', '"Echar un polvo" = to have a quickie (sex).'],
  ['pito', 'also-vulgar', 'whistle', 'In Mexico also a very common slang word for penis.'],
  ['pájaro', 'also-vulgar', 'bird', 'Also slang for penis in Mexico (mild, jokey).'],
  ['mamar', 'also-vulgar', 'to suckle, to nurse', 'Vulgar slang for oral sex. "¡No mames!" = no way! (very common, mildly vulgar).'],
  ['jalar', 'also-vulgar', 'to pull', '"Jalársela" = to jerk off. "Jalar" alone is normal ("jala la puerta").'],
  ['chupar', 'also-vulgar', 'to suck', 'Mexico: also "to drink (alcohol)". Has a sexual meaning too.'],
  ['pelar', 'also-vulgar', 'to peel', '"Me la pela" = I don\'t give a fuck (vulgar).'],
  ['pelota', 'also-vulgar', 'ball', '"Pelotas" can also mean balls (testicles).'],

  // ---------- clean (vulgar side senses removed; optional tip) ----------
  ['perro', 'clean', 'dog', 'Mexico: "perro" also means tough or harsh ("está perro").'],
  ['testamento', 'clean', 'will, testament'],
  ['biblia', 'clean', 'Bible'],
  ['fenómeno', 'clean', 'phenomenon'],
  ['instrumento', 'clean', 'instrument, tool'],
  ['salchicha', 'clean', 'sausage, hot dog'],
  ['chorizo', 'clean', 'chorizo (sausage)'],
  ['almeja', 'clean', 'clam'],
  ['cepillar', 'clean', 'to brush'],
  ['detonar', 'clean', 'to detonate, to set off'],
  ['parir', 'clean', 'to give birth'],
  ['chamaco', 'clean', 'kid, boy', 'Mexico. Casual, sometimes a bit dismissive.'],
  ['escuincle', 'clean', 'kid, brat', 'Mexico. Casual, often a bit annoyed.'],
  ['puerco', 'clean', 'pig; dirty, filthy'],
  ['maldito', 'clean', 'damned, cursed', 'Mild curse word: "¡maldito tráfico!"'],
  ['bastardo', 'clean', 'bastard', 'Insult, not very strong in Mexico.'],
  ['imbécil', 'clean', 'idiot, moron'],
  ['canalla', 'clean', 'scoundrel'],
  ['bestia', 'clean', 'beast; brute'],
  ['gorila', 'clean', 'gorilla; thug, bodyguard'],
  ['turco', 'clean', 'Turkish; Turk', 'In Latin America also used loosely for people of Arab descent.'],
  ['manicomio', 'clean', 'mental hospital; madhouse'],
  ['hocico', 'clean', 'snout; (rude) mouth'],
  ['paleto', 'clean', 'hick, yokel (Spain)'],
  ['loro', 'clean', 'parrot'],
  ['trasto', 'clean', 'piece of junk'],
  ['cacharro', 'clean', 'pot; piece of junk'],
  ['artilugio', 'clean', 'gadget, contraption'],
  ['secuaz', 'clean', 'henchman, sidekick'],
  ['gentuza', 'clean', 'riffraff, scum'],
  ['vejestorio', 'clean', 'old fogey'],
  ['flacucho', 'clean', 'skinny, scrawny'],
  ['niñato', 'clean', 'brat; spoiled kid (Spain)'],
  ['anormal', 'clean', 'abnormal', 'Also used as an insult ("freak, idiot").'],
  ['atraso', 'clean', 'delay; backwardness'],
  ['so', 'clean', 'you (big) …! (Spain: "¡so tonto!")'],
  ['fulano', 'clean', 'so-and-so, some guy'],
  ['napa', 'clean', 'leather (napa)'],
  ['fregar', 'clean', 'to scrub; to annoy (Mexico)', '"No friegues" = stop bugging me (casual, not vulgar).'],
  ['che', 'clean', 'hey; mate, dude (Argentina)', 'Argentina and Uruguay\'s "hey!" or "dude": "Che, ¿vamos?". Also used in Valencia (Spain).'],
  ['vos', 'clean', 'you (informal)', 'Used instead of "tú" in Argentina, Uruguay and much of Central America, with its own verb forms: vos sos, vos tenés, vos querés.'],
  ['plata', 'clean', 'money; silver', 'Across Latin America "plata" is the everyday word for money.'],
  ['mina', 'clean', 'mine; (Argentina) woman, girl', 'In Argentina "una mina" is slang for a woman. Casual, can sound a bit macho.'],
  ['re', 'clean', 're (musical note); really, very (Argentina)', 'Argentine slang intensifier: "re lindo" = really nice, "re bien" = really good.'],
  ['forro', 'also-vulgar', 'lining', 'In Argentina "forro" also means condom, and as an insult "jerk" ("¡qué forro!").'],
  ['boliche', 'clean', 'nightclub (Argentina); small shop', 'In Argentina "ir al boliche" = to go clubbing.'],
  ['mango', 'clean', 'handle; mango (fruit)', 'In Argentina "un mango" = one peso, a buck: "no tengo un mango" = I\'m broke.'],
  ['colectivo', 'clean', 'city bus (Argentina); collective', 'In Argentina the city bus is "el colectivo" (slang: "el bondi").'],
  ['capo', 'clean', 'boss; (Argentina) expert, legend', '"Sos un capo" = you\'re the best. Also a mafia boss.'],
  ['flaco', 'clean', 'skinny, thin', 'In Argentina "flaco" is also a casual "dude": "Mirá, flaco…"'],
  ['chorro', 'clean', 'jet, stream; (Argentina) thief', 'In Argentina "un chorro" = a thief.'],
  ['vago', 'clean', 'lazy; bum; vague', '"No seas vago" = don\'t be lazy.'],
  ['onda', 'clean', 'wave; vibe', '"Buena onda" = good vibes / nice person. Mexico: "¿Qué onda?" = what\'s up?'],
  ['yerba', 'clean', 'herb; yerba mate', 'In Argentina and Uruguay "yerba" is the dried leaf for mate. Also slang for weed.'],
  ['pancho', 'clean', 'calm, relaxed; (Argentina) hot dog', 'Spain: "tan pancho" = totally calm. Argentina: "un pancho" = a hot dog.'],
  ['güey', 'clean', 'dude, guy; idiot', 'Mexico\'s "dude". Friendly between friends, an insult in the wrong tone. Often spelled "wey".'],
  ['gordo', 'clean', 'fat', '"Gordo/gordita" is also a common term of endearment in Mexico.'],
  ['chino', 'clean', 'Chinese; curly (hair)', 'Many Mexicans call any East Asian person "chino", which many find offensive.'],
  ['gringo', 'clean', 'American (from the US)', 'Very common in Mexico. Usually neutral, sometimes mildly pejorative.'],
  ['prieto', 'clean', 'dark-skinned', 'Can be affectionate or a colorist insult, depending on tone.'],
  ['travesti', 'clean', 'cross-dresser, drag performer', 'Sometimes used as an insult for trans women.'],
  ['ir', 'clean', 'to go'], ['dar', 'clean', 'to give'], ['comer', 'clean', 'to eat'], ['acabar', 'clean', 'to finish; to end'],
  ['correr', 'clean', 'to run; (Mexico) to fire someone'], ['tirar', 'clean', 'to throw; to throw away'], ['levantar', 'clean', 'to lift, to raise'],
  ['poner', 'clean', 'to put, to place'], ['conocer', 'clean', 'to know, to meet'], ['entender', 'clean', 'to understand'],
  ['hombre', 'clean', 'man'], ['amigo', 'clean', 'friend'], ['loco', 'clean', 'crazy'], ['cualquiera', 'clean', 'anyone, whichever'],
  ['comida', 'clean', 'food; meal'], ['fácil', 'clean', 'easy'], ['flor', 'clean', 'flower'], ['siete', 'clean', 'seven'], ['ocho', 'clean', 'eight'],
  ['merecer', 'clean', 'to deserve'], ['chiquito', 'clean', 'little, tiny'], ['pescar', 'clean', 'to fish; to catch'], ['bolsa', 'clean', 'bag'],
  ['bola', 'clean', 'ball'], ['pollo', 'clean', 'chicken'], ['mono', 'clean', 'monkey; cute (Spain)'], ['pato', 'clean', 'duck'],
  ['suelto', 'clean', 'loose; free'], ['parado', 'clean', 'standing; stopped'], ['picar', 'clean', 'to chop; to sting; to be spicy'],
  ['miembro', 'clean', 'member'], ['cola', 'clean', 'tail; line, queue', 'In Latin America also a mild word for butt.'],
  ['conejo', 'clean', 'rabbit'], ['cuchara', 'clean', 'spoon'], ['hueco', 'clean', 'hole; hollow'], ['chivo', 'clean', 'goat'],
  ['salido', 'clean', 'sticking out; gone out'], ['palo', 'clean', 'stick'], ['aparato', 'clean', 'device, appliance'],
  ['torta', 'clean', 'torta (Mexican sandwich); cake'], ['pajarito', 'clean', 'little bird'], ['paloma', 'clean', 'dove, pigeon'],
  ['cohete', 'clean', 'rocket; firework'], ['duro', 'clean', 'hard; tough'], ['pisar', 'clean', 'to step on'],
  ['cuero', 'clean', 'leather; skin'], ['goma', 'clean', 'rubber; eraser'], ['reventar', 'clean', 'to burst'],
  ['camarón', 'clean', 'shrimp'], ['plátano', 'clean', 'banana'], ['pepino', 'clean', 'cucumber'], ['manguera', 'clean', 'hose'],
  ['trompeta', 'clean', 'trumpet'], ['corneta', 'clean', 'bugle, horn'], ['tuerca', 'clean', 'nut (for a bolt)'], ['nabo', 'clean', 'turnip'], ['rabo', 'clean', 'tail'],
  ['higo', 'clean', 'fig'], ['raja', 'clean', 'slice; crack, slit'], ['bollo', 'clean', 'bun, roll'], ['peluche', 'clean', 'stuffed animal, plush'],
  ['varita', 'clean', 'wand'], ['titán', 'clean', 'titan'], ['machete', 'clean', 'machete'], ['pincho', 'clean', 'spike; skewer'],
  ['pico', 'clean', 'beak; peak; pickaxe'], ['palomita', 'clean', 'popcorn; checkmark'], ['moler', 'clean', 'to grind'],
  ['afilar', 'clean', 'to sharpen'], ['pinchar', 'clean', 'to prick; to puncture'], ['enrollar', 'clean', 'to roll up'],
  ['cabalgar', 'clean', 'to ride (a horse)'], ['venida', 'clean', 'arrival, coming'], ['tieso', 'clean', 'stiff, rigid'],
  ['sudar', 'clean', 'to sweat'], ['tata', 'clean', 'grandpa; daddy'], ['griego', 'clean', 'Greek'], ['karaoke', 'clean', 'karaoke'],
  ['tetera', 'clean', 'teapot, kettle'], ['vainilla', 'clean', 'vanilla'], ['ordeñar', 'clean', 'to milk'], ['pitón', 'clean', 'python'],
  ['parachoques', 'clean', 'bumper'], ['mandado', 'clean', 'errand; groceries (Mexico)'], ['gallito', 'clean', 'little rooster'],
  ['yacer', 'clean', 'to lie (down)'], ['acceso', 'clean', 'access'], ['comercio', 'clean', 'trade, commerce'], ['ayuntamiento', 'clean', 'town hall, city council'],
  ['fierro', 'clean', 'iron; (Mexico) let\'s go! ("¡fierro!")'], ['gato', 'clean', 'cat'], ['venado', 'clean', 'deer'],
  ['falda', 'clean', 'skirt'], ['queso', 'clean', 'cheese'], ['burro', 'clean', 'donkey; dummy'], ['complacer', 'clean', 'to please'],
  ['manchar', 'clean', 'to stain'], ['vaca', 'clean', 'cow', 'Also an insult for a woman ("fat cow").'], ['zurdo', 'clean', 'left-handed'],
  ['gitano', 'clean', 'Romani (Gypsy)', 'The standard word, but also used in stereotypes ("cheat").'], ['húngaro', 'clean', 'Hungarian'],
  ['bautista', 'clean', 'Baptist'], ['delicado', 'clean', 'delicate'], ['activo', 'clean', 'active'], ['pasivo', 'clean', 'passive'],
  ['oso', 'clean', 'bear'], ['pluma', 'clean', 'feather; pen'], ['apio', 'clean', 'celery'], ['piña', 'clean', 'pineapple'], ['trucha', 'clean', 'trout; (Mexico) sharp, alert ("ponte trucha")'],
];

const esc = s => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
const words = JSON.parse(fs.readFileSync(new URL('../public/data/words.json', import.meta.url), 'utf8'));
const rank = new Map(words.map(w => [w.w, w.r]));
const order = ['slur', 'vulgar', 'varies', 'also-slur', 'also-vulgar', 'clean'];
const seen = new Set(), missing = [];
for (const r of R) { if (seen.has(r[0])) throw new Error('duplicate ' + r[0]); seen.add(r[0]); if (!rank.has(r[0])) missing.push(r[0]); }
if (missing.length) throw new Error('not in word list: ' + missing.join(', '));
const rows = [...R].sort((a, b) => order.indexOf(a[1]) - order.indexOf(b[1]) || rank.get(a[0]) - rank.get(b[0]));
const csv = ['rank,word,group,english,note,check', ...rows.map(([w, g, en, note = '', check = '']) => [rank.get(w), w, g, en, note, check].map(String).map(esc).join(','))].join('\r\n');
fs.writeFileSync(new URL('./register.csv', import.meta.url), '﻿' + csv + '\r\n');
const count = g => R.filter(r => r[1] === g).length;
console.log(Object.fromEntries(order.map(g => [g, count(g)])), 'total', R.length, 'flagged', R.filter(r => r[4]).length);
