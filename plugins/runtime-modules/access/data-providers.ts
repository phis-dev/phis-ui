import { PHIS_ACCESS_FIELDS } from "@phis/contracts/access-log";
import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import {
  PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS,
  PHI_ACCESS_RUNTIME_MODULE_ID,
  PHI_ACCESS_TABLE_RESOURCE_KEYS as RESOURCES,
} from "./ids";

const noQuery = { search: false, filterFields: [], sorting: "none", pagination: "none" } as const;
const fieldOptions = PHIS_ACCESS_FIELDS.map((value) => ({ value, label: value }));

/**
 * The Site's visitor log over Core's Site Admin routes (`/api/site/admin/access-records` and
 * `/api/site/admin/access-log-grants`, phis-server; Site Admin only -- Core refuses everybody else
 * whatever a Table offers).
 *
 * `status` is the three checks that decide whether the Site records: the Module is published in an Area,
 * some Add-on holds a grant, and so the Site records. `sources` are the senders that posted records, and
 * how far each got. `grants` is one row per installed Add-on that reads records, with what it asks and what
 * the Site granted; revoking is the Provider's action, granting is a dialog (`grant`, the Form's record).
 * `settings` is the Form's one record: how long the Site buffers before it posts, how long Core keeps
 * records, and the frequencies above which a record is marked a burst.
 */
export const PHI_ACCESS_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_ACCESS_RUNTIME_DATA_PROVIDER_KEYS.table,
    ownerModuleId: PHI_ACCESS_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Visitor log",
    description: "Whether the Site records its page requests, who sent records, and which Add-ons may read them.",
    resources: [
      {
        resourceKey: RESOURCES.status,
        title: "Recording",
        rowIdentityPath: "id",
        fields: [
          // `moduleActive`, `grant` or `recording`.
          { key: "id", title: "Check", type: "string", required: true },
          // `yes` or `no`.
          { key: "state", title: "State", type: "string", required: true },
        ],
        query: noQuery,
      },
      {
        resourceKey: RESOURCES.sources,
        title: "Record sources",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "origin", title: "Origin", type: "string" },
          { key: "label", title: "Label", type: "string" },
          { key: "lastAt", title: "Last received", type: "datetime" },
          { key: "oldestTs", title: "Oldest record", type: "datetime" },
          { key: "lagging", title: "Lagging", type: "boolean" },
          { key: "accepted", title: "Accepted", type: "number" },
          { key: "rejected", title: "Rejected", type: "number" },
          { key: "foreign", title: "Foreign", type: "number" },
          { key: "dropped", title: "Dropped", type: "number" },
        ],
        query: noQuery,
      },
      {
        resourceKey: RESOURCES.grants,
        title: "Add-ons reading records",
        rowIdentityPath: "addonId",
        fields: [
          { key: "addonId", title: "Add-on", type: "string", required: true },
          { key: "fields", title: "Asks for", type: "enum[]", options: fieldOptions },
          { key: "granted", title: "Granted", type: "enum[]", options: fieldOptions },
          { key: "effective", title: "In effect", type: "enum[]", options: fieldOptions },
          { key: "awaiting", title: "Awaiting", type: "enum[]", options: fieldOptions },
          { key: "grantedAt", title: "Granted on", type: "datetime" },
          { key: "grantedByUserId", title: "Granted by", type: "number" },
          // Whether the Add-on reads records at all: the classes are given with any grant.
          { key: "holdsGrant", title: "Holds a grant", type: "boolean" },
        ],
        query: noQuery,
        actions: [
          {
            key: "revoke",
            title: "Withdraw",
            scope: "row",
            intent: "destructive",
            confirmation: "required",
            disabledWhen: { source: "row", valuePath: "holdsGrant", operator: "falsy" },
          },
        ],
      },
      {
        /*
         * The record the settings Form opens on, read in the browser with the viewer's session when the
         * Form mounts and again after it saved -- never while the Page is built, which also happens with
         * nobody asking. No Table lists it: the Form writes it.
         */
        resourceKey: RESOURCES.settings,
        title: "Visitor log settings",
        rowIdentityPath: "id",
        recordRead: true,
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "sendIntervalSeconds", title: "Send interval in seconds", type: "number", required: true },
          { key: "retentionDays", title: "Retention in days", type: "number", required: true },
          { key: "burstAddressPerMinute", title: "Requests per address and minute", type: "number", required: true },
          { key: "burstPrefixPerMinute", title: "Requests per network and minute", type: "number", required: true },
        ],
        query: noQuery,
      },
      {
        /* The record the grant dialog opens on: one Add-on, with the fields it starts from. */
        resourceKey: RESOURCES.grant,
        title: "Grant",
        rowIdentityPath: "addonId",
        recordRead: true,
        fields: [
          { key: "addonId", title: "Add-on", type: "string", required: true },
          { key: "addon", title: "Add-on", type: "string" },
          { key: "fields", title: "Fields", type: "enum[]", options: fieldOptions },
        ],
        query: noQuery,
      },
    ],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
