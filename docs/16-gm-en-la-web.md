# 16 · GM en la web

Claude dirige la partida desde la propia app, sin abrir claude.ai. La mesa le escribe en un chat de la Mesa y Claude narra, consulta el oráculo, tira y lleva los combates y las aventuras pre-hechas, con las mismas tools que por el conector ([doc 6](06-mcp.md)). Habla con Claude por la API de Anthropic, con una sola clave del servidor, y tiene un tope de gasto al mes. Decisión: [D37](04-decisiones-abiertas.md#d37).

Sin la clave en el servidor, la app sigue igual que antes: no aparece nada.

## 1. Cómo se juega

1. Quien creó la campaña lo enciende en la página de la campaña, pestaña Aventuras, tarjeta «✦ GM de la app».
2. En la Mesa aparece el chat «✦ GM de la app», encima de los controles. Quien juega le escribe: qué hacen o cómo empieza la historia. Quien solo mira lee el chat, pero no escribe.
3. Claude recibe cada mensaje como «Nombre: texto». Lee la partida, pregunta al oráculo, tira, abre la escena y narra con `gm_narrate`. Todo eso sale en el registro como siempre, se lee en voz alta y queda firmado.
4. Mientras trabaja, el chat dice qué está haciendo: «El GM está consultando el oráculo…», «…tirando los dados…», «…narrando…».
5. Al terminar contesta en el chat, corto: qué necesita de la mesa o una pregunta. La historia va en el registro, no en el chat.

Lo que se escribe mientras Claude piensa espera su turno y le llega junto en el turno siguiente. Entre turnos se puede seguir jugando a mano: Claude vuelve a leer la partida antes de seguir.

### Reglas

- **Un GM a la vez.** Mientras esté encendido, Claude por el conector (claude.ai, Claude Code) solo puede mirar esa campaña. Si intenta jugar, recibe un error que le explica que el dueño tiene que apagar «GM de la app». La tarjeta de la campaña lo avisa.
- **Solo el dueño lo enciende o lo apaga.** Apagarlo a media respuesta la corta en la siguiente llamada.
- **Una campaña y una aventura.** Claude no puede buscar otras campañas, crear una ni empezar otra aventura: esas tools no están, y cualquier otro id de campaña o aventura recibe un error. Una aventura nueva se empieza desde la app.
- **Un turno a la vez por aventura.** Si el servidor se reinicia a media respuesta, el turno queda como interrumpido y se puede reintentar.
- **Idioma:** el de quien creó la campaña. En español, latinoamericano: «tú» y «ustedes», nunca «vosotros».
- **En el registro firmado** sus jugadas salen como las de Claude por MCP (`mcpClient`), a nombre del dueño de la campaña y con la sesión `gm-web:<aventura>`. Cada turno guarda el tramo del registro en el que trabajó; puede incluir jugadas que alguien hizo a mano a la vez.
- **El chat** muestra los últimos 80 mensajes. Cada mensaje admite 2000 caracteres; se pueden mandar 30 por minuto.

## 2. Activarlo en Render

1. Entra en [console.anthropic.com](https://console.anthropic.com) con una cuenta de la **Consola de Claude**. Es otra cuenta y otro saldo que los de claude.ai: el plan Pro o Max no incluye la API.
2. En *Billing*, carga crédito. Para empezar, 10–20 USD. Conviene poner también un límite de gasto mensual en la propia Consola, como segunda red.
3. En *API keys*, crea una clave.
4. En Render, *Environment* del servicio, añade `ANTHROPIC_API_KEY` con esa clave. Las demás variables son opcionales.
5. Al desplegar, la tarjeta «✦ GM de la app» aparece en cada campaña.

| Variable | Para qué | Si no se pone |
|---|---|---|
| `ANTHROPIC_API_KEY` | La clave de la API. Se queda en el servidor: no llega al navegador ni a nadie de la mesa | La función no aparece |
| `GM_MONTHLY_LIMIT_USD` | Tope de gasto al mes (UTC) entre todas las campañas, en dólares, hasta 2000. `0` la apaga | 15 |
| `GM_MODEL` | Otro modelo de Claude, por ejemplo `claude-sonnet-5-5` | `claude-opus-5-5` |
| `GM_EFFORT` | Cuánto piensa antes de contestar: `low`, `medium`, `high`, `xhigh` o `max` | `medium` |
| `ANTHROPIC_BASE_URL` | Otro servidor que hable como la API de Anthropic. Solo para pruebas | La API de Anthropic |

Un valor inválido se ignora y no tumba el servicio.

### Cuánto cuesta

Precios de Claude Opus 5.5, por millón de tokens: 4 USD de entrada, 20 de salida, 0,20 al leer de la caché y 8 al escribir en ella (caché de una hora).

Lo que se manda en cada llamada a la API:

- **Lo fijo:** 88 tools (~130 000 caracteres) y la guía (~22 000; ~36 000 con The One Ring). Son unos 40 000–45 000 tokens que se guardan en caché.
- **La conversación,** que crece con cada turno hasta que la API la resume (más abajo).
- **La respuesta:** el pensamiento, las llamadas a tools y el texto.

Cálculo aproximado, sin probar con la API real:

| Qué | Cuánto |
|---|---|
| Una llamada a la API | 0,03–0,09 USD |
| Un mensaje de la mesa (Claude suele hacer 3–6 llamadas) | 0,15–0,40 USD |
| Primer mensaje de la sesión, o tras más de una hora sin jugar (escribe lo fijo en la caché) | +0,35 USD |
| Una sesión de 2 horas con 30–40 mensajes | 5–15 USD |

Con el tope por defecto, 15 USD, da para una o dos sesiones largas al mes: súbelo si juegan más. Para gastar menos, `GM_EFFORT=low` acorta el pensamiento, y `GM_MODEL=claude-sonnet-5-5` cuesta la mitad por token. Ninguna de las dos se ha probado en una partida.

La tarjeta de la campaña dice cuánto se lleva gastado este mes. Es una estimación hecha con los tokens que devuelve la API y los precios de lista; la cifra real está en la Consola.

## 3. Cuando falla

El chat lo dice y, cuando tiene sentido, ofrece «Reintentar». Reintentar sigue desde donde se quedó: no repite lo que ya se jugó.

| El chat dice | Qué pasó | Qué hacer |
|---|---|---|
| Se acabó lo que el GM puede gastar este mes | Se llegó a `GM_MONTHLY_LIMIT_USD` | Esperar al día 1 (UTC) o subir el tope en Render |
| La cuenta de Claude de esta app no funciona o se quedó sin saldo | La API rechazó la clave o no hay crédito | Revisar la clave y el saldo en la Consola |
| Claude está saturado | La API respondió 429, 503 o 529 | Reintentar en un rato |
| El GM no quiso seguir con eso | Claude se negó por sus normas, también con el modelo de respaldo | Decirlo de otra forma. Si se negó a lo primero del turno, ese mensaje no queda en la conversación, para no volver a chocar con él |
| El GM hizo muchas cosas seguidas y se detuvo | Llegó a 30 tools en un turno | Reintentar, o pedirle que siga |
| La respuesta salió demasiado larga y se cortó | Llegó a 16 000 tokens en una respuesta | Reintentar |
| Apagaron el GM de la app mientras pensaba | El dueño lo apagó | — |
| El servidor se reinició mientras el GM pensaba | Un despliegue o un reinicio de Render | Reintentar |
| No se pudo hablar con Claude | Cualquier otro error de la API o de red | Reintentar; si sigue, mirar el registro de Render |

El registro de Render anota cada llamada (modelo, tokens, coste y por qué terminó) y, de cada error de la API, el código y el id de la petición. Nunca la clave ni el texto de la partida.

## 4. Cómo funciona

- **Un bucle propio sobre la API de Messages**, en el servidor. Cada llamada usa pensamiento adaptativo, `output_config.effort`, streaming (`finalMessage()`) y 16 000 tokens como máximo. No obliga a usar ninguna tool (`tool_choice` por defecto).
- **Las tools son las del conector, sin copiarlas.** El servidor arma el mismo servidor MCP de siempre y le habla en memoria (`InMemoryTransport`). La lista de tools pasa tal cual a la API; cada `tool_use` se ejecuta con `callTool` y su resultado vuelve como `tool_result`, con `is_error` si falló. Las tools nuevas del conector llegan solas.
- **La guía no cambia de un mensaje a otro:** las instrucciones del conector, `how_to_gm`, la guía del sistema de reglas (`tor_how_to_play` en The One Ring) y lo propio de la web. La escena, las listas y el caos los lee Claude con las tools.
- **Caché de una hora** en las tools, en la guía y al final de la conversación. En la mesa se tarda a menudo más de cinco minutos en contestar; con la caché de cinco minutos, cada respuesta volvería a pagar entera la escritura. En el registro de Render, `cacheReadTokens` dice si funciona.
- **La conversación solo crece.** Se guarda entera, con el pensamiento de Claude, y se reenvía igual en cada llamada: Opus 5.5 comprueba que su pensamiento llegue sin tocar. Lo único que se quita es un mensaje al que Claude se negó, y siempre es el último.
- **Compactación** (beta `compact-2026-01-12`): a partir de 100 000 tokens de entrada, la API resume lo antiguo y sigue desde el resumen. El servidor guarda el bloque del resumen como cualquier otro.
- **Respaldo ante una negativa** (beta `server-side-fallback-2026-07-01`, `fallbacks: "default"`): si Opus 5.5 se niega, la API prueba con el modelo de respaldo que toca. Si también se niega, la respuesta trae `stop_reason: "refusal"` y el turno falla con ese motivo. Al guardar una respuesta con respaldo, se quita lo que va antes del bloque `fallback`, como pide la API.
- **Sin `eager_input_streaming`.** No se usa la entrada a medias de las tools, y con ella el SDK puede cortar sin avisar un texto largo de `gm_narrate`. El servidor espera la respuesta entera.
- **Turnos en segundo plano.** Mandar un mensaje responde 202 al momento. Hay una cola por aventura en memoria y, en la base de datos, un índice único que impide dos turnos en marcha. Al arrancar, el servidor marca como interrumpidos los que quedaron a medias. Si se apagó entre pedir una tool y ejecutarla, el turno siguiente le contesta a Claude que no se hizo.
- **En vivo.** Cada cambio (mensaje, tool, fin del turno) avisa por el canal en vivo ([D23](04-decisiones-abiertas.md#d23)). Mientras el GM piensa, la Mesa además pregunta cada 2,5 segundos, por si el canal está cortado.
- **El tope** se mira antes de cada llamada, así que se puede pasar por una llamada.
- **Coste de cada llamada:** suma `usage.iterations` (la compactación y el respaldo hacen varias vueltas), cada una al precio de su modelo. Un modelo que no está en la tabla de precios se cuenta al más caro.

### Qué le llega a Anthropic

La guía, la conversación del chat con los nombres visibles de quien escribe, el título de la campaña y la aventura, los nombres de la mesa y lo que devuelven las tools: el estado de la partida, el diario y el registro. No le llegan correos ni datos de la cuenta.

## 5. Datos y API

- `gm_web_campaigns`: las campañas con el GM de la app encendido, quién y cuándo.
- `gm_web_messages`: la conversación con Claude tal como se manda (`content` en JSON), con su orden (`seq`), quién escribió y en qué estado está (`pending`, `sent`, `refused`).
- `gm_web_turns`: cada turno, cómo terminó, la tool en curso, los tokens, el coste y la parte del registro que escribió.
- `gm_web_usage`: el gasto de cada mes.

Endpoints: [05 §5.13](05-api.md#513-gm-de-la-app).

## 6. Para desarrollar

- El módulo está en `apps/api/src/modules/gm-web/`: `service.ts` (el bucle, la cola, el tope y el chat), `toolbox.ts` (el puente al servidor MCP), `prompt.ts` (la guía), `model.ts` (el cliente del SDK y los precios) y `routes.ts`.
- Si cambian los precios de Anthropic, hay que cambiar la tabla de `model.ts`.
- Las pruebas no llaman a la API: `apps/api/test/gm-web-fakes.ts` es un Claude con guion, y `e2e/fake-anthropic.ts` imita la API en streaming para las pruebas de punta a punta.
- **Nada de esto se ha probado todavía con la API real.** Lo primero que hay que mirar en una prueba corta: que el registro de Render muestre `cacheReadTokens` desde la segunda llamada, cuánto cuesta un mensaje y que el gasto de la tarjeta se parezca al de la Consola.
