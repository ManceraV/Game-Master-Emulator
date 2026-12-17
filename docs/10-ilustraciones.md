# 10 · Ilustraciones

Un servicio externo pinta los momentos clave de la partida y los retratos de los personajes, a petición de la mesa o de Claude. Las imágenes se ven en la Mesa y se guardan en el diario de la aventura y en el álbum de la campaña. Decisiones: [D26](04-decisiones-abiertas.md#d26) y, para los retratos y las imágenes propias, [D29](04-decisiones-abiertas.md#d29). Para Higgsfield, [D32](04-decisiones-abiertas.md#d32).

Sin ninguna clave configurada, todo lo demás funciona igual: las imágenes se pueden subir, y «Que la pinten» explica cómo activarlo.

## 1. Cómo funciona

1. Alguien pulsa «Ilustrar este momento…» en el menú de una tarjeta, «🎨 Ilustrar» en las herramientas del GM o «Ilustrar un momento» en el diario. El texto de lo que pasó llega ya escrito y se puede cambiar. Claude hace lo mismo con `gm_illustrate`.
2. El servidor arma el encargo: la escena tal como se escribió, el estilo elegido y cómo son los personajes que se nombran, con su retrato si lo tienen ([§2](#2-retratos)).
3. La respuesta es inmediata y la imagen se pinta en segundo plano. En la Mesa aparece una tarjeta «Pintando…» y se puede seguir jugando.
4. Al terminar, las pantallas abiertas se enteran por el canal en vivo ([D23](04-decisiones-abiertas.md#d23)) y muestran la imagen.

El servicio no conoce la partida ni recuerda las imágenes anteriores. Para que un personaje se parezca de una a otra, ponle retrato; si no tiene, hay que describirlo siempre igual. La guía de Claude se lo pide.

La pestaña «Subir una imagen» añade una propia: un mapa, un dibujo, una foto de la mesa. No gasta cuota. El navegador la reduce a 1600 píxeles por lado y le quita los datos de la cámara, como el lugar donde se tomó.

### Dónde se ven

| Lugar | Qué muestra |
|---|---|
| Mesa | La imagen en su momento, entre las tarjetas |
| Diario de la aventura | Las imágenes de cada escena, encima de sus notas |
| Álbum de la campaña | Los retratos y, debajo, todas las imágenes por aventura |

Al tocar una imagen se ve grande, con lo que se pidió, el pie para corregirlo y la descarga.

### Reglas

- **Estilo:** hay nueve (acuarela, óleo, tinta, grabado, cuento, cómic, cinematográfico, cine negro y neón). En «Automático» se usa el de la última imagen de la aventura; si es la primera, el que va con el género, y acuarela en The One Ring.
- **Permisos:** quien juega en la campaña puede pedir ilustraciones. Cada quien cambia o borra las suyas; quien creó la campaña, todas.
- **Límites:** tres a la vez por aventura y un tope mensual para todo el servidor, que los retratos también gastan. Una que falla no cuenta; borrar una que salió no devuelve la cuota, porque ya se pagó.
- **No son jugadas:** no entran en el registro firmado y, al volver atrás ([D24](04-decisiones-abiertas.md#d24)), se quedan. Se pueden borrar.
- **Contenido:** el encargo pide diseños propios, sin copiar películas, obras publicadas ni personas reales, y sin desnudos ni gore. Además, cada servicio aplica sus normas; si no quiere pintar algo, la tarjeta lo dice y ofrece describirlo de otra forma.

## 2. Retratos

Cada personaje puede tener un retrato: los jugadores (también los héroes de The One Ring) y los de la lista de Personajes. Vive en la campaña, así que sirve para todas sus aventuras.

1. Toca el círculo que está junto al nombre. Sin retrato, muestra sus iniciales.
2. Escribe **cómo es**: rasgos, ropa, algo que lo distinga.
3. «Pintar retrato» lo encarga al servicio; «Subir una imagen…» usa una tuya, reducida a 1024 píxeles por lado.

El círculo está en la Mesa (listas y Compañía), en la hoja del héroe, en «Personajes» y «Elementos» de la campaña y en el álbum. Claude los pinta con `gm_portrait`, también por su cuenta si el personaje es importante y va a volver: como mucho uno por escena.

**Cómo hace que se parezcan:** al ilustrar, «Quién sale» marca solo a los personajes con retrato que nombra la descripción, hasta cuatro. Se pueden quitar o añadir antes de pintar. De los marcados van al servicio el retrato como imagen de referencia, su concepto y su descripción. Al abrir la ilustración, «Qué se pidió» dice qué retratos llevó.

- **El parecido depende del servicio.** El retrato orienta, no calca: dos imágenes del mismo personaje pueden diferir en detalles.
- **No todos aceptan imágenes de referencia.** Con los que no, va solo la descripción y el diálogo lo avisa:

| Servicio | Acepta retratos |
|---|---|
| ChatGPT, Gemini, ElevenLabs y Grok | Sí |
| FLUX | Con los modelos `flux-3.1…`, como el de por defecto |
| fal.ai y Replicate | Solo con el modelo por defecto |
| Higgsfield | Con los modelos `marketing-studio/image/…`, como el de por defecto, y `xai/…`. Con los Soul, no |
| Ideogram | No |

- **Si el servicio rechaza las imágenes adjuntas,** la ilustración se repite sola sin ellas.
- **Permisos:** cualquiera que juegue en la campaña puede poner, cambiar o quitar un retrato.
- **Estilo:** en «Como los demás retratos» se usa el del último que se pintó en la campaña; si es el primero, el que va con el género.
- **Al volver atrás** se quedan, como las ilustraciones. Si se borra el personaje, se borra su retrato.
- **No subas fotos de personas reales:** el retrato se envía al servicio cada vez que el personaje sale en una ilustración.

## 3. Configurar un servicio en Render

Si ya pagas un plan de Higgsfield, puede que no te haga falta ninguna clave: ve a [Usar tu plan de Higgsfield desde Claude](#usar-tu-plan-de-higgsfield-desde-claude).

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
| Higgsfield | `HIGGSFIELD_API_KEY`, con la forma `ID:secreto` | `marketing-studio/image/flare` | No publicado para esta calidad; en la más baja, 0,013–0,016 USD | console.higgsfield.ai |
| ElevenLabs | `ELEVENLABS_API_KEY` (la de la voz) | `gemini-3.1-flash-image` | No publicado | elevenlabs.io/app/api/api-keys |

Precios y modelos leídos en la documentación oficial el 2026-12-16 (Higgsfield, el 2026-12-17), para la calidad y el tamaño que pide la app (~1 megapíxel).

Otras variables, todas opcionales:

| Variable | Para qué |
|---|---|
| `IMAGE_SERVICE` | Servicio por defecto: `openai`, `gemini`, `elevenlabs`, `flux`, `xai`, `ideogram`, `fal`, `replicate` o `higgsfield`. Sin ella, el primero de la tabla que tenga clave |
| `IMAGE_MONTHLY_LIMIT` | Ilustraciones y retratos al mes (UTC) entre todas las partidas: 60 si no se pone. `0` los apaga |
| `OPENAI_IMAGE_MODEL`, `GEMINI_IMAGE_MODEL`, `BFL_IMAGE_MODEL`, `XAI_IMAGE_MODEL`, `IDEOGRAM_IMAGE_MODEL`, `FAL_IMAGE_MODEL`, `REPLICATE_IMAGE_MODEL`, `HIGGSFIELD_IMAGE_MODEL`, `ELEVENLABS_IMAGE_MODEL` | Otro modelo de ese servicio. Debe aceptar los mismos parámetros que el de por defecto |
| `OPENAI_BASE_URL` | Otro servidor que hable como la API de OpenAI, por ejemplo uno propio |

Un valor inválido se ignora y no tumba el servicio.

### Antes de elegir

- **ChatGPT y Gemini:** la suscripción de ChatGPT o de Gemini no incluye la API; se paga aparte, por uso. OpenAI puede pedir que se verifique la organización. Con `OPENAI_IMAGE_MODEL=gpt-image-2.5-flare`, cada imagen baja a ~0,01 USD.
- **Higgsfield:** su API tiene saldo propio, que se recarga en console.higgsfield.ai y caduca al año. El plan de higgsfield.ai no la incluye. Otros modelos: `xai/grok-imagine-image-2.0` (0,06 USD) y `higgsfield-ai/soul/v2/standard` (0,0057 USD, sin retratos).
- **ElevenLabs:** la API de imágenes exige el plan **Pro o superior** y una clave con permiso de *Image & Video* o *Flows*. Gasta los mismos créditos que la voz, así que no se activa sola: hay que poner `IMAGE_SERVICE=elevenlabs` o `ELEVENLABS_IMAGE_MODEL`. El tope `TTS_MONTHLY_CREDITS` no cuenta lo que gasten las imágenes.
- **Retratos:** la tabla es para una imagen sin retratos adjuntos. Enviarlos puede costar algo más, según el servicio; está sin comprobar.
- **Espacio:** las imágenes se guardan en Postgres. Se piden en WebP o JPEG, que suelen ocupar unos cientos de KB, cuando el servicio deja elegir. El plan gratuito de Neon da 1 GB por proyecto, y las copias de seguridad también cuentan ([doc 11 §4](11-copias-de-seguridad.md#4-coste-y-límites)): si se queda corto, se pueden borrar desde el álbum.

### Usar tu plan de Higgsfield desde Claude

El plan de higgsfield.ai no sirve para la API, pero sí para su conector de Claude. Claude pinta allí con los créditos del plan y trae la imagen a la partida. No hace falta ninguna clave en Render y no cuenta para `IMAGE_MONTHLY_LIMIT`.

1. En claude.ai, *Settings → Connectors → Add custom connector*. Nombre: Higgsfield; dirección: `https://mcp.higgsfield.ai/mcp`. Entra con tu cuenta de Higgsfield.
2. Activa en el mismo chat los dos conectores: Higgsfield y Game Master Emulator.
3. Pide: «Pinta este momento con Higgsfield y ponlo en la partida». Claude pasa el enlace del resultado en `imageUrl`, a `gm_illustrate` o a `gm_portrait`.

Si Claude no encuentra `imageUrl`, desconecta Game Master Emulator y vuelve a conectarlo para que lea la versión nueva de las tools.

- **Solo desde Claude.** Los botones «Que la pinten» y «Pintar retrato» de la web usan los servicios con clave.
- **Gasta créditos del plan** en cada imagen, aunque el plan anuncie generaciones ilimitadas: esas valen solo en la web de Higgsfield.
- **Los retratos de la app no viajan solos.** Higgsfield no los conoce, así que Claude reutiliza los que hizo allí o describe entero al personaje. Al revés sí funciona: un retrato hecho en Higgsfield y guardado con `gm_portrait` acompaña a las ilustraciones que pinte la app.
- **La imagen se copia al momento** y deja de depender del enlace. Debe ser PNG, JPEG o WebP, de hasta 6 MB; por eso la guía le pide a Claude 1K.
- **Vale con cualquier conector que dé un enlace directo** a la imagen, no solo con Higgsfield.

Sin comprobar con una cuenta real: que el conector le dé a Claude un enlace directo. Si no lo da, descarga la imagen y súbela en «Subir una imagen».

### Servicios que no están

- **Midjourney:** no tiene API pública y sus normas prohíben automatizarlo.
- **Stability AI (Stable Diffusion):** su documentación actual ya no ofrece la API de imágenes, solo audio.

## 4. Cuando falla

Vale igual para los retratos: el mensaje sale en su diálogo.

| La tarjeta dice | Qué hacer |
|---|---|
| El servicio no quiso pintar esto por sus normas | «Describirla de otra forma…» |
| No tiene saldo o está saturado | Revisar el saldo, el plan o los límites de la cuenta, o esperar y reintentar |
| Rechazó la clave | Revisar la variable en Render y los permisos de la clave |
| Tardó demasiado | Reintentar. El plazo es de casi 3 minutos |
| El servidor se reinició | Reintentar |
| No salió | Mirar el registro de Render: lleva el servicio y el código de error, nunca la clave ni el texto |

## 5. Datos, API y privacidad

- `illustrations` y `portraits` guardan qué se pidió y cómo va; `illustration_images` y `portrait_images`, los bytes; `image_usage`, el contador del mes.
- `GET /api/v1/illustrations/:illustrationId/image` y `GET /api/v1/portraits/:portraitId/image` sirven la imagen con sesión y comprobación de pertenencia; lo ajeno da 404. Sale de nuestro origen, así que la CSP no cambia. El resto de endpoints está en [05 §5.8](05-api.md).
- La imagen se copia al servidor en cuanto está lista, porque las direcciones de los servicios caducan.
- Al servicio le llegan la descripción, el estilo y, de los personajes que salen, el nombre, el concepto, cómo son y su retrato. Para pintar un retrato no se envía el nombre. No le llegan el diario, los nombres de las personas ni sus correos. A Gemini y a fal.ai se les pide además que no guarden la petición; a Higgsfield, que borre la petición y la imagen en una hora, lo mínimo que admite.
- Higgsfield solo toma los retratos por su dirección: se suben antes a su almacén y quedan en una dirección pública y difícil de adivinar.

## 6. Para desarrollar

- Cada servicio es un adaptador en `apps/api/src/modules/images/services.ts`; lo común (plazo, errores, descargas) está en `http.ts`. La cuota, el trabajo en segundo plano y el reintento sin retratos están en `studio.ts`, que comparten las ilustraciones (`service.ts`) y los retratos (`portraits.ts`). Para añadir uno: su id en `IMAGE_SERVICES`, sus variables en `config.ts`, su nombre en los textos de la web y su respuesta de ejemplo en `image-services.test.ts`.
- `remote.ts` baja la imagen de `imageUrl`. Como la dirección viene de fuera, solo acepta `https` hacia direcciones públicas, nunca hacia la red del servidor, y lo vuelve a comprobar en cada redirección. Tiene plazo y tope de tamaño, y los bytes se comprueban después, como en cualquier imagen subida.
- Los adaptadores están probados contra respuestas con la forma documentada. **Ninguno se ha probado todavía con una clave real.**
- Las pruebas de punta a punta usan `e2e/fake-openai.ts`, un servicio de mentira que pinta unas colinas y, delante, una figura por cada retrato que recibe. No se gasta nada.
