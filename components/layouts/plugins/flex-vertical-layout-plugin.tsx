import {
} from "../../../constants/cms-layout-types";
import type { PhiCmsLayoutPlugin } from "../../../types";
import type { PhiCmsFlexVerticalLayoutConfig } from "../../../types/cms-config";
import {
  parsePhiCmsFlexVerticalLayoutConfig,
} from "../../../types/cms-config";
import { resolvePhiLayoutAnchor } from "../phi-layout-contract";
import { PhiFlexVerticalLayout } from "../phi-flex-vertical-layout";
import { definePhiLayoutRenderers } from "../layout-plugin-renderers";
import { resolvePhiLayoutCommonProps } from "../layout-common-props";
import { PHI_FLEX_VERTICAL_LAYOUT_DEFINITION } from "../layout-definitions";

export const PHI_FLEX_VERTICAL_LAYOUT_PLUGIN: PhiCmsLayoutPlugin<PhiCmsFlexVerticalLayoutConfig> = {
  ...PHI_FLEX_VERTICAL_LAYOUT_DEFINITION,
  parseConfig: parsePhiCmsFlexVerticalLayoutConfig,
  ...definePhiLayoutRenderers<PhiCmsFlexVerticalLayoutConfig>((
    { node, config, renderSequentialSlotChildren },
    renderMode,
  ) => (
    <PhiFlexVerticalLayout
      key={`layout-${node.id}`}
      blockId={node.id}
      layoutKind="verticalflex"
      slots={renderSequentialSlotChildren(node)}
      renderMode={renderMode}
      gap={config.gap}
      distribution={config.distribution}
      editSlotAnchor={resolvePhiLayoutAnchor(config.anchor, PHI_FLEX_VERTICAL_LAYOUT_DEFINITION.defaultAnchor)}
      {...resolvePhiLayoutCommonProps(config)}
      initialSlotStates={config.initialSlotStates}
    />
  )),
};
