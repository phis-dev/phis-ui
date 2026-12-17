import "server-only";
import { hasPhiSiteSessionCookie } from "../constants/site-cookies";

import { cache } from "react";
import { resolvePhiCmsAreaKey, type PhiCmsAreaKey } from "../constants/cms-areas";
import { PHI_LADDER_DUTY_MASK, isPhiLadderKey, type PhiLadderKey } from "@phis/contracts/access";
import { readPhiGroupMembershipLevel } from "@phis/contracts/site-groups";
import { resolvePhiRuntimeConfig } from "../helpers/phis-runtime";
import { buildApiHeaders, buildApiUrl } from "../helpers/site-api";
import { getResolvedSiteConfig } from "../gateway/site-config";
import { getPhiCapabilitySnapshot } from "../gateway/server-capabilities";
import { ensurePhiSiteRuntimeReport } from "../gateway/site-runtime-report";
import type {
  PhiBlockRuntime,
  PhiResolvedBlockRuntimeSite,
} from "../types/widget-runtime";
import {
  normalizePhiThemeModePreference,
  readPhiColorSchemeHintFromCookieHeader,
  readPhiThemeModePreferenceFromCookieHeader,
  resolvePhiThemeMode,
} from "../theme/phi-theme-mode";
import { readPhiServerApiCredentials } from "../helpers/phis-server-credentials";
import type { PhiSiteRequestContext } from "../types/site-request-context";

type PhiResolvedWidgetRuntimeSite = PhiResolvedBlockRuntimeSite;

function requirePhiViewerArea(area: PhiCmsAreaKey | null | undefined): PhiCmsAreaKey {
  if (!area) {
    throw new Error("The auth viewer answered a signed-in session without its Area.");
  }
  return area;
}

type PhiViewerState = PhiBlockRuntime["viewer"];

type GetPhiCmsRuntimeInfoOptions = {
  apiBaseUrl?: string;
  internalToken?: string;
  siteKey?: string;
  cookieHeader?: string;
};

type PhiCmsRuntimeInfo = {
  site: PhiResolvedWidgetRuntimeSite;
  viewer: PhiViewerState;
};

export function buildPhiBlockRuntime({
  requestContext,
  areaMask,
  page,
  request,
}: {
  requestContext: PhiSiteRequestContext;
  areaMask: number;
  page?: PhiBlockRuntime["page"];
  request?: PhiBlockRuntime["request"];
}): PhiBlockRuntime {
  return {
    site: requestContext.site,
    locale: requestContext.locale,
    area: resolvePhiCmsAreaKey(areaMask),
    viewer: requestContext.viewer,
    ...(page ? { page } : {}),
    ...(request ? { request } : {}),
  };
}

async function getPhiCmsRuntimeInfo({
  apiBaseUrl,
  internalToken,
  siteKey,
  cookieHeader,
}: GetPhiCmsRuntimeInfoOptions = {}): Promise<PhiCmsRuntimeInfo> {
  const resolvedRuntime = resolvePhiRuntimeConfig(
    { apiBaseUrl, internalToken, siteKey },
    { context: "getPhiCmsRuntimeInfo", requireSiteKey: true },
  );

  const site = await getResolvedSiteConfig({
    apiBaseUrl: resolvedRuntime.apiBaseUrl,
    internalToken: resolvedRuntime.internalToken,
    siteKey: resolvedRuntime.siteKey as string,
  });
  const resolvedSite: PhiResolvedWidgetRuntimeSite = {
    id: site.id,
    key: site.key,
    publicUrl: site.publicUrl,
    name: site.name,
    hostname: site.hostname,
    availableLocales: site.availableLocales,
    defaultLocale: site.defaultLocale,
    sourceLocale: site.sourceLocale,
    timeZone: site.timeZone,
    themeRevision: site.themeRevision,
    /*
     * The Theme record whole, with the mode decided: a Site that never chose one is light, which is the
     * one default the Theme has. Copying fields by name here lost five of them (types/widget-runtime.ts).
     */
    theme: {
      ...site.theme,
      mode: site.theme.mode ?? "light",
    },
  };

  /*
   * The mode this viewer is shown until something overrides it live. It sits beside the viewer's
   * other preferences rather than in `site.theme`, which stays the Theme record the Theme workspace
   * builds its draft from.
   *
   * It still reads the cookie, and for a signed-in viewer that cookie is no longer the choice itself
   * but a mirror of the account: the server writes it on login and whenever the choice changes, so it
   * follows the person between browsers. Reading it here rather than the account keeps this agreeing
   * with the two readers that cannot see an account at all -- the static proxy and the script that
   * runs before the first paint. The account's own answer travels separately as `preferredThemeMode`,
   * because a panel has to show what was chosen, not what it resolved to.
   */
  const viewerThemeMode = resolvePhiThemeMode(
    readPhiThemeModePreferenceFromCookieHeader(cookieHeader),
    readPhiColorSchemeHintFromCookieHeader(cookieHeader),
  );

  const anonymous = (): PhiCmsRuntimeInfo => ({
    site: resolvedSite,
    viewer: {
      access: "public",
      resolvedArea: "public",
      roleClaims: [],
      groupClaims: [],
      authorizationRevision: 0,
      userName: null,
      userEmail: null,
      themeMode: viewerThemeMode,
    },
  });
  /*
   * Core resolves the viewer from the Site session cookie and nothing else (`getSiteRequestActorFromRequest`),
   * and answers 401 where there is none. Asking anyway made every anonymous view -- and every scanner
   * hitting a 404 -- pay one Core round trip to be told what the request already said.
   */
  if (!hasPhiSiteSessionCookie(cookieHeader)) {
    return anonymous();
  }

  const response = await fetch(buildApiUrl(resolvedRuntime.apiBaseUrl, "/api/v1/auth/me"), {
    headers: buildApiHeaders({
      token: resolvedRuntime.internalToken,
      includeToken: true,
      siteKey: resolvedRuntime.siteKey as string,
      includeSiteKey: true,
      gateway: true,
      cookie: cookieHeader,
    }),
    cache: "no-store",
  });

  if (response.status === 401) {
    return anonymous();
  }

  if (!response.ok) {
    throw new Error(`Failed to resolve auth viewer (${response.status}).`);
  }

  const payload = (await response.json()) as {
    authenticated?: boolean;
    area?: PhiCmsAreaKey | null;
    user?: {
      id?: number | null;
      name?: string | null;
      email?: string | null;
      roleClaims?: Array<{
        providerId?: string | null;
        flags?: number | null;
      }>;
      groupClaims?: Array<{
        providerId?: string | null;
        key?: string | null;
        flags?: number | null;
      }>;
      levelClaims?: Array<{
        ladder?: unknown;
        level?: unknown;
        duties?: unknown;
      }>;
      authorizationRevision?: number | null;
      preferredLocale?: string | null;
      themeMode?: string | null;
      mustChangePassword?: boolean;
      customerNumber?: string | null;
      profile?: {
        firstName?: string | null;
        lastName?: string | null;
        displayName?: string | null;
        companyName?: string | null;
        phone?: string | null;
        mobile?: string | null;
      } | null;
    };
  };

  if (!payload.authenticated) {
    return {
      site: resolvedSite,
      viewer: {
        access: "public",
        resolvedArea: "public",
        roleClaims: [],
        groupClaims: [],
        authorizationRevision: 0,
        userName: null,
        userEmail: null,
        themeMode: viewerThemeMode,
      },
    };
  }

  return {
    site: resolvedSite,
      viewer: {
        access: "authenticated",
        /*
         * phis-server answers a signed-in viewer's Area every time (`resolvePhiUserArea`). A missing
         * one used to become `app`, which the access guard then forwarded to -- onto an Area this
         * viewer may not enter, and round again.
         */
        resolvedArea: requirePhiViewerArea(payload.area),
        roleClaims: (payload.user?.roleClaims ?? [])
          .filter((claim): claim is { providerId: `@${string}/${string}`; flags: number } =>
            typeof claim.providerId === "string" &&
            /^@[^/]+\/[^/]+/.test(claim.providerId) &&
            typeof claim.flags === "number" &&
            Number.isInteger(claim.flags) &&
            claim.flags >= 0,
          )
          .map((claim) => ({ providerId: claim.providerId, flags: claim.flags })),
        groupClaims: (payload.user?.groupClaims ?? [])
          .filter((claim): claim is { providerId: `@${string}/${string}`; key: string; flags: number } =>
            typeof claim.providerId === "string" &&
            /^@[^/]+\/[^/]+/.test(claim.providerId) &&
            typeof claim.key === "string" &&
            /^[a-z0-9][a-z0-9._-]{0,159}$/u.test(claim.key) &&
            typeof claim.flags === "number" &&
            Number.isInteger(claim.flags) &&
            claim.flags > 0,
          )
          .map((claim) => ({ providerId: claim.providerId, key: claim.key, flags: claim.flags })),
        // Same shape as the two above: whatever does not read as a claim is dropped rather than
        // repaired, because a half-read claim would decide what somebody is shown.
        levelClaims: (payload.user?.levelClaims ?? [])
          .filter((claim): claim is { ladder: PhiLadderKey; level: number; duties: number } =>
            isPhiLadderKey(claim.ladder) &&
            readPhiGroupMembershipLevel(claim.level) === claim.level &&
            typeof claim.duties === "number" &&
            Number.isInteger(claim.duties) &&
            claim.duties >= 0 &&
            (claim.duties & ~PHI_LADDER_DUTY_MASK) === 0,
          )
          .map((claim) => ({ ladder: claim.ladder, level: claim.level, duties: claim.duties })),
        authorizationRevision:
          Number.isInteger(payload.user?.authorizationRevision) &&
          (payload.user?.authorizationRevision ?? 0) >= 0
            ? (payload.user?.authorizationRevision as number)
            : 0,
        themeMode: viewerThemeMode,
        userName: payload.user?.name ?? null,
        userEmail: payload.user?.email ?? null,
        preferredLocale: payload.user?.preferredLocale ?? null,
        /*
         * The stored choice, kept beside the resolution above rather than folded into it. The server
         * answers `system` for an account that has chosen nothing, and that has to survive the trip:
         * a Settings panel showing "Light" because the browser is light would be telling the person
         * they decided something they never did.
         */
        preferredThemeMode: normalizePhiThemeModePreference(payload.user?.themeMode),
        mustChangePassword: payload.user?.mustChangePassword === true,
        customerNumber: typeof payload.user?.customerNumber === "string" ? payload.user.customerNumber : null,
        profile: payload.user?.profile ?? null,
      },
    };
  }

export const loadPhiSiteRequestContext = cache(async function loadPhiSiteRequestContext(
  siteKey: string,
  locale: string,
  cookieHeader: string,
  apiBaseUrl?: string,
  internalToken?: string,
): Promise<PhiSiteRequestContext> {
  /*
   * Both at once: the snapshot needs only the Site key, which the caller handed in, so it never had to
   * wait for the viewer. Without it no Module can tell what the server provides; rendering on would show
   * Modules as active that the server refuses, so a failed read fails the request.
   */
  // The first request tells the process which Site it serves; from then on it reports its memory to Core.
  const credentials = readPhiServerApiCredentials();
  ensurePhiSiteRuntimeReport({ ...credentials, siteKey });
  const [runtimeInfo, serverCapabilities] = await Promise.all([
    getPhiCmsRuntimeInfo({
      apiBaseUrl,
      internalToken,
      siteKey,
      cookieHeader,
    }),
    getPhiCapabilitySnapshot({
      apiBaseUrl: credentials.apiBaseUrl,
      internalToken: credentials.internalToken,
      siteKey,
    }),
  ]);

  return {
    serverCapabilities,
    site: runtimeInfo.site,
    locale: {
      current: locale,
    },
    viewer: runtimeInfo.viewer,
  };
});
