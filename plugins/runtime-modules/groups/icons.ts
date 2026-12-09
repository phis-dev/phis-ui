import { createPhiModuleIconName } from "../../../constants/module-identity";
import { definePhiModuleIcons } from "../../../helpers/module-icons";
import { PHI_GROUPS_RUNTIME_MODULE_ID } from "./ids";

/**
 * The icons this Module registers, named `module:@phis/ui/modules/groups/<name>`.
 *
 * Ant Design has no building for a company that is not a bank, so the factory is drawn here in the
 * same outline style (1024 view box, 64 units of stroke, `currentColor`). The groups list's "Show
 * company" column wears it as its heading, and it is there only where this Module is active.
 */
export const PHI_GROUPS_RUNTIME_MODULE_ICONS = definePhiModuleIcons([
  {
    // A literal: the preset icon vocabulary check reads the registered names from this call.
    name: "company",
    label: "Company",
    drawing: {
      viewBox: "0 0 1024 1024",
      paths: [
        "M160 928L96 928L96 416L160 416ZM83.2 454.4L121.6 403.2L428.8 633.6L390.4 684.8ZM416 672L352 672L352 416L416 416ZM339.2 454.4L377.6 403.2L684.8 633.6L646.4 684.8ZM672 672L608 672L608 416L672 416ZM595.2 454.4L633.6 403.2L940.8 633.6L902.4 684.8ZM96 928L96 864L928 864L928 928ZM928 672L864 672L864 128L928 128ZM736 128L800 128L800 576L736 576ZM736 192L736 128L928 128L928 192Z",
      ],
    },
  },
]);

export const PHI_GROUPS_COMPANY_ICON = createPhiModuleIconName(PHI_GROUPS_RUNTIME_MODULE_ID, "company");
