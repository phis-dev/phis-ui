import { normalizePhiFormKey } from "../../helpers/form-id";
import type { ReactNode } from "react";
import type { PhiBlockRuntime } from "../../types";
import type { PhiCmsRuntimeRenderRegistry } from "../../types/cms-plugins";
import { phiRuntime } from "../../server-helpers/phi-runtime";
import { getResolvedFormDefinition } from "../../gateway/form-registry";
import type { PhiFormRenderOptions } from "./form-resolution";
import { resolvePhiFormFieldLabels } from "./form-field-labels";
import { resolvePhiFormLabels } from "./form-resolution";
import { createPhiRuntimeFormControllerAddress } from "./runtime-form-controller-address";
import type { PhiFormWidgetFrameProps } from "./phi-form-widget-frame";
import { PhiRuntimeModuleRenderClientHost } from "../runtime/runtime-module-render-client-manifest";
import { PhiRuntimeRenderClientType } from "../../constants/runtime-render-client-types";
import type { PhiFormId } from "../../types/form-id";
import { readPhiFormFieldProviderModules } from "./form-field-provider-modules";
import { resolvePhiFormAddonId, resolvePhiFormMediaLimits } from "./form-media-limits";
import type { PhiCmsFormWidgetConfig } from "./form-widget-config";
import { resolvePhiFormHouseMaxWidth, resolvePhiFormText } from "./form-descriptor-contract";
import { PHI_FORM_DEFAULT_SUBMIT_LABEL } from "../../types/form-descriptor";
import { PHI_COMMON_CONTROL_DEFAULT_LABELS } from "../widgets/label-types/common-controls";
import {
  readPhiRuntimeConditionValue,
  type PhiRuntimeFeatureState,
} from "../../types/runtime-condition";
import { PhiRuntimeModuleUiProviderHost } from "../runtime/runtime-module-ui-provider-client-manifest";
import { PhiRuntimeModuleClientDoors } from "../runtime/runtime-module-client-doors";
import { textNamesPhiRuntimeModule } from "../runtime/runtime-module-names";

export type PhiFormWidgetProps = {
  runtime: Pick<PhiBlockRuntime, "site" | "locale"> &
    Partial<Pick<PhiBlockRuntime, "area">>;
  registry: Pick<
    PhiCmsRuntimeRenderRegistry,
    | "formDefinitionsById"
    | "uiProviderModuleIds"
    | "activeModuleIds"
    | "ownerModuleIdByFormFieldTypeKey"
    | "runtimeModuleCatalog"
    | "serverCapabilities"
  >;
  formId: PhiFormId;
  formInstanceKey?: string | number | null;
  config?: PhiCmsFormWidgetConfig;
  /** What the active Modules published about this Site, as the renderer already resolved it. */
  features?: PhiRuntimeFeatureState | null;
};

export async function PhiFormWidget({
  runtime,
  registry,
  formId,
  formInstanceKey,
  config,
  features = null,
}: PhiFormWidgetProps) {
  const normalizedFormId = normalizePhiFormKey(formId);
  if (!normalizedFormId) {
    return null;
  }

  const rt = phiRuntime(runtime);
  const resolvedForm = await getResolvedFormDefinition({
    apiBaseUrl: rt.apiBaseUrl,
    internalToken: rt.internalToken,
    siteKey: runtime.site.key,
    formId: normalizedFormId,
    presetDefinitions: [...registry.formDefinitionsById.values()],
  });

  if (!resolvedForm) {
    throw new Error(`Form "${normalizedFormId}" is not available from the active runtime modules.`);
  }

  const renderOptions: PhiFormRenderOptions = {
    config: config?.formConfig,
    formControllerAddress: createPhiRuntimeFormControllerAddress(
      formInstanceKey ?? `form-${normalizedFormId}`,
    ),
    formInstanceKey: String(formInstanceKey ?? `form-${normalizedFormId}`),
  };

  const ownerModuleId = resolvedForm.definition.ownerModuleId;
  const hasUiProvider = registry.uiProviderModuleIds.has(ownerModuleId);

  /*
   * A field type belongs to a Module, and the Form is not always that Module's own: the Media library's
   * `media-asset` field stands in Forms of any Module. So the widget reads whose field types this Form
   * uses and mounts those Modules' UI providers beside the Form owner's -- each wraps only this Form's
   * subtree, and composes with the one outside it. A Module that is not active in this Area has nothing
   * to mount; its fields are marked, and the Form says so in their place (`unavailableFieldKeys`).
   */
  const { providerModuleIds: fieldProviderModuleIds, unavailableFieldKeys } = readPhiFormFieldProviderModules({
    fields: resolvedForm.definition.descriptor.fields,
    formOwnerModuleId: ownerModuleId,
    ownerModuleIdByFieldTypeKey: registry.ownerModuleIdByFormFieldTypeKey,
    activeModuleIds: registry.activeModuleIds,
    uiProviderModuleIds: registry.uiProviderModuleIds,
  });

  // What the Add-on behind the Form's Module takes as Media, for its Media fields (FORMS.md).
  const mediaLimits = resolvePhiFormMediaLimits(registry, ownerModuleId);
  // The Add-on behind the Form's Module, for fields that ask Core about its credentials.
  const addonId = resolvePhiFormAddonId(registry, ownerModuleId);

  /*
   * Both reads happen here, on the server, and both are the form's own: what it is called, and what it
   * already knows. Asking for either after hydration is a blank card for as long as the page takes to
   * become interactive, which is the wait a visitor reads as a slow site.
   */
  const renderContext = { runtime, resolvedForm, options: renderOptions };
  const [fieldLabels, formLabels, loadedInitialValues] = await Promise.all([
    resolvePhiFormFieldLabels(renderContext, resolvedForm.definition.descriptor),
    resolvePhiFormLabels(renderContext),
    resolvedForm.definition.loadInitialValues?.(renderContext) ?? null,
  ]);
  // What the field types say for themselves, under what the Form says for itself -- and then what the Site says.
  const loadedForm = { descriptor: resolvedForm.definition.descriptor, labels: { ...fieldLabels, ...formLabels } };
  const { descriptor, labels } = await resolvedForm.definition.adaptForm?.(renderContext, loadedForm) ?? loadedForm;

  /*
   * A link is offered only where it leads somewhere that exists: a Site with registration switched off
   * has no account to create. The fact is read from the same published Module state a node condition
   * reads, so the two cannot disagree about what this Site offers.
   */
  const resolvedLinks = (config?.links ?? []).flatMap((link) => {
    if (link.requiresFeature && !readPhiRuntimeConditionValue(features, link.requiresFeature)) {
      return [];
    }
    const label = labels[`actions.${link.key}Label`];
    return label ? [{ key: link.key, label, href: link.href, ...(link.carryNext ? { carryNext: true } : {}) }] : [];
  });

  /*
   * Every form body is wrapped the same way, and no body carries a submit or a way out: a body offers
   * a way to submit. Whether a button is drawn is this placement's `submit`; what it says and which
   * tracks it stands on are the descriptor's, resolved here where the form's labels already are.
   */
  const submitDescriptor = descriptor.submit;
  const submit = config?.submit === "inline"
    ? {
        label: resolvePhiFormText(
          submitDescriptor?.label ?? PHI_FORM_DEFAULT_SUBMIT_LABEL,
          labels,
          config.formConfig,
        ),
        align: submitDescriptor?.align ?? "start",
        ...(submitDescriptor?.control ? { control: submitDescriptor.control } : {}),
      }
    : null;
  /*
   * The extra buttons of the submit's row, with their words settled here: the placement's own, else the
   * action's (`PHI_COMMON_CONTROL_DEFAULT_LABELS`). They are drawn only with the submit.
   */
  const actions = config?.submit === "inline"
    ? (config.actions ?? []).map((action) => {
        const common = action.action ? PHI_COMMON_CONTROL_DEFAULT_LABELS.actions[action.action] : null;
        const variant = action.variant ?? common?.variant;
        return {
          key: action.key,
          // `readPhiFormWidgetActions` refuses an action with neither words nor a common action.
          label: action.label || common!.label,
          ...(action.icon ? { icon: action.icon } : {}),
          ...(variant ? { variant } : {}),
          ...(common?.danger ? { danger: true } : {}),
        };
      })
    : [];
  const wrapFormUiProvider = (node: ReactNode) => {
    const frameProps: PhiFormWidgetFrameProps = {
      submit,
      card: config?.card ?? null,
      // The placement's cap, or the house measure for this Form's columns (FORMS.md, "Form Widget").
      maxFormWidth: config?.maxFormWidth ?? resolvePhiFormHouseMaxWidth(descriptor),
      links: resolvedLinks,
      ...(actions.length > 0 ? { actions, signalRoutes: config?.signalRoutes?.emits ?? null } : {}),
      layout: descriptor.layout,
      ...(config?.controlSize ? { size: config.controlSize } : {}),
      children: node,
    };
    const framed = (
      <PhiRuntimeModuleRenderClientHost
        type={PhiRuntimeRenderClientType.FormWidgetFrame}
        componentProps={frameProps}
      />
    );
    const providerModuleIds = [
      ...(hasUiProvider ? [ownerModuleId] : []),
      ...fieldProviderModuleIds,
    ];
    return providerModuleIds.reduceRight<ReactNode>(
      (children, moduleId) => (
        <PhiRuntimeModuleUiProviderHost moduleId={moduleId}>{children}</PhiRuntimeModuleUiProviderHost>
      ),
      framed,
    );
  };

  /*
   * The Client doors of the Modules this Form reaches: its owner, the owners of its field types, and every
   * Module its descriptor names -- an options Provider of the Shop in a field of a Core Form. The Page that
   * places the Form names only the Form, so the Form opens them for its own subtree.
   */
  const descriptorText = JSON.stringify(descriptor);
  const clientModuleIds = [...registry.activeModuleIds].filter((moduleId) =>
    moduleId === ownerModuleId ||
    fieldProviderModuleIds.includes(moduleId) ||
    textNamesPhiRuntimeModule(descriptorText, moduleId));

  return <PhiRuntimeModuleClientDoors moduleIds={clientModuleIds}>{wrapFormUiProvider(
    <PhiRuntimeModuleRenderClientHost
      type={PhiRuntimeRenderClientType.FormDescriptor}
      componentProps={{
        descriptor: descriptor,
        labels,
        loadedInitialValues,
        formId: resolvedForm.definition.formId,
        formControllerAddress: renderOptions.formControllerAddress,
        widgetConfig: config,
        ...(unavailableFieldKeys.length > 0 ? { unavailableFieldKeys } : {}),
        ...(mediaLimits ? { mediaLimits } : {}),
        ...(addonId ? { addonId } : {}),
      }}
    />
  )}</PhiRuntimeModuleClientDoors>;
}
