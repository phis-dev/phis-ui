"use client";

import { useMemo, type ReactNode } from "react";
import { Select } from "antd";
import type { SelectProps } from "antd";

import type { PhiControlSize, PhiControlVariant } from "../../types/control";
import type { PhiControlOption } from "./phi-control-options";
import { PhiControlOptionContent } from "./phi-control-option-content";
import { PhiLabeledControl, usePhiControlLabel } from "./phi-labeled-control";
import { groupPhiSelectOptions } from "./phi-select-control";
import { usePhiSelectContentWidth } from "./phi-select-content-width";

export type PhiMultiSelectControlProps<TValue extends string | number = string> = {
  /** The DOM id of the input, so a `<label for>` outside the control can name it. */
  id?: string;
  value?: readonly TValue[];
  label?: string;
  description?: ReactNode;
  /**
   * The accessible name where no visible label stands beside the field -- a filter in a picker's header.
   * It takes precedence over `label`, as on `PhiSelectControl`.
   */
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  allowCustom?: boolean;
  allowClear?: boolean;
  options: readonly PhiControlOption<TValue>[];
  maxTagCount?: number | "responsive";
  size?: PhiControlSize;
  variant?: PhiControlVariant;
  popupMatchSelectWidth?: boolean | number;
  /** Where the list is mounted; the document's end where left out. */
  getPopupContainer?: SelectProps["getPopupContainer"];
  style?: SelectProps["style"];
  onFocus?: () => void;
  onBlur?: () => void;
  onChange?: (value: TValue[]) => void;
};

export function PhiMultiSelectControl<TValue extends string | number = string>({
  id,
  value,
  label,
  description,
  ariaLabel,
  placeholder,
  disabled,
  readOnly,
  allowCustom,
  allowClear,
  options,
  maxTagCount,
  size,
  variant,
  popupMatchSelectWidth = false,
  getPopupContainer,
  style,
  onFocus,
  onBlur,
  onChange,
}: PhiMultiSelectControlProps<TValue>) {
  const { labelId, labelledBy, fieldAria } = usePhiControlLabel(label, ariaLabel);
  // Options that name a group are listed under its heading, as the Select lists them.
  const selectOptions = useMemo(
    () => groupPhiSelectOptions(options.map((option) => ({
      value: option.value,
      // Keep labels non-primitive so rc-select cannot add native HTML titles.
      label: <>{option.label}</>,
      searchLabel: option.label,
      option,
      disabled: option.disabled,
    }))),
    [options],
  );
  /*
   * An empty box would collapse to its arrow. It keeps at least its placeholder's width (and never less
   * than a compact control, as a single Select), as a floor only: tags widen it up to `maxWidth`, and
   * a `style.width` (also "100%") or `style.minWidth` of its own takes the place of it. `min(..., 100cqw)`
   * keeps the floor inside a narrow container. Not `100%`: a percentage in `min-width` cannot be resolved
   * against a parent that is as wide as this box (a filter in a header row), so it counted as 0 there and
   * the box stayed as narrow as its arrow. `cqw` is the nearest container's width, the viewport's without one: in a Form, the field's cell (`.phi-form-cell--control`, styles/layout.css), not the Form that holds every column.
   */
  const floorWidth = usePhiSelectContentWidth({
    enabled: style?.width === undefined && style?.minWidth === undefined,
    options: [],
    placeholder,
    size,
    capped: false,
  });
  const boxStyle = floorWidth ? { minWidth: `min(${floorWidth}, 100cqw)`, ...style } : style;
  const control = (
    <Select
      id={id}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      {...fieldAria}
      mode={allowCustom ? "tags" : "multiple"}
      allowClear={allowClear}
      value={[...(value ?? [])]}
      placeholder={placeholder}
      disabled={disabled || readOnly || !onChange}
      options={selectOptions}
      optionFilterProp={["searchLabel", "value"]}
      optionRender={(option) => {
        /*
         * With `allowCustom` the Select offers what is being typed as an option of its own, and that one
         * carries no Phi option: it is a value nobody declared yet, drawn as the text it is.
         */
        const item = (option.data as { option?: PhiControlOption<TValue> }).option;
        return item
          ? <PhiControlOptionContent option={item} presentation="dropdown" />
          : <>{String(option.value ?? "")}</>;
      }}
      labelRender={(selectedOption) => {
        const selected = options.find((option) => option.value === selectedOption.value);
        return selected
          ? <PhiControlOptionContent option={selected} presentation="selection" />
          : selectedOption.label;
      }}
      maxTagCount={maxTagCount}
      popupMatchSelectWidth={popupMatchSelectWidth}
      getPopupContainer={getPopupContainer}
      size={size}
      variant={variant}
      onFocus={onFocus}
      onBlur={onBlur}
      onChange={onChange}
      style={boxStyle}
    />
  );

  return <PhiLabeledControl label={label} labelId={labelId} description={description} fill={style?.width === "100%"}>{control}</PhiLabeledControl>;
}
