# Game Master Emulator

Un Game Master emulado para cualquier juego de rol, basado en las mecánicas de _Mythic Game Master Emulator 2e_. Uso personal. El diseño completo está en [docs/](docs/README.md).

## Estado

**Fase 0 (fundaciones)**: el monorepo, el motor de reglas completo con sus tests y los contratos compartidos. La web, la API y el servidor MCP llegan en las fases 1 y 2 ([roadmap](docs/01-arquitectura.md#112-roadmap)).

| Paquete                                    | Qué es                                                                                                                                                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`packages/engine`](packages/engine)       | Motor de reglas puro: Fate Chart/Check, Eventos Aleatorios, listas, escenas, PNJ, Progress Track, Keyed Scenes, Peril Points y dados genéricos. Cada operación devuelve su traza explicativa. |
| [`packages/contracts`](packages/contracts) | Esquemas Zod de peticiones y resultados para la API REST y las tools MCP.                                                                                                                     |

## Requisitos

- Node 26 (ver `.node-version`). Node 20 ya no sirve: Vitest 5 y ESLint 10 piden Node 22 o superior.
- pnpm 12: `npm i -g pnpm@12`. Node 25+ ya no incluye corepack.

## Uso

```sh
pnpm install
pnpm check       # lint + formato + tipos + tests
pnpm test        # solo tests
pnpm --filter @gme/engine exec vitest run --coverage
```

## Contenido del libro

El contenido de Mythic (Meaning Tables, etc.) se usa con permiso de la autora para uso personal. Vive en `content-private/`, que está fuera de git. Ver [D1](docs/04-decisiones-abiertas.md#d1).
