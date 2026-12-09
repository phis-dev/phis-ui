"use client";

import {
  createPhiControlOptionsProviderClient,
  type PhiControlOptionsProviderContext,
} from "../../../../components/controls/phi-options-provider";
import { PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS } from "../../../../constants/core-data-provider-keys";
import { requestPhiJson } from "../../../../helpers/client-json-request";
import { isPhiRecord } from "../../../../helpers/is-record";

/** Core's list of the installed Add-ons (phis-server `GET /api/site/addons`), open to every Staff account. */
export const PHI_INSTALLED_ADDONS_PATH = "/api/site/addons";

/**
 * The options in an answer: the Add-on id and the manifest `name`, the id itself where it names none. A
 * row without an id is no option; an answer that is not `{ addons }` holds none.
 */
export function readPhiInstalledAddonsOptions(payload: unknown) {
  const addons = isPhiRecord(payload) && Array.isArray(payload.addons) ? payload.addons : [];
  return addons.flatMap((addon) => {
    if (!isPhiRecord(addon) || typeof addon.id !== "string" || !addon.id) return [];
    const name = typeof addon.name === "string" ? addon.name.trim() : "";
    return [{ value: addon.id, label: name || addon.id }];
  });
}

/** The Site's installed Add-ons as options: value the Add-on id, label its name. Asked once, whatever the search. */
export const PhiInstalledAddonsOptionsProviderClient = createPhiControlOptionsProviderClient({
  key: PHI_CORE_RUNTIME_DATA_PROVIDER_KEYS.installedAddons,
  load: async () => {
    const reply = await requestPhiJson(PHI_INSTALLED_ADDONS_PATH);
    if (!reply.ok) throw new Error("Failed to load the installed Add-ons.");
    return reply.payload;
  },
  resolveLoadKey: () => "core-installed-addons",
  resolve: (context: PhiControlOptionsProviderContext) => ({ options: readPhiInstalledAddonsOptions(context.asyncData) }),
});
