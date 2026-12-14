# 08 · Voz del GM

Evaluación del 2026-12-14. **No hay nada implementado.** Este documento responde a tres preguntas:

- cómo hacer que la narración de Claude como GM se oiga con voz de narrador teatral en español mexicano, con pausas y tensión, en las dos PCs de la Mesa;
- cómo hablarle al GM por voz;
- qué se puede usar hoy sin programar y qué necesita desarrollo.

Las cifras de precios son de la fecha de arriba y salen de las páginas oficiales citadas en el §9. Lo que no se pudo comprobar lleva la marca *(no verificado)*.

## 1. Resumen y recomendación

1. **Hoy, sin código: probar el modo de voz de Claude.** Ya existe en web, escritorio y móvil, en todos los planes. Habla «Spanish (Latin America)» y usa las herramientas conectadas igual que el chat de texto. Si el conector del GME funciona en modo de voz (la documentación no menciona los conectores personalizados) y juegan en la misma habitación, esta es la demo de esta tarde. No se puede elegir acento mexicano ni controlar el tono de la voz.
2. **Plan B para hoy, también sin código.** Se juega en el chat de texto de claude.ai abierto en Microsoft Edge. Para oír la narración, se selecciona y se usa *Leer en voz alta* con una voz neural mexicana de Microsoft (Jorge o Dalia). Para hablarle al GM, se dicta con Win+H. Coste cero. La voz es clara pero plana, y solo se oye en esa PC.
3. **Primer desarrollo recomendado: `gm_narrate` + voz del navegador en la Mesa.** Claude publica cada narración con una herramienta MCP nueva. La Mesa la lee en voz alta con la Web Speech API en cada PC que active «Voz del GM». No necesita claves, no cuesta nada, no cambia la CSP y encaja con D2. Esfuerzo: unos **2 días**. Las dos PCs la oyen, pero el dramatismo sale sobre todo de cómo escriba Claude (frases cortas, pausas) y de la voz que tenga cada navegador.
4. **Si la voz del navegador no basta: ElevenLabs en el servidor, detrás de la misma herramienta.** De las opciones revisadas, es la única con dramatización real en español mexicano. Tiene voces de la Voice Library con acento `es-mexican` y etiquetas como `[whispers]`, `[pause]` o `[dramatically]` en `eleven_v4`. Esfuerzo: **2–3 días más**, reutilizando la fase anterior. Coste: el plan gratuito da para menos de una sesión al mes y no permite voces de la biblioteca por API, así que en la práctica hace falta Starter (6 USD/mes) o Creator (22 USD/mes). Gemini 3.8 Flash TTS es una alternativa barata (unos 0,20 USD por sesión, con nivel gratuito), pero no se ha comprobado si su acento suena mexicano: hay que oír una muestra.
5. **No ahora: ElevenLabs Agents** (conversación por voz completa). Admite Claude como LLM y nuestro MCP como herramientas. A cambio cuesta 0,08 USD/min más el LLM, el GM sale de claude.ai y nuestro servidor tendría que emitir un token de larga duración.
6. **Descartados:** OpenAI `gpt-4o-mini-tts` (OpenAI lo apaga el 2027-01-06), Hume Octave (anunció el cierre de su API para el 2026-11-13) y Piper en el navegador (63 MB por voz y entonación plana).

**Lo que tiene que decidir el usuario:**
- si juegan en la misma habitación o en casas distintas;
- el presupuesto: 0 o hasta unos 22 USD/mes;
- si la narración vive solo en la Mesa o también en el chat;
- si aprueba D15 (§8).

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

**Marcado neutro.** Claude lo escribe en la narración. Cada motor lo traduce y la Mesa lo quita del texto que muestra.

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
- **Presupuesto.** `TTS_MONTHLY_CHAR_LIMIT` y un contador mensual. Si se agota o el proveedor falla, la Mesa vuelve a la voz del navegador sin cortar la partida.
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
- **Eco en la misma habitación.** Cada PC sondea por su cuenta y puede ir hasta 4 s desfasada. Si están juntos, debe narrar una sola PC. El retraso del sondeo desaparece con el SSE de la fase 3 de D3.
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

## 8. Borrador de D15 (para `04-decisiones-abiertas.md`)

Fila para la tabla:

```markdown
| D15 | Voz del GM | `gm_narrate` + voz del navegador en la Mesa; voz en el servidor (ElevenLabs) opcional, con tope de gasto | Propuesta, pendiente del usuario (2026-12-14) |
```

Sección:

```markdown
<a id="d15"></a>
## D15. Voz del GM

**Contexto:** se juega en pareja con Claude como GM desde claude.ai, a veces desde dos PCs con la misma Mesa. Se quiere oír la narración con voz de narrador dramático en español mexicano y poder hablarle al GM. D2 deja la IA fuera de la web en v1. La evaluación completa está en [08 · Voz del GM](08-voz-del-gm.md).

**Resolución propuesta:**
1. Claude publica la narración con una herramienta MCP, `gm_narrate`, que la guarda como evento de la aventura. La Mesa la lee en voz alta en cada PC donde se active «Voz del GM».
2. El primer motor es la Web Speech API del navegador. Prefiere una voz es-MX; en Edge, las voces neurales en línea. No hay claves ni coste.
3. La narración usa un marcado neutro (`[pausa]`, `[pausa larga]`, `[susurro]`, `[grito]`, `[lento]`). Cada motor lo traduce o lo quita.
4. Un motor opcional en el servidor, detrás de una interfaz de proveedor; el primero es ElevenLabs.
   - La clave vive solo en el entorno del servidor (`ELEVENLABS_API_KEY`).
   - El audio se sirve desde nuestro origen, así que la CSP no cambia.
   - Hay un tope mensual de caracteres (`TTS_MONTHLY_CHAR_LIMIT`).
   - Si se agota el tope o falla el proveedor, la Mesa vuelve a la voz del navegador.
5. La entrada por voz queda fuera de la app: modo de voz de Claude o dictado del sistema (Win+H). La Mesa no tiene micrófono en esta fase.
6. ElevenLabs Agents queda aparcado.

**Por qué:** la voz del navegador cuesta 0, funciona en las dos PCs sin instalar nada y no toca claves ni CSP. Todo lo que construye (herramienta, evento, cola de lectura, marcado) lo reutiliza el motor de pago, que se añade solo si la voz del navegador no convence. ElevenLabs es la única opción revisada con voces de acento mexicano y control de dramatización. Agents cuesta por minuto, saca al GM de claude.ai y exige un token de larga duración.

**Relación con D2:** la voz no genera contenido; lee lo que Claude escribió por MCP. El motor del navegador no añade IA a la web. El del servidor llama a un servicio de terceros con la clave del operador; con uso personal, el operador es el usuario. Si la app llega a tener más usuarios, esa clave pasa a ser BYOK cifrada en reposo, como prevé D2.

**Consecuencias:**
- La Mesa necesita un botón «Activar voz del GM», porque los navegadores exigen un gesto del usuario, y un interruptor por pantalla para evitar el eco en la misma habitación.
- La calidad depende del navegador: se recomienda Edge.
- El texto de la narración sale hacia Microsoft o Google (voces en línea) o hacia ElevenLabs (motor de pago).
- Con el motor de pago, el coste estimado es de 6–22 USD/mes y hay que vigilar el tope.

**Pendiente del usuario:** aprobar la resolución, fijar el presupuesto (0 o hasta 22 USD/mes) y elegir la voz tras oír las muestras del doc 08, §7.

**Estado:** propuesta, pendiente del usuario (2026-12-14).
```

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
