import {
} from "../../../constants/cms-layout-types";
import type { PhiCmsLayoutPlugin } from "../../../types";
import type { PhiCmsFlexLayoutConfig } from "../../../types/cms-config";
import { parsePhiCmsFlexLayoutConfig } from "../../../types/cms-config";
import { resolvePhiLayoutAnchor } from "../phi-layout-contract";
import { PhiFlexLayout } from "../phi-flex-layout";
import { definePhiLayoutRenderers } from "../layout-plugin-renderers";
import { resolvePhiLayoutCommonProps } from "../layout-common-props";
import { PHI_FLEX_LAYOUT_DEFINITION } from "../layout-definitions";

export const PHI_FLEX_LAYOUT_PLUGIN: PhiCmsLayoutPlugin<PhiCmsFlexLayoutConfig> = {
  ...PHI_FLEX_LAYOUT_DEFINITION,
  parseConfig: parsePhiCmsFlexLayoutConfig,
  ...definePhiLayoutRenderers<PhiCmsFlexLayoutConfig>((
    { node, config, renderSequentialSlotChildren },
    renderMode,
  ) => (
    <PhiFlexLayout
      key={`layout-${node.id}`}
      blockId={node.id}
      layoutKind="flex"
      slots={renderSequentialSlotChildren(node)}
      renderMode={renderMode}
      gap={config.gap}
      distribution={config.distribution}
      wrap={config.wrap}
      editSlotAnchor={resolvePhiLayoutAnchor(config.anchor, PHI_FLEX_LAYOUT_DEFINITION.defaultAnchor)}
      verticalSeparators={config.verticalSeparators}
      separatorBeforeFirst={config.separatorBeforeFirst}
      separatorSpan={config.separatorSpan}
      {...resolvePhiLayoutCommonProps(config)}
      initialSlotStates={config.initialSlotStates}
    />
  )),
};
