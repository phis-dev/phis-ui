import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import {
  PHI_EDITOR_RELEASES_DATA_PROVIDER_KEY,
  PHI_EDITOR_RELEASES_RESOURCE_KEY,
  PHI_EDITOR_RUNTIME_MODULE_ID,
  PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY,
  PHI_EDITOR_TEXTS_RESOURCE_KEY,
} from "./ids";

/**
 * The Publisher's queue: submitted content and entries, and the submitted Pages, Shells, Module
 * selections, Navigations and Themes with their texts (phis-server CONTENT.md, Submission).
 *
 * `live` and `authoringMode: "none"`, like every editorial record: the Builder has no business reading a
 * Site's queue while somebody composes a Page. The rows come from `GET /api/site/editor/releases`, behind
 * the guard of everybody who reads drafts; acting on them is the Publisher's, and Core refuses it to
 * anybody else whatever a Table offers.
 */
export const PHI_EDITOR_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_EDITOR_RELEASES_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Releases",
    description: "What waits for a Publisher: everything that was submitted for release.",
    resources: [
      {
        resourceKey: PHI_EDITOR_RELEASES_RESOURCE_KEY,
        title: "Releases",
        rowIdentityPath: "id",
        // A submitted Page or Shell carries its texts as rows under it.
        hierarchy: { parentRowIdentityPath: "parentId" },
        fields: [
          { key: "id", title: "ID", type: "string", required: true },
          { key: "parentId", title: "Parent ID", type: "string" },
          {
            key: "kind",
            title: "Kind",
            type: "enum",
            options: [
              { value: "content", label: "Content" },
              { value: "entry", label: "Entry" },
              { value: "page", label: "Page" },
              { value: "area", label: "Area" },
              { value: "modules", label: "Modules" },
              { value: "navigation", label: "Navigation" },
              { value: "theme", label: "Theme" },
              { value: "text", label: "Text" },
            ],
          },
          { key: "what", title: "What", type: "string" },
          { key: "where", title: "Where", type: "string" },
          { key: "by", title: "By", type: "string" },
          { key: "at", title: "When", type: "datetime" },
          {
            key: "change",
            title: "Change",
            type: "enum[]",
            options: [
              { value: "new", label: "New Page" },
              { value: "update", label: "Change" },
              { value: "delete", label: "Deletion" },
              { value: "address", label: "New address" },
              { value: "ahead", label: "Draft has moved on" },
            ],
          },
          { key: "emptyTexts", title: "Empty texts", type: "number" },
          { key: "publishable", title: "Can be published here", type: "boolean" },
          { key: "rejectable", title: "Can be sent back", type: "boolean" },
          { key: "pageHref", title: "Page", type: "string" },
        ],
        query: {
          search: false,
          sorting: "none",
          pagination: "none",
        },
        recordRead: false,
        actions: [
          {
            key: "publish",
            title: "Publish",
            scope: "row",
            confirmation: "required",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "publishable", operator: "falsy" },
            ] },
          },
          {
            key: "reject",
            title: "Send back",
            scope: "row",
            confirmation: "required",
            disabledWhen: { match: "any", conditions: [
              { source: "row", valuePath: "rejectable", operator: "falsy" },
            ] },
          },
          { key: "open", title: "Open on Page", scope: "row" },
          { key: "refresh", title: "Refresh", scope: "resource" },
        ],
      },
    ],
  },
  /* The Texts list: `GET /api/site/editor/texts`, paged and searched by Core; its acts are the content routes. */
  {
    key: PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY,
    ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "none",
    title: "Texts",
    description: "Every Widget text of the Site, with its state and its last writer.",
    resources: [
      {
        resourceKey: PHI_EDITOR_TEXTS_RESOURCE_KEY,
        title: "Texts",
        rowIdentityPath: "id",
        fields: [
          { key: "id", title: "ID", type: "number", required: true },
          { key: "text", title: "Text", type: "string" },
          { key: "where", title: "Where", type: "string" },
          {
            key: "state",
            title: "State",
            type: "enum",
            options: [
              { value: "draft", label: "Draft" },
              { value: "submitted", label: "Submitted" },
              { value: "published", label: "Published" },
              { value: "withdrawn", label: "Withdrawn" },
            ],
          },
          { key: "writtenBy", title: "Written by", type: "string" },
          { key: "writtenAt", title: "When", type: "datetime" },
          { key: "canSubmit", title: "Can be submitted", type: "boolean" },
          { key: "canPublish", title: "Can be published", type: "boolean" },
          { key: "canSendBack", title: "Can be sent back", type: "boolean" },
          { key: "canTakeOffLive", title: "Is on the live Site", type: "boolean" },
          { key: "pageHref", title: "Page", type: "string" },
        ],
        query: { search: true, filterFields: ["state", "area"], sorting: "single", pagination: "offset", total: true },
        recordRead: true,
        actions: [
          { key: "edit", title: "Edit", scope: "row" },
          { key: "submit", title: "Submit", scope: "row", confirmation: "required" },
          { key: "publish", title: "Publish", scope: "row", confirmation: "required" },
          { key: "sendBack", title: "Send back", scope: "row", confirmation: "required" },
          { key: "withdrawSubmission", title: "Withdraw submission", scope: "row", confirmation: "required" },
          { key: "takeOffLive", title: "Take off the live Site", scope: "row", confirmation: "required" },
          { key: "open", title: "Open on Page", scope: "row" },
          { key: "refresh", title: "Refresh", scope: "resource" },
        ],
      },
    ],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
