import type { TolkienEntryData } from '../types.ts';

/**
 * Términos del juego (The One Ring 2e + Strider Mode) explicados con el mundo de fondo. No se
 * enlazan solos en los textos (`noLink`): son palabras de reglas, no nombres del mundo.
 */
export const GAME: readonly TolkienEntryData[] = [
  {
    id: 'hope',
    cat: 'game',
    noLink: true,
    aka: ['Esperanza', 'Hope'],
    rel: ['shadow', 'fellowship'],
    es: {
      name: 'Esperanza',
      short:
        'La reserva de ánimo de tu héroe: gástala para sumar un dado de Éxito en el momento clave.',
      long: 'En la Tierra Media la esperanza es una fuerza real: lo que permite seguir adelante cuando todo se oscurece. Se recupera descansando y con la Comunidad de la Compañía. Si tu Sombra la iguala, tu héroe queda Abatido.',
    },
    en: {
      name: 'Hope',
      short: "Your hero's reserve of spirit: spend it to add a Success die at the key moment.",
      long: 'In Middle-earth hope is a real force: what lets you go on when everything darkens. It is regained by resting and through the Company’s Fellowship. If your Shadow equals it, your hero becomes Miserable.',
    },
  },
  {
    id: 'shadow',
    cat: 'game',
    noLink: true,
    aka: ['Sombra', 'Shadow', 'la Sombra', 'the Shadow', 'Cicatrices de Sombra', 'Shadow Scars'],
    rel: ['hope', 'sauron', 'the-shadow-returns'],
    es: {
      name: 'Sombra',
      short: 'El miedo, la codicia y la desesperación que se acumulan en tu héroe.',
      long: 'Es también el nombre del mal que crece en el mundo. Tu héroe gana puntos de Sombra al ver horrores, tocar tesoros malditos o sufrir hechicería. Si crece demasiado, cae en la locura; parte de ella se queda para siempre como Cicatrices.',
    },
    en: {
      name: 'Shadow',
      short: 'The fear, greed and despair that build up in your hero.',
      long: 'It is also the name of the evil growing in the world. Your hero gains Shadow points from witnessing horrors, touching cursed treasure or suffering sorcery. If it grows too much, they break; part of it stays forever as Scars.',
    },
  },
  {
    id: 'eye-awareness',
    cat: 'game',
    tg: 'Eye of Sauron',
    noLink: true,
    aka: ['Conciencia del Ojo', 'Eye Awareness', 'Ojo', 'Eye', 'Ojo de Sauron', 'Eye of Sauron'],
    rel: ['hunt', 'sauron', 'feat-die'],
    es: {
      name: 'Conciencia del Ojo',
      short: 'Cuánto se fija el Enemigo en la Compañía; sube con cada Ojo que sale en el dado.',
      long: 'El Ojo es el símbolo de Sauron, que todo lo vigila. Cuanto más llaman la atención (con magia, con hazañas ruidosas, en tierras oscuras), más los busca. Si llega al umbral de Caza, la Sombra los encuentra.',
    },
    en: {
      name: 'Eye Awareness',
      short: 'How closely the Enemy is watching the Company; it rises with every Eye rolled.',
      long: 'The Eye is the sign of Sauron, who watches everything. The more attention you draw (with magic, loud deeds, in dark lands), the more he seeks you. If it reaches the Hunt threshold, the Shadow finds you.',
    },
  },
  {
    id: 'hunt',
    cat: 'game',
    tg: 'Eye of Sauron',
    noLink: true,
    aka: ['Caza', 'Umbral de Caza', 'Hunt', 'Hunt threshold', 'Revelación', 'Revelation'],
    rel: ['eye-awareness'],
    es: {
      name: 'Caza y Revelación',
      short:
        'Cuando el Ojo alcanza el umbral de Caza, ocurre una Revelación: algo malo los ha encontrado.',
      long: 'Una Revelación es un giro de la historia: una traición, una emboscada, una debilidad que sale a la luz. Después, la Conciencia del Ojo baja y la partida sigue. El umbral depende de lo peligrosa que sea la región.',
    },
    en: {
      name: 'Hunt and Revelation',
      short:
        'When the Eye reaches the Hunt threshold, a Revelation happens: something evil has found you.',
      long: 'A Revelation is a twist: a betrayal, an ambush, a weakness brought to light. Afterwards Eye Awareness drops and play goes on. The threshold depends on how dangerous the region is.',
    },
  },
  {
    id: 'feat-die',
    cat: 'game',
    tg: 'Eye of Sauron',
    noLink: true,
    aka: ['Dado de Proeza', 'Feat die', 'dado de 12'],
    rel: ['gandalf-rune', 'eye-awareness', 'success-dice'],
    es: {
      name: 'Dado de Proeza',
      short:
        'El dado de 12 caras de cada tirada; en vez del 11 y el 12 tiene el Ojo y la runa de Gandalf.',
      long: 'La runa es un éxito automático; el Ojo vale cero y acerca la mirada del Enemigo. Se suma a los dados de Éxito para alcanzar el número objetivo (NO).',
    },
    en: {
      name: 'Feat die',
      short:
        'The twelve-sided die of every roll; instead of 11 and 12 it shows the Eye and the Gandalf rune.',
      long: "The rune is an automatic success; the Eye counts as zero and draws the Enemy's gaze closer. It is added to the Success dice to reach the Target Number (TN).",
    },
  },
  {
    id: 'gandalf-rune',
    cat: 'game',
    noLink: true,
    aka: ['Runa de Gandalf', 'Gandalf rune', 'Runa', 'Rune'],
    rel: ['feat-die', 'gandalf'],
    es: {
      name: 'Runa de Gandalf',
      short: 'La cara de la suerte del dado de Proeza: la tirada sale bien pase lo que pase.',
      long: 'Es la marca que Gandalf deja en sus cosas, la G de sus fuegos artificiales. En el juego representa la ayuda inesperada del destino.',
    },
    en: {
      name: 'Gandalf rune',
      short: 'The lucky face of the Feat die: the roll succeeds no matter what.',
      long: 'It is the mark Gandalf puts on his things, the G on his fireworks. In the game it stands for fate’s unexpected help.',
    },
  },
  {
    id: 'success-dice',
    cat: 'game',
    noLink: true,
    aka: ['Dados de Éxito', 'Success dice', 'icono', 'icon'],
    rel: ['feat-die', 'hope'],
    es: {
      name: 'Dados de Éxito',
      short:
        'Los dados de 6 caras que tiras según tu nivel de habilidad; cada 6 es un icono que mejora el resultado.',
      long: 'Cuanto más sabe tu héroe de algo, más dados tira. Si está Agotado, los 1, 2 y 3 no cuentan. Gastar Esperanza añade uno más.',
    },
    en: {
      name: 'Success dice',
      short:
        'The six-sided dice you roll for your skill rank; each 6 is an icon that improves the result.',
      long: 'The more your hero knows about something, the more dice they roll. When Weary, 1s, 2s and 3s count for nothing. Spending Hope adds one more.',
    },
  },
  {
    id: 'endurance',
    cat: 'game',
    noLink: true,
    aka: ['Aguante', 'Endurance', 'Agotado', 'Weary', 'Fatiga', 'Fatigue'],
    rel: ['journey', 'hope'],
    es: {
      name: 'Aguante y Fatiga',
      short:
        'El Aguante es la resistencia física de tu héroe; la Fatiga es el cansancio acumulado del viaje.',
      long: 'Los golpes y las penurias bajan el Aguante. Si baja hasta tu Carga más la Fatiga, quedas Agotado y rindes peor. Descansar en un Refugio lo arregla.',
    },
    en: {
      name: 'Endurance and Fatigue',
      short: "Endurance is your hero's physical stamina; Fatigue is the weariness of the road.",
      long: 'Blows and hardship lower Endurance. If it drops to your Load plus Fatigue, you become Weary and perform worse. Resting in a Safe Haven fixes it.',
    },
  },
  {
    id: 'valour-wisdom',
    cat: 'game',
    noLink: true,
    aka: ['Valor', 'Valour', 'Sabiduría', 'Wisdom'],
    rel: ['shadow', 'hope'],
    es: {
      name: 'Valor y Sabiduría',
      short:
        'Dos virtudes del héroe: el Valor resiste el miedo y la Sabiduría resiste la codicia y la hechicería.',
      long: 'Crecen con la experiencia y dan acceso a Recompensas y Virtudes. Elegir subir una u otra dice mucho de quién es tu héroe.',
    },
    en: {
      name: 'Valour and Wisdom',
      short: "Two of the hero's virtues: Valour resists fear, Wisdom resists greed and sorcery.",
      long: 'They grow with experience and grant Rewards and Virtues. Choosing which to raise says a lot about who your hero is.',
    },
  },
  {
    id: 'company',
    cat: 'game',
    noLink: true,
    aka: ['Compañía', 'Company'],
    rel: ['fellowship', 'patron', 'safe-haven', 'free-peoples'],
    es: {
      name: 'Compañía',
      short: 'Vuestro grupo de héroes: viajáis, lucháis y descansáis juntos.',
      long: 'En la Tierra Media nadie sobrevive mucho tiempo solo en lo salvaje. La Compañía comparte un Patrón, un Refugio y una reserva de Comunidad para animarse cuando falta Esperanza.',
    },
    en: {
      name: 'Company',
      short: 'Your group of heroes: you travel, fight and rest together.',
      long: 'In Middle-earth no one survives long alone in the wild. The Company shares a Patron, a Safe Haven and a pool of Fellowship to cheer each other up when Hope runs low.',
    },
  },
  {
    id: 'fellowship',
    cat: 'game',
    noLink: true,
    aka: ['Comunidad', 'Fellowship', 'puntos de Comunidad', 'Fellowship points'],
    rel: ['company', 'hope'],
    es: {
      name: 'Comunidad',
      short:
        'La confianza que une a la Compañía: puntos compartidos para devolver Esperanza a un compañero.',
      long: 'Representa la amistad forjada en el camino. Se gasta para animar a quien flaquea y se recupera en la Fase de Comunidad.',
    },
    en: {
      name: 'Fellowship',
      short: 'The trust binding the Company: shared points to give Hope back to a companion.',
      long: 'It stands for friendship forged on the road. It is spent to lift someone who falters and regained in the Fellowship phase.',
    },
  },
  {
    id: 'adventuring-phase',
    cat: 'game',
    noLink: true,
    aka: ['Fase de Aventuras', 'Adventuring phase'],
    rel: ['fellowship-phase', 'journey'],
    es: {
      name: 'Fase de Aventuras',
      short: 'La parte del juego en la que la Compañía viaja, explora, habla y lucha.',
      long: 'Es casi todo lo que jugáis: escenas, viajes y peligros. Termina cuando la Compañía vuelve a un lugar seguro para descansar.',
    },
    en: {
      name: 'Adventuring phase',
      short: 'The part of the game where the Company travels, explores, talks and fights.',
      long: 'It is most of what you play: scenes, journeys and dangers. It ends when the Company returns somewhere safe to rest.',
    },
  },
  {
    id: 'fellowship-phase',
    cat: 'game',
    noLink: true,
    aka: ['Fase de Comunidad', 'Fellowship phase'],
    rel: ['adventuring-phase', 'safe-haven', 'yule'],
    es: {
      name: 'Fase de Comunidad',
      short: 'El descanso entre aventuras: los héroes sanan, aprenden y atienden sus asuntos.',
      long: 'Pasan semanas o meses en un Refugio. Es el momento de gastar experiencia, curar Sombra y contar qué hace cada uno con su vida.',
    },
    en: {
      name: 'Fellowship phase',
      short: 'The rest between adventures: heroes heal, learn and tend their affairs.',
      long: 'Weeks or months pass in a Safe Haven. It is the time to spend experience, heal Shadow and tell what each hero does with their life.',
    },
  },
  {
    id: 'journey',
    cat: 'game',
    noLink: true,
    aka: ['Viaje', 'Journey', 'Sucesos de viaje', 'Journey events'],
    rel: ['endurance', 'east-road', 'eriador'],
    es: {
      name: 'Viaje',
      short:
        'Cruzar Eriador es una aventura en sí misma: el camino trae cansancio, encuentros y peligros.',
      long: 'Los viajes se resuelven con sucesos: tiradas para orientarse, buscar comida, vigilar o atravesar terreno difícil. Llegar con fuerzas es la mitad de la victoria.',
    },
    en: {
      name: 'Journey',
      short:
        'Crossing Eriador is an adventure in itself: the road brings weariness, encounters and danger.',
      long: 'Journeys are resolved with events: rolls to find the way, forage, keep watch or cross hard ground. Arriving with strength left is half the victory.',
    },
  },
  {
    id: 'safe-haven',
    cat: 'game',
    noLink: true,
    aka: ['Refugio', 'Safe Haven', 'Refugio seguro'],
    rel: ['fellowship-phase', 'rivendell', 'bree', 'the-shire'],
    es: {
      name: 'Refugio',
      short: 'Un lugar seguro donde la Compañía puede descansar de verdad, como Bree o Rivendel.',
      long: 'En un Refugio los héroes recuperan fuerzas, Esperanza y ánimo. Elegir uno es elegir también a qué gente se sienten unidos.',
    },
    en: {
      name: 'Safe Haven',
      short: 'A safe place where the Company can truly rest, such as Bree or Rivendell.',
      long: 'In a Safe Haven heroes regain strength, Hope and spirit. Choosing one is also choosing which folk you feel bound to.',
    },
  },
  {
    id: 'patron',
    cat: 'game',
    noLink: true,
    aka: ['Patrón', 'Patrona', 'Patron'],
    rel: ['gandalf', 'bilbo', 'balin', 'cirdan', 'gilraen', 'tom-bombadil'],
    es: {
      name: 'Patrón',
      short: 'Un personaje importante que guía a la Compañía y le encarga misiones.',
      long: 'Puede ser Gandalf, Bilbo, Balin, Círdan, Gilraen o Tom Bombadil y Baya de Oro. Cada uno tiene sus intereses y da un pequeño beneficio a la Comunidad.',
    },
    en: {
      name: 'Patron',
      short: 'An important figure who guides the Company and sets it tasks.',
      long: 'It may be Gandalf, Bilbo, Balin, Círdan, Gilraen, or Tom Bombadil and Goldberry. Each has their own aims and grants a small bonus to Fellowship.',
    },
  },
  {
    id: 'loremaster',
    cat: 'game',
    noLink: true,
    aka: ['Maestro del Saber', 'Loremaster', 'Narrador'],
    rel: ['strider-mode'],
    es: {
      name: 'Maestro del Saber',
      short: 'El nombre que da The One Ring al director de juego (el GM).',
      long: 'Describe el mundo, interpreta a los personajes y aplica las reglas. En el modo Strider no hace falta: lo sustituyen el oráculo y la mesa (o Claude por MCP).',
    },
    en: {
      name: 'Loremaster',
      short: 'What The One Ring calls the game master (GM).',
      long: 'They describe the world, play the characters and apply the rules. In Strider Mode none is needed: the oracle and the table (or Claude through MCP) take their place.',
    },
  },
  {
    id: 'strider-mode',
    cat: 'game',
    noLink: true,
    aka: ['Modo Strider', 'Strider Mode', 'Andariego', 'Strider'],
    rel: ['loremaster', 'company', 'journey'],
    es: {
      name: 'Modo Strider',
      short:
        'Las reglas para jugar The One Ring sin Maestro del Saber, solo o con pocos jugadores.',
      long: 'Usa tablas de oráculo (como la Tabla del Destino y la Tabla del Saber) para decidir lo que el mundo hace. En esta app se adapta a una Compañía de hasta cuatro héroes en la misma mesa.',
    },
    en: {
      name: 'Strider Mode',
      short: 'The rules for playing The One Ring without a Loremaster, alone or with few players.',
      long: 'It uses oracle tables (such as the Telling Table and the Lore Table) to decide what the world does. This app adapts it to a Company of up to four heroes at the same table.',
    },
  },
];
