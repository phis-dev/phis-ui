import type { ReactNode } from "react";
import { preload } from "react-dom";
import "antd/dist/reset.css";
/*
 * Ant Design's structure, generated in the Site from its Ant Design (`@phis/ui/next/config`) because the
 * root runs it with `zeroRuntime`. The specifier names no file of this package: the Site's
 * `withPhiNextConfig` points it at the one it generated. Imported before this package's own sheets,
 * where the runtime used to prepend it: a rule of ours that ties with Ant Design's on specificity keeps
 * winning by coming later.
 */
import "@phis/ui/antd-static.css";
import "../../styles/root.css";
import "../../styles/layout.css";
import "../../styles/control-shape.css";
import "../../styles/controls.css";
import "../../styles/amount-list.css";
import "../../styles/gradients.css";

import { getResolvedSiteConfig } from "../../gateway/site-config";
import type { PhiSiteConfig } from "../../types/site-config";
import { loadPhiAntdLocale } from "../../helpers/antd-locale";
import type { PhiResolvedLocale } from "../../helpers/site-locale-config";
import { PhiDayjsLocale } from "./phi-dayjs-locale";
import { readPhiRenderMoment } from "../../helpers/format-date-time";
import { PhiRootLiveThemeProvider } from "./phi-root-live-theme-provider";
import { PhiAntdRegistry } from "./phi-antd-registry";
import { resolvePhiRootThemeState } from "./phi-root-theme-resolver";
import { PhiSignalRuntimePartitionProvider } from "../runtime/runtime-signal-partition";
import { PhiCoreRuntimeApplicationAdapter } from "../runtime/core-runtime-application-adapter";
import { getPhiSessionLabels } from "../widgets/label-sets/session";
import {
  PHI_CORE_THEME_PRESET_PLUGINS,
  resolvePhiThemePresetPlugin,
  type PhiThemeMode,
  type PhiThemePresetPlugin,
} from "../../theme/phi-theme-presets";
import { resolvePhiPublishedRootTheme } from "../../theme/phi-published-root-style";
import { resolvePhiSiteThemeFonts } from "../../theme/phi-theme-fonts.server";
import {
  PHI_THEME_HEADING_FONT_VARIABLE,
  resolvePhiThemeHeadingFontFamily,
} from "../../theme/phi-theme-typography";
import { composePhiFontCatalogue, type PhiFontCatalogue } from "../../theme/phi-font-catalogue";
import {
  PHI_DEFAULT_THEME_MODE_PREFERENCE,
  resolvePhiThemeMode,
  type PhiThemeModePreference,
} from "../../theme/phi-theme-mode";
import { PHI_CORE_THEME_BLOCK_CATALOG, type PhiThemeBlockCatalog } from "../../theme/phi-theme-composition";
import { resolvePhiThemeRuntimePayload } from "../../theme/phi-theme-runtime";
import { projectPhiSiteThemeRootBackground } from "../../theme/phi-root-background.server";

export type PhiRootLayoutProps = {
  children: ReactNode;
  apiBaseUrl: string;
  internalToken: string;
  siteKey: string;
  site?: PhiSiteConfig;
  resolvedLocale?: PhiResolvedLocale | null;
  /** Whether the request carries a Site session cookie; a static render never does. */
  hasSession: boolean;
  themePresets?: readonly PhiThemePresetPlugin[];
  /**
   * Style, ground, fonts and set blocks the active Modules contribute. Palettes arrive as `themePresets`,
   * which is the field Modules have always shipped them in.
   */
  themeBlocks?: Partial<Omit<PhiThemeBlockCatalog, "palettes">>;
  /**
   * The families a Theme may name: the core ones plus what the installed Modules declared, composed
   * once by the root route. Absent, the core catalogue alone -- which is what a Site without Module
   * typefaces renders with anyway.
   */
  fontCatalogue?: PhiFontCatalogue;
  /** How the viewer wants to see the Site; `system` when they have stated nothing. */
  themeModePreference?: PhiThemeModePreference;
  /**
   * What the browser last reported as its `prefers-color-scheme`, carried in the hint cookie. Only
   * consulted for a viewer on `system`; absent means the browser has not been asked yet and the
   * projection falls back to light.
   */
  browserColorScheme?: PhiThemeMode | null;
};

type FontSelection = {
  fontFamily?: string;
};

function resolveThemeFont(
  fontName: string | null | undefined,
  fallbackFont: string,
  familyVariables: ReadonlyMap<string, string>,
): FontSelection {
  const trimmed = typeof fontName === "string" ? fontName.trim() : "";
  if (!trimmed) {
    return {
      fontFamily: fallbackFont,
    };
  }

  return {
    fontFamily: familyVariables.get(trimmed) ?? trimmed,
  };
}

export async function PhiRootLayout({
  children,
  apiBaseUrl,
  internalToken,
  siteKey,
  site: siteSnapshot,
  resolvedLocale,
  themePresets = PHI_CORE_THEME_PRESET_PLUGINS,
  themeBlocks,
  fontCatalogue = composePhiFontCatalogue(),
  themeModePreference = PHI_DEFAULT_THEME_MODE_PREFERENCE,
  hasSession,
  browserColorScheme,
}: PhiRootLayoutProps) {
  const site = siteSnapshot ?? await getResolvedSiteConfig({ apiBaseUrl, internalToken, siteKey });
  /*
   * The blocks the Site follows are folded in before anything reads the Theme, so every consumer below
   * sees one ordinary Theme record and none of them has to know that a Module shipped half of it.
   */
  const { theme: siteThemeRecord } = resolvePhiThemeRuntimePayload(site.theme, {
    ...PHI_CORE_THEME_BLOCK_CATALOG,
    ...themeBlocks,
    palettes: themePresets,
  });
  const resolvedThemeMode = resolvePhiThemeMode(themeModePreference, browserColorScheme);

  // Keep the basiset explicit and self-hosted; accent/display stay as open slots for later.
  /*
   * A slot naming an Asset is answered before the catalogue is consulted: that is a typeface the Site
   * owns, it arrives with its own `@font-face` rules, and the stack those rules need is not a family
   * name the catalogue could map.
   */
  /*
   * Four reads that depend on nothing but what is already here, started together. One after the other
   * they put the two `references` lookups (the root Background, the Theme fonts) into different ticks,
   * so the batch that joins them never formed and every Public view paid for both.
   */
  const [siteTheme, antdLocale, sessionLabels, assetFonts] = await Promise.all([
    projectPhiSiteThemeRootBackground(siteThemeRecord, { apiBaseUrl, internalToken, siteKey }),
    loadPhiAntdLocale(resolvedLocale?.locale ?? resolvedLocale?.intlLocale),
    // What the Core Runtime Controller says when a sign-out it was asked for fails.
    getPhiSessionLabels({
      apiBaseUrl,
      internalToken,
      locale: resolvedLocale?.locale ?? site.defaultLocale,
    }),
    resolvePhiSiteThemeFonts(siteThemeRecord?.fonts, {
      apiBaseUrl,
      internalToken,
      siteKey,
      locale: resolvedLocale?.locale ?? site.defaultLocale,
    }),
  ]);
  /*
   * `preload` rather than a `<link>` element: React hoists it into the head and keeps one per URL.
   * `crossOrigin` is not optional for a font -- `@font-face` fetches in CORS mode even on this origin,
   * and a preload made without it is a different request the browser downloads and then throws away.
   */
  for (const href of assetFonts.preloads) {
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }
  const bodyFont = assetFonts.families.body
    ?? resolveThemeFont(siteThemeRecord?.fonts?.body, "var(--phi-font-source-body)", fontCatalogue.familyVariables).fontFamily;
  const monoFont = assetFonts.families.mono
    ?? resolveThemeFont(siteThemeRecord?.fonts?.mono, "var(--phi-font-source-mono)", fontCatalogue.familyVariables).fontFamily;
  const serifFont = assetFonts.families.serif
    ?? resolveThemeFont(siteThemeRecord?.fonts?.serif, "var(--phi-font-source-serif)", fontCatalogue.familyVariables).fontFamily;
  const accentFont = assetFonts.families.accent
    ?? resolveThemeFont(siteThemeRecord?.fonts?.accent, "", fontCatalogue.familyVariables).fontFamily;
  const displayFont = assetFonts.families.display
    ?? resolveThemeFont(siteThemeRecord?.fonts?.display, "", fontCatalogue.familyVariables).fontFamily;
  const themeFonts = {
      body: bodyFont,
      mono: monoFont,
      serif: serifFont,
      accent: accentFont,
      display: displayFont,
  };
  // The family the page's headings take, when the Theme gives them one; otherwise they inherit the body.
  const headingFontFamily = resolvePhiThemeHeadingFontFamily(siteThemeRecord?.typography, {
    serif: serifFont,
    display: displayFont,
  });
  const themeState = resolvePhiRootThemeState({ siteTheme, fonts: themeFonts, presets: themePresets });
  const publishedRootTheme = resolvePhiPublishedRootTheme({
    siteTheme: siteThemeRecord,
    themeToken: themeState.themes[resolvedThemeMode].token,
  });

  return (
    <>
      {/*
        * The rules for the Site's own typefaces, hoisted into the head by React.
        *
        * They cannot come from a stylesheet in this package: the URLs are the Site's Assets, and which
        * Assets they are is a per-request answer out of the Theme record. `precedence` is what tells
        * React to lift the element and keep one copy; `@font-face` is order-independent, so where among
        * the other styles it lands does not matter.
        */}
      {assetFonts.css ? (
        <style
          href={`phi-site-fonts:${site.key}`}
          precedence="default"
          dangerouslySetInnerHTML={{ __html: assetFonts.css }}
        />
      ) : null}
      <PhiAntdRegistry>
        <PhiSignalRuntimePartitionProvider
          id={`site:${site.key}`}
          kind="site"
          context={{ siteKey: site.key }}
        >
          <PhiRootLiveThemeProvider
            siteKey={site.key}
            siteName={site.name}
            siteTheme={siteTheme}
            locale={antdLocale}
            initialMode={resolvedThemeMode}
            themeModePreference={themeModePreference}
            hasSession={hasSession}
            initialLocale={resolvedLocale?.locale ?? site.defaultLocale}
            availableLocales={site.availableLocales.map((option) => option.code)}
            fonts={themeFonts}
            themeState={themeState}
            fontFamilies={fontCatalogue.entries.map(({ family, cssVariable }) => ({ family, cssVariable }))}
            presets={[resolvePhiThemePresetPlugin(themePresets, siteTheme?.preset)]}
            rootClassName={fontCatalogue.className}
            rootStyle={headingFontFamily
              ? { ...publishedRootTheme.style, [PHI_THEME_HEADING_FONT_VARIABLE]: headingFontFamily }
              : publishedRootTheme.style}
          >
            {/*
              * The page's ground, which used to be Ant Design's `App` element by accident.
              *
              * `styles/root.css` gives this child the page's minimum height, its text colour and its
              * font, and none of that was ever Ant Design's to provide -- `App` simply happened to be
              * the element in that position. Now that the message and notification runtimes are
              * fetched only when something is announced, the ground is named for what it is.
              */}
            <div data-phi-app-ground="true">
              <PhiCoreRuntimeApplicationAdapter labels={sessionLabels} />
              <PhiDayjsLocale
                locale={resolvedLocale?.locale ?? resolvedLocale?.intlLocale}
                intlLocale={resolvedLocale?.intlLocale ?? site.defaultLocale}
                timeZone={site.timeZone}
                renderedAt={readPhiRenderMoment()}
              >
                {children}
              </PhiDayjsLocale>
            </div>
          </PhiRootLiveThemeProvider>
        </PhiSignalRuntimePartitionProvider>
      </PhiAntdRegistry>
    </>
  );
}
