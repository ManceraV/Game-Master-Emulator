import type { TolkienEntryData } from '../types.ts';

/** Lugares. */
export const PLACES: readonly TolkienEntryData[] = [
  {
    id: 'middle-earth',
    cat: 'places',
    tg: 'Middle-earth',
    aka: ['Tierra Media', 'Middle-earth', 'Endor'],
    rel: ['eriador', 'third-age', 'undying-lands'],
    es: {
      name: 'Tierra Media',
      short:
        'El continente donde transcurren todas las historias: tierras de Elfos, Enanos, Hombres y Hobbits.',
      long: 'Es el mundo de los mortales, entre el mar del Oeste y las tierras lejanas del Este. Ha conocido edades gloriosas y guerras terribles, y ahora vive el ocaso de la Tercera Edad. La Compañía recorre su rincón noroccidental: Eriador.',
    },
    en: {
      name: 'Middle-earth',
      short:
        'The continent where every tale takes place: lands of Elves, Dwarves, Men and Hobbits.',
      long: 'It is the world of mortals, between the western sea and the distant lands of the East. It has known glorious ages and terrible wars, and now lives the twilight of the Third Age. The Company roams its north-western corner: Eriador.',
    },
  },
  {
    id: 'eriador',
    cat: 'places',
    tg: 'Eriador',
    aka: ['Eriador', 'Tierra Solitaria', 'Lone-land'],
    rel: ['the-shire', 'bree-land', 'arnor', 'lone-lands', 'misty-mountains'],
    es: {
      name: 'Eriador',
      short:
        'La gran región entre las Montañas Azules y las Nubladas: tierras casi vacías, llenas de ruinas.',
      long: 'Hace mil años fue el reino de Arnor; hoy es un territorio enorme de colinas, bosques y caminos olvidados. Quedan pocos lugares habitados, como la Comarca, Bree y Rivendel, y entre ellos acechan Orcos, Trolls y cosas sin nombre. Dicen que su nombre significa "la tierra solitaria".',
      play: 'Es el escenario de vuestras aventuras: cada viaje cruza tierras que nadie vigila salvo los Montaraces.',
    },
    en: {
      name: 'Eriador',
      short:
        'The wide region between the Blue and Misty Mountains: near-empty lands full of ruins.',
      long: 'A thousand years ago it was the kingdom of Arnor; today it is a vast country of hills, woods and forgotten roads. Few places are inhabited, like the Shire, Bree and Rivendell, and between them lurk Orcs, Trolls and nameless things. Its name is said to mean "the lonely land".',
      play: 'The setting of your adventures: every journey crosses lands no one guards but the Rangers.',
    },
  },
  {
    id: 'the-shire',
    cat: 'places',
    tg: 'The Shire',
    aka: ['La Comarca', 'Comarca', 'Shire', 'The Shire'],
    rel: ['hobbits', 'hobbiton', 'brandywine', 'buckland', 'thain'],
    es: {
      name: 'La Comarca',
      short: 'La tierra verde y apacible de los Hobbits, en el corazón de Eriador.',
      long: 'Colinas suaves, granjas, molinos y posadas, divididas en cuatro Cuadernas. Sus habitantes apenas saben nada del mundo exterior y prefieren que siga así. Muy pocos saben que los Montaraces la protegen en silencio desde hace generaciones.',
      play: 'Un buen Refugio para la Compañía, siempre que no asustéis a los vecinos.',
    },
    en: {
      name: 'The Shire',
      short: 'The green, peaceful land of the Hobbits at the heart of Eriador.',
      long: 'Gentle hills, farms, mills and inns, divided into four Farthings. Its folk know next to nothing of the outside world and prefer it that way. Very few know that the Rangers have quietly guarded it for generations.',
      play: 'A fine Safe Haven for the Company, as long as you do not scare the neighbours.',
    },
  },
  {
    id: 'hobbiton',
    cat: 'places',
    tg: 'Hobbiton',
    aka: ['Hobbiton', 'La Colina', 'The Hill'],
    rel: ['the-shire', 'bag-end', 'bilbo'],
    es: {
      name: 'Hobbiton',
      short: 'Aldea de la Comarca junto a La Colina, donde vive el excéntrico Bilbo Bolsón.',
      long: 'Tiene molino, posada (El Dragón Verde, en el cercano Delagua) y agujeros hobbit excavados en la ladera. Es un lugar donde lo más emocionante es el chisme sobre los vecinos. Desde que Bilbo volvió de su viaje, todos tienen algo que contar.',
    },
    en: {
      name: 'Hobbiton',
      short: 'A Shire village by The Hill, home of the eccentric Bilbo Baggins.',
      long: 'It has a mill, an inn nearby (the Green Dragon in Bywater) and hobbit-holes dug into the hillside. The most exciting thing here is gossip about the neighbours. Since Bilbo came back from his journey, everyone has a story to tell.',
    },
  },
  {
    id: 'bag-end',
    cat: 'places',
    tg: 'Bag End',
    aka: ['Bolsón Cerrado', 'Bag End'],
    rel: ['bilbo', 'hobbiton', 'smials'],
    es: {
      name: 'Bolsón Cerrado',
      short: 'El agujero hobbit más cómodo de Hobbiton, hogar de Bilbo Bolsón.',
      long: 'Una casa excavada en La Colina, con puerta redonda verde, muchas despensas y una buena biblioteca. Bilbo recibe allí a visitantes extraños: Enanos, un Mago y, a veces, aventureros. Si llamáis a su puerta, llevad algo para el té.',
    },
    en: {
      name: 'Bag End',
      short: 'The cosiest hobbit-hole in Hobbiton, home of Bilbo Baggins.',
      long: 'A home dug into The Hill, with a round green door, many pantries and a good library. Bilbo receives odd visitors there: Dwarves, a Wizard and sometimes adventurers. If you knock on his door, bring something for tea.',
    },
  },
  {
    id: 'buckland',
    cat: 'places',
    tg: 'Buckland',
    aka: ['Los Gamos', 'Buckland', 'Gamoburgo', 'Bucklebury'],
    rel: ['the-shire', 'brandywine', 'old-forest'],
    es: {
      name: 'Los Gamos',
      short: 'Franja hobbit al este del Brandivino, protegida del Bosque Viejo por un seto enorme.',
      long: 'Sus habitantes, los Brandigamo, son algo más aventureros que el resto: usan barcas y cierran sus puertas de noche. El Seto Alto los separa del Bosque Viejo, cuyos árboles no son amistosos. Es la última tierra amable antes de lo salvaje.',
    },
    en: {
      name: 'Buckland',
      short: 'A hobbit strip east of the Brandywine, shielded from the Old Forest by a huge hedge.',
      long: 'Its folk, the Brandybucks, are a bit more adventurous than other hobbits: they use boats and lock their doors at night. The High Hay separates them from the Old Forest, whose trees are not friendly. It is the last kindly land before the wild.',
    },
  },
  {
    id: 'brandywine',
    cat: 'places',
    tg: 'Brandywine',
    aka: ['Brandivino', 'Brandywine', 'Baranduin', 'Puente del Brandivino'],
    rel: ['the-shire', 'buckland', 'east-road'],
    es: {
      name: 'Brandivino',
      short:
        'El río que marca el borde oriental de la Comarca; el Camino del Este lo cruza por un gran puente.',
      long: 'Es ancho, lento y frío, y los Hobbits le tienen un respeto casi supersticioso. El Puente del Brandivino, de piedra antigua, es la puerta de la Comarca hacia el este. Al otro lado empiezan Los Gamos y, más allá, lo desconocido.',
    },
    en: {
      name: 'Brandywine',
      short:
        "The river marking the Shire's eastern edge; the East Road crosses it on a great bridge.",
      long: 'It is wide, slow and cold, and Hobbits treat it with almost superstitious respect. The old stone Brandywine Bridge is the Shire’s gate to the east. Beyond it lie Buckland and, further still, the unknown.',
    },
  },
  {
    id: 'michel-delving',
    cat: 'places',
    tg: 'Michel Delving',
    aka: ['Cavada Grande', 'Michel Delving', 'Quebradas Blancas', 'White Downs'],
    rel: ['the-shire', 'mathom'],
    es: {
      name: 'Cavada Grande',
      short: 'El pueblo principal de la Comarca, en las Quebradas Blancas, sede del Alcalde.',
      long: 'Allí se celebran las ferias y los banquetes más importantes, y está la Casa de los Mathoms, un museo de objetos curiosos que nadie quiere tirar. Es lo más parecido a una capital que tienen los Hobbits.',
    },
    en: {
      name: 'Michel Delving',
      short: 'The chief town of the Shire, on the White Downs, seat of the Mayor.',
      long: 'The great fairs and banquets are held there, and it houses the Mathom-house, a museum of curious objects nobody wants to throw away. It is the nearest thing Hobbits have to a capital.',
    },
  },
  {
    id: 'tuckborough',
    cat: 'places',
    tg: 'Tuckborough',
    aka: ['Alforzaburgo', 'Tuckborough', 'Grandes Smials', 'Great Smials'],
    rel: ['thain', 'the-shire', 'smials'],
    es: {
      name: 'Alforzaburgo',
      short:
        'El pueblo de los Tuk, la familia más aventurera de la Comarca, y de su jefe, el Thain.',
      long: 'Los Tuk viven en los Grandes Smials, una madriguera inmensa con decenas de túneles. Tienen fama de raros: algunos se van de aventuras y no vuelven. La madre de Bilbo era una Tuk, lo que explica muchas cosas.',
    },
    en: {
      name: 'Tuckborough',
      short:
        'Home of the Tooks, the most adventurous family of the Shire, and of their head, the Thain.',
      long: 'The Tooks live in the Great Smials, a vast burrow with dozens of tunnels. They are thought odd: some go off on adventures and never return. Bilbo’s mother was a Took, which explains a lot.',
    },
  },
  {
    id: 'old-forest',
    cat: 'places',
    tg: 'Old Forest',
    aka: ['Bosque Viejo', 'Old Forest'],
    rel: ['buckland', 'tom-bombadil', 'barrow-downs'],
    es: {
      name: 'Bosque Viejo',
      short:
        'Un bosque antiquísimo y despierto al este de la Comarca; sus árboles odian a los intrusos.',
      long: 'Los caminos cambian de sitio, las ramas se cierran a tu paso y el aire pesa. Es un resto de los grandes bosques de otra edad y guarda rencor a quienes cortan árboles. En su interior vive alguien que no teme a nada: Tom Bombadil.',
      play: 'Entrar sin guía es buscarse un mal viaje. Mejor ir con prisa y de día.',
    },
    en: {
      name: 'Old Forest',
      short: 'An ancient, wakeful forest east of the Shire whose trees hate intruders.',
      long: 'Paths shift, branches close behind you and the air feels heavy. It is a remnant of the great forests of another age and bears a grudge against those who cut trees. Someone who fears nothing lives inside it: Tom Bombadil.',
      play: 'Going in without a guide invites a bad journey. Better to hurry, and by day.',
    },
  },
  {
    id: 'barrow-downs',
    cat: 'places',
    tg: 'Barrow-downs',
    aka: ['Quebradas de los Túmulos', 'Barrow-downs', 'Túmulos', 'Tyrn Gorthad'],
    rel: ['barrow-wights', 'old-forest', 'arnor', 'angmar'],
    es: {
      name: 'Quebradas de los Túmulos',
      short:
        'Colinas cubiertas de tumbas de antiguos reyes, envueltas en niebla y habitadas por espíritus malignos.',
      long: 'Bajo los montículos de piedra yacen reyes y guerreros de hace miles de años, con sus tesoros. Hace siglos, el Rey Brujo de Angmar envió allí espíritus que despertaron en las tumbas. Nadie sensato cruza las Quebradas de noche.',
      play: 'Tesoros antiguos y terror puro: un lugar para ganar Sombra con facilidad.',
    },
    en: {
      name: 'Barrow-downs',
      short: 'Hills covered in tombs of ancient kings, wrapped in fog and haunted by evil spirits.',
      long: 'Under the stone mounds lie kings and warriors of thousands of years ago, with their treasures. Centuries ago, the Witch-king of Angmar sent spirits there that woke in the tombs. No sensible traveller crosses the Downs by night.',
      play: 'Ancient treasure and pure dread: an easy place to gain Shadow.',
    },
  },
  {
    id: 'bree-land',
    cat: 'places',
    tg: 'Bree-land',
    aka: ['Tierras de Bree', 'Bree-land'],
    rel: ['bree', 'staddle', 'combe', 'archet', 'chetwood', 'men-of-bree'],
    es: {
      name: 'Tierras de Bree',
      short:
        'Pequeña comarca de Hombres y Hobbits alrededor de la Colina de Bree, con cuatro aldeas.',
      long: 'Bree, Entibo, Combe y Archet forman el único lugar de Eriador donde Hombres y Hobbits viven juntos como vecinos. Está en el cruce del Camino del Este y el Camino Verde, así que todo viajero acaba pasando por allí. Es una isla de vida en una región vacía.',
    },
    en: {
      name: 'Bree-land',
      short: 'A small country of Men and Hobbits around Bree-hill, with four villages.',
      long: 'Bree, Staddle, Combe and Archet are the only place in Eriador where Men and Hobbits live side by side as neighbours. It sits at the crossing of the East Road and the Greenway, so every traveller passes through sooner or later. It is an island of life in an empty land.',
    },
  },
  {
    id: 'bree',
    cat: 'places',
    tg: 'Bree',
    aka: ['Bree'],
    rel: ['bree-land', 'prancing-pony', 'men-of-bree', 'east-road', 'greenway'],
    es: {
      name: 'Bree',
      short: 'El pueblo más grande de las tierras de Bree, famoso por su posada y sus rumores.',
      long: 'Tiene un centenar de casas de piedra, una empalizada y puertas que se cierran de noche. Por sus calles pasan Enanos, Montaraces, mercaderes y gente de dudosa fama. Si buscas noticias del mundo, este es el sitio.',
      play: 'Un Refugio clásico: aquí empiezan muchas aventuras, casi siempre con una jarra en la mano.',
    },
    en: {
      name: 'Bree',
      short: 'The largest village of the Bree-land, famous for its inn and its rumours.',
      long: 'It has a hundred stone houses, a dike and gates that close at night. Dwarves, Rangers, merchants and folk of doubtful repute walk its streets. If you want news of the world, this is the place.',
      play: 'A classic Safe Haven: many adventures begin here, usually with a mug in hand.',
    },
  },
  {
    id: 'prancing-pony',
    cat: 'places',
    tg: 'The Prancing Pony',
    aka: ['El Poney Pisador', 'Poney Pisador', 'Prancing Pony', 'The Prancing Pony'],
    rel: ['bree', 'men-of-bree'],
    es: {
      name: 'El Poney Pisador',
      short: 'La famosa posada de Bree, donde se cruzan viajeros, cerveza y noticias.',
      long: 'La lleva desde hace generaciones la familia Mantecona. Tiene habitaciones para Hombres y otras más bajitas para Hobbits, y una sala común siempre ruidosa. Lo que no se oye en el Poney no ha pasado.',
    },
    en: {
      name: 'The Prancing Pony',
      short: 'The famous inn of Bree, where travellers, beer and news meet.',
      long: 'The Butterbur family has kept it for generations. It has rooms for Men and smaller ones for Hobbits, and a common room that is always noisy. If it is not heard at the Pony, it did not happen.',
    },
  },
  {
    id: 'staddle',
    cat: 'places',
    tg: 'Staddle',
    aka: ['Entibo', 'Staddle'],
    rel: ['bree-land', 'hobbits'],
    es: {
      name: 'Entibo',
      short:
        'Aldea de las tierras de Bree, en la ladera sudeste de la colina, donde viven muchos hobbits.',
      long: 'Es tranquila y agrícola, con agujeros hobbit y casas bajas entre huertos. Sus hobbits son primos lejanos de los de la Comarca, aunque se consideran mucho más mundanos.',
    },
    en: {
      name: 'Staddle',
      short: 'A Bree-land village on the south-eastern slope of the hill, home to many hobbits.',
      long: 'It is quiet and rural, with hobbit-holes and low houses among orchards. Its hobbits are distant cousins of the Shire-folk, though they think themselves far more worldly.',
    },
  },
  {
    id: 'combe',
    cat: 'places',
    tg: 'Combe',
    aka: ['Combe'],
    rel: ['bree-land'],
    es: {
      name: 'Combe',
      short: 'Aldea de las tierras de Bree escondida en un valle profundo al este de la colina.',
      long: 'Es la más recogida de las cuatro aldeas: casas de piedra, gente reservada y un valle que la protege del viento. Sus vecinos rara vez salen de él.',
    },
    en: {
      name: 'Combe',
      short: 'A Bree-land village tucked in a deep valley east of the hill.',
      long: 'The most secluded of the four villages: stone houses, reserved folk and a valley that keeps off the wind. Its people seldom leave it.',
    },
  },
  {
    id: 'archet',
    cat: 'places',
    tg: 'Archet',
    aka: ['Archet'],
    rel: ['bree-land', 'chetwood'],
    es: {
      name: 'Archet',
      short: 'La aldea más apartada de las tierras de Bree, al borde del Bosque de Chet.',
      long: 'Sus habitantes viven de la leña y de la caza, y conocen el bosque mejor que nadie. Al estar en el límite, son los primeros en oír cosas extrañas entre los árboles.',
    },
    en: {
      name: 'Archet',
      short: 'The most remote Bree-land village, on the edge of the Chetwood.',
      long: 'Its folk live off timber and hunting and know the wood better than anyone. Being on the edge, they are the first to hear strange things among the trees.',
    },
  },
  {
    id: 'chetwood',
    cat: 'places',
    tg: 'Chetwood',
    aka: ['Bosque de Chet', 'Chetwood'],
    rel: ['archet', 'bree-land', 'midgewater'],
    es: {
      name: 'Bosque de Chet',
      short: 'Bosque al nordeste de Bree, refugio de cazadores, bandidos y algún Montaraz.',
      long: 'No es tan hostil como el Bosque Viejo, pero es fácil perderse y difícil saber quién te observa. Sus senderos llevan hacia tierras cada vez más salvajes.',
    },
    en: {
      name: 'Chetwood',
      short: 'A wood north-east of Bree, haunt of hunters, outlaws and the odd Ranger.',
      long: 'It is not as hostile as the Old Forest, but it is easy to get lost and hard to know who is watching. Its trails lead into ever wilder lands.',
    },
  },
  {
    id: 'midgewater',
    cat: 'places',
    tg: 'Midgewater Marshes',
    aka: ['Pantanos de Moscagua', 'Moscagua', 'Midgewater Marshes', 'Midgewater'],
    rel: ['chetwood', 'weathertop'],
    es: {
      name: 'Pantanos de Moscagua',
      short: 'Ciénagas infestadas de mosquitos entre Bree y la Cima de los Vientos.',
      long: 'Agua estancada, juncos, barro y nubes de insectos que no dejan dormir. Atravesarlas agota a cualquiera y no hay camino seguro. Los viajeros prudentes las rodean si pueden.',
      play: 'Un viaje por aquí suele traer Fatiga y mal humor.',
    },
    en: {
      name: 'Midgewater Marshes',
      short: 'Midge-ridden marshes between Bree and Weathertop.',
      long: 'Still water, reeds, mud and clouds of insects that let no one sleep. Crossing them wears anyone out and there is no safe path. Prudent travellers go around if they can.',
      play: 'A journey here usually brings Fatigue and foul tempers.',
    },
  },
  {
    id: 'east-road',
    cat: 'places',
    tg: 'Great East Road',
    aka: ['Gran Camino del Este', 'Camino del Este', 'Great East Road', 'East Road'],
    rel: ['bree', 'the-shire', 'rivendell', 'lone-lands'],
    es: {
      name: 'Camino del Este',
      short: 'La gran calzada que cruza Eriador de oeste a este, de los Puertos Grises a Rivendel.',
      long: 'La construyeron los antiguos reyes y hoy es la vía más transitada del norte, aunque más allá de Bree se vuelve solitaria y peligrosa. Por ella viajan Enanos, mensajeros y aventureros. Seguirla es más fácil que perderse, pero también es más fácil que te encuentren.',
    },
    en: {
      name: 'Great East Road',
      short: 'The great highway crossing Eriador west to east, from the Grey Havens to Rivendell.',
      long: 'The ancient kings built it, and today it is the busiest road in the north, though beyond Bree it turns lonely and dangerous. Dwarves, messengers and adventurers travel it. Following it is easier than getting lost, but it also makes you easier to find.',
    },
  },
  {
    id: 'greenway',
    cat: 'places',
    tg: 'Greenway',
    aka: ['Camino Verde', 'Greenway', 'Camino del Norte y del Sur', 'North-South Road'],
    rel: ['bree', 'tharbad', 'fornost'],
    es: {
      name: 'Camino Verde',
      short: 'El viejo camino del norte al sur que pasa por Bree, hoy cubierto de hierba.',
      long: 'Unía los reinos de Arnor y Gondor, pero ya casi nadie lo usa y la hierba lo ha devorado. Pasa junto a ruinas olvidadas y lleva, hacia el norte, a la ciudad muerta de Fornost.',
    },
    en: {
      name: 'Greenway',
      short: 'The old north–south road through Bree, now overgrown with grass.',
      long: 'It once joined the realms of Arnor and Gondor, but hardly anyone uses it now and grass has swallowed it. It runs past forgotten ruins and leads north to the dead city of Fornost.',
    },
  },
  {
    id: 'weathertop',
    cat: 'places',
    tg: 'Weathertop',
    aka: ['Cima de los Vientos', 'Weathertop', 'Amon Sûl'],
    rel: ['weather-hills', 'arnor', 'east-road', 'lone-lands'],
    es: {
      name: 'Cima de los Vientos',
      short:
        'Una colina pelada coronada por las ruinas de una gran torre de vigía de los antiguos reyes.',
      long: 'Los Elfos la llaman Amon Sûl. Desde su cima se ve leguas a la redonda, lo que la convierte en buen lugar para vigilar… y para ser visto. La torre fue destruida en las guerras contra Angmar y solo queda un anillo de piedras.',
    },
    en: {
      name: 'Weathertop',
      short: 'A bare hill crowned by the ruins of a great watchtower of the ancient kings.',
      long: 'The Elves call it Amon Sûl. From its top you can see for leagues, which makes it a good place to keep watch… and to be seen. The tower was destroyed in the wars against Angmar and only a ring of stones remains.',
    },
  },
  {
    id: 'weather-hills',
    cat: 'places',
    tg: 'Weather Hills',
    aka: ['Colinas de los Vientos', 'Weather Hills'],
    rel: ['weathertop', 'rangers-of-the-north'],
    es: {
      name: 'Colinas de los Vientos',
      short: 'Cadena de colinas al este de Bree, antigua frontera fortificada contra Angmar.',
      long: 'Sus cimas están salpicadas de fortines en ruinas. Los Montaraces las recorren a menudo, porque desde ellas se vigila el camino y las tierras salvajes del norte.',
    },
    en: {
      name: 'Weather Hills',
      short: 'A chain of hills east of Bree, once a fortified border against Angmar.',
      long: 'Their crests are dotted with ruined forts. The Rangers often walk them, for they overlook the road and the wild lands to the north.',
    },
  },
  {
    id: 'lone-lands',
    cat: 'places',
    tg: 'Lone-lands',
    aka: ['Tierras Solitarias', 'Lone-lands'],
    rel: ['eriador', 'trollshaws', 'east-road'],
    es: {
      name: 'Tierras Solitarias',
      short: 'Los páramos vacíos entre Bree y Rivendel, donde no vive nadie que quieras conocer.',
      long: 'Matorrales, colinas peladas y ruinas, sin granjas ni posadas en muchos días de viaje. El Camino del Este las atraviesa, pero fuera de él cualquier cosa puede pasar.',
    },
    en: {
      name: 'Lone-lands',
      short:
        'The empty wilds between Bree and Rivendell, where no one you would want to meet lives.',
      long: 'Scrub, bare hills and ruins, with no farms or inns for many days of travel. The East Road crosses them, but off the road anything can happen.',
    },
  },
  {
    id: 'trollshaws',
    cat: 'places',
    tg: 'Trollshaws',
    aka: ['Bosque de los Trolls', 'Trollshaws', 'Landas de los Trolls'],
    rel: ['trolls', 'rivendell', 'bilbo'],
    es: {
      name: 'Bosque de los Trolls',
      short: 'Bosques y colinas al oeste de Rivendel donde merodean Trolls de piedra.',
      long: 'Aquí es donde Bilbo y los Enanos se toparon con tres Trolls que acabaron convertidos en piedra por la luz del sol. Las estatuas siguen allí, pero no eran los únicos Trolls de la región.',
    },
    en: {
      name: 'Trollshaws',
      short: 'Woods and hills west of Rivendell where Stone-trolls roam.',
      long: 'This is where Bilbo and the Dwarves ran into three Trolls who ended up turned to stone by sunlight. The statues are still there, but they were not the only Trolls in the region.',
    },
  },
  {
    id: 'rivendell',
    cat: 'places',
    tg: 'Rivendell',
    aka: ['Rivendel', 'Rivendell', 'Imladris', 'Última Morada', 'Last Homely House'],
    rel: ['elrond', 'elves', 'misty-mountains', 'gilraen'],
    es: {
      name: 'Rivendel',
      short:
        'El valle escondido de Elrond, refugio de Elfos y sabios al pie de las Montañas Nubladas.',
      long: 'Los Elfos lo llaman Imladris, y los viajeros, la Última Morada al este del Mar. Allí hay música, libros, buena comida y descanso para el cuerpo y el ánimo. Encontrarlo es difícil si no te guían.',
      play: 'El Refugio por excelencia: un lugar para curar heridas y Sombra, y para pedir consejo.',
    },
    en: {
      name: 'Rivendell',
      short:
        'The hidden valley of Elrond, refuge of Elves and the wise at the foot of the Misty Mountains.',
      long: 'The Elves call it Imladris, and travellers the Last Homely House east of the Sea. There is music, books, good food and rest for body and spirit. It is hard to find without a guide.',
      play: 'The Safe Haven par excellence: a place to heal wounds and Shadow, and to seek counsel.',
    },
  },
  {
    id: 'misty-mountains',
    cat: 'places',
    tg: 'Misty Mountains',
    aka: ['Montañas Nubladas', 'Misty Mountains', 'Hithaeglir'],
    rel: ['eriador', 'moria', 'rivendell', 'orcs'],
    es: {
      name: 'Montañas Nubladas',
      short:
        'La enorme cordillera que cierra Eriador por el este, plagada de Orcos y pasos traicioneros.',
      long: 'Sus picos nevados se ven desde muy lejos. Bajo ellas hay túneles de Orcos y las ruinas de Moria, y sobre ellas tormentas que parecen tener voluntad. Cruzarlas es una gran empresa.',
    },
    en: {
      name: 'Misty Mountains',
      short:
        'The huge range that walls Eriador to the east, infested with Orcs and treacherous passes.',
      long: 'Their snowy peaks can be seen from afar. Beneath them run Orc tunnels and the ruins of Moria, and above them rage storms that seem to have a will. Crossing them is a great undertaking.',
    },
  },
  {
    id: 'ettenmoors',
    cat: 'places',
    tg: 'Ettenmoors',
    aka: ['Landas de Etten', 'Ettenmoors', 'Ettendales'],
    rel: ['trolls', 'angmar', 'hill-men'],
    es: {
      name: 'Landas de Etten',
      short: 'Páramos altos y fríos al norte de Rivendel, tierra de Trolls.',
      long: 'Rocas, viento y barrancos donde los Trolls tienen sus cuevas. Ni los Montaraces se adentran mucho sin motivo. Desde allí se llega a las tierras malditas de Angmar.',
    },
    en: {
      name: 'Ettenmoors',
      short: 'High, cold moors north of Rivendell, the land of Trolls.',
      long: 'Rocks, wind and ravines where Trolls keep their caves. Even Rangers do not venture deep without reason. From there the path leads to the cursed lands of Angmar.',
    },
  },
  {
    id: 'mount-gram',
    cat: 'places',
    tg: 'Mount Gram',
    aka: ['Monte Gram', 'Mount Gram'],
    rel: ['orcs', 'angmar', 'the-shire'],
    es: {
      name: 'Monte Gram',
      short: 'Montaña del norte que es una fortaleza de Orcos desde hace siglos.',
      long: 'Sus Orcos invadieron la Comarca hace mucho y fueron derrotados en una batalla que los Hobbits aún cuentan con orgullo. Siguen allí, numerosos y resentidos.',
    },
    en: {
      name: 'Mount Gram',
      short: 'A northern mountain that has been an Orc stronghold for centuries.',
      long: 'Its Orcs once invaded the Shire and were beaten in a battle the Hobbits still tell of with pride. They are still there, many and resentful.',
    },
  },
  {
    id: 'angmar',
    cat: 'places',
    tg: 'Angmar',
    aka: ['Angmar', 'Carn Dûm'],
    rel: ['witch-king', 'fall-of-arnor', 'ettenmoors', 'barrow-downs'],
    es: {
      name: 'Angmar',
      short: 'Antiguo reino maldito del norte, desde donde el Rey Brujo destruyó Arnor.',
      long: 'Durante siglos fue un reino de Orcos, Trolls y Hombres malvados gobernado por un señor hechicero. Cayó hace casi mil años, pero sus ruinas siguen frías y sus fortalezas no están del todo vacías.',
    },
    en: {
      name: 'Angmar',
      short: 'An ancient cursed realm of the north, from which the Witch-king destroyed Arnor.',
      long: 'For centuries it was a realm of Orcs, Trolls and evil Men ruled by a sorcerer-lord. It fell nearly a thousand years ago, but its ruins are still cold and its fortresses not wholly empty.',
    },
  },
  {
    id: 'north-downs',
    cat: 'places',
    tg: 'North Downs',
    aka: ['Quebradas del Norte', 'North Downs'],
    rel: ['fornost', 'arnor', 'rangers-of-the-north'],
    es: {
      name: 'Quebradas del Norte',
      short:
        'Colinas al norte de Bree donde se alzaba Fornost, la última capital de los reyes del norte.',
      long: 'Hoy son tierra de pastos salvajes, ruinas y lobos. Los Montaraces las recorren y vigilan los restos de lo que fue un reino.',
    },
    en: {
      name: 'North Downs',
      short: 'Hills north of Bree where Fornost, last capital of the northern kings, once stood.',
      long: 'Today they are wild pasture, ruins and wolves. The Rangers walk them and keep watch over the remains of what was a kingdom.',
    },
  },
  {
    id: 'fornost',
    cat: 'places',
    tg: 'Fornost',
    aka: ['Fornost', 'Fornost Erain', 'Cercas de los Muertos', "Deadmen's Dike"],
    rel: ['north-downs', 'arnor', 'fall-of-arnor', 'greenway'],
    es: {
      name: 'Fornost',
      short:
        'La ciudad muerta de los reyes del norte; la gente de Bree la llama Cercas de los Muertos.',
      long: 'Fue la capital de Arthedain hasta que Angmar la tomó hace casi mil años. Quedan murallas, torres caídas y silencio. Se dice que de noche no está tan vacía como parece.',
    },
    en: {
      name: 'Fornost',
      short: "The dead city of the northern kings; Bree-folk call it Deadmen's Dike.",
      long: 'It was the capital of Arthedain until Angmar took it nearly a thousand years ago. Walls, fallen towers and silence remain. It is said that at night it is not as empty as it looks.',
    },
  },
  {
    id: 'south-downs',
    cat: 'places',
    tg: 'South Downs',
    aka: ['Quebradas del Sur', 'South Downs'],
    rel: ['bree-land', 'greenway'],
    es: {
      name: 'Quebradas del Sur',
      short: 'Colinas al sur de Bree, salpicadas de túmulos y fortines olvidados.',
      long: 'Son tierras de pastores y de viejas piedras, en el borde de lo que fue el reino de Cardolan. Pocos viven allí y muchos secretos esperan bajo la hierba.',
    },
    en: {
      name: 'South Downs',
      short: 'Hills south of Bree, dotted with barrows and forgotten forts.',
      long: 'They are lands of shepherds and old stones, on the edge of what was the kingdom of Cardolan. Few live there and many secrets wait under the grass.',
    },
  },
  {
    id: 'lake-evendim',
    cat: 'places',
    tg: 'Lake Evendim',
    aka: ['Lago Evendim', 'Lake Evendim', 'Nenuial', 'Colinas de Evendim'],
    rel: ['annuminas', 'arnor'],
    es: {
      name: 'Lago Evendim',
      short: 'Un gran lago al norte de la Comarca, a cuyas orillas yacen las ruinas de Annúminas.',
      long: 'De aguas claras y playas blancas, es uno de los lugares más bellos y tristes de Eriador. Allí estuvo la primera capital de Arnor, hoy abandonada.',
    },
    en: {
      name: 'Lake Evendim',
      short: 'A great lake north of the Shire, with the ruins of Annúminas on its shores.',
      long: 'With clear water and white beaches, it is one of the fairest and saddest places in Eriador. The first capital of Arnor stood there, now abandoned.',
    },
  },
  {
    id: 'annuminas',
    cat: 'places',
    tg: 'Annúminas',
    aka: ['Annúminas', 'Annuminas', 'Torre del Oeste'],
    rel: ['lake-evendim', 'arnor', 'elendil'],
    es: {
      name: 'Annúminas',
      short: 'La primera capital de Arnor, a orillas del Lago Evendim, abandonada hace siglos.',
      long: 'La fundó Elendil al llegar del mar. Sus torres blancas aún se reflejan en el lago, vacías. Quien busque reliquias de los antiguos reyes acabará pensando en ella.',
    },
    en: {
      name: 'Annúminas',
      short: 'The first capital of Arnor, on the shores of Lake Evendim, abandoned for centuries.',
      long: 'Elendil founded it when he came from the sea. Its white towers are still mirrored in the lake, empty. Anyone seeking relics of the ancient kings will end up thinking of it.',
    },
  },
  {
    id: 'tower-hills',
    cat: 'places',
    tg: 'Tower Hills',
    aka: ['Colinas de la Torre', 'Tower Hills', 'Emyn Beraid'],
    rel: ['lindon', 'the-shire', 'elves-of-lindon'],
    es: {
      name: 'Colinas de la Torre',
      short: 'Colinas al oeste de la Comarca coronadas por tres torres élficas blancas.',
      long: 'Marcan el límite entre las tierras de los Hobbits y las de los Elfos. Se dice que desde la torre más alta se podía ver el mar, y quizá algo más allá.',
    },
    en: {
      name: 'Tower Hills',
      short: 'Hills west of the Shire crowned by three white Elven towers.',
      long: 'They mark the border between the lands of the Hobbits and those of the Elves. It is said that from the tallest tower one could see the sea, and perhaps something beyond.',
    },
  },
  {
    id: 'lindon',
    cat: 'places',
    tg: 'Lindon',
    aka: ['Lindon'],
    rel: ['elves-of-lindon', 'grey-havens', 'blue-mountains'],
    es: {
      name: 'Lindon',
      short: 'La tierra élfica junto al mar, al oeste de las Montañas Azules.',
      long: 'Es lo que queda del antiguo reino élfico del oeste, verde y tranquilo. Su señor es Círdan, que guarda los Puertos Grises.',
    },
    en: {
      name: 'Lindon',
      short: 'The Elven land by the sea, west of the Blue Mountains.',
      long: 'It is what remains of the ancient Elven realm of the west, green and quiet. Its lord is Círdan, keeper of the Grey Havens.',
    },
  },
  {
    id: 'grey-havens',
    cat: 'places',
    tg: 'Grey Havens',
    aka: ['Puertos Grises', 'Grey Havens', 'Mithlond'],
    rel: ['cirdan', 'lindon', 'undying-lands'],
    es: {
      name: 'Puertos Grises',
      short: 'El puerto élfico de donde zarpan los barcos que se llevan a los Elfos al Oeste.',
      long: 'En la desembocadura de un golfo, Círdan construye barcos grises para quienes se cansan de la Tierra Media. Pocos mortales lo han visto y ninguno ha embarcado.',
    },
    en: {
      name: 'Grey Havens',
      short: 'The Elven port from which ships carry Elves into the West.',
      long: 'At the head of a gulf, Círdan builds grey ships for those weary of Middle-earth. Few mortals have seen it, and none has sailed.',
    },
  },
  {
    id: 'blue-mountains',
    cat: 'places',
    tg: 'Blue Mountains',
    aka: ['Montañas Azules', 'Blue Mountains', 'Ered Luin'],
    rel: ['thorins-halls', 'dwarves', 'lindon'],
    es: {
      name: 'Montañas Azules',
      short: 'La cordillera occidental de Eriador, con minas y salones de Enanos.',
      long: 'Los Enanos del Pueblo de Durin vivieron aquí durante su exilio y muchos siguen haciéndolo. Por el Camino del Este bajan sus caravanas cargadas de metal trabajado.',
    },
    en: {
      name: 'Blue Mountains',
      short: 'The western range of Eriador, with Dwarven mines and halls.',
      long: "Durin's Folk lived here during their exile and many still do. Their caravans come down the East Road laden with worked metal.",
    },
  },
  {
    id: 'thorins-halls',
    cat: 'places',
    tg: "Thorin's Halls",
    aka: ['Estancias de Thorin', "Thorin's Halls", 'Salones de Thorin'],
    rel: ['blue-mountains', 'thorin', 'durins-folk'],
    es: {
      name: 'Estancias de Thorin',
      short:
        'La colonia enana de las Montañas Azules donde Thorin vivió antes de recuperar Erebor.',
      long: 'Excavadas en la roca, fueron el hogar del Pueblo de Durin en el exilio. Hoy siguen habitadas y comercian con medio Eriador.',
    },
    en: {
      name: "Thorin's Halls",
      short: 'The Dwarf-hold in the Blue Mountains where Thorin lived before reclaiming Erebor.',
      long: "Carved into the rock, they were the home of Durin's Folk in exile. They are still inhabited and trade with half of Eriador.",
    },
  },
  {
    id: 'tharbad',
    cat: 'places',
    tg: 'Tharbad',
    aka: ['Tharbad'],
    rel: ['greenway'],
    es: {
      name: 'Tharbad',
      short: 'Ciudad en ruinas al sur, donde el Camino Verde cruzaba un gran río.',
      long: 'Fue un puerto fluvial importante hasta que inundaciones y abandono la dejaron vacía. Hoy solo hay piedras hundidas en el pantano y algún que otro morador indeseable.',
    },
    en: {
      name: 'Tharbad',
      short: 'A ruined city to the south, where the Greenway once crossed a great river.',
      long: 'It was an important river port until floods and neglect left it empty. Today there are only stones sunk in the marsh and the odd unwelcome dweller.',
    },
  },
  {
    id: 'mirkwood',
    cat: 'places',
    tg: 'Mirkwood',
    aka: ['Bosque Negro', 'Mirkwood', 'Gran Bosque Verde', 'Greenwood'],
    rel: ['dol-guldur', 'giant-spiders', 'elves'],
    es: {
      name: 'Bosque Negro',
      short:
        'Un bosque inmenso y oscuro al este de las Montañas Nubladas, lleno de arañas y peligros.',
      long: 'Antes se llamaba el Gran Bosque Verde, pero una sombra cayó sobre él. En su norte viven Elfos del Bosque; en su sur se alza la fortaleza de Dol Guldur. Bilbo y los Enanos lo cruzaron a duras penas.',
    },
    en: {
      name: 'Mirkwood',
      short: 'A vast, dark forest east of the Misty Mountains, full of spiders and peril.',
      long: 'It was once called Greenwood the Great, but a shadow fell upon it. Wood-elves live in its north; in its south stands the fortress of Dol Guldur. Bilbo and the Dwarves barely made it through.',
    },
  },
  {
    id: 'dol-guldur',
    cat: 'places',
    tg: 'Dol Guldur',
    aka: ['Dol Guldur'],
    rel: ['mirkwood', 'sauron', 'white-council'],
    es: {
      name: 'Dol Guldur',
      short:
        'La fortaleza oscura del sur del Bosque Negro, de nuevo ocupada por siervos del Enemigo.',
      long: 'Allí se escondía el Nigromante, a quien el Concilio Blanco expulsó en el año 2941. Hace pocos años sus servidores volvieron a ocuparla, y el bosque se oscureció aún más.',
    },
    en: {
      name: 'Dol Guldur',
      short: "The dark fortress in southern Mirkwood, occupied again by the Enemy's servants.",
      long: 'The Necromancer hid there until the White Council drove him out in the year 2941. A few years ago his servants reclaimed it, and the forest grew darker still.',
    },
  },
  {
    id: 'erebor',
    cat: 'places',
    tg: 'Erebor',
    aka: ['Erebor', 'Montaña Solitaria', 'Lonely Mountain'],
    rel: ['durins-folk', 'smaug', 'dale', 'dain', 'quest-of-erebor'],
    es: {
      name: 'Erebor, la Montaña Solitaria',
      short:
        'El reino enano bajo la Montaña Solitaria, recuperado tras la muerte del dragón Smaug.',
      long: 'El dragón Smaug lo arrebató a los Enanos y durmió sobre su tesoro durante casi dos siglos. En 2941 murió y el Pueblo de Durin volvió a casa. Hoy es un reino rico gobernado por el rey Dáin.',
    },
    en: {
      name: 'Erebor, the Lonely Mountain',
      short:
        'The Dwarf-kingdom under the Lonely Mountain, regained after the death of the dragon Smaug.',
      long: "The dragon Smaug seized it from the Dwarves and slept on its treasure for nearly two centuries. In 2941 he died and Durin's Folk came home. Today it is a rich kingdom ruled by King Dáin.",
    },
  },
  {
    id: 'dale',
    cat: 'places',
    tg: 'Dale',
    aka: ['Valle', 'Dale'],
    rel: ['bardings', 'bard', 'erebor'],
    es: {
      name: 'Valle',
      short: 'La ciudad de los Hombres a los pies de Erebor, reconstruida por el rey Bardo.',
      long: 'El dragón la arrasó hace mucho y quedó en ruinas hasta 2941. Ahora vuelve a ser un mercado bullicioso de campanas, juguetes y armas finas.',
    },
    en: {
      name: 'Dale',
      short: 'The city of Men at the feet of Erebor, rebuilt by King Bard.',
      long: 'The dragon laid it waste long ago and it lay in ruins until 2941. Now it is a bustling market again, of bells, toys and fine weapons.',
    },
  },
  {
    id: 'moria',
    cat: 'places',
    tg: 'Moria',
    aka: ['Moria', 'Khazad-dûm', 'Minas de Moria', 'Mines of Moria'],
    rel: ['durins-folk', 'misty-mountains', 'durin', 'mithril', 'balin'],
    es: {
      name: 'Moria',
      short: 'El antiguo y enorme reino enano bajo las Montañas Nubladas, perdido hace siglos.',
      long: 'Los Enanos lo llaman Khazad-dûm. Fue la mayor de sus mansiones, rica en mithril, hasta que algo terrible despertó en sus profundidades y los expulsó. Hoy es un laberinto oscuro y nadie sensato entra.',
    },
    en: {
      name: 'Moria',
      short: 'The ancient, enormous Dwarf-realm under the Misty Mountains, lost centuries ago.',
      long: 'The Dwarves call it Khazad-dûm. It was the greatest of their mansions, rich in mithril, until something terrible woke in its depths and drove them out. Today it is a dark maze and no sensible person goes in.',
    },
  },
  {
    id: 'mordor',
    cat: 'places',
    tg: 'Mordor',
    aka: ['Mordor', 'Tierra Negra', 'Black Land'],
    rel: ['sauron', 'the-shadow-returns', 'gondor'],
    es: {
      name: 'Mordor',
      short:
        'La Tierra Negra del sudeste, rodeada de montañas, donde ha regresado el Señor Oscuro.',
      long: 'Es un país de ceniza y fuego, lejísimos de Eriador. Hace pocos años el Enemigo se declaró allí abiertamente y empezó a reconstruir su torre. Su sola mención baja la voz en cualquier posada.',
    },
    en: {
      name: 'Mordor',
      short:
        'The Black Land in the south-east, ringed by mountains, where the Dark Lord has returned.',
      long: 'It is a country of ash and fire, very far from Eriador. A few years ago the Enemy openly declared himself there and began to rebuild his tower. Its very name lowers voices in any inn.',
    },
  },
  {
    id: 'gondor',
    cat: 'places',
    tg: 'Gondor',
    aka: ['Gondor', 'Reino del Sur', 'South-kingdom'],
    rel: ['dunedain', 'numenor', 'mordor', 'arnor'],
    es: {
      name: 'Gondor',
      short: 'El gran reino de los Hombres en el sur, que vigila las fronteras de Mordor.',
      long: 'Es el reino hermano de Arnor, fundado por los descendientes de Númenor, y aún se mantiene en pie. Lo gobiernan Senescales, porque su línea de reyes se extinguió hace siglos. En Eriador es casi una leyenda lejana.',
    },
    en: {
      name: 'Gondor',
      short: 'The great realm of Men in the south, standing guard on the borders of Mordor.',
      long: 'It is the sister realm of Arnor, founded by the heirs of Númenor, and it still stands. Stewards rule it, for its line of kings failed centuries ago. In Eriador it is almost a distant legend.',
    },
  },
  {
    id: 'rohan',
    cat: 'places',
    tg: 'Rohan',
    aka: ['Rohan', 'Marca de los Jinetes', 'Riddermark'],
    rel: ['gondor', 'northmen'],
    es: {
      name: 'Rohan',
      short: 'Las grandes praderas del sur, tierra de los Jinetes y de sus caballos.',
      long: 'Sus habitantes son Hombres del Norte que llegaron a caballo hace siglos y se aliaron con Gondor. Para la gente de Eriador, es un nombre de canción más que un lugar.',
    },
    en: {
      name: 'Rohan',
      short: 'The great grasslands of the south, land of the Riders and their horses.',
      long: 'Its people are Northmen who rode in centuries ago and allied with Gondor. To the folk of Eriador it is a name from songs more than a place.',
    },
  },
  {
    id: 'arnor',
    cat: 'places',
    tg: 'Arnor',
    aka: ['Arnor', 'Reino del Norte', 'North-kingdom', 'Arthedain', 'Cardolan', 'Rhudaur'],
    rel: ['dunedain', 'elendil', 'fall-of-arnor', 'fornost', 'annuminas'],
    es: {
      name: 'Arnor',
      short: 'El antiguo Reino del Norte de los Dúnedain, que abarcaba casi todo Eriador.',
      long: 'Lo fundó Elendil y fue poderoso durante siglos, hasta dividirse en tres reinos: Arthedain, Cardolan y Rhudaur. Las guerras contra Angmar los destruyeron uno a uno. Sus ruinas están por todas partes.',
      play: 'Muchas reliquias, tumbas y misterios de vuestras aventuras vienen de aquí.',
    },
    en: {
      name: 'Arnor',
      short: 'The ancient North-kingdom of the Dúnedain, which covered most of Eriador.',
      long: 'Elendil founded it and it was mighty for centuries, until it split into three realms: Arthedain, Cardolan and Rhudaur. The wars against Angmar destroyed them one by one. Its ruins are everywhere.',
      play: 'Many relics, tombs and mysteries in your adventures come from here.',
    },
  },
  {
    id: 'undying-lands',
    cat: 'places',
    tg: 'Undying Lands',
    aka: ['Tierras Imperecederas', 'Undying Lands', 'Valinor'],
    rel: ['elves', 'grey-havens', 'valar'],
    es: {
      name: 'Tierras Imperecederas',
      short: 'La tierra bendita más allá del mar del Oeste, adonde navegan los Elfos.',
      long: 'Allí viven los Valar, los poderes que gobiernan el mundo, y los Elfos que ya partieron. Ningún mortal puede ir. Para los Elfos es un hogar; para los demás, una canción triste.',
    },
    en: {
      name: 'Undying Lands',
      short: 'The blessed land beyond the western sea, where the Elves sail.',
      long: 'There dwell the Valar, the powers that govern the world, and the Elves who have already departed. No mortal may go. To the Elves it is home; to everyone else, a sad song.',
    },
  },
];
