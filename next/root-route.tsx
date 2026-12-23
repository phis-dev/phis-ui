import "server-only";

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { PHI_SITE_SESSION_COOKIE } from "../constants/site-cookies";
import { PhiRootLayout } from "../components/root/phi-root-layout";
import { PhiThemeModeBootstrapScript } from "../components/root/phi-root-live-theme-provider";
import type { PhiModuleFontContributions } from "../module";
import type { PhiSiteModuleServerAreaContributions } from "../plugins/runtime-modules/site-modules";
import { loadPhiThemeBlockCatalog } from "../plugins/runtime-modules/theme/block-catalog";
import { collectPhiThemeDescriptorContributions } from "../plugins/runtime-modules/theme-descriptors";
import { resolvePhiThemeComposition, type PhiThemeBlockCatalog } from "../theme/phi-theme-composition";
import { composePhiFontCatalogue } from "../theme/phi-font-catalogue";
import { PHI_REM_ROOT_PX } from "../theme/phi-css-vars";
import { buildPhiRootMetadata } from "../helpers/phi-metadata";
import { resolvePhiSiteDescription } from "../helpers/phi-site-description";
import { describePhiSignetHead } from "../helpers/phi-signet-head";
import { localizePath } from "../helpers/locale";
import {
  readPhiSiteRuntimeConfigSync,
} from "../helpers/site-runtime";
import { loadPhiRootLayoutContext } from "../server-helpers/root-layout";
import { resolvePhiResolvedRequestLocale } from "../server-helpers/request-locale";
import {
  PHI_COLOR_SCHEME_COOKIE,
  PHI_DEFAULT_THEME_MODE_PREFERENCE,
  PHI_THEME_MODE_COOKIE,
  buildPhiThemeModeBootstrapScript,
  normalizePhiColorSchemeHint,
  normalizePhiThemeModePreference,
  resolvePhiThemeMode,
  type PhiThemeModePreference,
} from "../theme/phi-theme-mode";
import { readPhiServerApiCredentials } from "../helpers/phis-server-credentials";
import { getResolvedSiteConfig } from "../gateway/site-config";
import type { PhiSiteConfig } from "../types/site-config";
import { resolvePhiRequestedSiteLocale, type PhiResolvedLocale } from "../helpers/site-locale-config";
import type { PhiThemeMode } from "../theme/phi-theme-presets";

/**
 * The Theme blocks this Site can follow, loaded once per host and then kept.
 *
 * A Theme is site-wide, so the catalogue is the installed union and never changes between requests.
 * Both the head and the document shell need it, and each keeps its own: they are separate entry points
 * into the same Site, and a shared module-level cache would tie the static tree's answer to whether
 * the dynamic one happened to be asked first.
 */
function createPhiThemeBlockLoader(siteModules: PhiSiteModuleServerAreaContributions) {
  let themeBlocks: Promise<PhiThemeBlockCatalog> | null = null;
  return () => (themeBlocks ??= loadPhiThemeBlockCatalog(collectPhiThemeDescriptorContributions(siteModules)));
}

async function loadPhiNextRootContract() {
  const runtimeConfig = readPhiSiteRuntimeConfigSync();
  const { site, resolvedLocale } = await loadPhiRootLayoutContext({
    apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
    internalToken: readPhiServerApiCredentials().internalToken,
    siteKey: runtimeConfig.site.key,
  });

  return {
    runtimeConfig,
    site,
    resolvedLocale,
  };
}

/**
 * The document's head, given what this Site installed.
 *
 * A factory over the Modules rather than a plain function, for the same reason the layout below is
 * one: the Signet is a Theme block, and which blocks exist depends on which Modules are installed. The
 * catalogue is loaded once and kept, because nothing in it changes between requests -- the same
 * arrangement the document shell makes for itself.
 */
export function createPhiNextRootMetadata(siteModules: PhiSiteModuleServerAreaContributions) {
  const loadThemeBlocks = createPhiThemeBlockLoader(siteModules);

  return async function generateMetadata(): Promise<Metadata> {
    const { runtimeConfig, site } = await loadPhiNextRootContract();
    return buildPhiNextRootMetadata(runtimeConfig, site, await loadThemeBlocks());
  };
}

/** The static tree's counterpart: the published Site, never a Theme under review. */
export function createPhiNextStaticRootMetadata(siteModules: PhiSiteModuleServerAreaContributions) {
  const loadThemeBlocks = createPhiThemeBlockLoader(siteModules);

  return async function generateStaticMetadata(): Promise<Metadata> {
    const runtimeConfig = readPhiSiteRuntimeConfigSync();
    const site = await getResolvedSiteConfig({
      apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
      internalToken: readPhiServerApiCredentials().internalToken,
      siteKey: runtimeConfig.site.key,
    });
    return buildPhiNextRootMetadata(runtimeConfig, site, await loadThemeBlocks());
  };
}

function buildPhiNextRootMetadata(
  runtimeConfig: ReturnType<typeof readPhiSiteRuntimeConfigSync>,
  site: PhiSiteConfig,
  themeBlocks: PhiThemeBlockCatalog,
): Metadata {
  return buildPhiRootMetadata({
    metadataBase: site.publicUrl ?? runtimeConfig.site.publicUrl ?? undefined,
    applicationName: site.name,
    titleTemplate: `%s | ${site.name}`,
    defaultTitle: site.name,
    // The Page's own description wins where it states one (`buildPhiAreaPageMetadata`).
    defaultDescription: resolvePhiSiteDescription(site.theme?.brand?.slogan?.label),
    site: {
      title: site.name,
      description: resolvePhiSiteDescription(site.theme?.brand?.slogan?.label),
    },
    /*
     * The Signet the Site wears, resolved the way the Brand Widget resolves the Logo -- the Site's own,
     * then the followed Set's -- so the tab and the header cannot end up wearing two different marks.
     * The Site's own has an address and the head names it; a followed Set's is named as the data URL it
     * is, which Safari does not show until a Theme save has made it the Site's own. A Site with no
     * Signet hands over nothing and the head stays quiet.
     */
    signet: describePhiSignetHead(resolvePhiThemeComposition(site.theme, themeBlocks).signet),
  });
}

/** The document shell of every dynamic route: the request decides the locale and the colour scheme. */
export function createPhiNextRootLayout(
  siteModules: PhiSiteModuleServerAreaContributions,
  fonts: PhiModuleFontContributions,
  /**
   * The provider of the Site's Server Action for a closed Overlay's zones, built in a Client file with
   * `createPhiOverlayZonesLoaderProvider` (`types/cms-overlay-zones.ts`).
   */
  OverlayZonesProvider: React.ComponentType<{ children: React.ReactNode }>,
) {
  const document = createPhiNextRootDocument(siteModules, fonts);

  return async function PhiNextRootLayout({ children }: { children: React.ReactNode }) {
    const { runtimeConfig, site, resolvedLocale } = await loadPhiNextRootContract();
    /*
     * What a viewer is shown follows their preference, never the Site Theme record, and it is the
     * same in every Area: the Builder overrides it live through its switch rather than through a
     * different starting point. The projection is decided here as well as inside PhiRootLayout,
     * because <html> carries the marker and the colour scheme: without them the document ground and
     * the native controls would stay light until the layout below mounts.
     */
    const requestCookies = await cookies();
    const browserColorScheme = normalizePhiColorSchemeHint(
      requestCookies.get(PHI_COLOR_SCHEME_COOKIE)?.value,
    );
    const themeModePreference = normalizePhiThemeModePreference(
      requestCookies.get(PHI_THEME_MODE_COOKIE)?.value,
    );
    return document({
      runtimeConfig,
      site,
      resolvedLocale,
      browserColorScheme,
      themeModePreference,
      hasSession: Boolean(requestCookies.get(PHI_SITE_SESSION_COOKIE)?.value),
      children: <OverlayZonesProvider>{children}</OverlayZonesProvider>,
    });
  };
}

/**
 * The document shell of the static route tree: one anonymous render per locale and colour scheme.
 *
 * It reads nothing from the request. The locale is the route's `root` segment and the colour scheme its
 * `mode` segment -- the proxy fills that one from the browser's hint cookie, so a dark visitor is served
 * the dark render instead of a light one the bootstrap script would have to swing. The Site is the
 * published one; a Theme under review is a query, and a request with a query never reaches this tree.
 */
export function createPhiNextStaticRootLayout(
  siteModules: PhiSiteModuleServerAreaContributions,
  fonts: PhiModuleFontContributions,
  /** The provider of the Site's Server Action for Overlay zones; see `createPhiNextRootLayout`. */
  OverlayZonesProvider: React.ComponentType<{ children: React.ReactNode }>,
) {
  const document = createPhiNextRootDocument(siteModules, fonts);

  return async function PhiNextStaticRootLayout({
    children,
    params,
  }: {
    children: React.ReactNode;
    params: Promise<{ root: string; mode: string }>;
  }) {
    const { root, mode } = await params;
    const runtimeConfig = readPhiSiteRuntimeConfigSync();
    const credentials = readPhiServerApiCredentials();
    const site = await getResolvedSiteConfig({
      apiBaseUrl: credentials.apiBaseUrl,
      internalToken: credentials.internalToken,
      siteKey: runtimeConfig.site.key,
    });
    const resolvedLocale = resolvePhiRequestedSiteLocale(root, site.localeCapabilities);
    // Exactly the Site's spelling, as the proxy rewrites only that: `pt-BR` is the segment, not `pt-br`.
    if (!resolvedLocale || resolvedLocale.locale !== root) {
      notFound();
    }
    return document({
      runtimeConfig,
      site,
      resolvedLocale,
      browserColorScheme: normalizePhiColorSchemeHint(mode),
      // The proxy sends nobody with a session here.
      hasSession: false,
      children: <OverlayZonesProvider>{children}</OverlayZonesProvider>,
    });
  };
}

/**
 * The document itself, given what a root decided about the request.
 *
 * The projection arrives as an argument for the same reason it does at every Area host: a Site build
 * cannot redirect an import that happens inside `@phis/ui`, so the Skeleton hands it in once and never
 * changes again when a Module is added. The root needs it for one thing -- the Theme blocks this Site
 * can follow are the core ones plus what every installed Module ships, and a Theme is site-wide: the
 * same record has to resolve the same way on every page, so what is read here is the installed union
 * rather than one Area's set, the same union the Builder composes. It is read as Theme descriptors and
 * never as a runtime catalog: a catalog carries every Area's Widget plugins, and this layout is under
 * every route, so each Client half those plugins reach would load on the Public landing page
 * (scripts/validate-area-client-reach.mjs).
 *
 * The typefaces arrive as a second argument for a reason of their own: a font declaration is a
 * `next/font` call that only a Next build may evaluate, so Modules export them from a boundary the
 * Server one never imports (module.ts), and the root is the one place that reads that boundary. The
 * catalogue is composed once, here, because nothing in it changes between requests.
 */
function createPhiNextRootDocument(
  siteModules: PhiSiteModuleServerAreaContributions,
  fonts: PhiModuleFontContributions,
) {
  const fontCatalogue = composePhiFontCatalogue(fonts.flatMap((contribution) => contribution.families));
  const loadThemeBlocks = createPhiThemeBlockLoader(siteModules);

  return async function PhiNextRootDocument({
    runtimeConfig,
    site,
    resolvedLocale,
    browserColorScheme,
    /*
     * The static tree states none: it is one document per locale and mode for everybody it answers,
     * and a preference is one viewer's. The proxy has already used it to pick which of the two that
     * viewer gets, and the bootstrap script below sees the cookie for itself.
     */
    themeModePreference = PHI_DEFAULT_THEME_MODE_PREFERENCE,
    hasSession,
    children,
  }: {
    runtimeConfig: ReturnType<typeof readPhiSiteRuntimeConfigSync>;
    site: PhiSiteConfig;
    resolvedLocale: PhiResolvedLocale;
    browserColorScheme: PhiThemeMode | null;
    themeModePreference?: PhiThemeModePreference;
    hasSession: boolean;
    children: React.ReactNode;
  }) {
    const blocks = await loadThemeBlocks();
    const themeMode = resolvePhiThemeMode(themeModePreference, browserColorScheme);
    const bootstrapScript = buildPhiThemeModeBootstrapScript(themeModePreference);

    return (
      <html
        lang={resolvedLocale.intlLocale}
        data-phi-theme-mode={themeMode}
        style={{ fontSize: `${PHI_REM_ROOT_PX}px`, colorScheme: themeMode }}
        suppressHydrationWarning
      >
        <head>
          {bootstrapScript ? <PhiThemeModeBootstrapScript source={bootstrapScript} /> : null}
        </head>
        <body>
          <PhiRootLayout
            themeModePreference={themeModePreference}
            browserColorScheme={browserColorScheme}
            hasSession={hasSession}
            apiBaseUrl={readPhiServerApiCredentials().apiBaseUrl}
            internalToken={readPhiServerApiCredentials().internalToken}
            siteKey={runtimeConfig.site.key}
            site={site}
            resolvedLocale={resolvedLocale}
            themePresets={blocks.palettes}
            themeBlocks={blocks}
            fontCatalogue={fontCatalogue}
          >
            {children}
          </PhiRootLayout>
        </body>
      </html>
    );
  };
}

export async function PhiNextSiteIndexPage() {
  const runtimeConfig = readPhiSiteRuntimeConfigSync();
  const resolvedLocale = await resolvePhiResolvedRequestLocale({
    apiBaseUrl: readPhiServerApiCredentials().apiBaseUrl,
    internalToken: readPhiServerApiCredentials().internalToken,
    siteKey: runtimeConfig.site.key,
  });
  redirect(localizePath(resolvedLocale.locale, "/"));
}
