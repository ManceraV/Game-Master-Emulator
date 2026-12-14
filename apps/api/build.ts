/**
 * Bundle de producción: el código propio y los paquetes del workspace (TypeScript) van en
 * `dist/main.js`; las dependencias de npm quedan externas y se instalan en la imagen.
 */
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

interface PackageJson {
  dependencies?: Record<string, string>;
}

const workspacePackages = ['engine', 'contracts', 'content', 'db'];
/** Dependencias de un paquete del workspace que el bundle de producción nunca carga. */
const DEV_ONLY = new Set(['@electric-sql/pglite']); // PGlite: solo desarrollo y tests (D11).

const readDependencies = (file: URL): string[] =>
  Object.keys((JSON.parse(readFileSync(file, 'utf8')) as PackageJson).dependencies ?? {}).filter(
    (name) => !name.startsWith('@gme/'),
  );

const apiDependencies = new Set(readDependencies(new URL('./package.json', import.meta.url)));
const npmDependencies = new Set(apiDependencies);
const unresolvable: string[] = [];
for (const workspace of workspacePackages) {
  for (const name of readDependencies(
    new URL(`../../packages/${workspace}/package.json`, import.meta.url),
  )) {
    npmDependencies.add(name);
    // El bundle vive en apps/api/dist: con pnpm solo resuelve las dependencias directas de la API.
    if (!apiDependencies.has(name) && !DEV_ONLY.has(name))
      unresolvable.push(`${workspace} → ${name}`);
  }
}
if (unresolvable.length > 0) {
  throw new Error(
    `Añade a apps/api/package.json estas dependencias de paquetes del workspace: ${unresolvable.join(', ')}`,
  );
}

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: true,
  external: [...npmDependencies].flatMap((name) => [name, `${name}/*`]),
  // `import.meta.dirname` del paquete db apuntaría a dist/: en la imagen se usa MIGRATIONS_DIR.
  logLevel: 'info',
});
