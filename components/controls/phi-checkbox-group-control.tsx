"use client";

import { Checkbox, Flex } from "antd";

import type { PhiControlSize } from "../../types/control";
import { usePhiConfig } from "../root/phi-config-provider";
import type { PhiControlOption } from "./phi-control-options";
import { PhiControlOptionContent } from "./phi-control-option-content";
import { phiFormFieldAriaAttributes, usePhiFormFieldAria } from "./phi-labeled-control";

export type PhiCheckboxGroupControlProps<TValue extends string | number = string> = {
  value?: readonly TValue[];
  /** The group's accessible name; the group has no visible label of its own. */
  ariaLabel?: string;
  options: readonly PhiControlOption<TValue>[];
  disabled?: boolean;
  readOnly?: boolean;
  vertical?: boolean;
  /** As `PhiCheckboxControl`: a `small` group writes its options in the small text size. */
  size?: PhiControlSize;
  onChange?: (value: TValue[]) => void;
};

export function PhiCheckboxGroupControl<TValue extends string | number = string>({
  value,
  ariaLabel,
  options,
  disabled,
  readOnly,
  vertical,
  size,
  onChange,
}: PhiCheckboxGroupControlProps<TValue>) {
  const { token } = usePhiConfig();
  // In a Form field the group is named by the field's label and carries its messages; a group takes no `aria-required`.
  const field = usePhiFormFieldAria();
  return (
    <Checkbox.Group
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : field?.labelledBy}
      {...phiFormFieldAriaAttributes(field, { required: false })}
      value={[...(value ?? [])]}
      disabled={disabled || readOnly || !onChange}
      onChange={(nextValue) => onChange?.(nextValue as TValue[])}
      style={{ width: "100%" }}
    >
      <Flex vertical={vertical} gap="small" wrap={vertical ? false : "wrap"}>
        {options.map((option) => (
          <Checkbox key={option.value} value={option.value} disabled={option.disabled}>
            {size === "small" ? (
              <span style={{ fontSize: token.fontSizeSM }}>
                <PhiControlOptionContent option={option} presentation="option" />
              </span>
            ) : <PhiControlOptionContent option={option} presentation="option" />}
          </Checkbox>
        ))}
      </Flex>
    </Checkbox.Group>
  );
}
