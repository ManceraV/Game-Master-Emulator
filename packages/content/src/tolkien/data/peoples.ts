import type { TolkienEntryData } from '../types.ts';

/** Pueblos y culturas. */
export const PEOPLES: readonly TolkienEntryData[] = [
  {
    id: 'hobbits',
    cat: 'peoples',
    tg: 'Hobbits',
    aka: ['Hobbit', 'Hobbits de la Comarca', 'Hobbits of the Shire', 'Medianos', 'Halflings'],
    rel: ['the-shire', 'smials', 'pipe-weed', 'bilbo'],
    es: {
      name: 'Hobbits',
      short:
        'Gente pequeña, de pies peludos y gran apetito, que adora la vida tranquila de la Comarca.',
      long: 'Miden la mitad que un Hombre, andan descalzos y viven en agujeros cómodos excavados en las colinas. Les gustan la comida (seis veces al día si se puede), los regalos y las fiestas, y desconfían de lo extraño. Casi nadie fuera de Eriador sabe que existen, pero son más duros de lo que parecen.',
      play: 'Un héroe hobbit es valiente sin saberlo: los rescata su sentido común y su apego a casa.',
    },
    en: {
      name: 'Hobbits',
      short: 'Small, hairy-footed folk with big appetites who love the quiet life of the Shire.',
      long: 'They stand half the height of Men, go barefoot and live in snug holes dug into the hills. They love food (six meals a day if possible), gifts and parties, and are wary of anything strange. Hardly anyone outside Eriador knows they exist, but they are tougher than they look.',
      play: 'A hobbit hero is brave without knowing it: common sense and love of home pull them through.',
    },
  },
  {
    id: 'dwarves',
    cat: 'peoples',
    tg: 'Dwarves',
    aka: ['Enano', 'Dwarf', 'Naugrim', 'Khazâd'],
    rel: ['durins-folk', 'erebor', 'blue-mountains', 'khuzdul', 'mithril'],
    es: {
      name: 'Enanos',
      short:
        'Pueblo bajo, barbudo y tenaz de mineros y herreros, orgulloso y de memoria muy larga.',
      long: 'Los Enanos trabajan la piedra y el metal mejor que nadie y guardan sus secretos con celo, incluida su propia lengua. Viven siglos, no olvidan una ofensa ni un favor y aman el oro y las obras bellas. Muchos de sus antiguos reinos cayeron ante dragones y Orcos.',
      play: 'Verás Enanos por el Camino del Este, cargados de mercancías entre las Montañas Azules y el este.',
    },
    en: {
      name: 'Dwarves',
      short: 'A short, bearded, stubborn people of miners and smiths, proud and slow to forget.',
      long: 'Dwarves work stone and metal better than anyone and guard their secrets closely, their own language included. They live for centuries, never forget a wrong or a favour, and love gold and beautiful work. Many of their ancient kingdoms fell to dragons and Orcs.',
      play: 'You will meet Dwarves on the East Road, laden with wares between the Blue Mountains and the east.',
    },
  },
  {
    id: 'durins-folk',
    cat: 'peoples',
    tg: "Durin's Folk",
    aka: ['Enanos del Pueblo de Durin', "Dwarves of Durin's Folk", 'Pueblo de Durin', 'Longbeards'],
    rel: ['dwarves', 'durin', 'erebor', 'moria', 'thorin', 'balin'],
    es: {
      name: 'Pueblo de Durin',
      short: 'La casa más noble de los Enanos, la de los reyes de Erebor y de la antigua Moria.',
      long: 'Descienden de Durin, el más antiguo de los padres de los Enanos. Perdieron Moria hace mucho y vagaron siglos sin hogar, hasta que la muerte del dragón Smaug les devolvió la Montaña Solitaria. Hoy son ricos otra vez, pero no olvidan sus salones perdidos.',
      play: 'Es la cultura jugable de Enanos: orgullo, oficio y una cuenta pendiente con los Orcos.',
    },
    en: {
      name: "Durin's Folk",
      short: 'The noblest house of the Dwarves, kin of the kings of Erebor and of ancient Moria.',
      long: 'They descend from Durin, eldest of the fathers of the Dwarves. They lost Moria long ago and wandered homeless for centuries, until the death of the dragon Smaug gave them back the Lonely Mountain. They are rich again, but they do not forget their lost halls.',
      play: 'The playable Dwarf culture: pride, craft and an old score to settle with the Orcs.',
    },
  },
  {
    id: 'elves',
    cat: 'peoples',
    tg: 'Elves',
    aka: ['Elfo', 'Elf', 'Eldar', 'Primeros Nacidos', 'Firstborn'],
    rel: ['elves-of-lindon', 'rivendell', 'sindarin', 'undying-lands', 'elrond'],
    es: {
      name: 'Elfos',
      short:
        'Los Primeros Nacidos: inmortales, sabios y melancólicos, que poco a poco se marchan al Oeste.',
      long: 'Fueron el primer pueblo en despertar en el mundo y no envejecen ni enferman, aunque pueden morir en batalla o de pena. Aman las estrellas, el canto y los bosques, y recuerdan edades que para los Hombres son leyenda. Su tiempo en la Tierra Media se acaba y muchos zarpan hacia el Oeste.',
      play: 'Para un Elfo, cada ruina de Eriador es un recuerdo personal, no una historia.',
    },
    en: {
      name: 'Elves',
      short: 'The Firstborn: immortal, wise and wistful, slowly departing into the West.',
      long: 'They were the first people to awaken in the world and they neither age nor sicken, though they can die in battle or of grief. They love the stars, song and woods, and remember ages that are legend to Men. Their time in Middle-earth is ending and many sail into the West.',
      play: 'To an Elf, every ruin in Eriador is a personal memory, not a story.',
    },
  },
  {
    id: 'elves-of-lindon',
    cat: 'peoples',
    tg: 'Lindon',
    aka: ['Elfos de Lindon', 'Elves of Lindon'],
    rel: ['elves', 'lindon', 'grey-havens', 'cirdan'],
    es: {
      name: 'Elfos de Lindon',
      short: 'Los Elfos que aún viven junto al mar, en las tierras al oeste de la Comarca.',
      long: 'Habitan Lindon y los Puertos Grises, desde donde parten los barcos hacia el Oeste. Algunos todavía recorren Eriador en primavera y otoño, visitando lugares que conocieron hace miles de años. Vigilan en silencio lo que ocurre al este de sus fronteras.',
      play: 'Es la cultura jugable de Elfos: memoria antigua y un corazón dividido entre quedarse o partir.',
    },
    en: {
      name: 'Elves of Lindon',
      short: 'The Elves who still dwell by the sea, in the lands west of the Shire.',
      long: 'They live in Lindon and the Grey Havens, where ships depart into the West. Some still walk Eriador in spring and autumn, visiting places they knew thousands of years ago. They quietly watch what happens east of their borders.',
      play: 'The playable Elf culture: ancient memory and a heart torn between staying and leaving.',
    },
  },
  {
    id: 'men',
    cat: 'peoples',
    tg: 'Men',
    aka: ['Hombre', 'Man', 'Humanos', 'Segundos Nacidos', 'Secondborn'],
    rel: ['dunedain', 'northmen', 'men-of-bree', 'bardings'],
    noLink: true,
    es: {
      name: 'Hombres',
      short:
        'Los Segundos Nacidos: mortales, numerosos y cambiantes, capaces de lo mejor y de lo peor.',
      long: 'Así llaman en la Tierra Media a los humanos. Viven poco comparados con Elfos y Enanos, pero son muchos y su ambición mueve el mundo. Entre ellos hay reinos grandes como Gondor, aldeas libres como Bree y tribus que sirven a la Sombra.',
    },
    en: {
      name: 'Men',
      short: 'The Secondborn: mortal, numerous and changeable, capable of the best and the worst.',
      long: 'That is what Middle-earth calls humans. Their lives are short next to Elves and Dwarves, but they are many and their ambition moves the world. Among them are great realms like Gondor, free villages like Bree and tribes that serve the Shadow.',
    },
  },
  {
    id: 'northmen',
    cat: 'peoples',
    tg: 'Northmen',
    aka: ['Hombres del Norte', 'Northmen'],
    rel: ['bardings', 'dale', 'men'],
    es: {
      name: 'Hombres del Norte',
      short: 'Pueblos libres y recios del norte y el este, como los de Valle y los Bosques.',
      long: 'Son parientes lejanos de los Dúnedain, gente de granjas, ríos y caballos al este de las Montañas Nubladas. Valoran la palabra dada, la hospitalidad y el valor en la batalla. Los Bardianos de Valle son la rama más próspera en estos días.',
    },
    en: {
      name: 'Northmen',
      short: 'Free, hardy peoples of the north and east, such as the folk of Dale and the woods.',
      long: 'Distant kin of the Dúnedain, they are farmers, river-folk and horsemen east of the Misty Mountains. They prize a given word, hospitality and courage in battle. The Bardings of Dale are their most prosperous branch these days.',
    },
  },
  {
    id: 'bardings',
    cat: 'peoples',
    tg: 'Bardings',
    aka: ['Bardianos', 'Bardings', 'Hombres de Valle', 'Men of Dale'],
    rel: ['dale', 'bard', 'smaug', 'northmen', 'erebor'],
    es: {
      name: 'Bardianos',
      short: 'Los Hombres de Valle, la ciudad renacida a los pies de la Montaña Solitaria.',
      long: 'Toman su nombre de Bardo el Arquero, que mató al dragón Smaug y refundó Valle. Comercian con Enanos y Elfos, visten bien y viajan lejos con sus mercancías. Son orgullosos, valientes y algo impacientes con la gente que vive encerrada en sus costumbres.',
      play: 'Es la cultura jugable de los Hombres de Valle: un viajero lejos de casa, con dinero y coraje.',
    },
    en: {
      name: 'Bardings',
      short: 'The Men of Dale, the city reborn at the feet of the Lonely Mountain.',
      long: 'They are named after Bard the Bowman, who slew the dragon Smaug and refounded Dale. They trade with Dwarves and Elves, dress well and travel far with their wares. They are proud, brave and a little impatient with folk who live wrapped in their customs.',
      play: 'The playable culture of the Men of Dale: a traveller far from home, with coin and courage.',
    },
  },
  {
    id: 'men-of-bree',
    cat: 'peoples',
    tg: 'Bree-landers',
    aka: ['Hombres de Bree', 'Men of Bree', 'Bree-landers', 'Breeños'],
    rel: ['bree', 'bree-land', 'prancing-pony', 'east-road'],
    es: {
      name: 'Hombres de Bree',
      short: 'Aldeanos alegres e independientes que viven donde se cruzan los viejos caminos.',
      long: 'Son gente sencilla, de pelo castaño y buen humor, que convive desde siempre con hobbits en las cuatro aldeas de las tierras de Bree. Por su posada pasan viajeros de todas partes, así que saben de todo un poco y se fían de poco. Se consideran el centro del mundo conocido.',
      play: 'Es la cultura jugable de Bree: un héroe que conoce el camino, los rumores y a todo el mundo.',
    },
    en: {
      name: 'Men of Bree',
      short: 'Cheerful, independent villagers living where the old roads meet.',
      long: 'They are plain folk, brown-haired and good-humoured, who have always shared the four villages of the Bree-land with hobbits. Travellers from everywhere pass through their inn, so they know a little of everything and trust little. They see themselves as the centre of the known world.',
      play: 'The playable culture of Bree: a hero who knows the road, the rumours and everyone around.',
    },
  },
  {
    id: 'dunedain',
    cat: 'peoples',
    tg: 'Dúnedain',
    aka: ['Dúnadan', 'Dunedain', 'Hombres del Oeste', 'Men of the West'],
    rel: ['rangers-of-the-north', 'numenor', 'arnor', 'gilraen'],
    es: {
      name: 'Dúnedain',
      short: 'Los Hombres del Oeste: descendientes de Númenor, longevos, altos y de mirada grave.',
      long: 'Sus antepasados vinieron por mar de la isla de Númenor y fundaron los reinos de Arnor y Gondor. En el norte, su reino cayó hace mil años y quedan pocos, dispersos y discretos. Viven más que otros Hombres y guardan saberes antiguos.',
    },
    en: {
      name: 'Dúnedain',
      short: 'The Men of the West: heirs of Númenor, long-lived, tall and grave of glance.',
      long: 'Their forefathers came over the sea from the isle of Númenor and founded the realms of Arnor and Gondor. In the north their kingdom fell a thousand years ago, and few remain, scattered and discreet. They live longer than other Men and keep ancient lore.',
    },
  },
  {
    id: 'rangers-of-the-north',
    cat: 'peoples',
    tg: 'Rangers of the North',
    aka: ['Montaraces del Norte', 'Montaraces', 'Montaraz', 'Rangers', 'Ranger'],
    rel: ['dunedain', 'arnor', 'gilraen', 'eriador'],
    es: {
      name: 'Montaraces del Norte',
      short: 'Los últimos Dúnedain del norte, que vigilan Eriador en secreto contra la Sombra.',
      long: 'Recorren los caminos solitarios vestidos de verde y gris, y la gente de Bree los mira con recelo sin saber de qué la protegen. Cazan Orcos, Trolls y cosas peores antes de que lleguen a las aldeas. No piden agradecimiento y rara vez dicen su nombre.',
      play: 'Es la cultura jugable de Montaraces: un guardián incomprendido con una tarea que no acaba.',
    },
    en: {
      name: 'Rangers of the North',
      short: 'The last Dúnedain of the north, secretly guarding Eriador against the Shadow.',
      long: 'They walk the lonely roads clad in green and grey, and the folk of Bree eye them warily without knowing what they are being protected from. They hunt Orcs, Trolls and worse before they reach the villages. They ask for no thanks and seldom give their names.',
      play: 'The playable Ranger culture: a misunderstood guardian with a task that never ends.',
    },
  },
  {
    id: 'hill-men',
    cat: 'peoples',
    tg: 'Hillmen',
    aka: ['Hombres de las Colinas', 'Hillmen', 'Hill-men', 'Hombres malvados', 'Evil Men'],
    rel: ['angmar', 'ettenmoors', 'witch-king'],
    es: {
      name: 'Hombres de las Colinas',
      short:
        'Clanes salvajes de las tierras altas del este de Eriador, antiguos aliados de Angmar.',
      long: 'Viven en los valles agrestes cerca de las Landas de Etten y guardan rencor a los Dúnedain desde las viejas guerras. Algunos sirven de nuevo a amos oscuros como bandidos o espías. No todos son malvados, pero pocos viajeros se fían de ellos.',
    },
    en: {
      name: 'Hill-men',
      short: 'Wild clans of the eastern highlands of Eriador, old allies of Angmar.',
      long: 'They dwell in the rugged valleys near the Ettenmoors and have borne a grudge against the Dúnedain since the old wars. Some serve dark masters again as brigands or spies. Not all are wicked, but few travellers trust them.',
    },
  },
];
