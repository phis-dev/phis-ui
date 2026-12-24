import { definePhiRequestMemo } from "../server-helpers/request-memo";
import "server-only";

import { fetchPhiSiteApi } from "./site-api-request";
import { readPhiSiteMediaStorageSettings, type PhiSiteMediaStorageSettings } from "./site-media-storage-reader";

type PhiSiteMediaSettings = {
  userSpacesEnabled: boolean;
  groupSpacesEnabled: boolean;
  defaultUserQuotaBytes: number | null;
  defaultGroupQuotaBytes: number | null;
  defaultAddonQuotaBytes: number | null;
  /** The ceiling a group's Manager may not exceed; `null` is no ceiling. */
  maxGroupQuotaBytes: number | null;
  maxObjectBytes: number;
};

/** One Add-on's own store: what it holds, and the figure it is measured against. */
type PhiSiteAddonMediaSpace = {
  addonId: string;
  spaceId: number;
  usedBytes: number;
  reservedBytes: number;
  quotaBytes: number | null;
};

const PHI_SITE_MEDIA_SPACE_KINDS = ["site", "user", "group", "addon"] as const;

/** What the Site's whole media library holds against the operator's limit; `null` is no limit. */
export type PhiSiteMediaUsage = {
  quotaBytes: number | null;
  usedBytes: number;
  /** Held for running uploads. */
  reservedBytes: number;
  spaces: Record<(typeof PHI_SITE_MEDIA_SPACE_KINDS)[number], { usedBytes: number; reservedBytes: number }>;
};

type PhiSiteMediaSettingsResult = PhiSiteMediaSettings & {
  siteUsage: PhiSiteMediaUsage;
  addonSpaces: readonly PhiSiteAddonMediaSpace[];
  storage: PhiSiteMediaStorageSettings;
};


type GetResolvedSiteMediaSettingsOptions = {
  apiBaseUrl: string;
  internalToken: string;
  siteKey: string;
};

function isByteCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function readSiteMediaUsage(value: unknown): PhiSiteMediaUsage {
  const usage = value as Partial<PhiSiteMediaUsage> | null | undefined;
  const isHeld = (entry: { usedBytes?: unknown; reservedBytes?: unknown } | null | undefined) =>
    isByteCount(entry?.usedBytes) && isByteCount(entry?.reservedBytes);
  if (
    !isHeld(usage)
    || !(usage?.quotaBytes === null || isByteCount(usage?.quotaBytes))
    || !PHI_SITE_MEDIA_SPACE_KINDS.every((kind) => isHeld(usage.spaces?.[kind]))
  ) {
    throw new Error("Missing site media usage payload.");
  }
  return usage as PhiSiteMediaUsage;
}

export const getResolvedSiteMediaSettings = definePhiRequestMemo(async function getResolvedSiteMediaSettings({
  apiBaseUrl,
  internalToken,
  siteKey,
}: GetResolvedSiteMediaSettingsOptions): Promise<PhiSiteMediaSettingsResult> {
  const payload = await fetchPhiSiteApi<{
    media?: PhiSiteMediaSettings;
    addonSpaces?: readonly PhiSiteAddonMediaSpace[];
    storage?: unknown;
    siteUsage?: unknown;
  }>({
    context: "getResolvedSiteMediaSettings",
    apiBaseUrl,
    internalToken,
    siteKey,
    path: "/api/v1/site/media/settings",
    failure: "Failed to fetch site media settings",
  });
  if (typeof payload?.media?.userSpacesEnabled !== "boolean") {
    throw new Error("Missing site media settings payload.");
  }

  // A Site with no Add-on holding files reports none, which is an answer and not a missing field.
  return {
    ...payload.media,
    addonSpaces: payload.addonSpaces ?? [],
    siteUsage: readSiteMediaUsage(payload.siteUsage),
    storage: readPhiSiteMediaStorageSettings(payload.storage, "The site media storage settings"),
  };
});
