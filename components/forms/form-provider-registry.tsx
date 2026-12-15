"use client";

import {
  createContext,
  useContext,
  useMemo,
  type ComponentType,
  type ReactNode,
} from "react";
import type { PhiFormControlRule } from "../controls/phi-form-control-contract";

import type {
  PhiFormFieldDescriptor,
  PhiFormFieldTypeProviderDescriptor,
  PhiFormProviderKey,
  PhiFormValidationProviderDescriptor,
  PhiFormValidationRuleDescriptor,
} from "../../types/form-descriptor";
import type { PhiControlOption } from "../controls/phi-control-options";
import type { PhiAddonMediaLimits } from "../../types/server-capabilities";
import type { PhiControlSize } from "../../types/control";

/**
 * How large a Form draws its fields: `medium`, the Controls' own default, or `small` for a picker, a
 * popover or a panel of chrome (FORMS.md, "Size"). The Controls' size vocabulary, without `large`.
 */
export type PhiFormSize = Extract<PhiControlSize, "small" | "medium">;

/**
 * Where a Form's fields mount their floating layers, given the element that opened one -- the
 * `getPopupContainer` every Control with a floating layer takes. A Form inside a popover passes one
 * that answers an element inside the popover: a layer mounted at the document's end stands outside it,
 * and the popover, or the editor beneath it, takes a click there for a click elsewhere.
 */
export type PhiFormPopupContainer = (triggerNode: HTMLElement) => HTMLElement;

export type PhiFormFieldProviderProps = {
  /**
   * The DOM id the form gives this field, unique on the page: the field's label points at it. A
   * Control that has an input to focus puts it there; one without leaves it unused.
   */
  id?: string;
  field: PhiFormFieldDescriptor;
  label?: string;
  description?: string;
  controlLabel?: string;
  labels?: Readonly<Record<string, string>>;
  placeholder?: string;
  options?: readonly PhiControlOption<string | number>[];
  value?: unknown;
  checked?: boolean;
  onChange?: (...args: unknown[]) => void;
  /**
   * A press of a `button` field, the one field that holds no value (FORMS.md, "Buttons among the fields"):
   * the Form decides what it does from the descriptor's `button`. Handed to that field type alone.
   */
  onPress?: () => void;
  disabled?: boolean;
  readOnly?: boolean;
  /**
   * The Form's size, handed to every field. A field draws each of its controls in it -- its inputs, its
   * buttons, the words beside a box -- and never a size of its own: a `medium` input in a `small` Form
   * stands out of every row around it. Held by `form-field-size.test.tsx` over every registered field.
   */
  size: PhiFormSize;
  /**
   * Where every floating layer the field opens is mounted -- a select's list, a picker's panel, a unit
   * list, a tooltip -- the Form's `getPopupContainer` (FORMS.md, "Popup container"). A field hands it to
   * each Control it draws that opens one, and never chooses a container of its own. Absent, each layer
   * goes where its Control puts it, the document's end. Held by `form-field-size.test.tsx` over every
   * registered field.
   */
  getPopupContainer?: PhiFormPopupContainer;
  /** Reports what has been typed. Absent where the field's provider is not searchable. */
  onSearch?: (search: string) => void;
  /** `false` where the provider answered the search itself, so the control must not filter it again. */
  filterOptionsLocally?: boolean;
  formContext?: {
    getValues(): Record<string, unknown>;
    setValues(values: Record<string, unknown>): void;
    /**
     * Holds the Form's submit while this field's value is not complete yet, with the sentence the field
     * shows if somebody submits anyway; `null` releases it. For a value that only arrives later -- an
     * upload whose Asset id comes once the body is there. A submit while a hold stands does not reach
     * the handler: it fails the way a rule fails, on this field and through `onValidationFailed`.
     *
     * A field whose parts each say what is wrong with them (the address) passes `onRefused`: a refused
     * submit then calls it instead of writing the sentence under the whole field, so no part's sentence
     * stands a second time below the last part.
     */
    holdSubmit(fieldKey: string, reason: string | null, onRefused?: () => void): void;
  };
  /**
   * The live values of the fields this Form watches -- those a `visibleWhen`, `disabledWhen` or options
   * dependency reads, and a money field's `currencyField` -- for a field whose own drawing follows a
   * sibling. Only those keys: any other is absent, however it is filled.
   */
  formValues?: Readonly<Record<string, unknown>>;
  /** What the Widget was placed with, for text a field takes from its placement rather than its form. */
  formConfig?: Readonly<Record<string, unknown>>;
  /**
   * The Media limits of the Add-on the Form's Module is bound to, as its manifest states them and the
   * capability snapshot hands them on (`PhiCapabilityProvider.media`). Absent for a Form of a Core-bound
   * Module and for an Add-on that states none. The Media fields apply them (FORMS.md); other fields have
   * nothing to do with them.
   */
  mediaLimits?: PhiAddonMediaLimits;
  /**
   * The id of the Add-on the Form's Module is bound to (its server binding's `providerId`); absent for a
   * Form of a Core-bound Module. The field that stores something an Add-on owns -- a credential of its
   * kinds (`secret-instance`) -- asks Core about this Add-on's, and a Form's config never names one.
   */
  addonId?: string;
};

export type PhiFormFieldTypeProvider = Omit<PhiFormFieldTypeProviderDescriptor, "ownerModuleId"> & {
  Control: ComponentType<PhiFormFieldProviderProps>;
  valuePropName?: string;
};

export type PhiFormValidationContext = {
  field: PhiFormFieldDescriptor;
  rule: PhiFormValidationRuleDescriptor;
  message?: string;
};

export type PhiFormValidationProvider = Omit<PhiFormValidationProviderDescriptor, "ownerModuleId"> & {
  createRule: (context: PhiFormValidationContext) => PhiFormControlRule;
};

export type PhiFormProviderRegistry = {
  fieldTypesByKey: ReadonlyMap<PhiFormProviderKey, PhiFormFieldTypeProvider>;
  validationRulesByKey: ReadonlyMap<PhiFormProviderKey, PhiFormValidationProvider>;
};

const PhiFormProviderRegistryContext =
  createContext<PhiFormProviderRegistry | null>(null);

function createUniqueProviderMap<TProvider extends { key: PhiFormProviderKey }>(
  kind: string,
  providers: readonly TProvider[],
) {
  const entries = new Map<PhiFormProviderKey, TProvider>();
  for (const provider of providers) {
    if (entries.has(provider.key)) {
      throw new Error(`Duplicate form ${kind} provider "${provider.key}".`);
    }
    entries.set(provider.key, provider);
  }
  return entries;
}

export function createPhiFormProviderRegistry({
  fieldTypes = [],
  validationRules = [],
}: {
  fieldTypes?: readonly PhiFormFieldTypeProvider[];
  validationRules?: readonly PhiFormValidationProvider[];
}): PhiFormProviderRegistry {
  return {
    fieldTypesByKey: createUniqueProviderMap("field type", fieldTypes),
    validationRulesByKey: createUniqueProviderMap("validation", validationRules),
  };
}

export function extendPhiFormProviderRegistry(
  ...registries: readonly PhiFormProviderRegistry[]
): PhiFormProviderRegistry {
  return createPhiFormProviderRegistry({
    fieldTypes: registries.flatMap((registry) => [...registry.fieldTypesByKey.values()]),
    validationRules: registries.flatMap((registry) => [...registry.validationRulesByKey.values()]),
  });
}

export function PhiFormProviderRegistryProvider({
  registry,
  children,
}: {
  registry: PhiFormProviderRegistry;
  children: ReactNode;
}) {
  const parent = useContext(PhiFormProviderRegistryContext);
  const composed = useMemo(
    () => parent ? extendPhiFormProviderRegistry(parent, registry) : registry,
    [parent, registry],
  );

  return (
    <PhiFormProviderRegistryContext.Provider value={composed}>
      {children}
    </PhiFormProviderRegistryContext.Provider>
  );
}

export function usePhiFormProviderRegistry() {
  return useContext(PhiFormProviderRegistryContext);
}
