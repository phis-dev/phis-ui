import type { PhiResolvedCmsRenderableTree } from "../../types/cms";
import type { PhiCmsAreaKey } from "../../constants/cms-areas";
import type { PhiCmsRenderIssue, PhiRuntimeControllerSetting } from "../../types/cms-plugins";
import type { PhiRuntimeDataProviderKey } from "../../types/runtime-data-provider";
import type { PhiCalendarAdapterKey } from "../../types/calendar";
import {
  phiPaymentCheckoutAdapterId,
  type PhiPaymentCheckoutAdapterDescriptor,
  type PhiPaymentCheckoutAdapterId,
} from "../../types/payments";
import type { PhiMediaSourceDescriptor, PhiMediaSourceKey } from "../../types/media-source";
import type { PhiVideoProviderDescriptor, PhiVideoProviderKey } from "../../types/video";
import type { PhiFormProviderKey } from "../../types/form-descriptor";
import type { PhiCapabilitySnapshot } from "../../types/server-capabilities";
import { splitPhiCmsLayoutNamespacedTypeKey } from "../../constants/cms-layout-types";
import { PHI_RUNTIME_FORM_CONTROLLER_DEFINITION } from "../../components/forms/runtime-form-controller-definition";
import { PHI_FORM_CONTROLLER_TYPE } from "../../components/forms/runtime-form-controller-address";
import {
  assertPhiRuntimeModule,
  buildPhiRuntimeModuleLayoutType,
  buildPhiRuntimeModuleControllerDescriptor,
  buildPhiRuntimeModuleWidgetType,
  hasPhiRuntimeModuleController,
  type PhiResolvedRuntimeModuleSet,
  type PhiResolvedRuntimeRenderRegistry,
  type PhiRuntimeModule,
  type PhiRuntimeModuleCatalog,
  type PhiRuntimeModuleDefinition,
  type PhiRuntimeModuleId,
  type PhiRuntimeModuleLayoutDefinition,
  type PhiRuntimeModuleWidgetDefinition,
  type PhiCmsPreviewWidgetPlugin,
  type PhiCmsRuntimeWidgetPlugin,
} from "./contracts";
import {
  readPhiRuntimeTreeRenderMode,
  resolvePhiRuntimeWidgetImplementationMode,
  type PhiRuntimeWidgetImplementationMode,
} from "./render-mode";
import { resolvePhiRuntimeModuleServerBinding } from "./server-capabilities";
import { listPhiAlwaysActiveRuntimeModuleIds } from "./settings";
import {
  PHI_VIEWER_ACCESS_ANYONE,
  type PhiRoleProviderId,
} from "../../types/access";
import { stripRenderableBlockDefaults } from "../../helpers/renderable-block-serialization";
import type { PhiRenderableBlockBase } from "../../types/renderable-block";
import { PhiCmsWidgetType } from "../../constants/cms-widget-types";
import { parsePhiFormWidgetConfig } from "../../components/forms/form-widget-config";
import {
  PHI_MEDIA_ASSET_FORM_FIELD_PROVIDER_KEY,
  PHI_MEDIA_ASSETS_FORM_FIELD_PROVIDER_KEY,
  PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS,
  PHI_MEDIA_LIBRARY_ITEM_RENDERER_KEY,
} from "../../constants/media-library-provider-keys";
import { isPhiRecord } from "../../helpers/is-record";
import { buildPhiRecordDeclarationsByKey } from "../../helpers/record-fields";
import { listPhiFormFieldsDeep } from "../../components/forms/form-field-walk";

function loadRuntimeWidgetPlugin(entry: PhiRuntimeModuleWidgetDefinition) {
  return entry.loadRuntime();
}

function loadPreviewWidgetPlugin(entry: PhiRuntimeModuleWidgetDefinition) {
  return entry.loadPreview();
}

function loadLayoutPlugin(entry: PhiRuntimeModuleLayoutDefinition) {
  return entry.loadRuntime();
}

function loadModule(
  catalog: PhiRuntimeModuleCatalog,
  moduleId: PhiRuntimeModuleId,
) {
  const catalogEntry = catalog.get(moduleId);
  if (!catalogEntry) {
    throw new Error(`Runtime module "${moduleId}" is not installed.`);
  }
  if (catalogEntry.definition.moduleId !== moduleId) {
    throw new Error(`Runtime module catalog key "${moduleId}" does not match its definition.`);
  }
  const loader = catalogEntry.load;

  return loader().then((runtimeModule) => {
    assertPhiRuntimeModule(runtimeModule);
    if (runtimeModule.moduleId !== moduleId) {
      throw new Error(
        `Runtime module loader for "${moduleId}" returned "${runtimeModule.moduleId}".`,
      );
    }
    if (
      runtimeModule.controllerType !== catalogEntry.definition.controllerType ||
      runtimeModule.kind !== catalogEntry.definition.kind ||
      runtimeModule.controllerMountPolicy !== catalogEntry.definition.controllerMountPolicy ||
      JSON.stringify(runtimeModule.serverBinding) !==
        JSON.stringify(catalogEntry.definition.serverBinding)
    ) {
      throw new Error(
        `Runtime module "${moduleId}" does not match its catalog definition.`,
      );
    }
    if (hasPhiRuntimeModuleController(runtimeModule)) {
      const controllerDefinition = runtimeModule.controllerDefinition!;
      const controllerType = `${controllerDefinition.pluginKey}/${controllerDefinition.key}`;
      if (controllerType !== catalogEntry.definition.controllerType) {
        throw new Error(
          `Runtime module "${moduleId}" controller implementation does not match its catalog descriptor.`,
        );
      }
      if (
        JSON.stringify(buildPhiRuntimeModuleControllerDescriptor(controllerDefinition)) !==
        JSON.stringify(catalogEntry.definition.controller)
      ) {
        throw new Error(
          `Runtime module "${moduleId}" controller metadata does not match its catalog descriptor.`,
        );
      }
    }
    if (
      JSON.stringify(runtimeModule.dataProviders ?? []) !==
      JSON.stringify(catalogEntry.definition.dataProviders ?? [])
    ) {
      throw new Error(
        `Runtime module "${moduleId}" data provider descriptors do not match its catalog definition.`,
      );
    }
    if (
      JSON.stringify(runtimeModule.calendarAdapters ?? []) !==
      JSON.stringify(catalogEntry.definition.calendarAdapters ?? [])
    ) {
      throw new Error(
        `Runtime module "${moduleId}" Calendar adapter descriptors do not match its catalog definition.`,
      );
    }
    if (
      JSON.stringify(runtimeModule.paymentCheckoutAdapters ?? []) !==
      JSON.stringify(catalogEntry.definition.paymentCheckoutAdapters ?? [])
    ) {
      throw new Error(
        `Runtime module "${moduleId}" payment checkout adapter descriptors do not match its catalog definition.`,
      );
    }
    if (
      JSON.stringify(runtimeModule.mediaSources ?? []) !==
      JSON.stringify(catalogEntry.definition.mediaSources ?? [])
    ) {
      throw new Error(
        `Runtime module "${moduleId}" media source descriptors do not match its catalog definition.`,
      );
    }
    if (
      JSON.stringify(runtimeModule.videoProviders ?? []) !==
      JSON.stringify(catalogEntry.definition.videoProviders ?? [])
    ) {
      throw new Error(
        `Runtime module "${moduleId}" video provider descriptors do not match its catalog definition.`,
      );
    }
    return runtimeModule;
  });
}

export async function resolvePhiRuntimeModuleSet({
  catalog,
  moduleIds,
  area,
  serverCapabilities = null,
}: {
  catalog: PhiRuntimeModuleCatalog;
  moduleIds?: readonly PhiRuntimeModuleId[] | null;
  area?: PhiCmsAreaKey;
  serverCapabilities?: PhiCapabilitySnapshot | null;
}): Promise<PhiResolvedRuntimeModuleSet> {
  const platformModuleId = catalog.platformModuleId;
  if (!platformModuleId) {
    throw new Error("Runtime module catalog has no Platform contribution.");
  }
  const installedOwnerModuleIdByWidgetType = new Map<string, PhiRuntimeModuleId>();
  const installedOwnerModuleIdByLayoutType = new Map<string, PhiRuntimeModuleId>();
  const installedOwnerModuleIdByFormFieldTypeKey = new Map<PhiFormProviderKey, PhiRuntimeModuleId>();
  for (const [moduleId, entry] of catalog) {
    for (const descriptor of entry.definition.formProviders?.fieldTypes ?? []) {
      installedOwnerModuleIdByFormFieldTypeKey.set(descriptor.key, moduleId);
    }
    for (const widget of entry.widgets) {
      const type = buildPhiRuntimeModuleWidgetType(widget);
      installedOwnerModuleIdByWidgetType.set(type, moduleId);
    }
    for (const layout of entry.layouts) {
      const type = buildPhiRuntimeModuleLayoutType(layout);
      installedOwnerModuleIdByLayoutType.set(type, moduleId);
    }
  }
  const activeModuleIds = new Set<PhiRuntimeModuleId>([platformModuleId]);
  if (area) {
    const areaDefinition = catalog.areaDefinitions.find((definition) => definition.area === area);
    if (!areaDefinition) {
      throw new Error(`Area "${area}" is not declared in the runtime module catalog.`);
    }
    activeModuleIds.add(areaDefinition.baseModuleId);
  }
  const selectedModuleIds = moduleIds ?? [];
  const unavailableModuleBindings = new Map<
    PhiRuntimeModuleId,
    ReturnType<typeof resolvePhiRuntimeModuleServerBinding>
  >();
  const baseModuleIds = new Set(catalog.areaDefinitions.map(({ baseModuleId }) => baseModuleId));
  if (new Set(selectedModuleIds).size !== selectedModuleIds.length) {
    throw new Error("Area runtimeModules must not contain duplicate module ids.");
  }
  for (const moduleId of selectedModuleIds) {
    const catalogEntry = catalog.get(moduleId);
    if (!catalogEntry) {
      throw new Error(`Runtime module "${moduleId}" is not installed.`);
    }
    if (area && !catalogEntry.definition.eligibleAreas.includes(area)) {
      throw new Error(`Runtime module "${moduleId}" is not eligible for Area "${area}".`);
    }
    if (
      catalogEntry.definition.kind === "platform" ||
      catalogEntry.definition.activation === "always" ||
      baseModuleIds.has(moduleId)
    ) {
      throw new Error(
        `Locked runtime module "${moduleId}" must not be selected in Area runtimeModules.`,
      );
    }
  }
  /*
   * A Module declared `activation: "always"` is active in every Area it is eligible for, ahead of what
   * the Area selects and on the same terms: where its server part is missing it stays off and is named
   * with the selected Modules that are. Without an Area there is nothing to be eligible for.
   */
  const alwaysActiveModuleIds = area
    ? listPhiAlwaysActiveRuntimeModuleIds(area, [...catalog.values()].map((entry) => entry.definition))
    : [];
  for (const moduleId of [...alwaysActiveModuleIds, ...selectedModuleIds]) {
    const catalogEntry = catalog.get(moduleId)!;
    const bindingResolution = resolvePhiRuntimeModuleServerBinding(
      catalogEntry.definition.serverBinding,
      serverCapabilities,
    );
    if (!bindingResolution.available) {
      unavailableModuleBindings.set(moduleId, bindingResolution);
      continue;
    }
    activeModuleIds.add(moduleId);
  }

  const moduleDefinitionsById = new Map<PhiRuntimeModuleId, PhiRuntimeModuleDefinition>();
  const widgetDefinitionsByType = new Map<string, PhiResolvedRuntimeModuleSet["widgetDefinitionsByType"] extends ReadonlyMap<string, infer T> ? T : never>();
  const layoutDefinitionsByType = new Map<string, PhiResolvedRuntimeModuleSet["layoutDefinitionsByType"] extends ReadonlyMap<string, infer T> ? T : never>();
  const dataProviderDescriptorsByKey = new Map<
    PhiRuntimeDataProviderKey,
    PhiResolvedRuntimeModuleSet["dataProviderDescriptorsByKey"] extends ReadonlyMap<PhiRuntimeDataProviderKey, infer T>
      ? T
      : never
  >();
  const calendarAdapterDescriptorsByKey = new Map<
    PhiCalendarAdapterKey,
    PhiResolvedRuntimeModuleSet["calendarAdapterDescriptorsByKey"] extends ReadonlyMap<PhiCalendarAdapterKey, infer T>
      ? T
      : never
  >();
  const paymentCheckoutAdapterDescriptorsById = new Map<PhiPaymentCheckoutAdapterId, PhiPaymentCheckoutAdapterDescriptor>();
  const mediaSourceDescriptorsByKey = new Map<PhiMediaSourceKey, PhiMediaSourceDescriptor>();
  const videoProviderDescriptorsByKey = new Map<PhiVideoProviderKey, PhiVideoProviderDescriptor>();
  const formFieldTypeProviderDescriptorsByKey = new Map<
    PhiFormProviderKey,
    PhiResolvedRuntimeModuleSet["formFieldTypeProviderDescriptorsByKey"] extends ReadonlyMap<PhiFormProviderKey, infer T>
      ? T
      : never
  >();
  const formValidationProviderDescriptorsByKey = new Map<
    PhiFormProviderKey,
    PhiResolvedRuntimeModuleSet["formValidationProviderDescriptorsByKey"] extends ReadonlyMap<PhiFormProviderKey, infer T>
      ? T
      : never
  >();
  const formHandlerProviderDescriptorsByKey = new Map<
    PhiFormProviderKey,
    PhiResolvedRuntimeModuleSet["formHandlerProviderDescriptorsByKey"] extends ReadonlyMap<PhiFormProviderKey, infer T>
      ? T
      : never
  >();
  const formHandlerProviderDescriptorsByPhaseAndHandlerKey = new Map<
    string,
    PhiResolvedRuntimeModuleSet["formHandlerProviderDescriptorsByKey"] extends ReadonlyMap<PhiFormProviderKey, infer T>
      ? T
      : never
  >();
  const formDefinitionsById = new Map<
    string,
    PhiResolvedRuntimeModuleSet["formDefinitionsById"] extends ReadonlyMap<string, infer T> ? T : never
  >();
  const controllerDescriptorsByType = new Map<string, PhiResolvedRuntimeModuleSet["controllerDescriptorsByType"] extends ReadonlyMap<string, infer T> ? T : never>([
    [PHI_FORM_CONTROLLER_TYPE, buildPhiRuntimeModuleControllerDescriptor(PHI_RUNTIME_FORM_CONTROLLER_DEFINITION)],
  ]);
  const ownerModuleIdByControllerType = new Map<string, PhiRuntimeModuleId>();
  const areaControllerSettings: PhiRuntimeControllerSetting[] = [];

  for (const moduleId of activeModuleIds) {
    const catalogEntry = catalog.get(moduleId)!;
    const definition = catalogEntry.definition;
    if (moduleDefinitionsById.has(moduleId)) {
      throw new Error(`Duplicate runtime module "${moduleId}".`);
    }
    moduleDefinitionsById.set(moduleId, definition);

    if (hasPhiRuntimeModuleController(definition)) {
      if (controllerDescriptorsByType.has(definition.controllerType)) {
        throw new Error(`Controller type "${definition.controllerType}" is owned by more than one module.`);
      }
      controllerDescriptorsByType.set(definition.controllerType, definition.controller);
      ownerModuleIdByControllerType.set(definition.controllerType, moduleId);
      if (definition.controllerMountPolicy === "area") {
        areaControllerSettings.push({
          type: definition.controllerType,
          instanceKey: "default",
          mountScope: "area",
          enabled: true,
        });
      }
    }

    for (const entry of catalogEntry.widgets) {
      const type = buildPhiRuntimeModuleWidgetType(entry);
      widgetDefinitionsByType.set(type, entry);
    }
    for (const entry of catalogEntry.layouts) {
      const type = buildPhiRuntimeModuleLayoutType(entry);
      layoutDefinitionsByType.set(type, entry);
    }

    for (const descriptor of definition.dataProviders ?? []) {
      if (dataProviderDescriptorsByKey.has(descriptor.key)) {
        throw new Error(`Data provider "${descriptor.key}" is owned by more than one runtime module.`);
      }
      dataProviderDescriptorsByKey.set(descriptor.key, descriptor);
    }
    for (const descriptor of definition.calendarAdapters ?? []) {
      if (calendarAdapterDescriptorsByKey.has(descriptor.key)) {
        throw new Error(`Calendar adapter "${descriptor.key}" is owned by more than one runtime module.`);
      }
      calendarAdapterDescriptorsByKey.set(descriptor.key, descriptor);
    }
    for (const descriptor of definition.paymentCheckoutAdapters ?? []) {
      const id = phiPaymentCheckoutAdapterId(definition.moduleId, descriptor.key);
      if (paymentCheckoutAdapterDescriptorsById.has(id)) {
        throw new Error(`Payment checkout adapter "${id}" is declared twice.`);
      }
      paymentCheckoutAdapterDescriptorsById.set(id, descriptor);
    }
    for (const descriptor of definition.mediaSources ?? []) {
      if (mediaSourceDescriptorsByKey.has(descriptor.key)) {
        throw new Error(`Media source "${descriptor.key}" is owned by more than one runtime module.`);
      }
      mediaSourceDescriptorsByKey.set(descriptor.key, descriptor);
    }
    for (const descriptor of definition.videoProviders ?? []) {
      if (videoProviderDescriptorsByKey.has(descriptor.key)) {
        throw new Error(`Video provider "${descriptor.key}" is owned by more than one runtime module.`);
      }
      videoProviderDescriptorsByKey.set(descriptor.key, descriptor);
    }
    for (const descriptor of definition.formProviders?.fieldTypes ?? []) {
      if (formFieldTypeProviderDescriptorsByKey.has(descriptor.key)) {
        throw new Error(`Form field type provider "${descriptor.key}" is owned by more than one runtime module.`);
      }
      formFieldTypeProviderDescriptorsByKey.set(descriptor.key, descriptor);
    }
    for (const descriptor of definition.formProviders?.validationRules ?? []) {
      if (formValidationProviderDescriptorsByKey.has(descriptor.key)) {
        throw new Error(`Form validation provider "${descriptor.key}" is owned by more than one runtime module.`);
      }
      formValidationProviderDescriptorsByKey.set(descriptor.key, descriptor);
    }
    for (const descriptor of definition.formProviders?.handlers ?? []) {
      if (formHandlerProviderDescriptorsByKey.has(descriptor.key)) {
        throw new Error(`Form handler provider "${descriptor.key}" is owned by more than one runtime module.`);
      }
      formHandlerProviderDescriptorsByKey.set(descriptor.key, descriptor);
      const handlerIdentity = `${descriptor.phase}:${descriptor.handlerKey}`;
      if (formHandlerProviderDescriptorsByPhaseAndHandlerKey.has(handlerIdentity)) {
        throw new Error(
          `Form ${descriptor.phase} handler "${descriptor.handlerKey}" is declared by more than one active runtime module.`,
        );
      }
      formHandlerProviderDescriptorsByPhaseAndHandlerKey.set(handlerIdentity, descriptor);
    }
    for (const form of catalogEntry.forms ?? []) {
      if (formDefinitionsById.has(form.formId)) {
        throw new Error(`Form "${form.formId}" is owned by more than one active runtime module.`);
      }
      formDefinitionsById.set(form.formId, form);
    }
  }

  for (const form of formDefinitionsById.values()) {
    for (const field of listPhiFormFieldsDeep(form.descriptor.fields)) {
      /*
       * A field type that an installed Module owns, but that is not active in this Area, is not an error:
       * the Form still stands there, and the field says that its Module is not available
       * (`PhiFormControl`'s `unavailableFieldKeys`). A key nobody installed declares is one.
       */
      if (
        !formFieldTypeProviderDescriptorsByKey.has(field.fieldProviderKey) &&
        !installedOwnerModuleIdByFormFieldTypeKey.has(field.fieldProviderKey)
      ) {
        throw new Error(
          `Form "${form.formId}" requires unavailable field provider "${field.fieldProviderKey}".`,
        );
      }
      for (const rule of field.validation ?? []) {
        if (!formValidationProviderDescriptorsByKey.has(rule.providerKey)) {
          throw new Error(
            `Form "${form.formId}" requires unavailable validation provider "${rule.providerKey}".`,
          );
        }
      }
    }
    for (const [phase, handlerKey] of [
      ["submit", form.submitHandlerKey],
      ["confirm", form.confirmHandlerKey],
      ["preview", form.previewHandlerKey],
    ] as const) {
      if (
        handlerKey &&
        !formHandlerProviderDescriptorsByPhaseAndHandlerKey.has(`${phase}:${handlerKey}`)
      ) {
        throw new Error(
          `Form "${form.formId}" requires unavailable ${phase} handler "${handlerKey}".`,
        );
      }
    }
  }

  return {
    moduleDefinitionsById,
    widgetDefinitionsByType,
    layoutDefinitionsByType,
    dataProviderDescriptorsByKey,
    calendarAdapterDescriptorsByKey,
    paymentCheckoutAdapterDescriptorsById,
    mediaSourceDescriptorsByKey,
    videoProviderDescriptorsByKey,
    formFieldTypeProviderDescriptorsByKey,
    formValidationProviderDescriptorsByKey,
    formHandlerProviderDescriptorsByKey,
    formDefinitionsById,
    controllerDescriptorsByType,
    activeModuleIds,
    unavailableModuleBindings,
    platformModuleId,
    installedOwnerModuleIdByWidgetType,
    installedOwnerModuleIdByLayoutType,
    installedOwnerModuleIdByFormFieldTypeKey,
    ownerModuleIdByControllerType,
    areaControllerSettings,
  };
}

export async function resolvePhiRuntimeControllerDefinitions({
  catalog,
  moduleSet,
  settings,
}: {
  catalog: PhiRuntimeModuleCatalog;
  moduleSet: PhiResolvedRuntimeModuleSet;
  settings: readonly PhiRuntimeControllerSetting[];
}) {
  const controllerDefinitionsByType = new Map<string, NonNullable<PhiRuntimeModule["controllerDefinition"]>>([
    [PHI_FORM_CONTROLLER_TYPE, PHI_RUNTIME_FORM_CONTROLLER_DEFINITION],
  ]);
  const requiredModuleIds = new Set<PhiRuntimeModuleId>();

  for (const setting of settings) {
    if (!moduleSet.controllerDescriptorsByType.has(setting.type)) {
      throw new Error(`Runtime controller "${setting.type}" is not owned by an active module.`);
    }
    const moduleId = moduleSet.ownerModuleIdByControllerType.get(setting.type);
    if (moduleId) {
      requiredModuleIds.add(moduleId);
    }
  }

  const runtimeModules = await Promise.all(
    [...requiredModuleIds].map((moduleId) => loadModule(catalog, moduleId)),
  );
  for (const runtimeModule of runtimeModules) {
    if (!hasPhiRuntimeModuleController(runtimeModule) || !runtimeModule.controllerDefinition) {
      throw new Error(`Runtime module "${runtimeModule.moduleId}" does not provide a requested Controller.`);
    }
    controllerDefinitionsByType.set(
      runtimeModule.controllerType,
      runtimeModule.controllerDefinition,
    );
  }

  return controllerDefinitionsByType;
}

export function resolvePhiRuntimeModuleAuthoringDataProviderDescriptors({
  moduleSet,
}: {
  moduleSet: PhiResolvedRuntimeModuleSet;
}) {
  return [...moduleSet.dataProviderDescriptorsByKey.values()].filter(
    (descriptor) => descriptor.authoringMode !== "none",
  );
}

function collectTreeWidgetTypes(trees: readonly PhiResolvedCmsRenderableTree[]) {
  return new Set(trees.flatMap((tree) => tree.contentWidgets.map((widget) => widget.widgetType)));
}

function collectTreeLayoutTypes(trees: readonly PhiResolvedCmsRenderableTree[]) {
  return new Set(trees.flatMap((tree) => tree.layoutNodes.map((layout) => {
    const { pluginKey, typeKey } = splitPhiCmsLayoutNamespacedTypeKey(layout.widgetType);
    return `${pluginKey}/${typeKey}`;
  })));
}

function collectTreeWidgetImplementationModes({
  moduleSet,
  trees,
}: {
  moduleSet: PhiResolvedRuntimeModuleSet;
  trees: readonly PhiResolvedCmsRenderableTree[];
}) {
  const modesByType = new Map<string, Set<PhiRuntimeWidgetImplementationMode>>();
  for (const tree of trees) {
    for (const widget of tree.contentWidgets) {
      const entry = moduleSet.widgetDefinitionsByType.get(widget.widgetType);
      if (!entry) {
        continue;
      }
      const mode = resolvePhiRuntimeWidgetImplementationMode(
        entry.renderPolicies,
        readPhiRuntimeTreeRenderMode(widget.config),
      );
      if (!mode) {
        continue;
      }
      const modes = modesByType.get(widget.widgetType) ?? new Set();
      modes.add(mode);
      modesByType.set(widget.widgetType, modes);
    }
  }
  return modesByType;
}

function collectDataProviderKeysFromValue(
  value: unknown,
  knownProviderKeys: ReadonlySet<PhiRuntimeDataProviderKey>,
  collected: Set<PhiRuntimeDataProviderKey>,
) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectDataProviderKeysFromValue(item, knownProviderKeys, collected);
    }
    return;
  }
  if (!value || typeof value !== "object") {
    return;
  }

  for (const [key, entry] of Object.entries(value)) {
    if (
      key === "providerKey" &&
      typeof entry === "string" &&
      knownProviderKeys.has(entry as PhiRuntimeDataProviderKey)
    ) {
      collected.add(entry as PhiRuntimeDataProviderKey);
    }
    collectDataProviderKeysFromValue(entry, knownProviderKeys, collected);
  }
}

/** The renderer a Collection View's items are drawn by: its own `itemRendererKey`, else its resource's. */
function readPhiCollectionViewItemRendererKey(
  config: Readonly<Record<string, unknown>>,
  moduleSet: Pick<PhiResolvedRuntimeModuleSet, "dataProviderDescriptorsByKey">,
) {
  if (typeof config.itemRendererKey === "string" && config.itemRendererKey) return config.itemRendererKey;
  const source = isPhiRecord(config.source) ? config.source : null;
  const descriptor = typeof source?.providerKey === "string"
    ? moduleSet.dataProviderDescriptorsByKey.get(source.providerKey as PhiRuntimeDataProviderKey)
    : undefined;
  return descriptor?.kind === "collection"
    ? descriptor.resources.find((resource) => resource.resourceKey === source?.resourceKey)?.itemRendererKey ?? null
    : null;
}

export function collectPhiRuntimeDataProviderKeys({
  moduleSet,
  trees,
}: {
  moduleSet: PhiResolvedRuntimeModuleSet;
  trees: readonly PhiResolvedCmsRenderableTree[];
}) {
  /*
   * What the browser mounts. A `record` Provider has no Client half -- it is asked on the server while the
   * page is drawn (`server-helpers/record-source.ts`) -- so a binding to one is no reason to mount anything.
   */
  const knownProviderKeys = new Set(
    [...moduleSet.dataProviderDescriptorsByKey.values()]
      .filter((descriptor) => descriptor.kind !== "record")
      .map((descriptor) => descriptor.key),
  );
  const collected = new Set<PhiRuntimeDataProviderKey>();

  for (const tree of trees) {
    for (const widget of tree.contentWidgets) {
      const definition = moduleSet.widgetDefinitionsByType.get(widget.widgetType)?.definition;
      const widgetConfig = { ...(definition?.defaultConfig ?? {}), ...widget.config };
      collectDataProviderKeysFromValue(
        widgetConfig,
        knownProviderKeys,
        collected,
      );
      for (const providerKey of definition?.requiredDataProviders ?? []) {
        if (knownProviderKeys.has(providerKey)) {
          collected.add(providerKey);
        }
      }
      /*
       * A Collection View the Media renderer draws -- the Media library's own, or another Provider's
       * Collection of Assets whose resource or placement names that renderer -- opens the Media library's
       * picker and its upload wall, which read the library. The renderer is what needs it, so the scan says
       * so here rather than every such resource naming the library's Provider.
       */
      if (
        widget.widgetType === PhiCmsWidgetType.CollectionView &&
        knownProviderKeys.has(PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS.collection) &&
        readPhiCollectionViewItemRendererKey(widgetConfig, moduleSet) === PHI_MEDIA_LIBRARY_ITEM_RENDERER_KEY
      ) {
        collected.add(PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS.collection);
      }
      /*
       * A Markdown text's Table embeds read the Provider their active Module names (TABLES.md), found in its
       * source -- its own or its Content record's. One a code sample quotes mounts a Provider, never a Table.
       */
      if (widget.widgetType === PhiCmsWidgetType.Markdown) {
        const sources = [(widgetConfig as { markdown?: unknown }).markdown, widget.resolvedContent?.textFields.markdown?.source];
        const keys = sources.flatMap((source) => typeof source === "string"
          ? [...source.matchAll(/!\[[^\]\n]*\]\(\s*<?phis:table\/([^\s?#)>]+)/gu)].map((match) => match[1])
          : []);
        for (const key of keys) {
          for (const definition of moduleSet.moduleDefinitionsById.values()) {
            const providerKey = definition.embeddableTables?.find((embed) => embed.key === key)?.source.providerKey;
            if (providerKey && knownProviderKeys.has(providerKey)) collected.add(providerKey);
          }
        }
      }
      if (widget.widgetType === PhiCmsWidgetType.Form) {
        const formId = parsePhiFormWidgetConfig(widgetConfig).formId;
        const form = formId ? moduleSet.formDefinitionsById.get(formId) : null;
        if (form) {
          collectDataProviderKeysFromValue(
            form.descriptor,
            knownProviderKeys,
            collected,
          );
          /*
           * A `media-asset` field reads the Media library through the picker, a `media-assets` field its
           * tiles and picker too, and a field descriptor names no Provider of its own to find it by. The
           * field type is what needs it, so the scan says so once, here, instead of every Form that has
           * one repeating the Provider in its descriptor.
           */
          if (
            listPhiFormFieldsDeep(form.descriptor.fields).some((field) =>
              field.fieldProviderKey === PHI_MEDIA_ASSET_FORM_FIELD_PROVIDER_KEY ||
              field.fieldProviderKey === PHI_MEDIA_ASSETS_FORM_FIELD_PROVIDER_KEY) &&
            knownProviderKeys.has(PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS.collection)
          ) {
            collected.add(PHI_MEDIA_LIBRARY_DATA_PROVIDER_KEYS.collection);
          }
        }
      }
    }
    for (const layout of tree.layoutNodes) {
      const { pluginKey, typeKey } = splitPhiCmsLayoutNamespacedTypeKey(layout.widgetType);
      const definition = moduleSet.layoutDefinitionsByType.get(`${pluginKey}/${typeKey}`)?.definition;
      collectDataProviderKeysFromValue(
        { ...(definition?.defaultConfig ?? {}), ...layout.config },
        knownProviderKeys,
        collected,
      );
    }
  }

  // Provider descriptors may depend on other Providers for semantic metadata,
  // for example enum or binding-field Options Providers. Follow those declared
  // edges transitively after collecting the Providers demanded by the trees.
  const visitedProviderDescriptors = new Set<PhiRuntimeDataProviderKey>();
  const pendingProviderDescriptors = [...collected];
  while (pendingProviderDescriptors.length > 0) {
    const providerKey = pendingProviderDescriptors.shift();
    if (!providerKey || visitedProviderDescriptors.has(providerKey)) continue;
    visitedProviderDescriptors.add(providerKey);
    const descriptor = moduleSet.dataProviderDescriptorsByKey.get(providerKey);
    if (!descriptor) continue;
    const previousSize = collected.size;
    collectDataProviderKeysFromValue(descriptor, knownProviderKeys, collected);
    if (collected.size === previousSize) continue;
    for (const dependencyKey of collected) {
      if (!visitedProviderDescriptors.has(dependencyKey) && !pendingProviderDescriptors.includes(dependencyKey)) {
        pendingProviderDescriptors.push(dependencyKey);
      }
    }
  }

  return collected;
}

/**
 * The Modules the Forms on these Pages need mounted: each Form's owner, and the owner of every field
 * type the Form uses, where that Module is active. A field type is a Module's to offer, and the Form
 * widget mounts that Module's field Providers beside the Form owner's (`PhiFormWidget`).
 */
function collectPhiRuntimeFormModuleIds({
  moduleSet,
  trees,
}: {
  moduleSet: PhiResolvedRuntimeModuleSet;
  trees: readonly PhiResolvedCmsRenderableTree[];
}) {
  const collected = new Set<PhiRuntimeModuleId>();

  for (const tree of trees) {
    for (const widget of tree.contentWidgets) {
      if (widget.widgetType !== PhiCmsWidgetType.Form) {
        continue;
      }
      const definition = moduleSet.widgetDefinitionsByType.get(widget.widgetType)?.definition;
      const config = parsePhiFormWidgetConfig({
        ...(definition?.defaultConfig ?? {}),
        ...widget.config,
      });
      if (!config.formId) {
        continue;
      }
      const form = moduleSet.formDefinitionsById.get(config.formId);
      if (form) {
        collected.add(form.ownerModuleId);
        for (const field of listPhiFormFieldsDeep(form.descriptor.fields)) {
          const fieldOwner = moduleSet.formFieldTypeProviderDescriptorsByKey.get(field.fieldProviderKey)?.ownerModuleId;
          if (fieldOwner) {
            collected.add(fieldOwner);
          }
        }
      }
    }
  }

  return collected;
}

function readRenderIssueDetail(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function reportRenderIssue(issue: PhiCmsRenderIssue, error?: unknown) {
  console.warn("[phi-runtime-modules] CMS renderer unavailable.", {
    issue,
    error,
  });
  return issue;
}

export async function resolvePhiRuntimeRenderRegistry({
  catalog,
  moduleSet,
  trees,
  serverCapabilities,
}: {
  catalog: PhiRuntimeModuleCatalog;
  moduleSet: PhiResolvedRuntimeModuleSet;
  trees: readonly PhiResolvedCmsRenderableTree[];
  serverCapabilities: PhiCapabilitySnapshot | null;
}): Promise<PhiResolvedRuntimeRenderRegistry> {
  const widgetTypes = collectTreeWidgetTypes(trees);
  const widgetImplementationModes = collectTreeWidgetImplementationModes({ moduleSet, trees });
  const layoutTypes = collectTreeLayoutTypes(trees);
  const dataProviderKeys = collectPhiRuntimeDataProviderKeys({ moduleSet, trees });
  const formModuleIds = collectPhiRuntimeFormModuleIds({ moduleSet, trees });

  const renderIssuesByWidgetType = new Map<string, PhiCmsRenderIssue>();
  const runtimeWidgetRenderIssuesByType = new Map<string, PhiCmsRenderIssue>();
  const previewWidgetRenderIssuesByType = new Map<string, PhiCmsRenderIssue>();
  const renderIssuesByLayoutType = new Map<string, PhiCmsRenderIssue>();
  const widgetEntries = [...widgetTypes].flatMap((type) => {
    const entry = moduleSet.widgetDefinitionsByType.get(type);
    if (!entry) {
      const moduleId = moduleSet.installedOwnerModuleIdByWidgetType.get(type) ?? null;
      const bindingResolution = moduleId
        ? moduleSet.unavailableModuleBindings.get(moduleId)
        : null;
      renderIssuesByWidgetType.set(type, reportRenderIssue({
        code: "missing-module",
        kind: "widget",
        type,
        moduleId,
        detail: moduleId
          ? bindingResolution && !bindingResolution.available
            ? `Owner module "${moduleId}" requires unavailable server capabilities: ` +
              `${bindingResolution.missingCapabilities.join(", ") || bindingResolution.diagnosticCode}.`
            : `Installed owner module "${moduleId}" is not active.`
          : "No installed runtime module owns this widget type.",
      }));
      return [];
    }
    return [[type, entry] as const];
  });
  const layoutEntries = [...layoutTypes].flatMap((type) => {
    const entry = moduleSet.layoutDefinitionsByType.get(type);
    if (!entry) {
      const moduleId = moduleSet.installedOwnerModuleIdByLayoutType.get(type) ?? null;
      const bindingResolution = moduleId
        ? moduleSet.unavailableModuleBindings.get(moduleId)
        : null;
      renderIssuesByLayoutType.set(type, reportRenderIssue({
        code: "missing-module",
        kind: "layout",
        type,
        moduleId,
        detail: moduleId
          ? bindingResolution && !bindingResolution.available
            ? `Owner module "${moduleId}" requires unavailable server capabilities: ` +
              `${bindingResolution.missingCapabilities.join(", ") || bindingResolution.diagnosticCode}.`
            : `Installed owner module "${moduleId}" is not active.`
          : "No installed runtime module owns this layout type.",
      }));
      return [];
    }
    return [[type, entry] as const];
  });
  const usedModuleIds = new Set<PhiRuntimeModuleId>([
    ...widgetEntries.map(([, entry]) => entry.ownerModuleId),
    ...layoutEntries.map(([, entry]) => entry.ownerModuleId),
    ...formModuleIds,
  ]);
  const dataProviderDescriptorsByKey = new Map(
    [...dataProviderKeys].flatMap((providerKey) => {
      const descriptor = moduleSet.dataProviderDescriptorsByKey.get(providerKey);
      return descriptor ? [[providerKey, descriptor] as const] : [];
    }),
  );

  const runtimeWidgetEntries = widgetEntries.filter(([type]) =>
    widgetImplementationModes.get(type)?.has("runtime")
  );
  const previewWidgetEntries = widgetEntries.filter(([type]) =>
    widgetImplementationModes.get(type)?.has("preview")
  );

  const loadRuntimeWidgetEntries = async (
    entries: typeof widgetEntries,
    issues: Map<string, PhiCmsRenderIssue>,
  ) => Promise.all(entries.map(async ([type, entry]) => {
    try {
      const plugin = await loadRuntimeWidgetPlugin(entry);
      const loadedType = `${plugin.pluginKey}/${plugin.typeKey}`;
      if (loadedType !== type) {
        throw new Error(`Runtime Widget loader for "${type}" returned "${loadedType}".`);
      }
      return [type, plugin] as const;
    } catch (error) {
      issues.set(type, reportRenderIssue({
        code: "renderer-load-failed",
        kind: "widget",
        type,
        moduleId: entry.ownerModuleId,
        detail: readRenderIssueDetail(error),
      }, error));
      return null;
    }
  }));
  const loadPreviewWidgetEntries = async (
    entries: typeof widgetEntries,
    issues: Map<string, PhiCmsRenderIssue>,
  ) => Promise.all(entries.map(async ([type, entry]) => {
    try {
      const plugin = await loadPreviewWidgetPlugin(entry);
      const loadedType = `${plugin.pluginKey}/${plugin.typeKey}`;
      if (loadedType !== type) {
        throw new Error(`Preview Widget loader for "${type}" returned "${loadedType}".`);
      }
      return [type, plugin] as const;
    } catch (error) {
      issues.set(type, reportRenderIssue({
        code: "renderer-load-failed",
        kind: "widget",
        type,
        moduleId: entry.ownerModuleId,
        detail: readRenderIssueDetail(error),
      }, error));
      return null;
    }
  }));

  const [runtimeWidgetPluginResults, previewWidgetPluginResults, layoutPluginResults] = await Promise.all([
    loadRuntimeWidgetEntries(runtimeWidgetEntries, runtimeWidgetRenderIssuesByType),
    loadPreviewWidgetEntries(previewWidgetEntries, previewWidgetRenderIssuesByType),
    Promise.all(layoutEntries.map(async ([type, entry]) => {
      try {
        const plugin = await loadLayoutPlugin(entry);
        const loadedType = `${plugin.pluginKey}/${plugin.typeKey}`;
        if (loadedType !== type) {
          throw new Error(`Layout loader for "${type}" returned "${loadedType}".`);
        }
        return [type, plugin] as const;
      } catch (error) {
        renderIssuesByLayoutType.set(type, reportRenderIssue({
          code: "renderer-load-failed",
          kind: "layout",
          type,
          moduleId: entry.ownerModuleId,
          detail: readRenderIssueDetail(error),
        }, error));
        return null;
      }
    })),
  ]);

  const runtimeWidgetPluginsByType = new Map<string, PhiCmsRuntimeWidgetPlugin<unknown>>(
    runtimeWidgetPluginResults.filter((entry): entry is NonNullable<typeof entry> => entry != null),
  );
  const previewWidgetPluginsByType = new Map<string, PhiCmsPreviewWidgetPlugin<unknown>>(
    previewWidgetPluginResults.filter((entry): entry is NonNullable<typeof entry> => entry != null),
  );
  const layoutPluginsByType = new Map(
    layoutPluginResults.filter((entry): entry is NonNullable<typeof entry> => entry != null),
  );
  const uiProviderModuleIds = new Set(
    [...usedModuleIds].filter((moduleId) => catalog.get(moduleId)?.uiProvider === true),
  );

  return {
    runtimeModuleCatalog: catalog,
    serverCapabilities,
    runtimeWidgetPluginsByType,
    previewWidgetPluginsByType,
    layoutPluginsByType,
    widgetRenderPoliciesByType: new Map(
      widgetEntries.map(([type, entry]) => [type, entry.renderPolicies]),
    ),
    layoutRenderPoliciesByType: new Map(
      layoutEntries.map(([type, entry]) => [type, entry.renderPolicies]),
    ),
    widgetAccessPoliciesByType: new Map(
      widgetEntries.map(([type, entry]) => [
        type,
        entry.accessPolicy ?? PHI_VIEWER_ACCESS_ANYONE,
      ]),
    ),
    layoutAccessPoliciesByType: new Map(
      layoutEntries.map(([type, entry]) => [
        type,
        entry.accessPolicy ?? PHI_VIEWER_ACCESS_ANYONE,
      ]),
    ),
    roleProviderIdByWidgetType: new Map(
      widgetEntries.map(([type, entry]) => [
        type,
        moduleSet.moduleDefinitionsById.get(entry.ownerModuleId)?.serverBinding.providerId as PhiRoleProviderId,
      ]),
    ),
    roleProviderIdByLayoutType: new Map(
      layoutEntries.map(([type, entry]) => [
        type,
        moduleSet.moduleDefinitionsById.get(entry.ownerModuleId)?.serverBinding.providerId as PhiRoleProviderId,
      ]),
    ),
    renderIssuesByWidgetType,
    runtimeWidgetRenderIssuesByType,
    previewWidgetRenderIssuesByType,
    renderIssuesByLayoutType,
    ownerModuleIdByWidgetType: new Map(widgetEntries.map(([type, entry]) => [type, entry.ownerModuleId])),
    widgetSlotSizePoliciesByType: new Map(
      widgetEntries.map(([type, entry]) => [type, entry.definition.slotSizePolicy]),
    ),
    widgetSurfacePoliciesByType: new Map(
      widgetEntries.flatMap(([type, entry]) => {
        const policy = entry.definition.surface;
        return policy == null || policy === "none" ? [] : [[type, policy] as const];
      }),
    ),
    /*
     * What a Widget states about its own block, for the nodes that state nothing.
     *
     * A Widget's `defaultConfig` reaches a node two ways today: the Builder writes it into the node it
     * creates, and the Inspector reads it under the node it edits. A Preset tree reaches it neither way
     * -- its nodes are written by hand -- so a Form placed by a Preset rendered without the reading
     * measure its Widget declares, while the same Form dropped in the Builder carried it. The third
     * reader is the slot frame, and this is what it reads.
     *
     * Only the block base, taken with `stripRenderableBlockDefaults`, which is exactly "what this block
     * says beyond the house answer": a size, a cap, a ground, a border. A Widget's own fields stay out
     * -- a Segmented's field key, an Icon's glyph, a Table's source are answered by its parser where a
     * node is silent, and inheriting those would change what a Preset means rather than how wide it is.
     */
    widgetBlockDefaultsByType: new Map(
      widgetEntries.flatMap(([type, entry]) => {
        const defaults = stripRenderableBlockDefaults(
          entry.definition.defaultConfig as Partial<PhiRenderableBlockBase> | null | undefined,
        );
        return Object.keys(defaults).length > 0 ? [[type, defaults] as const] : [];
      }),
    ),
    ownerModuleIdByLayoutType: new Map(layoutEntries.map(([type, entry]) => [type, entry.ownerModuleId])),
    uiProviderModuleIds,
    activeModuleIds: moduleSet.activeModuleIds,
    ownerModuleIdByFormFieldTypeKey: moduleSet.installedOwnerModuleIdByFormFieldTypeKey,
    /*
     * Every active Module's published facts, whether or not its Widgets happen to be on this page.
     *
     * The Module that owns the Login form is not the one that owns the Widget rendering it, so keying
     * this off what the tree uses would leave the Site's own sign-in configuration unanswerable.
     */
    featureResolverLoadersByNamespace: new Map(
      [...moduleSet.moduleDefinitionsById.keys()].flatMap((moduleId) => {
        const features = catalog.get(moduleId)?.features;
        return features ? [[features.namespace, features.load] as const] : [];
      }),
    ),
    /*
     * Every active Module's record Providers, for the reason the features are keyed off the active set: a
     * binding names a Provider, not the Module whose Widget it sits in.
     */
    recordProviderLoadersByKey: new Map(
      [...moduleSet.moduleDefinitionsById.keys()].flatMap((moduleId) =>
        (catalog.get(moduleId)?.recordProviders ?? []).map((provider) => [provider.key, provider.load] as const)),
    ),
    recordFieldsLoadersByKey: new Map(
      [...moduleSet.moduleDefinitionsById.keys()].flatMap((moduleId) =>
        (catalog.get(moduleId)?.recordProviders ?? []).flatMap((provider) =>
          provider.loadFields ? [[provider.key, provider.loadFields] as const] : [])),
    ),
    recordSamplesLoadersByKey: new Map(
      [...moduleSet.moduleDefinitionsById.keys()].flatMap((moduleId) =>
        (catalog.get(moduleId)?.recordProviders ?? []).flatMap((provider) =>
          provider.loadSamples ? [[provider.key, provider.loadSamples] as const] : [])),
    ),
    recordDeclarationsByKey: buildPhiRecordDeclarationsByKey(
      [...moduleSet.moduleDefinitionsById.keys()].flatMap((moduleId) => {
        const entry = catalog.get(moduleId);
        return entry ? [entry] : [];
      }),
    ),
    dataProviderDescriptorsByKey,
    formDefinitionsById: moduleSet.formDefinitionsById,
  };
}
