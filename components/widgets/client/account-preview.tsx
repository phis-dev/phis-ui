"use client";

import { usePhiAuthoringToolsLabels } from "./shared/phi-authoring-tools-labels";
import { PhiAccountMenu, type PhiAccountMenuLabels } from "../../menus/phi-account-menu";

export type PhiAccountWidgetPreviewProps = {
  /** Absent in the Builder, where the authoring tools' labels carry the menu's words. */
  labels?: { menu: PhiAccountMenuLabels };
  config?: { variant?: "full" | "compact" | "icon-only"; showLabel?: boolean; showChevron?: boolean };
};

/**
 * The account menu on the Builder's canvas: the same `PhiAccountMenu` the live Widget draws, for a sample
 * signed-in viewer named by the Widget's own (translated) "Account" label, so no word of it is a literal.
 */
export function PhiAccountWidgetPreview({ labels, config }: PhiAccountWidgetPreviewProps) {
  const authoringLabels = usePhiAuthoringToolsLabels();
  const menuLabels = labels?.menu ?? authoringLabels.accountMenu;
  return (
    <div>
      <PhiAccountMenu
        labels={menuLabels}
        state={{ kind: "authenticated", displayName: menuLabels.trigger.account }}
        mode={config?.variant ?? "full"}
        showLabel={config?.showLabel}
        showChevron={config?.showChevron}
      />
    </div>
  );
}
