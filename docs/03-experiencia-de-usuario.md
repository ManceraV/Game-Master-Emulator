# 3. Experiencia de usuario

## 3.1 Principios

1. **Una respuesta en menos de 5 segundos.** Desde la mesa, escribir la pregunta, elegir la probabilidad y obtener el resultado sin abrir menús.
2. **El jugador interpreta; la app propone.** Mythic se basa en las expectativas y la interpretación del jugador (p. 13). La app nunca decide la narrativa: da el resultado, sugerencias y el porqué.
3. **Transparencia por capas.** Cada resultado se explica en una línea; quien quiera ve el detalle, y quien quiera más, el concepto.
4. **Teclado primero, móvil también.** Atajos para todo y diseño que funciona con una mano en el móvil, junto a los dados y la hoja de personaje.
5. **Lo opcional, oculto hasta que se pide.** Las variantes del capítulo *Variations* no aparecen hasta que el usuario las activa.

## 3.2 Mapa de pantallas

```
Entrar (Continuar con Google · Continuar con Discord)
Inicio (mis campañas, agrupadas por sistema de rol)
 ├─ Nueva campaña → Onboarding (§3.3)
 └─ Campaña
     ├─ Aventuras (lista; nueva aventura que arrastra hilos y personajes; GM de la app)
     │   └─ La Mesa (§3.4), con el chat del GM de la app si está encendido
     │       ├─ Cierre de escena (§3.6)
     │       └─ Diario de la aventura
     ├─ Personajes jugadores · Elementos (hilos y PNJ de la campaña)
     └─ Ajustes de reglas
Ajustes de cuenta · En el celular (instalar la app, avisos) · Seguridad (cuentas vinculadas, sesiones) · Aplicaciones conectadas (MCP) · Packs de tablas · Versión
Glosario y guía de reglas
```

## 3.3 Onboarding de una campaña, aventura o one-shot

Un asistente de 5 pasos (2–3 minutos), con barra de progreso, que se puede saltar desde el paso 2 con "Empezar ya con valores por defecto". Cada opción lleva un enlace "¿Qué significa?" que abre la explicación al lado, sin salir del paso.

**Paso 1. ¿Qué vas a jugar?**
Tres tarjetas grandes:
- **One-shot**: una historia de una sesión, sin arrastre.
- **Aventura**: una historia con principio y final; puede convertirse en campaña.
- **Campaña**: varias aventuras encadenadas; los hilos y personajes pasan de una a otra.

**Paso 2. Sistema y tono**
- Buscador de sistemas (D&D 5e, Pathfinder, La llamada de Cthulhu, Blades in the Dark, Ironsworn, "Otro / sistema propio"). Solo se usan el nombre y el género: la app no incluye reglas de esos juegos.
- Género y tono con chips (fantasía, ciencia ficción, horror, noir, post-apocalíptico, superhéroes…). Con esto se preseleccionan las Meaning Tables sugeridas (horror → Undead, Curses, Visions & Dreams; ciencia ficción → Starship, Alien Species).

**Paso 3. Tus personajes**
- Nombre y concepto en una línea del PJ (o de varios).
- ¿Juegas solo o en grupo? Esto afecta a "PC Negative/Positive" con varios PJ (p. 39).

**Paso 4. Estilo de juego**
Tres preajustes, con la tabla de ajustes que aplica cada uno visible al desplegarlo:

| Preajuste | Para quién | Ajustes |
|-----------|-----------|---------|
| **Clásico** (recomendado) | Quien empieza | Reglas por defecto del libro |
| **Narrativo** | Quien prioriza la historia | Foco elegible 1 de cada 5 escenas, Peril Points 2, caos *mid* |
| **Imprevisible** | Quien quiere sorpresas | Foco siempre al azar, caos estándar, ajuste de caos aleatorio |

"Personalizar" abre todos los ajustes de `RuleSettings` (doc 2, §2.0), cada uno con su explicación y la página del libro.

**Paso 5. La primera escena**
- **Tengo una idea**: texto libre; la app propone qué hilos y personajes sembrar a partir de él (el usuario los confirma).
- **Sorpréndeme**: un Evento Aleatorio.
- **Inspírame**: pares de palabras de las tablas que elija.
- **4W**: quién, qué, dónde y por qué, en cuatro tarjetas que se van revelando.

Al terminar, el usuario entra en la Mesa con la escena 1 abierta. La primera vez, un **recorrido guiado** de 6 pasos explica el bucle de juego: escena esperada → prueba → jugar y preguntar → evento → cierre.

## 3.4 La Mesa

Escritorio (tres columnas):

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ◀ La Cripta de Ébano · D&D 5e · Aventura 2 · Escena 7          Sesión ● [⌘K] │
├────────────────────┬──────────────────────────────────────┬──────────────────┤
│ FACTOR DE CAOS     │ ESCENA 7 · INTERRUMPIDA        [?]   │ ¿POR QUÉ?        │
│ ●●●●●○○○○  5       │ Esperada: "Entramos en la cripta"    │ Escena: 1d10 = 4 │
│                    │ ──────────────────────────────────── │ 4 ≤ Caos 5 y par │
│ HILOS              │ ❓ ¿Está cerrada la puerta?           │ → Interrumpida   │
│  Rescatar a Ina ●● │    Probable · Caos 5 → 65 %          │ [Ver detalle]    │
│  Hallar el sello ● │    ✔ SÍ · d100 = 42       [¿Por qué?]│                  │
│                    │                                      │ PROGRESO         │
│ PERSONAJES         │ ⚡ EVENTO ALEATORIO                   │ Rescatar a Ina   │
│  El Liche     ●●●  │    PNJ negativo → El Liche (lista)   │ ▓▓▓▓░░░░░░ 4/10  │
│  Guardia      ●    │    Significado: Traicionar · Luz     │                  │
│ [+ Añadir]         │                                      │ PERIL ◆◆         │
│                    │ ✎ Nota: la antorcha se apaga…        │                  │
│                    ├──────────────────────────────────────┤                  │
│                    │ ❯ Pregunta al GM…                    │                  │
│                    │ [Imposible … 50/50 … Seguro] [Tirar] │                  │
│                    │ Evento · Significado · PNJ · Lista · │                  │
│                    │ Descubrir · Dados       [Cerrar esc.]│                  │
└────────────────────┴──────────────────────────────────────┴──────────────────┘
```

Móvil: el feed ocupa la pantalla; Caos y listas están en una hoja inferior deslizable; "¿Por qué?" se abre como hoja modal.

**Reglas avanzadas** ([D19](04-decisiones-abiertas.md#d19)), en la columna de Caos y listas:
- **Puntos de Peligro**, bajo el Caos, si están activados: rombos con los que quedan, «Gastar uno» y la sesión de juego con «Empezar sesión» / «Terminar sesión».
- **Marcadores de progreso**, bajo los hilos: barra por fases con sus Puntos críticos, «+2 Avance», «Punto crítico» y «Descubrir».
- **Escenas programadas**, al final: cada regla con su contador o tirada, «Disparar» y «Ya ocurrió».

**Aventura preparada** ([D20](04-decisiones-abiertas.md#d20)): el Disminuidor queda a la vista con una calculadora («un grupo de 8 → 3») y la lista de Rasgos se suma a las de hilos y personajes.

**Varias listas** ([D22](04-decisiones-abiertas.md#d22)): «Separar en varias listas…» está en el menú de la lista. Con más de una, aparece un selector con la que está en uso, y al empezar la escena se pregunta si cambia. Quien no las usa no ve el selector.

**Al día sola** ([D23](04-decisiones-abiertas.md#d23)): lo que hacen los demás y Claude aparece al momento, sin botones ni avisos. Si se corta la conexión, lo que hay en pantalla se queda y se pone al día al volver.

**Corregir** ([D24](04-decisiones-abiertas.md#d24)): «↶ Corregir» está junto a «Cerrar escena» y también entre escenas. Abre un diálogo con dos caminos: decirle al GM qué cambiar, o volver atrás, con una vista previa de lo que se deshace antes de confirmar. Lo pendiente para el GM se ve encima de la barra de pregunta. Lo deshecho queda plegado en una línea («4 jugadas deshechas · motivo»), y la tarjeta de la vuelta atrás ofrece recuperarlo.

**Efectos especiales** ([D25](04-decisiones-abiertas.md#d25)): al llegar un resultado, un efecto breve lo pone en escena: luz para el éxito, esquirlas grises para el fracaso, la runa de Gandalf, el Ojo de Sauron, y las palabras de inspiración hechas de lo que evocan. Esperan a los dados, se quitan al tocar algo y se apagan en Ajustes.

**Sonido** ([D31](04-decisiones-abiertas.md#d31)): los dados suenan al chocar y cada efecto tiene su sonido. Se apagan o se bajan en «Voz y sonido» y en Ajustes, y bajan solos mientras habla el GM.

**En el celular** ([D34](04-decisiones-abiertas.md#d34), [doc 12](12-app-en-el-celular.md)): la app se instala y avisa con la app cerrada cuando el GM narra, alguien juega en la web o una ilustración queda lista. En una pantalla táctil, si juega Claude o la mesa es compartida, la Mesa lo propone una vez en una línea que se cierra para siempre.

**GM de la app** ([D37](04-decisiones-abiertas.md#d37), [doc 16](16-gm-en-la-web.md)): si el dueño lo encendió en la campaña, la Mesa abre los controles con el chat «✦ GM de la app». Cada mensaje lleva quién lo escribió («Tú», el nombre o «GM»), y mientras Claude trabaja una línea dice qué hace («El GM está consultando el oráculo…»). La narración va al registro como siempre; en el chat, Claude solo contesta corto. Si algo falla, el chat lo explica y ofrece «Reintentar». Quien solo mira lee el chat, pero no escribe. En el celular y en pantallas bajas la conversación ocupa menos alto y la explicación se esconde. En la página de la campaña, la tarjeta «✦ GM de la app» lo enciende (solo el dueño), avisa de que mientras tanto Claude por el conector solo mira y dice cuánto se gastó este mes.

**Ilustrar** ([D26](04-decisiones-abiertas.md#d26)): «Ilustrar este momento…» en el menú de cada tarjeta y «🎨 Ilustrar» en las herramientas del GM. La imagen se pinta sin parar la partida, aparece entre las tarjetas y se queda en el diario y en el álbum de la campaña. En el mismo diálogo, otra pestaña permite subir una imagen propia.

**Retratos** ([D29](04-decisiones-abiertas.md#d29)): cada personaje lleva un círculo junto a su nombre, en las listas, la Compañía, la hoja del héroe y la campaña. Sin retrato muestra sus iniciales; al tocarlo se ve grande y se pinta, se sube o se quita. Al ilustrar, «Quién sale» enseña qué retratos acompañan al encargo y deja quitarlos.

**Varias voces** ([D27](04-decisiones-abiertas.md#d27)): en «Voz y sonido», la sección «Voces de los personajes» enseña quién habla con qué tipo de voz y quién la eligió. Se cambia ahí mismo, sin botón de guardar. Los ids de ElevenLabs están plegados y solo los ve quien creó la campaña.

**Pantallas bajas:** en un portátil con poca altura, las explicaciones de las herramientas se esconden, «Lo que el GM tiene en cuenta» empieza plegado y el registro conserva siempre casi un tercio del alto; si no cabe todo, se desplazan los controles.

**Barra de pregunta**

- Selector de probabilidad como control segmentado de 9 posiciones, con 50/50 por defecto. Atajos: `1`–`9` o `←`/`→`; `Enter` tira.
- Junto al selector, el porcentaje que da cada probabilidad con el Caos actual (con Likely y Caos 5 se lee "65 %"), para que el jugador vea qué está eligiendo.
- Interruptor "Regla del RPG" (§2.3), que fija Caos 5 e ignora eventos.

**Tarjetas del feed**

- **Pregunta**: la pregunta, la probabilidad, el resultado grande con icono y texto (no solo color), la tirada y el botón "¿Por qué?". Con Sí o No excepcional se añade la guía de interpretación de §2.1.
- **Evento Aleatorio**: foco, elemento de lista (enlazado), par de palabras y botones "Otra tabla" y "Ver ideas". "Ver ideas" solo existe si hay narrador IA ([D2](04-decisiones-abiertas.md#d2)).
- **Significado**, **PNJ**, **Descubrimiento**, **Tirada de dados** y **Nota** del jugador.
- Cada tarjeta generada por el servidor lleva un sello de **verificado** que muestra su hash al pasar el cursor. Las tiradas manuales llevan la marca "dados físicos".
- Acciones por tarjeta: añadir al diario, crear un hilo o personaje a partir de ella, "Corregir al GM…", "Volver a antes de esto…" y, en las que no cambiaron nada de la partida, "Retcon", que pide motivo y deja la tarjeta tachada sin borrarla.

**Paleta de comandos (`Ctrl/⌘K`)**: "evento", "tabla mazmorra", "lista personajes", "caos +1", "cerrar escena", "explicar fate chart"…

## 3.5 Explicaciones en tres niveles

| Nivel | Dónde | Ejemplo |
|-------|-------|---------|
| 1. Una línea | Bajo el resultado | "Probable con Caos 5 da 65 %; salió 42 → Sí." |
| 2. Detalle | Panel "¿Por qué?" | Los pasos de la traza: probabilidad elegida → celda de la tabla (con la escalera resaltada) → tirada → comparación → comprobación de evento ("42 no es un doble"). |
| 3. Concepto | Enlace en cada paso | Artículo del glosario: qué es el Factor de Caos, por qué existe, cómo cambia, la página del libro y variantes relacionadas. |

Además:

- **Contrafactual**: "¿Y si hubiera sido Muy probable?" recalcula el umbral con la misma tirada, para entender el efecto de la probabilidad sin volver a tirar.
- **Cambios de caos explicados** en el cierre: "Subió a 6 porque marcaste que tu PJ no tuvo el control. Con el caos más alto, los Sí son más probables y las escenas se alteran más a menudo."
- **Avisos de reglas** en el momento: lista vacía → "No hay personajes en la lista, así que el evento se centra en el contexto actual (p. 44)". Plot Armor → "Este hilo no puede cerrarse aún: tiene un Progress Track activo".

## 3.6 Cierre de escena

Un panel lateral de 3 a 5 pasos, cada uno opcional salvo el caos:

1. **Resumen**: una o dos líneas para el diario, prellenadas con los títulos de las tarjetas de la escena.
2. **Listas**: los hilos y personajes que aparecieron en la escena (detectados en las tarjetas) como casillas "fue importante" (+1 entrada; el máximo de 3 se muestra con puntos), "ya no es relevante" (tachar) y "nuevo". Un hilo con marcador abierto no se puede tachar.
3. **Marcadores**, si hay alguno abierto: avances (−/+) y «Hubo un Punto crítico», con la vista previa de lo que provocan.
4. **Escenas programadas**, si alguna espera con contador o tirada: el contador (−1/+1) y lo que pasará al cerrar.
5. **Caos: ¿tuvo tu PJ el control?** Sí o No, con la vista previa del nuevo Caos y su explicación. Con el modo aleatorio, se tira.

Después: "¿Cómo crees que empieza la siguiente escena?" → se prueba la escena esperada → nueva escena.

## 3.7 Dirección visual

"Tinta y pergamino moderno": serio, legible y con algo de atmósfera, sin caer en la fantasía recargada, porque tiene que servir para cualquier género.

- **Tema oscuro por defecto** (pizarra profunda) y tema claro tipo papel. El acento cambia con el género de la campaña: ámbar para fantasía, cian para ciencia ficción, carmesí para horror.
- **Semántica fija:** Sí en verde salvia, No en terracota, excepcionales con más saturación y un borde doble, Evento Aleatorio en violeta y Caos en un degradado frío → cálido (1 → 9).
- **Tipografía:** serif de display para títulos y resultados (Fraunces o similar), sans para la interfaz (Inter) y mono para tiradas (JetBrains Mono).
- **Movimiento:** la tirada se anima durante unos 400 ms y luego se revela el resultado. Se respeta `prefers-reduced-motion`.
- **Accesibilidad:** WCAG 2.2 AA; el resultado nunca depende solo del color; los resultados se anuncian por `aria-live`; todo se puede hacer con teclado.

## 3.8 Glosario de términos (es ↔ en)

Propuesta, pendiente de [D7](04-decisiones-abiertas.md#d7):

| Inglés (libro) | Español (app) |
|----------------|---------------|
| Fate Question | Pregunta de Destino |
| Fate Chart / Fate Check | Tabla del Destino / Tirada del Destino |
| Odds | Probabilidad |
| Exceptional Yes / No | Sí excepcional / No excepcional |
| Chaos Factor (CF) | Factor de Caos |
| Random Event | Evento Aleatorio |
| Event Focus | Foco del evento |
| Meaning Tables (Actions, Descriptions, Elements) | Tablas de Significado (Acciones, Descripciones, Elementos) |
| Threads / Characters List | Lista de Hilos / Lista de Personajes |
| Expected / Altered / Interrupt Scene | Escena Esperada / Alterada / Interrumpida |
| Bookkeeping | Cierre de escena |
| Thread Progress Track, Flashpoint, Discovery Check | Marcador de progreso, Punto crítico, Prueba de descubrimiento |
| Keyed Scene | Escena programada |
| Peril Points | Puntos de Peligro |
| Player Character (PC) / NPC | Personaje jugador (PJ) / PNJ |
