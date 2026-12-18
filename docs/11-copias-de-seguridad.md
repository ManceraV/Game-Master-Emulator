# 11 · Copias de seguridad

Cada noche, un repositorio privado de GitHub guarda una copia de la base de datos: cuentas, campañas, partidas, diario, registro firmado e ilustraciones. Decisión: [D28](04-decisiones-abiertas.md#d28).

Hace falta porque el plan gratuito de Neon solo permite volver atrás 6 horas y no programa copias ([planes de Neon](https://neon.com/docs/introduction/plans), leído el 2026-12-17).

## 1. Cómo funciona

1. A las 08:23 UTC, GitHub Actions vuelca la base con `pg_dump`. El juego no se para: la copia es una foto de ese instante.
2. **La prueba:** restaura la copia en un Postgres temporal y compara todas las filas de cada tabla con la foto original. Si algo no coincide, no guarda nada y la ejecución falla.
3. La guarda como *release* del repositorio privado y retira las que sobran. Quedan 7 diarias, 4 semanales y 6 mensuales.

Si falla, GitHub avisa por correo a quien puso el flujo de trabajo. Si se parara del todo, no avisa nadie: de vez en cuando conviene mirar que la última *release* sea de hoy.

**Qué no lleva**, porque caduca solo o permite entrar en una cuenta: las sesiones, los dispositivos que reciben avisos ([D34](04-decisiones-abiertas.md#d34)), los permisos temporales de Claude, el audio de las narraciones (7 días) y los reintentos de peticiones. Después de restaurar hay que iniciar sesión otra vez, volver a conectar Claude y abrir la app en cada celular para que vuelvan los avisos.

## 2. Ponerlas en marcha

1. En GitHub, crea un repositorio **privado** con un README. El de este proyecto es `ManceraV/gme-copias`.
2. En el repositorio privado, *Settings → Secrets and variables → Actions → New repository secret*:

   | Secreto | Valor |
   |---|---|
   | `DATABASE_URL` | La conexión **directa** de Neon (*Connect*, con *Connection pooling* desmarcado). La misma que tiene Render |

3. Copia `infra/backup/workflows/copia.yml` y `restaurar.yml` a la carpeta `.github/workflows/` del repositorio privado.
4. En *Actions → Copia diaria*, pulsa *Run workflow*. En unos minutos tiene que aparecer la primera *release*.

En tu gestor de contraseñas, guarda también el `ORACLE_SIGNING_SEED` de Render. De él sale la clave que firma el registro, y no está en la copia: si el servicio de Render se perdiera, la app tendría que firmar con otra.

## 3. Restaurar

Nunca se escribe encima de la base actual: se restaura en una vacía y después se cambia la app a ella.

1. En Neon, crea un proyecto nuevo con **la misma versión de Postgres** y copia su conexión directa.
2. En el repositorio privado, guárdala como el secreto `RESTORE_DATABASE_URL`.
3. En *Actions → Restaurar una copia*, pulsa *Run workflow*. Deja el nombre vacío para usar la última copia, o escribe el de otra.
4. Al terminar, la ejecución dice cuántas filas hay en cada tabla. En Render, pon la conexión nueva en `DATABASE_URL`.
5. Comprueba la app. Cambia también `DATABASE_URL` en el repositorio privado, para que las copias salgan de la base nueva, y borra `RESTORE_DATABASE_URL`.

Para mirar una copia en tu PC, descárgala de su *release*. Es un archivo de `pg_dump` en formato *custom*: se abre con `pg_restore`.

## 4. Coste y límites

- **GitHub Actions:** cada copia tarda unos minutos. El plan gratuito incluye 12 USD al mes de cómputo en repositorios privados, unos 2 000 minutos. Sin un método de pago, al gastarlo se para; no cobra ([facturación](https://docs.github.com/en/billing/concepts/product-billing/github-actions)).
- **Espacio:** las *releases* no tienen tope total; cada archivo, menos de 2 GiB ([límites](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)).
- **Neon:** el plan gratuito deja salir 5 GB al mes, y cada copia descarga la base entera. Alcanza mientras la base ocupe menos de unos 110 MB. El flujo avisa antes de llegar; entonces se pueden pasar a semanales cambiando el `cron`.

## 5. Seguridad

- **Las copias van sin cifrar**, con el nombre y el correo de quien juega y todo el diario. Lo que las protege es que el repositorio sea privado: no lo hagas público. Si lo fuera, el paso que guarda se niega, pero las copias ya guardadas quedarían a la vista.
- El repositorio privado tiene la conexión a la base, que permite leerla y cambiarla. No invites a nadie a él.
- El flujo ejecuta los scripts de la rama `main` de este repositorio: quien pueda escribir en ella puede llegar a esos secretos, igual que ya puede desplegar la app.

## 6. Código

| Archivo en `infra/backup/` | Qué hace |
|---|---|
| `backup.sh` | Copia, restaura en una base temporal y compara |
| `dump.sh` | La llamada a `pg_dump`, con lo que se deja fuera |
| `fingerprint.sql` | La huella de cada tabla: número de filas y suma de sus hashes |
| `restore.sh` | Restaura en una base vacía, todo o nada |
| `publish.sh`, `retention.mjs` | Guardan la copia y eligen cuáles se retiran |
| `workflows/` | Los dos flujos que van en el repositorio privado |
| `test.sh` | La prueba completa, con un Postgres 17 de verdad. Corre en cada CI |
| `install-postgres.sh` | Instala en GitHub Actions el Postgres de la versión de la base. Lo usan la copia diaria y, en CI, los jobs `copias` y `postgres` (los tests contra Postgres, [D11](04-decisiones-abiertas.md#d11)) |

Una tabla nueva entra sola en la copia. Si guarda algo que caduca, hay que añadirla a las dos listas de exclusión: la de `dump.sh` y la de `fingerprint.sql`. Una prueba comprueba que coinciden.
