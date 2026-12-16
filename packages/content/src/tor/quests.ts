/**
 * Misiones de Mecenas de Strider Mode (pp. 5-7): seis por Mecenas, una por cara del dado de Éxito.
 * Cada una tiene el encargo y sus preguntas abiertas, que la mesa responde al imaginar cómo se lo
 * pide el Mecenas. Redacción propia y breve, con la misma estructura que el libro (D1).
 */
import { TOR_QUEST_COUNT, type TorPatron } from '@gme/engine';
import type { Locale } from '../locale.ts';

export interface TorQuestText {
  /** El encargo, en una frase. */
  task: string;
  /** Preguntas abiertas: lo que la mesa decide (o inspira con las tablas) al aceptarla. */
  questions: readonly string[];
}

type QuestTable = Readonly<Record<TorPatron, readonly (readonly [string, readonly string[]])[]>>;

const ES: QuestTable = {
  balin: [
    [
      'En unas tierras de los Enanos corren rumores oscuros: averiguar qué los causa.',
      ['¿Qué es esa Sombra que nadie sabe nombrar, y dónde se esconde?'],
    ],
    [
      'Un arma rota podría servir de nuevo contra el Enemigo: llevarla a quien sepa repararla.',
      ['¿Qué arma es?', '¿Quién conserva el arte de forjarla otra vez?'],
    ],
    [
      'Explorar unas ruinas de los Enanos que guardan secretos, y armas contra la Sombra.',
      ['¿Qué fueron esas ruinas?', '¿Qué tesoros quedan en ellas?'],
    ],
    [
      'Un compañero valiente cayó luchando contra el Enemigo, y llevaba algo que necesitamos.',
      ['¿Quién era?', '¿Qué llevaba consigo que tanto importa?'],
    ],
    [
      'Una fortaleza de los Enanos ha caído en manos del Enemigo: descubrir qué pasa dentro.',
      ['¿Quién manda a esas criaturas?', '¿Cómo han profanado el lugar?'],
    ],
    [
      'Un capitán del Enemigo gana poder y seguidores: averiguar quién es antes de que sea tarde.',
      ['¿Quién es esa figura en la sombra?', '¿Cómo ha reunido a los suyos?'],
    ],
  ],
  bilbo: [
    ['Bilbo desea un manjar raro: conseguírselo.', ['¿Qué manjar es?', '¿Dónde se encuentra?']],
    [
      'Recorrer una comarca y apuntar sus lugares notables para un mapa.',
      ['¿Qué ha cambiado en esas tierras desde los mapas viejos?'],
    ],
    [
      'Llevar una carta importante por caminos cada vez más peligrosos.',
      ['¿Qué dice la carta?', '¿A quién hay que entregarla?'],
    ],
    [
      'Un texto antiguo resiste a todos los que intentan leerlo: encontrar quién puede.',
      ['¿Qué clase de texto es?', '¿Quién sabe lo bastante para traducirlo?'],
    ],
    [
      'El Enemigo tiene un mapa que importa mucho: recuperarlo o descubrir qué muestra.',
      ['¿Qué secretos guarda el mapa?', '¿Por qué es tan valioso?'],
    ],
    [
      'Ha vuelto a aparecer un objeto de gran valor: encontrarlo antes que el Enemigo.',
      ['¿Qué objeto es?', '¿Por qué no puede caer en sus manos?'],
    ],
  ],
  cirdan: [
    [
      'A los Puertos les faltan materiales para los barcos y el Enemigo se acerca: llevárselos.',
      ['¿Qué hace falta para construir los barcos?', '¿De dónde sale?'],
    ],
    [
      'Un viejo enemigo de los Elfos ha vuelto a mostrarse.',
      ['¿Quién es?', '¿Qué rencor guarda contra los Elfos?'],
    ],
    [
      'Viajar hasta una almenara lejana y volver a encender su fuego, para dar esperanza.',
      ['¿Qué presencia oscura intenta impedirlo?'],
    ],
    [
      'Los mensajes de Círdan acaban en manos del Enemigo: descubrir qué les pasa a los mensajeros.',
      ['¿Qué suerte corren?', '¿Quién los intercepta?'],
    ],
    [
      'Un siervo del Enemigo lleva un objeto muy preciado por los Elfos: quitárselo.',
      ['¿Qué criatura es?', '¿Para qué quiere el objeto?'],
    ],
    [
      'Los barcos de los Puertos Grises se hacen con una madera sagrada, y los árboles enferman.',
      ['¿Qué mal los corrompe?', '¿Cómo se cura?'],
    ],
  ],
  gandalf: [
    [
      'Llevar buenas noticias a un pueblo aislado que necesita esperanza.',
      ['¿Dónde está ese pueblo?', '¿Qué noticias le llevan?'],
    ],
    [
      'Avisar a un aliado de confianza de los movimientos del Enemigo.',
      ['¿Quién es ese aliado?', '¿Cómo puede ayudar?'],
    ],
    [
      'Alguien se ofrece como aliado: ganarse su confianza.',
      ['¿Quién es?', '¿Qué pide a cambio de su ayuda?'],
    ],
    [
      'Gandalf no ve claro el camino: capturar a un siervo del Enemigo para interrogarlo.',
      ['¿A quién hay que capturar?', '¿Qué sabe?'],
    ],
    [
      'El Enemigo prepara un arma terrible: averiguar qué es.',
      ['¿Qué arma es?', '¿Quién la empuñará?'],
    ],
    [
      'La Sombra ha apresado a un aliado: rescatarlo.',
      ['¿Quién es?', '¿Dónde lo tienen encerrado?'],
    ],
  ],
  gilraen: [
    [
      'Un Montaraz ha desaparecido: encontrarlo.',
      ['¿Qué le ha pasado?', '¿Dónde se le vio por última vez?'],
    ],
    [
      'Un siervo poderoso del Enemigo ronda cerca y persigue a los Montaraces.',
      ['¿Quién es?', '¿Por qué va a por ellos?'],
    ],
    [
      'Patrullas del Enemigo asaltan a mercaderes y carros en el camino.',
      ['¿Quién las dirige?', '¿Qué buscan?'],
    ],
    [
      'La Sombra ha puesto los ojos en un poblado: averiguar por qué.',
      ['¿Qué tiene de especial ese lugar?'],
    ],
    [
      'Siervos monstruosos del Enemigo avanzan, y llevan armas extrañas.',
      ['¿Qué armas llevan?', '¿De dónde las sacaron?'],
    ],
    [
      'Un refugio de Montaraces lejano ha dejado de dar noticias.',
      ['¿Qué les ha pasado a quienes vivían allí?'],
    ],
  ],
  'tom-and-goldberry': [
    [
      'Las criaturas del bosque sufren una enfermedad oscura: encontrar el remedio.',
      ['¿Qué mal es?', '¿Qué ingrediente raro lo cura?'],
    ],
    ['Un manantial sagrado se ha vuelto negro.', ['¿Qué lo envenena?', '¿Qué criatura lo guarda?']],
    [
      'Escoltar a unos viajeros por tierras salvajes.',
      ['¿Quiénes son?', '¿Qué misión importante llevan?'],
    ],
    ['La Sombra corrompe un lugar sagrado.', ['¿Qué lugar es?', '¿Qué presencia lo ensucia?']],
    [
      'Una flor rara ha vuelto a abrirse después de muchos años: protegerla o llevarla a quien la necesita.',
      ['¿Qué planta es?', '¿Por qué importa tanto?'],
    ],
    [
      'Algo maligno anida en un árbol antiguo y sagrado.',
      ['¿Qué es esa sombra?', '¿Se puede expulsar?'],
    ],
  ],
};

const EN: QuestTable = {
  balin: [
    [
      'Dark rumours trouble a Dwarven land: find out what is behind them.',
      ['What is this Shadow that no one can name, and where does it hide?'],
    ],
    [
      'A broken weapon could serve against the Enemy again: take it to someone who can mend it.',
      ['What is the weapon?', 'Who still has the craft to forge it anew?'],
    ],
    [
      'Explore Dwarven ruins that keep secrets, and weapons against the Shadow.',
      ['What were these ruins once?', 'What treasures remain inside?'],
    ],
    [
      'A brave companion fell fighting the Enemy, and carried something we need.',
      ['Who were they?', 'What did they carry that matters so much?'],
    ],
    [
      'A Dwarven hold has fallen to the Enemy: learn what is happening inside.',
      ['Who commands those creatures?', 'How have they defiled the place?'],
    ],
    [
      'A captain of the Enemy gathers power and followers: learn who it is before it is too late.',
      ['Who is this shadowy figure?', 'How has it gathered its people?'],
    ],
  ],
  bilbo: [
    [
      'Bilbo longs for a rare delicacy: get it for him.',
      ['What delicacy is it?', 'Where can it be found?'],
    ],
    [
      'Travel a region and note its landmarks for a map.',
      ['What has changed there since the old maps were drawn?'],
    ],
    [
      'Carry an important letter along roads that grow ever more dangerous.',
      ['What does the letter say?', 'Who must receive it?'],
    ],
    [
      'An ancient text defeats everyone who tries to read it: find who can.',
      ['What kind of text is it?', 'Who knows enough to translate it?'],
    ],
    [
      'The Enemy holds a map that matters: recover it, or learn what it shows.',
      ['What secrets does the map keep?', 'Why is it so valuable?'],
    ],
    [
      'An object of great worth has turned up again: find it before the Enemy does.',
      ['What is the object?', 'Why must it not fall into the Enemy’s hands?'],
    ],
  ],
  cirdan: [
    [
      'The Havens run short of what their ships need, and the Enemy draws near: bring it to them.',
      ['What is needed to build the ships?', 'Where does it come from?'],
    ],
    [
      'An old enemy of the Elves has shown itself again.',
      ['Who is it?', 'What grudge does it hold against the Elves?'],
    ],
    [
      'Travel to a distant beacon and light its fire again, to give hope.',
      ['What dark presence tries to stop it?'],
    ],
    [
      'Círdan’s messages end up in the Enemy’s hands: find out what happens to the messengers.',
      ['What fate befalls them?', 'Who intercepts them?'],
    ],
    [
      'A servant of the Enemy carries an object the Elves hold dear: take it back.',
      ['What creature is it?', 'Why does it want the object?'],
    ],
    [
      'The ships of the Grey Havens are built from sacred wood, and the trees are sickening.',
      ['What evil corrupts them?', 'How can it be cured?'],
    ],
  ],
  gandalf: [
    [
      'Bring good news to an isolated village that needs hope.',
      ['Where is the village?', 'What news do you bring?'],
    ],
    [
      'Warn a trusted ally about the Enemy’s movements.',
      ['Who is the ally?', 'How can they help?'],
    ],
    [
      'Someone offers to be an ally: win their trust.',
      ['Who are they?', 'What do they ask in return for their help?'],
    ],
    [
      'Gandalf cannot see the way clearly: capture a servant of the Enemy to question it.',
      ['Whom must you capture?', 'What does it know?'],
    ],
    [
      'The Enemy is preparing a terrible weapon: find out what it is.',
      ['What is the weapon?', 'Who will wield it?'],
    ],
    ['The Shadow has taken an ally prisoner: rescue them.', ['Who is it?', 'Where are they held?']],
  ],
  gilraen: [
    [
      'A Ranger has gone missing: find them.',
      ['What has become of them?', 'Where were they last seen?'],
    ],
    [
      'A powerful servant of the Enemy prowls nearby and hunts the Rangers.',
      ['Who is it?', 'Why does it hunt them?'],
    ],
    [
      'Enemy patrols raid merchants and wagons on the road.',
      ['Who leads them?', 'What are they after?'],
    ],
    [
      'The Shadow has set its eye on a settlement: find out why.',
      ['What makes that place special?'],
    ],
    [
      'Monstrous servants of the Enemy are advancing, carrying strange weapons.',
      ['What weapons do they carry?', 'Where did they get them?'],
    ],
    ['A distant Rangers’ refuge has gone silent.', ['What has happened to those who dwelt there?']],
  ],
  'tom-and-goldberry': [
    [
      'The creatures of the wild suffer a dark sickness: find the cure.',
      ['What sickness is it?', 'What rare ingredient cures it?'],
    ],
    ['A sacred spring has turned black.', ['What poisons it?', 'What creature guards it?']],
    [
      'Escort a group of travellers through the wild.',
      ['Who are they?', 'What important errand do they carry?'],
    ],
    ['The Shadow corrupts a sacred place.', ['What place is it?', 'What presence fouls it?']],
    [
      'A rare flower has bloomed again after many years: protect it, or bring it to those who need it.',
      ['What plant is it?', 'Why does it matter so much?'],
    ],
    [
      'Something evil nests in an ancient, sacred tree.',
      ['What is this shadow?', 'Can it be driven out?'],
    ],
  ],
};

const TABLES: Readonly<Record<Locale, QuestTable>> = { es: ES, en: EN };

/** La misión `number` (1-6) del Mecenas, en el idioma pedido. */
export function torQuest(patron: TorPatron, number: number, locale: Locale): TorQuestText {
  const row = TABLES[locale][patron][number - 1];
  if (!row || number < 1 || number > TOR_QUEST_COUNT) {
    return { task: locale === 'es' ? `Misión ${number}` : `Quest ${number}`, questions: [] };
  }
  return { task: row[0], questions: row[1] };
}
