import type {
  PhiRenderableBlockSize,
  PhiRenderableBlockVisibility,
} from "./renderable-block";
import type { PhiCmsGridLayoutSlotPlacementConfig } from "./cms-config";
import { readPhiCmsInstanceId, type PhiCmsInstanceId } from "./cms-instance-id";
import { isPhiNpmPackageName } from "../constants/package";
import { createPhiModuleScopedKey, isPhiModuleScopedKey } from "../constants/runtime-module-ownership";

export { PHI_SHARED_PACKAGE_NAME } from "../constants/package";

/*
 * The closed vocabularies and the value-schema format come from `@phis/contracts/signals`, because
 * phi-server validates stored wiring against the same lists. They were two lists once, and they drifted:
 * this side had `date`, `time` and `length`, the server had not, and a length control's change signal
 * was refused on save.
 */
export {
  PHI_SIGNAL_ACTIONS,
  PHI_SIGNAL_SCOPES,
  PHI_SIGNAL_VALUE_SCHEMA_NAMESPACE,
  PHI_SIGNAL_VALUE_SCHEMA_SEPARATOR,
  PHI_SIGNAL_VALUE_TYPES,
  isPhiSignalAction,
  isPhiSignalScope,
  isPhiSignalValueSchemaShape,
  isPhiSignalValueType,
  type PhiSignalAction,
  type PhiSignalScope,
  type PhiSignalValueSchema,
  type PhiSignalValueType,
} from "@phis/contracts/signals";

/*
 * The address families come from there too, and for a sharper reason.
 *
 * A wiring is stored by the Builder, checked by phi-server on the way in and delivered here at runtime,
 * so all three parse the same string. Two of them did it from separate copies until 2026-09-07 -- the
 * server's said in its own comment that it "mirrors the grammar in @phis/ui", because it could not
 * import it.
 */
export {
  isPhiControllerSignalAddress,
  isPhiSignalAddress,
  isPhiSignalReceiver,
  readPhiControllerSignalAddress,
  readPhiSignalAddress,
  type PhiControllerSignalAddress,
  type PhiSignalAddress,
  type PhiSignalAddressFamily,
  type PhiSignalReceiver,
  type PhiSignalSender,
} from "@phis/contracts/signals";

import {
  isPhiControllerPluginKey,
  isPhiSignalAddressSegment,
  isPhiSignalReceiver,
  readPhiControllerSignalAddress,
  type PhiControllerSignalAddress,
  type PhiSignalAddress,
  type PhiSignalAddressFamily,
  type PhiSignalReceiver,
  type PhiSignalSender,
} from "@phis/contracts/signals";

import {
  PHI_SIGNAL_VALUE_SCHEMA_NAMESPACE,
  PHI_SIGNAL_VALUE_SCHEMA_SEPARATOR,
  isPhiSignalAction,
  isPhiSignalScope,
  isPhiSignalValueType,
  type PhiSignalAction,
  type PhiSignalScope,
  type PhiSignalValueSchema,
  type PhiSignalValueType,
} from "@phis/contracts/signals";
import { isPhiRecord } from "../helpers/is-record";

export type PhiSignalRuntimeContext = {
  siteKey?: string | null;
  area?: string | null;
  pageKey?: string | null;
  regionKey?: string | null;
  slotKey?: string | null;
};

export type PhiSignalChannel = string;

export function createPhiSignalValueSchema(
  packageName: string,
  schemaKey: string,
): PhiSignalValueSchema {
  const normalizedPackageName = packageName.trim();
  const normalizedSchemaKey = schemaKey.trim();
  if (
    !isPhiNpmPackageName(normalizedPackageName) ||
    !isPhiSignalAddressSegment(normalizedSchemaKey)
  ) {
    throw new Error(`Invalid Phi signal value schema parts: ${normalizedPackageName}/${normalizedSchemaKey}.`);
  }

  return `${normalizedPackageName}/${PHI_SIGNAL_VALUE_SCHEMA_NAMESPACE}${PHI_SIGNAL_VALUE_SCHEMA_SEPARATOR}${normalizedSchemaKey}` as PhiSignalValueSchema;
}

export function createPhiSharedSignalValueSchema(schemaKey: string): PhiSignalValueSchema {
  return createPhiModuleScopedKey(PHI_SIGNAL_VALUE_SCHEMA_NAMESPACE, schemaKey) as PhiSignalValueSchema;
}

export const PHI_SIGNAL_VALUE_SCHEMAS = {
  backgroundConfig: createPhiSharedSignalValueSchema("background-config"),
  borderConfig: createPhiSharedSignalValueSchema("border-config"),
  brandTheme: createPhiSharedSignalValueSchema("brand-theme"),
  builderInspector: createPhiSharedSignalValueSchema("builder-inspector"),
  builderLayout: createPhiSharedSignalValueSchema("builder-layout"),
  builderNavigation: createPhiSharedSignalValueSchema("builder-navigation"),
  builderNodeSelection: createPhiSharedSignalValueSchema("builder-node-selection"),
  revisionsDraftStatus: createPhiSharedSignalValueSchema("revisions-draft-status"),
  collectionAction: createPhiSharedSignalValueSchema("collection-action"),
  controlOptions: createPhiSharedSignalValueSchema("control-options"),
  dragDrop: createPhiSharedSignalValueSchema("drag-drop"),
  formError: createPhiSharedSignalValueSchema("form-error"),
  formLabels: createPhiSharedSignalValueSchema("form-labels"),
  formField: createPhiSharedSignalValueSchema("form-field"),
  formResult: createPhiSharedSignalValueSchema("form-result"),
  formSubmit: createPhiSharedSignalValueSchema("form-submit"),
  formTouched: createPhiSharedSignalValueSchema("form-touched"),
  formValidity: createPhiSharedSignalValueSchema("form-validity"),
  formValues: createPhiSharedSignalValueSchema("form-values"),
  formState: createPhiSharedSignalValueSchema("form-state"),
  markdownToc: createPhiSharedSignalValueSchema("markdown-toc"),
  localizationWorkspace: createPhiSharedSignalValueSchema("localization-workspace"),
  mediaAssetSelection: createPhiSharedSignalValueSchema("media-asset-selection"),
  message: createPhiSharedSignalValueSchema("message"),
  notification: createPhiSharedSignalValueSchema("notification"),
  overlayCloseRequest: createPhiSharedSignalValueSchema("overlay-close-request"),
  pageMeta: createPhiSharedSignalValueSchema("page-meta"),
  pagination: createPhiSharedSignalValueSchema("pagination"),
  runtimeConditionState: createPhiSharedSignalValueSchema("runtime-condition-state"),
  runtimeNavigation: createPhiSharedSignalValueSchema("runtime-navigation"),
  runtimeTheme: createPhiSharedSignalValueSchema("runtime-theme"),
  /** One address of a Site's book chosen among the address tiles: `{ addressId }` (COLLECTIONS.md, "The address renderer"). */
  siteAddressSelection: createPhiSharedSignalValueSchema("site-address-selection"),
  authWorkflowState: createPhiSharedSignalValueSchema("auth-workflow-state"),
  stackMeta: createPhiSharedSignalValueSchema("stack-meta"),
  tableAction: createPhiSharedSignalValueSchema("table-action"),
  tableBindingParams: createPhiSharedSignalValueSchema("table-binding-params"),
  tableColumnOrder: createPhiSharedSignalValueSchema("table-column-order"),
  tableExpansion: createPhiSharedSignalValueSchema("table-expansion"),
  tableFilters: createPhiSharedSignalValueSchema("table-filters"),
  tableQuery: createPhiSharedSignalValueSchema("table-query"),
  tableSelection: createPhiSharedSignalValueSchema("table-selection"),
  tableState: createPhiSharedSignalValueSchema("table-state"),
  tableMutation: createPhiSharedSignalValueSchema("table-mutation"),
  threadSelection: createPhiSharedSignalValueSchema("thread-selection"),
  tourAvailability: createPhiSharedSignalValueSchema("tour-availability"),
  tourProgress: createPhiSharedSignalValueSchema("tour-progress"),
  treeAction: createPhiSharedSignalValueSchema("tree-action"),
  treeBindingParams: createPhiSharedSignalValueSchema("tree-binding-params"),
  timelineBindingParams: createPhiSharedSignalValueSchema("timeline-binding-params"),
  treeState: createPhiSharedSignalValueSchema("tree-state"),
  treeMutation: createPhiSharedSignalValueSchema("tree-mutation"),
  temporalSelection: createPhiSharedSignalValueSchema("temporal-selection"),
} as const satisfies Record<string, PhiSignalValueSchema>;

export type PhiSignalValue =
  | boolean
  | string
  | number
  | string[]
  | number[]
  | PhiRenderableBlockSize
  | Record<string, unknown>
  | null;

export type PhiSignalMeta = {
  label?: string | null;
  checked?: boolean | null;
  sourceLabel?: string | null;
};

function normalizePhiSignalAddressPart(value: string | number) {
  return String(value).trim();
}

export function createPhiSignalAddress(
  family: PhiSignalAddressFamily,
  instanceIdOrKey: string | number,
): PhiSignalAddress {
  const instance = normalizePhiSignalAddressPart(instanceIdOrKey);
  if (family === "cms" && !readPhiCmsInstanceId(instance)) {
    throw new Error(`Invalid Phi CMS signal instance id: ${instance}.`);
  }
  if (family === "region" && !isPhiSignalAddressSegment(instance)) {
    throw new Error(`Invalid Phi Region signal key: ${instance}.`);
  }
  return `${family}:${instance}` as PhiSignalAddress;
}

export function createPhiSignalSubcontrolAddress(
  family: "cms",
  instanceIdOrKey: PhiCmsInstanceId,
  controlKey: string | number,
): PhiSignalAddress {
  const instance = normalizePhiSignalAddressPart(instanceIdOrKey);
  const control = normalizePhiSignalAddressPart(controlKey);
  if (!readPhiCmsInstanceId(instance) || !isPhiSignalAddressSegment(control)) {
    throw new Error(`Invalid Phi CMS subcontrol signal address parts: ${instance}:${control}.`);
  }
  return `${family}:${instance}:${control}` as PhiSignalAddress;
}

export function createPhiControllerSignalAddress(
  pluginKey: string | number,
  controllerKey: string | number,
  instanceKey: string | number,
): PhiControllerSignalAddress {
  const plugin = normalizePhiSignalAddressPart(pluginKey);
  const controller = normalizePhiSignalAddressPart(controllerKey);
  const instance = normalizePhiSignalAddressPart(instanceKey);
  if (
    !isPhiControllerPluginKey(plugin) ||
    !isPhiSignalAddressSegment(controller) ||
    !isPhiSignalAddressSegment(instance)
  ) {
    throw new Error(`Invalid Phi controller signal address parts: ${plugin}/${controller}:${instance}.`);
  }
  return `controller:${plugin}/${controller}:${instance}` as PhiControllerSignalAddress;
}

export function readPhiControllerSignalAddressParts(value: unknown): {
  pluginKey: string;
  controllerKey: string;
  instanceKey: string;
  type: `${string}/${string}`;
} | null {
  const address = readPhiControllerSignalAddress(value);
  if (!address) {
    return null;
  }
  const body = address.slice("controller:".length);
  const instanceSeparatorIndex = body.lastIndexOf(":");
  const namespacedType = body.slice(0, instanceSeparatorIndex);
  const instanceKey = body.slice(instanceSeparatorIndex + 1);
  const controllerSeparatorIndex = namespacedType.lastIndexOf("/");
  const pluginKey = namespacedType.slice(0, controllerSeparatorIndex);
  const controllerKey = namespacedType.slice(controllerSeparatorIndex + 1);
  return {
    pluginKey,
    controllerKey,
    instanceKey,
    type: `${pluginKey}/${controllerKey}`,
  };
}

export type PhiSignal = {
  originId: string;
  scope: PhiSignalScope;
  channel: PhiSignalChannel;
  action: PhiSignalAction;
  value: PhiSignalValue;
  valueType: PhiSignalValueType;
  valueSchema?: PhiSignalValueSchema | null;
  meta?: PhiSignalMeta | null;
  sender?: PhiSignalSender;
  receiver: PhiSignalReceiver;
  correlationId: string;
  timestamp: number;
};

export type PhiSignalFilter = {
  scopes?: readonly PhiSignalScope[];
  channels?: readonly PhiSignalChannel[];
  receiver?: PhiSignalReceiver;
  actions?: readonly PhiSignalAction[];
  valueSchemas?: readonly PhiSignalValueSchema[];
};

/**
 * Where a sender's `json` schema comes from, when the Widget itself cannot know it.
 *
 * A Widget bound to a data provider shows whatever the bound resource holds, so what a selection *is* is
 * the resource's answer and not the Widget's. Naming a schema in the capability freezes one provider's
 * vocabulary into a generic Widget -- which is how `collection-view` came to announce every selection as
 * a media asset, whichever provider was bound, and why a package from another repository could bind its
 * own collection but not its own meaning.
 *
 * `data-source` defers the answer to the bound resource's descriptor. The Builder resolves it before the
 * capability is offered for wiring, so the route that gets written carries a concrete schema and the
 * runtime emits it like any other. Core never has to spell the name out.
 *
 * Only a sender may defer. A receiver has to know what it listens for before anything arrives, and it has
 * no source to ask.
 */
export type PhiSignalValueSchemaOrigin = "data-source";

export type PhiSignalOutputCapability = {
  id: string;
  action: PhiSignalAction;
  valueType: PhiSignalValueType;
  valueSchema?: PhiSignalValueSchema | null;
  valueSchemaFrom?: PhiSignalValueSchemaOrigin | null;
  enumValues?: string[] | null;
  required?: boolean;
  target?: PhiSignalCapabilityTarget | null;
};

export type PhiSignalInputCapability = PhiSignalOutputCapability & {
  channel: PhiSignalChannel;
};

export type PhiSignalCapabilityTarget = "self" | "subcontrol" | "both";

export type PhiSignalRoute = {
  routeKey: string;
  capabilityId: string;
  scope: PhiSignalScope;
  channel: PhiSignalChannel;
  action: PhiSignalAction;
  valueType: PhiSignalValueType;
  valueSchema?: PhiSignalValueSchema | null;
  receiver: PhiSignalReceiver;
  /**
   * Which Form field this route writes, for a route that carries a `form-field` value and only for one.
   *
   * A `form-field` payload is `{ fieldKey, value }`, and the field name is an addressing fact about this
   * wire, not something the sender knows: the sender holds a value -- a chosen conversation, a dragged
   * rectangle -- and a Site decides which Form field it lands in. Written into the sender's code, as the
   * focal rectangle had it, the same Widget can never feed a second Form, and a Site that renames the
   * field has to change a package to follow. So the route names it and the emitting side reads it from
   * there, which is what every other fact on this object already is.
   *
   * Required wherever `valueSchema` is `form-field`, and refused everywhere else: a field name on a route
   * that carries something else would be read by nobody, which is worse than absent.
   */
  fieldKey?: string | null;
};

export type PhiSignalRouteSet = {
  emits?: PhiSignalRoute[] | null;
  listens?: PhiSignalRoute[] | null;
};

export type PhiSignalDragDropPayloadType = string;

export type PhiSignalDropMode = "before" | "after" | "child" | "replace" | "append" | "swap";

/** Where a Table row or Tree node takes a drop: every signal drop mode but a swap. */
export type PhiProviderDropMode = Exclude<PhiSignalDropMode, "swap">;

/** What a Table or Tree provider resource declares it accepts as a drop. */
export type PhiProviderDropTargetCapability = {
  payloadType: `${string}/${string}`;
  modes?: readonly PhiProviderDropMode[];
};

export type PhiSignalDragSourceMeta = {
  key: string;
  types: PhiSignalDragDropPayloadType[];
  title?: string | null;
  description?: string | null;
};

export type PhiSignalDropTargetMeta = {
  key: string;
  accepts: PhiSignalDragDropPayloadType[];
  modes?: PhiSignalDropMode[] | null;
  title?: string | null;
  description?: string | null;
};

export type PhiSignalDragDropPluginMeta = {
  sources?: PhiSignalDragSourceMeta[] | null;
  targets?: PhiSignalDropTargetMeta[] | null;
};

export type PhiSignalPluginMeta = {
  emits?: PhiSignalOutputCapability[] | null;
  listens?: PhiSignalInputCapability[] | null;
  dragDrop?: PhiSignalDragDropPluginMeta | null;
};

export function assertPhiSignalPluginMetaContract(
  runtimeSignals: PhiSignalPluginMeta | null | undefined,
  context = "runtimeSignals",
): void {
  if (!runtimeSignals) {
    return;
  }

  for (const capability of runtimeSignals.emits ?? []) {
    if (Object.prototype.hasOwnProperty.call(capability, "channel")) {
      throw new Error(`${context}: sender output "${capability.id}" must not declare a channel.`);
    }
    if (!isPhiSignalAction(capability.action)) {
      throw new Error(`${context}: sender output "${capability.id}" declares an invalid action.`);
    }
    if (!isPhiSignalValueType(capability.valueType)) {
      throw new Error(`${context}: sender output "${capability.id}" declares an invalid valueType.`);
    }
    if (capability.valueSchemaFrom != null && !isPhiSignalValueSchemaOrigin(capability.valueSchemaFrom)) {
      throw new Error(`${context}: sender output "${capability.id}" declares an invalid valueSchemaFrom.`);
    }
    if (capability.valueSchemaFrom != null && capability.valueType !== "json") {
      throw new Error(`${context}: sender output "${capability.id}" may only defer a valueSchema with valueType "json".`);
    }
    if (capability.valueSchemaFrom != null && capability.valueSchema != null) {
      throw new Error(`${context}: sender output "${capability.id}" declares a valueSchema and where to read one.`);
    }
    if (capability.valueType === "json" && capability.valueSchemaFrom == null &&
      !isPhiSignalValueSchema(capability.valueSchema)) {
      throw new Error(
        `${context}: sender output "${capability.id}" with valueType "json" must declare valueSchema or valueSchemaFrom.`,
      );
    }
    if (capability.target != null && !isPhiSignalCapabilityTarget(capability.target)) {
      throw new Error(`${context}: sender output "${capability.id}" declares an invalid target.`);
    }
  }

  const receiverInputKeys = new Set<string>();
  for (const capability of runtimeSignals.listens ?? []) {
    if (!isPhiSignalChannel(capability.channel)) {
      throw new Error(`${context}: receiver input "${capability.id}" declares an invalid channel.`);
    }
    if (!isPhiSignalAction(capability.action)) {
      throw new Error(`${context}: receiver input "${capability.id}" declares an invalid action.`);
    }
    if (!isPhiSignalValueType(capability.valueType)) {
      throw new Error(`${context}: receiver input "${capability.id}" declares an invalid valueType.`);
    }
    if (capability.valueSchemaFrom != null) {
      throw new Error(
        `${context}: receiver input "${capability.id}" must not defer its valueSchema -- a receiver has no data source to read one from.`,
      );
    }
    if (capability.valueType === "json" && !isPhiSignalValueSchema(capability.valueSchema)) {
      throw new Error(`${context}: receiver input "${capability.id}" with valueType "json" must declare valueSchema.`);
    }
    if (capability.target != null && !isPhiSignalCapabilityTarget(capability.target)) {
      throw new Error(`${context}: receiver input "${capability.id}" declares an invalid target.`);
    }

    const key = [
      capability.channel.trim(),
      capability.action,
      capability.valueType,
      capability.valueSchema ?? "",
    ].join("\u0000");
    if (receiverInputKeys.has(key)) {
      throw new Error(
        `${context}: duplicate receiver input signature "${capability.channel}/${capability.action}:${capability.valueType}".`,
      );
    }
    receiverInputKeys.add(key);
  }
}

export function isPhiSignalValueSchemaOrigin(value: unknown): value is PhiSignalValueSchemaOrigin {
  return value === "data-source";
}

export function isPhiSignalCapabilityTarget(value: unknown): value is PhiSignalCapabilityTarget {
  return value === "self" || value === "subcontrol" || value === "both";
}


export function isPhiSignalChannel(value: unknown): value is PhiSignalChannel {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * A value schema is named by the module that defines it, so loading that module is what brings the
 * shape into a Site. Third-party packages use the same grammar; nothing here privileges first-party
 * names.
 */
export function isPhiSignalValueSchema(value: unknown): value is PhiSignalValueSchema {
  return typeof value === "string"
    && isPhiModuleScopedKey(PHI_SIGNAL_VALUE_SCHEMA_NAMESPACE, value.trim());
}

export function readPhiSignalValueSchema(value: unknown): PhiSignalValueSchema | null {
  return isPhiSignalValueSchema(value) ? (value.trim() as PhiSignalValueSchema) : null;
}

function readPhiSignalRoute(value: unknown): PhiSignalRoute | null {
  if (!isPhiRecord(value)) {
    return null;
  }
  const routeKey = typeof value.routeKey === "string" && value.routeKey.trim() ? value.routeKey.trim() : null;
  const capabilityId = typeof value.capabilityId === "string" && value.capabilityId.trim()
    ? value.capabilityId.trim()
    : null;
  if (!routeKey || !capabilityId) {
    return null;
  }

  if (!isPhiSignalScope(value.scope) ||
    !isPhiSignalChannel(value.channel) ||
    !isPhiSignalAction(value.action) ||
    !isPhiSignalValueType(value.valueType)
  ) {
    return null;
  }

  const valueType = value.valueType;
  const valueSchema = valueType === "json" ? readPhiSignalValueSchema(value.valueSchema) : null;
  if (valueType === "json" && !valueSchema) {
    return null;
  }
  if (!isPhiSignalReceiver(value.receiver)) {
    return null;
  }

  /*
   * The field a `form-field` route writes, and nothing else may carry one.
   *
   * A route that promises a `form-field` value without naming a field cannot be delivered -- the Form
   * would be told to write a field called `undefined` -- so it is refused here rather than dropped
   * quietly, which is how every other incomplete route is treated in this parser.
   */
  const fieldKey = typeof value.fieldKey === "string" && value.fieldKey.trim() ? value.fieldKey.trim() : null;
  const wantsFieldKey = valueSchema === PHI_SIGNAL_VALUE_SCHEMAS.formField;
  if (wantsFieldKey ? !fieldKey : fieldKey != null) {
    return null;
  }

  return {
    routeKey,
    capabilityId,
    scope: value.scope,
    channel: value.channel.trim(),
    action: value.action,
    valueType,
    valueSchema,
    receiver: value.receiver,
    ...(fieldKey ? { fieldKey } : {}),
  };
}

function readPhiSignalRouteList(value: unknown): PhiSignalRoute[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const routes = value.map(readPhiSignalRoute);
  if (routes.some((route) => route == null)) {
    return null;
  }

  return routes.length > 0 ? routes as PhiSignalRoute[] : null;
}

export function readPhiSignalRouteSet(value: unknown): PhiSignalRouteSet | null {
  if (!isPhiRecord(value)) {
    return null;
  }

  const emits = readPhiSignalRouteList(value.emits);
  const listens = readPhiSignalRouteList(value.listens);
  if (
    (value.emits != null && (!Array.isArray(value.emits) || (value.emits.length > 0 && !emits))) ||
    (value.listens != null && (!Array.isArray(value.listens) || (value.listens.length > 0 && !listens)))
  ) {
    return null;
  }
  const routeKeys = [...(emits ?? []), ...(listens ?? [])].map((route) => route.routeKey);
  if (new Set(routeKeys).size !== routeKeys.length) {
    return null;
  }
  return emits || listens ? { emits, listens } : null;
}

/**
 * What this route actually carries, once the route has had its say about the payload.
 *
 * A sender holds a value and nothing more. Where the route names a Form field, the value is wrapped into
 * the `form-field` shape the Core Form controller reads (`{ fieldKey, value }`), so the same Widget can
 * feed a different field on the next page without a line of its code changing. Every emitter goes through
 * here, because a second place that wraps would be a second answer to the same question.
 */
export function resolvePhiSignalRouteValue(
  route: PhiSignalRoute,
  value: PhiSignalValue,
): PhiSignalValue {
  if (route.valueType === "none") {
    return null;
  }
  return route.fieldKey ? { fieldKey: route.fieldKey, value } : value;
}

export function findPhiSignalRoutesByCapabilityId(
  routes: readonly PhiSignalRoute[] | null | undefined,
  capabilityId: string,
): PhiSignalRoute[] {
  return routes?.filter((route) => route.capabilityId === capabilityId) ?? [];
}

export function createPhiSignalRouteKey(): string {
  if (typeof globalThis.crypto?.randomUUID !== "function") {
    throw new Error("Phi signal route keys require crypto.randomUUID().");
  }
  return globalThis.crypto.randomUUID();
}

export type PhiRenderableBlockSignalPayload =
  | PhiRenderableBlockVisibility
  | boolean
  | string
  | number
  | PhiRenderableBlockSize
  | PhiCmsGridLayoutSlotPlacementConfig[]
  | Record<string, unknown>
  | null;
