"use client";

import {
  Fragment,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  Form,
  theme as antdTheme,
  type FormItemProps,
  type FormProps,
  type FormInstance,
} from "antd";

import type {
  PhiFormDescriptor,
  PhiFormFieldDescriptor,
} from "../../types/form-descriptor";
import { PHI_FORM_GRID_TRACKS } from "../../types/form-descriptor";
import {
  isPhiFormButtonField,
  phiFormButtonAnswer,
  phiFormButtonCommand,
  type PhiFormButtonFieldDescriptor,
} from "@phis/contracts/forms";
import type { PhiSpacingToken } from "../../types/spacing";
import {
  collectPhiRuntimeValueConditions,
  evaluatePhiRuntimeConditionExpression,
} from "../../types/runtime-condition";
import type {
  PhiFormFieldProviderProps,
  PhiFormFieldTypeProvider,
  PhiFormPopupContainer,
  PhiFormProviderRegistry,
  PhiFormSize,
} from "../forms/form-provider-registry";
import {
  extendPhiFormProviderRegistry,
  usePhiFormProviderRegistry,
} from "../forms/form-provider-registry";
import { PhiAlertControl } from "./phi-alert-control";
import { PhiDescriptionHint } from "./phi-description-tooltip-icon";
import { PhiFormFieldAriaProvider } from "./phi-labeled-control";
import {
  PHI_FORM_FIELD_PROVIDER_KEYS,
  PHI_FORM_FIELD_UNAVAILABLE_DEFAULT_LABEL,
  PHI_FORM_FIELD_UNAVAILABLE_LABEL_KEY,
  PHI_FORM_PART_ROWS_FIELD_PROVIDER_KEYS,
  PHI_FORM_VALIDATION_PROVIDER_KEYS,
  fillPhiFormNullWhenEmptyFields,
  omitPhiFormDisplayFields,
} from "../forms/form-provider-contract";
import {
  phiFormCellOpensColumn,
  phiFormControlGridColumn,
  phiFormFieldFollowsLayoutColumns,
  phiFormLabelGridColumn,
  phiFormPartProperties,
  resolvePhiFormGridPlacement,
  resolvePhiFormLayout,
  PHI_FORM_RESPONSIVE_MODES,
  PHI_FORM_ROW_FULL,
  PHI_FORM_SMALL_GAP_STEP,
  resolvePhiFormText,
  PHI_FORM_MANAGED_KEYBOARD_SCOPE_SELECTOR,
  shouldPhiFormSubmitOnKeyDown,
  type PhiFormResponsiveMode,
} from "../forms/form-descriptor-contract";
import { resolvePhiFormDerivedProposals } from "../forms/form-derive";
import { PhiFormSubmitDisabledContext } from "../forms/form-submit-disabled";
import type { PhiFormFieldTextOverride } from "../forms/runtime-form-state";
import type { PhiControlOption } from "./phi-control-options";
import { PhiFormFieldLabelText } from "../forms/form-field-row";
import { readPhiMoneyFieldCurrencyFieldKey } from "../forms/money-field-currency-key";
import { readPhiFormPlaceholderWhen } from "../forms/placeholder-when";
import {
  PHI_FORM_EMPTY_OPTION_CONTROL_VALUE,
  omitPhiFormEmptyOptionFields,
} from "../forms/form-empty-option";
import {
  collectFormOptionFlagFieldKeys,
  resolveFormChosenOptionFlags,
} from "../forms/form-option-flags";
import { PHI_SHARED_FORM_PROVIDER_REGISTRY } from "../forms/shared-form-provider-registry";
import { resolvePhiFormFieldWidth } from "../forms/form-field-width";
import { usePhiSelectContentWidth } from "./phi-select-content-width";
import {
  resolvePhiControlOptionsDependencies,
  usePhiControlOptionsProvider,
} from "./phi-options-provider";

export type PhiFormControlProps = {
  descriptor: PhiFormDescriptor;
  registry?: PhiFormProviderRegistry;
  labels?: Readonly<Record<string, string>>;
  /** What the Widget was placed with, for text a field takes from its placement rather than its form. */
  formConfig?: Readonly<Record<string, unknown>>;
  initialValues?: Record<string, unknown>;
  /**
   * Whether Enter in a single-line field submits this form. The placement's answer, never assumed:
   * a page with a search beside a form, or two forms, has more than one thing Enter could mean.
   */
  submitOnEnter: boolean | null;
  disabled?: boolean;
  readOnly?: boolean;
  /**
   * How large every field is drawn (FORMS.md, "Size"): this, else the descriptor's `layout.size`, else
   * `medium`. `small` draws each
   * field's controls small, its label in the small text size and the gaps between rows one spacing step
   * down -- a picker or a popover built from descriptor fields, which stands among chrome.
   */
  size?: PhiFormSize;
  /**
   * Where every field mounts its floating layers -- a select's list, a picker's panel, a unit list, a
   * tooltip (FORMS.md, "Popup container") -- handed to every field as `getPopupContainer`. A Form in a
   * popover passes one that answers an element inside it, so a list opened there is part of the popover
   * and a click in it is a click inside. Left out, each layer goes to the document's end, as before.
   */
  getPopupContainer?: PhiFormPopupContainer;
  conditionControllerStates?: Readonly<Record<string, Record<string, unknown>>>;
  /**
   * Words laid over the descriptor's own for the fields they name (`labelsSet`, FORMS.md): already
   * translated by whoever sent them, so they are drawn as they are, not looked up in `labels`. A field
   * with no entry, or an entry without the property, keeps the descriptor's text.
   */
  textOverrides?: Readonly<Record<string, PhiFormFieldTextOverride>>;
  /**
   * The fields whose field type belongs to a Module that is not active in this Area. Each says so in the
   * place of its control instead of failing as a missing Provider, and its value is neither validated nor
   * dropped: what the form holds for it goes out with the submit unchanged.
   */
  unavailableFieldKeys?: readonly string[];
  /** The Media limits of the Add-on the Form's Module is bound to, handed to every field (`PhiFormFieldProviderProps`). */
  mediaLimits?: PhiFormFieldProviderProps["mediaLimits"];
  /** The Add-on the Form's Module is bound to, handed to every field (`PhiFormFieldProviderProps`). */
  addonId?: PhiFormFieldProviderProps["addonId"];
  form?: PhiFormControlFormInstance;
  onValuesChange?: (
    changedValues: Record<string, unknown>,
    allValues: Record<string, unknown>,
  ) => void;
  onSubmit: (values: Record<string, unknown>) => void | Promise<void>;
  /**
   * Told the word of a pressed `signal` button field (`phiFormButtonCommand`: its key, or `key=value`),
   * for the placement to send on the Form's `command` output (FORMS.md, "Buttons among the fields"). A
   * Form drawn without it has nowhere to send one, and such a press does nothing.
   */
  onCommand?: (command: string) => void;
  onSubmittingChange?: (submitting: boolean) => void;
  onValidationFailed?: (value: { valid: false; errors: Record<string, readonly string[]> }) => void;
  onFormReady?: (form: PhiFormControlFormInstance) => void;
  onStateChange?: (state: { dirty: boolean; valid: boolean }) => void;
  onBlurCapture?: () => void;
};

/*
 * Where a field's cells stand in the placement worked out for the Form: its key, which no two fields
 * share -- except buttons, which may share one and differ in their value (`PhiFormButtonDescriptor`).
 * A button's place is its key and value under a segment no field's key can hold: `parsePhiFormDescriptor`
 * refuses a field whose key lies inside a button's.
 */
function phiFormFieldCellKey(field: PhiFormFieldDescriptor) {
  return isPhiFormButtonField(field) ? `${field.key}.\u0000${field.button.value ?? ""}` : field.key;
}

/** The id Ant Design gives a Form Item's control: the form's name and the field's key, joined by `_`. */
function resolvePhiFormFieldDomId(formDomName: string, fieldKey: string) {
  return `${formDomName}_${fieldKey}`;
}

/*
 * The fields whose Control puts the id the Form hands it on an element a `<label for>` can point at -- an
 * input, a select's search box, a switch's button. Every other field is named through `aria-labelledby`
 * alone (`PhiFormFieldAriaProvider`): a `for` aimed at a radio group, a slider handle, a date picker
 * whose adapter takes no id, or at nothing at all names nothing, and clicking such a label did nothing
 * either. A field type of another Module keeps its `for` (owner, 2026-12-10): the Form cannot know where
 * its Control puts the id, and a `for` that finds a labelable element there lets a click on the label
 * focus it as before, while one that finds none does nothing. Its name comes from `aria-labelledby`
 * either way.
 */
const PHI_FORM_LABELABLE_FIELD_PROVIDER_KEYS: ReadonlySet<string> = new Set([
  PHI_FORM_FIELD_PROVIDER_KEYS.text,
  PHI_FORM_FIELD_PROVIDER_KEYS.email,
  PHI_FORM_FIELD_PROVIDER_KEYS.password,
  PHI_FORM_FIELD_PROVIDER_KEYS.textarea,
  PHI_FORM_FIELD_PROVIDER_KEYS.url,
  PHI_FORM_FIELD_PROVIDER_KEYS.tel,
  PHI_FORM_FIELD_PROVIDER_KEYS.number,
  PHI_FORM_FIELD_PROVIDER_KEYS.storageSize,
  PHI_FORM_FIELD_PROVIDER_KEYS.money,
  PHI_FORM_FIELD_PROVIDER_KEYS.select,
  PHI_FORM_FIELD_PROVIDER_KEYS.multiSelect,
  PHI_FORM_FIELD_PROVIDER_KEYS.country,
  PHI_FORM_FIELD_PROVIDER_KEYS.switch,
  PHI_FORM_FIELD_PROVIDER_KEYS.time,
  PHI_FORM_FIELD_PROVIDER_KEYS.address,
]);

/** Core's own field types: those not in the list above have no element a `for` could point at. */
const PHI_FORM_CORE_FIELD_PROVIDER_KEYS: ReadonlySet<string> = new Set(Object.values(PHI_FORM_FIELD_PROVIDER_KEYS));

function phiFormFieldTakesLabelFor(fieldProviderKey: string) {
  return PHI_FORM_LABELABLE_FIELD_PROVIDER_KEYS.has(fieldProviderKey) || !PHI_FORM_CORE_FIELD_PROVIDER_KEYS.has(fieldProviderKey);
}

/** What a field's messages are drawn as: one alert, so a sentence that appears is read out where it appears. */
function PhiFormFieldErrors({ errors }: { errors: readonly ReactNode[] }) {
  return (
    <div role="alert">
      {errors.map((error, index) => <div key={index}>{error}</div>)}
    </div>
  );
}

function samePhiFormFieldErrors(left: readonly ReactNode[], right: readonly ReactNode[]) {
  return left.length === right.length && left.every((error, index) => Object.is(error, right[index]));
}

/*
 * A Form Item whose messages are an alert.
 *
 * Ant Design draws a field's messages without a role, so a sentence that appeared after a blur or a
 * refused submit was only found by somebody who went looking for it. They are drawn here instead, as the
 * Item's `help`, which keeps Ant Design's place, look and ids (`<id>_help`, the `aria-describedby` it
 * hands the field). The field inside reports them, because only it is told what they are
 * (`Form.Item.useStatus`) -- whether a rule refused the value or a held submit wrote them (`setFields`).
 */
function PhiFormFieldItem({
  children,
  ...itemProps
}: Omit<FormItemProps, "children" | "help"> & {
  children: (reportErrors: (errors: readonly ReactNode[]) => void) => ReactElement;
}) {
  const [errors, setErrors] = useState<readonly ReactNode[]>([]);
  const reportErrors = useCallback((next: readonly ReactNode[]) => {
    setErrors((current) => samePhiFormFieldErrors(current, next) ? current : next);
  }, []);
  return (
    <Form.Item {...itemProps} help={errors.length > 0 ? <PhiFormFieldErrors errors={errors} /> : undefined}>
      {children(reportErrors)}
    </Form.Item>
  );
}

/** The input types Enter presses or opens; on every other input its only default is the form's implicit submission. */
const PHI_FORM_ENTER_PRESSED_INPUT_TYPES: ReadonlySet<string> = new Set(["button", "color", "file", "image", "reset", "submit"]);

/** Every element in a field's cell that can take focus, in the order the cell draws them. */
const PHI_FORM_FOCUSABLE_SELECTOR = [
  "input:not([type=hidden]):not([disabled])",
  "textarea:not([disabled])",
  "select:not([disabled])",
  "button:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

/**
 * Moves focus to the first field that failed, in the order the Form draws them: the element that holds
 * the field's id where it can take focus, else the first one in its cell that can.
 */
function focusFirstPhiFormError(root: HTMLElement | null, formDomName: string, fieldKeys: readonly string[]) {
  if (!root) return;
  for (const fieldKey of fieldKeys) {
    const cell = root.querySelector<HTMLElement>(`[data-phi-form-field="${CSS.escape(fieldKey)}"]`);
    if (!cell) continue;
    const byId = root.ownerDocument.getElementById(resolvePhiFormFieldDomId(formDomName, fieldKey));
    const target = byId && cell.contains(byId) && byId.matches(PHI_FORM_FOCUSABLE_SELECTOR)
      ? byId
      : cell.querySelector<HTMLElement>(PHI_FORM_FOCUSABLE_SELECTOR);
    if (!target) continue;
    target.focus();
    return;
  }
}

export type PhiFormControlFormInstance = FormInstance<Record<string, unknown>>;

export type PhiFormControlHandle = {
  submit(): void;
  reset(): void;
};

/*
 * A field drawn as rows of labelled parts (the address) takes the whole row, so its parts' labels can
 * stand in the label column the template keeps for every field. Left in the control column, its labels
 * had nowhere to go but above their inputs. A placement the descriptor states still wins.
 */
function resolveFieldPlacement(field: PhiFormFieldDescriptor) {
  return field.placement ??
    (PHI_FORM_PART_ROWS_FIELD_PROVIDER_KEYS.has(field.fieldProviderKey) ||
      // A list draws its label as its own card heading, so it takes the whole row the label would share.
      field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.list
      ? { control: PHI_FORM_ROW_FULL }
      : undefined);
}

function resolveFieldRules(field: PhiFormFieldDescriptor) {
  return [...(field.validation ?? [])];
}

/*
 * The label's words carry an id of their own, and that id names the field (`aria-labelledby`), so its name
 * is the words and nothing else: the description's glyph inside the label is a graphic named by the
 * description, which a name read off the whole label would have spoken as part of it. The description
 * reaches the field as its description instead (`descriptionId`).
 */
function renderLabel(
  label: string,
  labelTextId: string,
  description?: string,
) {
  if (!description) {
    return <span id={labelTextId}>{label}</span>;
  }

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35em" }}>
      <span id={labelTextId}>{label}</span>
      <PhiDescriptionHint description={description} />
    </span>
  );
}

function resolveHoneypotStyle(
  presentation: "control" | "hidden" | "honeypot",
) {
  if (presentation === "hidden") {
    return { display: "none" } satisfies React.CSSProperties;
  }
  if (presentation !== "honeypot") {
    return undefined;
  }

  return {
    position: "absolute",
    insetInlineStart: "-9999px",
    width: 1,
    height: 1,
    overflow: "hidden",
  } satisfies React.CSSProperties;
}

/**
 * The form fields whose values the descriptor reads: everything a `visibleWhen` or `disabledWhen` asks
 * of the form, and every options dependency that points into it. Top-level keys, because that is what
 * a form store is keyed by and what a watch can be narrowed to.
 */
function collectPhiFormWatchedKeys(
  fields: PhiFormDescriptor["fields"],
  submit: PhiFormDescriptor["submit"],
): readonly string[] {
  const keys = new Set<string>();
  for (const condition of collectPhiRuntimeValueConditions(submit?.disabledWhen)) {
    if (condition.source === "form") keys.add(condition.valuePath.split(".")[0] ?? "");
  }
  for (const field of fields) {
    for (const expression of [field.visibleWhen, field.disabledWhen]) {
      if (!expression) continue;
      for (const condition of collectPhiRuntimeValueConditions(expression)) {
        if (condition.source === "form") keys.add(condition.valuePath.split(".")[0] ?? "");
      }
    }
    for (const option of field.options ?? []) {
      for (const condition of collectPhiRuntimeValueConditions(option.disabledWhen)) {
        if (condition.source === "form") keys.add(condition.valuePath.split(".")[0] ?? "");
      }
    }
    for (const dependency of field.optionsProvider?.dependencies ?? []) {
      if (dependency.source === "form") keys.add(dependency.valuePath.split(".")[0] ?? "");
    }
    for (const condition of collectPhiRuntimeValueConditions(readPhiFormPlaceholderWhen(field)?.when)) {
      if (condition.source === "form") keys.add(condition.valuePath.split(".")[0] ?? "");
    }
    const currencyField = field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.money
      ? readPhiMoneyFieldCurrencyFieldKey(field.config)
      : null;
    if (currencyField !== null) {
      // A key no field of the Form has would leave the amount with no currency for good, silently.
      if (currencyField === field.key || !fields.some((other) => other.key === currencyField)) {
        throw new Error(`The money field "${field.key}" takes its currency from "${currencyField}", which is no other field of its Form.`);
      }
      keys.add(currencyField);
    }
  }
  keys.delete("");
  return [...keys].sort();
}

function pickPhiFormWatchedValues(
  values: Record<string, unknown> | null | undefined,
  keys: readonly string[],
): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const key of keys) {
    if (values && key in values) picked[key] = values[key];
  }
  return picked;
}

/** The distance a cell that opens a column keeps from the one before it, per width (`phiFormCellOpensColumn`). */
const PHI_FORM_COLUMN_GUTTER_PROPERTY = "--phi-form-column-gutter";

function PhiResolvedFormFieldControl({
  id,
  "aria-describedby": itemDescribedBy,
  "aria-invalid": itemInvalid,
  "aria-required": itemRequired,
  labelledBy,
  descriptionId,
  onErrors,
  provider,
  field,
  label,
  description,
  controlLabelOverride,
  labels,
  formConfig,
  placeholder,
  disabled,
  readOnly,
  value,
  checked,
  onChange,
  formContext,
  formValues,
  mediaLimits,
  addonId,
  size,
  getPopupContainer,
  onChosenOptionFlags,
  onResolvedOptions,
}: {
  /**
   * Told the options this field offers, for a field whose options come from a Provider and whose chosen
   * option's label a derived field proposes from (`derive.source: "optionLabel"`).
   */
  onResolvedOptions?: (options: readonly PhiControlOption<string | number>[]) => void;
  /** Set by the Form Item this sits in, from the form's name and the field's key. */
  id?: string;
  /** Set by the Form Item: its messages' id, where it has any. */
  "aria-describedby"?: string;
  /** Set by the Form Item while a rule refuses the value. */
  "aria-invalid"?: "true";
  /** Set by the Form Item for a field a rule requires. */
  "aria-required"?: "true";
  /** The id of the field's label text, where the Form draws one. */
  labelledBy?: string;
  /** The id of the field's description, kept out of sight for the field to be described by. */
  descriptionId?: string;
  /** Told the field's messages whenever they change (`PhiFormFieldItem`). */
  onErrors: (errors: readonly ReactNode[]) => void;
  /**
   * Told the flags of the option this field holds, for a field whose options come from a Provider and
   * that an `optionFlag` condition reads; `undefined` while nobody knows them, and when it unmounts.
   */
  onChosenOptionFlags?: (flags: number | undefined) => void;
  provider: PhiFormFieldTypeProvider;
  field: PhiFormFieldDescriptor;
  /** The live values of this form, for a field whose options depend on a sibling. */
  formValues?: Record<string, unknown> | null;
  label?: string;
  description?: string;
  /** The words `labelsSet` laid over the field's `controlLabel` (already translated). */
  controlLabelOverride?: string;
  labels?: Readonly<Record<string, string>>;
  formConfig?: Readonly<Record<string, unknown>>;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
} & Pick<PhiFormFieldProviderProps, "value" | "checked" | "onChange" | "formContext" | "mediaLimits" | "addonId" | "size" | "getPopupContainer">) {
  const staticOptions = useMemo(
    () => field.options?.map(({ disabledWhen, ...option }) => ({
      ...option,
      // An option's own condition reads the Form's values; where it holds the option cannot be chosen.
      disabled: option.disabled === true || (disabledWhen !== undefined &&
        evaluatePhiRuntimeConditionExpression(disabledWhen, { form: formValues }) === "matched")
        ? true
        : option.disabled,
      label: resolvePhiFormText(option.label, labels, formConfig),
      description: option.description
        ? resolvePhiFormText(option.description, labels, formConfig)
        : undefined,
    })),
    [field.options, formConfig, formValues, labels],
  );
  // Raw text only: how long it has to be, whether it is used at all, and who filters is declared on
  // the field and applied by the hook, so every control that resolves options obeys the same rules.
  const [searchDraft, setSearchDraft] = useState("");
  /*
   * What the field says about itself, under what the placement says about this one form.
   *
   * The field's config is in the registered descriptor and reads the same on every Site; the
   * placement's is what this Page knows and the registry cannot -- which locales this Site offers, for
   * one. The more specific wins, as everywhere else in the cascade.
   *
   * It matters that both arrive here rather than through a route or a store: this resolves during the
   * render, the server's included, so a list the Page already holds is in the HTML it sends instead of
   * appearing once the browser has caught up.
   */
  const sourceConfig = useMemo(
    () => ({ ...field.config, ...formConfig }),
    [field.config, formConfig],
  );
  const resolvedOptions = usePhiControlOptionsProvider({
    options: staticOptions,
    optionsProvider: field.optionsProvider,
    sourceConfig,
    searchDraft,
    formValues,
    selectedValues: value,
  });
  /*
   * A required parent changed, so what this field holds was chosen from a list that no longer applies.
   * Cleared rather than kept: the value would still submit, and it would be a value from the wrong
   * parent. Only required dependencies do this -- an optional one narrows a list without invalidating
   * what is already in it.
   */
  const requiredDependencyKey = JSON.stringify(
    // The same resolver the hook uses, over the required form dependencies alone: what a parent
    // resolves to is one question, and it is answered in one place.
    resolvePhiControlOptionsDependencies(
      (field.optionsProvider?.dependencies ?? [])
        .filter((dependency) => dependency.required && dependency.source === "form"),
      { form: formValues },
    ).values,
  );
  /*
   * Only a parent that changed on its own clears the child. Where the value changed in the same update
   * -- the server answering with both, a draft restored, `setValues` from a sibling -- the value was
   * chosen for the new parent, and clearing it threw away the one answer that fits.
   */
  const lastRequiredDependency = useRef({ key: requiredDependencyKey, value });
  useEffect(() => {
    const last = lastRequiredDependency.current;
    lastRequiredDependency.current = { key: requiredDependencyKey, value };
    if (last.key === requiredDependencyKey || !Object.is(last.value, value)) return;
    if (value != null && value !== "") onChange?.(undefined);
  }, [onChange, requiredDependencyKey, value]);
  /*
   * The field's "none of these" (FORMS.md, "The empty option"): last, after a line, under a value no
   * option can have -- the contract refuses an empty option value, written out or answered -- and turned
   * back into no value the moment it is chosen. The Form holds nothing for it, so a field that opens on
   * no value opens on it, and the submit leaves the field out.
   */
  const emptyOptionLabel = field.emptyOption
    ? resolvePhiFormText(field.emptyOption.label, labels, formConfig)
    : undefined;
  const controlOptions = useMemo(
    () => emptyOptionLabel === undefined
      ? resolvedOptions.options
      : [...resolvedOptions.options, { value: PHI_FORM_EMPTY_OPTION_CONTROL_VALUE, label: emptyOptionLabel, separator: "before" as const }],
    [emptyOptionLabel, resolvedOptions.options],
  );
  const hasEmptyOption = emptyOptionLabel !== undefined;
  const controlValue = hasEmptyOption && (value == null || value === PHI_FORM_EMPTY_OPTION_CONTROL_VALUE)
    ? PHI_FORM_EMPTY_OPTION_CONTROL_VALUE
    : value;
  const controlOnChange = useMemo(
    () => hasEmptyOption && onChange
      ? (next: unknown, ...rest: unknown[]) => onChange(next === PHI_FORM_EMPTY_OPTION_CONTROL_VALUE ? undefined : next, ...rest)
      : onChange,
    [hasEmptyOption, onChange],
  );
  const chosenOptionFlags = onChosenOptionFlags
    ? resolveFormChosenOptionFlags(resolvedOptions.options, value)
    : undefined;
  useEffect(() => {
    onChosenOptionFlags?.(chosenOptionFlags);
  }, [chosenOptionFlags, onChosenOptionFlags]);
  useEffect(() => () => onChosenOptionFlags?.(undefined), [onChosenOptionFlags]);
  useEffect(() => {
    onResolvedOptions?.(resolvedOptions.options);
  }, [onResolvedOptions, resolvedOptions.options]);
  const { errors, status } = Form.Item.useStatus();
  /*
   * A validation that starts clears the field's messages (rc-field-form), and the answer comes a tick later: reported
   * as it is, the line under the field was removed and drawn again on every keystroke while the sentence stayed the
   * same, and everything below it jumped down, up and down. The messages stand until the answer is in.
   */
  useEffect(() => {
    if (status === "validating") return;
    onErrors(errors);
  }, [errors, onErrors, status]);
  const describedBy = [descriptionId, itemDescribedBy].filter(Boolean).join(" ") || undefined;
  const invalid = itemInvalid === "true";
  const required = itemRequired === "true";
  const fieldAria = useMemo(
    () => ({ labelledBy, describedBy, invalid, required }),
    [describedBy, invalid, labelledBy, required],
  );
  const Control = provider.Control;
  const controlLabel = field.controlLabel
    ? controlLabelOverride ?? resolvePhiFormText(field.controlLabel, labels, formConfig)
    : undefined;
  // How wide the Control stands in its column (FORMS.md, "Control widths"; `.phi-form-control-width`).
  const width = resolvePhiFormFieldWidth(field);
  const fittedWidth = usePhiSelectContentWidth({
    enabled: width?.fitOptions === true,
    options: controlOptions,
    placeholder,
    size,
  });
  const boxWidth = width?.width ?? fittedWidth;
  const control = (
    <Control
      id={id}
      field={field}
      label={label}
      description={description}
      controlLabel={controlLabel}
      labels={labels}
      formConfig={formConfig}
      placeholder={placeholder}
      options={controlOptions}
      onSearch={resolvedOptions.search.enabled ? setSearchDraft : undefined}
      filterOptionsLocally={resolvedOptions.search.filterLocally}
      disabled={disabled}
      readOnly={readOnly}
      value={controlValue}
      checked={checked}
      onChange={controlOnChange}
      formContext={formContext}
      size={size}
      {...(getPopupContainer ? { getPopupContainer } : {})}
      {...(formValues ? { formValues } : {})}
      {...(mediaLimits ? { mediaLimits } : {})}
      {...(addonId ? { addonId } : {})}
    />
  );

  return (
    <PhiFormFieldAriaProvider value={fieldAria}>
      {width ? (
        <div
          className="phi-form-control-width"
          style={{
            ...(boxWidth ? { "--phi-form-control-width": boxWidth } : {}),
            ...(width.minWidth ? { "--phi-form-control-min-width": width.minWidth } : {}),
            ...(width.maxWidth ? { "--phi-form-control-max-width": width.maxWidth } : {}),
          } as CSSProperties}
        >
          {control}
        </div>
      ) : control}
      {resolvedOptions.warning ? (
        <PhiAlertControl level="warning" showIcon title={resolvedOptions.warning} />
      ) : null}
    </PhiFormFieldAriaProvider>
  );
}

// One empty object for every form without controllers, so the fields drawn are not recomputed on
// every render for a new `{}`.
const PHI_FORM_NO_CONTROLLER_STATES: Readonly<Record<string, Record<string, unknown>>> =
  Object.freeze({});

export const PhiFormControl = forwardRef<PhiFormControlHandle, PhiFormControlProps>(function PhiFormControl({
  descriptor,
  registry,
  labels,
  formConfig,
  initialValues,
  submitOnEnter,
  disabled = false,
  readOnly = false,
  size: statedSize,
  getPopupContainer,
  conditionControllerStates = PHI_FORM_NO_CONTROLLER_STATES,
  textOverrides,
  unavailableFieldKeys,
  mediaLimits,
  addonId,
  form: providedForm,
  onValuesChange,
  onSubmit,
  onCommand,
  onSubmittingChange,
  onValidationFailed,
  onFormReady,
  onStateChange,
  onBlurCapture,
}: PhiFormControlProps, ref) {
  const contributedRegistry = usePhiFormProviderRegistry();
  const activeRegistry = useMemo(
    () => registry ?? (
      contributedRegistry
        ? extendPhiFormProviderRegistry(PHI_SHARED_FORM_PROVIDER_REGISTRY, contributedRegistry)
        : PHI_SHARED_FORM_PROVIDER_REGISTRY
    ),
    [contributedRegistry, registry],
  );
  const unavailableKeys = useMemo(() => new Set(unavailableFieldKeys ?? []), [unavailableFieldKeys]);
  // The placement's size, else the descriptor's, else medium (FORMS.md, "Size").
  const size: PhiFormSize = statedSize ?? descriptor.layout?.size ?? "medium";
  const [internalForm] = Form.useForm<Record<string, unknown>>();
  const form = providedForm ?? internalForm;
  /*
   * A name of its own for every mounted form. Ant Design builds each field's DOM id from it, and without
   * one the id was the field key alone: two forms with an `email` field on one page repeated the ids of
   * the field and its messages, and a label could only have pointed at whichever came first.
   */
  const formDomName = `phi-form-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  useImperativeHandle(ref, () => ({
    submit: () => form.submit(),
    reset: () => form.resetFields(),
  }), [form]);
  useEffect(() => {
    onFormReady?.(form);
  }, [form, onFormReady]);
  const [submitting, setSubmitting] = useState(false);
  const { token } = antdTheme.useToken();
  const layout = useMemo(
    () => resolvePhiFormLayout(descriptor.layout),
    [descriptor.layout],
  );
  const gapByToken = {
    none: 0,
    xxs: token.paddingXXS,
    xs: token.paddingXS,
    sm: token.paddingSM,
    base: token.padding,
    md: token.paddingMD,
    lg: token.paddingLG,
    xl: token.paddingXL,
    xxl: token.marginXXL,
  } as const;
  /*
   * Every width's answer is written at once and CSS picks between them, because the form is not
   * measured any more.
   *
   * It used to measure itself and re-render, which the server cannot do: with no width to go on, every
   * form was rendered at its narrowest -- labels above their inputs -- and only became what it should
   * be after hydration had run. What was delivered was never what was meant. A container query asks the
   * same question about the same element, in CSS, where the answer is already true at first paint.
   */
  /*
   * A small Form stands one spacing step closer, the way a small Card takes `paddingSM` for `padding`:
   * its controls are a step lower, and the rows between them keep the same proportion to them.
   */
  const gapAt = (step: PhiSpacingToken) => gapByToken[size === "small" ? PHI_FORM_SMALL_GAP_STEP[step] : step];
  /*
   * Every width the contract has, by its list (`PHI_FORM_RESPONSIVE_MODES`), never three named by hand: a
   * fourth width in the contract was a TypeError here while the modes were spelled out (owner, 2026-11-26).
   */
  const byMode = <T,>(read: (mode: PhiFormResponsiveMode) => T) =>
    Object.fromEntries(PHI_FORM_RESPONSIVE_MODES.map((mode) => [mode, read(mode)])) as Record<PhiFormResponsiveMode, T>;
  const rowGapByMode = byMode((mode) => gapAt(layout.gap[mode]));
  /*
   * And the distance across, which is not the grid's `column-gap`: that one falls between every pair of
   * adjacent elements, so it would push a label away from its own control by the amount that separates
   * two fields. It is laid on the cell that opens a column instead (`phiFormCellOpensColumn`), so only
   * the boundary between two columns pays it.
   */
  const columnGapByMode = byMode((mode) => gapAt(layout.columnGap[mode]));
  // The template's columns, for a field whose parts are rows of it (`phiFormPartProperties`).
  const partProperties = useMemo(() => Object.fromEntries(
    PHI_FORM_RESPONSIVE_MODES.flatMap((mode) => phiFormPartProperties(layout, mode)),
  ), [layout]);
  const resolvedInitialValues = useMemo(
    () => ({
      ...Object.fromEntries(descriptor.fields.flatMap((field) =>
        field.initialValue === undefined ? [] : [[field.key, field.initialValue]])),
      ...(initialValues ?? {}),
    }),
    [descriptor.fields, initialValues],
  );
  /*
   * The placement's values, written into the mounted form when they change -- and only then.
   *
   * Ant Design reads `initialValues` once, at the first render of a `Form`, so a form that is already
   * mounted has to be told. This is that telling. It used to fire on the identity of the memo above,
   * which is a new object on every render whose props are new objects -- and a Server render is
   * exactly that: `router.refresh()` hands every Widget a fresh descriptor, so the effect ran and
   * overwrote whatever somebody had typed since, with values nobody had changed.
   *
   * Compared by value, in the order the fields are declared, because the question is whether the
   * Server now says something else, not whether React built another object.
   *
   * A field somebody has touched keeps what they put in it. The Server's answer is newer than the
   * render, but it is not newer than the person: a Page that comes back while a form is half filled
   * in is the ordinary case for a Settings panel that saves on change, and losing an entry to it is
   * worse than showing an entry that is one save behind.
   */
  const initialValuesKey = JSON.stringify(
    descriptor.fields.map((field) => [field.key, resolvedInitialValues[field.key] ?? null]),
  );
  const appliedInitialValuesRef = useRef<string | null>(null);
  useEffect(() => {
    if (appliedInitialValuesRef.current === initialValuesKey) {
      return;
    }
    const first = appliedInitialValuesRef.current == null;
    appliedInitialValuesRef.current = initialValuesKey;
    const fieldValues = Object.fromEntries(
      descriptor.fields
        .filter((field) => first || !form.isFieldTouched(field.key))
        .map((field) => [field.key, resolvedInitialValues[field.key]]),
    );
    form.setFieldsValue(fieldValues);
  }, [descriptor.fields, form, initialValuesKey, resolvedInitialValues]);

  /*
   * Fields whose value is not complete yet, and what each says about it (`formContext.holdSubmit`).
   * A ref and not state: it is read at the moment of a submit, and holding one must not render the form.
   */
  const submitHoldsRef = useRef(new Map<string, { reason: string; onRefused?: () => void }>());
  const rootRef = useRef<HTMLDivElement | null>(null);
  // Whether the submit under way was asked for by Enter in one of this Form's fields, or by a submit button among them.
  const submittedByEnterRef = useRef(false);
  /*
   * The submit button whose press started the submit under way (FORMS.md, "Buttons among the fields"):
   * its answer, and no other button's, goes with the values. Taken by the submit it started or dropped by
   * the validation that refused it, so a later submit by any other way carries none.
   */
  const pressedButtonRef = useRef<PhiFormButtonFieldDescriptor | null>(null);
  const pressButton = (field: PhiFormButtonFieldDescriptor) => {
    if (field.button.kind === "signal") {
      onCommand?.(phiFormButtonCommand(field));
      return;
    }
    pressedButtonRef.current = field;
    // The button just pressed is in the Form, and the person is not typing in a field: a refusal takes them to the first error.
    submittedByEnterRef.current = true;
    form.submit();
  };

  /*
   * A submit that fails takes the person to the first field that failed (WCAG 3.3.1): the sentence is
   * under that field, and the field is described by it, so landing there reads both. Only where the
   * submit was asked for -- a button outside the fields or a submit button among them, a dialog's footer, Enter in a field -- and not
   * while somebody is in a field of this Form: a placement that submits on every change (a Settings
   * panel) would otherwise pull the cursor out of the field being typed in and into another one.
   */
  function focusFailedField(failedKeys: ReadonlySet<string>) {
    const byEnter = submittedByEnterRef.current;
    submittedByEnterRef.current = false;
    const root = rootRef.current;
    if (!root || failedKeys.size === 0) return;
    const active = root.ownerDocument.activeElement;
    if (!byEnter && active && active !== root.ownerDocument.body && root.contains(active)) return;
    focusFirstPhiFormError(
      root,
      formDomName,
      renderedFieldsRef.current.flatMap((field) => failedKeys.has(field.key) ? [field.key] : []),
    );
  }

  async function submit(values: Record<string, unknown>) {
    const pressed = pressedButtonRef.current;
    pressedButtonRef.current = null;
    // Every way of submitting ends here: the button, Enter, a signal and a submit button among the fields.
    if (isSubmitDisabled(form.getFieldsValue(true))) {
      submittedByEnterRef.current = false;
      return;
    }
    const holds = [...submitHoldsRef.current];
    if (holds.length > 0) {
      form.setFields(holds.flatMap(([name, { reason, onRefused }]) => onRefused ? [] : [{ name, errors: [reason] }]));
      for (const [, { onRefused }] of holds) onRefused?.();
      onValidationFailed?.({ valid: false, errors: Object.fromEntries(holds.map(([name, { reason }]) => [name, [reason]])) });
      focusFailedField(new Set(holds.map(([name]) => name)));
      return;
    }
    submittedByEnterRef.current = false;
    setSubmitting(true);
    onSubmittingChange?.(true);
    try {
      /*
       * A field that is not drawn is not part of what the form validated, and so not part of `values`.
       * What it holds is what the Server knows about it, and a save that leaves it out would say it was
       * emptied.
       */
      const kept = Object.fromEntries([...unavailableKeys].flatMap((key) => {
        const held = form.getFieldValue(key);
        return held === undefined ? [] : [[key, held]];
      }));
      /*
       * A field that only shows a value is never part of what is sent (`display`); a button only as the
       * one pressed, with its answer (`phiFormButtonAnswer`).
       */
      await onSubmit(omitPhiFormDisplayFields(descriptor.fields, fillPhiFormNullWhenEmptyFields(
        descriptor.fields,
        omitPhiFormEmptyOptionFields(descriptor.fields, {
          ...kept,
          ...values,
          ...(pressed ? phiFormButtonAnswer(pressed) : {}),
        }),
      )));
    } finally {
      setSubmitting(false);
      onSubmittingChange?.(false);
    }
  }

  const validationFailed: NonNullable<FormProps<Record<string, unknown>>["onFinishFailed"]> = ({ errorFields }) => {
    pressedButtonRef.current = null;
    const errors = Object.fromEntries(errorFields.flatMap(({ name, errors: messages }) => {
      const fieldKey = String(name[0] ?? "");
      return fieldKey && messages.length > 0 ? [[fieldKey, messages]] : [];
    }));
    /*
     * A failed submit reports itself and nothing else.
     *
     * It used to also say the state had changed, which was a third way of saying what
     * `onValidationFailed` says here and what `onFieldsChange` says when the errors land on the
     * fields. Unlike those two it fired unconditionally, on every attempt, whether anything had
     * changed or not -- and a placement is free to read "the state changed" as "the person changed
     * something, save it". One such placement exists: a Settings panel that submits on change. There,
     * a rule that rejects the value turned into a submit that failed, said the state had changed, and
     * was submitted again, two hundred times a second.
     */
    onValidationFailed?.({ valid: false, errors });
    focusFailedField(new Set(Object.keys(errors)));
  };

  /*
   * Only what the descriptor reads is watched. `useWatch` re-renders this whole form -- and with it every
   * field, its rules and its options resolution -- whenever the selected value changes, compared as JSON.
   * Watching every value made each keystroke in any field a render of all of them; watching the handful
   * of keys that conditions and options dependencies name makes it a render only when one of those moves.
   */
  const watchedFormKeys = useMemo(() => collectPhiFormWatchedKeys(descriptor.fields, descriptor.submit), [descriptor.fields, descriptor.submit]);
  const selectWatchedFormValues = useCallback(
    (values: Record<string, unknown>) => pickPhiFormWatchedValues(values, watchedFormKeys),
    [watchedFormKeys],
  );
  const watchedFormValues = Form.useWatch(selectWatchedFormValues, { form, preserve: true });
  const formValues = useMemo(
    () => watchedFormValues ?? pickPhiFormWatchedValues(resolvedInitialValues, watchedFormKeys),
    [resolvedInitialValues, watchedFormKeys, watchedFormValues],
  );
  /*
   * What an `optionFlag` condition reads: the flags of the option chosen in each field one of them names.
   * Written-out options are known here and answered during the render, the server's included; a
   * Provider's are known only to the field that resolved them, which reports them once it has.
   */
  const optionFlagFieldKeys = useMemo(
    () => collectFormOptionFlagFieldKeys(descriptor.fields, descriptor.submit),
    [descriptor.fields, descriptor.submit],
  );
  const [reportedOptionFlags, setReportedOptionFlags] = useState<Readonly<Record<string, number>>>({});
  const optionFlagReporters = useMemo(() => new Map([...optionFlagFieldKeys].map((key) => [
    key,
    (flags: number | undefined) => setReportedOptionFlags((current) => {
      if (current[key] === flags) return current;
      const next = { ...current };
      if (flags === undefined) delete next[key];
      else next[key] = flags;
      return next;
    }),
  ])), [optionFlagFieldKeys]);
  const formOptionFlags = useMemo(() => {
    const flags: Record<string, number> = {};
    for (const key of optionFlagFieldKeys) {
      const field = descriptor.fields.find((entry) => entry.key === key);
      const chosen = field?.optionsProvider
        ? reportedOptionFlags[key]
        : resolveFormChosenOptionFlags(field?.options, formValues[key]);
      if (chosen !== undefined) flags[key] = chosen;
    }
    return flags;
  }, [descriptor.fields, formValues, optionFlagFieldKeys, reportedOptionFlags]);
  /*
   * `submit.disabledWhen`, read as a field's `disabledWhen` is: whatever is not "not-matched" holds the
   * submit back. Asked again at the moment of a submit, over the values the Form holds then.
   */
  const isSubmitDisabled = (values: Record<string, unknown>) => descriptor.submit?.disabledWhen !== undefined &&
    evaluatePhiRuntimeConditionExpression(descriptor.submit.disabledWhen, {
      form: values,
      formOptionFlags,
      controllers: conditionControllerStates,
    }) !== "not-matched";
  const submitDisabled = isSubmitDisabled(formValues);
  const reportSubmitDisabled = useContext(PhiFormSubmitDisabledContext);
  const hasSubmitCondition = descriptor.submit?.disabledWhen !== undefined;
  useEffect(() => {
    if (!hasSubmitCondition || !reportSubmitDisabled) return;
    reportSubmitDisabled(submitDisabled);
    return () => reportSubmitDisabled(false);
  }, [hasSubmitCondition, reportSubmitDisabled, submitDisabled]);
  /*
   * What a derived field proposes (FORMS.md, "Derived fields"): worked out after every change somebody
   * makes (`resolvePhiFormDerivedProposals`), from the last proposal each field took. An option's label is
   * the descriptor's for written-out options and, for a Provider's, the one the field resolved and reported.
   */
  const lastDerivedProposals = useRef(new Map<string, string>());
  const reportedDerivedOptions = useRef(new Map<string, readonly PhiControlOption<string | number>[]>());
  const derivedOptionReporters = useMemo(() => new Map(descriptor.fields.flatMap((field) =>
    field.derive?.source === "optionLabel" ? [[
      field.derive.from,
      (options: readonly PhiControlOption<string | number>[]) => {
        reportedDerivedOptions.current.set(field.derive!.from, options);
      },
    ] as const] : [])), [descriptor.fields]);
  const deriveProposals = useCallback((changed: Record<string, unknown>, values: Record<string, unknown>) =>
    resolvePhiFormDerivedProposals({
      fields: descriptor.fields,
      changed,
      values,
      lastProposals: lastDerivedProposals.current,
      optionLabel: (fieldKey, value) => {
        const source = descriptor.fields.find((field) => field.key === fieldKey);
        if (source?.optionsProvider) {
          return reportedDerivedOptions.current.get(fieldKey)?.find((option) => option.value === value)?.label;
        }
        const option = source?.options?.find((entry) => entry.value === value);
        return option ? resolvePhiFormText(option.label, labels, formConfig) : undefined;
      },
    }), [descriptor.fields, formConfig, labels]);
  const fieldFormContext = useMemo(() => ({
    getValues: () => form.getFieldsValue(true),
    holdSubmit: (fieldKey: string, reason: string | null, onRefused?: () => void) => {
      const holds = submitHoldsRef.current;
      const held = holds.get(fieldKey);
      if (reason == null) {
        holds.delete(fieldKey);
        // The sentence a refused submit left on the field goes with the hold; any other error stays.
        if (held != null && form.getFieldError(fieldKey).includes(held.reason)) {
          form.setFields([{ name: fieldKey, errors: [] }]);
        }
        return;
      }
      holds.set(fieldKey, onRefused ? { reason, onRefused } : { reason });
    },
    setValues: (values: Record<string, unknown>) => {
      form.setFields(Object.entries(values).map(([name, value]) => ({ name, value, touched: true })));
      onValuesChange?.(values, form.getFieldsValue(true));
      onStateChange?.({
        dirty: true,
        valid: form.getFieldsError().every(({ errors }) => errors.length === 0),
      });
    },
  }), [form, onStateChange, onValuesChange]);

  /*
   * The fields that are drawn: every field whose `visibleWhen` holds, and every field whose provider is
   * missing, because that one draws the alert saying so. The grid placement and the trailing gap are
   * worked out over these alone -- a field hidden by its condition takes no row, and the last field
   * drawn is the one that must not keep a gap for a field that is not there.
   */
  const renderedFields = useMemo(() => descriptor.fields.filter((field) =>
    !activeRegistry.fieldTypesByKey.has(field.fieldProviderKey) ||
    !field.visibleWhen ||
    evaluatePhiRuntimeConditionExpression(field.visibleWhen, {
      form: formValues,
      formOptionFlags,
      controllers: conditionControllerStates,
    }) === "matched"),
  [activeRegistry, conditionControllerStates, descriptor.fields, formOptionFlags, formValues]);
  // The fields drawn at the moment a submit fails, which is after the render that drew them.
  const renderedFieldsRef = useRef(renderedFields);
  useEffect(() => {
    renderedFieldsRef.current = renderedFields;
  }, [renderedFields]);

  /*
   * Where every part of every field lies, at each of the three widths, worked out before anything is
   * drawn. Labels and controls are direct children of the form's grid and name their own row and
   * columns; CSS then picks the set that matches the form's measured width.
   */
  /*
   * The last field in flow carries no trailing gap.
   *
   * Whatever stands under the form -- a submit, a row of links -- brings its own spacing, and the gap
   * the last row kept for the next field was added to it, so everything below the form sat twice as far
   * away as everything inside it.
   */
  const lastInFlowFieldKey = useMemo(() => {
    const inFlow = renderedFields.filter((field) =>
      unavailableKeys.has(field.key) ||
      activeRegistry.fieldTypesByKey.get(field.fieldProviderKey)?.presentation === "control");
    return inFlow.length === 0 ? null : phiFormFieldCellKey(inFlow[inFlow.length - 1]);
  }, [activeRegistry, renderedFields, unavailableKeys]);

  const placementByMode = useMemo(() => {
    const entries = renderedFields.map((field) => ({
      key: phiFormFieldCellKey(field),
      placement: resolveFieldPlacement(field),
      inFlow: unavailableKeys.has(field.key) ||
        activeRegistry.fieldTypesByKey.get(field.fieldProviderKey)?.presentation === "control",
      // A button's words are on it, so its `label` is the label column's, as any field's.
      hasLabel: field.label != null && (field.controlLabel == null || isPhiFormButtonField(field)),
    }));
    return Object.fromEntries(PHI_FORM_RESPONSIVE_MODES.map((mode) =>
      [mode, resolvePhiFormGridPlacement(layout, entries, mode)])) as Record<
        PhiFormResponsiveMode, ReturnType<typeof resolvePhiFormGridPlacement>>;
  }, [activeRegistry, layout, renderedFields, unavailableKeys]);

  return (
    <div ref={rootRef} style={{ width: "100%", minWidth: 0 }}>
      <Form
      className="phi-form-descriptor"
      data-phi-form-enter={submitOnEnter ? undefined : "off"}
      name={formDomName}
      form={form}
      layout="vertical"
      colon={false}
      initialValues={resolvedInitialValues}
      disabled={disabled}
      /*
       * The form is the grid, and its tracks are the twenty-four every range is written against. Labels
       * and controls are not laid out by Ant Design here: a Form Item carries only its control and its
       * error, and where the two parts of a field lie is said by the descriptor and the Form Layout.
       */
      /*
       * The structure stays inline and only what changes with the width comes from the stylesheet.
       *
       * It was all moved into `:where()` rules once, which have no specificity at all, so a single Ant
       * Design rule on `.ant-form` was enough to take `display` back and the grid stopped being a grid.
       * Inline wins against every stylesheet; `grid-column` is deliberately not here, because that is
       * the one thing the container queries have to be able to decide.
       */
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${PHI_FORM_GRID_TRACKS}, minmax(0, 1fr))`,
        containerType: "inline-size",
        containerName: "phi-form",
        columnGap: 0,
        alignItems: "start",
        width: "100%",
        minWidth: 0,
        ...Object.fromEntries(PHI_FORM_RESPONSIVE_MODES.flatMap((mode) => [
          [`--phi-form-row-gap-${mode}`, `${rowGapByMode[mode]}px`],
          [`--phi-form-label-gutter-${mode}`, `${Math.round(rowGapByMode[mode] / 2)}px`],
          [`${PHI_FORM_COLUMN_GUTTER_PROPERTY}-${mode}`, `${columnGapByMode[mode]}px`],
        ])),
        // A label beside its control is as tall as the control, so the two read as one line.
        "--phi-form-label-min-height": `${size === "small" ? token.controlHeightSM : token.controlHeight}px`,
        // Written for a small Form alone: a medium one keeps the text it inherits, as it always has.
        ...(size === "small" ? { "--phi-form-cell-label-font-size": `${token.fontSizeSM}px` } : {}),
        "--phi-form-label-justify": layout.labelAlign === "end" ? "flex-end" : "flex-start",
        "--phi-form-label-text-align": layout.labelAlign === "end" ? "end" : "start",
        ...partProperties,
      } as CSSProperties}
      onValuesChange={(changedValues, allValues) => {
        const proposals = deriveProposals(changedValues, allValues);
        if (Object.keys(proposals).length === 0) {
          onValuesChange?.(changedValues, allValues);
          return;
        }
        for (const [key, proposal] of Object.entries(proposals)) lastDerivedProposals.current.set(key, proposal);
        form.setFieldsValue(proposals);
        onValuesChange?.({ ...changedValues, ...proposals }, { ...allValues, ...proposals });
      }}
      onFieldsChange={() => {
        onStateChange?.({ dirty: form.isFieldsTouched(), valid: form.getFieldsError().every(({ errors }) => errors.length === 0) });
      }}
      onBlurCapture={onBlurCapture}
      onKeyDown={(event) => {
        const target = event.target as HTMLElement | null;
        if (!submitOnEnter) {
          /*
           * `false` is somebody's answer and `null` is nobody's: then the Form only does not submit
           * itself. For a stated `false` that is not enough, because the browser submits a form with a
           * single one-line input on Enter by itself (implicit submission), and cancelling the key is
           * what stops it. Whatever the control does with Enter has happened by now, because its own handler
           * runs before this one. A textarea and a button are not inputs, or are inputs Enter presses,
           * and keep the key.
           */
          if (submitOnEnter === false && event.key === "Enter" && !event.nativeEvent.isComposing &&
            target instanceof HTMLInputElement &&
            target.form === event.currentTarget && !PHI_FORM_ENTER_PRESSED_INPUT_TYPES.has(target.type)) {
            event.preventDefault();
          }
          return;
        }
        if (!target || !shouldPhiFormSubmitOnKeyDown({
          key: event.key,
          defaultPrevented: event.defaultPrevented,
          isComposing: event.nativeEvent.isComposing,
          multiline: target.tagName === "TEXTAREA",
          contentEditable: target.isContentEditable,
          managedKeyboardScope: Boolean(target.closest(PHI_FORM_MANAGED_KEYBOARD_SCOPE_SELECTOR)),
          activatesItself: target.matches("button, [role='button'], a[href]"),
        })) {
          return;
        }
        event.preventDefault();
        submittedByEnterRef.current = true;
        form.submit();
      }}
      onFinish={submit}
      onFinishFailed={validationFailed}
    >
      {renderedFields.map((field) => {
        const provider = activeRegistry.fieldTypesByKey.get(
          field.fieldProviderKey,
        );
        const cellKey = phiFormFieldCellKey(field);
        const cellProperties = (part: "label" | "control") => Object.fromEntries(
          PHI_FORM_RESPONSIVE_MODES.flatMap((mode) => {
            const placed = placementByMode[mode].placements.get(cellKey);
            if (!placed) return [];
            const range = part === "label" ? placed.label : placed.control;
            const followsLayout = phiFormFieldFollowsLayoutColumns({
              placement: resolveFieldPlacement(field),
              label: placed.label,
              control: placed.control,
              stacked: placed.stacked,
            });
            return [
              [`--phi-form-cell-row-${mode}`, String(part === "label" ? placed.labelRow : placed.controlRow)],
              [`--phi-form-cell-columns-${mode}`, part === "label"
                ? phiFormLabelGridColumn(range, followsLayout)
                : phiFormControlGridColumn(range, followsLayout)],
              [`--phi-form-cell-gap-${mode}`, part === "label"
                ? (placed.stacked ? `calc(var(--phi-form-row-gap-${mode}) / 4)` : "0px")
                : cellKey === lastInFlowFieldKey ? "0px" : `var(--phi-form-row-gap-${mode})`],
              [`--phi-form-label-slot-height-${mode}`, placed.stacked
                ? "auto"
                : "var(--phi-form-label-min-height)"],
              [`--phi-form-label-pad-${mode}`, placed.stacked
                ? "0px"
                : `var(--phi-form-label-gutter-${mode})`],
              [`--phi-form-cell-lead-${mode}`,
                phiFormCellOpensColumn(range, part === "label" ? placed.control : placed.labelSlot)
                  ? `var(${PHI_FORM_COLUMN_GUTTER_PROPERTY}-${mode})`
                  : "0px"],
            ];
          }),
        ) as CSSProperties;

        if (!provider && unavailableKeys.has(field.key)) {
          const unavailableLabel = field.label ? textOverrides?.[field.key]?.label ?? resolvePhiFormText(field.label, labels, formConfig) : undefined;
          return (
            <div key={field.key} className="phi-form-cell phi-form-cell--control" style={cellProperties("control")}>
              <PhiAlertControl
                level="info"
                title={labels?.[PHI_FORM_FIELD_UNAVAILABLE_LABEL_KEY]?.trim() || PHI_FORM_FIELD_UNAVAILABLE_DEFAULT_LABEL}
                description={unavailableLabel}
              />
            </div>
          );
        }

        if (!provider) {
          return (
            <div key={field.key} className="phi-form-cell phi-form-cell--control" style={cellProperties("control")}>
              <PhiAlertControl
                level="error"
                showIcon
                title={`Form field is not renderable: ${field.key}`}
                description={`Missing field provider: ${field.fieldProviderKey}`}
              />
            </div>
          );
        }

        const rules = resolveFieldRules(field);
        /*
         * A field says what its label is, or it has none. The key was standing in for one that was
         * never declared, so a consent field announced itself as "termsAccepted" -- an identifier read
         * by whoever had to fill the form in.
         */
        const textOverride = textOverrides?.[field.key];
        // Text replaces text: a field the descriptor gave no label keeps none, its layout was drawn without one.
        const labelText = field.label
          ? textOverride?.label ?? resolvePhiFormText(field.label, labels, formConfig)
          : undefined;
        const providerLabel = labelText;
        const providerDescription = field.description
          ? textOverride?.description ?? resolvePhiFormText(field.description, labels, formConfig)
          : undefined;
        const fieldDomId = resolvePhiFormFieldDomId(formDomName, field.key);
        const labelTextId = `${fieldDomId}_label`;
        const descriptionId = providerDescription ? `${fieldDomId}_description` : undefined;
        const renderedFieldLabel = labelText
          ? renderLabel(labelText, labelTextId, providerDescription)
          : null;
        const dependencies = rules.flatMap((rule) => {
          const dependency =
            rule.providerKey ===
              PHI_FORM_VALIDATION_PROVIDER_KEYS.matchesField &&
            typeof rule.config?.field === "string"
              ? rule.config.field
              : null;
          return dependency ? [dependency] : [];
        });
        const hidden = provider.presentation === "hidden";
        const honeypot = provider.presentation === "honeypot";
        const fieldDisabled = field.disabledWhen
          ? evaluatePhiRuntimeConditionExpression(field.disabledWhen, {
              form: formValues,
              formOptionFlags,
              controllers: conditionControllerStates,
            })
          : "not-matched";

        const fieldReadOnly = readOnly || field.readOnly === true;

        /*
         * A button holds no value, so it is no Form Item: its label, where it has one, in the label column
         * as any field's, and the button in the control cell, named by its own words (FORMS.md, "Buttons
         * among the fields"). A press goes to `pressButton`.
         */
        if (isPhiFormButtonField(field)) {
          const buttonDomId = `${formDomName}_button${descriptor.fields.indexOf(field)}`;
          const buttonLabelId = `${buttonDomId}_label`;
          const buttonDescriptionId = providerDescription ? `${buttonDomId}_description` : undefined;
          // The button is named by its own words; what stands beside it describes it.
          const buttonDescribedBy = [labelText != null ? buttonLabelId : undefined, buttonDescriptionId].filter(Boolean).join(" ") || undefined;
          return (
            <Fragment key={cellKey}>
              {labelText != null ? (
                <div
                  className="phi-form-cell phi-form-cell--label"
                  style={{
                    ...cellProperties("label"),
                    justifyContent: layout.labelAlign === "end" ? "flex-end" : "flex-start",
                    color: token.colorTextHeading,
                    textAlign: layout.labelAlign === "end" ? "end" : "start",
                  }}
                >
                  <PhiFormFieldLabelText required={false}>
                    {renderLabel(labelText, buttonLabelId, providerDescription)}
                  </PhiFormFieldLabelText>
                </div>
              ) : null}
              <div className="phi-form-cell phi-form-cell--control" data-phi-form-field={field.key} style={cellProperties("control")}>
                {buttonDescriptionId ? <span id={buttonDescriptionId} hidden>{providerDescription}</span> : null}
                <PhiFormFieldAriaProvider value={{ describedBy: buttonDescribedBy, invalid: false, required: false }}>
                  <provider.Control
                    field={field}
                    label={labelText}
                    description={providerDescription}
                    controlLabel={textOverride?.controlLabel ?? resolvePhiFormText(field.controlLabel!, labels, formConfig)}
                    labels={labels}
                    formConfig={formConfig}
                    size={size}
                    disabled={disabled || submitting || readOnly || field.config?.disabled === true || fieldDisabled !== "not-matched" ||
                      (field.button.kind === "submit" && submitDisabled)}
                    onPress={() => pressButton(field)}
                  />
                </PhiFormFieldAriaProvider>
              </div>
            </Fragment>
          );
        }

        const placeholderWhen = readPhiFormPlaceholderWhen(field);
        const placeholderText = placeholderWhen &&
          evaluatePhiRuntimeConditionExpression(placeholderWhen.when, {
            form: formValues,
            controllers: conditionControllerStates,
          }) === "matched"
          ? placeholderWhen.text
          : field.placeholder;
        const resolvedRules = rules.map((rule) => {
          const validationProvider = activeRegistry.validationRulesByKey.get(
            rule.providerKey,
          );
          if (!validationProvider) {
            return {
              async validator() {
                throw new Error(
                  `Missing validation provider: ${rule.providerKey}`,
                );
              },
            };
          }

          return validationProvider.createRule({
            field,
            rule,
            message: rule.message
              ? resolvePhiFormText(rule.message, labels, formConfig)
              : undefined,
          });
        });
        const required = rules.some(
          (rule) =>
            rule.providerKey === PHI_FORM_VALIDATION_PROVIDER_KEYS.required,
        );
        /*
         * A label of its own, not Ant Design's. Its own grid item cannot live inside the Form Item that
         * would draw it, and a field whose label carries its own range is the entire point of the
         * contract. What is lost with it -- the required marker and the link to the control -- is drawn
         * here instead.
         */
        const drawsOwnHeading = field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.table ||
          field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.tree ||
          field.fieldProviderKey === PHI_FORM_FIELD_PROVIDER_KEYS.list;
        const named = !hidden && !honeypot && !field.controlLabel && labelText != null;
        const showLabel = named && !drawsOwnHeading;

        return (
          <Fragment key={field.key}>
            {showLabel ? (
              <label
                htmlFor={phiFormFieldTakesLabelFor(field.fieldProviderKey) ? fieldDomId : undefined}
                className="phi-form-cell phi-form-cell--label"
                style={{
                  ...cellProperties("label"),
                  justifyContent: layout.labelAlign === "end" ? "flex-end" : "flex-start",
                  color: token.colorTextHeading,
                  textAlign: layout.labelAlign === "end" ? "end" : "start",
                }}
              >
                <PhiFormFieldLabelText required={required}>{renderedFieldLabel}</PhiFormFieldLabelText>
              </label>
            ) : null}
            <div
              className="phi-form-cell phi-form-cell--control"
              data-phi-form-field={field.key}
              aria-hidden={honeypot || undefined}
              style={{
                ...cellProperties("control"),
                ...resolveHoneypotStyle(provider.presentation),
              }}
            >
              {/*
                A table, a tree or a list draws its label as its own heading, so the Form draws none; the
                words are still here, out of sight, for the field's group to be named by.
              */}
              {named && drawsOwnHeading ? <span id={labelTextId} hidden>{labelText}</span> : null}
              {named && descriptionId ? <span id={descriptionId} hidden>{providerDescription}</span> : null}
              <PhiFormFieldItem
                name={field.key}
                messageVariables={{ label: labelText ?? field.key }}
                hidden={hidden}
                valuePropName={provider.valuePropName}
                dependencies={dependencies}
                required={required}
                rules={resolvedRules.length === 0 ? undefined : resolvedRules}
                style={{ marginBottom: 0 }}
              >
                {(reportErrors) => (
                <PhiResolvedFormFieldControl
                  labelledBy={named ? labelTextId : undefined}
                  descriptionId={named ? descriptionId : undefined}
                  onErrors={reportErrors}
                  provider={provider}
                  field={field}
                  label={providerLabel}
                  description={providerDescription}
                  controlLabelOverride={textOverride?.controlLabel}
                  labels={labels}
                  formConfig={formConfig}
                  placeholder={
                    placeholderText
                      ? resolvePhiFormText(placeholderText, labels, formConfig)
                      : undefined
                  }
                  disabled={disabled || submitting || fieldReadOnly || field.config?.disabled === true || fieldDisabled !== "not-matched"}
                  readOnly={fieldReadOnly}
                  formContext={fieldFormContext}
                  size={size}
                  getPopupContainer={getPopupContainer}
                  formValues={formValues}
                  mediaLimits={mediaLimits}
                  addonId={addonId}
                  onChosenOptionFlags={field.optionsProvider ? optionFlagReporters.get(field.key) : undefined}
                  onResolvedOptions={field.optionsProvider ? derivedOptionReporters.get(field.key) : undefined}
                />
                )}
              </PhiFormFieldItem>
            </div>
          </Fragment>
        );
      })}
      </Form>
    </div>
  );
});
