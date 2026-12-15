/**
 * Tablero del combate en 3D (docs/09 §5): dónde va cada miniatura. Funciones puras, sin Three.js,
 * para que el paquete principal sepa el tamaño del tablero antes de cargar la escena.
 *
 * Franjas de atrás adelante (de lejos a cerca de quien mira), en el mismo orden que el escenario 2D
 * de arriba abajo: los enemigos sin trabar; cada postura, de la más adelantada a la más atrasada;
 * al final, quien ya está fuera. En cada franja, cada héroe con los enemigos trabados con él a su
 * derecha, mirándose. Si no caben en una fila, siguen en la siguiente.
 *
 * Unidades: una miniatura normal ocupa 1 de ancho. El tablero va de −width/2 a width/2 en x y de
 * 0 (el fondo, los enemigos) a depth (delante) en z: así, si aparece la franja de los que están
 * fuera, las demás no se mueven.
 */
import { TOR_STANCES, type TorFoeFamily, type TorStance } from '@gme/engine';
import type { CombatStageState, StageFoe, StageHero } from '../../table/tor/combat-state.ts';

export type BandId = 'enemies' | TorStance | 'out';
export type FigureKind = 'hero' | TorFoeFamily;
/**
 * stand: en pie. down: en el suelo pero aún en la pelea (sin Aguante, moribundo o dormido).
 * fallen: derrotado. gone: huyó, se rindió o dejó el combate.
 */
export type Pose = 'stand' | 'down' | 'fallen' | 'gone';

export interface BandLayout {
  id: BandId;
  /** Centro de la franja. */
  z: number;
  depth: number;
}

export interface Placement {
  id: string;
  side: 'hero' | 'foe';
  kind: FigureKind;
  large: boolean;
  x: number;
  z: number;
  /** Hacia dónde mira, en radianes sobre el eje vertical (0: hacia quien mira el tablero). */
  yaw: number;
  pose: Pose;
  band: BandId;
}

export interface StageLayout {
  bands: BandLayout[];
  figures: Placement[];
  width: number;
  depth: number;
  /** Ancho de la columna izquierda, donde van los nombres de las franjas. */
  margin: number;
  /** Altura de la miniatura más alta de la franja del fondo (para encuadrar). */
  backHeight: number;
}

/** Ancho de una miniatura y de una grande (trolls). */
const FIGURE = 1;
const LARGE = 1.35;
/** Hueco entre un héroe con sus enemigos y el siguiente. */
const GROUP_GAP = 0.4;
/** Ancho máximo de una fila: tres miniaturas, para que sus etiquetas no se pisen en el móvil. */
const LINE_WIDTH = 3.4;
/** Fondo de una fila (miniatura y etiqueta debajo) y lo que añade una miniatura grande. */
const LINE_DEPTH = 1.35;
const LARGE_EXTRA = 0.4;
/** Una franja vacía se queda estrecha, solo con su nombre. */
const EMPTY_DEPTH = 0.6;
const BAND_PAD = 0.2;
/** Dónde se planta la miniatura dentro de su fila (el resto es para la etiqueta). */
const FIGURE_OFFSET = 0.42;
export const BAND_MARGIN = 1.2;
const RIGHT_PAD = 0.3;

/** Inclinación de la cámara sobre el tablero (desde la horizontal). */
export const ELEVATION = (56 * Math.PI) / 180;
export const FIGURE_HEIGHT = 1;
export const LARGE_HEIGHT = 1.45;

interface Item {
  id: string;
  side: 'hero' | 'foe';
  kind: FigureKind;
  large: boolean;
  pose: Pose;
  /** Hacia dónde mira, como vector (x, z). */
  facing: readonly [number, number];
}

interface Row {
  items: { item: Item; x: number }[];
  width: number;
  large: boolean;
}

const widthOf = (item: Item): number => (item.large ? LARGE : FIGURE);

/**
 * Coloca los grupos en filas de izquierda a derecha, con `gap` entre uno y otro. Un grupo no se
 * parte si cabe entero en una fila; si no cabe ni en una vacía, sigue en la siguiente.
 */
function flow(groups: readonly (readonly Item[])[], groupGap: number): Row[] {
  const rows: Row[] = [];
  let row: Row = { items: [], width: 0, large: false };
  const push = () => {
    rows.push(row);
    row = { items: [], width: 0, large: false };
  };
  for (const group of groups) {
    const width = group.reduce((sum, item) => sum + widthOf(item), 0);
    if (row.items.length > 0 && row.width + groupGap + width > LINE_WIDTH) push();
    let gap = row.items.length > 0 ? groupGap : 0;
    for (const item of group) {
      const w = widthOf(item);
      if (row.items.length > 0 && row.width + gap + w > LINE_WIDTH) {
        push();
        gap = 0;
      }
      row.items.push({ item, x: row.width + gap + w / 2 });
      row.width += gap + w;
      row.large ||= item.large;
      gap = 0;
    }
  }
  if (row.items.length > 0) push();
  return rows;
}

/** Un número estable por id: para que cada caído quede tumbado hacia su lado. */
function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

const yawOf = ([x, z]: readonly [number, number]): number => Math.atan2(x, z);

/** Mirando a sus enemigos trabados (a la derecha), un poco vuelto hacia quien mira. */
const TOWARDS_FOES = [1, 0.55] as const;
const TOWARDS_HERO = [-1, 0.55] as const;
/** Sin trabar: el héroe mira al fondo, donde esperan los enemigos; ellos, hacia los héroes. */
const TOWARDS_ENEMIES = [0.3, -1] as const;
const TOWARDS_HEROES = [0, 1] as const;

function heroItem(hero: StageHero, engaged: boolean): Item {
  const pose: Pose = hero.state === 'left' ? 'gone' : hero.state === 'fighting' ? 'stand' : 'down';
  return {
    id: hero.id,
    side: 'hero',
    kind: 'hero',
    large: false,
    pose,
    facing: pose === 'gone' ? TOWARDS_HEROES : engaged ? TOWARDS_FOES : TOWARDS_ENEMIES,
  };
}

function foeItem(foe: StageFoe, engaged: boolean): Item {
  const pose: Pose =
    foe.status === 'active'
      ? 'stand'
      : foe.status === 'defeated' || foe.status === 'slain'
        ? 'fallen'
        : 'gone';
  return {
    id: foe.id,
    side: 'foe',
    kind: foe.family ?? 'men',
    large: foe.large,
    pose,
    facing: engaged ? TOWARDS_HERO : TOWARDS_HEROES,
  };
}

/** Las franjas y sus grupos, en el orden del escenario 2D. */
function bandGroups(state: CombatStageState): { id: BandId; groups: Item[][] }[] {
  const active = state.foes.filter((f) => f.status === 'active');
  const inFight = state.heroes.filter((h) => h.state !== 'left');
  const stances = TOR_STANCES.filter(
    (s) => s !== 'skirmish' || inFight.some((h) => h.stance === s),
  );
  const bands: { id: BandId; groups: Item[][] }[] = [
    {
      id: 'enemies',
      groups: active.filter((f) => f.engagedWith === null).map((f) => [foeItem(f, false)]),
    },
    ...stances.map((stance) => ({
      id: stance,
      groups: inFight
        .filter((h) => h.stance === stance)
        .map((hero) => {
          const foes = active.filter((f) => f.engagedWith === hero.id);
          return [heroItem(hero, foes.length > 0), ...foes.map((f) => foeItem(f, true))];
        }),
    })),
  ];
  const out = [
    ...state.heroes.filter((h) => h.state === 'left').map((h) => [heroItem(h, false)]),
    ...state.foes.filter((f) => f.status !== 'active').map((f) => [foeItem(f, false)]),
  ];
  if (out.length > 0) bands.push({ id: 'out', groups: out });
  return bands;
}

export function stageLayout(state: CombatStageState): StageLayout {
  // Solo las posturas separan grupos (cada héroe con los suyos); enemigos y caídos van en fila.
  const bands = bandGroups(state).map((band) => ({
    ...band,
    rows: flow(band.groups, band.id === 'enemies' || band.id === 'out' ? 0 : GROUP_GAP),
  }));
  const area = Math.max(LINE_WIDTH, ...bands.flatMap((b) => b.rows.map((r) => r.width)));
  const width = BAND_MARGIN + area + RIGHT_PAD;
  const rowDepth = (row: Row) => LINE_DEPTH + (row.large ? LARGE_EXTRA : 0);
  const depths = bands.map((b) =>
    b.rows.length > 0 ? b.rows.reduce((sum, r) => sum + rowDepth(r), 0) + BAND_PAD : EMPTY_DEPTH,
  );
  const depth = depths.reduce((sum, d) => sum + d, 0);
  const center = -width / 2 + BAND_MARGIN + area / 2;

  const layoutBands: BandLayout[] = [];
  const figures: Placement[] = [];
  let top = 0;
  bands.forEach((band, i) => {
    const bandDepth = depths[i] ?? EMPTY_DEPTH;
    layoutBands.push({ id: band.id, z: top + bandDepth / 2, depth: bandDepth });
    let rowTop = top + BAND_PAD / 2;
    for (const row of band.rows) {
      const z = rowTop + FIGURE_OFFSET + (row.large ? LARGE_EXTRA * 0.6 : 0);
      const left = center - row.width / 2;
      for (const { item, x } of row.items) {
        const yaw =
          item.pose === 'fallen' ? (hash(item.id) - 0.5) * Math.PI * 1.6 : yawOf(item.facing);
        figures.push({
          id: item.id,
          side: item.side,
          kind: item.kind,
          large: item.large,
          x: left + x,
          z,
          yaw,
          pose: item.pose,
          band: band.id,
        });
      }
      rowTop += rowDepth(row);
    }
    top += bandDepth;
  });

  const back = bands[0]?.rows[0];
  return {
    bands: layoutBands,
    figures,
    width,
    depth,
    margin: BAND_MARGIN,
    backHeight: back?.large ? LARGE_HEIGHT : FIGURE_HEIGHT,
  };
}

/**
 * Proporción ancho/alto del recuadro que muestra el tablero, vista con la inclinación de la cámara:
 * así el tablero lo llena sin franjas vacías. Con límites para que no quede ni una tira ni una torre.
 */
export function boardAspect(layout: StageLayout): number {
  const height =
    layout.depth * Math.sin(ELEVATION) + layout.backHeight * Math.cos(ELEVATION) + 0.35;
  return Math.min(1.9, Math.max(0.75, (layout.width + 0.3) / height));
}
