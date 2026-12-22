"use client";

import { useState } from "react";

import { PhiColorFieldControl } from "../../../../../components/controls/phi-color-field-control";
import { usePhiControlSignalController } from "../../../../../components/widgets/client/shared/phi-control-signals";
import type { PhiColorWidgetConfig } from "./config";

export type PhiColorWidgetProps = {
  config: PhiColorWidgetConfig;
  blockId?: string | number | null;
  disabled?: boolean;
};

/** The Color Widget: the colour field Control, driven by its config and wired to its signals. */
export function PhiColorWidget({ config, disabled = config.disabled ?? false }: PhiColorWidgetProps) {
  const defaultValue = config.defaultValue ?? "#1677ff";
  // What the reader picked or a signal set, over the configured value until that one changes.
  const sourceValue = config.value;
  const [state, setState] = useState(() => ({ sourceValue, value: sourceValue }));
  const value = state.sourceValue === sourceValue ? state.value : sourceValue;
  const setValue = (next: string | undefined) => setState({ sourceValue, value: next });
  const controlSignals = usePhiControlSignalController<string>({
    key: config.key ?? "color",
    signalRoutes: config.signalRoutes,
    typeKey: "color",
    initialDisabled: disabled,
    initialReadOnly: config.readOnly === true,
    clearValue: defaultValue,
    onSetValue: setValue,
    coerceValue: (nextValue) => (typeof nextValue === "string" ? nextValue : null),
  });

  return (
    <PhiColorFieldControl
      label={config.label}
      value={value}
      defaultValue={defaultValue}
      tokenKey={config.key}
      mode={config.mode}
      showText={config.display === "swatch" ? false : undefined}
      allowClear={config.allowClear}
      disabled={controlSignals.disabled || controlSignals.readOnly}
      onChange={(nextValue) => {
        setValue(nextValue);
        controlSignals.emitChange(nextValue);
      }}
      onClear={() => {
        setValue(undefined);
        controlSignals.emitClear();
      }}
    />
  );
}
