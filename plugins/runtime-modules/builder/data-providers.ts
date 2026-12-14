import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PHI_BUILDER_RUNTIME_MODULE_ID } from "./ids";
import { PHI_BUILDER_AREA_OPTIONS, PHI_CMS_AREAS } from "../../../constants/cms-areas";
import { PHI_BUILDER_NAVIGATION_DND_TYPE_PAGE } from "../../../constants/builder-navigation-dnd";

/*
 * The Modules table's view filters: neither is a field on a row -- one asks which Areas a Module is
 * eligible for, the other inverts a category -- so the provider reads them itself. `all` is a real
 * option value rather than an empty selection, so the control keeps reading "All areas".
 */
export const PHI_BUILDER_MODULES_TABLE_FILTER_KEYS = {
  area: "area",
  showFoundation: "showFoundation",
} as const;
export const PHI_BUILDER_MODULES_TABLE_ALL_AREAS_VALUE = "all";

export const PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS = [
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.builderPages,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Builder pages",
    description: "Builder page catalog choices for the active target area.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.builderAreas,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "static",
    authoringMode: "read",
    title: "Builder areas",
    description: "The Areas the Builder edits, from the Area registry in its order and words.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.areaRootRoute,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Area root route",
    description: "Where the root of the target Area resolves to: the default, a landing page, or a Page it forwards to.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.landingPage,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Landing pages offered",
    description: "The landings the Modules switched on for the target Area offer for its root slot.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalSenders,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Signal senders",
    description: "Endpoints of the selected block that can emit.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalSenderCapabilities,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Signal sender outputs",
    description: "Outputs of the chosen sender endpoint.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalReceivers,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Signal receivers",
    description: "Endpoints in the Area that can receive the chosen output.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalReceiverCapabilities,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Signal receiver inputs",
    description: "Inputs of the chosen receiver that match the chosen output.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.pageSourceTree,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "tree",
    executionMode: "live",
    authoringMode: "read",
    title: "Builder page source tree",
    description: "Hierarchical page catalog for navigation authoring drag sources.",
    resources: [{
      resourceKey: "pages",
      title: "Pages",
      nodeIdentityPath: "id",
      parentNodeIdentityPath: "parentId",
      titleFieldKey: "title",
      descriptionFieldKey: "path",
      fields: [
        { key: "id", title: "ID", type: "string", required: true },
        { key: "parentId", title: "Parent", type: "string" },
        { key: "title", title: "Title", type: "string", required: true },
        { key: "path", title: "Path", type: "string", required: true },
        { key: "dragIdentity", title: "Drag identity", type: "string", required: true },
      ],
      bindingFields: [{
        key: "area",
        title: "Area",
        type: "enum",
        required: true,
        options: PHI_BUILDER_AREA_OPTIONS,
      }],
      query: { search: true },
      nodeOrdering: "none",
      dragSources: [{
        payloadType: PHI_BUILDER_NAVIGATION_DND_TYPE_PAGE,
        sourceObjectIdentityPath: "dragIdentity",
      }],
    }],
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.builderNavigationSets,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "static",
    authoringMode: "read",
    title: "Builder navigation sets",
    description: "Navigation set choices for the active Builder area.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.collectionItemRenderers,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "static",
    authoringMode: "read",
    title: "Collection item renderers",
    description: "Renderers the active Modules offer for the items of the bound Collection resource.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.forms,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "static",
    authoringMode: "read",
    title: "Forms",
    description: "Preset Forms contributed by the active target-Area modules.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.runtimeModules,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "options",
    executionMode: "live",
    authoringMode: "none",
    title: "Runtime modules",
    description: "Installed optional runtime modules available for area activation.",
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.runtimeModulesTable,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "edit",
    title: "Runtime modules",
    description: "Installed runtime modules, activatable per Area.",
    resources: [{
      resourceKey: "modules",
      title: "Modules",
      rowIdentityPath: "moduleId",
      fields: [
        { key: "moduleId", title: "Module id", type: "string", required: true },
        { key: "active", title: "Active", type: "boolean", required: true, mutable: true },
        { key: "locked", title: "Locked", type: "boolean", required: true },
        { key: "icon", title: "Icon", type: "icon" },
        { key: "title", title: "Title", type: "string", required: true },
        { key: "description", title: "Description", type: "string" },
        { key: "category", title: "Category", type: "string" },
        { key: "isBaseModule", title: "Area Base module", type: "boolean", required: true },
        { key: "alwaysActive", title: "Always active", type: "boolean", required: true },
        { key: "baseAreaKey", title: "Base area", type: "string" },
        /*
         * One optional boolean per Area: `true`/`false` is the Module's activation there, absence
         * (`null`) means the Module is not eligible for that Area at all -- the cell renders empty. One
         * per registry row, so a new Area has its column without anybody adding it.
         */
        ...PHI_CMS_AREAS.map((area) => ({
          key: `area_${area.key}`,
          title: area.label,
          type: "boolean" as const,
          mutable: true,
        })),
      ],
      query: {
        search: true,
        sorting: "single",
        pagination: "none",
        filterFields: [PHI_BUILDER_MODULES_TABLE_FILTER_KEYS.area, PHI_BUILDER_MODULES_TABLE_FILTER_KEYS.showFoundation],
      },
      actions: [{ key: "details", title: "Details", scope: "row", valueType: "none", intent: "read" }],
    }, {
      /*
       * The detail view is a field/value list rather than a wide row, so that the Module facts still
       * missing from the contract -- vendor, support link, manual, version -- become further rows here
       * instead of a second layout.
       */
      resourceKey: "moduleDetail",
      title: "Module detail",
      rowIdentityPath: "key",
      fields: [
        { key: "key", title: "Key", type: "string", required: true },
        { key: "label", title: "Field", type: "string", required: true },
        { key: "value", title: "Value", type: "string", required: true },
      ],
      /*
       * Where the Module runs is not a fact beside the others: the rows above say what the Module IS,
       * and this one says what this Site did with it. It leaves the list and stands under it, which is
       * why it travels as a summary rather than as a row.
       *
       * Two fields for one statement, because the summary row fills the same two columns the rows do
       * and a summary cell renders a value. The caption travels as data for the same reason every row's
       * caption does: this resource's first column IS a label, localized where the labels are.
       */
      summaryFields: [
        { key: "activeAreasLabel", title: "Active areas caption", type: "string" },
        { key: "activeAreas", title: "Active areas", type: "string" },
      ],
      query: { sorting: "none", pagination: "none" },
    }, {
      /*
       * The addresses a Module could not have, one row each, with the answer typed into the row.
       *
       * It is a resource of this provider rather than one of its own because it is the same gesture:
       * the rows exist only while a Module's switch is waiting for an answer, and they are read from
       * the request that switch opened.
       */
      /*
       * What a Module currently draws, one row per place. Read from the Site when its switch is about
       * to go off, and gone again once that gesture is finished.
       */
      resourceKey: "moduleUsage",
      title: "Blocks in use",
      rowIdentityPath: "key",
      fields: [
        { key: "key", title: "Key", type: "string", required: true },
        { key: "area", title: "Area", type: "string", required: true },
        { key: "where", title: "Where", type: "string", required: true },
        { key: "blocks", title: "Blocks", type: "number", required: true },
      ],
      query: { sorting: "none", pagination: "none" },
    }, {
      resourceKey: "publicRouteCollisions",
      title: "Contested Public addresses",
      rowIdentityPath: "presetKey",
      fields: [
        { key: "presetKey", title: "Route key", type: "string", required: true },
        { key: "title", title: "Page", type: "string", required: true },
        { key: "declaredPath", title: "Wanted", type: "string", required: true },
        { key: "heldBy", title: "Taken by", type: "string", required: true },
        { key: "status", title: "Status", type: "string", required: true },
        { key: "path", title: "Address", type: "string", required: true, mutable: true },
      ],
      query: { sorting: "none", pagination: "none" },
    }],
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.navigationTable,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "edit",
    title: "Builder navigation",
    description: "Editable Navigation Draft items for the active Builder navigation scope.",
    resources: [{
      resourceKey: "navigationItems",
      title: "Navigation items",
      rowIdentityPath: "id",
      bindingFields: [{
        key: "navKey",
        title: "Navigation",
        type: "enum",
        required: true,
        optionsProvider: {
          providerKey: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.builderNavigationSets,
          params: { value: "scopeKey" },
        },
        create: { actionKey: "create-navigation" },
      }],
      fields: [
        { key: "id", title: "ID", type: "string", required: true },
        { key: "parentId", title: "Parent", type: "string" },
        { key: "canAcceptChildren", title: "Accepts children", type: "boolean", required: true },
        {
          key: "icon",
          title: "Icon",
          type: "icon",
          mutable: true,
        },
        {
          key: "label",
          title: "Label",
          type: "string",
          required: true,
          mutable: true,
        },
        { key: "navigationType", title: "Type", type: "enum", required: true, options: [
          { value: "link", label: "Link" },
          { value: "external", label: "External" },
          { value: "container", label: "Container" },
          { value: "separator", label: "Separator" },
        ] },
        { key: "origin", title: "Origin", type: "string" },
        {
          key: "href",
          title: "Path",
          type: "string",
          mutable: true,
          /*
           * What the Path cell holds depends on the row: a Site page link its page reference, a container the
           * direct child its folder address leads to, an external link its URL. The row says whether it can be
           * edited and, where the value is a choice, which choices it offers.
           */
          mutableWhen: { match: "all", conditions: [
            { source: "row", valuePath: "hrefEditable", operator: "truthy" },
          ] },
          rowOptionsPath: "hrefOptions",
        },
        { key: "hrefOptions", title: "Path choices", type: "json" },
        { key: "hrefEditable", title: "Path editable", type: "boolean" },
        { key: "source", title: "Source", type: "enum", options: [
          { value: "module", label: "Module" },
          { value: "custom", label: "Site" },
        ] },
        { key: "hidden", title: "Hidden", type: "boolean" },
        { key: "hiddenByAncestor", title: "Hidden by ancestor", type: "boolean" },
        { key: "external", title: "External", type: "boolean" },
        { key: "newTabEditable", title: "New tab editable", type: "boolean", required: true },
        {
          key: "newTab",
          title: "New tab",
          type: "boolean",
          mutable: true,
          mutableWhen: { match: "all", conditions: [
            { source: "row", valuePath: "newTabEditable", operator: "truthy" },
          ] },
        },
      ],
      summaryFields: [
        { key: "entries", title: "Entries", type: "number" },
        { key: "hidden", title: "Hidden", type: "number" },
      ],
      query: { sorting: "none", pagination: "none", expansion: true },
      actions: [
        { key: "create-navigation", title: "Create navigation", scope: "resource", valueType: "string", intent: "write" },
        { key: "add-link", title: "Add link", scope: "resource", intent: "write" },
        { key: "add-container", title: "Add container", scope: "resource", intent: "write" },
        { key: "add-separator", title: "Add separator", scope: "resource", intent: "write" },
        {
          key: "hide",
          title: "Hide",
          scope: "row",
          intent: "write",
          visibleWhen: { match: "all", conditions: [
            { source: "row", valuePath: "source", operator: "equals", value: "module" },
            { source: "row", valuePath: "hidden", operator: "falsy" },
          ] },
        },
        {
          key: "show",
          title: "Show",
          scope: "row",
          intent: "write",
          visibleWhen: { match: "all", conditions: [
            { source: "row", valuePath: "source", operator: "equals", value: "module" },
            { source: "row", valuePath: "hidden", operator: "truthy" },
          ] },
        },
        {
          key: "delete",
          title: "Delete",
          scope: "row",
          intent: "destructive",
          // Deleting edits the Navigation Draft, which Undo takes back; nothing is lost before Save.
          confirmation: "none",
          undoable: true,
          visibleWhen: { source: "row", valuePath: "source", operator: "equals", value: "custom" },
        },
      ],
      rowOrdering: "tree",
      hierarchy: { parentRowIdentityPath: "parentId", canAcceptChildrenField: "canAcceptChildren" },
      dropTargets: [{
        payloadType: "@phis/builder-navigation-page",
        modes: ["before", "after", "child", "append"],
      }],
    }],
  },
  {
    key: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.signalRoutesTable,
    ownerModuleId: PHI_BUILDER_RUNTIME_MODULE_ID,
    kind: "table",
    executionMode: "live",
    authoringMode: "edit",
    title: "Builder signal routes",
    description: "Editable signal routes for the active Builder wiring session.",
    resources: [{
      resourceKey: "signalRoutes",
      title: "Signal routes",
      rowIdentityPath: "routeKey",
      fields: [
        { key: "routeKey", title: "Route key", type: "string", required: true },
        { key: "direction", title: "Direction", type: "string", required: true },
        { key: "capabilityId", title: "Capability", type: "string", required: true },
        { key: "scope", title: "Scope", type: "string", required: true },
        { key: "channel", title: "Channel", type: "string", required: true },
        { key: "action", title: "Action", type: "string", required: true },
        { key: "valueType", title: "Value type", type: "string", required: true },
        { key: "fieldKey", title: "Form field", type: "string" },
        { key: "receiver", title: "Receiver", type: "string" },
      ],
      query: {
        search: true,
        filterFields: ["sessionKey", "direction"],
        sorting: "none",
        pagination: "offset",
        total: true,
      },
      actions: [
        { key: "save", title: "Save", scope: "row", valueType: "json" },
        { key: "edit", title: "Edit", scope: "row" },
        { key: "delete", title: "Delete", scope: "row" },
        { key: "cancel", title: "Cancel", scope: "resource" },
      ],
    }],
  },
] satisfies readonly PhiRuntimeModuleDataProviderDescriptor[];
