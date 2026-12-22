import {
} from "../../../constants/cms-layout-types";
import type { PhiCmsLayoutPlugin } from "../../../types";
import type { PhiCmsContentLayoutConfig } from "../../../types/cms-config";
import { parsePhiCmsContentLayoutConfig } from "../../../types/cms-config";
import { PhiContentLayout } from "../phi-content-layout";
import { definePhiLayoutRenderers } from "../layout-plugin-renderers";
import { resolvePhiLayoutCommonProps } from "../layout-common-props";
import { PHI_CONTENT_LAYOUT_DEFINITION } from "../layout-definitions";
import { resolvePhiLayoutAnchor } from "../phi-layout-contract";

export const PHI_CONTENT_LAYOUT_PLUGIN: PhiCmsLayoutPlugin<PhiCmsContentLayoutConfig> = {
  ...PHI_CONTENT_LAYOUT_DEFINITION,
  parseConfig: parsePhiCmsContentLayoutConfig,
  ...definePhiLayoutRenderers<PhiCmsContentLayoutConfig>(({ node, config, renderChildren }, renderMode) => (
    <PhiContentLayout
      key={`layout-${node.id}`}
      blockId={node.id}
      layoutKind="content"
      slots={renderChildren(node)}
      renderMode={renderMode}
      {...resolvePhiLayoutCommonProps(config)}
      margin={config.margin}
      editSlotAnchor={resolvePhiLayoutAnchor(config.anchor, PHI_CONTENT_LAYOUT_DEFINITION.defaultAnchor)}
    />
  )),
};
