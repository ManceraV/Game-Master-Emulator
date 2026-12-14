import type { TolkienEntryData } from '../types.ts';

/** Historia y conceptos. */
export const HISTORY: readonly TolkienEntryData[] = [
  {
    id: 'third-age',
    cat: 'history',
    tg: 'Third Age',
    aka: ['Tercera Edad', 'Third Age', 'T.E.', 'T.A.'],
    rel: ['second-age', 'shire-reckoning', 'the-shadow-returns'],
    es: {
      name: 'Tercera Edad',
      short: 'La época actual del mundo; vuestras aventuras empiezan en su año 2965.',
      long: 'Empezó con la derrota de Sauron a manos de la Última Alianza, hace casi tres mil años. Ha sido una larga decadencia: reinos caídos, Elfos que se marchan y una Sombra que vuelve. Los sabios sienten que se acerca su final.',
    },
    en: {
      name: 'Third Age',
      short: 'The current age of the world; your adventures begin in its year 2965.',
      long: 'It began with the defeat of Sauron by the Last Alliance, nearly three thousand years ago. It has been a long decline: fallen kingdoms, departing Elves and a Shadow returning. The wise feel its end drawing near.',
    },
  },
  {
    id: 'second-age',
    cat: 'history',
    tg: 'Second Age',
    aka: ['Segunda Edad', 'Second Age'],
    rel: ['numenor', 'rings-of-power', 'last-alliance'],
    es: {
      name: 'Segunda Edad',
      short: 'La edad anterior: la de Númenor, la forja de los Anillos y la Última Alianza.',
      long: 'Fue una época de grandes reinos y grandes errores. Terminó con la caída de Sauron ante Elfos y Hombres unidos. Lo que queda de ella son ruinas, espadas antiguas y canciones.',
    },
    en: {
      name: 'Second Age',
      short: 'The previous age: that of Númenor, the forging of the Rings and the Last Alliance.',
      long: 'It was a time of great realms and great mistakes. It ended with the fall of Sauron before Elves and Men united. What remains of it are ruins, ancient swords and songs.',
    },
  },
  {
    id: 'elder-days',
    cat: 'history',
    tg: 'First Age',
    aka: ['Días Antiguos', 'Elder Days', 'Primera Edad', 'First Age'],
    rel: ['elves', 'valar'],
    es: {
      name: 'Días Antiguos',
      short:
        'Las primeras edades del mundo, cuando los Elfos lucharon contra un enemigo aún mayor que Sauron.',
      long: 'Solo los Elfos más viejos las recuerdan en persona. De aquella época vienen las mejores espadas, las canciones más tristes y algunos de los nombres que aún se pronuncian con reverencia.',
    },
    en: {
      name: 'Elder Days',
      short:
        'The first ages of the world, when the Elves fought an enemy greater even than Sauron.',
      long: 'Only the eldest Elves remember them first-hand. From that time come the finest swords, the saddest songs and some names still spoken with reverence.',
    },
  },
  {
    id: 'numenor',
    cat: 'history',
    tg: 'Númenor',
    aka: ['Númenor', 'Numenor', 'Oesternesse', 'Westernesse'],
    rel: ['dunedain', 'elendil', 'second-age'],
    es: {
      name: 'Númenor',
      short:
        'La gran isla-reino de los Hombres en el mar del Oeste, hundida por su orgullo hace milenios.',
      long: 'Sus reyes fueron los más poderosos de los Hombres, hasta que la soberbia los perdió y la isla se hundió bajo las olas. Los pocos fieles que se salvaron fundaron Arnor y Gondor. Los Dúnedain son sus herederos.',
    },
    en: {
      name: 'Númenor',
      short:
        'The great island-realm of Men in the western sea, drowned for its pride millennia ago.',
      long: 'Its kings were the mightiest of Men, until pride undid them and the island sank beneath the waves. The faithful few who escaped founded Arnor and Gondor. The Dúnedain are their heirs.',
    },
  },
  {
    id: 'last-alliance',
    cat: 'history',
    tg: 'Last Alliance of Elves and Men',
    aka: ['Última Alianza', 'Last Alliance', 'Última Alianza de Elfos y Hombres'],
    rel: ['elendil', 'gil-galad', 'isildur', 'sauron'],
    es: {
      name: 'Última Alianza',
      short: 'La alianza de Elfos y Hombres que derrotó a Sauron al final de la Segunda Edad.',
      long: 'Elendil y Gil-galad marcharon juntos contra Mordor y vencieron tras años de asedio, aunque ambos murieron. Fue la última vez que Elfos y Hombres lucharon unidos a tan gran escala.',
    },
    en: {
      name: 'Last Alliance',
      short: 'The alliance of Elves and Men that defeated Sauron at the end of the Second Age.',
      long: 'Elendil and Gil-galad marched together against Mordor and prevailed after years of siege, though both died. It was the last time Elves and Men fought united on such a scale.',
    },
  },
  {
    id: 'fall-of-arnor',
    cat: 'history',
    tg: 'Arnor',
    aka: ['Caída de Arnor', 'Fall of Arnor', 'Guerras de Angmar', 'Angmar War'],
    rel: ['arnor', 'angmar', 'witch-king', 'fornost'],
    es: {
      name: 'Caída del Reino del Norte',
      short:
        'Las largas guerras contra Angmar que acabaron con el reino de los Dúnedain hace casi mil años.',
      long: 'Primero cayeron Rhudaur y Cardolan; al final, en 1974 de la Tercera Edad, cayó Fornost. Desde entonces no hay rey en el norte, y los Dúnedain que quedan viven como Montaraces.',
    },
    en: {
      name: 'Fall of the North-kingdom',
      short:
        'The long wars against Angmar that ended the realm of the Dúnedain nearly a thousand years ago.',
      long: 'First Rhudaur and Cardolan fell; at last, in the year 1974 of the Third Age, Fornost fell. Since then there has been no king in the north, and the remaining Dúnedain live as Rangers.',
    },
  },
  {
    id: 'fell-winter',
    cat: 'history',
    tg: 'Fell Winter',
    aka: ['Invierno Cruel', 'Fell Winter'],
    rel: ['wargs', 'brandywine', 'the-shire'],
    es: {
      name: 'Invierno Cruel',
      short:
        'El invierno terrible de 2911, cuando el Brandivino se heló y los lobos entraron en la Comarca.',
      long: 'Los mayores aún lo recuerdan con un escalofrío: nieve hasta los tejados, hambre y lobos blancos del norte en las aldeas. Desde entonces, cada invierno duro despierta viejos miedos.',
    },
    en: {
      name: 'Fell Winter',
      short: 'The terrible winter of 2911, when the Brandywine froze and wolves entered the Shire.',
      long: 'The elders still recall it with a shiver: snow up to the roofs, hunger and white wolves of the north in the villages. Ever since, every hard winter wakes old fears.',
    },
  },
  {
    id: 'quest-of-erebor',
    cat: 'history',
    tg: 'Quest of Erebor',
    aka: ['Búsqueda de Erebor', 'Quest of Erebor', 'la aventura de Bilbo', "Bilbo's adventure"],
    rel: ['bilbo', 'thorin', 'smaug', 'erebor', 'gandalf'],
    es: {
      name: 'Búsqueda de Erebor',
      short:
        'La expedición de Thorin, doce Enanos, Gandalf y Bilbo para recuperar la Montaña Solitaria (2941).',
      long: 'Cruzaron Trolls, trasgos, arañas y Elfos del Bosque hasta llegar al dragón. Smaug murió, Erebor volvió a los Enanos y el norte cambió para siempre. En la Comarca se cuenta como un disparate de Bilbo; en el resto del mundo, como una hazaña.',
    },
    en: {
      name: 'Quest of Erebor',
      short:
        'The expedition of Thorin, twelve Dwarves, Gandalf and Bilbo to win back the Lonely Mountain (2941).',
      long: 'They got past Trolls, goblins, spiders and Wood-elves to reach the dragon. Smaug died, Erebor returned to the Dwarves and the north changed forever. In the Shire it is told as Bilbo’s folly; elsewhere, as a great deed.',
    },
  },
  {
    id: 'battle-of-five-armies',
    cat: 'history',
    tg: 'Battle of Five Armies',
    aka: ['Batalla de los Cinco Ejércitos', 'Battle of Five Armies'],
    rel: ['quest-of-erebor', 'thorin', 'dain', 'orcs', 'wargs'],
    es: {
      name: 'Batalla de los Cinco Ejércitos',
      short:
        'La gran batalla de 2941 en la que Elfos, Enanos y Hombres vencieron a Orcos y lobos ante Erebor.',
      long: 'Tras la muerte del dragón, los pueblos libres estuvieron a punto de pelear entre sí por el tesoro, hasta que llegó un ejército de Orcos y Huargos. Unidos, los derrotaron. Desde entonces hubo veinte años de paz y prosperidad.',
    },
    en: {
      name: 'Battle of Five Armies',
      short:
        'The great battle of 2941 in which Elves, Dwarves and Men defeated Orcs and wolves before Erebor.',
      long: 'After the dragon died, the free peoples nearly fought each other over the treasure, until an army of Orcs and Wargs arrived. United, they beat it. Twenty years of peace and plenty followed.',
    },
  },
  {
    id: 'the-shadow-returns',
    cat: 'history',
    tg: 'Sauron',
    aka: ['Regreso de la Sombra', 'Return of the Shadow', 'regreso a Mordor', 'return to Mordor'],
    rel: ['sauron', 'mordor', 'dol-guldur', 'shadow'],
    es: {
      name: 'El regreso de la Sombra',
      short:
        'Desde 2951, el Señor Oscuro gobierna de nuevo Mordor y sus siervos despiertan por todas partes.',
      long: 'Los rumores crecen: Orcos con el símbolo de un Ojo, lobos más audaces, viajeros que no llegan. La mayoría de la gente de Eriador no quiere creerlo. Los sabios y los Montaraces saben que es verdad.',
      play: 'Es el telón de fondo de vuestra campaña: cada aventura retrasa un poco la noche.',
    },
    en: {
      name: 'The Shadow returns',
      short:
        'Since 2951 the Dark Lord rules Mordor again, and his servants are stirring everywhere.',
      long: 'Rumours grow: Orcs bearing the sign of an Eye, bolder wolves, travellers who never arrive. Most folk in Eriador do not want to believe it. The wise and the Rangers know it is true.',
      play: 'It is the backdrop of your campaign: every adventure holds back the night a little.',
    },
  },
  {
    id: 'white-council',
    cat: 'history',
    tg: 'White Council',
    aka: ['Concilio Blanco', 'White Council', 'los Sabios', 'the Wise'],
    rel: ['gandalf', 'saruman', 'elrond', 'dol-guldur'],
    es: {
      name: 'Concilio Blanco',
      short: 'La reunión de los grandes sabios (Magos y señores élficos) contra la Sombra.',
      long: 'Lo preside Saruman y en él están Gandalf, Elrond y otros poderosos. Expulsaron al Nigromante de Dol Guldur en 2941. Se reúne en secreto y sus decisiones rara vez llegan a oídos de la gente común.',
    },
    en: {
      name: 'White Council',
      short: 'The gathering of the great and wise (Wizards and Elf-lords) against the Shadow.',
      long: 'Saruman leads it, and Gandalf, Elrond and other mighty ones sit on it. They drove the Necromancer out of Dol Guldur in 2941. It meets in secret and its decisions seldom reach common ears.',
    },
  },
  {
    id: 'wizards',
    cat: 'history',
    tg: 'Wizards',
    aka: ['Magos', 'Mago', 'Wizards', 'Wizard', 'Istari'],
    rel: ['gandalf', 'saruman', 'radagast', 'white-council'],
    es: {
      name: 'Magos',
      short: 'Unos pocos ancianos misteriosos llegados del Oeste para ayudar contra la Sombra.',
      long: 'Parecen viejos con bastón, pero son mucho más. Hay cinco, aunque en el oeste solo se conoce a tres: Saruman el Blanco, Gandalf el Gris y Radagast el Pardo. No deben dominar a los pueblos, solo aconsejarlos.',
    },
    en: {
      name: 'Wizards',
      short: 'A handful of mysterious old men who came from the West to help against the Shadow.',
      long: 'They look like old men with staffs, but they are far more. There are five, though only three are known in the west: Saruman the White, Gandalf the Grey and Radagast the Brown. They must not rule the peoples, only counsel them.',
    },
  },
  {
    id: 'valar',
    cat: 'history',
    tg: 'Valar',
    aka: ['Valar', 'Poderes', 'Powers'],
    rel: ['undying-lands', 'elder-days'],
    es: {
      name: 'Valar',
      short: 'Los grandes Poderes que dieron forma al mundo y viven en las Tierras Imperecederas.',
      long: 'Los Elfos los veneran y los invocan en sus canciones, sobre todo a Elbereth, la que encendió las estrellas. Para los Hombres son casi dioses lejanos.',
    },
    en: {
      name: 'Valar',
      short: 'The great Powers who shaped the world and dwell in the Undying Lands.',
      long: 'The Elves revere them and call on them in song, above all Elbereth, who kindled the stars. To Men they are almost distant gods.',
    },
  },
  {
    id: 'the-enemy',
    cat: 'history',
    tg: 'Sauron',
    aka: ['el Enemigo', 'Enemigo', 'the Enemy', 'Enemy'],
    rel: ['sauron', 'orcs', 'shadow'],
    es: {
      name: 'El Enemigo',
      short: 'Cómo llaman a Sauron quienes prefieren no pronunciar su nombre.',
      long: 'También se usa para todo lo que le sirve: Orcos, espías, Hombres corrompidos. Cuando alguien en Eriador dice "el Enemigo", baja la voz.',
    },
    en: {
      name: 'The Enemy',
      short: 'What folk call Sauron when they would rather not speak his name.',
      long: 'It is also used for everything that serves him: Orcs, spies, corrupted Men. When someone in Eriador says "the Enemy", they lower their voice.',
    },
  },
  {
    id: 'free-peoples',
    cat: 'history',
    tg: 'Free Peoples',
    aka: ['Pueblos Libres', 'Free Peoples'],
    rel: ['elves', 'dwarves', 'men', 'hobbits', 'the-enemy'],
    es: {
      name: 'Pueblos Libres',
      short: 'Elfos, Enanos, Hombres y Hobbits: los pueblos que no sirven a la Sombra.',
      long: 'A menudo desconfían unos de otros, pero cuando se unen pueden vencer al Enemigo, como en la Última Alianza o ante Erebor. Vuestra Compañía es un pequeño ejemplo de esa unión.',
      play: 'Una Compañía mixta (Hobbit, Enano, Elfo, Hombre) es muy fiel al espíritu del juego.',
    },
    en: {
      name: 'Free Peoples',
      short: 'Elves, Dwarves, Men and Hobbits: the peoples who do not serve the Shadow.',
      long: 'They often distrust each other, but united they can beat the Enemy, as in the Last Alliance or before Erebor. Your Company is a small example of that union.',
      play: 'A mixed Company (Hobbit, Dwarf, Elf, Man) is very true to the spirit of the game.',
    },
  },
  {
    id: 'elf-friend',
    cat: 'history',
    tg: 'Elf-friend',
    aka: ['Amigo de los Elfos', 'Elf-friend'],
    rel: ['elves', 'bilbo'],
    es: {
      name: 'Amigo de los Elfos',
      short: 'Título que los Elfos conceden a los mortales que han demostrado lealtad y valor.',
      long: 'Es un gran honor, pocas veces otorgado. Abre puertas en Rivendel y en Lindon, y a veces trae regalos y consejos. Bilbo es uno de ellos.',
    },
    en: {
      name: 'Elf-friend',
      short: 'A title the Elves grant to mortals who have proven their loyalty and courage.',
      long: 'It is a great honour, seldom given. It opens doors in Rivendell and Lindon, and sometimes brings gifts and counsel. Bilbo is one.',
    },
  },
];
