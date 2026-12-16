import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import { PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PHI_OBSERVABILITY_RUNTIME_MODULE_ID } from "./ids";

export const PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_OBSERVABILITY_RUNTIME_DATA_PROVIDER_KEYS.table,
    ownerModuleId: PHI_OBSERVABILITY_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Observability tables",
    description: "Runtime log data exposed by the Observability module.",
    resources: [{
      resourceKey: "logs",
      title: "Runtime logs",
      rowIdentityPath: "id",
      fields: [
        { key: "id", title: "ID", type: "string", required: true },
        { key: "ts", title: "Timestamp", type: "datetime" },
        { key: "level", title: "Level", type: "string" },
        { key: "service", title: "Source", type: "string" },
        { key: "event", title: "Event", type: "string" },
        { key: "area", title: "Area", type: "string" },
        { key: "userId", title: "User ID", type: "string" },
        { key: "requestId", title: "Request ID", type: "string" },
        { key: "message", title: "Message", type: "string" },
        { key: "actorRole", title: "Actor role", type: "string" },
        { key: "pluginKey", title: "Plugin", type: "string" },
        { key: "method", title: "Method", type: "string" },
        { key: "path", title: "Path", type: "string" },
        { key: "status", title: "Status", type: "number" },
        { key: "durationMs", title: "Duration", type: "number" },
        { key: "targetType", title: "Target type", type: "string" },
        { key: "targetId", title: "Target ID", type: "string" },
        { key: "meta", title: "Metadata", type: "json" },
        { key: "error", title: "Error", type: "json" },
      ],
      query: {
        search: true,
        filterFields: ["service", "level", "event", "area", "requestId", "since"],
        sorting: "none",
        pagination: "offset",
        total: true,
      },
      // A period with more records than one request reads is cut to the newest; the page says so.
      summaryFields: [
        { key: "truncated", title: "Cut at the record limit", type: "boolean" },
        { key: "recordLimit", title: "Record limit", type: "number" },
      ],
      recordRead: true,
    }, {
      // One account, read for the small dialog on a log line (Core's `GET /api/site/admin/users?userId=`); never listed.
      resourceKey: "users",
      title: "Accounts",
      rowIdentityPath: "id",
      fields: [
        { key: "id", title: "ID", type: "string", required: true },
        { key: "name", title: "Name", type: "string" },
        { key: "email", title: "Email", type: "string" },
        { key: "companyName", title: "Company", type: "string" },
        { key: "customerNumber", title: "Customer number", type: "string" },
        { key: "status", title: "Status", type: "string" },
        { key: "roles", title: "Roles", type: "json" },
      ],
      query: { search: false, sorting: "none", pagination: "none" },
      recordRead: true,
    }],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
