"use client";

import type { ReactNode } from "react";

import type { PhiStepsWidgetConfig } from "./config";
import { usePhiStackChoiceController } from "../../../../../components/widgets/client/shared/phi-choice-controller";
import { PhiStepsControl } from "../../../../../components/controls/phi-steps-control";
import { PhiEmptyControl } from "../../../../../components/controls/phi-empty-control";

export function PhiStepsWidget({
  config,
  signalsEnabled = true,
  emptyHint,
}: {
  config?: PhiStepsWidgetConfig | null;
  blockId?: string | number | null;
  signalsEnabled?: boolean;
  /** Drawn while there are no steps -- in the Builder, a Stack mode with no Stack followed yet. */
  emptyHint?: ReactNode;
}) {
  const choice = usePhiStackChoiceController({
    config,
    signalsEnabled,
    typeKey: "steps",
    defaultKey: "steps",
  });
  /* A value that names no step is the first step: a sequence always stands somewhere. */
  const current = Math.max(0, choice.options.findIndex((option) => option.value === choice.value));
  const navigable = config?.navigable === true && !choice.disabled && !choice.readOnly;
  /* Under `past` a step not reached yet cannot be pressed, and is drawn so: the Control disables it. */
  const pastOnly = navigable && config?.navigableSteps === "past";

  if (choice.options.length === 0 && emptyHint) {
    return <PhiEmptyControl description={emptyHint} />;
  }

  return (
    <PhiStepsControl
      ariaLabel={config?.label}
      items={choice.options.map((option, index) => ({
        key: option.value,
        title: option.label,
        description: option.description,
        icon: option.icon,
        disabled: option.disabled || (pastOnly && index > current),
      }))}
      current={current}
      orientation={config?.orientation}
      titlePlacement={config?.titlePlacement}
      presentation={config?.stepMarker === "dot" ? "dot" : "default"}
      size={config?.controlSize}
      onChange={navigable
        ? (index) => {
            const option = choice.options[index];
            if (option && !(pastOnly && index > current)) choice.publish(option.value);
          }
        : undefined}
    />
  );
}
