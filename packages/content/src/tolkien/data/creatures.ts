import type { TolkienEntryData } from '../types.ts';

/** Criaturas y enemigos. */
export const CREATURES: readonly TolkienEntryData[] = [
  {
    id: 'orcs',
    cat: 'creatures',
    tg: 'Orcs',
    aka: ['Orco', 'Orcos', 'Orc', 'Orcs', 'Trasgo', 'Trasgos', 'Goblin', 'Goblins'],
    rel: ['misty-mountains', 'mount-gram', 'the-enemy'],
    es: {
      name: 'Orcos',
      short: 'Criaturas crueles y feroces al servicio de la Sombra; odian la luz del sol.',
      long: 'Viven en túneles y fortalezas de montaña, pelean entre ellos y destruyen por placer. En el norte a los más pequeños se les llama trasgos. Atacan de noche, en bandas, y temen la luz del día y a los Elfos.',
      play: 'El enemigo más común de la Compañía: peligrosos en grupo, cobardes cuando su jefe cae.',
    },
    en: {
      name: 'Orcs',
      short:
        'Cruel, savage creatures in the service of the Shadow; they hate the light of the sun.',
      long: 'They live in tunnels and mountain strongholds, quarrel among themselves and destroy for pleasure. In the north the smaller kinds are called goblins. They strike by night, in bands, and fear daylight and Elves.',
      play: "The Company's most common foe: dangerous in numbers, craven once their leader falls.",
    },
  },
  {
    id: 'trolls',
    cat: 'creatures',
    tg: 'Trolls',
    aka: [
      'Troll',
      'Trolls',
      'Trolls de piedra',
      'Stone-trolls',
      'Trolls de las colinas',
      'Hill-trolls',
    ],
    rel: ['trollshaws', 'ettenmoors'],
    es: {
      name: 'Trolls',
      short:
        'Gigantes torpes y brutales que comen carne y se convierten en piedra con la luz del sol.',
      long: 'Son enormes, fortísimos y poco listos, aunque algunos hablan y discuten como bandidos. Salen de sus cuevas de noche. Si el amanecer los sorprende fuera, quedan petrificados para siempre.',
      play: 'Un solo Troll puede con una Compañía entera: mejor engañarlo que pelear.',
    },
    en: {
      name: 'Trolls',
      short: 'Clumsy, brutal giants who eat flesh and turn to stone in sunlight.',
      long: 'They are huge, very strong and not clever, though some talk and squabble like brigands. They leave their caves by night. If dawn catches them outside, they are turned to stone forever.',
      play: 'A single Troll can beat a whole Company: better to trick it than to fight.',
    },
  },
  {
    id: 'wargs',
    cat: 'creatures',
    tg: 'Wargs',
    aka: ['Huargo', 'Huargos', 'Warg', 'Wargs', 'Lobos salvajes', 'Wild Wolves'],
    rel: ['orcs', 'fell-winter'],
    es: {
      name: 'Huargos',
      short: 'Lobos enormes y malvados, astutos como personas, aliados de los Orcos.',
      long: 'Cazan en manada, hablan su propia lengua y a veces llevan Orcos sobre el lomo. En los inviernos duros bajan de las montañas hasta las aldeas. Sus aullidos de noche bastan para quitar el sueño.',
    },
    en: {
      name: 'Wargs',
      short: 'Huge, evil wolves, cunning as people, allies of the Orcs.',
      long: 'They hunt in packs, speak their own tongue and sometimes carry Orcs on their backs. In hard winters they come down from the mountains to the villages. Their howling at night is enough to banish sleep.',
    },
  },
  {
    id: 'giant-spiders',
    cat: 'creatures',
    tg: 'Great Spiders',
    aka: ['Arañas gigantes', 'Arañas', 'Giant Spiders', 'Spiders'],
    rel: ['mirkwood'],
    es: {
      name: 'Arañas gigantes',
      short:
        'Arañas del tamaño de un poni que tejen redes en los bosques oscuros y hablan entre ellas.',
      long: 'Son famosas en el Bosque Negro, pero alguna ha llegado a otros bosques sombríos. Son crueles, glotonas y odian que se burlen de ellas. Bilbo las conoció de cerca.',
    },
    en: {
      name: 'Giant Spiders',
      short: 'Pony-sized spiders that spin webs in dark woods and talk among themselves.',
      long: 'They are infamous in Mirkwood, but some have reached other gloomy woods. They are cruel, greedy and hate to be mocked. Bilbo met them up close.',
    },
  },
  {
    id: 'barrow-wights',
    cat: 'creatures',
    tg: 'Barrow-wights',
    aka: [
      'Tumulario',
      'Tumularios',
      'Barrow-wight',
      'Barrow-wights',
      'Espectros de los túmulos',
      'No muertos',
      'Undead',
    ],
    rel: ['barrow-downs', 'angmar', 'witch-king'],
    es: {
      name: 'Tumularios',
      short:
        'Espíritus malignos que habitan los huesos y las tumbas de las Quebradas de los Túmulos.',
      long: 'Llegaron de Angmar hace siglos y se instalaron en los túmulos de los antiguos reyes. Con voz fría y manos heladas, hechizan a quien se acerca y lo arrastran a la oscuridad. Su sola presencia hiela el valor.',
      play: 'Enfrentarlos cuesta Sombra antes de levantar siquiera la espada.',
    },
    en: {
      name: 'Barrow-wights',
      short: 'Evil spirits that dwell in the bones and tombs of the Barrow-downs.',
      long: 'They came from Angmar centuries ago and settled in the mounds of the ancient kings. With cold voices and icy hands they bewitch whoever comes near and drag them into the dark. Their very presence chills courage.',
      play: 'Facing them costs Shadow before you even raise a sword.',
    },
  },
  {
    id: 'dragons',
    cat: 'creatures',
    tg: 'Dragons',
    aka: ['Dragón', 'Dragones', 'Dragon', 'Dragons'],
    rel: ['smaug', 'erebor'],
    es: {
      name: 'Dragones',
      short: 'Grandes serpientes aladas que escupen fuego, codiciosas de oro y llenas de malicia.',
      long: 'Quedan muy pocos, en el lejano norte. El último gran dragón, Smaug, murió en 2941. Hablan, mienten y hechizan con la mirada, y su codicia infecta a quien toca su tesoro.',
    },
    en: {
      name: 'Dragons',
      short: 'Great winged serpents that breathe fire, greedy for gold and full of malice.',
      long: 'Very few remain, in the far north. The last great dragon, Smaug, died in 2941. They speak, lie and bewitch with their gaze, and their greed taints whoever touches their hoard.',
    },
  },
  {
    id: 'eagles',
    cat: 'creatures',
    tg: 'Eagles',
    aka: ['Águilas', 'Grandes Águilas', 'Eagles', 'Great Eagles'],
    rel: ['misty-mountains', 'gandalf'],
    es: {
      name: 'Grandes Águilas',
      short:
        'Águilas gigantes y orgullosas de las Montañas Nubladas, que hablan y odian a los Orcos.',
      long: 'Son nobles, distantes y poco amigas de mezclarse en asuntos ajenos. Aun así, han salvado a Gandalf y a sus amigos más de una vez. No son un transporte: son aliadas cuando ellas quieren.',
    },
    en: {
      name: 'Great Eagles',
      short: 'Giant, proud eagles of the Misty Mountains who speak and hate Orcs.',
      long: 'They are noble, aloof and loath to meddle in others’ affairs. Even so, they have saved Gandalf and his friends more than once. They are not a ride: they are allies when they choose to be.',
    },
  },
  {
    id: 'evil-spirits',
    cat: 'creatures',
    tg: 'Ghosts',
    noLink: true,
    aka: ['Espíritus', 'Fantasmas', 'Spirits', 'Ghosts', 'Espectros', 'Wraiths'],
    rel: ['barrow-wights', 'fornost', 'shadow'],
    es: {
      name: 'Espíritus y espectros',
      short:
        'Presencias de los muertos o del mal que rondan ruinas, tumbas y lugares malditos de Eriador.',
      long: 'Algunos son ecos tristes del pasado; otros, voluntades malignas que se alimentan del miedo. Raramente se les vence con armas. A menudo basta con no despertarlos.',
    },
    en: {
      name: 'Spirits and wraiths',
      short:
        'Presences of the dead or of evil that haunt the ruins, tombs and cursed places of Eriador.',
      long: 'Some are sad echoes of the past; others, evil wills that feed on fear. They are seldom beaten with weapons. Often it is enough not to wake them.',
    },
  },
];
