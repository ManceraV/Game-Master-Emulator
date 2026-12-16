import type { TolkienEntryData } from '../types.ts';

/** Personajes conocidos hacia el año 2965 de la Tercera Edad (sin spoilers). */
export const FIGURES: readonly TolkienEntryData[] = [
  {
    id: 'gandalf',
    cat: 'figures',
    tg: 'Gandalf',
    aka: [
      'Gandalf',
      'Gandalf el Gris',
      'Gandalf the Grey',
      'Mithrandir',
      'Peregrino Gris',
      'Grey Pilgrim',
    ],
    rel: ['wizards', 'white-council', 'bilbo', 'gandalf-rune'],
    es: {
      name: 'Gandalf el Gris',
      short:
        'Un viejo Mago errante de sombrero puntiagudo, amigo de Hobbits y enemigo de la Sombra.',
      long: 'Va de aquí para allá sin avisar, con su bastón, su capa gris y sus fuegos artificiales. Para los Hobbits es un buhonero de prodigios; para los Elfos y los sabios, uno de los grandes poderes del mundo. Sus consejos llegan siempre a tiempo… aunque rara vez se explican.',
      play: 'Como Patrón, les encarga misiones que parecen pequeñas y nunca lo son. En el dado, su runa trae suerte.',
    },
    en: {
      name: 'Gandalf the Grey',
      short: 'An old wandering Wizard in a pointed hat, friend of Hobbits and foe of the Shadow.',
      long: 'He comes and goes without warning, with his staff, grey cloak and fireworks. To Hobbits he is a pedlar of wonders; to Elves and the wise, one of the great powers of the world. His counsel always comes in time… though it is seldom explained.',
      play: 'As a Patron he gives you errands that seem small and never are. On the die, his rune brings luck.',
    },
  },
  {
    id: 'bilbo',
    cat: 'figures',
    tg: 'Bilbo Baggins',
    aka: ['Bilbo', 'Bilbo Bolsón', 'Bilbo Baggins', 'señor Bolsón', 'Mr Baggins'],
    rel: ['bag-end', 'hobbits', 'quest-of-erebor', 'gandalf'],
    es: {
      name: 'Bilbo Bolsón',
      short:
        'Un hobbit rico y excéntrico de Hobbiton que una vez se fue de aventuras con trece Enanos.',
      long: 'Hace veinticuatro años desapareció con unos Enanos y volvió con oro, historias increíbles y amigos élficos. Sus vecinos lo consideran un poco raro; él escribe sus memorias, aprende lenguas élficas y recibe visitas extrañas. Tiene un apetito sano por las aventuras… de los demás.',
      play: 'Como Patrón, le encantan los mapas, los libros y las historias que le traigáis.',
    },
    en: {
      name: 'Bilbo Baggins',
      short:
        'A wealthy, eccentric hobbit of Hobbiton who once went on an adventure with thirteen Dwarves.',
      long: 'Twenty-four years ago he vanished with some Dwarves and came back with gold, unbelievable stories and Elf-friends. His neighbours think him a bit odd; he writes his memoirs, learns Elvish tongues and receives strange visitors. He has a healthy appetite for adventures… other people’s.',
      play: 'As a Patron he loves maps, books and the stories you bring him.',
    },
  },
  {
    id: 'balin',
    cat: 'figures',
    tg: 'Balin',
    aka: ['Balin', 'Balin hijo de Fundin', 'Balin son of Fundin'],
    rel: ['durins-folk', 'quest-of-erebor', 'moria', 'bilbo'],
    es: {
      name: 'Balin, hijo de Fundin',
      short: 'Un viejo Enano de barba blanca, compañero de Bilbo en la Montaña y amigo de Gandalf.',
      long: 'Fue de los compañeros de Thorin y uno de los pocos Enanos que trata bien a los Hobbits. Recorre Eriador queriendo devolver a su pueblo la fuerza de antaño. Le interesan sobre todo las fortalezas enanas perdidas.',
      play: 'Como Patrón, les pide explorar ruinas enanas y golpear a los Orcos donde duela.',
    },
    en: {
      name: 'Balin, son of Fundin',
      short:
        "A white-bearded old Dwarf, Bilbo's companion at the Mountain and a friend of Gandalf.",
      long: 'He was one of Thorin’s companions and one of the few Dwarves who treat Hobbits kindly. He travels Eriador wanting to restore his people’s old strength. Lost Dwarf-holds interest him above all.',
      play: 'As a Patron he asks you to scout Dwarven ruins and hit the Orcs where it hurts.',
    },
  },
  {
    id: 'cirdan',
    cat: 'figures',
    tg: 'Círdan',
    aka: ['Círdan', 'Cirdan', 'Círdan el Carpintero de Barcos', 'Círdan the Shipwright'],
    rel: ['grey-havens', 'lindon', 'elves'],
    es: {
      name: 'Círdan el Carpintero de Barcos',
      short:
        'El señor élfico de los Puertos Grises, el más anciano de los Elfos de la Tierra Media.',
      long: 'Es tan viejo que tiene barba, algo rarísimo entre Elfos. Construye los barcos que llevan a su pueblo al Oeste y ve más lejos que casi nadie. Habla poco y nunca en vano.',
      play: 'Como Patrón, les confía mensajes y búsquedas de saber antiguo.',
    },
    en: {
      name: 'Círdan the Shipwright',
      short: 'The Elven lord of the Grey Havens, eldest of the Elves in Middle-earth.',
      long: 'He is so old he has a beard, a very rare thing among Elves. He builds the ships that carry his people West and sees further than almost anyone. He speaks little and never in vain.',
      play: 'As a Patron he entrusts you with messages and quests for ancient lore.',
    },
  },
  {
    id: 'gilraen',
    cat: 'figures',
    tg: 'Gilraen',
    aka: ['Gilraen', 'Gilraen la Bella', 'Gilraen the Fair'],
    rel: ['dunedain', 'rangers-of-the-north', 'rivendell'],
    es: {
      name: 'Gilraen la Bella',
      short:
        'Una noble dama de los Dúnedain, muy respetada por los Montaraces, que vive en Rivendel.',
      long: 'Es viuda de un jefe de los Montaraces y tiene algo de la previsión de su pueblo. Sale a menudo de Rivendel para reunirse con los capitanes de los Montaraces en las colinas del norte. Es seria, valiente y muy observadora.',
      play: 'Como Patrona, les pide proteger a la gente sencilla de Eriador sin que lo sepa.',
    },
    en: {
      name: 'Gilraen the Fair',
      short: 'A noble lady of the Dúnedain, honoured by the Rangers, who dwells in Rivendell.',
      long: 'She is the widow of a chieftain of the Rangers and shares some of her people’s foresight. She often leaves Rivendell to meet Ranger captains in the northern hills. She is grave, brave and very observant.',
      play: 'As a Patron she asks you to protect the simple folk of Eriador without their knowing.',
    },
  },
  {
    id: 'tom-bombadil',
    cat: 'figures',
    tg: 'Tom Bombadil',
    aka: ['Tom Bombadil', 'Bombadil', 'Iarwain Ben-adar'],
    rel: ['goldberry', 'old-forest', 'barrow-downs'],
    es: {
      name: 'Tom Bombadil',
      short: 'Un ser misterioso y alegre del Bosque Viejo, de botas amarillas, que habla cantando.',
      long: 'Nadie sabe qué es ni de dónde viene; los Elfos dicen que es el más antiguo. En sus tierras manda él, y ni los árboles ni los espíritus de los túmulos se le resisten. Es bondadoso, pero le interesan poco los asuntos del mundo.',
      play: 'Como Patrón (con Baya de Oro), los manda a cuidar lo que crece y a enfrentarse a lo que no debería despertar.',
    },
    en: {
      name: 'Tom Bombadil',
      short: 'A mysterious, merry being of the Old Forest, in yellow boots, who speaks in song.',
      long: 'No one knows what he is or where he came from; the Elves say he is the eldest. In his lands he is master, and neither trees nor barrow-spirits resist him. He is kind, but cares little for the affairs of the world.',
      play: 'As a Patron (with Goldberry) he sends you to tend what grows and face what should not wake.',
    },
  },
  {
    id: 'goldberry',
    cat: 'figures',
    tg: 'Goldberry',
    aka: [
      'Baya de Oro',
      'Goldberry',
      'Señora Baya de Oro',
      'Lady Goldberry',
      'Hija del Río',
      'River-daughter',
    ],
    rel: ['tom-bombadil', 'old-forest'],
    es: {
      name: 'Baya de Oro',
      short: 'La compañera de Tom Bombadil, la Hija del Río, de belleza serena y casi mágica.',
      long: 'Vive con Tom en una casa junto al río Tornasauce, en el linde del Bosque Viejo. Su presencia llena todo de calma, como el agua clara. Pocos viajeros la han visto, y ninguno la olvida.',
    },
    en: {
      name: 'Goldberry',
      short: "Tom Bombadil's companion, the River-daughter, of serene and almost magical beauty.",
      long: 'She lives with Tom in a house by the Withywindle, on the edge of the Old Forest. Her presence fills everything with calm, like clear water. Few travellers have seen her, and none forget her.',
    },
  },
  {
    id: 'elrond',
    cat: 'figures',
    tg: 'Elrond',
    aka: ['Elrond', 'Elrond el Medio Elfo', 'Elrond Half-elven', 'Medio Elfo'],
    rel: ['rivendell', 'elves', 'white-council', 'last-alliance'],
    es: {
      name: 'Elrond',
      short: 'El sabio señor de Rivendel, medio elfo, que recuerda las guerras de edades pasadas.',
      long: 'Tiene sangre de Elfos y de Hombres, y eligió vivir como Elfo. Combatió en la Última Alianza hace más de tres mil años. Su casa está abierta a todos los que luchan contra la Sombra, y sus consejos valen más que el oro.',
    },
    en: {
      name: 'Elrond',
      short: 'The wise lord of Rivendell, half-elven, who remembers the wars of ages past.',
      long: 'He has the blood of both Elves and Men and chose to live as an Elf. He fought in the Last Alliance more than three thousand years ago. His house is open to all who fight the Shadow, and his counsel is worth more than gold.',
    },
  },
  {
    id: 'saruman',
    cat: 'figures',
    tg: 'Saruman',
    aka: ['Saruman', 'Saruman el Blanco', 'Saruman the White', 'Curunír'],
    rel: ['wizards', 'white-council'],
    es: {
      name: 'Saruman el Blanco',
      short: 'El jefe de la orden de los Magos y del Concilio Blanco, famoso por su sabiduría.',
      long: 'Vive lejos, en el sur, en la torre de Orthanc, y estudia los artes del Enemigo para combatirlo mejor, según dice. Es el más respetado de los sabios. En Eriador apenas se le ve.',
    },
    en: {
      name: 'Saruman the White',
      short: 'Head of the order of Wizards and of the White Council, famed for his wisdom.',
      long: 'He lives far to the south, in the tower of Orthanc, and studies the arts of the Enemy to fight him better, or so he says. He is the most respected of the wise. In Eriador he is seldom seen.',
    },
  },
  {
    id: 'radagast',
    cat: 'figures',
    tg: 'Radagast',
    aka: ['Radagast', 'Radagast el Pardo', 'Radagast the Brown'],
    rel: ['wizards', 'mirkwood'],
    es: {
      name: 'Radagast el Pardo',
      short:
        'Un Mago amante de los animales y las plantas que vive en los linderos del Bosque Negro.',
      long: 'Habla con los pájaros y conoce cada hierba, pero no tiene mucho interés en la política de los poderosos. Es amigo de Gandalf y un aliado inesperado para quien cuida de la naturaleza.',
    },
    en: {
      name: 'Radagast the Brown',
      short: 'A Wizard who loves beasts and plants and lives on the borders of Mirkwood.',
      long: 'He talks with birds and knows every herb, but cares little for the politics of the mighty. He is a friend of Gandalf and an unexpected ally to anyone who tends the wild.',
    },
  },
  {
    id: 'thorin',
    cat: 'figures',
    tg: 'Thorin II Oakenshield',
    aka: ['Thorin', 'Thorin Escudo de Roble', 'Thorin Oakenshield', 'Escudo de Roble'],
    rel: ['quest-of-erebor', 'durins-folk', 'battle-of-five-armies', 'thorins-halls'],
    es: {
      name: 'Thorin Escudo de Roble',
      short: 'El rey enano que reconquistó Erebor y cayó en la Batalla de los Cinco Ejércitos.',
      long: 'Heredero del Pueblo de Durin, vivió en el exilio en las Montañas Azules hasta que reunió doce Enanos, un Mago y un Hobbit para recuperar su reino. Lo logró, pero murió en la batalla que vino después. Su nombre se recuerda con respeto y algo de tristeza.',
    },
    en: {
      name: 'Thorin Oakenshield',
      short: 'The Dwarf-king who reclaimed Erebor and fell in the Battle of Five Armies.',
      long: "Heir of Durin's Folk, he lived in exile in the Blue Mountains until he gathered twelve Dwarves, a Wizard and a Hobbit to win back his kingdom. He succeeded, but died in the battle that followed. His name is remembered with respect and some sadness.",
    },
  },
  {
    id: 'dain',
    cat: 'figures',
    tg: 'Dáin II Ironfoot',
    aka: [
      'Dáin',
      'Dain',
      'Dáin Pie de Hierro',
      'Dáin Ironfoot',
      'Rey bajo la Montaña',
      'King under the Mountain',
    ],
    rel: ['erebor', 'durins-folk', 'battle-of-five-armies'],
    es: {
      name: 'Dáin Pie de Hierro',
      short: 'El actual Rey bajo la Montaña, señor de Erebor desde la muerte de Thorin.',
      long: 'Primo de Thorin, llegó con su ejército de las Colinas de Hierro justo a tiempo para la gran batalla. Gobierna con mano firme y prudente, y Erebor prospera bajo su reinado.',
    },
    en: {
      name: 'Dáin Ironfoot',
      short: 'The current King under the Mountain, lord of Erebor since the death of Thorin.',
      long: 'Thorin’s cousin, he came with his army from the Iron Hills just in time for the great battle. He rules with a firm, careful hand, and Erebor prospers under him.',
    },
  },
  {
    id: 'bard',
    cat: 'figures',
    tg: 'Bard',
    aka: ['Bardo', 'Bard', 'Bardo el Arquero', 'Bard the Bowman', 'rey Bardo', 'King Bard'],
    rel: ['dale', 'bardings', 'smaug'],
    es: {
      name: 'Bardo el Arquero',
      short: 'El arquero que mató al dragón Smaug y hoy es rey de Valle.',
      long: 'Era un simple guardia de la Ciudad del Lago cuando su flecha negra derribó al dragón. Con su parte del tesoro reconstruyó Valle, y su pueblo, los Bardianos, lleva su nombre.',
    },
    en: {
      name: 'Bard the Bowman',
      short: 'The archer who slew the dragon Smaug and is now king of Dale.',
      long: 'He was a mere guard of Lake-town when his black arrow brought down the dragon. With his share of the treasure he rebuilt Dale, and his people, the Bardings, bear his name.',
    },
  },
  {
    id: 'smaug',
    cat: 'figures',
    tg: 'Smaug',
    aka: ['Smaug', 'Smaug el Dorado', 'Smaug the Golden'],
    rel: ['dragons', 'erebor', 'dale', 'bard', 'quest-of-erebor'],
    es: {
      name: 'Smaug',
      short:
        'El último gran dragón del norte; ocupó Erebor durante casi dos siglos y murió en 2941.',
      long: 'Era astuto, vanidoso y terrible, y dormía sobre el oro robado a los Enanos. Su muerte cambió el norte: Valle y Erebor renacieron, y el comercio volvió a los caminos. Aún se habla de él en voz baja.',
    },
    en: {
      name: 'Smaug',
      short:
        'The last great dragon of the north; he held Erebor for nearly two centuries and died in 2941.',
      long: 'He was cunning, vain and terrible, and slept on gold stolen from the Dwarves. His death changed the north: Dale and Erebor were reborn and trade returned to the roads. People still speak of him in whispers.',
    },
  },
  {
    id: 'sauron',
    cat: 'figures',
    tg: 'Sauron',
    aka: ['Sauron', 'Señor Oscuro', 'Dark Lord', 'Nigromante', 'Necromancer'],
    rel: ['the-enemy', 'mordor', 'eye-awareness', 'rings-of-power', 'dol-guldur'],
    es: {
      name: 'Sauron',
      short: 'El Señor Oscuro, el gran Enemigo, que ha vuelto a alzarse en Mordor.',
      long: 'Es un ser antiguo y poderoso que ya fue derrotado una vez, hace tres mil años. Durante siglos se ocultó como el Nigromante, hasta que en 2951 se declaró de nuevo en Mordor. La gente prudente evita pronunciar su nombre; prefiere decir "el Enemigo" o "la Sombra".',
      play: 'Cuando en el dado de Proeza sale el Ojo, es su mirada que se acerca a la Compañía.',
    },
    en: {
      name: 'Sauron',
      short: 'The Dark Lord, the great Enemy, who has risen again in Mordor.',
      long: 'He is an ancient, mighty being who was defeated once before, three thousand years ago. For centuries he hid as the Necromancer, until in 2951 he declared himself again in Mordor. Prudent folk avoid his name and say "the Enemy" or "the Shadow" instead.',
      play: 'When the Eye shows on the Feat die, it is his gaze drawing nearer to the Company.',
    },
  },
  {
    id: 'witch-king',
    cat: 'figures',
    tg: 'Witch-king',
    aka: ['Rey Brujo', 'Rey Brujo de Angmar', 'Witch-king', 'Witch-king of Angmar'],
    rel: ['angmar', 'fall-of-arnor', 'barrow-downs'],
    es: {
      name: 'Rey Brujo de Angmar',
      short: 'El temible hechicero que gobernó Angmar y destruyó el Reino del Norte.',
      long: 'Durante siglos lanzó guerra tras guerra contra los Dúnedain, hasta que tomó Fornost. Después fue derrotado y desapareció del norte. Nadie sabe bien qué era ni adónde fue, pero su recuerdo aún hiela las ruinas.',
    },
    en: {
      name: 'Witch-king of Angmar',
      short: 'The dread sorcerer who ruled Angmar and destroyed the North-kingdom.',
      long: 'For centuries he waged war after war on the Dúnedain, until he took Fornost. Then he was defeated and vanished from the north. No one quite knows what he was or where he went, but his memory still chills the ruins.',
    },
  },
  {
    id: 'elendil',
    cat: 'figures',
    tg: 'Elendil',
    aka: ['Elendil', 'Elendil el Alto', 'Elendil the Tall'],
    rel: ['numenor', 'arnor', 'gondor', 'last-alliance', 'isildur'],
    es: {
      name: 'Elendil',
      short: 'El rey fundador de Arnor y Gondor, que llegó por mar tras el hundimiento de Númenor.',
      long: 'Salvó a los fieles de su pueblo cuando Númenor se hundió y fundó los dos grandes reinos de los Dúnedain. Murió luchando contra Sauron en la Última Alianza. Su estrella y su nombre aún son símbolos de esperanza.',
    },
    en: {
      name: 'Elendil',
      short:
        'The founding king of Arnor and Gondor, who came by sea after the Downfall of Númenor.',
      long: 'He saved the faithful of his people when Númenor sank and founded the two great realms of the Dúnedain. He died fighting Sauron in the Last Alliance. His star and his name are still symbols of hope.',
    },
  },
  {
    id: 'isildur',
    cat: 'figures',
    tg: 'Isildur',
    aka: ['Isildur'],
    rel: ['elendil', 'last-alliance', 'one-ring'],
    es: {
      name: 'Isildur',
      short: 'Hijo de Elendil; venció a Sauron en la Última Alianza y murió poco después.',
      long: 'Cortó el Anillo de la mano del Señor Oscuro al final de la guerra, pero no quiso destruirlo. Murió emboscado por Orcos junto al Río Grande y el Anillo se perdió en las aguas. Los Dúnedain del norte descienden de él.',
    },
    en: {
      name: 'Isildur',
      short: 'Son of Elendil; he defeated Sauron in the Last Alliance and died soon after.',
      long: "He cut the Ring from the Dark Lord's hand at the end of the war, but would not destroy it. He died in an Orc ambush by the Great River and the Ring was lost in the waters. The northern Dúnedain descend from him.",
    },
  },
  {
    id: 'durin',
    cat: 'figures',
    tg: 'Durin I',
    aka: ['Durin', 'Durin el Inmortal', 'Durin the Deathless'],
    rel: ['durins-folk', 'moria'],
    es: {
      name: 'Durin',
      short: 'El más antiguo de los padres de los Enanos, fundador de Moria.',
      long: 'Despertó solo en el principio de los tiempos y fundó Khazad-dûm. Los Enanos creen que renace de vez en cuando en sus herederos. Su pueblo lleva su nombre con orgullo.',
    },
    en: {
      name: 'Durin',
      short: 'Eldest of the fathers of the Dwarves, founder of Moria.',
      long: 'He woke alone at the beginning of days and founded Khazad-dûm. Dwarves believe he is reborn from time to time among his heirs. His people bear his name with pride.',
    },
  },
  {
    id: 'gil-galad',
    cat: 'figures',
    tg: 'Gil-galad',
    aka: ['Gil-galad'],
    rel: ['last-alliance', 'elves', 'lindon'],
    es: {
      name: 'Gil-galad',
      short: 'El último gran rey de los Elfos en la Tierra Media, caído en la Última Alianza.',
      long: 'Gobernó Lindon durante la Segunda Edad y se alió con Elendil contra Sauron. Ambos murieron derrotándolo. Los Elfos aún cantan sobre él.',
    },
    en: {
      name: 'Gil-galad',
      short: 'The last great king of the Elves in Middle-earth, fallen in the Last Alliance.',
      long: 'He ruled Lindon during the Second Age and allied with Elendil against Sauron. Both died defeating him. The Elves still sing of him.',
    },
  },
];
