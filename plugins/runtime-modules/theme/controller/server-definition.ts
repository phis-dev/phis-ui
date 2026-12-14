import "server-only";

import { resolvePhiCmsDescriptorCatalog } from "../../descriptor-compiler";
import type { PhiRuntimeControllerDefinition } from "../../../../types";
import { buildPhiThemeSetSelectOptions } from "../set-options";
import { getPhiThemeSelectLabels } from "../../../../components/widgets/label-sets/theme-select";
import { getPhiHistoryLabels } from "../../../../components/widgets/label-sets/history";
import {
  PHI_THEME_RUNTIME_CONTROLLER_DEFINITION,
  type PhiThemeRuntimeControllerConfig,
  type PhiThemeRuntimeControllerPreload,
} from "./definition";
import { buildPhiWidgetLabelTranslatorOptions } from "../../../../components/widgets/label-sets/runtime-options";

export const PHI_THEME_RUNTIME_CONTROLLER_SERVER_DEFINITION = {
  ...PHI_THEME_RUNTIME_CONTROLLER_DEFINITION,
  serverPreload: async ({ runtime, runtimeModuleCatalog }) => {
    const translatorOptions = buildPhiWidgetLabelTranslatorOptions(runtime);
    const [historyLabels, selectLabels] = await Promise.all([
      getPhiHistoryLabels(translatorOptions),
      getPhiThemeSelectLabels(translatorOptions),
    ]);
    return {
      setOptions: buildPhiThemeSetSelectOptions(resolvePhiCmsDescriptorCatalog(runtimeModuleCatalog), selectLabels),
      selectLabels,
      historyLabels,
    };
  },
} satisfies PhiRuntimeControllerDefinition<PhiThemeRuntimeControllerConfig, PhiThemeRuntimeControllerPreload>;
