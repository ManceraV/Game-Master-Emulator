/**
 * Textos de las tablas de Strider Mode con redacción propia (política D1, docs/07): Fortuna, Mala
 * Fortuna, Episodios de Revelación, detalles de los sucesos de viaje y las palabras de la Tabla del
 * Saber. Mismos dados y estructura que el libro; las palabras y frases son nuestras.
 */
import type { JourneyEvent, LoreColumn } from '@gme/engine';
import type { Locale } from '../locale.ts';

/** Índice 0-11: Ojo, 1-10, runa. Cada entrada es `[en, es]`. */
type Twelve = readonly (readonly [en: string, es: string])[];

const FORTUNE: Twelve = [
  ['The Enemy looks elsewhere: Eye Awareness −1.', 'El Enemigo mira hacia otro lado: Ojo −1.'],
  ['You slip past a threat unnoticed.', 'Esquivas una amenaza sin que nadie lo note.'],
  [
    'Someone who could become an ally notices you.',
    'Alguien que podría ser un aliado se fija en ti.',
  ],
  ['A foe gives away where they are.', 'Un enemigo delata dónde está.'],
  ['The ground or your position favours you.', 'El terreno o la posición te favorecen.'],
  ['Your enemies stumble into trouble of their own.', 'Tus enemigos se meten solos en problemas.'],
  ['You find, or hear of, something useful.', 'Encuentras algo útil, o te enteras de dónde está.'],
  [
    'Your deed lifts spirits and steels resolve.',
    'Tu hazaña levanta el ánimo y refuerza la voluntad.',
  ],
  ['A moment of rest or safety comes your way.', 'Llega un momento de descanso o de seguridad.'],
  ['You grasp something that sheds light on your quest.', 'Comprendes algo que aclara tu misión.'],
  ['A chance arises that suits your talents.', 'Surge una ocasión hecha a tu medida.'],
  ['Help arrives from an unexpected friend.', 'Llega ayuda de un amigo inesperado.'],
];

const ILL_FORTUNE: Twelve = [
  [
    "Your deeds draw the Enemy's gaze: Eye Awareness +2.",
    'Tus actos atraen la mirada del Enemigo: Ojo +2.',
  ],
  ['You draw attention you did not want.', 'Llamas una atención que no querías.'],
  ['Someone with ill intent sees what you do.', 'Alguien con malas intenciones ve lo que haces.'],
  ['New enemies appear or are spotted.', 'Aparecen nuevos enemigos, o los divisas.'],
  ['Terrain or surroundings work against you.', 'El terreno o el entorno juegan en tu contra.'],
  ['You lack the right gear for this.', 'No llevas el equipo adecuado para esto.'],
  [
    'A treasured weapon or item is lost, broken or given up.',
    'Pierdes, rompes o sacrificas un objeto querido.',
  ],
  ['Dark thoughts or visions trouble you.', 'Te inquietan pensamientos o visiones sombríos.'],
  ['An old wound or burden returns.', 'Vuelve una vieja herida o un viejo peso.'],
  ['You realise your quest just got harder.', 'Descubres que tu misión se complica.'],
  [
    'You face a trial that goes against your nature.',
    'Te enfrentas a una prueba contraria a tu naturaleza.',
  ],
  ['A friend becomes a burden or a risk.', 'Un aliado se convierte en un estorbo o en un riesgo.'],
];

const REVELATION: Twelve = [
  [
    'Your Safe Haven is threatened from within or without.',
    'Tu Refugio corre peligro, desde dentro o desde fuera.',
  ],
  [
    'Sudden danger blocks the way: find another route.',
    'Un peligro repentino cierra el paso: busca otra ruta.',
  ],
  ['The land itself turns foul and hostile.', 'La propia tierra se corrompe y se vuelve hostil.'],
  [
    'Spies carry news of your errand to the Enemy.',
    'Espías llevan noticias de tu misión al Enemigo.',
  ],
  [
    'Servants of the Enemy spring an ambush or set a trap.',
    'Siervos del Enemigo preparan una emboscada o una trampa.',
  ],
  ['Servants of the Enemy find your trail.', 'Siervos del Enemigo dan con tu rastro.'],
  ['An important place falls to the enemy.', 'Un lugar importante cae en manos enemigas.'],
  [
    'Something you carry is cursed, or sought by a foe.',
    'Algo que llevas está maldito, o lo busca un enemigo.',
  ],
  [
    'A strong desire tempts you away from your purpose.',
    'Un deseo poderoso te tienta a apartarte de tu propósito.',
  ],
  [
    'Spiteful rumours make others fear or doubt you.',
    'Rumores malintencionados hacen que otros te teman o desconfíen.',
  ],
  ['Quarrels stir among your allies.', 'Surgen disputas entre tus aliados.'],
  ['A key ally is in danger.', 'Un aliado importante corre peligro.'],
];

const pick = (table: Twelve, entry: number, locale: Locale): string => {
  const row = table[entry];
  if (!row) return '';
  return locale === 'es' ? row[1] : row[0];
};

export function fortuneText(
  table: 'fortune' | 'illFortune',
  entry: number,
  locale: Locale,
): string {
  return pick(table === 'fortune' ? FORTUNE : ILL_FORTUNE, entry, locale);
}

export function revelationText(entry: number, locale: Locale): string {
  return pick(REVELATION, entry, locale);
}

/** Detalle de cada suceso de viaje (fila 1-6 del dado de Éxito). */
const JOURNEY_DETAILS: Readonly<Record<JourneyEvent, Twelve>> = {
  'terrible-misfortune': [
    ['Deadly encounter', 'Encuentro mortal'],
    ['A predator contests the hunt', 'Un depredador disputa la presa'],
    ['Savage storm', 'Tormenta salvaje'],
    ['Concealed danger', 'Peligro escondido'],
    ['Treacherous ground', 'Terreno traicionero'],
    ['Something follows you', 'Algo los sigue'],
  ],
  despair: [
    ['Agents of the Shadow', 'Agentes de la Sombra'],
    ['Endless downpour', 'Aguacero sin fin'],
    ['A dreadful presence', 'Una presencia aterradora'],
    ['Strength ebbs away', 'Las fuerzas flaquean'],
    ['Tainted place', 'Lugar mancillado'],
    ['Grim omen', 'Presagio funesto'],
  ],
  'ill-choices': [
    ['Wasted supplies', 'Provisiones malgastadas'],
    ['Wrong turning', 'Desvío equivocado'],
    ['Missed danger', 'Peligro inadvertido'],
    ['The prey slips away', 'La presa se escapa'],
    ['Bewildering land', 'Paraje desconcertante'],
    ['Restless dreams', 'Sueños inquietos'],
  ],
  mishap: [
    ['Scarce game', 'Caza escasa'],
    ['Lost bearings', 'Rumbo perdido'],
    ['Blocked way', 'Camino cortado'],
    ['Wary prey', 'Presa esquiva'],
    ['Broken ground', 'Terreno abrupto'],
    ['Roaming foes', 'Enemigos errantes'],
  ],
  'short-cut': [
    ['Animal track', 'Senda de animales'],
    ['Hidden way', 'Paso escondido'],
    ['Useful tracks', 'Huellas útiles'],
    ['A beast shows the way', 'Un animal marca el camino'],
    ['Kind weather', 'Buen tiempo'],
    ['Known landmark', 'Hito conocido'],
  ],
  'chance-meeting': [
    ['Solitary hunter', 'Cazador solitario'],
    ['Another wayfarer', 'Otro caminante'],
    ['Silent observer', 'Observador silencioso'],
    ['Proud creature', 'Criatura altiva'],
    ['Hidden camp', 'Campamento oculto'],
    ['Fortunate company', 'Compañía afortunada'],
  ],
  'joyful-sight': [
    ['Wondrous creatures', 'Criaturas prodigiosas'],
    ['Breathtaking view', 'Vista sobrecogedora'],
    ['Kindly spirit', 'Ser benévolo'],
    ['Plentiful food', 'Comida abundante'],
    ['Old monument', 'Monumento antiguo'],
    ['A peaceful refuge', 'Un refugio en paz'],
  ],
};

export function journeyDetailText(event: JourneyEvent, row: number, locale: Locale): string {
  return pick(JOURNEY_DETAILS[event], row - 1, locale);
}

/**
 * Palabras de la Tabla del Saber: por columna, 12 secciones (Ojo, 1-10, runa) de 6 palabras
 * (dado de Éxito). Listas propias: el Ojo tiende a lo siniestro y la runa a lo luminoso.
 */
const LORE: Readonly<Record<LoreColumn, { en: string[][]; es: string[][] }>> = {
  action: {
    en: [
      ['Betray', 'Corrupt', 'Ensnare', 'Devour', 'Deceive', 'Torment'],
      ['Abandon', 'Hide', 'Flee', 'Lose', 'Forget', 'Wither'],
      ['Break', 'Burn', 'Steal', 'Scatter', 'Wound', 'Ruin'],
      ['Hunt', 'Chase', 'Watch', 'Stalk', 'Trap', 'Ambush'],
      ['Seek', 'Explore', 'Follow', 'Cross', 'Climb', 'Wander'],
      ['Ask', 'Bargain', 'Promise', 'Warn', 'Reveal', 'Conceal'],
      ['Build', 'Mend', 'Gather', 'Carry', 'Plant', 'Forge'],
      ['Guard', 'Shelter', 'Escort', 'Hold', 'Wait', 'Endure'],
      ['Learn', 'Remember', 'Read', 'Study', 'Discover', 'Understand'],
      ['Celebrate', 'Sing', 'Share', 'Feast', 'Welcome', 'Rest'],
      ['Lead', 'Inspire', 'Unite', 'Rally', 'Honour', 'Free'],
      ['Heal', 'Restore', 'Kindle', 'Bless', 'Redeem', 'Protect'],
    ],
    es: [
      ['Traicionar', 'Corromper', 'Atrapar', 'Devorar', 'Engañar', 'Atormentar'],
      ['Abandonar', 'Esconder', 'Huir', 'Perder', 'Olvidar', 'Marchitar'],
      ['Romper', 'Quemar', 'Robar', 'Dispersar', 'Herir', 'Arruinar'],
      ['Cazar', 'Perseguir', 'Vigilar', 'Acechar', 'Apresar', 'Emboscar'],
      ['Buscar', 'Explorar', 'Seguir', 'Cruzar', 'Escalar', 'Vagar'],
      ['Preguntar', 'Negociar', 'Prometer', 'Advertir', 'Revelar', 'Ocultar'],
      ['Construir', 'Reparar', 'Reunir', 'Cargar', 'Sembrar', 'Forjar'],
      ['Custodiar', 'Cobijar', 'Escoltar', 'Sostener', 'Aguardar', 'Soportar'],
      ['Aprender', 'Recordar', 'Leer', 'Estudiar', 'Descubrir', 'Comprender'],
      ['Celebrar', 'Cantar', 'Compartir', 'Festejar', 'Acoger', 'Descansar'],
      ['Guiar', 'Inspirar', 'Unir', 'Arengar', 'Honrar', 'Liberar'],
      ['Sanar', 'Restaurar', 'Encender', 'Bendecir', 'Redimir', 'Proteger'],
    ],
  },
  aspect: {
    en: [
      ['Cursed', 'Shadowed', 'Cruel', 'Poisoned', 'Hollow', 'Ghastly'],
      ['Broken', 'Lost', 'Forsaken', 'Ruined', 'Cold', 'Silent'],
      ['Dangerous', 'Wild', 'Sharp', 'Stormy', 'Hungry', 'Fierce'],
      ['Hidden', 'Strange', 'Secret', 'Veiled', 'Twisted', 'Faded'],
      ['Old', 'Weathered', 'Grey', 'Rough', 'Heavy', 'Slow'],
      ['Common', 'Simple', 'Humble', 'Small', 'Plain', 'Quiet'],
      ['Busy', 'Swift', 'Bright', 'Warm', 'Green', 'Fresh'],
      ['Strong', 'Tall', 'Proud', 'Stern', 'Deep', 'Vast'],
      ['Wise', 'Ancient', 'Learned', 'Patient', 'Careful', 'Clever'],
      ['Merry', 'Friendly', 'Generous', 'Welcoming', 'Lively', 'Rich'],
      ['Noble', 'Brave', 'Loyal', 'True', 'Fair', 'Elven'],
      ['Blessed', 'Radiant', 'Hopeful', 'Healing', 'Pure', 'Golden'],
    ],
    es: [
      ['Maldito', 'Ensombrecido', 'Cruel', 'Envenenado', 'Vacío', 'Espantoso'],
      ['Roto', 'Perdido', 'Desamparado', 'Arruinado', 'Frío', 'Silencioso'],
      ['Peligroso', 'Salvaje', 'Afilado', 'Tormentoso', 'Hambriento', 'Feroz'],
      ['Oculto', 'Extraño', 'Secreto', 'Velado', 'Retorcido', 'Desvaído'],
      ['Viejo', 'Curtido', 'Gris', 'Áspero', 'Pesado', 'Lento'],
      ['Corriente', 'Sencillo', 'Humilde', 'Pequeño', 'Llano', 'Tranquilo'],
      ['Bullicioso', 'Veloz', 'Luminoso', 'Cálido', 'Verde', 'Fresco'],
      ['Fuerte', 'Alto', 'Orgulloso', 'Severo', 'Profundo', 'Vasto'],
      ['Sabio', 'Antiguo', 'Erudito', 'Paciente', 'Cuidadoso', 'Astuto'],
      ['Alegre', 'Amistoso', 'Generoso', 'Acogedor', 'Animado', 'Rico'],
      ['Noble', 'Valiente', 'Leal', 'Fiel', 'Hermoso', 'Élfico'],
      ['Bendito', 'Radiante', 'Esperanzado', 'Sanador', 'Puro', 'Dorado'],
    ],
  },
  focus: {
    en: [
      ['Shadow', 'Ring', 'Darkness', 'Spy', 'Fear', 'Treachery'],
      ['Grave', 'Ruin', 'Hunger', 'Exile', 'Debt', 'Loss'],
      ['Orc', 'Wolf', 'Troll', 'Spider', 'Bandit', 'Fire'],
      ['Path', 'River', 'Bridge', 'Forest', 'Hill', 'Cave'],
      ['Weather', 'Season', 'Night', 'Mist', 'Wind', 'Stone'],
      ['Village', 'Inn', 'Farm', 'Market', 'Road', 'Ferry'],
      ['Traveller', 'Merchant', 'Hunter', 'Child', 'Elder', 'Messenger'],
      ['Weapon', 'Map', 'Letter', 'Key', 'Treasure', 'Horse'],
      ['Lore', 'Song', 'Rumour', 'Riddle', 'Name', 'Prophecy'],
      ['Kin', 'Friendship', 'Oath', 'Gift', 'Home', 'Trust'],
      ['King', 'Lord', 'Ranger', 'Wizard', 'Elf', 'Dwarf'],
      ['Light', 'Star', 'Dawn', 'Mercy', 'Healing', 'Spring'],
    ],
    es: [
      ['Sombra', 'Anillo', 'Oscuridad', 'Espía', 'Miedo', 'Traición'],
      ['Tumba', 'Ruina', 'Hambre', 'Exilio', 'Deuda', 'Pérdida'],
      ['Orco', 'Lobo', 'Trol', 'Araña', 'Bandido', 'Fuego'],
      ['Sendero', 'Río', 'Puente', 'Bosque', 'Colina', 'Cueva'],
      ['Clima', 'Estación', 'Noche', 'Niebla', 'Viento', 'Piedra'],
      ['Aldea', 'Posada', 'Granja', 'Mercado', 'Camino', 'Balsa'],
      ['Viajero', 'Mercader', 'Cazador', 'Niño', 'Anciano', 'Mensajero'],
      ['Arma', 'Mapa', 'Carta', 'Llave', 'Tesoro', 'Caballo'],
      ['Saber', 'Canción', 'Rumor', 'Acertijo', 'Nombre', 'Profecía'],
      ['Parientes', 'Amistad', 'Juramento', 'Regalo', 'Hogar', 'Confianza'],
      ['Rey', 'Señor', 'Montaraz', 'Mago', 'Elfo', 'Enano'],
      ['Luz', 'Estrella', 'Alba', 'Piedad', 'Curación', 'Primavera'],
    ],
  },
};

/** Palabra de la Tabla del Saber: sección 0-11 (Ojo, 1-10, runa) y fila 1-6. */
export function loreWord(column: LoreColumn, section: number, row: number, locale: Locale): string {
  return LORE[column][locale][section]?.[row - 1] ?? '';
}

/** Para los tests: todas las palabras de una columna e idioma. */
export function loreWords(column: LoreColumn, locale: Locale): readonly string[][] {
  return LORE[column][locale];
}
