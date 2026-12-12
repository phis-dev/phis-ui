"use client";

import { Input, theme } from "antd";
import type { OTPRef } from "antd/es/input/OTP";
import { useEffect, useImperativeHandle, useRef, type ChangeEvent, type CSSProperties } from "react";

import type { PhiOtpControlProps } from "./phi-otp-control";
import type { PhiTextControlProps } from "./phi-text-control";
import { resolvePhiTextInputKind } from "./phi-text-types";
import { PhiIcon } from "../shell/phi-icon";
import type { PhiFormFieldAriaAttributes } from "./phi-labeled-control";

/**
 * Ant Design's Input, TextArea and Password, for `PhiTextControl`, behind the one lazy boundary every
 * text field loads them through.
 *
 * The Input stack -- its styles, `@rc-component/input`, the text area's autosize, the password's eye --
 * is about 51 kB minified. The search box and every Form draw a text field, each from a lazily loaded
 * Render Client of its own, and Turbopack merged the stack into each of their chunks instead of keeping
 * it apart: a page with a search box and a Form loaded it twice (measured on the contact page
 * 06.12.2026). Loaded through one `import()` of this file, it is one chunk group, the same files for
 * every text field, whatever Turbopack's thresholds are. `PhiTextControl` and `PhiOtpControl` -- whose
 * cells are the same stack -- load it with `next/dynamic`, so a server render preloads it with the page,
 * and keep the label, which is theirs.
 */
export type PhiTextControlAdapterProps = Omit<PhiTextControlProps, "label" | "description"> & {
  /** The label the field is named by, where the Control draws one and no `ariaLabel` names it. */
  labelledBy?: string;
  /** What the Form says about the field the input stands in (`usePhiControlLabel`). */
  fieldAria?: PhiFormFieldAriaAttributes;
};

/*
 * The first line of a text area, where its clear button belongs.
 *
 * Ant Design hangs the button absolutely from the box's top at `paddingXS`, which is the middle of the
 * first line only for a text area at its own padding. A field restyled to stand in its text -- no
 * padding, the text's own type, as the inline editors are -- had the cross half a line below its line.
 * Where the field states its own top padding, the button is given one line of the field from there,
 * with the cross in its middle: `1lh` in the field's type. A field at Ant Design's padding keeps
 * Ant Design's place.
 */
function readBlockStartPadding(style: CSSProperties | undefined): string | null {
  const value = style?.paddingBlockStart ?? style?.paddingTop ?? style?.paddingBlock ?? style?.padding;
  if (value == null) return null;
  if (typeof value === "number") return `${value}px`;
  // The first value of a shorthand, read past the spaces inside a `calc()`.
  const text = String(value).trim();
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === "(") depth += 1;
    else if (character === ")") depth -= 1;
    else if (depth === 0 && /\s/u.test(character ?? "")) return text.slice(0, index);
  }
  return text || null;
}

function resolveTextAreaClearStyle(
  style: CSSProperties | undefined,
  inputStyle: CSSProperties | undefined,
): CSSProperties | null {
  const fieldPadding = readBlockStartPadding(inputStyle);
  if (fieldPadding == null) return null;
  const boxPadding = readBlockStartPadding(style) ?? "0px";
  const type: CSSProperties = inputStyle?.font != null
    ? { font: inputStyle.font }
    : {
        fontSize: inputStyle?.fontSize ?? "inherit",
        lineHeight: inputStyle?.lineHeight ?? "inherit",
        fontFamily: inputStyle?.fontFamily ?? "inherit",
      };
  return {
    ...type,
    insetBlockStart: `calc(${boxPadding} + ${fieldPadding})`,
    height: "1lh",
    display: "flex",
    alignItems: "center",
  };
}

export function PhiTextControlAdapter({
  id,
  labelledBy,
  fieldAria,
  name,
  value,
  inputType = "text",
  presentation = "input",
  disabled = false,
  readOnly = false,
  allowClear = true,
  clearLabel,
  placeholder,
  ariaLabel,
  prefix,
  autoFocus,
  autoComplete,
  spellCheck,
  minLength,
  maxLength,
  rows,
  cols,
  autoSize,
  tabIndex,
  size,
  variant,
  inputRef,
  textareaRef,
  onChange,
  onPressEnter,
  onKeyDown,
  onFocus,
  onBlur,
  onClear,
  style,
  inputStyle,
}: PhiTextControlAdapterProps) {
  const resolvedKind = resolvePhiTextInputKind(inputType);
  const { token } = theme.useToken();
  const stableAllowClear = {
    disabled: !allowClear,
    clearIcon: (
      <PhiIcon name="close" size={token.fontSizeIcon} ariaLabel={clearLabel} />
    ),
  };
  const commonProps = {
    ref: inputRef,
    id,
    name,
    "aria-label": ariaLabel,
    "aria-labelledby": labelledBy,
    ...fieldAria,
    autoFocus,
    autoComplete,
    spellCheck,
    minLength,
    maxLength,
    disabled: disabled || (!onChange && !readOnly),
    placeholder,
    readOnly,
    size,
    variant,
    tabIndex,
    value: value ?? "",
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange?.(event.target.value),
    onFocus,
    onBlur,
    onKeyDown,
    style,
  };

  if (presentation === "hidden") {
    return <Input {...commonProps} type="hidden" />;
  }

  if (presentation === "textarea") {
    return (
      <Input.TextArea
        {...commonProps}
        styles={{
          ...(inputStyle ? { textarea: inputStyle } : {}),
          ...(allowClear ? { clear: resolveTextAreaClearStyle(style, inputStyle) ?? undefined } : {}),
        }}
        ref={textareaRef}
        allowClear={stableAllowClear}
        onClear={onClear}
        autoSize={autoSize}
        rows={rows}
        cols={cols}
        onPressEnter={onPressEnter}
      />
    );
  }
  if (presentation === "password") {
    return (
      <Input.Password
        {...commonProps}
        styles={inputStyle ? { input: inputStyle } : undefined}
        allowClear={stableAllowClear}
        onClear={onClear}
        prefix={prefix}
        onPressEnter={onPressEnter}
      />
    );
  }
  return (
    <Input
      {...commonProps}
      styles={inputStyle ? { input: inputStyle } : undefined}
      allowClear={stableAllowClear}
      inputMode={resolvedKind.inputMode}
      prefix={prefix}
      suffix={resolvedKind.type === "search" ? <PhiIcon name="search" size="inherit" /> : undefined}
      type={resolvedKind.type}
      onClear={onClear}
      onPressEnter={onPressEnter}
    />
  );
}

export type PhiOtpControlAdapterProps = Omit<PhiOtpControlProps, "label" | "description"> & {
  labelledBy?: string;
  /** What the Form says about the field; Ant Design moves `aria-invalid` from the group onto each cell. */
  fieldAria?: PhiFormFieldAriaAttributes;
};

const DIGITS_ONLY = /\D/gu;
const NOT_ALPHANUMERIC = /[^0-9a-zA-Z]/gu;

export function PhiOtpControlAdapter({
  value,
  ariaLabel,
  labelledBy,
  fieldAria,
  length = 6,
  characters = "digits",
  mask,
  disabled = false,
  readOnly = false,
  autoFocus,
  size,
  variant,
  onChange,
  onComplete,
  onFocus,
  onBlur,
  handleRef,
}: PhiOtpControlAdapterProps) {
  const otpRef = useRef<OTPRef | null>(null);
  useImperativeHandle(handleRef, () => ({
    focus: () => otpRef.current?.focus(),
    blur: () => otpRef.current?.blur(),
  }), []);

  // Ant Design focuses the first cell only when it mounts with autoFocus; a control that is asked to
  // focus later, or re-rendered into view, asks explicitly.
  useEffect(() => {
    if (autoFocus && !disabled) otpRef.current?.focus();
  }, [autoFocus, disabled]);

  return (
    <Input.OTP
      ref={otpRef}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-describedby={fieldAria?.["aria-describedby"]}
      aria-invalid={fieldAria?.["aria-invalid"]}
      length={length}
      mask={mask}
      size={size}
      variant={variant}
      disabled={disabled || (!onChange && !onComplete && !readOnly)}
      autoComplete="one-time-code"
      inputMode={characters === "digits" ? "numeric" : "text"}
      formatter={(next) => next.replace(characters === "digits" ? DIGITS_ONLY : NOT_ALPHANUMERIC, "")}
      value={value ?? ""}
      onInput={(cells) => {
        if (!readOnly) onChange?.(cells.join(""));
      }}
      onChange={(complete) => {
        if (!readOnly) onComplete?.(complete);
      }}
      onFocus={onFocus ? () => onFocus() : undefined}
      onBlur={onBlur ? () => onBlur() : undefined}
    />
  );
}
