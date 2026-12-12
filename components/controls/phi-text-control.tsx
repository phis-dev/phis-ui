"use client";

import {
  Suspense,
  type CSSProperties,
  type FocusEventHandler,
  type KeyboardEventHandler,
  type ReactNode,
  type Ref,
} from "react";

import type { PhiControlSize, PhiControlVariant } from "../../types/control";
import {
  resolvePhiTextInputKind,
  type PhiTextControlInputRef,
  type PhiTextControlTextAreaRef,
  type PhiTextInputType,
} from "./phi-text-types";
import { PhiLabeledControl, usePhiControlLabel, type PhiFormFieldAriaAttributes } from "./phi-labeled-control";
import { PhiTextControlAdapter } from "./phi-text-control-lazy";

export type PhiTextControlPresentation = "input" | "password" | "textarea" | "hidden";

export type PhiTextControlProps = {
  /** The DOM id of the input, so a `<label for>` outside the control can name it. */
  id?: string;
  /**
   * The field's name in a form that submits the browser's way -- a `GET` form the page answers by its
   * query. Only such a form has a use for it; a controlled field in a Form host reads its value.
   */
  name?: string;
  value?: string | null;
  label?: ReactNode;
  description?: ReactNode;
  inputType?: PhiTextInputType;
  presentation?: PhiTextControlPresentation;
  disabled?: boolean;
  readOnly?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  placeholder?: string;
  ariaLabel?: string;
  prefix?: ReactNode;
  autoFocus?: boolean;
  autoComplete?: string;
  /** `false` turns the browser's spell checking off: a key, a token, a certificate. */
  spellCheck?: boolean;
  minLength?: number;
  maxLength?: number;
  rows?: number;
  /** How many characters wide a text area is where nothing else states a width. */
  cols?: number;
  autoSize?: boolean | { minRows?: number; maxRows?: number };
  tabIndex?: number;
  size?: PhiControlSize;
  variant?: PhiControlVariant;
  inputRef?: Ref<PhiTextControlInputRef>;
  textareaRef?: Ref<PhiTextControlTextAreaRef>;
  onChange?: (nextValue: string | null) => void;
  onPressEnter?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onFocus?: FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onBlur?: FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onClear?: () => void;
  style?: CSSProperties;
  /**
   * The style of the field's own text, where `style` places the control as a whole.
   *
   * Text that is edited where it is read -- a heading typed into in place -- has to look like the text
   * it replaces, in its size, weight and colour. That styling belongs to the field and not to the box
   * around it, and an Ant Design input draws those as two elements once it has a clear button.
   */
  inputStyle?: CSSProperties;
};


const PLACEHOLDER_SIZE_CLASS = { small: " ant-input-sm", medium: "", large: " ant-input-lg" } as const;

/**
 * The field as it stands until the primitive has loaded -- a field mounted in the browser rather than
 * rendered with the page: the element the primitive draws, with its classes, so the structure CSS gives
 * it the size and look it will have, showing the value and taking nothing. A hidden field carries its
 * value for a form the browser submits.
 */
function PhiTextControlPlaceholder({
  id,
  name,
  value,
  inputType,
  presentation,
  placeholder,
  ariaLabel,
  labelledBy,
  fieldAria,
  rows,
  size,
  variant = "outlined",
  disabled,
  style,
}: Pick<PhiTextControlProps, "id" | "name" | "value" | "inputType" | "presentation" | "placeholder" | "ariaLabel" | "rows" | "size" | "variant" | "disabled" | "style"> & {
  labelledBy?: string;
  fieldAria?: PhiFormFieldAriaAttributes;
}) {
  if (presentation === "hidden") {
    return <input type="hidden" id={id} name={name} value={value ?? ""} readOnly />;
  }
  const className = `ant-input ant-input-${variant}${PLACEHOLDER_SIZE_CLASS[size ?? "medium"]}${disabled ? " ant-input-disabled" : ""}`;
  const common = {
    id,
    name,
    className,
    value: value ?? "",
    placeholder,
    "aria-label": ariaLabel,
    "aria-labelledby": labelledBy,
    ...fieldAria,
    "aria-busy": true,
    disabled,
    readOnly: true,
    style,
  };
  return presentation === "textarea"
    ? <textarea {...common} rows={rows} />
    : <input {...common} type={presentation === "password" ? "password" : resolvePhiTextInputKind(inputType).type} />;
}

export function PhiTextControl({ label, description, ...field }: PhiTextControlProps) {
  const { labelId, labelledBy, fieldAria } = usePhiControlLabel(label, field.ariaLabel);
  if (field.presentation === "hidden") {
    return (
      <Suspense fallback={<PhiTextControlPlaceholder {...field} />}>
        <PhiTextControlAdapter {...field} labelledBy={labelledBy} />
      </Suspense>
    );
  }
  return (
    <PhiLabeledControl label={label} labelId={labelId} description={description} fill={field.style?.width === "100%"}>
      <Suspense fallback={<PhiTextControlPlaceholder {...field} labelledBy={labelledBy} fieldAria={fieldAria} />}>
        <PhiTextControlAdapter {...field} labelledBy={labelledBy} fieldAria={fieldAria} />
      </Suspense>
    </PhiLabeledControl>
  );
}
