# 08 · Voz del GM

Las fases 1 y 2 están implementadas desde el 2026-12-15 ([D15](04-decisiones-abiertas.md#d15)), y las voces de los personajes, desde el 2026-12-16 ([D27](04-decisiones-abiertas.md#d27)). El §0 cuenta cómo funcionan y cómo se configuran. Desde el §1, el documento es la evaluación del 2026-12-14, que respondía a tres preguntas:

- cómo hacer que la narración de Claude como GM se oiga con voz de narrador teatral en español mexicano, con pausas y tensión, en las dos PCs de la Mesa;
- cómo hablarle al GM por voz;
- qué se puede usar hoy sin programar y qué necesita desarrollo.

Las cifras de precios son del 2026-12-14 y salen de las páginas oficiales citadas en el §9. Lo que no se pudo comprobar lleva la marca *(no verificado)*.

## 0. Lo implementado

### 0.1 Cómo funciona

1. Claude llama a `gm_narrate` con el texto de la narración (hasta 2 000 caracteres). Queda como evento `narration` del registro firmado y aparece en la Mesa como tarjeta «🎙 Narración del GM», sin las marcas. No tira dados ni cambia la partida; se puede anular con un retcon, o contar de nuevo con `replaces`, que anula la anterior.
2. Si la voz del servidor está configurada y quedan créditos del mes, el servidor empieza a generar el audio con ElevenLabs en ese momento, antes de que la Mesa lo pida.
3. Cada pantalla con «Narrar en esta pantalla» activado lee sola las narraciones nuevas cuando llegan (al momento, por el canal en vivo de [D23](04-decisiones-abiertas.md#d23), también con la pestaña en segundo plano). Si la opción «Usar la voz del servidor» está activada y hay audio, lo reproduce; si no, o si falla, lee con la voz del navegador.
4. El historial no se lee al abrir la Mesa. Cualquier tarjeta se puede oír con «▶ Escuchar».
5. Los navegadores no hablan hasta que alguien toca la página. Si llega una narración antes, la Mesa muestra un aviso «Hay 1 narración nueva del GM» con «Escuchar».

### 0.2 Configurar ElevenLabs en Render

En el panel de Render, *Environment* del servicio:

| Variable | Valor |
|---|---|
| `ELEVENLABS_API_KEY` | Clave de la API de ElevenLabs (*Developers → API Keys*), con permiso de Text to Speech |
| `ELEVENLABS_VOICE_ID` | Id de la voz del narrador, elegida tras oír sus muestras (§7). Conviene añadirla antes a *My Voices* en la Voice Library *(no verificado si la API lo exige)* |
| `ELEVENLABS_MODEL` | `eleven_v4_turbo`, ya puesto por `render.yaml` |
| `TTS_MONTHLY_CREDITS` | Tope de créditos al mes: 121 000 (plan Creator), ya puesto por `render.yaml`. Bájalo para gastar menos |

Las voces de los personajes son opcionales y van aparte (§0.6).

- Sin la clave o sin la voz del narrador, la Mesa usa la voz del navegador. Un valor inválido se ignora y no tumba el servicio.
- **Coste:** `eleven_v4_turbo` gasta 0,5 créditos por carácter enviado, etiquetas incluidas. Una narración de 500 caracteres son unos 250 créditos; 121 000 créditos dan para unas 480 narraciones al mes.
- **Tope:** al llegar al tope, la Mesa vuelve a la voz del navegador hasta el mes siguiente (mes UTC). Si ElevenLabs falla, se devuelven los créditos reservados.
- El panel de la voz muestra los créditos gastados del mes. El contador es el de la app; el de la cuenta de ElevenLabs puede diferir un poco.

### 0.3 Usar la voz en la Mesa

- El botón 🔈 de la cabecera abre «Voz y sonido»:
  - «Narrar en esta pantalla»;
  - «Usar la voz del servidor», con los créditos del mes;
  - la voz del navegador, la velocidad y el volumen;
  - las voces de los personajes (§0.6);
  - los sonidos de los dados y los resultados ([09 §8](09-graficos-3d.md#8-sonido)), que bajan mientras habla el GM;
  - «Probar la voz», que usa siempre la voz del navegador y no gasta créditos.
- Los ajustes se guardan en cada navegador. Si están en la misma habitación, activen la narración en **una sola PC**.
- Usen **Edge**: tiene las voces naturales es-MX (Jorge, Dalia). Chrome solo ve las locales, más robóticas.
- Para hablarle al GM, el modo de voz de Claude o el dictado de Windows (Win+H) en claude.ai. La Mesa no tiene micrófono.

### 0.4 Marcado de la narración

Claude escribe las marcas entre corchetes. Las mayúsculas y las tildes dan igual, y lo que va entre corchetes y no es una marca se quita. Las pausas son instantáneas; los estilos valen hasta la siguiente marca, y `[normal]` vuelve a la voz de siempre.

| Marca | También | Voz del navegador | ElevenLabs |
|---|---|---|---|
| `[pausa corta]` | `[short pause]` | Espera 250 ms | `[short pause]` |
| `[pausa]` | `[pause]` | Espera 500 ms | `[pause]` |
| `[pausa larga]` | `[long pause]` | Espera 1 000 ms | `[long pause]` |
| `[suspiro]` | `[sighs]` | Espera 400 ms | `[sighs]` |
| `[susurro]` | `[whispers]` | Velocidad ×0,85, volumen ×0,5 | `[whispers]` |
| `[grito]` | `[shouting]` | Velocidad ×1,1 | `[shouting]` |
| `[lento]` | `[slowly]` | Velocidad ×0,8 | `[slowly]` |
| `[dramático]` | `[dramatically]` | Velocidad ×0,9 | `[dramatically]` |
| `[tenso]` | `[nervous]` | Velocidad ×1,05, volumen ×0,9 | `[nervous]` |
| `[suave]` | `[softly]` | Velocidad ×0,95, volumen ×0,7 | `[softly]` |
| `[normal]` | | Velocidad y volumen de los ajustes | `[normal voice]` |
| `[voz: Nombre]` | `[voice: Name]` | Desde aquí habla ese personaje (§0.6) | Un trozo con su voz |
| `[narrador]` | `[narrator]` | Vuelve el narrador | Un trozo con la del narrador |

- La voz del navegador lee frase a frase y espera 600 ms entre párrafos.
- Con un modelo de ElevenLabs sin etiquetas (`eleven_multilingual_v2`, Flash), las pausas se envían como `<break time="…" />` y los estilos se quitan.
- La guía de Claude (`how_to_gm`, sección «Voice at the Table») le pide escribir para el oído: español de México con «ustedes», sin markdown, unas 120 palabras como máximo, las mecánicas en el chat y no repetir la narración en el chat.

### 0.5 Datos y API

- El audio se genera una vez por narración, aunque lo pidan las dos PCs a la vez, y se guarda 7 días en Postgres (`narration_audio`). El contador del mes vive en `voice_usage`.
- `GET /api/v1/adventures/:adventureId/narrations/:eventId/audio` sirve el MP3 con sesión y comprobación de pertenencia; lo ajeno da 404. El audio sale de nuestro origen, así que la CSP no cambia.
- `GET /api/v1/voice` da el estado: proveedor, modelo, créditos usados, tope y si hay audio del servidor.
- `POST /api/v1/adventures/:adventureId/narrate` es el caso de uso que usa `gm_narrate`.
- `GET` y `PATCH /api/v1/campaigns/:campaignId/voices` leen y cambian el reparto, que vive en `campaigns.voices`.
- La narración sale hacia ElevenLabs, y hacia Microsoft o Google con las voces en línea del navegador. Las voces locales no envían nada.

### 0.6 Varias voces

El narrador cuenta y cada personaje habla con su voz. Claude marca quién habla dentro del texto:

```text
La puerta cede. [voz: Berit] [grito] ¡Al suelo! [narrador] La viga se parte en dos.
```

Un salto de línea devuelve la palabra al narrador, y cada voz empieza con el estilo normal. Sin marcas, lo lee todo el narrador. La tarjeta quita las marcas, así que el texto tiene que dejar claro quién habla.

**El reparto.** Cada personaje tiene un tipo de voz: masculina, masculina grave, anciano, femenina, anciana, aguda (niños, duendes) o criatura. Se guarda en la campaña y vale para todas sus aventuras. La primera vez que alguien habla, su tipo lo elige:

1. Claude, con `cast` en `gm_narrate`, según quién es el personaje;
2. si Claude no dice nada, la app: busca palabras claras («anciana», «niño», «guerrera»…) en el nombre, las notas o el concepto del personaje y, si no hay ninguna, reparte el tipo menos usado. No adivina por el nombre propio.

En «Voz y sonido → Voces de los personajes», cualquiera que juegue lo cambia, añade a alguien o lo quita. Lo que pone la mesa manda: Claude ya no puede cambiarlo.

**Con ElevenLabs**, cada tipo suena con la voz que se le ponga, en uno de estos dos sitios:

- En Render, para todas las campañas. Todas son opcionales:

| Variable | Tipo |
|---|---|
| `ELEVENLABS_VOICE_MALE` | Masculina |
| `ELEVENLABS_VOICE_DEEP_MALE` | Masculina grave |
| `ELEVENLABS_VOICE_OLD_MAN` | Anciano |
| `ELEVENLABS_VOICE_FEMALE` | Femenina |
| `ELEVENLABS_VOICE_OLD_WOMAN` | Anciana |
| `ELEVENLABS_VOICE_HIGH` | Aguda |
| `ELEVENLABS_VOICE_CREATURE` | Criatura |

- En la app, para una campaña: «Voces de ElevenLabs de esta campaña», en el mismo panel. Solo lo ve quien la creó, y manda sobre Render. También se puede cambiar ahí la del narrador.

Un tipo sin voz usa la más parecida (la grave usa la masculina, la anciana usa la femenina…) y, si no hay ninguna, la del narrador. Con dos, `MALE` y `FEMALE`, ya se nota.

El id se copia en ElevenLabs: *Voices → menú de la voz → Copy voice ID*. Con el plan gratuito, la API no admite las voces de la Voice Library.

- **Cómo se genera.** Si en la narración hay más de una voz, se pide de una vez al servicio de diálogos de ElevenLabs (*Text to Dialogue*), que las une en un solo audio. Si hay una sola, se pide como siempre.
- **Coste.** Se cuenta igual, por carácter. ElevenLabs no publica un precio aparte para los diálogos *(no verificado)*.
- **El modelo.** La documentación dice que los diálogos funcionan con Eleven v4 y v3, pero no nombra `eleven_v4_turbo` *(no verificado)*. Si lo rechaza, el narrador lee toda la narración y el panel dice el código del error. En ese caso pon `ELEVENLABS_DIALOGUE_MODEL=eleven_v4`: solo se usa con más de una voz y gasta 1 crédito por carácter en lugar de 0,5.
- **Modelos sin etiquetas** (`eleven_multilingual_v2`, Flash): no hay diálogos, salvo con `ELEVENLABS_DIALOGUE_MODEL`.
- El audio ya generado (7 días) no cambia al cambiar el reparto, y volver atrás en la partida no lo deshace.

**Con el navegador**, cada tipo busca una voz del registro que le va, distinta de la del narrador, y cambia el tono y la velocidad. Las voces naturales de Edge no cambian de tono: con solo Jorge y Dalia se distinguen dos personajes, no más.

### 0.7 Qué cambió respecto al plan del §4

- Quién habla no es un campo aparte (`speaker`), sino una marca dentro del texto: una narración puede tener varias voces.
- No hay botón «Activar voz del GM»: cada pantalla tiene su interruptor, y el aviso «Escuchar» cubre el bloqueo del navegador.
- El tope cuenta créditos, no caracteres: `TTS_MONTHLY_CREDITS` en lugar de `TTS_MONTHLY_CHAR_LIMIT`.
- Hay más marcas: `[pausa corta]`, `[suspiro]`, `[dramático]`, `[tenso]`, `[suave]` y `[normal]`.
- Las fases 3 (reproductor en claude.ai) y 4 (micrófono en la Mesa) siguen sin hacer.

## 1. Resumen y recomendación

1. **Hoy, sin código: probar el modo de voz de Claude.** Ya existe en web, escritorio y móvil, en todos los planes. Habla «Spanish (Latin America)» y usa las herramientas conectadas igual que el chat de texto. Si el conector del GME funciona en modo de voz (la documentación no menciona los conectores personalizados) y juegan en la misma habitación, esta es la demo de esta tarde. No se puede elegir acento mexicano ni controlar el tono de la voz.
2. **Plan B para hoy, también sin código.** Se juega en el chat de texto de claude.ai abierto en Microsoft Edge. Para oír la narración, se selecciona y se usa *Leer en voz alta* con una voz neural mexicana de Microsoft (Jorge o Dalia). Para hablarle al GM, se dicta con Win+H. Coste cero. La voz es clara pero plana, y solo se oye en esa PC.
3. **Primer desarrollo recomendado: `gm_narrate` + voz del navegador en la Mesa.** Claude publica cada narración con una herramienta MCP nueva. La Mesa la lee en voz alta con la Web Speech API en cada PC que active «Voz del GM». No necesita claves, no cuesta nada, no cambia la CSP y encaja con D2. Esfuerzo: unos **2 días**. Las dos PCs la oyen, pero el dramatismo sale sobre todo de cómo escriba Claude (frases cortas, pausas) y de la voz que tenga cada navegador.
4. **Si la voz del navegador no basta: ElevenLabs en el servidor, detrás de la misma herramienta.** De las opciones revisadas, es la única con dramatización real en español mexicano. Tiene voces de la Voice Library con acento `es-mexican` y etiquetas como `[whispers]`, `[pause]` o `[dramatically]` en `eleven_v4`. Esfuerzo: **2–3 días más**, reutilizando la fase anterior. Coste: el plan gratuito da para menos de una sesión al mes y no permite voces de la biblioteca por API, así que en la práctica hace falta Starter (6 USD/mes) o Creator (22 USD/mes). Gemini 3.8 Flash TTS es una alternativa barata (unos 0,20 USD por sesión, con nivel gratuito), pero no se ha comprobado si su acento suena mexicano: hay que oír una muestra.
5. **No ahora: ElevenLabs Agents** (conversación por voz completa). Admite Claude como LLM y nuestro MCP como herramientas. A cambio cuesta 0,08 USD/min más el LLM, el GM sale de claude.ai y nuestro servidor tendría que emitir un token de larga duración.
6. **Descartados:** OpenAI `gpt-4o-mini-tts` (OpenAI lo apaga el 2027-01-06), Hume Octave (anunció el cierre de su API para el 2026-11-13) y Piper en el navegador (63 MB por voz y entonación plana).

**Lo que decidió el usuario** (2026-12-15, ver [D15](04-decisiones-abiertas.md#d15)): fases 1 y 2; juegan en la misma habitación; la narración vive en una tarjeta del registro; presupuesto del plan Creator (22 USD/mes) con `eleven_v4_turbo`; una sola voz, que elige oyendo las muestras de la Voice Library.

## 2. Comparativa

Supuesto de volumen para los costes: una sesión de 2 h tiene unas 25 narraciones de unos 500 caracteres. Son unos 12 500 caracteres, o unos 14 minutos de audio (estimación, no medida).

| Opción | Acento mexicano | Dramatización | Latencia | Coste | Esfuerzo | ¿Se oye en las dos PCs? | ¿Hoy sin código? |
|---|---|---|---|---|---|---|---|
| **A.** Modo de voz de Claude | «Español (Latinoamérica)»; no se elige acento | Solo la del texto; sin control de prosodia documentado | Por turnos: escucha, piensa y responde (segundos) | Incluido en el plan; cuenta para los límites de uso | 0 | No: solo el dispositivo que habla con Claude | Sí, si el conector funciona en voz *(no verificado)* |
| **B.** Edge *Leer en voz alta* sobre claude.ai | Sí: voces neurales es-MX de Microsoft | Baja: lectura plana, velocidad ajustable | Manual: seleccionar y pulsar | 0 | 0 | No: solo la PC de claude.ai | Sí |
| **C.** Mesa + Web Speech (`gm_narrate`) | Sí en Edge; en Chrome, voces locales es-MX o «Google español de Estados Unidos» | Baja-media: pausas, velocidad, volumen y otra voz para los PNJ | 0–4 s de sondeo + menos de 1 s | 0 | ~2 días | Sí | No |
| **D.** MCP App con reproductor en claude.ai | Como C (o E si se usa audio del servidor) | Como C o E | Inmediata tras la herramienta | 0 | +1 día sobre C | No: solo claude.ai | No |
| **E.** Mesa + ElevenLabs en el servidor | Alta: voces de biblioteca `es-mexican` | Alta: etiquetas de audio en `eleven_v4`/`v3` | 0–4 s de sondeo; se puede generar antes de que llegue | Gratis: unos 10 000 caracteres al mes. Starter: 6 USD/mes. Creator: 22 USD/mes | +2–3 días sobre C | Sí | No |
| **F.** Mesa + Gemini 3.8 Flash TTS | Por oír: el acento se elige por voz, no por estilo | Media-alta: estilo en lenguaje natural y etiquetas `<whispers>` | Como E | Nivel gratuito (Google usa el contenido para mejorar sus productos); de pago, unos 0,20 USD por sesión | +2–3 días sobre C, más codificar el audio | Sí | No (se puede oír en AI Studio) |
| **G.** Mesa + Azure Speech | Sí: las mismas voces que Edge y más es-MX | Media: SSML con `prosody` y `break`; los estilos de las voces HD solo están documentados en inglés | Como E | F0: 0,5 M caracteres neurales al mes gratis | +2–3 días sobre C | Sí | No |
| **H.** ElevenLabs Agents | Alta (misma biblioteca que E) | Alta | Conversación en tiempo real | 0,08 USD/min + LLM a precio de Anthropic; unos 15 min/mes gratis *(no verificado)* | 2–4 días (token de servicio + agente) | Solo quien esté en la llamada | No |
| **I.** Conector de ElevenLabs en claude.ai, a mano | Alta | Alta | Decenas de segundos por clip | Gasta créditos: 1 por carácter con `eleven_v4` | 0 | Solo quien abre el clip | Sí, para momentos clave |

## 3. Lo que se puede hacer hoy sin código

### 3.1 Prueba A: modo de voz de Claude (10 minutos)

1. En claude.ai, ve a *Settings → Capabilities → Voice → Spoken language* (o *Settings → General → Voice → Language*) y elige español de Latinoamérica. Cambiar el idioma de la interfaz no cambia el de la voz.
2. Abre una conversación con el conector del GME activado y pega la instrucción de estilo del §3.3.
3. Pulsa el icono de onda de sonido (abajo a la derecha en web y escritorio; junto al micrófono en el móvil). Elige una voz y, en el móvil, la velocidad.
4. Di: «Haz de Game Master de mi aventura». Comprueba tres cosas:
   - que Claude llama a las herramientas del GME y que la Mesa muestra las tiradas;
   - cuántas veces pide permiso para usar una herramienta: interrumpe el ritmo, así que conviene marcar *Always allow* en el chat de texto antes de empezar *(no verificado si se respeta en voz)*;
   - si suena aceptable y si obedece a «narra más despacio» o «susurra» *(no documentado)*.
5. Si juegan en la misma habitación, el móvil o la PC que habla con Claude hace de altavoz para los dos.

### 3.2 Plan B: Edge *Leer en voz alta* y dictado de Windows

1. Abre claude.ai en **Microsoft Edge**, que viene con Windows. Pega la instrucción del §3.3 al empezar.
2. Para oír una narración, selecciónala, abre el menú contextual y elige **Leer en voz alta la selección**. Para leer toda la página, usa Ctrl+Mayús+U.
3. En *Opciones de voz*, elige una voz **Natural** de «Spanish (Mexico)». El catálogo en línea de Edge incluye `es-MX-JorgeNeural` y `es-MX-DaliaNeural`; el nombre exacto que se ve en el menú no está verificado. Baja la velocidad un punto: suena más a narrador.
4. Para hablarle al GM, pon el cursor en el cuadro de texto de claude.ai y pulsa **Win+H**. El dictado de Windows admite español de México; el idioma se cambia con Win+Espacio.

Funciona en la PC de otra persona sin instalar nada, si tiene Edge. En Chrome no aparecen las voces neurales de Windows; solo las locales (en la PC de desarrollo están Microsoft Sabina y Microsoft Raúl, es-MX), que suenan más robóticas.

### 3.3 Instrucción de estilo para Claude

Se pega al principio de la conversación. Vale para A y B. No usa etiquetas entre corchetes, porque *Leer en voz alta* las leería en voz alta.

```text
En esta partida eres el Dungeon Master y tu narración se va a escuchar en voz alta.
- Escribe en español de México: "ustedes", nunca "vosotros". Modismos mexicanos, pocos.
- Narra como en un radioteatro: frases cortas, ritmo que cambia, tensión que sube.
- Marca las pausas con puntos suspensivos y con punto y aparte.
- En la narración no uses markdown, viñetas, encabezados ni emojis.
- Primero la escena, con 120 palabras como máximo. Después, en una línea aparte que
  empiece por "Mecánica:", las tiradas y los números.
- Termina cada turno con una pregunta directa a los jugadores.
```

### 3.4 Opcional, gasta créditos: el conector de ElevenLabs en claude.ai

En la misma conversación que el GME, con el conector de ElevenLabs activado, se le puede pedir a Claude que genere en audio la apertura de una escena con una voz mexicana de la biblioteca (§7). ElevenLabs dice que el audio aparece «en la conversación»; si claude.ai lo muestra con un reproductor está *(no verificado)*. Con `eleven_v4`, cada carácter cuesta un crédito. Una apertura de 800 caracteres son 800 créditos, y el plan gratuito trae 10 000 al mes. Sirve para momentos clave, no para toda la sesión. No se pudo consultar el plan de la cuenta: el conector no tiene permiso de lectura de uso.

### 3.5 Si juegan en casas distintas

A y B solo suenan en un dispositivo. Para hoy, la opción es una llamada (Discord o Meet) en la que esa PC comparta el audio. La fase 1 (§4) quita esta dependencia.

## 4. Plan por fases

| Fase | Qué | Esfuerzo | Depende de |
|---|---|---|---|
| 0 | Pruebas del §3 | 0 h de código, unos 30 min | Nada |
| 1 | `gm_narrate` + voz del navegador en la Mesa | ~2 días (15–17 h) | Sesión compartida, para que la oiga la segunda PC |
| 2 | Voz en el servidor (ElevenLabs; adaptador para Gemini) | +2–3 días (unas 15 h) | Fase 1 y presupuesto |
| 3 | MCP App con reproductor en claude.ai (opcional) | ~1 día | Fase 1 |
| 4 | Micrófono en la Mesa para la segunda PC (opcional) | ~1 día | Sesión compartida |
| — | ElevenLabs Agents (aparcado) | 2–4 días + coste por minuto | Token de servicio en OAuth |

### Fase 1: `gm_narrate` y voz del navegador

- **Contrato y API.** Un evento de narración con `text` (hasta unos 2 000 caracteres) y `speaker` opcional (`narrator` o el nombre de un PNJ). Se guarda por un caso de uso, como el resto de jugadas, y llega a la Mesa por el mismo sondeo de 4 s (`LIVE_REFETCH_MS`). Otra posibilidad es guardarla como entrada del diario con un tipo propio (hoy `add_journal_note` crea entradas del diario); hay que decidir cuál al implementar.
- **Herramienta MCP.** Va en un módulo común (no `mythic_` ni `tor_`) y se registra en `TOOL_MODULES`. La descripción le dice al modelo cuándo usarla: toda narración que deba oírse pasa por ella.
- **Guía (`guide.ts`).** Una sección «escribir para el oído» con las reglas del §3.3 y el marcado neutro de abajo.
- **Mesa.** Un lector con estas funciones:
  - cola de narraciones nuevas: el historial no se lee al abrir la página;
  - el botón «Activar voz del GM», obligatorio porque Chrome exige un gesto del usuario antes de `speechSynthesis.speak()`;
  - un interruptor «Narrar en esta pantalla», para que en la misma habitación hable solo una PC;
  - selector de voz que prefiere es-MX, luego es-US, es-419 y es;
  - velocidad y volumen;
  - botones de repetir y saltar en cada tarjeta;
  - el texto se parte en frases, porque las voces de Google en Chrome se cortan a los 14 s;
  - preferencias en `localStorage`.
- **Pruebas.** Unitarias con un `speechSynthesis` falso y un humo e2e. Textos en es y en (D7).
- **Seguridad.** Sin cambios en la CSP: `speechSynthesis` no hace peticiones desde la página. Sin claves.

**Marcado neutro.** Claude lo escribe en la narración. Cada motor lo traduce y la Mesa lo quita del texto que muestra. Esta es la propuesta original; el marcado implementado está en el §0.4.

| Marca | Web Speech (fase 1) | ElevenLabs `eleven_v4` (fase 2) |
|---|---|---|
| `[pausa]` | Corta la frase y espera 400 ms | `[pause]` |
| `[pausa larga]` | Corta la frase y espera 1 000 ms | `[long pause]` |
| `[susurro]` | Volumen 0,5 y velocidad 0,85 | `[whispers]` |
| `[grito]` | Volumen 1 y velocidad 1,1 | `[shouting]` |
| `[lento]` | Velocidad 0,8 | `[slowly]` |
| `«…»` con `speaker` | Otra voz del navegador | Otra voz, o la misma con etiqueta |

Edge no aplica cambios de tono (`pitch`), así que el marcado se apoya en la velocidad, el volumen y las pausas.

### Fase 2: voz en el servidor

- **Interfaz `TtsProvider`.** El primer adaptador es ElevenLabs: `POST /v1/text-to-speech/{voice_id}` con `eleven_v4` (más expresivo) o `eleven_v4_turbo` (~100 ms y la mitad de precio), en MP3 de 64 kbps. Se puede añadir un adaptador de Gemini o Azure sin tocar la Mesa.
- **Generación anticipada.** Cuando Claude llama a `gm_narrate`, el servidor empieza a generar el audio en segundo plano. Para cuando la Mesa sondea (0–4 s después), ya suele estar listo.
- **Una sola generación por narración.** Las dos PCs piden el mismo audio; si el segundo pedido llega mientras se genera, espera al primero. Se guarda en Postgres con caducidad, por ejemplo 7 días. El disco de Render gratis se borra en cada reinicio. A 64 kbps, una sesión ocupa unos 7 MB.
- **Endpoint.** `GET /api/v1/adventures/:id/narrations/:eventId/audio`, con sesión, comprobación de pertenencia y 404 para lo ajeno, como en el resto de la API. La Mesa lo reproduce con `<audio src>` del mismo origen, así que la CSP no cambia: `media-src` hereda `default-src 'self'`. Si algún día se usan URLs `blob:`, habría que añadir `media-src 'self' blob:`.
- **Clave.** `ELEVENLABS_API_KEY` como variable de entorno de Render (`sync: false` en `render.yaml`). No se registra en los logs ni llega al navegador. El navegador nunca habla con ElevenLabs.
- **Presupuesto.** Un tope mensual (implementado como `TTS_MONTHLY_CREDITS`, en créditos) y un contador mensual. Si se agota o el proveedor falla, la Mesa vuelve a la voz del navegador sin cortar la partida.
- **Coste por sesión de 12 500 caracteres** (§2):

  | Modelo | Créditos por sesión | Free (10 000) | Starter (30 000) | Creator (121 000) |
  |---|---|---|---|---|
  | `eleven_v4` | 12 500 | 0,8 sesiones | 2,4 sesiones | 9,7 sesiones |
  | `eleven_v4_turbo` | 6 250 | 1,6 sesiones | 4,8 sesiones | 19 sesiones |

  Los créditos de cada plan salen de la página de planes. La página de precios de la API da otras cifras (por ejemplo, 75 000 caracteres en Starter); hay que comprobarlo en la cuenta.

### Fase 3 (opcional): reproductor dentro de claude.ai

claude.ai y Claude Desktop muestran MCP Apps de conectores personalizados: HTML en un iframe aislado que declara sus dominios en `_meta.ui.csp`. Uno de los ejemplos oficiales reproduce audio. `gm_narrate` podría mostrar un botón «▶ Escuchar» en el propio chat. Está *(no verificado)* que la Web Speech API funcione dentro de ese iframe. Solo lo oye quien usa claude.ai, así que complementa a la Mesa pero no la sustituye.

### Fase 4 (opcional): micrófono en la Mesa

La segunda PC no tiene claude.ai delante. Un botón de micrófono en la Mesa (`SpeechRecognition` con `lang = 'es-MX'`) dejaría su mensaje en una cola. Claude la leería con una herramienta cuando el jugador de claude.ai envíe el siguiente mensaje, porque Claude no actúa por sí solo. Solo merece la pena si juegan en casas distintas.

### Aparcado: ElevenLabs Agents

Habría que hacer dos cosas:
- un **token de servicio** de larga duración en nuestro servidor OAuth: scope `gme:play`, solo su SHA-256 en la base de datos, revocable desde *Apps conectadas* y auditado. ElevenLabs no hace el flujo con inicio de sesión del usuario (DCR + PKCE): acepta un token fijo en `Authorization`, cabeceras propias o conexiones OAuth2 *client credentials*, Bearer o JWT;
- un agente con Claude como LLM, `eleven_v4_turbo` o `eleven_v3_conversational`, una voz mexicana y nuestro `/mcp` con `STREAMABLE_HTTP`. Se abre con su enlace público, sin incrustar el widget en la Mesa, que obligaría a relajar la CSP.

Una sesión de 2 h costaría unos 9,60 USD de plataforma más el LLM. El GM deja de vivir en la conversación de claude.ai.

## 5. Riesgos

- **Autoplay.** Ningún navegador reproduce voz sin un gesto previo del usuario. El botón «Activar voz del GM» es obligatorio y hay que pulsarlo cada vez que se abre la Mesa.
- **Cada PC suena distinto.** Las voces neurales de Windows solo aparecen en Edge. Chrome y Firefox ven otras, y un Mac otras (Paulina, es-MX). Hay que recomendar Edge y dejar elegir la voz.
- **Eco en la misma habitación.** Con el canal en vivo las PCs se enteran casi a la vez, pero cada una carga el audio a su ritmo. Si están juntos, debe narrar una sola PC.
- **Privacidad del texto.** Las voces en línea de Edge mandan el texto a Microsoft; las de Google en Chrome, a Google. ElevenLabs, Gemini y Azure reciben la narración. En el nivel gratuito, Google usa ese contenido para mejorar sus productos. Las voces locales (Sabina, Raúl) no envían nada.
- **Modo de voz de Claude.**
  - Que funcione con conectores personalizados no está documentado.
  - Los permisos por herramienta pueden cortar el ritmo.
  - No hay control de acento ni de prosodia.
  - Las respuestas en voz tienden a ser cortas.
- **ElevenLabs.**
  - El plan gratuito no permite voces de la Voice Library por API.
  - Las voces de la biblioteca son de terceros: pueden cambiar o retirarse *(no verificado el plazo)*.
  - `eleven_v3` tiene un límite de 5 000 caracteres por petición.
  - Las etiquetas solo funcionan en `eleven_v4`, `eleven_v4_turbo`, `eleven_v3` y `eleven_v3_conversational`; otros modelos las leen como palabras. Por eso el marcado es neutro y cada adaptador lo traduce.
- **Proveedores que desaparecen.** OpenAI apaga `gpt-4o-mini-tts` el 2027-01-06 y Hume anunció el cierre de su API de TTS para el 2026-11-13. La interfaz `TtsProvider` y la vuelta a la voz del navegador limitan el daño.
- **Render gratis.**
  - Puede reiniciarse en cualquier momento: la caché no debe vivir en memoria ni en disco.
  - El tráfico de salida cuenta contra el cupo del espacio de trabajo; la cifra no está verificada. Si se pasa y no hay tarjeta, Render suspende los servicios hasta fin de mes.
  - El audio de Gemini sale en PCM/WAV, unos 2,9 MB por minuto: habría que codificarlo antes de servirlo.
- **Reconocimiento de voz en la nube.** El de Edge dio errores `network` entre abril y junio de 2026, en varios países (México incluido), hasta que Microsoft lo arregló el 24 de junio. El modelo local de Edge solo admite es-ES y solo en Canary o Dev.
- **Token de larga duración (si se hace H).** Vive en un tercero. Tiene que ser revocable, de un solo scope y auditado.

## 6. Detalle por opción

### A. Modo de voz de Claude

- Disponible en iOS, Android, Claude Desktop y la web, en todos los planes. El plan gratuito usa Haiku y una sola herramienta conectada. Cuenta para los límites de uso.
- Idiomas: el anuncio del 2026-07-23 enumera «Spanish (Latin America)» y «Spanish (Spain)». El soporte de idiomas distintos del inglés está en beta. Claude no detecta el cambio de idioma: se fija en ajustes o se le pide.
- Voces: hay un conjunto cerrado de voces predefinidas, sin clonación. La documentación no menciona acentos ni control de estilo.
- Herramientas: «Connected tools work the same way in voice mode as they do in text chat», con Gmail, Calendar, Docs y Slack como ejemplos. No menciona los conectores personalizados ni MCP *(no verificado)*. Claude pide permiso antes de usar una herramienta.
- Funciona con manos libres o pulsando para hablar. La transcripción queda en el chat y el audio no se guarda.

### B. Edge *Leer en voz alta*

- Viene con Edge, y Edge viene con Windows. Las voces «Natural» funcionan en línea.
- El catálogo en línea de Edge (el mismo que usa `edge-tts`) incluye `es-MX-JorgeNeural` (voz masculina) y `es-MX-DaliaNeural` (voz femenina).
- Es manual y suena en una sola PC. Lee lo que se seleccione, así que hay que dejar las mecánicas fuera de la selección (§3.3).

### C. Web Speech en la Mesa

- Edge expone sus voces naturales en línea a `speechSynthesis`. Chrome y Firefox no muestran las voces naturales de Windows (Readium, 2024).
- Chrome exige que la página haya recibido un gesto del usuario antes de `speak()`, desde Chrome 71. Basta con una vez por pestaña.
- Las voces de Google en Chrome fallan con frases de más de unos 14 s y no emiten eventos de límite de palabra. Edge no cambia el tono.
- No hay SSML. El control se limita a la voz, la velocidad, el volumen, el tono y las pausas entre frases.

### D. MCP App en claude.ai

- Un `ui://` con `text/html;profile=mcp-app` enlazado desde `_meta.ui.resourceUri` de la herramienta. Se muestra en un iframe aislado y los orígenes externos se declaran en `_meta.ui.csp`.
- Claude pide permiso para mostrar la app. En mayo de 2026 hubo un informe de apps que no se pintaban en claude.ai.

### E. ElevenLabs

| Modelo | Uso | Latencia (mediana del modelo) | Etiquetas |
|---|---|---|---|
| `eleven_v4` | El más expresivo; más de 90 idiomas | No publicada | Sí |
| `eleven_v4_turbo` | Tiempo real | ~100 ms | Sí |
| `eleven_v3` | Generación anterior, dramático; 5 000 caracteres por petición | No publicada | Sí |
| `eleven_v3_conversational` | Tiempo real, dramático | ~165 ms | Sí |
| `eleven_multilingual_v2` | Estable en textos largos; lista español de España y de México | No publicada | No |
| `eleven_flash_v2_5` | Rápido y barato | ~100 ms | No |

- Las etiquetas van entre corchetes antes de las palabras a las que afectan y duran hasta la siguiente. Algunas: `[whispers]`, `[dramatically]`, `[slowly]`, `[nervous]`, `[deep voice]`, `[sighs]`, `[gasps]`, `[pause]`, `[long pause]`. Tienen que describir cómo se dice, no lo que se hace.
- Precio de la API por cada 1 000 caracteres: 0,08 USD para `v4`, `v3` y `multilingual_v2`; 0,04 USD para `v4_turbo`, `v3_conversational` y Flash.
- Créditos por carácter en la API: 1 para `v4`, `v3` y `multilingual_v2`; 0,5 para Turbo, Flash y `v3_conversational`.
- Planes (precio y créditos al mes):

  | Plan | Precio | Créditos | Notas |
  |---|---|---|---|
  | Free | 0 USD | 10 000 | Sin licencia comercial; sin voces de la Voice Library por API |
  | Starter | 6 USD | 30 000 | 1 USD el primer mes, promoción que acaba el 29 de diciembre |
  | Creator | 22 USD | 121 000 | 11 USD el primer mes |

### F. Gemini TTS (Google)

- Modelos de la API de Gemini: `gemini-3.8-flash-tts` y `gemini-3.8-flash-lite-tts`, que sustituyen a `gemini-3.1-flash-tts-preview`. Hablan español sin variantes regionales en la lista. En Cloud Text-to-Speech, es-MX figura como *Preview*.
- El estilo se da en lenguaje natural con `speech_metadata.style` (por ejemplo, «whispered urgently» o «speaking slowly»). Las vocalizaciones van entre ángulos (`<whispers>`, `<sigh>`, `<long pause>`). El acento **no** se pone en el estilo: se elige una voz regional de su biblioteca o se diseña una.
- Precio de `gemini-3.8-flash-tts`: hay nivel gratuito. De pago: 0,50 USD por millón de tokens de texto y 9 USD por millón de tokens de audio hasta el 2026-12-31. Desde el 2027-01-01, 1 USD y 18 USD. El audio cuenta 25 tokens por segundo, así que una sesión de 14 min cuesta unos 0,19 USD (unos 0,38 USD en 2027).
- Los límites del nivel gratuito solo se ven en AI Studio *(no verificado)*. Para usuarios del EEE, Suiza o Reino Unido, los términos cambiaron en 2025; hay que revisarlos antes de usarlo.
- Devuelve WAV o PCM de 24 kHz, sin MP3.

### G. Azure Speech (Microsoft)

- F0: 0,5 millones de caracteres neurales al mes gratis. Las voces HD no entran en el nivel gratuito. Los precios de pago aparecen ocultos en la página.
- Voces es-MX: Jorge y Dalia (las mismas que en Edge), Beatriz, Cecilio, Gerardo, Marina y más. HD: `es-MX-Ximena:DragonHDLatestNeural` y `es-MX-Tristan:DragonHDLatestNeural` (GA).
- Las voces neurales normales aceptan SSML completo (`prosody`, `break`). Los estilos de las voces HD (`whispering`, `fearful`…) están documentados solo para contenido en inglés.
- Hace falta una suscripción de Azure. Aporta poco sobre la opción C en Edge, salvo que la voz es la misma en cualquier navegador.

### H. ElevenLabs Agents

- LLM: Claude (Opus 5.5, Sonnet 5.5, Haiku 5.5 y anteriores). ElevenLabs cobra lo mismo que el proveedor, con un 10 % más en algunos modelos de Claude por precios regionales de Vertex.
- MCP: transporte SSE o Streamable HTTP. Para autenticarse acepta un token secreto (cabecera `Authorization`), cabeceras propias o una conexión de autenticación (OAuth2 *client credentials*, Basic, Bearer, JWT). Las herramientas pueden pedir aprobación siempre, por herramienta o nunca. El tiempo de espera por llamada va de 5 a 300 s.
- Precio: 0,08 USD por minuto, 0,16 USD por encima del límite de concurrencia. El plan gratuito incluye unos 15 minutos al mes *(la página no rotula las filas por plan; asignación no verificada)*.

### Descartados

- **OpenAI TTS.** `gpt-4o-mini-tts` acepta instrucciones de acento y tono, pero sus voces están optimizadas para inglés. OpenAI lo apaga el 2027-01-06 y su sucesor (`gpt-realtime-2.1-mini`) solo funciona con la Realtime API.
- **Hume Octave.** Tenía instrucciones de actuación en español, pero Hume anunció el cierre de sus API de TTS y EVI para el 2026-11-13. Hoy su sección de TTS solo documenta otra API, la Audio Decisions API; la fecha sale de resultados de búsqueda y de una página de un competidor *(no verificado en una fuente oficial vigente)*.
- **Piper en el navegador.** Hay voces `es_MX-ald-medium` y `es_MX-claude-high`, de unos 63 MB cada una. Exigiría `'wasm-unsafe-eval'` en la CSP y su entonación es plana.

## 7. Muestras propuestas (las genera el usuario)

Para decidir entre C, E y F hace falta oír el mismo texto con cada motor. Las previsualizaciones de la Voice Library se escuchan gratis en la web de ElevenLabs. Generar audio gasta créditos, así que lo decide el usuario.

**Texto de prueba** (unos 400 caracteres; versión con etiquetas para `eleven_v4`):

```text
[softly] La puerta de la cripta cede con un crujido largo… [pause] Huele a tierra mojada
y a cera vieja. Al fondo del pasillo, una antorcha se enciende sola. [whispers] Nadie la
tocó. [pause] Ustedes se miran. El eco de sus pasos tarda demasiado en volver…
[dramatically] y entonces, desde la oscuridad, alguien pronuncia sus nombres.
[long pause] ¿Qué hacen?
```

Para Edge, Claude y Gemini se usa el mismo texto sin etiquetas.

| # | Motor y voz | Coste |
|---|---|---|
| 1 | Edge *Leer en voz alta*, Jorge y Dalia (es-MX) | 0 |
| 2 | Modo de voz de Claude, español de Latinoamérica | 0 |
| 3 | `eleven_v4` con **Angel voz gruesa y suave, Narrator MX** (`qMcg3QC5gVYdQWvgdscG`): grave, para terror, misterio y suspenso | ~400 créditos |
| 4 | `eleven_v4` con **Chente – Mexican Drama Narrator** (`tBeo5yEkFpJY7qtZJzxf`): tensión y suspenso; la ficha la describe como voz femenina | ~400 créditos |
| 5 | `eleven_v4` con **Roberto - Natural y Grave** (`kv8mm0O10LmmJ1KUHP4L`): grave y pausado | ~400 créditos |
| 6 | `eleven_v4_turbo` con la mejor de 3–5, para comparar calidad y precio | ~200 créditos |
| 7 | Gemini 3.8 Flash TTS en AI Studio, con estilo «narrador de radioteatro, tenso, pausado» | 0 (nivel gratuito) |

Otras voces `es-mexican` con perfil de narrador en la biblioteca: **YARV** (`DztwMme0Y3ValLL6YsYN`, «narraciones intensas y de suspenso»), **Hugo - Cálido, Narrador en español** (`NCXbZHH7I9K8DlbHZYF1`) y **Picaiola Pro** (`MMg50Rq1jyJ5ngEK4Yvg`, locutor «con autoridad»). Las muestras 3–6 cuestan unos 1 400 créditos en total. Con el plan gratuito pueden fallar por la restricción de voces de biblioteca *(no verificado si aplica al conector de claude.ai)*.

## 8. D15

El borrador de esta sección pasó al registro de decisiones con las respuestas del usuario: [04 · D15](04-decisiones-abiertas.md#d15).

## 9. Fuentes

Consultadas el 2026-12-14.

**Claude**
- Modo de voz, ayuda: https://support.claude.com/en/articles/11101966-use-voice-mode
- Cambios del 2026-07-23 (modelos, herramientas e idiomas): https://claude.com/changelog/voice-mode-models-tools-languages
- Artículo con la lista de idiomas: https://claude.com/blog/think-through-hard-problems-in-voice-mode
- MCP Apps: https://claude.com/docs/connectors/building/mcp-apps/getting-started y https://claude.com/docs/connectors/building/mcp-apps/quickstart.md
- Informe de MCP Apps que no se pintan (mayo de 2026): https://github.com/modelcontextprotocol/ext-apps/issues/671

**ElevenLabs**
- Modelos: https://elevenlabs.io/docs/overview/models
- `eleven_v4` y `eleven_v4_turbo` (consultado el 2026-12-15): https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4
- Lista de etiquetas de audio: https://elevenlabs.io/blog/elevenlabs-audio-tags-list
- Precios de la API: https://elevenlabs.io/pricing/api
- Planes: https://elevenlabs.io/pricing
- MCP en agentes: https://elevenlabs.io/docs/agents-platform/customization/tools/mcp
- Conexiones de autenticación para MCP: https://elevenlabs.io/docs/changelog/2026/2/23
- LLM de los agentes: https://elevenlabs.io/docs/eleven-agents/customization/llm
- Conector para Claude: https://elevenlabs.io/blog/introducing-voice-music-image-and-video-generation-in-the-elevenlabs-mcp
- Voces y guía de etiquetas: consultadas con el conector de ElevenLabs (`creative_list_voices`, `creative_get_model_guide`), sin gastar créditos.

**Google**
- Gemini, generación de voz: https://aistudio.google.com/docs/speech-generation
- Gemini, precios: https://aistudio.google.com/docs/pricing
- Gemini, límites: https://aistudio.google.com/docs/rate-limits
- Gemini-TTS en Cloud: https://docs.cloud.google.com/text-to-speech/docs/gemini-tts
- Términos de la API de Gemini (archivo de 2025): https://ai.google.dev/gemini-api/terms-archive/terms_10_07_25

**Microsoft**
- Azure Speech, precios: https://azure.microsoft.com/en-us/pricing/details/speech/
- Voces HD: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/high-definition-voices
- Reconocimiento de voz en Edge: https://learn.microsoft.com/en-us/microsoft-edge/web-platform/speech-recognition-api
- Fallo del reconocimiento en Edge 147: https://techcommunity.microsoft.com/discussions/edgeinsiderdiscussions/web-speech-api-not-working-in-edge-v-147/4514880

**Navegadores**
- Web Speech por navegador (Readium): https://readium.org/speech/docs/WebSpeech.html
- Gesto del usuario en Chrome 71: https://developer.chrome.com/blog/chrome-71-deps-rems/

**Otros**
- Voces de `edge-tts`: https://github.com/FoloToy/folotoy-server-self-hosting/wiki/Edge%E2%80%90TTS%E2%80%90Voices
- OpenAI TTS (aviso de retirada): https://developers.openai.com/api/docs/guides/text-to-speech
- Hume, sección de TTS (ya solo documenta la Audio Decisions API): https://dev.hume.ai/docs/text-to-speech-tts/overview; aviso de cierre citado por un competidor: https://fish.audio/hume-tts-alternative
- Render gratis: https://render.com/docs/free
- Voces Piper es-MX: https://huggingface.co/rhasspy/piper-voices/tree/main/es
- Dictado de Windows en es-MX (guía de terceros): https://www.stclaircollege.ca/sites/default/files/inline-files/it-services/it-insights/2025/2025-04-voice-typing.pdf
