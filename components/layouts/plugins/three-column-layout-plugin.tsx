import type { PhiCmsLayoutPlugin } from "../../../types";
import type { PhiCmsThreeColumnLayoutConfig } from "../../../types/cms-config";
import { parsePhiCmsThreeColumnLayoutConfig } from "../../../types/cms-config";
import { resolvePhiLayoutAnchor } from "../phi-layout-contract";
import { PhiThreeColumnLayout } from "../phi-three-column-layout";
import { definePhiLayoutRenderers } from "../layout-plugin-renderers";
import { resolvePhiLayoutCommonProps } from "../layout-common-props";
import { PHI_THREE_COLUMN_LAYOUT_DEFINITION } from "../layout-definitions";

export const PHI_THREE_COLUMN_LAYOUT_PLUGIN: PhiCmsLayoutPlugin<PhiCmsThreeColumnLayoutConfig> = {
  ...PHI_THREE_COLUMN_LAYOUT_DEFINITION,
  parseConfig: parsePhiCmsThreeColumnLayoutConfig,
  ...definePhiLayoutRenderers<PhiCmsThreeColumnLayoutConfig>((
    { node, config, renderSequentialSlotChildren },
    renderMode,
  ) => (
    <PhiThreeColumnLayout
      key={`layout-${node.id}`}
      blockId={node.id}
      layoutKind="threecol"
      slots={renderSequentialSlotChildren(node)}
      balancedSides={config.balancedSides}
      sideShare={config.sideShare}
      gap={config.gap}
      align={config.align}
      justify={config.justify}
      wrap={config.wrap}
      leftWidth={config.leftWidth}
      middleWidth={config.middleWidth}
      rightWidth={config.rightWidth}
      editSlotAnchor={resolvePhiLayoutAnchor(config.anchor, PHI_THREE_COLUMN_LAYOUT_DEFINITION.defaultAnchor)}
      {...resolvePhiLayoutCommonProps(config)}
      renderMode={renderMode}
    />
  )),
};
