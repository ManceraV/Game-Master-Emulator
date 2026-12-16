# 2. Especificación del motor de reglas (`packages/engine`)

Este documento convierte las mecánicas de *Mythic GME 2e* en algoritmos implementables. Es la fuente de verdad para `packages/engine` y para sus tests. Las referencias son a páginas impresas del libro.

## 2.0 Convenciones

### Pureza y aleatoriedad

El motor es **puro**: no hace IO, no lee la hora, no accede a la base de datos. Toda la aleatoriedad entra por una interfaz:

```ts
interface Rng {
  /** Entero uniforme en [1, sides]. Sin sesgo de módulo. */
  die(sides: number): number;
}
// Producción: CSPRNG (node:crypto randomInt). Tests: PRNG con semilla (p. ej. xoshiro128**).
```

Un d100 se modela como `die(100)` (1–100; el "00" del dado físico es 100). Un d10 físico se modela como `die(10)` (1–10).

### Resultado con traza

Toda operación devuelve el valor, las tiradas hechas y la traza que explica cómo se llegó a él:

```ts
interface Outcome<T> {
  value: T;
  rolls: DiceRoll[];      // { die: 'd100' | 'd10' | 'd4' | ..., result: number, purpose: string }
  trace: TraceStep[];     // pasos en orden
}

interface TraceStep {
  rule: RuleId;           // p. ej. 'FATE.CHART.LOOKUP' (catálogo en §2.13)
  params: Record<string, string | number | boolean | null>;
  // El texto lo pone la capa de presentación (i18n) a partir de rule + params.
}
```

La traza es la base de la transparencia: la web la muestra en "¿Por qué?" y el MCP la devuelve a la IA. El motor nunca genera prosa; solo `rule` + `params`.

### Entrada manual de dados

Cada operación acepta tiradas proporcionadas (`providedRolls`) para quien prefiera dados físicos. El resultado se marca como `source: 'manual'` y el registro lo distingue de `source: 'server'` (ver seguridad en el doc 1).

### Ajustes de reglas

Mythic es modular (p. 123). Las variantes se eligen por campaña y se pueden sobrescribir por aventura:

```ts
interface RuleSettings {
  fateMethod: 'chart' | 'check';                              // p. 18, 25
  chaosFlavor: 'standard' | 'mid' | 'low' | 'none';           // p. 147
  chaosAdjustment: 'standard' | 'revertToMean' | 'random';    // p. 114
  eventFocusPolicy: 'alwaysRoll' | 'freeChoice' | 'onePerFiveScenes'; // p. 43
  onEmptyListLine: 'ask' | 'reroll';                          // p. 45
  sceneBoundaries: 'interest' | 'timeOrLocation' | 'narrativeShift' | 'mood'; // p. 188 (solo guía en la UI)
  perilPoints: { enabled: boolean; quantity: number; replenishEachSession: boolean }; // p. 170
  preparedAdventure: { enabled: boolean; diminisher?: string }; // p. 156
  startingChaosFactor: number;                                // 5 por defecto (p. 10)
}
```

Valores por defecto: `chart`, `standard`, `standard`, `alwaysRoll`, `ask`, `interest`, Peril Points desactivados (2, sin reposición si se activan), sin aventura preparada, CF inicial 5.

---

## 2.1 Preguntas de Destino con la Fate Chart (p. 17–24)

**Entrada:** pregunta (texto), probabilidad (`Odds`), Factor de Caos actual (`cf`, 1–9), ajustes.

Las 9 probabilidades, en orden de índice:

| idx | Odds | Modificador Fate Check |
|-----|------|------------------------|
| 0 | Impossible | −5 |
| 1 | Nearly Impossible | −4 |
| 2 | Very Unlikely | −2 |
| 3 | Unlikely | −1 |
| 4 | 50/50 | 0 |
| 5 | Likely | +1 |
| 6 | Very Likely | +2 |
| 7 | Nearly Certain | +4 |
| 8 | Certain | +5 |

### La tabla como escalera

La Fate Chart del libro (p. 19) es una única escalera de 13 peldaños recorrida en diagonal. Cada celda tiene tres números: umbral de Sí excepcional, umbral de Sí y umbral de No excepcional.

```ts
const LADDER = [
  { exYes: null, yes: 1,  exNo: 81 },   // 0   ("X 1 81")
  { exYes: 1,    yes: 5,  exNo: 82 },   // 1
  { exYes: 2,    yes: 10, exNo: 83 },   // 2
  { exYes: 3,    yes: 15, exNo: 84 },   // 3
  { exYes: 5,    yes: 25, exNo: 86 },   // 4
  { exYes: 7,    yes: 35, exNo: 88 },   // 5
  { exYes: 10,   yes: 50, exNo: 91 },   // 6
  { exYes: 13,   yes: 65, exNo: 94 },   // 7
  { exYes: 15,   yes: 75, exNo: 96 },   // 8
  { exYes: 17,   yes: 85, exNo: 98 },   // 9
  { exYes: 18,   yes: 90, exNo: 99 },   // 10
  { exYes: 19,   yes: 95, exNo: 100 },  // 11
  { exYes: 20,   yes: 99, exNo: null }, // 12  ("20 99 x")
] as const;

const cell = (oddsIdx: number, effectiveCf: number) =>
  LADDER[clamp(oddsIdx + effectiveCf - 3, 0, 12)];
```

Comprobado contra todas las celdas de la tabla impresa: por ejemplo, 50/50 con CF 5 → peldaño 6 (10/50/91); Certain con CF 1 → peldaño 6; Impossible con CF 1–3 → peldaño 0.

### Sabores de caos (p. 147–148)

Las tablas Mid-, Low- y No-Chaos son la misma escalera con el CF **comprimido**. No hacen falta tablas aparte:

| CF real | standard | mid | low | none |
|---------|----------|-----|-----|------|
| 1 | 1 | 3 | 4 | 5 |
| 2 | 2 | 4 | 4 | 5 |
| 3 | 3 | 4 | 5 | 5 |
| 4 | 4 | 5 | 5 | 5 |
| 5 | 5 | 5 | 5 | 5 |
| 6 | 6 | 5 | 5 | 5 |
| 7 | 7 | 6 | 5 | 5 |
| 8 | 8 | 6 | 6 | 5 |
| 9 | 9 | 7 | 6 | 5 |

(`effectiveCf`. Verificado contra las tablas de las p. 221–222.)

**Importante:** el sabor solo afecta a la consulta de la tabla y a los modificadores. La detección de Evento Aleatorio y la prueba de escena siguen usando el **CF real** (p. 148).

### Resolución

1. `r = die(100)`.
2. `c = cell(oddsIdx, effectiveCf)`.
3. Respuesta:
   - `r ≤ c.yes` → **Sí**; además, si `c.exYes != null && r ≤ c.exYes` → **Sí excepcional**.
   - `r > c.yes` → **No**; además, si `c.exNo != null && r ≥ c.exNo` → **No excepcional**.
4. Evento Aleatorio: `r ∈ {11,22,…,99}` y `r / 11 ≤ cf` (CF real). El 100 nunca lo dispara.
5. Si hay evento, se encadena la generación de §2.4 con contexto = la pregunta.

Traza típica: `FATE.ODDS{odds:'Likely'}`, `FATE.CHART.LOOKUP{cf:6, effectiveCf:6, exYes:15, yes:75, exNo:96}`, `DICE{d100:42}`, `FATE.ANSWER{answer:'yes'}`, `FATE.RANDOM_EVENT.CHECK{doubles:false}`.

### Significado de las respuestas (p. 24)

| Respuesta | Interpretación (redacción propia) |
|-----------|-----------------------------------|
| Sí | Se confirma la expectativa. |
| Sí excepcional | Se confirma y va más allá. |
| No | No; ocurre lo siguiente más esperable. |
| No excepcional | Lo contrario del Sí, o lo contrario intensificado. |

---

## 2.2 Fate Check (2d10) (p. 25–26)

1. `a = die(10)`, `b = die(10)`.
2. `total = a + b + oddsMod + chaosMod(effectiveCf)`, donde `chaosMod = {1:-5, 2:-4, 3:-2, 4:-1, 5:0, 6:+1, 7:+2, 8:+4, 9:+5}`. Los modificadores Mid/Low de la p. 222 salen solos al aplicar `effectiveCf`.
3. Respuesta: `total ≥ 11` → Sí; `18 ≤ total ≤ 20` → Sí excepcional; `total ≤ 10` → No; `2 ≤ total ≤ 4` → No excepcional. **Fuera de esos rangos no hay excepcional** (un 22 es Sí normal, un 1 es No normal).
4. Evento Aleatorio: `a === b && a ≤ cf` (CF real). Un doble 10 nunca lo dispara.

Caso dorado del libro (p. 26): Nearly Impossible (−4), CF 6 (+1), dados 3 y 3 → total 3 → **No excepcional** + **Evento Aleatorio**.

---

## 2.3 Preguntas de Destino como regla del RPG (p. 28–30, 196)

Bandera `asRpgRule: true`:

- Se usa CF = 5 para la consulta, sea cual sea el real.
- `degreesOfSuccess: false` (opcional) convierte los excepcionales en Sí/No normales.
- Si sale un Evento Aleatorio se informa como `suppressed: true` ("ignorado salvo que tenga sentido") y la UI ofrece generarlo de todas formas.

---

## 2.4 Eventos Aleatorios (p. 35–53)

Un evento se compone de **Contexto** (texto libre: la pregunta o la escena que lo provocó), **Foco** y **Significado**.

### Foco

Tabla estándar (d100, p. 37):

| d100 | Foco | Requiere lista |
|------|------|----------------|
| 1–5 | Remote Event | — |
| 6–10 | Ambiguous Event | — |
| 11–20 | New NPC | — |
| 21–40 | NPC Action | Personajes |
| 41–45 | NPC Negative | Personajes |
| 46–50 | NPC Positive | Personajes |
| 51–55 | Move Toward A Thread | Hilos |
| 56–65 | Move Away From A Thread | Hilos |
| 66–70 | Close A Thread | Hilos |
| 71–80 | PC Negative | (elige PJ si hay varios) |
| 81–85 | PC Positive | (elige PJ si hay varios) |
| 86–100 | Current Context | — |

Tabla para aventuras preparadas (p. 164): 1–20 Adventure Feature (lista de Features), 21–40 NPC Action, 41–50 NPC Negative, 51–55 NPC Positive, 56–70 PC Negative, 71–80 PC Positive, 81–100 Current Context.

Reglas:

- **Lista vacía** (p. 44): si el foco requiere una lista sin elementos, el foco pasa a Current Context. Traza: `EVENT.FOCUS.EMPTY_LIST_FALLBACK`.
- **Elegir el foco** (p. 42–43), según `eventFocusPolicy`:
  - `alwaysRoll`: siempre se tira.
  - `freeChoice`: el usuario puede elegir siempre.
  - `onePerFiveScenes`: una elección por bloque de escenas 1–5, 6–10, 11–15… El estado `focusChoiceUsedInWindow` vive en la aventura.
  - La UI muestra la tabla "Choosing the Event Focus" (p. 198) como ayuda para decidir.
- Si el foco requiere una lista, se tira en ella (§2.6) y el elemento elegido entra en el resultado.

### Significado

Ver §2.5. Por defecto la UI sugiere una tabla según el foco (acción → Actions; PNJ nuevo → Characters o Descriptions), pero el usuario elige.

---

## 2.5 Meaning Tables (p. 46–53, 84–105)

Tres familias, todas d100:

| Familia | Estructura | Tirada |
|---------|------------|--------|
| Actions | Dos tablas (Action 1, Action 2) | 1d100 en cada una → par de palabras |
| Descriptions | Dos tablas (Descriptor 1, Descriptor 2) | 1d100 en cada una |
| Elements | Una tabla temática | 1d100 dos veces en la misma tabla |

El libro trae 45 tablas Elements (Adventure Tone, Alien Species Descriptors, Animal Actions, Army Descriptors, Cavern Descriptors, Characters, Character Actions Combat/General, Character Appearance/Background/Conversations/Descriptors/Identity/Motivations/Personality/Skills/Traits & Flaws, City, Civilization, Creature Abilities/Descriptors, Cryptic Message, Curses, Domicile, Dungeon Descriptors/Traps, Forest, Gods, Legends, Locations, Magic Item, Mutation, Names, Noble House, Objects, Plot Twists, Powers, Scavenging Results, Smells, Sounds, Spell Effects, Starship, Terrain, Undead, Visions & Dreams).

**El motor no incluye contenido.** Recibe la tabla como dato:

```ts
interface MeaningTable {
  id: string;                     // 'core.actions', 'pack.user123.dungeon-traps'
  family: 'actions' | 'descriptions' | 'elements';
  columns: [string[]] | [string[], string[]];   // 1 o 2 columnas de 100 entradas
  locale: string;
  packId: string; packVersion: string;
}
```

- **Doble resultado** (p. 50): en Elements, si las dos tiradas dan la misma palabra → `doubled: true` ("interpretar con más intensidad").
- **4W para la primera escena** (p. 64, 188): Who = Characters, What = Actions, Where = Locations, Why = Actions. Se pueden añadir How y When.

Contenido: el pack privado `mythic-2e` se genera desde el PDF del usuario ([D1](04-decisiones-abiertas.md#d1)); los tests del motor usan tablas sintéticas.

---

## 2.6 Listas (Hilos, Personajes, Features) (p. 44–46, 60–62, 111–113, 166–169)

### Estructura

Cada lista tiene **25 renglones en 5 secciones de 5**. Un elemento puede ocupar **hasta 3 renglones** (peso). Al añadir se usa el siguiente renglón libre de arriba abajo. Al quitar un elemento se tachan todas sus entradas: el renglón queda vacío pero sigue ocupado hasta la limpieza.

```ts
interface AdventureList {
  kind: 'threads' | 'characters' | 'features';
  label?: string;                 // para listas múltiples: "Ciudad", "Mazmorra"
  slots: Array<{ elementId: string | null; crossedOut: boolean }>; // longitud 25
}
```

### Tirada en una lista

1. Sección activa = sección con al menos un elemento no tachado. `maxActive` = índice (1–5) de la sección activa más baja.
2. Dado de sección según `maxActive`: 1 → no se tira; 2 → d4; 3 → d6; 4 → d8; 5 → d10. Resultado → sección `ceil(r / 2)` (1–2 → 1, 3–4 → 2, …).
3. `d10` → renglón `ceil(r / 2)` dentro de la sección.
4. Renglón vacío o tachado → **Choose**: según `onEmptyListLine`, se pide al usuario elegir un elemento de la lista o se vuelve a tirar.

### Mantenimiento

- **Cierre de escena** (p. 111): añadir hilos y PNJ importantes; añadir otra entrada a los que ya estaban y fueron importantes (máximo 3); quitar los irrelevantes.
- **Limpieza** (p. 113), cuando la lista se llena: lista nueva; los elementos con 3 entradas pasan a 2 y el resto a 1; se pueden quitar o agrupar elementos ("Aldeanos").
- **Regla "No lo sé"** (p. 166), opcional: si una tirada saca un elemento que no sabes interpretar, la UI ofrece tacharlo.
- **Listas múltiples** (p. 169): una aventura puede tener varias listas por tipo; la escena declara cuál está activa y el cierre edita esa. Un elemento puede estar en dos listas.

**Listas múltiples en la app** ([D22](04-decisiones-abiertas.md#d22)):

- Cada tipo tiene una lista **principal** (`is_default`), que nace con la aventura y no se quita, y hasta 7 más, con nombre. La principal también admite nombre («Ciudad»).
- Una lista por tipo está **en uso**: de ella salen los Eventos Aleatorios y las tiradas, y es la que editan la Mesa y el cierre de escena. Se guarda en `adventures.advanced.listsInUse`; si falta, vale la principal.
- Se elige al proponer la escena siguiente (`useLists`), y el cambio se aplica antes de probarla: una interrupción ya sale de la lista nueva. También se puede cambiar a media escena.
- **Mover** lleva el elemento con sus entradas (máximo 3 en el destino) y lo tacha en el origen. **Copiar** lo deja en las dos; en la nueva entra con una entrada. Si el destino está lleno, se limpia antes.
- Al quitar un elemento se tacha de la lista en uso; si está en más de una, la Mesa pregunta si se quita de todas (`everywhere`).
- Una lista con un hilo que tiene un marcador abierto no se quita si ese hilo no está en otra.
- Con arrastre, todas las listas pasan limpias a la aventura siguiente, y sigue en uso la misma.

---

## 2.7 Escenas (p. 59–76, 111–115)

### Primera escena (p. 63–66)

No se prueba contra el caos. Estrategias: idea propia, Evento Aleatorio (con fallback de lista vacía), Meaning Tables libres o 4W. Cualquier elemento puede sembrar las listas antes de empezar.

### Prueba de la Escena Esperada (p. 67)

`r = die(10)`:

- `r > cf` → **Esperada**.
- `r ≤ cf` y `r` impar → **Alterada**.
- `r ≤ cf` y `r` par → **Interrumpida**.

Con aventura preparada (p. 156–165; resumen en p. 191): si `r ≤ cf`, la escena sigue siendo la Esperada pero **empieza con un Evento Aleatorio** (tabla de foco de aventura preparada).

### Escena Alterada (p. 67–71)

Métodos, que el usuario elige con la UI sugiriendo el primero:

1. **La siguiente expectativa** (por defecto).
2. **Un ajuste** (cambiar un elemento: personaje, actividad, objeto, lugar).
3. **Pregunta de Destino** para elegir entre alternativas.
4. **Meaning Tables** como inspiración.
5. **Scene Adjustment Table** (d10):

| d10 | Ajuste |
|-----|--------|
| 1 | Remove A Character |
| 2 | Add A Character |
| 3 | Reduce/Remove An Activity |
| 4 | Increase An Activity |
| 5 | Remove An Object |
| 6 | Add An Object |
| 7–10 | Make 2 Adjustments |

"Make 2 Adjustments" se resuelve tirando hasta tener dos ajustes; un nuevo 7–10 se ignora y se repite. Si dos ajustes se contradicen gana el primero; el usuario lo marca y se repite. Si un ajuste es imposible en contexto (quitar un personaje cuando no hay), se repite (p. 71). El motor expone `rerollAdjustment(index, reason)`.

### Escena Interrumpida (p. 72)

Se genera un Evento Aleatorio que sustituye a la Esperada. Opción **interrupción automática** (p. 189): empezar una escena como Interrumpida sin probarla.

### Inyecciones al inicio de escena

Antes de jugar la escena, el motor reúne lo que debe ocurrir en ella:

- **Keyed Scenes** disparadas en la escena anterior (§2.10).
- **Flashpoint** de un Thread Progress Track disparado durante el cierre (§2.9).

### Cierre de escena (p. 111–114)

1. Resumen para el diario.
2. Edición de listas (ver §2.6).
3. Ajuste del Factor de Caos según `chaosAdjustment`:
   - `standard`: PJ en control → −1; sin control → +1.
   - `revertToMean`: al revés (en control → +1).
   - `random`: `d10 ≤ cf` → −1; si no → +1.
   - Siempre dentro de [1, 9]; si el ajuste se sale del rango, se ignora.
4. Evaluación de triggers de Keyed Scenes y de los Progress Tracks.

---

## 2.8 PNJ (p. 106–111, 127)

### Comportamiento ("¿El PNJ hace X?")

Es una Pregunta de Destino con interpretación específica:

| Resultado | Interpretación |
|-----------|----------------|
| Sí | Hace lo esperado o continúa su acción. |
| Sí excepcional | Lo esperado, con más intensidad. |
| No | Lo siguiente más esperable; si no está claro, tirar en una Meaning Table. |
| No excepcional | Lo contrario, o lo siguiente más esperable intensificado. |
| Evento Aleatorio | Tirar en una Meaning Table: el PNJ hace una acción adicional. |

Flujo de ayuda: sin idea de lo que hará → Meaning Table; con idea pero sin importancia → seguir la expectativa; con idea e importante → Pregunta de Destino.

### Estadísticas ("¿Tiene el PNJ un valor de X?")

Entrada: valor esperado `v`. Salida: Sí → `v`; Sí excepcional → `≈ v × 1.25`; No → `≈ v × 0.75`; No excepcional → `≈ v × 0.5`; Evento → condición especial asociada. El motor devuelve el valor sugerido sin redondear y la UI redondea según el tipo de estadística.

---

## 2.9 Thread Progress Track (p. 132–140)

```ts
interface ProgressTrack {
  focusThreadId: string;
  length: 10 | 15 | 20;
  points: number;
  flashpointInPhase: boolean[];   // una fase cada 5 puntos; la última fase acaba en Conclusión
  noMoreDiscoveryThisScene: boolean;
  status: 'active' | 'concluded';
}
```

- **Progreso**: +2. **Flashpoint** (momento dramático e importante): +2 y marca la fase actual.
- **Fin de fase** (puntos 5, 10, 15 dentro de la longitud, sin contar el final): si la fase no tuvo Flashpoint → se dispara uno y se marca la fase. Ese Flashpoint también otorga +2 cuando ocurre: el libro dice que un Flashpoint "puede iniciarse desde el Track" y que "otorga 2 puntos" (p. 134), y la hoja lo rotula "Flashpoint +2". El motor lo registra como `triggeredFlashpoint`, que suma sin volver a marcar ninguna fase. Las fases con casilla son `length / 5 − 1`: la última termina en Conclusión. Un Flashpoint registrado antes de cruzar el umbral cuenta para esa fase (ejemplo de la p. 135: de 4 a 6 puntos con Flashpoint, sin disparo extra). Es un Evento Aleatorio con foco Current Context relacionado con el hilo. Si se cruza durante la escena, ocurre ya; si se cruza en el cierre, ocurre al inicio de la siguiente escena.
- **Conclusión** al llegar a `length`: Evento Aleatorio con foco Current Context orientado a resolver el hilo (se puede aplazar a la escena siguiente).
- **Plot Armor**: mientras el track esté activo, el hilo no puede cerrarse por juego normal. Si sale "Close A Thread" sobre ese hilo, la UI avisa de que debe interpretarse sin cerrarlo.
- **Discovery Check** (cuando la historia se atasca): Pregunta de Destino "¿Se descubre algo?" con probabilidad **≥ 50/50** (el motor la valida).
  - Sí → 1 tirada en la tabla. Sí excepcional → 2 tiradas, combinando resultados.
  - No → nada útil.
  - No excepcional → nada, y no se permite otro Discovery Check en esta escena.
- **Tabla Thread Discovery Check** (1d10 + puntos actuales):

| Total | Resultado |
|-------|-----------|
| 1–9 | Progress +2 |
| 10 | Flashpoint +2 |
| 11–14 | Track +1 (no se descubre nada útil, pero se avanza) |
| 15–17 | Progress +3 |
| 18 | Flashpoint +3 |
| 19 | Track +2 |
| 20–24 | Strengthen Progress +1 |
| 25+ | Strengthen Progress +2 |

Después se tira en una Meaning Table para interpretar el descubrimiento.

**En la app** ([D19](04-decisiones-abiertas.md#d19)):
- Los marcadores viven en `adventures.advanced.tracks`, cada uno sobre un hilo de la lista.
- Cada fase sin Punto crítico genera sola su Evento Aleatorio (causa `flashpoint`); al llenarse llega el de la Conclusión (causa `conclusion`).
- Lo anotado en el cierre de escena (`trackProgress`) se resuelve al empezar la escena siguiente. Si trae la Conclusión, esa escena no se prueba: es la esperada y abre con la Conclusión.
- La tabla de descubrimiento usa por defecto la tabla de significado Acciones; se puede pedir otra.
- Los marcadores activos pasan a la aventura siguiente si su hilo sigue en la lista.

---

## 2.10 Keyed Scenes (p. 149–155)

Un "si X entonces Y" definido por el usuario:

```ts
interface KeyedScene {
  event: string;                  // qué ocurre
  trigger: {
    description: string;
    counter?: { value: number; threshold: number };   // p. ej. "3 escenas sin zombis"
    diceCheck?: { die: number; succeedOnAtMost: number }; // p. ej. "1–3 en 1d10"
  };
  status: 'armed' | 'triggered' | 'spent';
  repeatable: boolean;
}
```

En el cierre de cada escena la UI pregunta por los contadores relevantes (+1/−1). Si se cumple el umbral, se tira el dado si lo hay; si se dispara, el evento se inyecta en la escena siguiente sea Esperada, Alterada o Interrumpida.

**En la app** ([D19](04-decisiones-abiertas.md#d19)):
- Las escenas programadas viven en `adventures.advanced.keyedScenes` (hasta 20 por aventura).
- **Cómo se comprueban:** con contador (`threshold`), con tirada (`diceCheck`, que tiene que poder fallar) o con los dos. Sin ninguno, solo se disparan a mano.
- **Opciones:**
  - `everyScene` suma 1 al contador en cada cierre, para «tras N escenas»;
  - `repeatable` la rearma con el contador a 0 después de ocurrir;
  - `randomEvent` (activado por defecto) le da forma con un Evento Aleatorio de foco Contexto actual (causa `keyedScene`).
- **Eventos:** el cierre deja un `keyedTrigger` con fase `check` si algo se contó o se tiró. La escena siguiente empieza con un `keyedTrigger` con fase `occurs`.
- Se pueden disparar a mano o dar por ocurridas (cuando pasaron por su cuenta en la historia). No pasan a la aventura siguiente.

---

## 2.11 Peril Points y sesiones (p. 148, 170)

- Cantidad configurable (2 por defecto); se reponen o no al iniciar cada **sesión de juego**.
- Gastar un punto registra un evento `PERIL.SPENT` con la nota de cómo se evitó el desenlace.
- La "sesión" es explícita en la app (botones Empezar/Terminar sesión) porque en juego en solitario no hay una sesión natural (p. 148).

**En la app** ([D19](04-decisiones-abiertas.md#d19)):
- Con el ajuste `perilPoints` activado, la Mesa muestra los puntos que quedan. Gastar uno deja un evento `perilSpent` con la nota opcional de lo que cambia.
- Los que quedan se guardan en `adventures.advanced.peril`. Si se baja la cantidad en los ajustes, no quedan más que esos.
- La sesión (`adventures.advanced.session`: número, si está abierta y sus fechas) se abre y se cierra con eventos `playSession`. Al abrirla, los puntos se reponen si el ajuste lo pide (traza `PERIL.REPLENISH`).
- Los puntos y la sesión pasan siempre a la aventura siguiente.

---

## 2.12 Aventuras preparadas (p. 156–165)

- Se activa por aventura (`ruleOverrides.preparedAdventure`): al crear la campaña, al empezar otra aventura o desde la Mesa. El ajuste de la campaña es solo el valor por defecto.
- **Diminisher** (1/2, 1/3…): guía para reducir los retos del libro. No entra en ninguna tirada: la Mesa lo tiene siempre a la vista con una calculadora (`parseDiminisher` y `scaleDown`: redondea y nunca baja de 1).
- Lista adicional **Adventure Features**: se siembra al crear la aventura y se amplía en el cierre de escena. Solo se arrastra a otra aventura también preparada.
- La primera escena parte de la idea del libro (estrategia `idea`).
- Prueba de escena modificada (§2.7) y tabla de foco propia (§2.4).

Fuera de alcance: integración con *The Adventure Crafter* (p. 171–175), que es otro producto.

---

## 2.13 Catálogo de reglas (`RuleId`)

Cada `RuleId` tiene, en `packages/content/rules/{es,en}.json`, un título, una explicación corta, una larga escrita por nosotros y la página del libro. Lista inicial:

```
FATE.ODDS  FATE.CHART.LOOKUP  FATE.CHAOS_FLAVOR  FATE.CHECK.MODIFIERS  FATE.ANSWER
FATE.EXCEPTIONAL  FATE.RANDOM_EVENT.CHECK  FATE.AS_RPG_RULE
EVENT.FOCUS.ROLL  EVENT.FOCUS.CHOSEN  EVENT.FOCUS.EMPTY_LIST_FALLBACK  EVENT.FOCUS.PREPARED
MEANING.ROLL  MEANING.DOUBLED  MEANING.4W
LIST.ROLL.SECTION  LIST.ROLL.LINE  LIST.ROLL.CHOOSE  LIST.ADD  LIST.MAX_WEIGHT  LIST.REMOVE  LIST.CLEANUP
SCENE.FIRST  SCENE.TEST  SCENE.ALTERED  SCENE.ADJUSTMENT  SCENE.ADJUSTMENT.REROLL  SCENE.INTERRUPT
SCENE.PREPARED_TEST  SCENE.BOOKKEEPING  CHAOS.ADJUST  CHAOS.CLAMP
NPC.BEHAVIOR  NPC.STATISTIC
TRACK.PROGRESS  TRACK.FLASHPOINT  TRACK.PHASE_FLASHPOINT  TRACK.CONCLUSION  TRACK.PLOT_ARMOR
TRACK.DISCOVERY.QUESTION  TRACK.DISCOVERY.TABLE
KEYED.TRIGGER  KEYED.INJECT  PERIL.SPENT  PERIL.REPLENISH
```

---

## 2.14 Pruebas del motor

1. **Exhaustivas** sobre la Fate Chart: las 9 × 9 celdas × 4 sabores contra fixtures transcritos de las p. 194 y 221 (solo números).
2. **Doradas**, a partir de los ejemplos del libro: Safrid (p. 26), Fate Check con Very Likely y CF 4 → +1 (p. 25), selección en lista con d4=3, d10=1 → renglón 6 (p. 44), Discovery Check con 6 puntos y 1d10+6 = 8 → Progress +2 (p. 137).
3. **Propiedades** (fast-check): el CF siempre en [1, 9]; ningún elemento con más de 3 entradas; tirar en una lista nunca devuelve un elemento tachado; con un RNG fijo, misma entrada → misma salida.
4. **Estadísticas** (chi-cuadrado, 10⁵ muestras con semilla): P(Sí) con 50/50 y CF 5 ≈ 0,50; P(evento) con CF 9 ≈ 0,09; distribución del foco ≈ anchos de la tabla.
