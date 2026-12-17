# 10 · Ilustraciones

Un servicio externo pinta los momentos clave de la partida, a petición de la mesa o de Claude. Las imágenes se ven en la Mesa y se guardan en el diario de la aventura y en el álbum de la campaña. Decisión: [D26](04-decisiones-abiertas.md#d26).

Sin ninguna clave configurada, todo lo demás funciona igual: «Ilustrar» solo explica cómo activarlo.

## 1. Cómo funciona

1. Alguien pulsa «Ilustrar este momento…» en el menú de una tarjeta, «🎨 Ilustrar» en las herramientas del GM o «Ilustrar un momento» en el diario. El texto de lo que pasó llega ya escrito y se puede cambiar. Claude hace lo mismo con `gm_illustrate`.
2. El servidor arma el encargo: la escena tal como se escribió, el estilo elegido y, si se nombra a un personaje jugador, su concepto.
3. La respuesta es inmediata y la imagen se pinta en segundo plano. En la Mesa aparece una tarjeta «Pintando…» y se puede seguir jugando.
4. Al terminar, las pantallas abiertas se enteran por el canal en vivo ([D23](04-decisiones-abiertas.md#d23)) y muestran la imagen.

El servicio no conoce la partida ni recuerda las imágenes anteriores. Para que un personaje se parezca de una a otra, hay que describirlo siempre igual; la guía de Claude se lo pide.

### Dónde se ven

| Lugar | Qué muestra |
|---|---|
| Mesa | La imagen en su momento, entre las tarjetas |
| Diario de la aventura | Las imágenes de cada escena, encima de sus notas |
| Álbum de la campaña | Todas, por aventura |

Al tocar una imagen se ve grande, con lo que se pidió, el pie para corregirlo y la descarga.

### Reglas

- **Estilo:** hay nueve (acuarela, óleo, tinta, grabado, cuento, cómic, cinematográfico, cine negro y neón). En «Automático» se usa el de la última imagen de la aventura; si es la primera, el que va con el género, y acuarela en The One Ring.
- **Permisos:** quien juega en la campaña puede pedir ilustraciones. Cada quien cambia o borra las suyas; quien creó la campaña, todas.
- **Límites:** tres a la vez por aventura y un tope mensual para todo el servidor. Una que falla no cuenta; borrar una que salió no devuelve la cuota, porque ya se pagó.
- **No son jugadas:** no entran en el registro firmado y, al volver atrás ([D24](04-decisiones-abiertas.md#d24)), se quedan. Se pueden borrar.
- **Contenido:** el encargo pide diseños propios, sin copiar películas, obras publicadas ni personas reales, y sin desnudos ni gore. Además, cada servicio aplica sus normas; si no quiere pintar algo, la tarjeta lo dice y ofrece describirlo de otra forma.

## 2. Configurar un servicio en Render

En el panel de Render, *Environment* del servicio. Basta con la clave de **uno**; con varias, al pedir la imagen se elige cuál la pinta. Las claves se quedan en el servidor: no llegan al navegador ni a Claude.

| Servicio | Variable de la clave | Modelo por defecto | Precio por imagen | Dónde se crea la clave |
|---|---|---|---|---|
| ChatGPT (OpenAI) | `OPENAI_API_KEY` | `gpt-image-2.6-flare` | 0,034–0,044 USD | platform.openai.com → API keys |
| Gemini (Google) | `GEMINI_API_KEY` | `gemini-nano-banana-3` | 0,034 USD | aistudio.google.com/apikey |
| FLUX (Black Forest Labs) | `BFL_API_KEY` | `flux-3.1-image` | 0,03 USD | dashboard.bfl.ai |
| Grok (xAI) | `XAI_API_KEY` | `grok-imagine-image-2.0` | 0,04 USD | console.x.ai |
| Ideogram | `IDEOGRAM_API_KEY` | `ideogram-4-6` | 0,03 USD | ideogram.ai/platform |
| fal.ai | `FAL_KEY` | `fal-ai/flux-3.1-image` | 0,03 USD | fal.ai/dashboard/keys |
| Replicate | `REPLICATE_API_TOKEN` | `black-forest-labs/flux-3.1-image` | 0,03 USD | replicate.com/account/api-tokens |
| ElevenLabs | `ELEVENLABS_API_KEY` (la de la voz) | `gemini-3.1-flash-image` | No publicado | elevenlabs.io/app/api/api-keys |

Precios y modelos leídos en la documentación oficial el 2026-12-16, para la calidad y el tamaño que pide la app (~1 megapíxel).

Otras variables, todas opcionales:

| Variable | Para qué |
|---|---|
| `IMAGE_SERVICE` | Servicio por defecto: `openai`, `gemini`, `elevenlabs`, `flux`, `xai`, `ideogram`, `fal` o `replicate`. Sin ella, el primero de la tabla que tenga clave |
| `IMAGE_MONTHLY_LIMIT` | Ilustraciones al mes (UTC) entre todas las partidas: 60 si no se pone. `0` las apaga |
| `OPENAI_IMAGE_MODEL`, `GEMINI_IMAGE_MODEL`, `BFL_IMAGE_MODEL`, `XAI_IMAGE_MODEL`, `IDEOGRAM_IMAGE_MODEL`, `FAL_IMAGE_MODEL`, `REPLICATE_IMAGE_MODEL`, `ELEVENLABS_IMAGE_MODEL` | Otro modelo de ese servicio. Debe aceptar los mismos parámetros que el de por defecto |
| `OPENAI_BASE_URL` | Otro servidor que hable como la API de OpenAI, por ejemplo uno propio |

Un valor inválido se ignora y no tumba el servicio.

### Antes de elegir

- **ChatGPT y Gemini:** la suscripción de ChatGPT o de Gemini no incluye la API; se paga aparte, por uso. OpenAI puede pedir que se verifique la organización. Con `OPENAI_IMAGE_MODEL=gpt-image-2.5-flare`, cada imagen baja a ~0,01 USD.
- **ElevenLabs:** la API de imágenes exige el plan **Pro o superior** y una clave con permiso de *Image & Video* o *Flows*. Gasta los mismos créditos que la voz, así que no se activa sola: hay que poner `IMAGE_SERVICE=elevenlabs` o `ELEVENLABS_IMAGE_MODEL`. El tope `TTS_MONTHLY_CREDITS` no cuenta lo que gasten las imágenes.
- **Espacio:** las imágenes se guardan en Postgres. Se piden en WebP o JPEG, que suelen ocupar unos cientos de KB, cuando el servicio deja elegir. El plan gratuito de Neon da 1 GB por proyecto, y las copias de seguridad también cuentan ([doc 11 §4](11-copias-de-seguridad.md#4-coste-y-límites)): si se queda corto, se pueden borrar desde el álbum.

### Servicios que no están

- **Midjourney:** no tiene API pública y sus normas prohíben automatizarlo.
- **Stability AI (Stable Diffusion):** su documentación actual ya no ofrece la API de imágenes, solo audio.

## 3. Cuando falla

| La tarjeta dice | Qué hacer |
|---|---|
| El servicio no quiso pintar esto por sus normas | «Describirla de otra forma…» |
| No tiene saldo o está saturado | Revisar el saldo, el plan o los límites de la cuenta, o esperar y reintentar |
| Rechazó la clave | Revisar la variable en Render y los permisos de la clave |
| Tardó demasiado | Reintentar. El plazo es de casi 3 minutos |
| El servidor se reinició | Reintentar |
| No salió | Mirar el registro de Render: lleva el servicio y el código de error, nunca la clave ni el texto |

## 4. Datos, API y privacidad

- `illustrations` guarda qué se pidió y cómo va; `illustration_images`, los bytes; `image_usage`, el contador del mes.
- `GET /api/v1/illustrations/:illustrationId/image` sirve la imagen con sesión y comprobación de pertenencia; lo ajeno da 404. Sale de nuestro origen, así que la CSP no cambia. El resto de endpoints está en [05 §5.8](05-api.md).
- La imagen se copia al servidor en cuanto está lista, porque las direcciones de los servicios caducan.
- Al servicio le llegan la descripción, el estilo y el nombre y concepto de los personajes jugadores que se nombren. No le llegan el diario, los nombres de las personas ni sus correos. A Gemini y a fal.ai se les pide además que no guarden la petición.

## 5. Para desarrollar

- Cada servicio es un adaptador en `apps/api/src/modules/images/services.ts`; lo común (plazo, errores, descargas) está en `http.ts`. Para añadir uno: su id en `IMAGE_SERVICES`, sus variables en `config.ts`, su nombre en los textos de la web y su respuesta de ejemplo en `image-services.test.ts`.
- Los adaptadores están probados contra respuestas con la forma documentada. **Ninguno se ha probado todavía con una clave real.**
- Las pruebas de punta a punta usan `e2e/fake-openai.ts`, un servicio de mentira que pinta unas colinas. No se gasta nada.
