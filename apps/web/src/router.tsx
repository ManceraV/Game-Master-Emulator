import { safeNextPath } from '@gme/contracts';
import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppShell } from './components/app-shell.tsx';
import { setLocale } from './i18n/index.ts';
import { keys, pushQuery, sessionQuery } from './lib/queries.ts';
import { activatedHere, syncDevice } from './push/device.ts';
import { LibraryPage } from './library/library-page.tsx';
import { queryClient } from './lib/query-client-instance.ts';
import { CampaignPage } from './routes/campaign.tsx';
import { GlossaryPage } from './routes/glossary.tsx';
import { HomePage } from './routes/home.tsx';
import { JoinPage } from './routes/join.tsx';
import { ChroniclePage } from './routes/chronicle.tsx';
import { JournalPage } from './routes/journal.tsx';
import { LoginPage } from './routes/login.tsx';
import { OnboardingPage } from './routes/onboarding.tsx';
import { OAuthConsentPage, validateConsentSearch } from './routes/oauth-consent.tsx';
import { NotFound } from './routes/query-error.tsx';
import { SettingsPage } from './routes/settings.tsx';
import { TablePage } from './routes/table.tsx';
import { CompanyPage, EditHeroPage, HeroPage, NewHeroPage } from './routes/tor.tsx';
import i18next from 'i18next';

interface RouterContext {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  notFoundComponent: NotFound,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): { error?: string; next?: string } => {
    const next = safeNextPath(search['next']);
    return {
      ...(typeof search['error'] === 'string' && { error: search['error'] }),
      ...(next && { next }),
    };
  },
  beforeLoad: async ({ context, search }) => {
    const user = await context.queryClient.query(sessionQuery);
    if (!user) return;
    // `next` puede ser una ruta del servidor (p. ej. la autorización OAuth del MCP): recarga.
    if (search.next) redirect({ href: search.next, reloadDocument: true, throw: true });
    redirect({ to: '/', throw: true });
  },
  component: LoginPage,
});

/**
 * Tras iniciar sesión manda el idioma del usuario (docs/03 §3.1), y el servidor recibe la
 * suscripción a los avisos de este navegador, si se activaron aquí (D34).
 */
function AuthedLayout() {
  const queryClient = useQueryClient();
  const { data: user } = useQuery(sessionQuery);
  const locale = user?.locale;
  const userId = user?.id;
  useEffect(() => {
    if (locale && i18next.language !== locale) setLocale(locale);
  }, [locale]);
  useEffect(() => {
    if (!userId || !activatedHere()) return;
    syncDevice(userId, () => queryClient.query({ ...pushQuery, staleTime: 0 }))
      .then((status) => {
        if (status) queryClient.setQueryData(keys.push, status);
      })
      .catch(() => undefined);
  }, [userId, queryClient]);
  return <Outlet />;
}

const authedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'authed',
  beforeLoad: async ({ context, location }) => {
    const user = await context.queryClient.query(sessionQuery);
    if (!user) {
      const next = location.href === '/' ? undefined : safeNextPath(location.href);
      redirect({ to: '/login', search: next ? { next } : {}, throw: true });
    }
    return { user };
  },
  component: AuthedLayout,
});

const shellRoute = createRoute({
  getParentRoute: () => authedRoute,
  id: 'shell',
  component: AppShell,
});

const homeRoute = createRoute({ getParentRoute: () => shellRoute, path: '/', component: HomePage });
const onboardingRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/campaigns/new',
  component: OnboardingPage,
});
const campaignRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/campaigns/$campaignId',
  component: CampaignPage,
});
const companyRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/campaigns/$campaignId/company',
  component: CompanyPage,
});
const newHeroRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/campaigns/$campaignId/heroes/new',
  /** `heirOf`: el héroe que se retira y deja su sitio a un heredero. */
  validateSearch: (search: Record<string, unknown>): { heirOf?: string } =>
    typeof search['heirOf'] === 'string' ? { heirOf: search['heirOf'] } : {},
  component: NewHeroPage,
});
const heroRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/campaigns/$campaignId/heroes/$heroId',
  component: HeroPage,
});
const editHeroRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/campaigns/$campaignId/heroes/$heroId/edit',
  component: EditHeroPage,
});
const journalRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/adventures/$adventureId/journal',
  component: JournalPage,
});
const chronicleRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/adventures/$adventureId/chronicle',
  component: ChroniclePage,
});
const settingsRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/settings',
  component: SettingsPage,
});
/** Biblioteca de aventuras pre-hechas (D35). */
const libraryRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/library',
  component: LibraryPage,
});
const glossaryRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/glossary',
  component: GlossaryPage,
});
/** Invitación a una mesa compartida (D14); sin sesión, el login devuelve aquí con `next`. */
const joinRoute = createRoute({
  getParentRoute: () => shellRoute,
  path: '/join/$token',
  component: JoinPage,
});
/** Consentimiento OAuth del MCP: fuera del shell, como el login. */
const oauthConsentRoute = createRoute({
  getParentRoute: () => authedRoute,
  path: '/oauth/consent',
  validateSearch: validateConsentSearch,
  component: OAuthConsentPage,
});
const tableRoute = createRoute({
  getParentRoute: () => authedRoute,
  path: '/adventures/$adventureId',
  component: TablePage,
});

export const routeTree = rootRoute.addChildren([
  loginRoute,
  authedRoute.addChildren([
    shellRoute.addChildren([
      homeRoute,
      onboardingRoute,
      campaignRoute,
      companyRoute,
      newHeroRoute,
      heroRoute,
      editHeroRoute,
      journalRoute,
      chronicleRoute,
      settingsRoute,
      libraryRoute,
      glossaryRoute,
      joinRoute,
    ]),
    tableRoute,
    oauthConsentRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
