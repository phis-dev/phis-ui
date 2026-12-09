"use client";

import { isPhiRecord } from "../../../../helpers/is-record";
import {
  createPhiControlOptionsProviderClient,
  type PhiControlOptionsProviderContext,
} from "../../../../components/controls/phi-options-provider";
import { isPhisLadderLevelOffered } from "@phis/contracts/levels";
import { fetchPhiGrantLadders, type PhiGrantLadder } from "../../ladder-grants";
import { PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";

/*
 * The choices of the grant surfaces: which Add-on, which level, which duties, whom. All four read Core's
 * answer about the viewer (`GET /api/site/grants`, `.../candidates`), so a control offers only what the
 * route behind it would accept. Who may grant is still Core's decision on the write.
 */

type Context = Omit<PhiControlOptionsProviderContext, "asyncData">;

const loadLadders = (context: Context) => fetchPhiGrantLadders(undefined, context.locale);

function laddersOf(context: PhiControlOptionsProviderContext): PhiGrantLadder[] {
  return Array.isArray(context.asyncData) ? context.asyncData as PhiGrantLadder[] : [];
}

function chosenLadder(context: PhiControlOptionsProviderContext): PhiGrantLadder | null {
  const key = typeof context.dependencies.ladder === "string" ? context.dependencies.ladder : "";
  return laddersOf(context).find((ladder) => ladder.ladder === key) ?? null;
}

/**
 * The ladders that count here, each by Core's label for it (an Add-on's package name, a Core ladder's name in
 * the reader's language). `params.grantable: true` keeps those the viewer may grant on -- a ladder's Manager
 * sees their own, the Admin every one.
 */
export const PhiUserManagementLadderOptionsProviderClient = createPhiControlOptionsProviderClient({
  key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderOptions,
  load: loadLadders,
  resolveLoadKey: () => "grant-ladders",
  resolve: (context) => {
    const grantable = context.optionsProvider?.params?.grantable === true;
    return {
      options: laddersOf(context)
        .filter((ladder) => !grantable || ladder.grantableLevelMax > 0)
        .map((ladder) => ({ value: ladder.ladder, label: ladder.label })),
    };
  },
});

/**
 * The field's own level options -- translated with its Form -- kept to those the viewer may grant on the
 * Add-on chosen beside it: the levels it offers, up to Editor for its Manager, Manager too for the Admin.
 */
export const PhiUserManagementLadderLevelOptionsProviderClient = createPhiControlOptionsProviderClient({
  key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderLevelOptions,
  load: loadLadders,
  resolveLoadKey: () => "grant-ladders",
  resolve: (context) => {
    const ladder = chosenLadder(context);
    return {
      options: ladder
        ? context.options.filter((option) => Number(option.value) <= ladder.grantableLevelMax
          && isPhisLadderLevelOffered(ladder.levels, Number(option.value)))
        : [],
    };
  },
});

/**
 * The duties the chosen Add-on declares, each by its bit as the flags field's value. Label and description
 * are Core's answer in the reader's language.
 */
export const PhiUserManagementLadderDutyOptionsProviderClient = createPhiControlOptionsProviderClient({
  key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.ladderDutyOptions,
  load: loadLadders,
  resolveLoadKey: () => "grant-ladders",
  resolve: (context) => ({
    options: (chosenLadder(context)?.duties ?? []).map((duty) => ({
      value: String(1 << duty.bit),
      label: duty.label,
      ...(duty.description ? { description: duty.description } : {}),
    })),
  }),
});

/**
 * The staff the chosen Add-on's Manager may grant to (`GET /api/site/grants/candidates`): active staff
 * accounts, never the viewer, searched by name on the server. Customers are not offered -- a level opens
 * no Area.
 */
export const PhiUserManagementGrantCandidatesOptionsProviderClient = createPhiControlOptionsProviderClient({
  key: PHI_USER_MANAGEMENT_RUNTIME_DATA_PROVIDER_KEYS.grantCandidates,
  load: async (context) => {
    const ladder = typeof context.dependencies.ladder === "string" ? context.dependencies.ladder : "";
    if (!ladder) return null;
    const response = await fetch(`/api/site/grants/candidates?${new URLSearchParams({
      ladder,
      pageSize: "50",
      ...(context.search ? { q: context.search } : {}),
    })}`, { cache: "no-store", credentials: "include", headers: { accept: "application/json" } });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error("Failed to load the staff you may grant to.");
    return payload;
  },
  resolveLoadKey: (context) => `grant-candidates:${String(context.dependencies.ladder ?? "")}:${context.search}`,
  resolve: (context) => {
    const items = isPhiRecord(context.asyncData) && Array.isArray(context.asyncData.items) ? context.asyncData.items : [];
    return {
      options: items.flatMap((item) => isPhiRecord(item) && Number.isSafeInteger(item.userId) && (item.userId as number) > 0
        ? [{
          value: String(item.userId),
          label: typeof item.displayName === "string" && item.displayName.trim() ? item.displayName.trim() : `#${String(item.userId)}`,
        }]
        : []),
    };
  },
});

