# 9. Gráficos 3D

Estado: **dados 3D y ambiente de mesa hechos**; combate y mapa de viaje pendientes · Actualizado: 2026-12-15

El 3D está para sumergirse en la partida, no para jugar: cada resolución sigue en su tarjeta, con su explicación, y el 3D solo la pone en escena en los momentos que lo merecen. Decisión: [D16](04-decisiones-abiertas.md#d16).

## 1. Piezas y orden

| # | Pieza | Qué es | Estado |
|---|-------|--------|--------|
| 1 | Dados 3D | Cada tirada nueva rueda en una bandeja de madera y cae en el resultado del servidor | Hecho |
| 2 | Ambiente de mesa | Fondo vivo (vela, niebla, luz) que sigue al Caos de Mythic o a la Conciencia del Ojo en The One Ring y reacciona a los sucesos | Hecho |
| 3 | Combate en 3D | Héroes y enemigos colocados según su postura, sobre el panel de combate de la web | Pendiente; el panel 2D ya está y su vista `CombatStage` es la que se sustituirá |
| 4 | Mapa de viaje | Terreno de diseño propio con la ruta de la Compañía entre lugares del glosario | Pendiente; antes, coordenadas para los lugares |

## 2. Reglas comunes

- **El servidor decide.** Los resultados salen del registro firmado. La animación no tira nada: la física se simula antes de dibujar y el dado se orienta para caer en la cara que ya está en el registro (§3.2).
- **No pesa en la carga inicial.** Three.js, React Three Fiber y cannon-es van en un paquete aparte (`three`, unos 270 KB comprimidos). Se descarga al abrir la Mesa con los efectos activos, un momento después de cargar. Cada escena es un trozo pequeño aparte (dados ~7 KB y ambiente ~6 KB comprimidos). La carga inicial crece unos 6 KB en total.
- **Se puede apagar.** En Ajustes hay dos opciones independientes, «Dados 3D» y «Ambiente 3D», cada una con:
  - **Automático** (por defecto): encendido si el navegador tiene WebGL 2 y el sistema no pide menos movimiento. El ambiente, que se pinta sin parar, además pide tarjeta gráfica: con WebGL por software se queda apagado.
  - **Siempre**: encendido también con menos movimiento o sin tarjeta gráfica (sin WebGL 2 no hay forma). El ambiente, con menos movimiento, se ve quieto.
  - **Nunca**.
- **Sin cambiar la CSP.** No hay descargas externas: el entorno de reflejos es `RoomEnvironment` de Three.js, y la madera, el fieltro y los números se pintan en un `canvas`. cannon-es es JavaScript puro; Rapier se descartó porque es WASM y obligaría a añadir `'wasm-unsafe-eval'`.
- **Contenido propio (D1).** Ningún arte copiado. El Ojo, la runa del dado de Proeza y el icono de éxito son glifos de diseño propio, y los números usan la tipografía de la app (Fraunces). Si algún día se usan modelos o texturas de fuera, solo con licencia CC0.
- **Accesible.** La capa 3D es decorativa: `aria-hidden`, sin foco y sin capturar clics, salvo el botón «Saltar» (también sale con Escape). Los lectores de pantalla oyen el resultado al momento, como antes.

## 3. Dados 3D

### 3.1 Qué se ve

- Cada evento nuevo con tiradas rueda en una bandeja de madera con fieltro verde, encima de la Mesa. Pasa tanto con las tiradas propias como con las de la mesa compartida, que llegan con el refresco periódico. Las que ya estaban al abrir la Mesa, o las que se cargan con «ver anteriores», no ruedan.
- Los eventos que llegan juntos (por ejemplo, una pregunta y el evento aleatorio que dispara) se tiran juntos. Si llegan más mientras ruedan, esperan en cola (como mucho 3).
- **Suspense:** mientras ruedan, la tarjeta nueva del feed y el panel «¿Por qué?» dicen «Los dados ruedan…». El resultado aparece cuando los dados se paran.
- Al pararse, un pie explica cada grupo con su color: «La Tabla del Destino: 47», «El dado de Proeza: Runa», «Dados de Éxito: 6 ✦, 2», «d20: 14». En la mesa compartida dice además quién tiró («Ana preguntó»).
- Se quedan 1,6 s a la vista y se van solos.

| Tirada | Dados |
|---|---|
| d100 (Tabla del Destino, foco, significado…) | Dos d10: decenas (00–90) y unidades (0–9); 00 + 0 = 100 |
| d4, d6, d8, d10, d12, d20 | Su poliedro; el d6 con puntos, el d4 se lee en el vértice de arriba |
| The One Ring, d12 con propósito `tor.*` | Dado de Proeza en obsidiana: 1–10, el Ojo (11) y la runa (12) |
| The One Ring, `tor.success` | Dados de Éxito en hueso, con el icono en el 6 |
| Otros (d3, d7…) | No se dibujan; salen en el pie |

Caben 12 dados a la vez. Con más de 5, la bandeja se agranda para que no se amontonen.

### 3.2 Cómo cae en el resultado del servidor

1. `planDice` traduce las tiradas del evento (`rolls`: caras, resultado y propósito) a dados y a la cara que debe quedar arriba.
2. `throwDice` simula todo el lanzamiento con cannon-es a 120 Hz y graba 60 fotogramas por segundo. Termina cuando los dados duermen o casi no se mueven; desde 1,8 s el fieltro frena cada vez más. Si un dado queda de canto, se repite el lanzamiento, como mucho 4 veces.
3. Con la cara que quedó arriba en la simulación, `symmetryBetween` busca la rotación del grupo de simetría del poliedro que lleva la cara pedida a esa posición. Como la simetría deja la forma igual, girar así el dibujo no cambia la física: el dado rueda de forma natural y acaba mostrando la cara del servidor.
4. Al terminar, la escena lee la cara que de verdad quedó arriba en el dibujo (`data-faces`), y la prueba e2e la compara con el registro (`data-expected`).

Una tirada típica dura de 1,5 a 3,5 s; simularla cuesta unos milisegundos (hasta ~0,2 s con 12 d12).

**En equipos lentos.** La reproducción sigue el reloj: cada fotograma avanza lo que pasó desde el anterior, hasta 0,25 s. Desde 4 fotogramas por segundo, la tirada dura lo mismo que en la simulación. Sin tarjeta gráfica (WebGL por software: SwiftShader, llvmpipe…), la escena se pinta a resolución 1, sin sombras y sin antialiasing. Si algo se atasca, la capa se va sola: 12 s como mucho para cargar y 10 s desde que los dados empiezan a rodar.

### 3.3 Código

| Archivo | Qué hace |
|---|---|
| `apps/web/src/three/effects.ts` | Preferencia Automático/Siempre/Nunca y detección de WebGL 2 (sin Three.js) |
| `apps/web/src/three/dice/plan.ts` | Tiradas → dados, grupos y etiquetas (sin Three.js) |
| `apps/web/src/three/dice/palette.ts` | Colores de las resinas, también para el pie (sin Three.js) |
| `apps/web/src/three/dice/dice-overlay.tsx` | Cola, capa con «Saltar», pie y tarjeta «Los dados ruedan…» (paquete principal) |
| `apps/web/src/three/dice/shapes.ts` | Poliedros, valores (las caras opuestas suman n + 1), simetrías y malla con bordes biselados |
| `apps/web/src/three/dice/physics.ts` | Simulación con cannon-es y corrección por simetría |
| `apps/web/src/three/dice/textures.ts` | Atlas de etiquetas grabadas y relieve |
| `apps/web/src/three/dice/dice-scene.tsx` | Escena de React Three Fiber: bandeja, luces, cámara y reproducción |

### 3.4 Pruebas

- `apps/web/test/dice.test.ts`:
  - el plan de cada tipo de tirada;
  - que cada dado tenga sus caras y valores;
  - que haya simetría entre cada par de caras;
  - que, con física real y para todos los tipos, quede arriba la cara pedida.
- `apps/web/test/dice-queue.test.tsx`:
  - qué tiradas ruedan y cuáles no;
  - autoría en la mesa compartida;
  - la tarjeta tapada mientras ruedan;
  - la preferencia de efectos.
- `e2e/tests/dados-3d.spec.ts`, en ordenador y móvil:
  - una pregunta de Destino y 3d6 caen en el resultado del registro;
  - la tarjeta espera a los dados;
  - «Saltar»;
  - «Nunca» los apaga.

  El resto de e2e corre con «menos movimiento», sin dados. En CI, Chromium usa WebGL por software (`--enable-unsafe-swiftshader`); sin WebGL 2, la prueba se salta.

## 4. Ambiente de mesa

### 4.1 Qué se ve

Detrás de la Mesa (feed, paneles y cabecera encima) hay una mesa de tablones vista desde arriba. Una vela en su platillo de latón la alumbra. En la mesa hay dos libros, una hoja de notas, dos dados de hueso y un tintero, que proyectan sombras que tiemblan con la llama. Por encima pasan tres capas de niebla y flotan motas de polvo que solo brillan cerca de la vela. La vela cae arriba a la derecha (en el móvil, más al centro). En el ordenador se ve sobre todo detrás de los paneles laterales; en el móvil, entre las tarjetas.

**Tensión.** Un nivel de 0 a 1 mueve la escena:

| Sistema | Nivel 0 | Nivel 1 |
|---|---|---|
| Mythic | Caos 1 | Caos 9 |
| The One Ring | Conciencia del Ojo inicial | Umbral de Caza (tras una Revelación, vuelve a la calma) |

Con más tensión, la llama parpadea más y alumbra menos, la luz se enfría, la niebla se espesa y corre más, y los bordes se oscurecen. El nivel cambia despacio (unos segundos), no de golpe.

**Color.** La luz de la vela sigue el acento del género de la campaña: ámbar en fantasía, cian en ciencia ficción, carmesí en terror…

**Pulsos.** Algunos sucesos agitan la escena 1 o 2 segundos y luego vuelve la calma. Llegan cuando la tarjeta del suceso ya se ve: si hay dados, cuando se paran. Si llegan varios a la vez, gana el más serio (brasa > ráfaga > brillo).

| Pulso | Qué hace | Cuándo |
|---|---|---|
| Ráfaga | La llama se dobla y casi se apaga; la niebla y las motas se revuelven | Evento aleatorio, escena interrumpida, suceso de viaje |
| Brasa | La luz se vuelve rojiza y se aviva | «No» excepcional, Ojo en una tirada, Conciencia del Ojo que sube, Mala Fortuna, Revelación, respuesta extrema «no» |
| Brillo | La llama crece y se vuelve más blanca | «Sí» excepcional, éxito grande o extraordinario, éxito por la runa, Fortuna, respuesta extrema «sí» |

### 4.2 El texto se sigue leyendo

La escena se pinta en una textura y un paso final (`gradeShader`) la lleva a una gama de dos colores: de la sombra a la luz de la vela. Cada píxel es una mezcla de esos dos extremos, así que la escena nunca sale de la gama, haga lo que haga la luz.

- **Tema oscuro:** la sombra es un poco más oscura que el fondo de la app; lo más claro (la llama) no pasa de luminancia 0,034. Es una luz tenue y cálida.
- **Tema claro:** lo más claro es un pergamino más claro que el fondo; lo más oscuro no baja de luminancia 0,64. Las sombras son de un pardo neutro.

`apps/web/test/ambience.test.ts` lee los colores de `styles.css` y comprueba el contraste en el peor punto de la gama, para los dos temas, los seis acentos, cinco niveles de tensión y todos los pulsos:

- texto normal (`ink`, `muted`): al menos 4,5:1 (WCAG AA);
- colores de texto de acento y de estado (`accent`, `yes`, `no`, `event`, `danger`, `focus`): al menos 3:1.

### 4.3 Coste

- Se pinta a 24 fotogramas por segundo (12 sin tarjeta gráfica), con `frameloop="demand"` y un reloj propio.
- Resolución baja: la mitad (o 0,8 en pantallas densas; 0,35 sin tarjeta gráfica). Un desenfoque mínimo en el paso final suaviza los bordes.
- Una sola luz con sombras (512 px); sin tarjeta gráfica, sin sombras y con menos motas.
- Con la pestaña oculta no pinta nada. La escena se carga 0,6 s después de abrir la Mesa y aparece con un fundido.
- Si algo falla (sin WebGL, contexto perdido), la capa desaparece y queda el fondo de siempre.

### 4.4 Código

| Archivo | Qué hace |
|---|---|
| `apps/web/src/three/ambience/palette.ts` | Gama de cada tema, color de la vela, nivel de tensión (sin Three.js) |
| `apps/web/src/three/ambience/cues.ts` | Qué sucesos dan qué pulso (sin Three.js) |
| `apps/web/src/three/ambience/ambience-layer.tsx` | Capa detrás de la Mesa, pausa con la pestaña oculta y `useAmbiencePulses` (paquete principal) |
| `apps/web/src/three/ambience/ambience-scene.tsx` | `TableWorld`, la escena imperativa (luz, llama, objetos, niebla, motas y paso final), y su ritmo de fotogramas |
| `apps/web/src/three/ambience/shaders.ts` | Llama, halo, niebla, motas y paso final a la gama |
| `apps/web/src/three/ambience/textures.ts` | Tablones y hoja de notas pintados en `canvas` |

La raíz de la Mesa lleva `isolate`: así la capa (con `z-index` negativo) queda encima del fondo de la Mesa y debajo de todo lo demás.

### 4.5 Pruebas

- `apps/web/test/ambience.test.ts`:
  - el contraste del texto en toda la gama (§4.2);
  - el nivel desde el Caos y desde el Ojo;
  - qué sucesos dan qué pulso y cuál gana;
  - que el pulso espere a los dados y que lo que ya estaba al abrir la Mesa no agite nada;
  - el ajuste: Automático sin tarjeta gráfica, «Siempre», independiente de los dados.
- `e2e/tests/ambiente-3d.spec.ts`, en ordenador y móvil, con el ambiente en «Siempre» (en CI el WebGL es por software):
  - la capa está detrás, oculta a los lectores de pantalla y no tapa la Mesa;
  - el Caos a 9 la lleva al máximo;
  - con la pestaña oculta se pausa;
  - «Nunca» la quita.

## 5. Pendiente

- **Combate en 3D:** sustituir `CombatStage` (`apps/web/src/table/tor/combat-stage.tsx`), que recibe solo la foto del combate (`CombatStageState`), por un anillo 3D con fichas de héroes y enemigos. Los dados ya ruedan por encima del panel de combate, y Escape solo los salta, sin cerrarlo.
- **Mapa de viaje:** coordenadas propias para los lugares del glosario, terreno estilizado de Eriador hecho por nosotros (no el mapa del libro) y la ruta del viaje en curso (`journey.from` / `journey.to`).
- **Ideas para los dados:** sonido sintetizado al chocar (sin archivos; necesita su propio interruptor) y elegir los colores de los dados en Ajustes.
