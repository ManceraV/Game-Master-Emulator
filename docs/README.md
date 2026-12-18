# Game Master Emulator — documentación de diseño

Estado: **fases 1 a 3 hechas** ([roadmap](01-arquitectura.md#112-roadmap)) · Actualizado: 2026-12-17

Un Game Master de bolsillo, agnóstico de sistema, basado en las mecánicas de *Mythic Game Master Emulator, 2nd Edition* (Tana Pigeon / Word Mill Games). Tiene dos puertas de entrada sobre el mismo núcleo:

- **Web**, para personas: responder preguntas de sí/no, generar eventos y escenas, llevar listas y el Factor de Caos, y explicar cada resolución.
- **MCP**, para IAs a las que se les pide hacer de DM: usan el mismo motor, de forma que el juego conserva la estructura de Mythic y el humano puede auditar cada tirada.

## Documentos

| # | Documento | Qué responde |
|---|-----------|--------------|
| 1 | [Arquitectura](01-arquitectura.md) | Stack, monorepo, módulos, modelo de datos, seguridad, MCP, despliegue, roadmap |
| 2 | [Motor de reglas](02-motor-de-reglas.md) | Cada mecánica del libro convertida en algoritmo, con tablas, trazas y casos de prueba |
| 3 | [Experiencia de usuario](03-experiencia-de-usuario.md) | Onboarding, la pantalla de juego, cómo se explican las decisiones, dirección visual |
| 4 | [Registro de decisiones](04-decisiones-abiertas.md) | Qué se decidió, por qué y con qué consecuencias |
| 5 | [API REST](05-api.md) | Convenciones, errores, idempotencia, inicio de sesión y cómo verificar el registro del oráculo |
| 6 | [MCP](06-mcp.md) | Cómo conectar Claude como Game Master, las tools, el flujo OAuth y su seguridad |
| 7 | [The One Ring](07-the-one-ring.md) | Modo Strider sin GM para 1–4 héroes, creador de héroes, Compañía, experiencia y Fase de Comunidad, consejos, Sombra y locura, misiones de Mecenas, Foco de Comunidad y papeles de viaje, Virtudes en juego, descansos y daño fuera de combate, tools `tor_*` y glosario de la Tierra Media |
| 8 | [Voz del GM](08-voz-del-gm.md) | `gm_narrate`, la voz del navegador y ElevenLabs en el servidor: cómo se configura, el marcado de pausas y estilos, las voces de los personajes y la evaluación de opciones (D15, D27) |
| 9 | [Gráficos 3D, efectos y sonido](09-graficos-3d.md) | Dados 3D que caen en el resultado del servidor, el ambiente de mesa, el combate con miniaturas, la maqueta de Eriador para los viajes, los efectos especiales y los sonidos (D16, D25, D31) |
| 10 | [Ilustraciones](10-ilustraciones.md) | Pintar momentos clave y retratos con un servicio de imágenes o subir los propios, qué servicios valen, cómo se configuran y cuánto cuestan, y cómo usar un plan de Higgsfield desde Claude (D26, D29, D32) |
| 11 | [Copias de seguridad](11-copias-de-seguridad.md) | La copia diaria comprobada, cómo se pone en marcha y cómo se restaura (D28) |
| 12 | [La app en el celular](12-app-en-el-celular.md) | Instalar la app, los avisos con la app cerrada (a quién y cuándo), cómo se activan en Render y cómo probarlos en un celular (D34) |
| 13 | [Aventuras pre-hechas](13-aventuras-pre-hechas.md) | La biblioteca, el formato de las aventuras, jugarlas con o sin Claude sin destripar nada, los combates para mesas pequeñas y cómo convertir otra. Ningún libro entra en git (D35) |
| 14 | [Crónica](14-cronica.md) | La aventura como libro: qué lleva, cómo se pule un capítulo con Claude o a mano y cómo se imprime o guarda en PDF (D33) |
| 16 | [GM en la web](16-gm-en-la-web.md) | Claude dirige desde un chat de la Mesa por la API de Anthropic: cómo se juega, cómo se activa en Render, cuánto cuesta, qué hacer cuando falla y cómo funciona por dentro (D37) |

## Nota sobre propiedad intelectual

El proyecto es de uso personal y cuenta con permiso de la autora para usar el contenido del libro ([D1](04-decisiones-abiertas.md#d1)). El contenido del libro (Meaning Tables, etc.) vive en un **pack privado** generado desde el PDF en `content-private/`, fuera de git. El repositorio solo contiene código y contenido original.

- El PDF no se versiona (`*.pdf` está en `.gitignore`).
- Las referencias a páginas en estos documentos usan la **numeración impresa** del libro (PDF = impresa + 1).
