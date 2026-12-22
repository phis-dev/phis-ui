import { isPhiProviderId } from "@phis/contracts/access";
import { PHI_SHARED_PACKAGE_NAME } from "../../constants/package";
import { createPhiRuntimeModuleId, isPhiModuleScopedIdentifier, readPhiRuntimeModulePackageName } from "../../constants/module-identity";
import type {
  PhiCmsConfigField,
  PhiCmsPreviewWidgetPlugin,
  PhiCmsRuntimeWidgetPlugin,
  PhiCmsWidgetPluginDefinition,
  PhiRuntimeControllerDefinition,
  PhiRuntimeModule,
  PhiRuntimeModuleCatalog,
  PhiRuntimeModuleCatalogEntry,
  PhiRuntimeModuleControllerDescriptor,
  PhiRuntimeModuleDataProviderDescriptor,
  PhiRuntimeModuleDefinition,
  PhiRuntimeModuleId,
  PhiRuntimeModuleLayoutDefinition,
  PhiRuntimeModuleRenderPolicies,
  PhiRuntimeModuleWidgetDefinition,
} from "../../types/cms-plugins";
import type { PhiRuntimeDataProviderKey } from "../../types/runtime-data-provider";
import { PHI_RECORD_FIELD_KINDS } from "../../constants/record-field-kinds";
import type { PhiRecordDeclaration } from "../../types/record-provider";
import { isPhiCalendarAdapterKey, type PhiCalendarAdapterKey } from "../../types/calendar";
import { isPhiPaymentCheckoutAdapterKey } from "../../types/payments";
import type { PhiMediaSourceKey } from "../../types/media-source";
import {
  collectPhiVideoProviderDescriptorErrors,
  isPhiVideoProviderKey,
  type PhiVideoProviderKey,
} from "../../types/video";
import type { PhiFormProviderKey } from "../../types/form-descriptor";
import { isPhiFormId, readPhiFormPackageName } from "../../types/form-id";
import type { PhiCmsAreaDefinition } from "../../types/cms-module-descriptors";
import { isPhiCmsAreaKey } from "../../constants/cms-areas";
import { PHI_MODULE_MARKER, isPhiRuntimeModuleId } from "../../constants/module-identity";
import { isPhiCmsPluginCategory } from "../../constants/cms-plugin-categories";
import { assertPhiSignalPluginMetaContract, isPhiSignalValueSchema } from "../../types/signals";
import { isPhiNamespacedRuntimeKey } from "../../types/runtime-data-provider";
import { collectPhiModuleIconErrors } from "../../helpers/module-icons";
import { findPhiBlockBaseKeyCollisions } from "../../helpers/config-field-keys";
import { PHI_RENDERABLE_BLOCK_PLUGIN_FIELDS } from "../../helpers/renderable-block-plugin-fields";
import { PHI_WIDGET_DIMENSION_PLUGIN_FIELDS } from "../../helpers/widget-dimension-plugin-fields";

/** The envelope-named fields the house offers on purpose; a definition may list these and no others by those names. */
const PHI_SHARED_BLOCK_BASE_FIELDS = [...PHI_RENDERABLE_BLOCK_PLUGIN_FIELDS, ...PHI_WIDGET_DIMENSION_PLUGIN_FIELDS];
import {
  isPhiViewerAccessPolicyProviderOwned,
  type PhiRoleProviderId,
  type PhiViewerAccessPolicy,
} from "../../types/access";
import {
  isPhiOwnedRuntimeModuleId,
  isPhiRuntimeModuleSourceLocale,
  resolvePhiRuntimeModuleSourceLocale,
} from "../../types/runtime-module-locale";
import { readPhiFormHandlerPathError } from "../../gateway/form-handler-request";

/*
 * The Modules named here are named by id, as data. Importing their `ids.ts` bound every file that
 * reads this one -- the Foundation among them -- to the Module folders at compile time (MODULES.md,
 * "The dependency rule").
 */
const firstPartyModuleId = (moduleKey: string) =>
  createPhiRuntimeModuleId(PHI_SHARED_PACKAGE_NAME, moduleKey);
const PHI_AUTH_RUNTIME_MODULE_ID = firstPartyModuleId("auth");

export type {
  PhiCmsPreviewWidgetPlugin,
  PhiCmsRuntimeWidgetPlugin,
  PhiAuthoringRenderPolicy,
  PhiPreviewRenderPolicy,
  PhiResolvedRuntimeModuleSet,
  PhiResolvedRuntimeRenderRegistry,
  PhiRuntimeModule,
  PhiRuntimeModuleCatalog,
  PhiRuntimeModuleCatalogEntry,
  PhiRuntimeModuleControllerMountPolicy,
  PhiRuntimeModuleAuthoringClientProps,
  PhiRuntimeModuleControllerClientProps,
  PhiRuntimeModuleControllerDescriptor,
  PhiRuntimeModuleDefinition,
  PhiRuntimeModuleId,
  PhiRuntimeModuleLoader,
  PhiRuntimeModuleDataProviderClientDefinition,
  PhiRuntimeModuleDataProviderDescriptor,
  PhiRuntimeModuleDataProviderClientProps,
  PhiRuntimeModuleFormDefinition,
  PhiRuntimeModuleLayoutDefinition,
  PhiRuntimeModuleRenderPolicies,
  PhiRuntimeModuleWidgetDefinition,
  PhiRuntimeModuleUiProvider,
  PhiRuntimeRenderPolicy,
} from "../../types/cms-plugins";
export type {
  PhiCmsAreaShellPresetDescriptor,
  PhiCmsRoutePresetDescriptor,
  PhiCmsThemePresetDescriptor,
} from "../../types/cms-module-descriptors";

export function buildPhiRuntimeModuleDataProviderDescriptor(
  definition: PhiRuntimeModuleDataProviderDescriptor,
) {
  return {
    key: definition.key,
    ownerModuleId: definition.ownerModuleId,
    kind: definition.kind,
    executionMode: definition.executionMode,
    authoringMode: definition.authoringMode,
    title: definition.title,
    description: definition.description,
    settingsFields: definition.settingsFields,
    resources: definition.resources,
  };
}

export function buildPhiRuntimeModuleWidgetType(
  entry: Pick<PhiRuntimeModuleWidgetDefinition, "definition">,
) {
  return `${entry.definition.pluginKey}/${entry.definition.typeKey}`;
}

export function buildPhiRuntimeModuleLayoutType(
  entry: Pick<PhiRuntimeModuleLayoutDefinition, "definition">,
) {
  return `${entry.definition.pluginKey}/${entry.definition.typeKey}`;
}

export function buildPhiRuntimeModuleControllerDescriptor(
  definition: PhiRuntimeControllerDefinition<unknown, unknown>,
): PhiRuntimeModuleControllerDescriptor {
  return {
    pluginKey: definition.pluginKey,
    key: definition.key,
    title: definition.title,
    description: definition.description,
    icon: definition.icon,
    iconFamily: definition.iconFamily,
    flags: definition.flags,
    allowedMountScopes: definition.allowedMountScopes,
    runtimeSignals: definition.runtimeSignals,
  };
}

function assertPhiTableProviderResources(
  moduleId: PhiRuntimeModuleId,
  provider: PhiRuntimeModuleDataProviderDescriptor,
) {
  if (provider.kind !== "table") return;
  if (!provider.resources?.length) {
    throw new Error(`${moduleId}: Table provider "${provider.key}" must declare at least one resource.`);
  }
  const resourceKeys = new Set<string>();
  for (const resource of provider.resources) {
    if (!resource.resourceKey.trim() || resourceKeys.has(resource.resourceKey)) {
      throw new Error(`${moduleId}: Table provider "${provider.key}" has an empty or duplicate resource key.`);
    }
    resourceKeys.add(resource.resourceKey);
    if (!resource.title.trim() || !resource.rowIdentityPath.trim()) {
      throw new Error(`${moduleId}: Table resource "${resource.resourceKey}" needs title and row identity path.`);
    }
    const fieldKeys = new Set<string>();
    if (resource.fields.length === 0) {
      throw new Error(`${moduleId}: Table resource "${resource.resourceKey}" needs a field schema.`);
    }
    for (const field of resource.fields) {
      if (!field.key.trim() || !field.title.trim() || fieldKeys.has(field.key)) {
        throw new Error(`${moduleId}: Table resource "${resource.resourceKey}" has an invalid field schema.`);
      }
      fieldKeys.add(field.key);
      if ((field.type === "enum" || field.type === "enum[]") &&
        ((field.options?.length ?? 0) === 0) === !field.optionsProvider) {
        throw new Error(
          `${moduleId}: Table field "${resource.resourceKey}/${field.key}" must declare exactly one option source.`,
        );
      }
      if (field.type !== "enum" && field.type !== "enum[]" && (field.options || field.optionsProvider)) {
        throw new Error(`${moduleId}: non-enum Table field "${resource.resourceKey}/${field.key}" must not declare options.`);
      }
      if (field.rowOptionsPath !== undefined && (field.type !== "string" || !field.rowOptionsPath.trim() ||
        field.rowOptionsPath === field.key)) {
        throw new Error(
          `${moduleId}: Table field "${resource.resourceKey}/${field.key}" may take row options only as a string field.`,
        );
      }
      if (field.constraints) {
        const expectsNumericBounds = field.type === "number";
        if ((field.type !== "number" && field.type !== "date" && field.type !== "datetime") ||
          (field.constraints.min !== undefined && typeof field.constraints.min !== (expectsNumericBounds ? "number" : "string")) ||
          (field.constraints.max !== undefined && typeof field.constraints.max !== (expectsNumericBounds ? "number" : "string")) ||
          ((field.constraints.step !== undefined || field.constraints.precision !== undefined) && field.type !== "number") ||
          (field.constraints.step !== undefined && (!Number.isFinite(field.constraints.step) || field.constraints.step <= 0)) ||
          (field.constraints.precision !== undefined &&
            (!Number.isInteger(field.constraints.precision) || field.constraints.precision < 0))) {
          throw new Error(`${moduleId}: Table field "${resource.resourceKey}/${field.key}" has invalid constraints.`);
        }
      }
      if (field.options?.length) {
        const optionIdentities = new Set(field.options.map((option) => `${typeof option.value}:${String(option.value)}`));
        const optionTypes = new Set(field.options.map((option) => typeof option.value));
        if (optionIdentities.size !== field.options.length || optionTypes.size !== 1 ||
          [...optionTypes].some((type) => type !== "string" && type !== "number")) {
          throw new Error(`${moduleId}: Table field "${resource.resourceKey}/${field.key}" has invalid options.`);
        }
      }
      if (field.editor?.fieldProviderKey && !isPhiNamespacedRuntimeKey(field.editor.fieldProviderKey)) {
        throw new Error(`${moduleId}: Table field "${resource.resourceKey}/${field.key}" has an invalid editor key.`);
      }
    }
    for (const field of resource.fields) {
      const optionsField = field.rowOptionsPath
        ? resource.fields.find((candidate) => candidate.key === field.rowOptionsPath)
        : null;
      if (field.rowOptionsPath && optionsField?.type !== "json") {
        throw new Error(
          `${moduleId}: Table field "${resource.resourceKey}/${field.key}" row options must name a declared json field.`,
        );
      }
    }
    if (!fieldKeys.has(resource.rowIdentityPath)) {
      throw new Error(
        `${moduleId}: Table resource "${resource.resourceKey}" row identity is missing from its field schema.`,
      );
    }
    const summaryFieldKeys = new Set<string>();
    for (const field of resource.summaryFields ?? []) {
      if (!field.key.trim() || !field.title.trim() || summaryFieldKeys.has(field.key)) {
        throw new Error(`${moduleId}: Table resource "${resource.resourceKey}" has an invalid summary field schema.`);
      }
      summaryFieldKeys.add(field.key);
    }
    if (resource.hierarchy && !fieldKeys.has(resource.hierarchy.parentRowIdentityPath)) {
      throw new Error(
        `${moduleId}: Table resource "${resource.resourceKey}" parent identity is missing from its field schema.`,
      );
    }
    if (resource.rowOrdering === "tree" && !resource.hierarchy) {
      throw new Error(`${moduleId}: tree row ordering requires a declared hierarchy.`);
    }
    for (const capability of [...(resource.dragSources ?? []), ...(resource.dropTargets ?? [])]) {
      if (!isPhiNamespacedRuntimeKey(capability.payloadType) ||
        capability.modes?.some((mode) => !["before", "after", "child", "replace", "append"].includes(mode))) {
        throw new Error(`${moduleId}: Table resource "${resource.resourceKey}" has an invalid DnD capability.`);
      }
    }
    const filterFields = resource.query.filterFields ?? [];
    if (new Set(filterFields).size !== filterFields.length || filterFields.some((key) => !key.trim())) {
      throw new Error(
        `${moduleId}: Table resource "${resource.resourceKey}" has invalid or duplicate filter fields.`,
      );
    }
    const facets = resource.query.facets ?? [];
    if (new Set(facets).size !== facets.length || facets.some((key) => !key.trim())) {
      throw new Error(`${moduleId}: Table resource "${resource.resourceKey}" has invalid or duplicate facets.`);
    }
    const actionKeys = new Set<string>();
    for (const action of resource.actions ?? []) {
      if (!action.key.trim() || !action.title.trim() || actionKeys.has(action.key)) {
        throw new Error(`${moduleId}: Table resource "${resource.resourceKey}" has an invalid action schema.`);
      }
      actionKeys.add(action.key);
      if (action.intent === "destructive" && action.confirmation !== "required" && action.undoable !== true) {
        throw new Error(`${moduleId}: destructive Table action "${resource.resourceKey}/${action.key}" must require confirmation or be undoable.`);
      }
    }
    const bindingFieldKeys = new Set<string>();
    for (const bindingField of resource.bindingFields ?? []) {
      if (!bindingField.key.trim() || !bindingField.title.trim() || bindingFieldKeys.has(bindingField.key)) {
        throw new Error(`${moduleId}: Table resource "${resource.resourceKey}" has an invalid binding field schema.`);
      }
      bindingFieldKeys.add(bindingField.key);
      if (bindingField.type === "enum" &&
        ((bindingField.options?.length ?? 0) === 0) === !bindingField.optionsProvider) {
        throw new Error(`${moduleId}: Table binding field "${resource.resourceKey}/${bindingField.key}" must declare exactly one option source.`);
      }
      if (bindingField.type === "string" && (bindingField.options || bindingField.optionsProvider)) {
        throw new Error(`${moduleId}: string Table binding field "${resource.resourceKey}/${bindingField.key}" must not declare options.`);
      }
      if (bindingField.defaultValue !== undefined &&
        typeof bindingField.defaultValue !== "string" && typeof bindingField.defaultValue !== "number") {
        throw new Error(`${moduleId}: Table binding field "${resource.resourceKey}/${bindingField.key}" has an invalid default value.`);
      }
      if (bindingField.create) {
        const createAction = resource.actions?.find((action) => action.key === bindingField.create?.actionKey);
        if (!createAction || createAction.scope !== "resource" || createAction.valueType !== "string") {
          throw new Error(`${moduleId}: Table binding field "${resource.resourceKey}/${bindingField.key}" has an invalid create action.`);
        }
      }
    }
  }
}

function assertPhiTreeProviderResources(
  moduleId: PhiRuntimeModuleId,
  provider: PhiRuntimeModuleDataProviderDescriptor,
) {
  if (provider.kind !== "tree") return;
  if (!provider.resources.length) {
    throw new Error(`${moduleId}: Tree provider "${provider.key}" must declare at least one resource.`);
  }
  const resourceKeys = new Set<string>();
  for (const resource of provider.resources) {
    if (!resource.resourceKey.trim() || resourceKeys.has(resource.resourceKey)) {
      throw new Error(`${moduleId}: Tree provider "${provider.key}" has an empty or duplicate resource key.`);
    }
    resourceKeys.add(resource.resourceKey);
    if (!resource.title.trim() || !resource.nodeIdentityPath.trim() ||
      !resource.parentNodeIdentityPath.trim() || !resource.titleFieldKey.trim()) {
      throw new Error(`${moduleId}: Tree resource "${resource.resourceKey}" has incomplete identity or title paths.`);
    }
    if (!resource.fields.length) {
      throw new Error(`${moduleId}: Tree resource "${resource.resourceKey}" needs a field schema.`);
    }
    const fieldKeys = new Set<string>();
    for (const field of resource.fields) {
      if (!field.key.trim() || !field.title.trim() || fieldKeys.has(field.key)) {
        throw new Error(`${moduleId}: Tree resource "${resource.resourceKey}" has an invalid field schema.`);
      }
      fieldKeys.add(field.key);
      if (field.rowOptionsPath !== undefined && (field.type !== "string" || !field.rowOptionsPath.trim() ||
        field.rowOptionsPath === field.key)) {
        throw new Error(
          `${moduleId}: Tree field "${resource.resourceKey}/${field.key}" may take row options only as a string field.`,
        );
      }
      if ((field.type === "enum" || field.type === "enum[]") &&
        ((field.options?.length ?? 0) === 0) === !field.optionsProvider) {
        throw new Error(`${moduleId}: Tree field "${resource.resourceKey}/${field.key}" must declare exactly one option source.`);
      }
      if (field.type !== "enum" && field.type !== "enum[]" && (field.options || field.optionsProvider)) {
        throw new Error(`${moduleId}: non-enum Tree field "${resource.resourceKey}/${field.key}" must not declare options.`);
      }
    }
    for (const field of resource.fields) {
      const optionsField = field.rowOptionsPath
        ? resource.fields.find((candidate) => candidate.key === field.rowOptionsPath)
        : null;
      if (field.rowOptionsPath && optionsField?.type !== "json") {
        throw new Error(
          `${moduleId}: Tree field "${resource.resourceKey}/${field.key}" row options must name a declared json field.`,
        );
      }
    }
    for (const path of [
      resource.nodeIdentityPath,
      resource.parentNodeIdentityPath,
      resource.titleFieldKey,
      resource.descriptionFieldKey,
      resource.iconFieldKey,
    ].filter((value): value is string => Boolean(value))) {
      if (!fieldKeys.has(path)) {
        throw new Error(`${moduleId}: Tree resource "${resource.resourceKey}" references undeclared field "${path}".`);
      }
    }
    for (const capability of resource.dragSources ?? []) {
      if (!isPhiNamespacedRuntimeKey(capability.payloadType) || !fieldKeys.has(capability.sourceObjectIdentityPath)) {
        throw new Error(`${moduleId}: Tree resource "${resource.resourceKey}" has an invalid drag source.`);
      }
    }
    for (const capability of resource.dropTargets ?? []) {
      if (!isPhiNamespacedRuntimeKey(capability.payloadType) ||
        capability.modes?.some((mode) => !["before", "after", "child", "replace", "append"].includes(mode))) {
        throw new Error(`${moduleId}: Tree resource "${resource.resourceKey}" has an invalid drop target.`);
      }
    }
    const bindingFieldKeys = new Set<string>();
    for (const bindingField of resource.bindingFields ?? []) {
      if (!bindingField.key.trim() || !bindingField.title.trim() || bindingFieldKeys.has(bindingField.key)) {
        throw new Error(`${moduleId}: Tree resource "${resource.resourceKey}" has an invalid binding field schema.`);
      }
      bindingFieldKeys.add(bindingField.key);
      if (bindingField.type === "enum" &&
        ((bindingField.options?.length ?? 0) === 0) === !bindingField.optionsProvider) {
        throw new Error(`${moduleId}: Tree binding field "${resource.resourceKey}/${bindingField.key}" must declare exactly one option source.`);
      }
    }
    const actionKeys = new Set<string>();
    for (const action of resource.actions ?? []) {
      if (!action.key.trim() || !action.title.trim() || actionKeys.has(action.key)) {
        throw new Error(`${moduleId}: Tree resource "${resource.resourceKey}" has an invalid action schema.`);
      }
      actionKeys.add(action.key);
      if (action.intent === "destructive" && action.confirmation !== "required" && action.undoable !== true) {
        throw new Error(`${moduleId}: destructive Tree action "${resource.resourceKey}/${action.key}" must require confirmation or be undoable.`);
      }
    }
  }
}

function assertPhiCollectionProviderResources(
  moduleId: PhiRuntimeModuleId,
  provider: PhiRuntimeModuleDataProviderDescriptor,
) {
  if (provider.kind !== "collection") return;
  if (!provider.resources.length) {
    throw new Error(`${moduleId}: Collection provider "${provider.key}" must declare at least one resource.`);
  }
  const resourceKeys = new Set<string>();
  let defaultCount = 0;
  for (const resource of provider.resources) {
    if (!resource.resourceKey.trim() || resourceKeys.has(resource.resourceKey)) {
      throw new Error(`${moduleId}: Collection provider "${provider.key}" has an invalid resource key.`);
    }
    resourceKeys.add(resource.resourceKey);
    if (!resource.title.trim() || !resource.itemIdentityPath.trim() || !isPhiNamespacedRuntimeKey(resource.itemRendererKey)) {
      throw new Error(`${moduleId}: Collection resource "${resource.resourceKey}" has invalid identity or renderer metadata.`);
    }
    // A resource that announces a selection says under which name, because the Widget showing it will
    // not: `collection-view` defers that to whatever is bound to it.
    if (resource.selectionValueSchema != null && !isPhiSignalValueSchema(resource.selectionValueSchema)) {
      throw new Error(`${moduleId}: Collection resource "${resource.resourceKey}" declares an invalid selection schema.`);
    }
    if (resource.defaultForWidget) defaultCount += 1;
    const filterKeys = (resource.query.filterFields ?? []).map((field) => field.key);
    if (new Set(filterKeys).size !== filterKeys.length || resource.query.filterFields?.some((field) =>
      !field.key.trim() || !field.title.trim())) {
      throw new Error(`${moduleId}: Collection resource "${resource.resourceKey}" has invalid filters.`);
    }
    const panelKeys = new Set((resource.panels ?? []).map((panel) => panel.key));
    if (panelKeys.size !== (resource.panels?.length ?? 0) || resource.panels?.some((panel) =>
      !panel.key.trim() || !panel.title.trim())) {
      throw new Error(`${moduleId}: Collection resource "${resource.resourceKey}" has invalid panels.`);
    }
    const actionKeys = new Set<string>();
    for (const action of resource.actions ?? []) {
      if (!action.key.trim() || !action.title.trim() || actionKeys.has(action.key) ||
        (action.panelKey && !panelKeys.has(action.panelKey))) {
        throw new Error(`${moduleId}: Collection resource "${resource.resourceKey}" has an invalid action.`);
      }
      actionKeys.add(action.key);
    }
  }
  if (defaultCount > 1) {
    throw new Error(`${moduleId}: Collection provider "${provider.key}" declares several default resources.`);
  }
}

function assertPhiDataProviderResources(
  moduleId: PhiRuntimeModuleId,
  provider: PhiRuntimeModuleDataProviderDescriptor,
) {
  if (provider.kind !== "table" && provider.kind !== "tree" && provider.kind !== "collection" &&
    (provider as unknown as Record<string, unknown>).resources !== undefined) {
    throw new Error(`${moduleId}: provider "${provider.key}" of kind "${provider.kind}" must not declare resources.`);
  }
  assertPhiTableProviderResources(moduleId, provider);
  assertPhiTreeProviderResources(moduleId, provider);
  assertPhiCollectionProviderResources(moduleId, provider);
}

/**
 * A renderer offer is checked here and nowhere else.
 *
 * What it claims to render belongs to another Module, so there is nothing to cross-check it against:
 * the Module owning those items may not even be installed. What can be checked is that both keys are
 * namespaced and that the Module does not offer the same renderer twice.
 */
function assertPhiCollectionItemRenderers(definition: PhiRuntimeModuleDefinition) {
  const keys = new Set<string>();
  for (const renderer of definition.collectionItemRenderers ?? []) {
    if (!isPhiNamespacedRuntimeKey(renderer.key) || !isPhiNamespacedRuntimeKey(renderer.rendersItemsOf)) {
      throw new Error(`${definition.moduleId}: item renderer "${renderer.key}" has an invalid key.`);
    }
    if (!renderer.title.trim()) {
      throw new Error(`${definition.moduleId}: item renderer "${renderer.key}" has no title.`);
    }
    if (keys.has(renderer.key)) {
      throw new Error(`${definition.moduleId}: duplicate item renderer "${renderer.key}".`);
    }
    keys.add(renderer.key);
  }
}

function assertPhiRuntimeModuleMetadata(definition: PhiRuntimeModuleDefinition) {
  for (const [key, value] of [
    ["title", definition.title],
    ["description", definition.description],
  ] as const) {
    if (!value.trim()) {
      throw new Error(`${definition.moduleId}: ${key} must be a non-empty string.`);
    }
  }
  if (!definition.icon?.trim() && !definition.iconFamily?.trim()) {
    throw new Error(`${definition.moduleId}: icon or iconFamily must be a non-empty string.`);
  }
  if (definition.sourceLocale != null && !isPhiRuntimeModuleSourceLocale(definition.sourceLocale)) {
    throw new Error(`${definition.moduleId}: sourceLocale must be a valid canonical locale.`);
  }
  const sourceLocale = resolvePhiRuntimeModuleSourceLocale(definition);
  if (isPhiOwnedRuntimeModuleId(definition.moduleId) && sourceLocale !== "en") {
    throw new Error(`${definition.moduleId}: Phi-owned Modules must use English canonical copy.`);
  }
  assertPhiCollectionItemRenderers(definition);
  /*
   * `definePhiModuleIcons` refuses the same where a package writes its icons; a definition that was not
   * written through it is refused here, before a name it holds twice can resolve to either drawing.
   */
  const iconErrors = collectPhiModuleIconErrors(definition.icons ?? []);
  if (iconErrors.length > 0) {
    throw new Error(`${definition.moduleId}: ${iconErrors.join(" ")}`);
  }
  if (definition.authUiProvider) {
    if (!isPhiNamespacedRuntimeKey(definition.authUiProvider.providerKey)) {
      throw new Error(`${definition.moduleId}: Auth UI provider key must be namespaced.`);
    }
    if (
      !hasPhiRuntimeModuleController(definition) ||
      definition.authUiProvider.controllerType !== definition.controllerType
    ) {
      throw new Error(`${definition.moduleId}: Auth UI provider must reference its module controller.`);
    }
    for (const area of Object.keys(definition.authUiProvider.loginOverlayByArea ?? {})) {
      if (
        !isPhiCmsAreaKey(area) ||
        !definition.authUiProvider.capabilitiesByArea[area]?.includes("primary-login")
      ) {
        throw new Error(
          `${definition.moduleId}: Auth UI provider names a login Overlay for "${area}", which offers no primary-login.`,
        );
      }
    }
    const capabilityEntries = Object.entries(definition.authUiProvider.capabilitiesByArea);
    if (capabilityEntries.length === 0) {
      throw new Error(`${definition.moduleId}: Auth UI provider requires an Area capability projection.`);
    }
    for (const [area, capabilities] of capabilityEntries) {
      if (
        !isPhiCmsAreaKey(area) ||
        !definition.eligibleAreas.includes(area) ||
        !capabilities ||
        capabilities.length === 0 ||
        new Set(capabilities).size !== capabilities.length
      ) {
        throw new Error(
          `${definition.moduleId}: Auth UI provider capabilities must be non-empty, unique, and eligible per Area.`,
        );
      }
    }
  }
}

type PhiRuntimeModuleDefinitionWithController = PhiRuntimeModuleDefinition & Required<Pick<
  PhiRuntimeModuleDefinition,
  "controllerType" | "controller" | "controllerMountPolicy"
>>;

export function hasPhiRuntimeModuleController<TDefinition extends PhiRuntimeModuleDefinition>(
  definition: TDefinition,
): definition is TDefinition & PhiRuntimeModuleDefinitionWithController {
  const fields = [
    definition.controllerType,
    definition.controller,
    definition.controllerMountPolicy,
  ];
  const presentCount = fields.filter((field) => field != null).length;
  if (presentCount !== 0 && presentCount !== fields.length) {
    throw new Error(
      `${definition.moduleId}: controllerType, controller, and controllerMountPolicy must be declared together.`,
    );
  }
  return presentCount === fields.length;
}

function assertPhiRuntimeModuleServerBinding(
  definition: PhiRuntimeModuleDefinition,
) {
  const { providerId, requiredCapabilities } = definition.serverBinding;
  if (!isPhiProviderId(providerId)) {
    throw new Error(`${definition.moduleId}: invalid server provider id "${providerId}".`);
  }
  if (
    new Set(requiredCapabilities).size !== requiredCapabilities.length ||
    requiredCapabilities.some((capability) => !/^@[^/]+\/[^:]+:v[1-9]\d*$/.test(capability))
  ) {
    throw new Error(
      `${definition.moduleId}: required server capabilities must be unique versioned namespaced ids.`,
    );
  }
}

function assertPhiRuntimeModuleRenderPolicies(
  moduleId: PhiRuntimeModuleId,
  type: string,
  policies: PhiRuntimeModuleWidgetDefinition["renderPolicies"],
  kind: "widget" | "layout",
) {
  if (!policies || typeof policies !== "object") {
    throw new Error(`${moduleId}: artifact "${type}" has no render policies.`);
  }
  if (policies.runtime !== "custom") {
    throw new Error(`${moduleId}: artifact "${type}" declares an invalid Runtime render policy.`);
  }
  if (!["custom", "runtimeReadOnly", "visualPlaceholder"].includes(policies.preview)) {
    throw new Error(`${moduleId}: artifact "${type}" declares an invalid Preview render policy.`);
  }
  // The house placeholder stands in for a Widget; a Layout holds Regions and has no such stand-in.
  if (kind === "layout" && policies.preview === "visualPlaceholder") {
    throw new Error(`${moduleId}: layout "${type}" declares the Widget-only Preview policy "visualPlaceholder".`);
  }
  if (!["custom", "usePreview"].includes(policies.authoring)) {
    throw new Error(`${moduleId}: artifact "${type}" declares an invalid Authoring render policy.`);
  }
}

function assertOwnedAccessPolicy(
  moduleId: PhiRuntimeModuleId,
  ownerProviderId: PhiRoleProviderId,
  policy: PhiViewerAccessPolicy | null | undefined,
  subject: string,
) {
  if (policy && !isPhiViewerAccessPolicyProviderOwned(policy, ownerProviderId)) {
    throw new Error(
      `${moduleId}: ${subject} references role provider "${policy.access === "roles" ? policy.providerId : ""}" ` +
      `instead of Core or its bound provider "${ownerProviderId}".`,
    );
  }
}

function assertNavigationItemAccessPolicies(
  moduleId: PhiRuntimeModuleId,
  ownerProviderId: PhiRoleProviderId,
  items: readonly {
    itemKey: string;
    accessPolicy?: PhiViewerAccessPolicy;
    children?: readonly {
      itemKey: string;
      accessPolicy?: PhiViewerAccessPolicy;
      children?: readonly unknown[];
    }[];
  }[],
) {
  for (const item of items) {
    assertOwnedAccessPolicy(
      moduleId,
      ownerProviderId,
      item.accessPolicy,
      `navigation item "${item.itemKey}"`,
    );
    if (item.children?.length) {
      assertNavigationItemAccessPolicies(
        moduleId,
        ownerProviderId,
        item.children as Parameters<typeof assertNavigationItemAccessPolicies>[2],
      );
    }
  }
}

/**
 * What `activation: "always"` may be declared with (`PhiRuntimeModuleDefinition.activation`).
 *
 * The declarations it refuses are the ones read from an Area's stored selection, which an always-active
 * Module is never in: they would be accepted here and then dropped by every reader.
 */
const PHI_SELECTION_DERIVED_DECLARATIONS = [
  "mediaSpaces",
  "threadKinds",
  "seed",
  "userState",
  "authUiProvider",
] as const satisfies readonly (keyof PhiRuntimeModuleDefinition)[];

function assertPhiRuntimeModuleActivation(
  definition: PhiRuntimeModuleDefinition,
  areaDefinitions: readonly PhiCmsAreaDefinition[],
) {
  const activation: unknown = definition.activation;
  if (activation === undefined) {
    return;
  }
  if (activation !== "always") {
    throw new Error(`${definition.moduleId}: activation must be "always" or absent.`);
  }
  if (definition.kind !== "module") {
    throw new Error(
      `${definition.moduleId}: the Platform Module is active everywhere already and must not declare activation.`,
    );
  }
  if (areaDefinitions.some(({ baseModuleId }) => baseModuleId === definition.moduleId)) {
    throw new Error(
      `${definition.moduleId}: an Area's Base Module is active in its own Area and must not declare activation.`,
    );
  }
  if (!definition.moduleId.startsWith(`${PHI_SHARED_PACKAGE_NAME}/${PHI_MODULE_MARKER}/`)) {
    throw new Error(
      `${definition.moduleId}: only a Module of ${PHI_SHARED_PACKAGE_NAME} may declare activation "always"; ` +
      `installing a package must not switch a Module on.`,
    );
  }
  if (definition.eligibleAreas.length === 0) {
    throw new Error(`${definition.moduleId}: an always-active Module must be eligible for at least one Area.`);
  }
  const declared = PHI_SELECTION_DERIVED_DECLARATIONS.filter((key) => definition[key] !== undefined);
  if (declared.length > 0) {
    throw new Error(
      `${definition.moduleId}: an always-active Module must not declare ${declared.join(", ")}. ` +
      `They are derived from an Area's stored Module selection, which an always-active Module is never part of.`,
    );
  }
}

export function createPhiRuntimeModuleCatalog(
  entries: readonly PhiRuntimeModuleCatalogEntry[],
  areaDefinitions: readonly PhiCmsAreaDefinition[],
): PhiRuntimeModuleCatalog {
  const catalog = new Map<PhiRuntimeModuleId, PhiRuntimeModuleCatalogEntry>();
  const ownerModuleIdByControllerType = new Map<string, PhiRuntimeModuleId>();
  const ownerModuleIdByWidgetType = new Map<string, PhiRuntimeModuleId>();
  const ownerModuleIdByLayoutType = new Map<string, PhiRuntimeModuleId>();
  const ownerModuleIdByDataProviderKey = new Map<PhiRuntimeDataProviderKey, PhiRuntimeModuleId>();
  const ownerModuleIdByCalendarAdapterKey = new Map<PhiCalendarAdapterKey, PhiRuntimeModuleId>();
  const ownerModuleIdByMediaSourceKey = new Map<PhiMediaSourceKey, PhiRuntimeModuleId>();
  const ownerModuleIdByVideoProviderKey = new Map<PhiVideoProviderKey, PhiRuntimeModuleId>();
  const ownerModuleIdByFormFieldTypeKey = new Map<PhiFormProviderKey, PhiRuntimeModuleId>();
  const ownerModuleIdByFormValidationKey = new Map<PhiFormProviderKey, PhiRuntimeModuleId>();
  const ownerModuleIdByFormHandlerKey = new Map<PhiFormProviderKey, PhiRuntimeModuleId>();
  const ownerModuleIdByFormId = new Map<string, PhiRuntimeModuleId>();
  const ownerModuleIdByTableEmbedKey = new Map<string, PhiRuntimeModuleId>();
  let platformModuleId: PhiRuntimeModuleId | null = null;

  for (const entry of entries) {
    const { definition } = entry;
    // The module id is the one identifier the whole grammar hangs off: every key a module owns is
    // built from it, and a route segment is derived from it. A bare `<package>/<key>` used to pass
    // here and only failed later, in whichever consumer happened to parse it first.
    if (!isPhiRuntimeModuleId(definition.moduleId)) {
      throw new Error(
        `Invalid runtime module id "${definition.moduleId}": expected <npm-package>/${PHI_MODULE_MARKER}/<module-key>.`,
      );
    }
    assertPhiRuntimeModuleMetadata(definition);
    assertPhiRuntimeModuleServerBinding(definition);
    assertPhiRuntimeModuleActivation(definition, areaDefinitions);
    const ownerProviderId = definition.serverBinding.providerId as PhiRoleProviderId;
    const hasController = hasPhiRuntimeModuleController(definition);
    if (hasController) {
      if (!isPhiNamespacedRuntimeKey(definition.controllerType)) {
        throw new Error(`Invalid runtime module controller type "${definition.controllerType}".`);
      }
      const descriptorControllerType = `${definition.controller.pluginKey}/${definition.controller.key}`;
      if (descriptorControllerType !== definition.controllerType) {
        throw new Error(
          `Runtime module "${definition.moduleId}" controller descriptor "${descriptorControllerType}" ` +
          `does not match "${definition.controllerType}".`,
        );
      }
    } else if (definition.kind === "platform") {
      throw new Error(`Platform runtime module "${definition.moduleId}" must declare a Controller.`);
    }
    if (catalog.has(definition.moduleId)) {
      throw new Error(`Duplicate runtime module id "${definition.moduleId}".`);
    }
    if (definition.kind === "platform") {
      if (platformModuleId) {
        throw new Error(
          `Runtime catalog contains more than one Platform contribution: ` +
          `"${platformModuleId}" and "${definition.moduleId}".`,
        );
      }
      platformModuleId = definition.moduleId;
    }
    const eligibleAreas = new Set(definition.eligibleAreas);
    if (
      eligibleAreas.size !== definition.eligibleAreas.length ||
      definition.eligibleAreas.some((area) => !isPhiCmsAreaKey(area))
    ) {
      throw new Error(`${definition.moduleId}: eligibleAreas must contain unique canonical Area keys.`);
    }
    if (entry.dashboardCards) {
      const cardAreas = entry.dashboardCards.areas;
      if (
        cardAreas.length === 0 ||
        new Set(cardAreas).size !== cardAreas.length ||
        cardAreas.some((area) => !eligibleAreas.has(area))
      ) {
        throw new Error(
          `${definition.moduleId}: dashboardCards.areas must name unique Areas the Module is eligible for.`,
        );
      }
    }
    assertPhiRuntimeModuleRecordProviders(definition, entry);
    assertPhiRuntimeModuleArtifacts(
      entry.widgets,
      entry.layouts,
      definition.moduleId,
      ownerProviderId,
    );
    for (const preset of [
      ...(entry.areaShells ?? []),
      ...(entry.areaOverlays ?? []),
      ...(entry.routes ?? []),
      ...(entry.themes ?? []),
    ]) {
      if (preset.ownerModuleId !== definition.moduleId) {
        throw new Error(`${definition.moduleId}: preset "${preset.presetKey}" has a different owner module.`);
      }
    }
    for (const route of entry.routes ?? []) {
      // A route states no policy any more -- an address is the Area's, not a reader's (ACCESS.md). What
      // a route still brings is navigation, and an entry's own policy is checked below.
      for (const injection of route.navigation ?? []) {
        assertNavigationItemAccessPolicies(
          definition.moduleId,
          ownerProviderId,
          [injection.item],
        );
      }
    }
    for (const provider of definition.dataProviders ?? []) {
      if (!isPhiNamespacedRuntimeKey(provider.key)) {
        throw new Error(`${definition.moduleId}: invalid data provider key "${provider.key}".`);
      }
      if (provider.ownerModuleId !== definition.moduleId) {
        throw new Error(`${definition.moduleId}: data provider "${provider.key}" has a different owner module id.`);
      }
      if (provider.executionMode !== "static" && provider.executionMode !== "live") {
        throw new Error(`${definition.moduleId}: data provider "${provider.key}" has an invalid execution mode.`);
      }
      if (provider.authoringMode !== "none" && provider.authoringMode !== "read" && provider.authoringMode !== "edit") {
        throw new Error(`${definition.moduleId}: data provider "${provider.key}" has an invalid Authoring mode.`);
      }
      if ("authoringPolicy" in provider) {
        throw new Error(`${definition.moduleId}: data provider "${provider.key}" uses forbidden authoringPolicy.`);
      }
      assertPhiDataProviderResources(definition.moduleId, provider);
      const currentProviderOwner = ownerModuleIdByDataProviderKey.get(provider.key);
      if (currentProviderOwner) {
        throw new Error(
          `Data provider "${provider.key}" is owned by both "${currentProviderOwner}" and "${definition.moduleId}".`,
        );
      }
      ownerModuleIdByDataProviderKey.set(provider.key, definition.moduleId);
    }
    // TABLES.md; columns and parameters are `checkPhiEmbeddableTables`'s.
    for (const embed of definition.embeddableTables ?? []) {
      const subject = `${definition.moduleId}: embeddable Table "${embed.key}"`;
      const provider = definition.dataProviders?.find((candidate) => candidate.key === embed.source?.providerKey);
      const owner = embed.key.slice(0, embed.key.indexOf("/table-embeds/"));
      if (!isPhiModuleScopedIdentifier("table-embeds", embed.key) || ![definition.moduleId, readPhiRuntimeModulePackageName(definition.moduleId)].includes(owner)) {
        throw new Error(`${subject} needs a table-embeds key of its own Module.`);
      }
      if (provider?.kind !== "table" || !provider.resources.some((resource) => resource.resourceKey === embed.source.resourceKey)) {
        throw new Error(`${subject} reads a resource no table Provider of this Module declares.`);
      }
      if (ownerModuleIdByTableEmbedKey.has(embed.key)) throw new Error(`${subject} is owned twice.`);
      assertOwnedAccessPolicy(definition.moduleId, ownerProviderId, embed.accessPolicy, `embeddable Table "${embed.key}"`);
      ownerModuleIdByTableEmbedKey.set(embed.key, definition.moduleId);
    }
    for (const adapter of definition.calendarAdapters ?? []) {
      if (!isPhiCalendarAdapterKey(adapter.key)) {
        throw new Error(`${definition.moduleId}: invalid Calendar adapter key "${adapter.key}".`);
      }
      if (adapter.ownerModuleId !== definition.moduleId) {
        throw new Error(`${definition.moduleId}: Calendar adapter "${adapter.key}" has a different owner module id.`);
      }
      const currentAdapterOwner = ownerModuleIdByCalendarAdapterKey.get(adapter.key);
      if (currentAdapterOwner) {
        throw new Error(
          `Calendar adapter "${adapter.key}" is owned by both "${currentAdapterOwner}" and "${definition.moduleId}".`,
        );
      }
      ownerModuleIdByCalendarAdapterKey.set(adapter.key, definition.moduleId);
    }
    const paymentAdapterKeys = new Set<string>();
    for (const adapter of definition.paymentCheckoutAdapters ?? []) {
      if (!isPhiPaymentCheckoutAdapterKey(adapter.key)) {
        throw new Error(`${definition.moduleId}: invalid payment checkout adapter key "${adapter.key}".`);
      }
      if (paymentAdapterKeys.has(adapter.key)) {
        throw new Error(`${definition.moduleId}: payment checkout adapter "${adapter.key}" is declared twice.`);
      }
      paymentAdapterKeys.add(adapter.key);
    }
    for (const source of definition.mediaSources ?? []) {
      if (!isPhiNamespacedRuntimeKey(source.key)) {
        throw new Error(`${definition.moduleId}: invalid media source key "${source.key}".`);
      }
      if (source.ownerModuleId !== definition.moduleId) {
        throw new Error(`${definition.moduleId}: media source "${source.key}" has a different owner module id.`);
      }
      const currentSourceOwner = ownerModuleIdByMediaSourceKey.get(source.key);
      if (currentSourceOwner) {
        throw new Error(
          `Media source "${source.key}" is owned by both "${currentSourceOwner}" and "${definition.moduleId}".`,
        );
      }
      ownerModuleIdByMediaSourceKey.set(source.key, definition.moduleId);
    }
    for (const provider of definition.videoProviders ?? []) {
      if (!isPhiVideoProviderKey(provider.key)) {
        throw new Error(`${definition.moduleId}: invalid video provider key "${provider.key}".`);
      }
      if (provider.ownerModuleId !== definition.moduleId) {
        throw new Error(`${definition.moduleId}: video provider "${provider.key}" has a different owner module id.`);
      }
      /*
       * The descriptor is checked here rather than where it is drawn, because a placeholder cannot
       * repair a provider that does not say who receives the request. A Site would find out by showing
       * somebody a promise it could not keep.
       */
      const descriptorErrors = collectPhiVideoProviderDescriptorErrors(provider);
      if (descriptorErrors.length > 0) {
        throw new Error(`${definition.moduleId}: ${descriptorErrors.join(" ")}`);
      }
      const currentProviderOwner = ownerModuleIdByVideoProviderKey.get(provider.key);
      if (currentProviderOwner) {
        throw new Error(
          `Video provider "${provider.key}" is owned by both "${currentProviderOwner}" and "${definition.moduleId}".`,
        );
      }
      ownerModuleIdByVideoProviderKey.set(provider.key, definition.moduleId);
    }
    const formProviderFamilies = [
      ["field type", definition.formProviders?.fieldTypes ?? [], ownerModuleIdByFormFieldTypeKey],
      ["validation", definition.formProviders?.validationRules ?? [], ownerModuleIdByFormValidationKey],
      ["handler", definition.formProviders?.handlers ?? [], ownerModuleIdByFormHandlerKey],
    ] as const;
    for (const [kind, providers, owners] of formProviderFamilies) {
      for (const provider of providers) {
        if (!isPhiNamespacedRuntimeKey(provider.key)) {
          throw new Error(`${definition.moduleId}: invalid form ${kind} provider key "${provider.key}".`);
        }
        if (provider.ownerModuleId !== definition.moduleId) {
          throw new Error(
            `${definition.moduleId}: form ${kind} provider "${provider.key}" has a different owner module id.`,
          );
        }
        const currentProviderOwner = owners.get(provider.key);
        if (currentProviderOwner) {
          throw new Error(
            `Form ${kind} provider "${provider.key}" is owned by both ` +
            `"${currentProviderOwner}" and "${definition.moduleId}".`,
          );
        }
        owners.set(provider.key, definition.moduleId);
      }
    }
    for (const provider of definition.formProviders?.handlers ?? []) {
      if (
        !provider.handlerKey.trim() ||
        (provider.endpointKey == null && provider.upstreamPath == null) ||
        (provider.endpointKey != null && !provider.endpointKey.trim()) ||
        (provider.upstreamPath != null && !provider.upstreamPath.startsWith("/")) ||
        (provider.csrfPath != null && !provider.csrfPath.startsWith("/")) ||
        (provider.requiresCsrf && provider.csrfPath == null)
      ) {
        throw new Error(
          `${definition.moduleId}: form handler provider "${provider.key}" has invalid immutable execution metadata.`,
        );
      }
      const pathError = readPhiFormHandlerPathError(provider.upstreamPath);
      if (pathError) {
        throw new Error(
          `${definition.moduleId}: form handler provider "${provider.key}" has an invalid upstream path: ${pathError}.`,
        );
      }
      if (provider.credentialPolicy === "auth-link" && definition.moduleId !== PHI_AUTH_RUNTIME_MODULE_ID) {
        throw new Error(
          `${definition.moduleId}: form handler provider "${provider.key}" cannot claim Core-only auth-link credentials.`,
        );
      }
    }
    for (const form of entry.forms ?? []) {
      if (!isPhiFormId(form.formId)) {
        throw new Error(`${definition.moduleId}: invalid namespaced Form id "${form.formId}".`);
      }
      if (form.ownerModuleId !== definition.moduleId) {
        throw new Error(
          `${definition.moduleId}: Form "${form.formId}" has a different owner module id.`,
        );
      }
      // A Form belongs to the module that owns it, not merely to the package that ships it.
      if (readPhiFormPackageName(form.formId) !== definition.moduleId) {
        throw new Error(
          `${definition.moduleId}: Form "${form.formId}" must use its owner module namespace ` +
          `"${definition.moduleId}/forms/*".`,
        );
      }
      if (form.descriptor.key !== form.formId) {
        throw new Error(
          `${definition.moduleId}: Form descriptor key "${form.descriptor.key}" does not match "${form.formId}".`,
        );
      }
      for (const [phase, handlerKey] of [
        ["submit", form.submitHandlerKey],
        ["confirm", form.confirmHandlerKey],
        ["preview", form.previewHandlerKey],
      ] as const) {
        if (
          handlerKey &&
          !(definition.formProviders?.handlers ?? []).some(
            (provider) => provider.phase === phase && provider.handlerKey === handlerKey,
          )
        ) {
          throw new Error(
            `${definition.moduleId}: Form "${form.formId}" requires missing owned ${phase} handler "${handlerKey}".`,
          );
        }
      }
      const currentFormOwner = ownerModuleIdByFormId.get(form.formId);
      if (currentFormOwner) {
        throw new Error(
          `Form "${form.formId}" is owned by both "${currentFormOwner}" and "${definition.moduleId}".`,
        );
      }
      ownerModuleIdByFormId.set(form.formId, definition.moduleId);
    }
    for (const widget of entry.widgets) {
      const type = buildPhiRuntimeModuleWidgetType(widget);
      const ownerModuleId = ownerModuleIdByWidgetType.get(type);
      if (ownerModuleId) {
        throw new Error(`Widget type "${type}" is owned by both "${ownerModuleId}" and "${definition.moduleId}".`);
      }
      ownerModuleIdByWidgetType.set(type, definition.moduleId);
    }
    for (const layout of entry.layouts) {
      const type = buildPhiRuntimeModuleLayoutType(layout);
      const ownerModuleId = ownerModuleIdByLayoutType.get(type);
      if (ownerModuleId) {
        throw new Error(`Layout type "${type}" is owned by both "${ownerModuleId}" and "${definition.moduleId}".`);
      }
      ownerModuleIdByLayoutType.set(type, definition.moduleId);
    }
    if (hasController) {
      const currentOwner = ownerModuleIdByControllerType.get(definition.controllerType);
      if (currentOwner) {
        throw new Error(
          `Runtime controller type "${definition.controllerType}" is owned by both ` +
          `"${currentOwner}" and "${definition.moduleId}".`,
        );
      }
      ownerModuleIdByControllerType.set(definition.controllerType, definition.moduleId);
    }
    catalog.set(definition.moduleId, entry);

    const contributionCount = entry.widgets.length + entry.layouts.length +
      (entry.forms?.length ?? 0) + (entry.areaShells?.length ?? 0) +
      (entry.areaOverlays?.length ?? 0) +
      (entry.routes?.length ?? 0) + (entry.navigation?.length ?? 0) +
      (entry.themes?.length ?? 0) + (entry.themeBlocks?.length ?? 0) +
      (entry.dashboardCards ? 1 : 0) +
      (definition.dataProviders?.length ?? 0) + (definition.calendarAdapters?.length ?? 0) +
      (definition.paymentCheckoutAdapters?.length ?? 0) +
      (definition.mediaSources?.length ?? 0) +
      (definition.videoProviders?.length ?? 0) + (definition.collectionItemRenderers?.length ?? 0) +
      (definition.icons?.length ?? 0) +
      Object.values(definition.formProviders ?? {}).reduce((count, providers) => count + (providers?.length ?? 0), 0);
    if (definition.kind === "module" && contributionCount === 0 && !hasController) {
      throw new Error(`Controllerless runtime module "${definition.moduleId}" must contribute at least one owned artifact.`);
    }
  }

  for (const entry of entries) {
    for (const widget of entry.widgets) {
      const type = buildPhiRuntimeModuleWidgetType(widget);
      const requiredProviderKeys = widget.definition.requiredDataProviders ?? [];
      if (new Set(requiredProviderKeys).size !== requiredProviderKeys.length) {
        throw new Error(`${entry.definition.moduleId}: widget "${type}" has duplicate required data providers.`);
      }
      for (const providerKey of requiredProviderKeys) {
        if (!isPhiNamespacedRuntimeKey(providerKey)) {
          throw new Error(`${entry.definition.moduleId}: widget "${type}" has invalid data provider "${providerKey}".`);
        }
        if (!ownerModuleIdByDataProviderKey.has(providerKey)) {
          throw new Error(`${entry.definition.moduleId}: widget "${type}" requires unknown data provider "${providerKey}".`);
        }
      }
    }
  }

  for (const areaDefinition of areaDefinitions) {
    const baseModule = catalog.get(areaDefinition.baseModuleId)?.definition;
    if (!baseModule) {
      throw new Error(
        `Area "${areaDefinition.area}" references missing base module "${areaDefinition.baseModuleId}".`,
      );
    }
    const ownerProviderId = baseModule.serverBinding.providerId as PhiRoleProviderId;
    for (const surface of areaDefinition.navigationSurfaces ?? []) {
      assertNavigationItemAccessPolicies(
        baseModule.moduleId,
        ownerProviderId,
        surface.items,
      );
    }
  }

  return Object.assign(catalog, { areaDefinitions, platformModuleId });
}

/**
 * A `record` descriptor and its server half come as a pair (`types/record-provider.ts`).
 *
 * One without the other fails late and quietly: a descriptor without a function is offered in the Builder
 * and answers nothing, a function without a descriptor is never offered. Both are caught here, where the
 * catalog is built, rather than on the first page that binds them.
 */
function assertPhiRecordDeclaration(owner: string, declaration: PhiRecordDeclaration) {
  if (declaration.audience !== "public" && declaration.audience !== "viewer") {
    throw new Error(`${owner} has an invalid audience.`);
  }
  const keys = new Set<string>();
  for (const field of declaration.fields) {
    if (!/^[a-z][A-Za-z0-9]*$/.test(field.key)) {
      throw new Error(`${owner} has an invalid field key "${field.key}".`);
    }
    if (keys.has(field.key)) {
      throw new Error(`${owner} declares field "${field.key}" twice.`);
    }
    keys.add(field.key);
    if (!(PHI_RECORD_FIELD_KINDS as readonly string[]).includes(field.kind)) {
      throw new Error(`${owner} field "${field.key}" has an invalid kind.`);
    }
    if (!field.label.trim()) {
      throw new Error(`${owner} field "${field.key}" has no label.`);
    }
  }
  /*
   * A link preview is for sharing a Page publicly, and a `viewer` record is one account's own: what a
   * crawler would be shown of it is nothing, so it marks no fields for one (owner, 2026-12-13).
   */
  if (declaration.audience === "viewer" && declaration.share) {
    throw new Error(`${owner} is read for the viewer and cannot mark fields for a link preview (share).`);
  }
  // A link preview names declared fields of the kind it shows: a title and a description are text.
  const kinds = new Map(declaration.fields.map((field) => [field.key, field.kind]));
  for (const [role, kind] of [["titleField", "text"], ["descriptionField", "text"], ["imageField", "picture"]] as const) {
    const key = declaration.share?.[role];
    if (key !== undefined && kinds.get(key) !== kind) {
      throw new Error(`${owner} share.${role} "${key}" is no declared ${kind} field.`);
    }
  }
}

function assertPhiRuntimeModuleRecordProviders(
  definition: PhiRuntimeModuleDefinition,
  entry: PhiRuntimeModuleCatalogEntry,
) {
  const descriptors = (definition.dataProviders ?? []).flatMap((provider) => provider.kind === "record" ? [provider] : []);
  const declared = new Set(descriptors.map((provider) => provider.key));
  const withFields = new Set<string>();
  for (const descriptor of descriptors) {
    if (!descriptor.record) continue;
    withFields.add(descriptor.key);
    assertPhiRecordDeclaration(`${definition.moduleId}: record descriptor "${descriptor.key}"`, descriptor.record);
  }
  const served = new Set<string>();
  for (const provider of entry.recordProviders ?? []) {
    if (!declared.has(provider.key)) {
      throw new Error(
        `${definition.moduleId}: record provider "${provider.key}" has no record descriptor in its dataProviders.`,
      );
    }
    // Declared fields and their reader come as a pair, for the reason the descriptor and its resolver do.
    if (withFields.has(provider.key) !== (provider.loadFields !== undefined)) {
      throw new Error(provider.loadFields
        ? `${definition.moduleId}: record provider "${provider.key}" has a field reader, but its descriptor declares no fields.`
        : `${definition.moduleId}: record descriptor "${provider.key}" declares fields, but its server half has no field reader.`);
    }
    // A sample stands in for the record a Page is about, so it needs a record that declares fields.
    if (provider.loadSamples && !withFields.has(provider.key)) {
      throw new Error(`${definition.moduleId}: record provider "${provider.key}" offers samples, but its descriptor declares no fields.`);
    }
    if (served.has(provider.key)) {
      throw new Error(`${definition.moduleId}: record provider "${provider.key}" is served twice.`);
    }
    served.add(provider.key);
  }
  for (const key of declared) {
    if (!served.has(key)) {
      throw new Error(`${definition.moduleId}: record descriptor "${key}" has no server half in recordProviders.`);
    }
  }
}

/*
 * The block envelope's keys are the block renderer's and the slot frame's, read from any config. A key of
 * a Widget's or Layout's own that has the same name is applied to the block as well as read by the
 * artifact, and nothing says so: refuse it where the definition is made, and say what to call it instead.
 */
function assertPhiBlockBaseKeysFree(
  moduleId: string,
  kind: "widget" | "layout",
  type: string,
  definition: { fields?: readonly PhiCmsConfigField[] },
) {
  const collisions = findPhiBlockBaseKeyCollisions(definition, PHI_SHARED_BLOCK_BASE_FIELDS);
  if (collisions.length > 0) {
    throw new Error(
      `${moduleId}: ${kind} "${type}" has an Inspector field for config key${collisions.length > 1 ? "s" : ""} ${collisions.map((key) => `"${key}"`).join(", ")}, `
      + "which the block renderer already reads from every block's config (PhiRenderableBlockBase) and applies to its slot. "
      + "Rename the key; only the shared geometry and opacity fields (PHI_RENDERABLE_BLOCK_PLUGIN_FIELDS, PHI_WIDGET_DIMENSION_PLUGIN_FIELDS) may be offered under these names.",
    );
  }
}

function assertPhiRuntimeModuleArtifacts(
  widgets: readonly PhiRuntimeModuleWidgetDefinition[],
  layouts: readonly PhiRuntimeModuleLayoutDefinition[],
  moduleId: PhiRuntimeModuleId,
  ownerProviderId: PhiRoleProviderId,
) {
  const widgetTypes = new Set<string>();
  for (const widget of widgets) {
    const type = buildPhiRuntimeModuleWidgetType(widget);
    if (widget.ownerModuleId !== moduleId) {
      throw new Error(`${moduleId}: widget "${type}" has a different owner module id.`);
    }
    if (!isPhiNamespacedRuntimeKey(type)) {
      throw new Error(`${moduleId}: invalid owned widget type "${type}".`);
    }
    if (widgetTypes.has(type)) {
      throw new Error(`${moduleId}: duplicate owned widget type "${type}".`);
    }
    if (!isPhiCmsPluginCategory(widget.definition.category)) {
      throw new Error(
        `${moduleId}: widget "${type}" must declare a supported CMS plugin category.`,
      );
    }
    if (widget.definition.kind !== "widget") {
      throw new Error(`${moduleId}: owned widget "${type}" has an invalid artifact kind.`);
    }
    if (typeof widget.definition.parseConfig !== "function") {
      throw new Error(`${moduleId}: owned widget "${type}" has no config parser.`);
    }
    if (!Array.isArray(widget.definition.fields)) {
      throw new Error(`${moduleId}: owned widget "${type}" has no declarative field collection.`);
    }
    if (typeof widget.loadRuntime !== "function" || typeof widget.loadPreview !== "function") {
      throw new Error(`${moduleId}: owned widget "${type}" must declare Runtime and Preview loaders.`);
    }
    assertPhiBlockBaseKeysFree(moduleId, "widget", type, widget.definition);
    assertPhiRuntimeModuleRenderPolicies(moduleId, type, widget.renderPolicies, "widget");
    assertPhiSignalPluginMetaContract(widget.definition.runtimeSignals, `${type}.runtimeSignals`);
    assertOwnedAccessPolicy(
      moduleId,
      ownerProviderId,
      widget.accessPolicy,
      `widget "${type}"`,
    );
    widgetTypes.add(type);
  }

  const layoutTypes = new Set<string>();
  for (const layout of layouts) {
    const type = buildPhiRuntimeModuleLayoutType(layout);
    if (layout.ownerModuleId !== moduleId) {
      throw new Error(`${moduleId}: layout "${type}" has a different owner module id.`);
    }
    if (!isPhiNamespacedRuntimeKey(type)) {
      throw new Error(`${moduleId}: invalid owned layout type "${type}".`);
    }
    if (layoutTypes.has(type)) {
      throw new Error(`${moduleId}: duplicate owned layout type "${type}".`);
    }
    if (!isPhiCmsPluginCategory(layout.definition.category)) {
      throw new Error(
        `${moduleId}: layout "${type}" must declare a supported CMS plugin category.`,
      );
    }
    if (layout.definition.kind !== "layout") {
      throw new Error(`${moduleId}: owned layout "${type}" has an invalid artifact kind.`);
    }
    if (typeof layout.loadRuntime !== "function") {
      throw new Error(`${moduleId}: owned layout "${type}" must declare a Runtime loader.`);
    }
    assertPhiBlockBaseKeysFree(moduleId, "layout", type, layout.definition);
    assertPhiRuntimeModuleRenderPolicies(moduleId, type, layout.renderPolicies, "layout");
    assertPhiSignalPluginMetaContract(layout.definition.runtimeSignals, `${type}.runtimeSignals`);
    assertOwnedAccessPolicy(
      moduleId,
      ownerProviderId,
      layout.accessPolicy,
      `layout "${type}"`,
    );
    layoutTypes.add(type);
  }
}

export function assertPhiRuntimeModuleCatalog(catalog: PhiRuntimeModuleCatalog): void {
  const rebuiltCatalog = createPhiRuntimeModuleCatalog(
    [...catalog.entries()].map(([moduleId, entry]) => {
      if (entry.definition.moduleId !== moduleId) {
        throw new Error(
          `Runtime module catalog key "${moduleId}" does not match entry "${entry.definition.moduleId}".`,
        );
      }
      if (typeof entry.load !== "function") {
        throw new Error(`Runtime module "${moduleId}" has no module loader.`);
      }
      if (hasPhiRuntimeModuleController(entry.definition)) {
        if (!entry.definition.controller.runtimeSignals) {
          throw new Error(`Runtime module "${moduleId}" controller has no signal metadata.`);
        }
        assertPhiSignalPluginMetaContract(
          entry.definition.controller.runtimeSignals,
          `${moduleId}.controller.runtimeSignals`,
        );
      }
      return entry;
    }),
    catalog.areaDefinitions,
  );

  if (rebuiltCatalog.platformModuleId !== catalog.platformModuleId) {
    throw new Error("Runtime module catalog declares an inconsistent Platform module id.");
  }
}

export function extendPhiRuntimeModuleCatalog(
  ...catalogs: readonly PhiRuntimeModuleCatalog[]
): PhiRuntimeModuleCatalog {
  const areaDefinitions = new Map(catalogs.flatMap((catalog) =>
    catalog.areaDefinitions.map((definition) => [definition.area, definition] as const),
  ));
  return createPhiRuntimeModuleCatalog(
    catalogs.flatMap((catalog) => [...catalog.values()]),
    [...areaDefinitions.values()],
  );
}

export function assertPhiRuntimeModule(module: PhiRuntimeModule) {
  assertPhiRuntimeModuleServerBinding(module);
  if (hasPhiRuntimeModuleController(module)) {
    if (!module.controllerDefinition) {
      throw new Error(`${module.moduleId}: Controller-bearing runtime module has no Controller definition.`);
    }
    const controllerType = `${module.controllerDefinition.pluginKey}/${module.controllerDefinition.key}`;
    if (controllerType !== module.controllerType) {
      throw new Error(
        `${module.moduleId}: controller type "${module.controllerType}" does not match ` +
        `controller definition "${controllerType}".`,
      );
    }
  } else if (module.controllerDefinition) {
    throw new Error(`${module.moduleId}: controllerless runtime module must not declare a Controller definition.`);
  }

  for (const descriptor of module.dataProviders ?? []) {
    if (descriptor.ownerModuleId !== module.moduleId) {
      throw new Error(
        `${module.moduleId}: data provider "${descriptor.key}" has a different owner module id.`,
      );
    }
  }
  for (const descriptor of module.calendarAdapters ?? []) {
    if (descriptor.ownerModuleId !== module.moduleId) {
      throw new Error(
        `${module.moduleId}: Calendar adapter "${descriptor.key}" has a different owner module id.`,
      );
    }
  }
  for (const descriptor of module.mediaSources ?? []) {
    if (descriptor.ownerModuleId !== module.moduleId) {
      throw new Error(
        `${module.moduleId}: media source "${descriptor.key}" has a different owner module id.`,
      );
    }
  }
  for (const descriptor of module.videoProviders ?? []) {
    if (descriptor.ownerModuleId !== module.moduleId) {
      throw new Error(
        `${module.moduleId}: video provider "${descriptor.key}" has a different owner module id.`,
      );
    }
  }
}

/**
 * A Widget a first-party Module contributes, typed by its config.
 *
 * The options are the definition the Builder reads and the two loaders the render and the preview
 * call; the cast is what `PhiRuntimeModuleWidgetDefinition` asks for, since it erases the config type.
 * Seven Modules each wrote this ten-line function for themselves.
 */
export function definePhiFirstPartyWidget<TConfig>(options: {
  definition: PhiCmsWidgetPluginDefinition<TConfig>;
  ownerModuleId: `${string}/${string}`;
  renderPolicies: PhiRuntimeModuleRenderPolicies;
  loadRuntime: () => Promise<PhiCmsRuntimeWidgetPlugin<TConfig>>;
  loadPreview: () => Promise<PhiCmsPreviewWidgetPlugin<TConfig>>;
}): PhiRuntimeModuleWidgetDefinition {
  return options as PhiRuntimeModuleWidgetDefinition;
}
