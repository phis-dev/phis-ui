import type { PhiCmsAreaKey } from "../../../constants/cms-areas";
import type { PhiRuntimeModuleDefinition } from "../contracts";
import { PHI_TAXES_RUNTIME_MODULE_IDENTITY } from "./ids";
import { PHI_CORE_SERVER_BINDING } from "../../../types/server-capabilities";
import { PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./data-providers";
import { PHI_TAXES_FORM_HANDLER_PROVIDER_DESCRIPTORS } from "./form-providers";

/**
 * The Site's taxes as Core keeps them (phis-server TAXES.md, `taxes:v1`, the Accounting > Taxes routes the
 * owner approved on 2026-12-06): the Core module "Taxes", built as the Billing Module is.
 *
 * - Accounting, `Taxes`, a container of six Pages for the Site roles Admin and Accountant: `Rates` (a rates
 *   profile's rows on a day or all of them, and its registrations), `Changes` (the change log: confirm,
 *   confirm on another day, reject), `Sources` (the rate sources, Check now, their presets and an import),
 *   `Journal` (the recorded tax, live or test), `Report` (a period's sums and its CSV) and `Failed
 *   recordings` (Retry).
 * - Accounting Settings, `Taxes`: the order the rate sources are asked in and how often, the Admin's alone.
 *
 * Setting up a profile, its grants and adding or removing a source stay the operator's (`phis tax`). A Core
 * module and not an Add-on's pages, because the rate table, its change log and the ledger are Core's.
 * Switched per Area like the Billing Module: off, its pages are gone. Off by default and in no Area's
 * default list: a Site switches it on where it collects tax.
 */
export const PHI_TAXES_RUNTIME_MODULE_DEFINITION = {
  ...PHI_TAXES_RUNTIME_MODULE_IDENTITY,
  kind: "module",
  eligibleAreas: ["accounting"] as const satisfies readonly PhiCmsAreaKey[],
  serverBinding: PHI_CORE_SERVER_BINDING,
  title: "Taxes",
  description: "Tax rates and registrations, their change log and rate sources, the tax journal, the report and failed recordings.",
  category: "commerce",
  icon: "antd:audit",
  dataProviders: PHI_TAXES_RUNTIME_DATA_PROVIDER_DESCRIPTORS,
  formProviders: {
    handlers: PHI_TAXES_FORM_HANDLER_PROVIDER_DESCRIPTORS,
  },
} satisfies PhiRuntimeModuleDefinition;
