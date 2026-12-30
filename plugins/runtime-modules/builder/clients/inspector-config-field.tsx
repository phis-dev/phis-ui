"use client";

import { Fragment, createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  readPhiTableSurfaceChoice,
  writePhiTableSurfaceChoice,
} from "../../../../components/tables/phi-table-surface-choice";
import { PhiBackgroundControl, type PhiBackgroundControlProps } from "../../../../components/controls/phi-background-control";
import { readPhiDotPath, splitPhiDotPath, writePhiDotPath } from "../../../../helpers/dot-path";
import { PhiCheckboxGroupControl } from "../../../../components/controls/phi-checkbox-group-control";
import { PhiDividerControl } from "../../../../components/controls/phi-divider-control";
import { usePhiConfig } from "../../../../components/root/phi-config-provider";

import type {
  PhiCmsConfigField,
  PhiCmsConfigFieldOptionPresets,
  PhiRuntimeModuleDataProviderDescriptor,
} from "../../../../types/cms-plugins";
import type { PhiCalendarAdapterDescriptor } from "../../../../types/calendar";
import type { PhiVideoProviderDescriptor } from "../../../../types/video";
import type { PhiRecordFieldDescriptor } from "../../../../types/record-provider";
import {
  PHI_INSPECTOR_RECORD_FIELD_NONE,
  buildPhiInspectorRecordFieldOptions,
  readPhiInspectorRecordFieldChoice,
} from "./inspector-record-field-options";
import { readPhiLengthValue, type PhiRenderableBlockSize } from "../../../../types";
import {
  normalizePhiPaddingWidgetConfig,
  type PhiCmsPaddingWidgetConfig,
} from "../../../../types/cms-config";
import { PhiColorFieldControl } from "../../../../components/controls/phi-color-field-control";
import type { PhiColorPickerLabels } from "../../../../components/widgets/label-types/color-picker";
import type { PhiIconPickerControlLabels } from "../../../../components/widgets/label-types/icon-picker";
import {
  PhiInspectorLinkTargetFieldControl,
} from "./inspector-link-target-field";
import { PhiInspectorImageFieldControl } from "./inspector-image-field";
import { PHI_RADIUS_CONTROL_DEFAULT_LABELS, PhiBoundRadiusControl } from "../../../../components/controls/phi-bound-radius-control";
import { PhiDimensionControl } from "../../../../components/controls/phi-dimension-control";
import { PhiLengthControl } from "../../../../components/controls/phi-length-control";
import {
  parsePhiControlOptionsProviderConfig,
  type PhiControlOption,
} from "../../../../components/controls/phi-control-options";
import { usePhiControlOptionsProvider } from "../../../../components/controls/phi-options-provider";
import { PhiCascaderControl } from "../../../../components/controls/phi-cascader-control";
import {
  PHI_INSPECTOR_CHOICE_CASCADER_ROOT,
  PHI_INSPECTOR_CHOICE_CASCADER_SEPARATOR,
  buildPhiInspectorChoiceCascader,
  readPhiInspectorChoiceCascaderPath,
  readPhiInspectorChoiceCascaderValue,
} from "./inspector-choice-cascader";
import { PhiTextControl } from "../../../../components/controls/phi-text-control";
import { PhiNumberControl } from "../../../../components/controls/phi-number-control";
import { PhiMultiSelectControl } from "../../../../components/controls/phi-multi-select-control";
import { PhiSelectControl } from "../../../../components/controls/phi-select-control";
import { PhiSwitchControl } from "../../../../components/controls/phi-switch-control";
import { PhiSliderControl } from "../../../../components/controls/phi-slider-control";
import { PhiButtonControl } from "../../../../components/controls/phi-button-control";
import { PhiWidgetIconPickerButton } from "../../../../components/widgets/client/shared/phi-widget-icon-picker";
import { usePhiWidgetScaffoldPopup } from "../../../../components/widgets/client/shared/phi-widget-scaffold-popup";
import { PhiDialogControl } from "../../../../components/controls/phi-dialog-control";
import { PhiIcon } from "../../../../components/shell/phi-icon";
import { PhiPaddingControl } from "../../../../components/controls/phi-padding-control";
import type { PhiPaddingWidgetLabels } from "../../../../components/widgets/label-types/padding";
import type { PhiBackgroundWidgetLabels } from "../../../../components/widgets/label-types/background";
import type { PhiBorderWidgetLabels } from "../../../../components/widgets/label-types/border";
import { PHI_INSPECTOR_FIELD_LABEL_WIDTH, PhiInspectorDialogContext, PhiInspectorFieldRow } from "../../../../components/widgets/inspector-field-row";
import { PhiSurfaceControl } from "../../../../components/controls/phi-surface-control";
import type { PhiBackgroundOverlay } from "../../../../components/widgets/config/background";
import { readPhiSurface } from "../../../../types/surface";
import {
  readInspectorChoiceMultiValue,
  readInspectorChoiceSingleValue,
} from "./inspector-choice-values";
import { PhiFlexControl } from "../../../../components/controls/phi-flex-control";
import { PhiTypographyControl } from "../../../../components/controls/phi-typography-control";
import { PhiDescriptionHint } from "../../../../components/controls/phi-description-tooltip-icon";
import { isPhiRecord } from "../../../../helpers/is-record";
import type { PhiTextTranslation } from "../../../../helpers/text-translation";
import { PhiAlertControl } from "../../../../components/controls/phi-alert-control";
import { resolvePhiInspectorConditionGroupWrite } from "./inspector-condition-group";
import type { PhiSignalAddress } from "../../../../types/signals";
import {
  PHI_INSPECTOR_WIDGET_DEFAULT_LABELS,
  type PhiInspectorFieldLabels,
} from "../../../../components/widgets/label-types/inspector";

export type PhiInspectorWidgetReferenceOption = {
  value: string;
  label: string;
  widgetType: string;
};

type PhiInspectorChoiceField = Exclude<Extract<PhiCmsConfigField, { type: "choice" }>, { valueType: "number" }>;
type PhiInspectorNumberChoiceField = Extract<PhiCmsConfigField, { type: "choice"; valueType: "number" }>;
type PhiInspectorCollectionField = Extract<PhiCmsConfigField, { type: "collection" }>;
const PHI_STATIC_OPTIONS_PROVIDER_VALUE = "__phi_static_options__";

export function renderPhiInspectorSettingsRow(label: ReactNode, control: ReactNode, key?: string) {
  return (
    <PhiInspectorFieldRow key={key} label={label}>{control}</PhiInspectorFieldRow>
  );
}

/**
 * A switch in the Inspector's two columns: its label on the left, the switch in the control column.
 *
 * A switch drawn with its own inline label instead lands in the label column and
 * stands out of line with every switch above it.
 *
 * The row's label is one control height tall and the switch is shorter, so left to the row's top
 * alignment it sat above the text's centre line. Centred in the same height it sits where the Corner
 * radius header puts its switch, and the switches of a Widget line up.
 */
/*
 * A slider moved by hand writes once, where it is let go: the Builder's history records the change and
 * not every step of the drag. While it moves it shows its own position, which the stored value does not
 * have yet.
 */
function PhiInspectorSliderField({
  value,
  min,
  max,
  step,
  suffix,
  disabled,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  disabled?: boolean;
  onCommit: (value: number) => void;
}) {
  const [dragged, setDragged] = useState<number | null>(null);
  return (
    <PhiFlexControl align="center" style={{ minHeight: "var(--phi-control-height)", width: "100%" }}>
      <PhiSliderControl
        value={dragged ?? value}
        min={min}
        max={max}
        step={step}
        {...(suffix ? { tooltipSuffix: suffix } : {})}
        disabled={disabled}
        style={{ width: "100%", marginInline: 6 }}
        onChange={setDragged}
        onChangeComplete={(next) => {
          setDragged(null);
          if (next !== value) onCommit(next);
        }}
      />
    </PhiFlexControl>
  );
}

function renderPhiInspectorSwitchRow({
  key,
  label,
  checked,
  disabled,
  onChange,
}: {
  key: string;
  label: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  return renderPhiInspectorSettingsRow(
    label,
    <PhiFlexControl align="center" style={{ minHeight: "var(--phi-control-height)" }}>
      <PhiSwitchControl checked={checked} disabled={disabled || !onChange} {...(onChange ? { onChange } : {})} />
    </PhiFlexControl>,
    key,
  );
}

/**
 * How a node that translates its own text does it, in the Inspector's two columns: automatically, only in
 * translations that exist, or not at all. One row for a Widget and a Layout alike, because the answer is
 * the node's flags and not a field of either.
 */
export function renderPhiInspectorTranslationRow({
  value,
  labels = PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.fields,
  disabled,
  onChange,
}: {
  value: PhiTextTranslation;
  labels?: PhiInspectorFieldLabels;
  disabled?: boolean;
  onChange?: (translation: PhiTextTranslation) => void;
}) {
  return renderPhiInspectorSettingsRow(
    <>
      {labels.translateText} <PhiDescriptionHint description={labels.translateTextHint} />
    </>,
    <PhiSelectControl<"automatic" | "stored" | "never">
      options={[
        { value: "automatic", label: labels.translateAutomatic },
        { value: "stored", label: labels.translateStored },
        { value: "never", label: labels.translateNever },
      ]}
      value={value === "stored" ? "stored" : value ? "automatic" : "never"}
      disabled={disabled || !onChange}
      style={{ width: "100%" }}
      onChange={(next) => onChange?.(next === "stored" ? "stored" : next !== "never")}
    />,
    "translate-text",
  );
}

function renderPhiInspectorSettingsBlock(label: ReactNode, control: ReactNode, key?: string) {
  return (
    <PhiFlexControl key={key} vertical gap={8} style={{ width: "100%", minWidth: 0 }}>
      <PhiTypographyControl>{label}</PhiTypographyControl>
      {control}
    </PhiFlexControl>
  );
}

/** The field's label, with its description behind it as (i), the way a labelled Control carries one. */
function renderPhiInspectorConfigFieldLabel(field: PhiCmsConfigField): ReactNode {
  const label = field.required ? `${field.label} *` : field.label;
  return field.description ? (
    <>
      {label} <PhiDescriptionHint description={field.description} />
    </>
  ) : label;
}

function renderPhiInspectorConfigFieldControl(field: PhiCmsConfigField, control: ReactNode) {
  return renderPhiInspectorSettingsRow(renderPhiInspectorConfigFieldLabel(field), control, field.key);
}

function renderPhiInspectorConfigFieldBlock(field: PhiCmsConfigField, control: ReactNode) {
  /*
   * A block under a divider that already names it says so once: the divider is its label. A block with
   * no label at all is one whose divider above it says what it is about.
   */
  if (field.label === "" || (field.heading != null && field.heading === field.label)) {
    return <PhiFlexControl key={field.key} vertical style={{ width: "100%", minWidth: 0 }}>{control}</PhiFlexControl>;
  }
  return renderPhiInspectorSettingsBlock(renderPhiInspectorConfigFieldLabel(field), control, field.key);
}

/**
 * A `slot-texts` field: a line for each slot the author can see, named as the slot is on the canvas.
 *
 * Only the Layout Inspector draws it, because only it knows which slots are occupied and what they are
 * called; the generic field body has neither. A cleared line keeps its place in the list, so the slots
 * after it keep theirs, and trailing empties are dropped the way the parser drops them.
 */
export function renderPhiInspectorSlotTextsField({
  field,
  value,
  slots,
  disabled,
  onChange,
}: {
  field: Extract<PhiCmsConfigField, { type: "slot-texts" }>;
  value: unknown;
  slots: readonly { slotIndex: number; label: string }[];
  disabled: boolean;
  onChange?: (patch: Record<string, unknown>) => void;
}) {
  if (slots.length === 0) return null;
  const current = Array.isArray(value) ? value.map((item) => (typeof item === "string" ? item : "")) : [];
  const write = (slotIndex: number, text: string) => {
    const next = current.slice();
    while (next.length <= slotIndex) next.push("");
    next[slotIndex] = text;
    while (next.length > 0 && !next[next.length - 1]?.trim()) next.pop();
    onChange?.({ [field.key]: next.length > 0 ? next : undefined });
  };
  return (
    <Fragment key={field.key}>
      <PhiDividerControl titlePlacement="start" style={{ marginBlock: 0 }}>{field.heading ?? field.label}</PhiDividerControl>
      {slots.map((slot) =>
        renderPhiInspectorSettingsRow(
          slot.label,
          <PhiTextControl
            value={current[slot.slotIndex] ?? ""}
            disabled={disabled || !onChange}
            style={{ width: "100%" }}
            onChange={(nextValue) => write(slot.slotIndex, nextValue ?? "")}
          />,
          `${field.key}:${slot.slotIndex}`,
        ))}
    </Fragment>
  );
}

export function isPhiInspectorConfigFieldVisible(
  field: PhiCmsConfigField,
  config: Record<string, unknown>,
  /** The config holding the collection `config` is an entry of; a `parent` rule outside one reads nothing. */
  parentConfig: Record<string, unknown> | null = null,
) {
  if (field.editorPlacement === "toolbar" || field.editorPlacement === "geometry") {
    return false;
  }

  const rules = field.visibleWhen == null
    ? []
    : Array.isArray(field.visibleWhen) ? field.visibleWhen : [field.visibleWhen];
  return rules.every((rule) => {
    /* An empty list is no answer, the way an absent key is not: a Button with no routes left emits none. */
    const source = rule.scope === "parent" ? parentConfig : config;
    const raw = source ? readPhiInspectorConfigPathValue(source, rule.field) : undefined;
    const value = Array.isArray(raw) && raw.length === 0 ? null : raw ?? null;
    if ("equals" in rule && value !== rule.equals) return false;
    if ("notEquals" in rule && value === rule.notEquals) return false;
    return true;
  });
}

/**
 * The value a field shows while a choice beside it answers for it, or `null` when the field is the
 * author's. See `PhiCmsConfigFieldOptionPresets`.
 */
export function resolvePhiInspectorFieldLock(
  field: PhiCmsConfigField,
  fields: readonly PhiCmsConfigField[],
  config: Record<string, unknown>,
): { value: unknown } | null {
  for (const candidate of fields) {
    if (candidate.type !== "choice" || !candidate.optionPresets?.locks.includes(field.key)) continue;
    const chosen = readPhiInspectorConfigPathValue(config, candidate.key);
    if (typeof chosen !== "string" || !chosen) continue;
    return { value: candidate.optionPresets.values[chosen]?.[field.key] };
  }
  return null;
}

/*
 * What choosing an option writes besides itself. The locked fields are dropped while an option answers
 * for them and handed back filled when none does; the prefilled ones are written once and left alone.
 */
function buildPhiInspectorOptionPresetPatch(
  presets: PhiCmsConfigFieldOptionPresets | undefined,
  previous: unknown,
  next: unknown,
): Record<string, unknown> {
  if (!presets) return {};
  if (typeof next === "string" && next) {
    const values = presets.values[next] ?? {};
    return {
      ...Object.fromEntries(presets.locks.map((key) => [key, undefined])),
      ...Object.fromEntries((presets.prefills ?? []).map((key) => [key, values[key]])),
    };
  }
  if (typeof previous === "string" && previous) {
    const values = presets.values[previous] ?? {};
    return Object.fromEntries(presets.locks.map((key) => [key, values[key]]));
  }
  return {};
}

export function readPhiInspectorConfigPathValue(
  config: Record<string, unknown> | null | undefined,
  path: string,
): unknown {
  return readPhiDotPath(config, path);
}

export function buildPhiInspectorConfigPathPatch(
  config: Record<string, unknown>,
  patch: Record<string, unknown>,
) {
  let nextConfig = config;
  const rootKeys = new Set<string>();
  for (const [path, value] of Object.entries(patch)) {
    const rootKey = splitPhiDotPath(path)[0];
    if (!rootKey) {
      continue;
    }
    rootKeys.add(rootKey);
    nextConfig = writePhiDotPath(nextConfig, path, value);
  }
  return Object.fromEntries([...rootKeys].map((rootKey) => [rootKey, nextConfig[rootKey]]));
}

function resolveInspectorSizeValue(value: unknown) {
  return typeof value === "number" || typeof value === "string" ? value : undefined;
}

function resolvePhiInspectorDimensionValue(value: unknown): PhiRenderableBlockSize | null {
  if (typeof value === "number" || typeof value === "string") {
    return {
      width: value,
    };
  }

  if (!isPhiRecord(value)) {
    return null;
  }

  const width = resolveInspectorSizeValue((value as Record<string, unknown>).width);
  const height = resolveInspectorSizeValue((value as Record<string, unknown>).height);

  if (width == null && height == null) {
    return null;
  }

  return {
    ...(width == null ? {} : { width }),
    ...(height == null ? {} : { height }),
  };
}

function resolveInspectorColorMode(
  mode: Extract<PhiCmsConfigField, { type: "color" }>["mode"],
): "single" | "gradient" | "both" {
  if (mode === "gradient") {
    return "gradient";
  }

  if (mode === "both") {
    return "both";
  }

  return "single";
}

function readPhiInspectorCollectionItems(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(isPhiRecord)
    : [];
}

function createPhiInspectorCollectionItem(
  field: PhiInspectorCollectionField,
  items: readonly Record<string, unknown>[],
) {
  const next = { ...(field.defaultItem ?? {}) };
  const initialKey = next[field.itemKeyField];
  const baseKey = typeof initialKey === "string" && initialKey.trim()
    ? initialKey.trim()
    : "item";
  const currentKeys = new Set(items.map((item) => item[field.itemKeyField]).filter((value): value is string =>
    typeof value === "string" && value.length > 0));
  let candidate = baseKey;
  let suffix = 2;
  while (currentKeys.has(candidate)) {
    candidate = `${baseKey}-${suffix}`;
    suffix += 1;
  }
  next[field.itemKeyField] = candidate;
  return next;
}

function resolveInspectorPaddingFieldConfig(
  field: Extract<PhiCmsConfigField, { type: "padding" }>,
  source: Record<string, unknown> | null | undefined,
) {
  return normalizePhiPaddingWidgetConfig({
    padding: source?.[field.paddingKey ?? "padding"],
    gap: source?.[field.gapKey ?? "gap"],
    paddingTop: source?.[field.paddingTopKey ?? "paddingTop"],
    paddingRight: source?.[field.paddingRightKey ?? "paddingRight"],
    paddingBottom: source?.[field.paddingBottomKey ?? "paddingBottom"],
    paddingLeft: source?.[field.paddingLeftKey ?? "paddingLeft"],
  });
}

function buildInspectorPaddingFieldPatch(
  field: Extract<PhiCmsConfigField, { type: "padding" }>,
  nextPadding: PhiCmsPaddingWidgetConfig | null,
) {
  return {
    [field.paddingKey ?? "padding"]: nextPadding?.padding,
    [field.gapKey ?? "gap"]: nextPadding?.gap,
    [field.paddingTopKey ?? "paddingTop"]: nextPadding?.paddingTop,
    [field.paddingRightKey ?? "paddingRight"]: nextPadding?.paddingRight,
    [field.paddingBottomKey ?? "paddingBottom"]: nextPadding?.paddingBottom,
    [field.paddingLeftKey ?? "paddingLeft"]: nextPadding?.paddingLeft,
  };
}

export function renderPhiInspectorPaddingConfigControl({
  field,
  config,
  defaultConfig,
  disabled,
  labels,
  onChange,
}: {
  field: Extract<PhiCmsConfigField, { type: "padding" }>;
  config: Record<string, unknown>;
  defaultConfig?: Record<string, unknown> | null;
  disabled: boolean;
  labels?: PhiPaddingWidgetLabels;
  onChange?: (nextPadding: PhiCmsPaddingWidgetConfig | null, patch: Record<string, unknown>) => void;
}) {
  return (
    <PhiPaddingControl
      mode="control"
      disabled={disabled || !onChange}
      value={resolveInspectorPaddingFieldConfig(field, config)}
      config={resolveInspectorPaddingFieldConfig(field, defaultConfig)}
      labels={labels}
      onChange={(nextPadding) => onChange?.(nextPadding, buildInspectorPaddingFieldPatch(field, nextPadding))}
    />
  );
}

function ensureInspectorChoiceOption(
  options: readonly PhiControlOption[],
  candidate: string | null | undefined,
): PhiControlOption[] {
  if (!candidate) {
    return [...options];
  }

  return options.some((option) => option.value === candidate)
    ? [...options]
    : [...options, { value: candidate, label: candidate }];
}

function resolveInspectorChoiceOptions(
  field: PhiInspectorChoiceField,
  widgetReferenceOptions: PhiInspectorWidgetReferenceOption[],
  resolvedOptions: PhiControlOption[],
): PhiControlOption[] {
  if (field.filter?.widgetType) {
    return widgetReferenceOptions
      .filter((option) => option.widgetType === field.filter?.widgetType)
      .map((option) => ({ value: option.value, label: option.label }));
  }

  return resolvedOptions;
}

/**
 * A closed list of numbers. The select holds the numbers themselves, so what is picked is what is
 * stored; only the empty line is a word, and it stands for `emptyValue`.
 */
function renderPhiInspectorNumberChoiceField({
  field,
  value,
  defaultValue,
  disabled,
  onChange,
}: {
  field: PhiInspectorNumberChoiceField;
  value: unknown;
  defaultValue: unknown;
  disabled: boolean;
  onChange?: (next: Record<string, unknown>) => void;
}) {
  const stored = value ?? defaultValue;
  const emptyOptionValue = field.emptyOption?.value;
  const selectedValue = typeof stored === "number" ? stored : emptyOptionValue;
  const options: PhiControlOption<number | string>[] = field.emptyOption
    ? [field.emptyOption, ...field.options]
    : field.options;

  return renderPhiInspectorConfigFieldControl(
    field,
    <PhiSelectControl<number | string>
      options={options}
      placeholder={field.placeholder}
      value={selectedValue}
      disabled={disabled}
      style={{ width: "100%" }}
      onChange={(next) => onChange?.({
        [field.key]: emptyOptionValue != null && next === emptyOptionValue ? field.emptyValue : next,
      })}
    />,
  );
}

function PhiInspectorChoiceFieldControl({
  field,
  config,
  value,
  defaultValue,
  disabled,
  widgetReferenceOptions,
  labels,
  onChange,
}: {
  field: PhiInspectorChoiceField;
  config: Record<string, unknown>;
  value: unknown;
  defaultValue: unknown;
  disabled: boolean;
  widgetReferenceOptions: PhiInspectorWidgetReferenceOption[];
  labels: PhiInspectorFieldLabels;
  onChange?: (next: Record<string, unknown>) => void;
}) {
  const staticOptions = useMemo(
    () =>
      field.filter?.widgetType
        ? widgetReferenceOptions
            .filter((option) => option.widgetType === field.filter?.widgetType)
            .map((option) => ({ value: option.value, label: option.label }))
        : field.options,
    [field.filter?.widgetType, field.options, widgetReferenceOptions],
  );
  // The Inspector's own fields declare searchability too -- the navigation pickers have said
  // `search: { enabled: true }` for a while -- so the raw text goes to the hook here as well.
  const [searchDraft, setSearchDraft] = useState("");
  // What the field holds, read once for the provider and for the control below.
  const multiple = field.mode === "multiple" || field.valueType === "string[]";
  const emptyOptionValue = field.emptyOption?.value;
  const selectedValues = multiple ? readInspectorChoiceMultiValue(value, defaultValue) : [];
  const selectedValue = multiple
    ? undefined
    : value == null
      ? emptyOptionValue ?? readInspectorChoiceSingleValue(undefined, defaultValue)
      : readInspectorChoiceSingleValue(value, defaultValue);
  const providerResult = usePhiControlOptionsProvider({
    options: staticOptions,
    optionsProvider: field.filter?.widgetType ? null : field.optionsProvider,
    sourceConfig: field.filter?.widgetType ? null : config,
    searchDraft,
    selectedValues: multiple ? selectedValues : selectedValue,
  });

  const renderChoiceRow = (control: ReactNode) => renderPhiInspectorConfigFieldControl(
    field,
    <PhiFlexControl vertical gap={4} style={{ minWidth: 0, width: "100%" }}>
      {control}
      {providerResult.warning ? (
        <PhiTypographyControl type="warning">{providerResult.warning}</PhiTypographyControl>
      ) : null}
    </PhiFlexControl>,
  );

  const resolvedOptions = useMemo(
    () => resolveInspectorChoiceOptions(field, widgetReferenceOptions, providerResult.options),
    [field, providerResult.options, widgetReferenceOptions],
  );
  const cascader = useMemo(
    () => field.presentation === "cascader" ? buildPhiInspectorChoiceCascader(resolvedOptions) : null,
    [field.presentation, resolvedOptions],
  );

  if (multiple) {
    const options = selectedValues.reduce<PhiControlOption[]>(
      (items, entry) => ensureInspectorChoiceOption(items, entry),
      resolvedOptions,
    );

    return renderChoiceRow(
      <PhiMultiSelectControl
        value={selectedValues}
        options={options}
        placeholder={field.placeholder}
        allowCustom={field.allowCustom}
        disabled={disabled || !onChange}
        style={{ width: "100%" }}
        onChange={(nextValues) => onChange?.({
          [field.key]: nextValues,
          ...(field.patchOnChange ?? {}),
        })}
      />,
    );
  }

  /*
   * The options as a hierarchy by their `parentValue`. Every level can be chosen -- a Folder that holds
   * others is a Folder too -- and what is stored is the chosen option's own value. The empty option is
   * the Cascader's clear, not a level.
   */
  if (cascader) {
    const writeChoice = (next: unknown) => onChange?.({
      [field.key]: next,
      ...buildPhiInspectorOptionPresetPatch(field.optionPresets, value, next),
      ...(field.patchOnChange ?? {}),
    });
    return renderChoiceRow(
      <PhiCascaderControl
        value={readPhiInspectorChoiceCascaderPath(
          cascader,
          emptyOptionValue != null && selectedValue === emptyOptionValue ? undefined : selectedValue,
        )}
        options={cascader.options}
        allowRoot={false}
        allowClear={field.emptyOption != null}
        select="any"
        separator={PHI_INSPECTOR_CHOICE_CASCADER_SEPARATOR}
        rootValue={PHI_INSPECTOR_CHOICE_CASCADER_ROOT}
        placeholder={field.placeholder ?? field.emptyOption?.label ?? (cascader.options.length === 0 ? labels.noMatchingOptions : undefined)}
        disabled={disabled || !onChange}
        style={{ width: "100%" }}
        onChange={(path) => {
          if (path === PHI_INSPECTOR_CHOICE_CASCADER_ROOT) {
            if (field.emptyOption) writeChoice(field.emptyValue);
            return;
          }
          const next = readPhiInspectorChoiceCascaderValue(cascader, path);
          if (next != null) writeChoice(next);
        }}
      />,
    );
  }

  const options = ensureInspectorChoiceOption(
    field.emptyOption ? [field.emptyOption, ...resolvedOptions] : resolvedOptions,
    field.allowCustom ? selectedValue : null,
  );

  return renderChoiceRow(
    <PhiSelectControl
      options={options}
      onSearch={providerResult.search.enabled ? setSearchDraft : undefined}
      filterOptionsLocally={providerResult.search.filterLocally}
      placeholder={
          field.placeholder
          ?? (field.presentation === "autocomplete" || field.allowCustom
            ? labels.typeOrSelect
            : options.length === 0
              ? labels.noMatchingOptions
              : undefined)
      }
      presentation={field.presentation === "autocomplete" ? "autocomplete" : "select"}
      allowCustom={field.allowCustom}
      value={selectedValue ?? ""}
      disabled={disabled || !onChange}
      style={{ width: "100%" }}
      onChange={(nextValue) => {
        const next = field.presentation === "autocomplete" || field.allowCustom
          ? nextValue.trim().length > 0 ? nextValue : field.emptyValue
          : emptyOptionValue != null && nextValue === emptyOptionValue
            ? field.emptyValue
            : nextValue;
        onChange?.({
          [field.key]: next,
          ...buildPhiInspectorOptionPresetPatch(field.optionPresets, value, next),
          ...(field.patchOnChange ?? {}),
        });
      }}
    />,
  );
}

function PhiInspectorCollectionFieldControl({
  field,
  config,
  labels,
  value,
  defaultValue,
  disabled,
  widgetReferenceOptions,
  paddingLabels,
  backgroundLabels,
  borderLabels,
  renderMediaPicker,
  colorPickerLabels,
  iconPickerLabels,
  dataProviderDescriptors,
  calendarAdapterDescriptors,
  videoProviderDescriptors,
  onChange,
}: {
  field: PhiInspectorCollectionField;
  /** The config holding the collection, for an entry field whose visibility depends on it. */
  config: Record<string, unknown>;
  labels: PhiInspectorFieldLabels;
  value: unknown;
  defaultValue: unknown;
  disabled: boolean;
  widgetReferenceOptions: PhiInspectorWidgetReferenceOption[];
  paddingLabels?: PhiPaddingWidgetLabels;
  backgroundLabels?: PhiBackgroundWidgetLabels;
  borderLabels?: PhiBorderWidgetLabels;
  renderMediaPicker?: PhiBackgroundControlProps["renderMediaPicker"];
  colorPickerLabels?: PhiColorPickerLabels;
  iconPickerLabels?: PhiIconPickerControlLabels;
  dataProviderDescriptors: readonly PhiRuntimeModuleDataProviderDescriptor[];
  calendarAdapterDescriptors: readonly PhiCalendarAdapterDescriptor[];
  videoProviderDescriptors: readonly PhiVideoProviderDescriptor[];
  onChange?: (next: Record<string, unknown>) => void;
}) {
  const { token } = usePhiConfig();
  const popup = usePhiWidgetScaffoldPopup();
  /* Inside another list's Overlay an entry's own list is edited in place, not behind a second dialog. */
  const insideOverlay = useContext(PhiInspectorDialogContext);
  const [overlayOpen, setOverlayOpen] = useState(false);
  /* The entry a `select` collection shows; held to the list when entries go. */
  const [selectedItemIndex, setSelectedItemIndex] = useState(0);
  const configuredItems = readPhiInspectorCollectionItems(value);
  const defaultItems = readPhiInspectorCollectionItems(defaultValue);
  const items = value == null ? defaultItems : configuredItems;
  const minItems = Math.max(0, field.minItems ?? 0);
  const maxItems = field.maxItems == null ? Number.POSITIVE_INFINITY : Math.max(minItems, field.maxItems);

  const publish = (nextItems: readonly Record<string, unknown>[]) => {
    onChange?.({ [field.key]: nextItems });
  };

  /*
   * A row's React key, kept apart from its fields. The key field is editable, so keying rows by it
   * remounted the row on every keystroke and took the focus away. These keys follow the rows through
   * the moves, removals and additions made here; a list changed from outside to another length starts
   * over by position.
   */
  const [rowKeyState, setRowKeyState] = useState<{ keys: readonly string[]; next: number }>({ keys: [], next: 0 });
  const rowKeys = rowKeyState.keys.length === items.length
    ? rowKeyState.keys
    : items.map((_, index) => `${field.key}:${index}`);
  const publishRows = (nextItems: readonly Record<string, unknown>[], nextKeys: readonly string[], next = rowKeyState.next) => {
    setRowKeyState({ keys: nextKeys, next });
    publish(nextItems);
  };
  const swapRows = (left: number, right: number) => {
    const nextItems = [...items];
    const nextKeys = [...rowKeys];
    [nextItems[left], nextItems[right]] = [nextItems[right]!, nextItems[left]!];
    [nextKeys[left], nextKeys[right]] = [nextKeys[right]!, nextKeys[left]!];
    publishRows(nextItems, nextKeys);
  };

  /* What the entry is called, read as its fields show it: a locked label is the chosen action's. */
  const readItemLabel = (item: Record<string, unknown>, index: number) => {
    const labelKey = field.itemLabelField ?? field.itemKeyField;
    const labelField = field.itemFields.find((itemField) => itemField.key === labelKey);
    const lock = labelField ? resolvePhiInspectorFieldLock(labelField, field.itemFields, item) : null;
    const itemLabelValue = lock ? lock.value : item[labelKey];
    return typeof itemLabelValue === "string" && itemLabelValue.trim()
      ? itemLabelValue
      : `${field.label} ${index + 1}`;
  };

  /* One entry's own fields, edited in place; the same for every presentation. */
  const renderItemFields = (item: Record<string, unknown>, index: number) => {
    const defaultItem = defaultItems[index] ?? field.defaultItem ?? {};
    return (
      <PhiFlexControl vertical gap={8} style={{ width: "100%", minWidth: 0 }}>
        {field.itemFields
          .filter((itemField) => isPhiInspectorConfigFieldVisible(itemField, item, config))
          .map((itemField) => {
            const lock = resolvePhiInspectorFieldLock(itemField, field.itemFields, item);
            return renderPhiInspectorConfigField({
              field: itemField,
              value: lock ? lock.value : readPhiInspectorConfigPathValue(item, itemField.key),
              defaultValue: readPhiInspectorConfigPathValue(defaultItem, itemField.key),
              config: item,
              defaultConfig: defaultItem,
              disabled: disabled || lock != null,
              widgetReferenceOptions,
              paddingLabels,
              backgroundLabels,
              borderLabels,
              renderMediaPicker,
              colorPickerLabels,
              iconPickerLabels,
              fieldLabels: labels,
              dataProviderDescriptors,
              calendarAdapterDescriptors,
              videoProviderDescriptors,
              onChange: (patch) => {
                const nextItems = [...items];
                nextItems[index] = {
                  ...item,
                  ...buildPhiInspectorConfigPathPatch(item, patch),
                };
                publish(nextItems);
              },
            });
          })}
      </PhiFlexControl>
    );
  };

  const editor = (
    <PhiFlexControl vertical gap={8} style={{ width: "100%", minWidth: 0 }}>
      {items.length === 0 ? (
        <PhiTypographyControl type="secondary">{field.emptyLabel ?? labels.noItems}</PhiTypographyControl>
      ) : null}
      {items.map((item, index) => {
        const itemLabel = readItemLabel(item, index);

        return (
          <PhiFlexControl
            key={rowKeys[index]}
            vertical
            gap={8}
            style={{
              width: "100%",
              minWidth: 0,
              padding: "var(--phi-padding-xs)",
              border: `1px solid ${token.colorBorderSecondary}`,
              borderRadius: token.borderRadius,
              background: token.colorBgContainer,
            }}
          >
            <PhiFlexControl align="center" justify="space-between" gap={4} style={{ width: "100%" }}>
              <PhiTypographyControl strong ellipsis style={{ minWidth: 0 }} title={itemLabel}>
                {itemLabel}
              </PhiTypographyControl>
              <PhiFlexControl align="center" gap={2}>
                {field.reorderable !== false ? (
                  <>
                    <PhiButtonControl
                      label="↑"
                      type="text"
                      disabled={disabled || index === 0}
                      onClick={() => swapRows(index - 1, index)}
                    />
                    <PhiButtonControl
                      label="↓"
                      type="text"
                      disabled={disabled || index === items.length - 1}
                      onClick={() => swapRows(index, index + 1)}
                    />
                  </>
                ) : null}
                <PhiButtonControl
                  ariaLabel={labels.remove}
                  tooltip={labels.remove}
                  icon={<PhiIcon name="delete" />}
                  type="text"
                  danger
                  disabled={disabled || items.length <= minItems}
                  onClick={() => publishRows(
                    items.filter((_, itemIndex) => itemIndex !== index),
                    rowKeys.filter((_, keyIndex) => keyIndex !== index),
                  )}
                />
              </PhiFlexControl>
            </PhiFlexControl>
            {renderItemFields(item, index)}
          </PhiFlexControl>
        );
      })}
      <PhiButtonControl
        label={field.addLabel ?? labels.addItem}
        icon={<PhiIcon name="plus" />}
        disabled={disabled || items.length >= maxItems}
        onClick={() => publishRows(
          [...items, createPhiInspectorCollectionItem(field, items)],
          [...rowKeys, `${field.key}:new:${rowKeyState.next}`],
          rowKeyState.next + 1,
        )}
      />
    </PhiFlexControl>
  );

  if (insideOverlay) {
    return renderPhiInspectorConfigFieldBlock(field, editor);
  }

  /*
   * The select is the field's row -- labelled with the field, "Button" -- and the chosen entry's fields
   * follow as rows of their own, so the entry reads as part of the settings and not as a card in them.
   */
  if (field.presentation === "select") {
    const selectedIndex = Math.min(selectedItemIndex, Math.max(0, items.length - 1));
    const selectedItem = items[selectedIndex];
    if (!selectedItem) {
      return renderPhiInspectorConfigFieldControl(
        field,
        <PhiTypographyControl type="secondary">{field.emptyLabel ?? labels.noItems}</PhiTypographyControl>,
      );
    }
    return (
      <Fragment key={field.key}>
        {renderPhiInspectorConfigFieldControl(
          field,
          <PhiSelectControl
            options={items.map((item, index) => ({ value: String(index), label: readItemLabel(item, index) }))}
            value={String(selectedIndex)}
            disabled={disabled}
            style={{ width: "100%" }}
            onChange={(next) => setSelectedItemIndex(Number(next))}
          />,
        )}
        {renderItemFields(selectedItem, selectedIndex)}
      </Fragment>
    );
  }

  /*
   * Every other list is edited in an Overlay (`PhiCmsConfigFieldCollectionPresentation`), never in the
   * Inspector column, and deliberately without a draft: every change publishes as it is made, so
   * closing the Overlay decides nothing. The static options picker
   * has its Cancel and Apply because it edits rows with identities and a validity rule of their own and
   * has something to hold back; here a second copy of the value would only be a second truth, and the
   * Builder's undo is already the way back. No actions, therefore, and so no Footer either.
   *
   * At the field's place it is a row like every other one: the field's words, and beside them the
   * button that opens the Overlay, drawn at the Inspector's size. What the collection holds is read in
   * the Overlay; a list of names squeezed into the control column said less than the Overlay does and
   * pushed the button out of line with the rows around it.
   */
  return renderPhiInspectorConfigFieldControl(
    field,
    <>
      <PhiButtonControl
        label={field.editLabel ?? labels.edit}
        icon={<PhiIcon name="edit" />}
        disabled={disabled}
        onClick={() => setOverlayOpen(true)}
      />
      <PhiDialogControl
        open={overlayOpen}
        title={field.label}
        controlSize="medium"
        mountPolicy="remount"
        rootClassName={popup.rootClassName}
        onDismiss={() => setOverlayOpen(false)}
      >
        <PhiInspectorDialogContext.Provider value>{editor}</PhiInspectorDialogContext.Provider>
      </PhiDialogControl>
    </>,
  );
}

/**
 * The address of the node the Inspector edits (`cms:<id>`), for a field that writes it itself -- a
 * `condition-group` with `ownAddress`. The Widget and Layout Inspectors provide it around their fields;
 * nothing outside the Builder reads it.
 */
export const PhiInspectorOwnAddressContext = createContext<PhiSignalAddress | null>(null);

/**
 * A `condition-group` field: the group is one value, `{ match, conditions }`, written only in a shape the
 * strict reader accepts (`resolvePhiInspectorConditionGroupWrite`). Its label and an Edit button in the
 * Inspector column, the group in an Overlay; inside another Overlay's entry, in place there. The match
 * and the list are drawn as the Inspector's own choice and collection fields on the group, so a
 * condition is edited exactly as a list entry is anywhere else.
 */
function PhiInspectorConditionGroupFieldControl({
  field,
  labels,
  value,
  disabled,
  onChange,
}: {
  field: Extract<PhiCmsConfigField, { type: "condition-group" }>;
  labels: PhiInspectorFieldLabels;
  value: unknown;
  disabled: boolean;
  onChange?: (next: Record<string, unknown>) => void;
}) {
  const popup = usePhiWidgetScaffoldPopup();
  const inDialog = useContext(PhiInspectorDialogContext);
  const ownAddress = useContext(PhiInspectorOwnAddressContext);
  const [overlayOpen, setOverlayOpen] = useState(false);
  /* What the dialog shows while it differs from what is stored: a match chosen before any condition, or a held group. */
  const [draft, setDraft] = useState<{ group: Record<string, unknown>; held: boolean } | null>(null);
  if (field.ownAddress && !ownAddress) {
    throw new Error(
      `The condition group "${field.key}" writes the edited node's own address (ownAddress "${field.ownAddress}") `
        + "and is drawn only inside a node's Inspector (PhiInspectorOwnAddressContext).",
    );
  }
  const own = field.ownAddress && ownAddress ? { source: field.ownAddress, address: ownAddress } : undefined;
  const stored = isPhiRecord(value) ? value : null;
  const group: Record<string, unknown> = draft?.group ?? stored ?? {};

  const apply = (patch: Record<string, unknown>) => {
    const next = { ...group, ...patch };
    const write = resolvePhiInspectorConditionGroupWrite(next, own);
    if (write.kind === "write") {
      setDraft(null);
      onChange?.({ [field.key]: write.value });
      return;
    }
    if (write.kind === "hold") {
      setDraft({ group: write.draft, held: true });
      return;
    }
    setDraft(next.match === "all" || next.match === "any" ? { group: { match: next.match, conditions: [] }, held: false } : null);
    if (stored) onChange?.({ [field.key]: undefined });
  };

  const matchField: PhiCmsConfigField = {
    key: "match",
    type: "choice",
    label: labels.conditionMatch,
    options: [
      { value: "all", label: labels.conditionMatchAll },
      { value: "any", label: labels.conditionMatchAny },
    ],
  };
  const conditionsField: PhiCmsConfigField = {
    key: "conditions",
    type: "collection",
    label: labels.conditions,
    itemKeyField: "valuePath",
    itemLabelField: "valuePath",
    itemFields: field.conditionFields,
    defaultItem: field.defaultCondition,
    ...(field.addLabel == null ? {} : { addLabel: field.addLabel }),
    ...(field.emptyLabel == null ? {} : { emptyLabel: field.emptyLabel }),
  };
  const body = (
    <PhiInspectorDialogContext.Provider value>
      <PhiFlexControl vertical gap={8} style={{ width: "100%", minWidth: 0 }}>
        {renderPhiInspectorConfigField({
          field: matchField,
          value: group.match,
          defaultValue: "all",
          config: group,
          disabled,
          fieldLabels: labels,
          onChange: apply,
        })}
        {renderPhiInspectorConfigField({
          field: conditionsField,
          value: Array.isArray(group.conditions) ? group.conditions : [],
          defaultValue: undefined,
          config: group,
          disabled,
          fieldLabels: labels,
          onChange: apply,
        })}
        {draft?.held ? <PhiAlertControl level="warning" title={labels.conditionGroupIncomplete} showIcon /> : null}
      </PhiFlexControl>
    </PhiInspectorDialogContext.Provider>
  );

  if (inDialog) return renderPhiInspectorConfigFieldBlock(field, body);

  return renderPhiInspectorConfigFieldControl(
    field,
    <>
      <PhiButtonControl
        label={labels.edit}
        icon={<PhiIcon name="edit" />}
        disabled={disabled}
        onClick={() => setOverlayOpen(true)}
      />
      <PhiDialogControl
        open={overlayOpen}
        title={field.label}
        controlSize="medium"
        mountPolicy="remount"
        rootClassName={popup.rootClassName}
        onDismiss={() => {
          // A held group is not saved: closing the dialog lets it go, and the stored one shows again.
          setOverlayOpen(false);
          setDraft(null);
        }}
      >
        {body}
      </PhiDialogControl>
    </>,
  );
}

/**
 * A list of whole numbers typed as "10, 20, 50".
 *
 * The text is a draft until the field is left or Enter is pressed: reading it on every keystroke would
 * turn "10, " back into "10" and take the comma away from under the cursor.
 */
function PhiInspectorNumberListField({
  value,
  min,
  disabled,
  onChange,
}: {
  value: readonly unknown[];
  min?: number;
  disabled: boolean;
  onChange: (next: number[]) => void;
}) {
  const committed = value.filter((item): item is number => typeof item === "number").join(", ");
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft == null) return;
    const next = draft
      .split(/[\s,;]+/u)
      .map((part) => Number(part))
      .filter((item) => Number.isInteger(item) && (min === undefined || item >= min));
    setDraft(null);
    onChange(next);
  };
  return (
    <PhiTextControl
      value={draft ?? committed}
      disabled={disabled}
      style={{ width: "100%" }}
      onChange={setDraft}
      onBlur={commit}
      onPressEnter={commit}
    />
  );
}

export function renderPhiInspectorConfigField(
  args: Parameters<typeof renderPhiInspectorConfigFieldBody>[0],
) {
  const body = renderPhiInspectorConfigFieldBody(args);
  if (!args.field.heading || body == null) return body;
  return (
    <Fragment key={args.field.key}>
      <PhiDividerControl titlePlacement="start" style={{ marginBlock: 0 }}>{args.field.heading}</PhiDividerControl>
      {body}
    </Fragment>
  );
}

function renderPhiInspectorConfigFieldBody({
  field,
  value,
  defaultValue,
  config,
  defaultConfig,
  disabled,
  onChange,
  widgetReferenceOptions,
  paddingLabels,
  backgroundLabels,
  borderLabels,
  renderMediaPicker,
  colorPickerLabels,
  iconPickerLabels,
  fieldLabels = PHI_INSPECTOR_WIDGET_DEFAULT_LABELS.fields,
  dataProviderDescriptors = [],
  calendarAdapterDescriptors = [],
  videoProviderDescriptors = [],
  pageRecordFields = [],
}: {
  field: PhiCmsConfigField;
  value: unknown;
  defaultValue: unknown;
  config: Record<string, unknown>;
  defaultConfig?: Record<string, unknown> | null;
  disabled: boolean;
  widgetReferenceOptions?: PhiInspectorWidgetReferenceOption[];
  paddingLabels?: PhiPaddingWidgetLabels;
  backgroundLabels?: PhiBackgroundWidgetLabels;
  borderLabels?: PhiBorderWidgetLabels;
  /** The Media library's picker, so a Surface field can take a background image like a block's own. */
  renderMediaPicker?: PhiBackgroundControlProps["renderMediaPicker"];
  colorPickerLabels?: PhiColorPickerLabels;
  iconPickerLabels?: PhiIconPickerControlLabels;
  /** The Inspector's own words in its field controls, from the `widget:inspector` label set. */
  fieldLabels?: PhiInspectorFieldLabels;
  dataProviderDescriptors?: readonly PhiRuntimeModuleDataProviderDescriptor[];
  calendarAdapterDescriptors?: readonly PhiCalendarAdapterDescriptor[];
  videoProviderDescriptors?: readonly PhiVideoProviderDescriptor[];
  /** The declared fields of the record the edited Page is about; empty on a Page that is about none. */
  pageRecordFields?: readonly PhiRecordFieldDescriptor[];
  onChange?: (next: Record<string, unknown>) => void;
}) {
  if (field.type === "readonly") {
    const displayValue = value ?? defaultValue;

    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiTextControl
        value={displayValue == null ? "" : String(displayValue)}
        readOnly
        allowClear={false}
        style={{ width: "100%" }}
      />,
    );
  }

  if (field.type === "data-provider") {
    const providerConfig = parsePhiControlOptionsProviderConfig(value)
      ?? parsePhiControlOptionsProviderConfig(defaultValue);
    const rawProviderConfig = isPhiRecord(value)
      ? value
      : isPhiRecord(defaultValue)
        ? defaultValue
        : {};
    /*
     * Options and Timeline entries can also be the Widget's own, written in its scaffold's dialog; the
     * other kinds are a Provider or nothing.
     */
    const supportsStaticOptions = !field.providerKind || field.providerKind === "options" || field.providerKind === "timeline";
    const selectedProvider = dataProviderDescriptors.find((descriptor) =>
      descriptor.key === (field.providerKey ?? providerConfig?.providerKey)) ?? null;
    // One kind, or the kinds a binding takes (a record source reads a Table's rows or a Collection's items).
    const acceptedKinds: readonly string[] | null = field.providerKind == null
      ? null
      : typeof field.providerKind === "string" ? [field.providerKind] : field.providerKind;
    // The kind that decides how a resource is chosen: the chosen Provider's, where the field takes several.
    const kindOf = (providerKey: string | null | undefined) => typeof field.providerKind === "string"
      ? field.providerKind
      : dataProviderDescriptors.find((descriptor) => descriptor.key === providerKey)?.kind;
    const selectedKind = kindOf(selectedProvider?.key);
    const choosesResource = (kind: string | undefined) => kind === "table" || kind === "tree" || kind === "collection";
    const options = [
      ...(supportsStaticOptions
        ? [{
            value: PHI_STATIC_OPTIONS_PROVIDER_VALUE,
            label: field.providerKind === "timeline" ? fieldLabels.staticEntries : fieldLabels.staticOptions,
          }]
        : []),
      ...dataProviderDescriptors
        .filter((descriptor) => !acceptedKinds || acceptedKinds.includes(descriptor.kind))
        .map((descriptor) => ({
          value: descriptor.key,
          label: descriptor.title,
          description: descriptor.description,
        })),
    ];

    const bindingRow = renderPhiInspectorConfigFieldControl(
      field,
      <PhiFlexControl vertical gap={8} style={{ width: "100%" }}>
        <PhiSelectControl
          options={options}
          placeholder={fieldLabels.selectDataProvider}
          value={providerConfig?.providerKey ?? (supportsStaticOptions ? PHI_STATIC_OPTIONS_PROVIDER_VALUE : undefined)}
          disabled={disabled || !onChange}
          style={{ width: "100%" }}
          onChange={(providerKey) => onChange?.({
            [field.key]: providerKey === PHI_STATIC_OPTIONS_PROVIDER_VALUE
              ? null
              : choosesResource(kindOf(providerKey))
                ? {
                    providerKey,
                    resourceKey: (() => {
                      const resources = dataProviderDescriptors.find((descriptor) =>
                        descriptor.key === providerKey)?.resources ?? [];
                      if (kindOf(providerKey) !== "collection") return resources[0]?.resourceKey ?? "";
                      return resources.find((resource) =>
                        "defaultForWidget" in resource && resource.defaultForWidget === true)?.resourceKey ??
                        (resources.length === 1 ? resources[0]?.resourceKey : "") ?? "";
                    })(),
                    params: isPhiRecord(rawProviderConfig.params) ? rawProviderConfig.params : undefined,
                  }
                : field.providerKind === "timeline"
                  ? { providerKey, params: isPhiRecord(rawProviderConfig.params) ? rawProviderConfig.params : undefined }
                  // Another record Provider's parameters mean nothing to this one; it starts on its own.
                  : field.providerKind === "record"
                    ? { providerKey, params: {} }
                    : { ...providerConfig, providerKey },
          })}
        />
        {choosesResource(selectedKind) && selectedProvider ? (
          <PhiSelectControl
            options={(selectedProvider.resources ?? []).map((resource) => ({
              value: resource.resourceKey,
              label: resource.title,
              description: resource.description,
            }))}
            placeholder={selectedKind === "tree"
              ? fieldLabels.selectTreeResource
              : selectedKind === "collection"
                ? fieldLabels.selectCollectionResource
                : fieldLabels.selectTableResource}
            value={typeof rawProviderConfig.resourceKey === "string" ? rawProviderConfig.resourceKey : undefined}
            disabled={disabled || !onChange}
            style={{ width: "100%" }}
            onChange={(resourceKey) => onChange?.({
              [field.key]: {
                providerKey: selectedProvider.key,
                resourceKey,
                params: isPhiRecord(rawProviderConfig.params) ? rawProviderConfig.params : undefined,
              },
            })}
          />
        ) : null}
      </PhiFlexControl>,
    );
    if (field.providerKind !== "record" || !selectedProvider) return bindingRow;
    /*
     * A record is one thing, named by its parameters -- an entry by kind and address -- and the
     * Provider says which it takes in its `settingsFields`. They are rows of their own under the
     * binding, words on the left like every other field; inside the binding's control column they
     * would draw a second pair of columns squeezed into the first one's right half. A binding fixed
     * to one Provider shows only them.
     */
    const params = isPhiRecord(rawProviderConfig.params) ? rawProviderConfig.params as Record<string, unknown> : {};
    return (
      <Fragment key={field.key}>
        {field.providerKey ? null : bindingRow}
        {(selectedProvider.settingsFields ?? []).map((paramField) => (
          <Fragment key={paramField.key}>{renderPhiInspectorConfigField({
            field: paramField,
            value: params[paramField.key],
            defaultValue: undefined,
            config: params,
            disabled,
            fieldLabels,
            onChange: (patch) => onChange?.({
              [field.key]: { providerKey: selectedProvider.key, params: { ...params, ...patch } },
            }),
          })}</Fragment>
        ))}
      </Fragment>
    );
  }

  if (field.type === "calendar-adapter") {
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiSelectControl
        options={calendarAdapterDescriptors.map((descriptor) => ({
          value: descriptor.key,
          label: descriptor.title,
          description: descriptor.description,
        }))}
        placeholder={fieldLabels.selectCalendar}
        value={typeof value === "string" ? value : typeof defaultValue === "string" ? defaultValue : undefined}
        disabled={disabled || !onChange}
        style={{ width: "100%" }}
        onChange={(calendarAdapterKey) => onChange?.({ [field.key]: calendarAdapterKey })}
      />,
    );
  }

  if (field.type === "record-field") {
    // A Page that is about no record has no field to name; the row is for the Pages that are.
    if (pageRecordFields.length === 0 && typeof value !== "string") {
      return null;
    }
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiSelectControl
        options={buildPhiInspectorRecordFieldOptions(field.kinds, pageRecordFields, fieldLabels.recordFieldNone)}
        value={readPhiInspectorRecordFieldChoice(value) ?? PHI_INSPECTOR_RECORD_FIELD_NONE}
        disabled={disabled || !onChange}
        style={{ width: "100%" }}
        onChange={(recordFieldKey) => onChange?.({ [field.key]: readPhiInspectorRecordFieldChoice(recordFieldKey) })}
      />,
    );
  }

  if (field.type === "video-provider") {
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiSelectControl
        /*
         * The recipient is in the option, not only the provider's name, because choosing here is choosing
         * who a visitor will be asked about -- and the placeholder will name that company either way.
         */
        options={videoProviderDescriptors.map((descriptor) => ({
          value: descriptor.key,
          label: descriptor.title,
          description: descriptor.recipient,
        }))}
        placeholder={fieldLabels.selectVideoProvider}
        value={typeof value === "string" ? value : typeof defaultValue === "string" ? defaultValue : undefined}
        disabled={disabled || !onChange}
        style={{ width: "100%" }}
        onChange={(videoProviderKey) => onChange?.({ [field.key]: videoProviderKey })}
      />,
    );
  }

  if (field.type === "dimension") {
    const sizeValue: PhiRenderableBlockSize | null =
      typeof field.widthKey === "string" && typeof field.heightKey === "string"
        ? (() => {
            const widthValue = config[field.widthKey] ?? defaultConfig?.[field.widthKey];
            const heightValue = config[field.heightKey] ?? defaultConfig?.[field.heightKey];

            return widthValue == null && heightValue == null
              ? null
              : {
                  width: typeof widthValue === "number" || typeof widthValue === "string" ? widthValue : undefined,
                  height: typeof heightValue === "number" || typeof heightValue === "string" ? heightValue : undefined,
                };
          })()
        : resolvePhiInspectorDimensionValue(value ?? defaultValue);

    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiDimensionControl
        value={sizeValue}
        disabled={disabled || !onChange}
        widthPlaceholder={field.widthPlaceholder ?? fieldLabels.width}
        heightPlaceholder={field.heightPlaceholder ?? fieldLabels.height}
        onChange={(nextSize) => {
          if (typeof field.widthKey === "string" && typeof field.heightKey === "string") {
            onChange?.({
              [field.widthKey]: nextSize?.width,
              [field.heightKey]: nextSize?.height,
              ...(field.patchOnChange ?? {}),
            });
            return;
          }

          onChange?.({
            [field.key]: nextSize ?? undefined,
            ...(field.patchOnChange ?? {}),
          });
        }}
      />,
    );
  }

  if (field.type === "length") {
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiLengthControl
        value={readPhiLengthValue(value ?? defaultValue)}
        min={field.min}
        max={field.max}
        step={field.step}
        precision={field.precision}
        disabled={disabled || !onChange}
        onChange={(nextValue) => onChange?.({ [field.key]: nextValue ?? undefined })}
      />,
    );
  }

  if (field.type === "radius") {
    /*
     * Four corners do not fit beside a label: squeezed into the control column they truncate to
     * three letters each. The Control draws its own header in the label column -- name and switch
     * where every other row has them -- and the corner grid takes the full width beneath, top-left
     * over bottom-left on the left and top-right over bottom-right on the right.
     */
    return (
      <PhiBoundRadiusControl
        key={field.key}
        labels={{
          ...(borderLabels ?? PHI_RADIUS_CONTROL_DEFAULT_LABELS),
          sections: { radius: field.required ? `${field.label} *` : field.label },
        }}
        labelWidth={PHI_INSPECTOR_FIELD_LABEL_WIDTH}
        value={{
          borderTopLeftRadius: resolveInspectorSizeValue(config[field.topLeftKey]),
          borderTopRightRadius: resolveInspectorSizeValue(config[field.topRightKey]),
          borderBottomLeftRadius: resolveInspectorSizeValue(config[field.bottomLeftKey]),
          borderBottomRightRadius: resolveInspectorSizeValue(config[field.bottomRightKey]),
        }}
        disabled={disabled || !onChange}
        onChange={(nextRadius) =>
          onChange?.({
            [field.topLeftKey]: nextRadius.borderTopLeftRadius,
            [field.topRightKey]: nextRadius.borderTopRightRadius,
            [field.bottomLeftKey]: nextRadius.borderBottomLeftRadius,
            [field.bottomRightKey]: nextRadius.borderBottomRightRadius,
          })
        }
      />
    );
  }

  if (field.type === "padding") {
    return renderPhiInspectorConfigFieldControl(
      field,
      renderPhiInspectorPaddingConfigControl({
        field,
        config,
        defaultConfig,
        disabled,
        labels: paddingLabels,
        onChange: (_nextPadding, patch) => onChange?.(patch),
      }),
    );
  }

  if (field.type === "boolean") {
    return renderPhiInspectorSwitchRow({
      key: field.key,
      label: renderPhiInspectorConfigFieldLabel(field),
      checked: typeof value === "boolean"
        ? value
        : typeof defaultValue === "boolean"
          ? defaultValue
          : false,
      disabled,
      ...(onChange ? { onChange: (checked: boolean) => onChange({ [field.key]: checked }) } : {}),
    });
  }

  if (field.type === "choice" && field.valueType === "number") {
    return renderPhiInspectorNumberChoiceField({ field, value, defaultValue, disabled: disabled || !onChange, onChange });
  }

  if (field.type === "choice") {
    return (
      <PhiInspectorChoiceFieldControl
        key={field.key}
        field={field}
        config={config}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled || !onChange}
        widgetReferenceOptions={widgetReferenceOptions ?? []}
        labels={fieldLabels}
        onChange={onChange}
      />
    );
  }

  if (field.type === "condition-group") {
    return (
      <PhiInspectorConditionGroupFieldControl
        key={field.key}
        field={field}
        labels={fieldLabels}
        value={value}
        disabled={disabled || !onChange}
        onChange={onChange}
      />
    );
  }

  if (field.type === "collection") {
    return (
      <PhiInspectorCollectionFieldControl
        key={field.key}
        field={field}
        config={config}
        labels={fieldLabels}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled || !onChange}
        widgetReferenceOptions={widgetReferenceOptions ?? []}
        paddingLabels={paddingLabels}
        backgroundLabels={backgroundLabels}
        borderLabels={borderLabels}
        renderMediaPicker={renderMediaPicker}
        colorPickerLabels={colorPickerLabels}
        iconPickerLabels={iconPickerLabels}
        dataProviderDescriptors={dataProviderDescriptors}
        calendarAdapterDescriptors={calendarAdapterDescriptors}
        videoProviderDescriptors={videoProviderDescriptors}
        onChange={onChange}
      />
    );
  }

  if (field.type === "color") {
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiColorFieldControl
        value={value as string | null | undefined}
        defaultValue={defaultValue as string | undefined}
        {...(field.defaultToken ? { defaultToken: field.defaultToken } : {})}
        disabled={disabled || !onChange}
        mode={resolveInspectorColorMode(field.mode)}
        placement="left"
        labels={colorPickerLabels}
        storeThemeRoles
        onChange={(nextValue) => onChange?.({ [field.key]: nextValue || undefined })}
      />,
    );
  }

  /*
   * A Table's ground: one choice, and the colour (with its opacity) where `color` is chosen. A Surface that
   * is none of the four is shown as `other` and kept; choosing a ground replaces it.
   */
  if (field.type === "table-surface") {
    const state = readPhiTableSurfaceChoice(value);
    const options = field.options.filter((option) => option.value !== "other" || state.choice === "other");
    return renderPhiInspectorConfigFieldBlock(
      field,
      <PhiFlexControl vertical gap={8} style={{ width: "100%", minWidth: 0 }}>
        <PhiSelectControl<string>
          options={options}
          value={state.choice}
          disabled={disabled || !onChange}
          style={{ width: "100%" }}
          onChange={(next) => {
            if (next === "other") return;
            onChange?.({ [field.key]: writePhiTableSurfaceChoice(next as "theme" | "none" | "wash" | "color", state.color) });
          }}
        />
        {state.choice === "color" ? renderPhiInspectorSettingsRow(
          field.colorLabel,
          <PhiColorFieldControl
            value={state.color}
            disabled={disabled || !onChange}
            mode="single"
            placement="left"
            labels={colorPickerLabels}
            storeThemeRoles
            onChange={(nextValue) => onChange?.({ [field.key]: writePhiTableSurfaceChoice("color", nextValue || undefined) })}
          />,
          `${field.key}.color`,
        ) : null}
      </PhiFlexControl>,
    );
  }

  if (field.type === "surface") {
    return renderPhiInspectorConfigFieldBlock(
      field,
      <PhiSurfaceControl
        disabled={disabled || !onChange}
        value={value === null ? null : readPhiSurface(value) ?? readPhiSurface(defaultValue)}
        tone={field.tone !== false}
        // A box inside a Widget has no layer of its own to blur.
        backgroundFilters={["glass", "haze", "clear"]}
        backgroundLabels={backgroundLabels}
        borderLabels={borderLabels}
        colorPickerLabels={colorPickerLabels}
        renderMediaPicker={renderMediaPicker}
        onChange={(nextValue) => onChange?.({ [field.key]: nextValue })}
      />,
    );
  }

  /*
   * The Control names its own section ("Overlay", from the Background labels), so the field adds no label
   * above it. The Base is not edited here and is passed as `none`; a cleared Overlay removes the key.
   */
  if (field.type === "background-overlay") {
    return (
      <PhiFlexControl key={field.key} vertical style={{ width: "100%", minWidth: 0 }}>
        <PhiBackgroundControl
          mode="control"
          base={false}
          disabled={disabled || !onChange}
          value={{ base: { kind: "none" }, overlay: (value ?? null) as PhiBackgroundOverlay | null }}
          labels={backgroundLabels}
          colorPickerLabels={colorPickerLabels}
          renderMediaPicker={renderMediaPicker}
          onChange={(next) => onChange?.({ [field.key]: next?.overlay ?? undefined })}
        />
      </PhiFlexControl>
    );
  }

  if (field.type === "icon") {
    const iconValue =
      typeof value === "string"
        ? value
        : typeof defaultValue === "string"
          ? defaultValue
          : null;

    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiWidgetIconPickerButton
        labels={iconPickerLabels}
        value={iconValue}
        disabled={disabled || !onChange}
        buttonBlock
        buttonType="default"
        buttonSize="medium"
        buttonIcon={iconValue ? <PhiIcon name={iconValue} /> : undefined}
        buttonLabel={iconValue ?? field.label}
        buttonAriaLabel={field.label}
        /* Beside the field, toward the canvas, as the colour picker opens: below, it covers the fields under it. */
        placement="left"
        onChange={(nextValue) => onChange?.({ [field.key]: nextValue ?? undefined })}
      />,
    );
  }

  if (field.type === "string" || field.type === "url") {
    // A count label (a Table footer's) is one template per plural category, which one text field cannot
    // edit: it shows `other` and stays as it is.
    const countLabelOther = isPhiRecord(value) && typeof value.other === "string" ? value.other : null;
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiTextControl
        value={
          countLabelOther !== null
            ? countLabelOther
            : typeof value === "string" || typeof value === "number"
            ? String(value)
            : typeof defaultValue === "string" || typeof defaultValue === "number"
              ? String(defaultValue)
              : ""
        }
        disabled={disabled || !onChange || countLabelOther !== null}
        inputType={field.type === "url" ? "url" : "text"}
        {...("placeholder" in field && field.placeholder ? { placeholder: field.placeholder } : {})}
        style={{ width: "100%" }}
        onChange={(nextValue) => onChange?.({
          [field.key]: nextValue || ("emptyValue" in field ? field.emptyValue : undefined),
        })}
      />,
    );
  }

  /*
   * A block rather than a row: the control is a choice plus whichever answer that choice asks for, and
   * squeezing three stacked parts into the label column's other half leaves none of them usable.
   */
  if (field.type === "image") {
    return renderPhiInspectorConfigFieldBlock(
      field,
      <PhiInspectorImageFieldControl
        config={config}
        labels={fieldLabels}
        disabled={disabled}
        {...(onChange ? { onChange } : {})}
      />,
    );
  }

  if (field.type === "link-target") {
    return renderPhiInspectorConfigFieldBlock(
      field,
      <PhiInspectorLinkTargetFieldControl
        value={value ?? defaultValue}
        disabled={disabled || !onChange}
        labels={fieldLabels.linkTarget}
        onChange={(next, none) => onChange?.({
          [field.key]: next,
          ...(none ? Object.fromEntries((field.clearsWhenEmpty ?? []).map((key) => [key, undefined])) : {}),
        })}
      />,
    );
  }

  if (field.type === "flags") {
    const mask = typeof value === "number" ? value : typeof defaultValue === "number" ? defaultValue : 0;
    /*
     * One flag is a yes or no, and reads as one: the field's name with a switch behind it on its row,
     * like a boolean field, rather than a group of a single checkbox under a heading. The other bits of
     * the mask stay as they are.
     */
    const [onlyOption] = field.options.length === 1 ? field.options : [];
    if (onlyOption) {
      return renderPhiInspectorSwitchRow({
        key: field.key,
        label: renderPhiInspectorConfigFieldLabel(field),
        checked: (mask & onlyOption.value) !== 0,
        disabled: disabled || !onChange,
        ...(onChange
          ? {
              onChange: (checked: boolean) =>
                onChange({ [field.key]: checked ? mask | onlyOption.value : mask & ~onlyOption.value }),
            }
          : {}),
      });
    }
    return renderPhiInspectorConfigFieldBlock(
      field,
      <PhiCheckboxGroupControl<number>
        vertical
        value={field.options.filter((option) => (mask & option.value) !== 0).map((option) => option.value)}
        options={field.options.map((option) => ({ value: option.value, label: option.label }))}
        disabled={disabled || !onChange}
        onChange={(ticked) => onChange?.({ [field.key]: ticked.reduce((next, flag) => next | flag, 0) })}
      />,
    );
  }

  if (field.type === "number-list") {
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiInspectorNumberListField
        value={Array.isArray(value) ? value : Array.isArray(defaultValue) ? defaultValue : []}
        min={field.min}
        disabled={disabled || !onChange}
        onChange={(next) => onChange?.({ [field.key]: next.length > 0 ? next : undefined })}
      />,
    );
  }

  if (field.type === "number" && field.presentation === "slider") {
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiInspectorSliderField
        value={typeof value === "number" ? value : typeof defaultValue === "number" ? defaultValue : (field.max ?? 100)}
        min={field.min ?? 0}
        max={field.max ?? 100}
        step={field.step ?? 1}
        {...(field.suffix ? { suffix: field.suffix } : {})}
        disabled={disabled || !onChange}
        onCommit={(nextValue) => onChange?.({ [field.key]: nextValue })}
      />,
    );
  }

  if (field.type === "number") {
    return renderPhiInspectorConfigFieldControl(
      field,
      <PhiNumberControl
        value={typeof value === "number" ? value : typeof defaultValue === "number" ? defaultValue : null}
        min={field.min}
        max={field.max}
        step={field.step}
        precision={field.precision}
        prefix={field.prefix}
        disabled={disabled || !onChange}
        style={{ width: "100%" }}
        onChange={(nextValue) =>
          onChange?.({
            [field.key]: typeof nextValue === "number" && Number.isFinite(nextValue)
              ? nextValue
              : undefined,
          })
        }
      />,
    );
  }

  return null;
}
