/** Compilación de esta web: `vite.config.ts` la fija al construir; en las pruebas no hay. */
declare const __APP_BUILD__: AppBuild | undefined;

export interface AppBuild {
  /** Fecha y hora de la compilación (ISO): también la identifica. */
  id: string;
  /** Commit (7 caracteres), si se conocía al compilar. */
  commit: string | null;
}

export const APP_BUILD: AppBuild =
  typeof __APP_BUILD__ === 'undefined' ? { id: 'dev', commit: null } : __APP_BUILD__;
