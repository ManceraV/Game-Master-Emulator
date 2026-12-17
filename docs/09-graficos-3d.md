# 9. Gráficos 3D, efectos y sonido

Estado: **dados 3D, ambiente de mesa, combate, mapa de viaje en 3D, efectos especiales y sonido hechos** · Actualizado: 2026-12-17

El 3D está para sumergirse en la partida, no para jugar: cada resolución sigue en su tarjeta, con su explicación, y el 3D solo la pone en escena en los momentos que lo merecen. Decisión: [D16](04-decisiones-abiertas.md#d16).

## 1. Piezas y orden

| # | Pieza | Qué es | Estado |
|---|-------|--------|--------|
| 1 | Dados 3D | Cada tirada nueva rueda en una bandeja de madera y cae en el resultado del servidor | Hecho |
| 2 | Ambiente de mesa | Fondo vivo (vela, niebla, luz) que sigue al Caos de Mythic o a la Conciencia del Ojo en The One Ring y reacciona a los sucesos | Hecho |
| 3 | Combate en 3D | Miniaturas talladas de héroes y enemigos en un tablero de franjas, según su postura, en el panel de combate de The One Ring | Hecho |
| 4 | Mapa de viaje | Maqueta tallada de Eriador, de diseño propio, con la ruta de la Compañía, su avance por Tiradas de Marcha y cada suceso donde ocurrió, en el panel «Viaje» de The One Ring | Hecho |
| 5 | Efectos especiales | Sobre la Mesa, uno o dos segundos: el éxito, el fracaso, la runa de Gandalf, el Ojo de Sauron y las palabras de inspiración hechas de lo que evocan (2D, sin Three.js) | Hecho |
| 6 | Sonido | Los golpes de los dados y un sonido para cada efecto, hechos por el navegador en el momento | Hecho |

## 2. Reglas comunes

- **El servidor decide.** Los resultados salen del registro firmado. La animación no tira nada: la física se simula antes de dibujar y el dado se orienta para caer en la cara que ya está en el registro (§3.2).
- **No pesa en la carga inicial.** Three.js, React Three Fiber y cannon-es van en un paquete aparte (`three`, unos 270 KB comprimidos). Se descarga al abrir la Mesa con los efectos activos, un momento después de cargar. Cada escena es un trozo pequeño aparte (dados ~7 KB, ambiente ~6 KB, combate ~8 KB y mapa ~10 KB comprimidos; las miniaturas, ~2 KB, las comparten el combate y el mapa). La carga inicial crece unos 17 KB en total: el mapa añadió unos 9 KB, entre el panel «Viaje» y los lugares de Eriador.
- **Se puede apagar.** En Ajustes hay dos opciones independientes, «Dados, combate y viajes en 3D» y «Ambiente 3D», cada una con:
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

**Lo que espera a los dados.** `useDiceQueue` devuelve `veiled`: los eventos cuyos dados aún ruedan. Lo calcula al pintar, no en un efecto, así que un evento nuevo ya está tapado en el mismo render en que llega. Todo lo que cuenta el resultado lo consulta: la tarjeta del feed, el panel «¿Por qué?», la vela del ambiente (§4) y las miniaturas del combate (§5).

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

## 5. Combate en 3D

### 5.1 Qué se ve

Con «Dados, combate y viajes en 3D» encendido, el «Campo de batalla» del panel de combate de The One Ring es un tablero de roble con miniaturas talladas. Sin 3D (o mientras la escena carga, o si falla) se ve el escenario 2D de siempre.

- **Franjas.** De atrás adelante, en el mismo orden que el 2D de arriba abajo: los enemigos sin trabar (franja teñida de rojo), Adelantada, Abierta, Defensiva y Retaguardia. Escaramuza solo aparece si alguien la usa. Al final, si hay alguien, Fuera del combate. Los nombres van en una columna a la izquierda. Las franjas vacías se quedan estrechas.
- **Grupos.** En cada franja, cada héroe tiene a su derecha los enemigos trabados con él, y se miran. Caben tres miniaturas por fila; si no, siguen en la fila siguiente. Así las etiquetas no se pisan, ni en el móvil.
- **Miniaturas.** Son figuras de pocas caras con sombreado plano, para que se noten los cortes de la talla. Los héroes son de madera clara, con capucha, escudo y espada. Los enemigos son de madera oscura, con una silueta por familia:
  - hombres, con yelmo y lanza;
  - rufianes, encapuchados y con porra;
  - orcos, encorvados y con cimitarra;
  - trolls, grandes y con garrote;
  - muertos, pálidos y translúcidos, con ojos que brillan;
  - lobos.

  Un adversario inventado, sin familia, se talla como un hombre. La peana lleva el color del bando: el acento de la app para los héroes y el rojo para los enemigos.
- **Posturas del cuerpo.** Un héroe sin Aguante, moribundo o dormido cae tumbado en su franja. Los enemigos derrotados caen tumbados en Fuera del combate. Quien huye, se rinde o deja el combate queda translúcido en esa misma franja.
- **Etiquetas.** Bajo cada peana hay una etiqueta HTML con:
  - el nombre;
  - el Aguante, en número y en una raya en el borde inferior;
  - la reserva del enemigo (◆);
  - un arco si dispara desde lejos;
  - el estado si hace falta: Herido, Moribundo, Dormido, Derrotado…

### 5.2 Gestos

| Suceso | Gesto |
|---|---|
| Ataque cuerpo a cuerpo (héroe o enemigo) | Embestida. Si acierta, el otro se sacude con un destello rojo; si falla, se aparta |
| Ataque a distancia | Vuela una flecha; después, el mismo golpe o el mismo esquive |
| Habilidad terrible | El enemigo crece y se oscurece; los héroes afectados se estremecen con un destello frío |
| Tarea de combate | El héroe da un salto con un brillo del acento |
| Huir | Un paso atrás |

Después de los gestos, el tablero pasa en 0,6 s a la disposición nueva: cambios de postura, caídos, quien se va o llega.

**Espera a los dados.** Mientras ruedan los dados de una jugada, el tablero se queda como estaba y no adelanta si el golpe entra. Cuando paran, llegan juntos los gestos y el estado nuevo (`useCombatPlayback`). Lo que ya había al abrir el combate no se anima. Si hay muchos gestos en cola (el turno de todos los enemigos), van más deprisa, hasta el doble.

Con «Siempre» y menos movimiento no hay gestos: cada cambio salta a su sitio.

### 5.3 Coste

- Solo se pinta cuando algo se mueve (`frameloop="demand"`): un gesto, el paso a la disposición nueva o un cambio de tamaño. Quieto, no gasta nada.
- Cada miniatura son dos llamadas de dibujo: una geometría con colores por vértice y su peana. Las geometrías se tallan una vez por familia.
- Hay una luz con sombras (1024 px). Sin tarjeta gráfica no hay sombras ni suavizado, y la resolución es 1.
- La escena (~9 KB comprimidos) se descarga al abrir el combate. Mientras tanto se ve el 2D.

### 5.4 Accesible

El escenario 2D sigue en la página, solo para lectores de pantalla (`sr-only`). Dice lo mismo, con sus franjas como grupos con nombre. El tablero y sus etiquetas van con `aria-hidden`.

### 5.5 Código

| Archivo | Qué hace |
|---|---|
| `apps/web/src/table/tor/combat-state.ts` | `CombatStageState`, la foto del combate que pintan el 2D y el 3D (ahora con la familia de cada enemigo) |
| `apps/web/src/three/reveal.ts` | Eventos nuevos cuya tarjeta ya se ve (lo comparten el ambiente y el combate) |
| `apps/web/src/three/combat/layout.ts` | Franjas, filas y sitio de cada miniatura; proporción del recuadro (sin Three.js) |
| `apps/web/src/three/combat/gestures.ts` | Gestos de cada suceso y `useCombatPlayback` (paquete principal) |
| `apps/web/src/three/combat/combat-board.tsx` | Elige 2D o 3D, carga la escena y deja el 2D para lectores de pantalla (paquete principal) |
| `apps/web/src/three/combat/figures.ts` | Miniaturas talladas por familia y peanas |
| `apps/web/src/three/combat/combat-scene.tsx` | `CombatWorld`, la escena imperativa (tablero, figuras, gestos, transición y cámara), y las etiquetas |

El fondo del tablero (z = 0) no se mueve: si aparece la franja de Fuera del combate, las demás se quedan en su sitio.

### 5.6 Pruebas

- `apps/web/test/combat-3d.test.ts`:
  - el orden de las franjas;
  - los grupos que se miran;
  - las filas que no se pisan;
  - la postura de caídos y huidos;
  - la familia de cada miniatura;
  - que la franja de Fuera no mueva a nadie;
  - la proporción del recuadro;
  - los gestos de cada suceso;
  - que el tablero espere a los dados.
- `e2e/tests/combate-3d.spec.ts`, en ordenador y móvil, con un soldado orco y un lobo:
  - el tablero con etiquetas sustituye al 2D, que sigue para lectores de pantalla;
  - mientras ruedan los dados del ataque, el tablero está quieto; cuando paran, se anima y vuelve a reposo.
- `e2e/tests/combate-tor.spec.ts` comprueba que, con menos movimiento, el campo de batalla es el 2D.

## 6. Mapa de viaje en 3D

### 6.1 Qué se ve

La herramienta «Viaje» de The One Ring es un panel lateral, como el de combate. Arriba va una maqueta de Eriador, de las Montañas Azules a las Nubladas, de madera tallada y pintada:

- relieve con montañas, colinas y bosques de arbolitos;
- ríos, lagos y mar de resina azul;
- caminos de tierra;
- pueblos, ruinas, torres y puentes en miniatura.

Lo que queda fuera (Erebor, el Bosque Negro, Rohan, Gondor, Mordor…) aparece como una flecha tallada en el borde, con su nombre.

- **Sin viaje** se ve la maqueta entera. Al escribir el origen y el destino, la cámara encuadra la ruta.
- **De viaje:**
  - un cordón del color del acento marca lo andado, hasta la Compañía;
  - lo que falta son puntos claros hasta un banderín en el destino;
  - la Compañía es una miniatura de héroe en su peana;
  - cada suceso queda como un alfiler donde ocurrió: verde si fue bueno, rojo si no.
- **Nombres.** Son etiquetas HTML encima del lienzo. Si dos se pisan, queda el más importante: primero el origen y el destino, después los lugares de la ruta, las flechas y el resto por orden.
- **Exagerado, como una maqueta.** El mapa mide unos 75 hexágonos y cabe en unos 450 px. A escala real, una casa o el cordón medirían un píxel. Por eso las miniaturas van 2,6 veces más grandes y la Compañía es mayor que un pueblo.

Debajo de la maqueta está el resto del panel:

1. La tira de la ruta: una raya con las paradas y la lista «Ruta del viaje».
2. El estado: hexágono, días, etapa y qué toca ahora.
3. «Lo último»: qué dijo la última tirada.
4. La Tirada de Marcha, el suceso de viaje, la Fatiga de la llegada y «Corregir el viaje».

En la Mesa, mientras dura el viaje, un aviso dice por dónde va la Compañía y abre el panel.

### 6.2 Reglas del viaje

Las coordenadas son propias, en hexágonos de 10 millas, con Bree en (0, 0) (`packages/content/src/tolkien/map.ts`). No es el mapa del libro: los lugares, los caminos y el relieve son de diseño propio.

- **Ruta.** Entre dos lugares del mapa se elige la más corta en días (Dijkstra). Un hexágono de camino o de campo abierto cuesta un día; uno difícil, dos. Los caminos se prefieren un poco. Cada tramo mide la línea recta por un factor de rodeo: 1,05 por camino, 1,15 por campo abierto y 1,25 por terreno difícil.
- **Fuera del mapa.** Si el origen o el destino no están en Eriador, se escriben a mano los hexágonos y cuántos son difíciles. La app reparte los difíciles a lo largo de la ruta.
- **Etapas.** La ruta se parte en etapas iguales de 20 hexágonos como mucho. Si hay un lugar a 4 hexágonos o menos del corte, se corta en él.
- **Tirada de Marcha.** Quien guía tira VIAJAR (`torRoll` con `march: true`):
  - si falla, avanzan 2 hexágonos (1 en otoño o invierno);
  - si tiene éxito, 3, y 1 más por icono.

  Los días suman 1 por hexágono, o 2 si es difícil. Con el rasgo Andariego, la Esperanza da 2 dados.
- **Suceso.** El suceso de viaje se tira en el hexágono donde está la Compañía, con el terreno que marca el mapa (se puede cambiar), y queda como parada. Después, el panel ofrece la tirada que pide («Resolver el suceso»), con la habilidad, el héroe y los dados del terreno ya puestos. El Contratiempo y el Atajo cambian solos los días.
- **Cómo viajan.** A pie, a caballo (la mitad de días, salvo en las Zonas Peligrosas) o en marcha forzada (la mitad de días y 1 de Fatiga por día). Al preparar el viaje se ve la Fatiga que costará.
- **Zonas Peligrosas.** Se marcan en el panel con sus hexágonos y su Peligro. Salen en la tira con borde de rayas y en la maqueta como una mancha: el suelo se tiñe de rojo, los árboles se secan y debajo va su nombre. Cuando ya no les quedan sucesos, la mancha pasa a ceniza. Se pinta en el propio relieve, cara a cara, solo cuando cambian las zonas. Las reglas: [doc 7 §5](07-the-one-ring.md#5-decisiones-de-reglas).
- **Fin de etapa y llegada.** Cada héroe tira VIAJAR para quitarse Fatiga: 1, y 1 más por icono. Al llegar, el viaje se termina en «Corregir el viaje».
- **Corregir.** Los días, el hexágono, la estación y cómo viajan se cambian a mano.

### 6.3 Espera a los dados

Como en el combate, mientras ruedan los dados de la Marcha el panel enseña el hexágono de antes y la maqueta no se mueve. Cuando paran, la Compañía avanza a saltitos (`shownJourney`). El alfiler de un suceso y la tirada que pide no aparecen hasta que paran sus dados, y los días no cambian hasta que paran los de la tirada que lo resuelve.

### 6.4 Coste

- Solo se pinta cuando algo cambia (`frameloop="demand"`).
- El relieve son unos 32 000 triángulos planos con color por vértice. Se calcula una vez por sesión (~80 ms) y se reutiliza al reabrir el panel. Los árboles van en una sola malla instanciada; las casas, ruinas, puentes y flechas, en una sola geometría.
- Hay una luz con sombras (2048 px). Sin tarjeta gráfica no hay sombras ni suavizado.
- La escena (~10 KB comprimidos) y las miniaturas que comparte con el combate (~2 KB) se descargan al abrir el panel.

### 6.5 Accesible

La maqueta y sus nombres van con `aria-hidden`. La tira de la ruta es una lista con nombre, y el estado y «Lo último» lo cuentan en texto. Sin 3D (menos movimiento, sin WebGL 2 o «Nunca») no hay maqueta, y el panel funciona igual.

Al probarlo salió un fallo de foco que afectaba a todos los diálogos. Si el botón pulsado se desactivaba mientras esperaba, el foco caía al `body` y Escape ya no cerraba el panel. Ahora el diálogo de encima recupera el foco.

### 6.6 Código

| Archivo | Qué hace |
|---|---|
| `packages/engine/src/tor/journey.ts` | Avance de la Marcha, etapas, días (también a caballo y en marcha forzada), terreno de cada hexágono y Zonas Peligrosas |
| `packages/content/src/tolkien/map.ts` | Lugares, caminos y lugares lejanos de Eriador; `findRoute` y `resolveMapPlace` |
| `apps/api/src/modules/tor/journey.ts` | Planear, recontar y corregir el viaje |
| `apps/web/src/table/tor/journey-state.ts` | El viaje que se ve (espera a los dados) y qué toca ahora |
| `apps/web/src/table/tor/journey-panel.tsx` | El panel «Viaje» y el aviso en la Mesa |
| `apps/web/src/table/tor/journey-resolve.tsx`, `journey-perils.tsx` | La tirada que resuelve un suceso y las Zonas Peligrosas |
| `apps/web/src/three/map/terrain.ts` | El relieve: costa, montañas, colinas, ríos, lagos, bosques y pantanos (sin Three.js) |
| `apps/web/src/three/map/route.ts` | La curva de la ruta, el punto de cada hexágono, la mancha de una Zona Peligrosa, el encuadre y las flechas del borde |
| `apps/web/src/three/map/journey-map.tsx` | Elige si hay maqueta y carga la escena (paquete principal) |
| `apps/web/src/three/map/map-scene.tsx` | `MapWorld`, la escena imperativa, y los nombres |

### 6.7 Pruebas

- `packages/engine/test/tor-journey.test.ts`: avance, etapas, días a pie, a caballo y en marcha forzada, Zonas Peligrosas y consecuencias de los sucesos.
- `packages/content/test/tolkien-map.test.ts`: rutas, nombres y alias.
- `apps/api/test/tor.test.ts` (bloque «Viaje») y `apps/api/test/mcp-tor.test.ts`: planear, marchar, sucesos con su hexágono, corregir y terminar.
- `apps/web/test/journey-map.test.ts`:
  - lo que se ve mientras ruedan los dados y qué toca después;
  - la ruta, el encuadre, la mancha de las Zonas Peligrosas y las flechas del borde;
  - que los lugares caigan en tierra y los vados y puentes, en un río.
- `apps/web/test/dialog.test.tsx`: Escape cierra el diálogo de encima aunque el foco haya caído al `body`.
- `e2e/tests/viaje-3d.spec.ts`, en ordenador y móvil:
  - la maqueta; la ruta de Bree a Rivendel; una Zona Peligrosa pintada con su nombre; la Marcha, que espera a los dados y luego anima; el suceso con su hexágono; el aviso en la Mesa;
  - sin 3D, la tira lleva el viaje; corregir y terminar;
  - a caballo, por una Zona Peligrosa, con la tirada que resuelve el suceso.

## 7. Efectos especiales

Decisión: [D25](04-decisiones-abiertas.md#d25).

### 7.1 Qué se ve

| Cuándo | Efecto |
|---|---|
| Sí, éxito | Resplandor verde, un anillo de luz que se abre y chispas que suben |
| No, fracaso | La luz se apaga, el anillo se cierra y caen esquirlas grises |
| Sí excepcional, gran éxito, Fortuna | Rayos y estallido dorados |
| No excepcional, herida de un héroe, Mala Fortuna | Todo se oscurece en rojo, se agrieta y salta en pedazos |
| Runa de Gandalf (12 en el dado de Proeza) | La runa se dibuja con luz y estalla en rayos, con su nombre debajo |
| Ojo de Sauron (11 en el dado de Proeza, Episodio de Revelación) | El Ojo se abre entre llamas, mira a los lados y se cierra, con su nombre debajo |
| Palabras de inspiración (Inspiración, evento sorpresa, 4W y Tabla de Saber) | Cada palabra se forma con partículas de lo que evoca y se deshace igual: «Quemar» arde, «Oculto» se vuelve sombra |

- La runa y el Ojo mandan sobre el resultado. Si de una jugada llegan varios sucesos, se ve un solo signo (el que más pesa) y luego las palabras.
- Cuando ataca un enemigo, se mira desde los héroes: que falle es un éxito, y que acierte, un fracaso.
- También se ven las tiradas de Claude y las del resto de la mesa, en cada pantalla.

### 7.2 Lo que evoca cada palabra

`packages/content/src/evocation.ts` reparte las palabras en 22 temas (fuego, agua, hielo, tormenta, tierra, naturaleza, sombra, luz, sangre, ruina, magia, acero, oro, alegría, calidez, niebla, arena, camino, tinta, ataduras, máquina y estrellas) por sus raíces en español y en inglés. Reconoce más del 85 % de las palabras de las tablas propias y más del 90 % de las de la Tabla de Saber. Como trabaja con raíces, también vale para las tablas que cada quien importe, aunque ahí reconoce menos. Una palabra sin tema se forma con polvo de luz, sin nada propio.

### 7.3 Sin estorbar

- Espera a que paren los dados 3D y unos 450 ms más, para que primero se lea el resultado.
- No recibe foco ni clics. Cualquier clic o tecla lo quita, y ese clic llega a donde iba.
- Como mucho hay tres en espera; si la mesa va más deprisa, se ven los últimos. Con la pestaña oculta no se guardan.
- Lo ya jugado no repite su efecto al entrar en la Mesa.
- Es `aria-hidden`: los lectores de pantalla oyen el resultado como siempre.
- En Ajustes, «Efectos especiales»: **Automático** (apagado si el sistema pide menos movimiento), **Siempre** (con menos movimiento, una imagen quieta) o **Nunca**. No necesita WebGL.

### 7.4 Coste

Se pinta en un `canvas` 2D solo mientras dura. Medido en un navegador sin ventana a 1280 × 720, entre 0,3 y 7 ms por fotograma. Lo que pinta se descarga aparte la primera vez que hace falta.

### 7.5 Código

| Archivo | Qué hace |
|---|---|
| `packages/content/src/evocation.ts` | Tema de cada palabra |
| `apps/web/src/fx/cues.ts` | Qué efecto merece cada suceso; solo mira los eventos |
| `apps/web/src/fx/fx-layer.tsx` | Cola de efectos y la capa sobre la Mesa |
| `apps/web/src/fx/scene.ts` | Arranca la escena del signo (`sign-scene.ts`) o de las palabras (`words-scene.ts`) |
| `apps/web/src/fx/particles.ts`, `sprites.ts`, `themes.ts` | Partículas, sus dibujos y el aspecto de cada tema |

### 7.6 Pruebas

- `packages/content/test/evocation.test.ts`: temas, idiomas y cuántas palabras de las tablas se reconocen.
- `apps/web/test/fx.test.tsx`: qué efecto da cada suceso, la cola, la capa y el ajuste.
- `e2e/tests/efectos.spec.ts`, en ordenador y móvil: las palabras, una respuesta, el clic que lo quita, volver a entrar y «Nunca».

## 8. Sonido

Decisión: [D31](04-decisiones-abiertas.md#d31).

### 8.1 Qué suena

| Cuándo | Sonido |
|---|---|
| Dados 3D | Cada golpe, en el momento en que se ve: sordo en el fieltro, hueco en la madera y seco contra otro dado; más fuerte cuanto más fuerte choca |
| Tirada sin dados 3D | Un puñado de dados que cae y se para en menos de medio segundo |
| Éxito y fracaso | Dos campanas que suben; dos cuerdas graves que bajan |
| Gran éxito y desastre | Un arpegio con metales lejanos; un gong roto con cascotes |
| Runa de Gandalf | Una campana por trazo y el estallido, a la vez que se dibuja |
| Ojo de Sauron | Un rugido grave que se abre y se cierra con el Ojo, con un susurro que no llega a ser palabra |
| Palabras de inspiración | Una nota por palabra y, debajo, lo que evocan las dos primeras con tema: fuego que crepita, viento, latidos, acero… (los 22 temas del §7.2) |

### 8.2 Sin estorbar

- Se enciende, se apaga y se prueba en Ajustes y en el panel «Voz y sonido» de la Mesa. Viene encendido, al 60 %, y cada dispositivo guarda lo suyo.
- **Solo suena después del primer clic o tecla en la página:** los navegadores no dejan antes. Lo que llegue antes no suena, ni entonces ni más tarde.
- Baja al 30 % mientras habla el GM.
- Un clic o una tecla que quitan un efecto también cortan su sonido.
- No depende de «menos movimiento». Con los efectos especiales apagados, los resultados siguen sonando.
- Con la pestaña oculta, calla. Lo ya jugado no suena al entrar en la Mesa.

### 8.3 Cómo se hace

Todo se sintetiza con Web Audio: osciladores, ruido filtrado y el eco de una sala pequeña, también calculado. No hay archivos, descargas ni licencias. El módulo de los sonidos pesa unos 3 KB comprimidos y se descarga con el primer gesto. Tras 12 segundos sin nada que sonar, el audio se duerme para no gastar batería.

Los golpes de los dados salen de la misma simulación que los mueve (§3.2): un cambio brusco de velocidad es un golpe, y su dirección dice contra qué. cannon-es solo avisa del primer contacto, así que sus avisos no bastan.

Un compresor evita que varios dados a la vez saturen. Medidos los 38 sonidos en el navegador, los picos quedan entre 0,1 y 0,45 al 60 % y por debajo de 0,85 al 100 % (1 es el máximo).

### 8.4 Código

| Archivo | Qué hace |
|---|---|
| `apps/web/src/sound/cues.ts` | Qué puede sonar y el sonido de cada efecto |
| `apps/web/src/sound/synth.ts` | Los sonidos |
| `apps/web/src/sound/engine.ts` | El ajuste, el primer gesto, el volumen y el descanso |
| `apps/web/src/sound/table-sounds.tsx` | Dados sin 3D y bajar mientras habla el GM |
| `apps/web/src/sound/sound-field.tsx` | El interruptor, el volumen y «Probar los sonidos» |
| `apps/web/src/three/dice/physics.ts` | `hits`: los golpes de cada tirada |

### 8.5 Pruebas

- `apps/web/test/sound.test.tsx`: cada sonido empieza y acaba solo, cuándo calla, el volumen mientras habla el GM, los efectos, los dados sin 3D y el ajuste.
- `apps/web/test/dice.test.ts`: los golpes van en orden, dentro de la tirada y de más a menos.
- `e2e/tests/sonido.spec.ts`, en ordenador y móvil: probar, preguntar, volver a entrar, apagar y los golpes de los dados 3D. Cuenta las notas que empiezan; cómo suenan hay que oírlo.

## 9. Pendiente

- **Viaje:** los nombres de las regiones están colocados a ojo.
- **Idea para los dados:** elegir sus colores en Ajustes.
