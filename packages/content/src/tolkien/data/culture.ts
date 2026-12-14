import type { TolkienEntryData } from '../types.ts';

/** Objetos, lenguas y costumbres. */
export const CULTURE: readonly TolkienEntryData[] = [
  {
    id: 'westron',
    cat: 'culture',
    tg: 'Westron',
    aka: ['Oestron', 'Westron', 'Lengua Común', 'Common Speech'],
    rel: ['sindarin', 'khuzdul'],
    es: {
      name: 'Oestron',
      short: 'La Lengua Común que hablan casi todos los pueblos del oeste de la Tierra Media.',
      long: 'Hobbits, Hombres de Bree, Enanos de viaje y Elfos la usan para entenderse. Cada pueblo tiene además su idioma propio, pero con el Oestron uno se hace entender en cualquier posada.',
    },
    en: {
      name: 'Westron',
      short: 'The Common Speech spoken by nearly every people of western Middle-earth.',
      long: 'Hobbits, Bree-folk, travelling Dwarves and Elves use it to understand each other. Each people also has its own language, but with Westron one can be understood at any inn.',
    },
  },
  {
    id: 'sindarin',
    cat: 'culture',
    tg: 'Sindarin',
    aka: ['Sindarin', 'élfico', 'Elvish', 'lengua élfica'],
    rel: ['elves', 'quenya'],
    es: {
      name: 'Sindarin',
      short:
        'La lengua de los Elfos de la Tierra Media, musical y antigua; de ella vienen muchos nombres de lugares.',
      long: 'Rivendel (Imladris), Amon Sûl o Mithlond son nombres en sindarin. Los Dúnedain la aprenden como lengua noble. Oírla en un bosque suele significar que los Elfos andan cerca.',
    },
    en: {
      name: 'Sindarin',
      short:
        'The language of the Elves of Middle-earth, musical and ancient; many place-names come from it.',
      long: 'Imladris, Amon Sûl and Mithlond are Sindarin names. The Dúnedain learn it as a noble tongue. Hearing it in a wood usually means Elves are near.',
    },
  },
  {
    id: 'quenya',
    cat: 'culture',
    tg: 'Quenya',
    aka: ['Quenya', 'Alto élfico', 'High-elven'],
    rel: ['sindarin', 'elves'],
    es: {
      name: 'Quenya',
      short: 'El alto élfico: una lengua antigua y ceremonial, como el latín para los sabios.',
      long: 'Ya casi nadie la habla en la vida diaria, pero aparece en canciones, inscripciones y nombres solemnes. Saber leerla es señal de erudición.',
    },
    en: {
      name: 'Quenya',
      short: 'High-elven: an ancient, ceremonial tongue, like Latin to the learned.',
      long: 'Hardly anyone speaks it day to day, but it appears in songs, inscriptions and solemn names. Being able to read it is a mark of learning.',
    },
  },
  {
    id: 'khuzdul',
    cat: 'culture',
    tg: 'Khuzdul',
    aka: ['Khuzdul', 'lengua de los Enanos', 'Dwarvish'],
    rel: ['dwarves', 'runes'],
    es: {
      name: 'Khuzdul',
      short: 'La lengua secreta de los Enanos, que casi nunca enseñan a extraños.',
      long: 'Los Enanos usan nombres "de fuera" con los demás pueblos y guardan sus nombres verdaderos en khuzdul. Sus gritos de guerra, en cambio, los oye todo el mundo.',
    },
    en: {
      name: 'Khuzdul',
      short: 'The secret language of the Dwarves, which they almost never teach to outsiders.',
      long: 'Dwarves use "outer" names with other peoples and keep their true names in Khuzdul. Their battle-cries, on the other hand, everyone hears.',
    },
  },
  {
    id: 'runes',
    cat: 'culture',
    tg: 'Cirth',
    aka: ['Runas', 'Runes', 'Cirth', 'Tengwar', 'escritura élfica'],
    rel: ['khuzdul', 'sindarin', 'gandalf-rune'],
    es: {
      name: 'Runas y letras',
      short:
        'Las runas angulosas de los Enanos y las letras curvas de los Elfos, que se ven en ruinas y mapas.',
      long: 'Las runas (cirth) se tallan fácilmente en piedra y madera; las letras élficas (tengwar) se escriben con pluma. Descifrar una inscripción antigua puede ser la clave de una aventura.',
    },
    en: {
      name: 'Runes and letters',
      short:
        'The angular runes of the Dwarves and the flowing letters of the Elves, seen on ruins and maps.',
      long: 'Runes (cirth) are easy to carve in stone and wood; Elvish letters (tengwar) are written with a pen. Deciphering an old inscription can be the key to an adventure.',
    },
  },
  {
    id: 'mithril',
    cat: 'culture',
    tg: 'Mithril',
    aka: ['Mithril', 'plata de Moria', 'Moria-silver', 'plata auténtica', 'truesilver'],
    rel: ['moria', 'dwarves'],
    es: {
      name: 'Mithril',
      short: 'La plata de Moria: un metal ligero como una pluma y más duro que el acero.',
      long: 'Solo se encontraba en las minas de Moria y vale más que el oro. Una cota de malla de mithril es un tesoro de reyes. Los Enanos hablan de él con nostalgia.',
    },
    en: {
      name: 'Mithril',
      short: 'Moria-silver: a metal light as a feather and harder than steel.',
      long: 'It was found only in the mines of Moria and is worth more than gold. A mithril mail-shirt is a treasure for kings. Dwarves speak of it with longing.',
    },
  },
  {
    id: 'pipe-weed',
    cat: 'culture',
    tg: 'Pipe-weed',
    aka: ['Hierba para pipa', 'Pipe-weed', 'tabaco', 'Hoja del Valle Largo', 'Longbottom Leaf'],
    rel: ['hobbits', 'bree'],
    es: {
      name: 'Hierba para pipa',
      short: 'Una hierba que los Hobbits fuman en pipa; dicen que la costumbre empezó en Bree.',
      long: 'Para un Hobbit, una pipa tras la comida es uno de los grandes placeres de la vida. Las mejores hojas se cultivan en la Cuaderna del Sur. Los Enanos y algunos Magos también la aprecian.',
    },
    en: {
      name: 'Pipe-weed',
      short: 'A herb that Hobbits smoke in pipes; the habit is said to have begun in Bree.',
      long: 'For a Hobbit, a pipe after a meal is one of life’s great pleasures. The finest leaf is grown in the Southfarthing. Dwarves and some Wizards enjoy it too.',
    },
  },
  {
    id: 'lembas',
    cat: 'culture',
    tg: 'Lembas',
    aka: ['Lembas', 'pan del camino', 'waybread'],
    rel: ['elves'],
    es: {
      name: 'Lembas',
      short: 'El pan del camino de los Elfos: un bocado sostiene a un viajero todo un día.',
      long: 'Los Elfos lo dan rara vez a otros pueblos, y es un honor recibirlo. Se conserva fresco durante días envuelto en hojas.',
    },
    en: {
      name: 'Lembas',
      short: 'The waybread of the Elves: one bite sustains a traveller for a whole day.',
      long: 'The Elves seldom give it to other peoples, and receiving it is an honour. It keeps fresh for days wrapped in leaves.',
    },
  },
  {
    id: 'mathom',
    cat: 'culture',
    tg: 'Mathom',
    aka: ['Mathom', 'Mathoms', 'Casa de los Mathoms', 'Mathom-house'],
    rel: ['hobbits', 'michel-delving'],
    es: {
      name: 'Mathom',
      short: 'Para un Hobbit, cualquier objeto que no sirve para nada pero que no se puede tirar.',
      long: 'Los Hobbits regalan en sus cumpleaños, y muchos regalos son mathoms que van pasando de casa en casa. Los más curiosos acaban en la Casa de los Mathoms de Cavada Grande.',
    },
    en: {
      name: 'Mathom',
      short: 'To a Hobbit, any object that is no use at all but cannot be thrown away.',
      long: 'Hobbits give presents on their own birthdays, and many gifts are mathoms passed from house to house. The oddest end up in the Mathom-house at Michel Delving.',
    },
  },
  {
    id: 'smials',
    cat: 'culture',
    tg: 'Hobbit-hole',
    aka: ['Agujero hobbit', 'Agujeros hobbit', 'Hobbit-hole', 'Hobbit-holes', 'Smial', 'Smials'],
    rel: ['hobbits', 'bag-end', 'tuckborough'],
    es: {
      name: 'Agujeros hobbit',
      short:
        'Las casas excavadas en las colinas donde viven los Hobbits, cálidas y llenas de despensas.',
      long: 'No son húmedos ni sucios: tienen paneles de madera, chimeneas, alfombras y ventanas redondas. Los más grandes, llamados smials, son madrigueras de familias enteras.',
    },
    en: {
      name: 'Hobbit-holes',
      short: 'The homes Hobbits dig into hillsides, warm and full of pantries.',
      long: 'They are neither damp nor dirty: they have wood panelling, fireplaces, rugs and round windows. The largest, called smials, house entire families.',
    },
  },
  {
    id: 'shire-reckoning',
    cat: 'culture',
    tg: 'Shire Reckoning',
    aka: ['Cómputo de la Comarca', 'Shire Reckoning', 'Shire-reckoning'],
    rel: ['the-shire', 'third-age', 'yule'],
    es: {
      name: 'Cómputo de la Comarca',
      short: 'El calendario de los Hobbits, que cuenta los años desde la fundación de la Comarca.',
      long: 'El año 2965 de la Tercera Edad es, para los Hobbits, el 1365. Tienen meses propios y días de fiesta como Yule y Lithe, que celebran con banquetes.',
    },
    en: {
      name: 'Shire Reckoning',
      short: 'The Hobbit calendar, counting years from the founding of the Shire.',
      long: 'The year 2965 of the Third Age is, to Hobbits, 1365. They have their own months and holidays such as Yule and Lithe, celebrated with feasts.',
    },
  },
  {
    id: 'thain',
    cat: 'culture',
    tg: 'Thain',
    aka: ['Thain', 'Thain de la Comarca'],
    rel: ['the-shire', 'tuckborough', 'bounders'],
    es: {
      name: 'Thain',
      short: 'El jefe tradicional de la Comarca, cargo que ocupa siempre el cabeza de los Tuk.',
      long: 'En tiempos de paz es casi un título honorífico, pero en caso de peligro el Thain convoca a la milicia hobbit. Junto con el Alcalde de Cavada Grande, es lo más parecido a un gobierno que tiene la Comarca.',
    },
    en: {
      name: 'Thain',
      short: 'The traditional head of the Shire, an office always held by the head of the Tooks.',
      long: 'In peaceful times it is almost an honorary title, but in danger the Thain musters the hobbit militia. Together with the Mayor of Michel Delving, it is the closest thing the Shire has to a government.',
    },
  },
  {
    id: 'bounders',
    cat: 'culture',
    tg: 'Bounders',
    aka: ['Fronteros', 'Bounders', 'Oficiales de la Comarca', 'Shirriffs'],
    rel: ['the-shire', 'thain'],
    es: {
      name: 'Fronteros',
      short:
        'Los Hobbits que vigilan las fronteras de la Comarca y alejan a los forasteros molestos.',
      long: 'Son pocos y su tarea suele ser espantar animales o curiosos. Últimamente tienen más trabajo del que les gustaría. Dentro, los Oficiales se ocupan de los asuntos de vecinos.',
    },
    en: {
      name: 'Bounders',
      short: 'The Hobbits who patrol the Shire’s borders and turn away troublesome outsiders.',
      long: 'They are few, and their task is usually to shoo away beasts or busybodies. Lately they have more work than they would like. Inside the Shire, the Shirriffs handle neighbourly matters.',
    },
  },
  {
    id: 'yule',
    cat: 'culture',
    tg: 'Yule',
    aka: ['Yule'],
    rel: ['fellowship-phase', 'shire-reckoning'],
    es: {
      name: 'Yule',
      short:
        'La fiesta del pleno invierno, cuando termina el año y todos se reúnen junto al fuego.',
      long: 'Hobbits, Hombres de Bree y otros pueblos la celebran con banquetes y regalos. Es tiempo de volver a casa y contar lo vivido.',
      play: 'En el juego, la Fase de Comunidad de invierno es un Yule: el momento de crecer y sanar.',
    },
    en: {
      name: 'Yule',
      short: 'The midwinter feast, when the year ends and everyone gathers by the fire.',
      long: 'Hobbits, Bree-folk and other peoples celebrate it with feasts and gifts. It is a time to go home and tell what was lived.',
      play: 'In the game, the winter Fellowship phase is Yule: the time to grow and heal.',
    },
  },
  {
    id: 'ponies',
    cat: 'culture',
    tg: 'Ponies',
    aka: ['Poni', 'Ponis', 'Pony', 'Ponies', 'Poney'],
    rel: ['hobbits', 'journey'],
    es: {
      name: 'Ponis',
      short: 'Los animales de carga y montura de Hobbits y Enanos, pacientes y fiables.',
      long: 'Un buen poni lleva tu equipaje y te ahorra cansancio en un viaje largo. Perderlo en el camino es un pequeño desastre, y no solo por el equipaje.',
    },
    en: {
      name: 'Ponies',
      short: 'The pack and riding beasts of Hobbits and Dwarves, patient and reliable.',
      long: 'A good pony carries your gear and spares you weariness on a long journey. Losing one on the road is a small disaster, and not only for the luggage.',
    },
  },
  {
    id: 'rings-of-power',
    cat: 'culture',
    tg: 'Rings of Power',
    aka: ['Anillos de Poder', 'Grandes Anillos', 'Rings of Power', 'Great Rings'],
    rel: ['one-ring', 'sauron', 'white-council'],
    es: {
      name: 'Anillos de Poder',
      short:
        'Anillos mágicos forjados en la Segunda Edad que dieron gran poder a Elfos, Enanos y Hombres.',
      long: 'Los forjaron herreros élficos con ayuda de un desconocido que resultó ser Sauron. Muchos se perdieron o fueron destruidos, y su historia es un asunto que preocupa a los sabios. Para la gente común, son leyenda.',
    },
    en: {
      name: 'Rings of Power',
      short:
        'Magic rings forged in the Second Age that gave great power to Elves, Dwarves and Men.',
      long: 'Elven-smiths forged them with the help of a stranger who turned out to be Sauron. Many were lost or destroyed, and their story is a matter that troubles the wise. To common folk they are legend.',
    },
  },
  {
    id: 'one-ring',
    cat: 'culture',
    tg: 'One Ring',
    aka: [
      'Anillo Único',
      'El Anillo Único',
      'One Ring',
      'The One Ring',
      'Anillo Soberano',
      'Ruling Ring',
    ],
    rel: ['rings-of-power', 'sauron', 'isildur'],
    es: {
      name: 'El Anillo Único',
      short:
        'El anillo que Sauron forjó para dominar a todos los demás; se perdió hace miles de años.',
      long: 'En él puso gran parte de su poder. Isildur se lo arrebató en la Última Alianza y después se perdió en un río. Los sabios creen que nunca volverá a aparecer… o eso esperan.',
      play: 'Da nombre al juego, pero no es algo que la Compañía vaya a buscar.',
    },
    en: {
      name: 'The One Ring',
      short: 'The ring Sauron forged to rule all the others; it was lost thousands of years ago.',
      long: 'He poured much of his power into it. Isildur took it from him in the Last Alliance and later it was lost in a river. The wise believe it will never be seen again… or so they hope.',
      play: 'It gives the game its name, but it is not something the Company will go looking for.',
    },
  },
];
