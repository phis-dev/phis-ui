import { PHI_SHARED_PACKAGE_NAME } from "../../../types/signals";
import type { PhiRuntimeModuleDefinition } from "../../../types/cms-plugins";
import type { PhiRuntimeModuleId } from "../contracts";
import { createPhiSharedRuntimeDataProviderKey } from "../../../constants/runtime-data-provider-key";
import { createPhiPresetCmsInstanceId } from "../../../types/cms-instance-id";

export const PHI_EDITOR_RUNTIME_MODULE_ID =
  `${PHI_SHARED_PACKAGE_NAME}/modules/editor` as const satisfies PhiRuntimeModuleId;

/**
 * The Module's identity as its Label Sets inherit it (`definePhiRuntimeModuleLabelSet`): the id and,
 * where a Module declares one, its source locale. Stated here beside the id and spread into the
 * definition, so a Label Set a tree or a form reads does not import the definition that imports the
 * tree -- and a Module that writes in another language says so once.
 */
export const PHI_EDITOR_RUNTIME_MODULE_IDENTITY = {
  moduleId: PHI_EDITOR_RUNTIME_MODULE_ID,
} as const satisfies Pick<PhiRuntimeModuleDefinition, "moduleId" | "sourceLocale">;

/**
 * The Publisher's queue (phis-server CONTENT.md, Submission): what waits for somebody to put it live. A
 * Page of the Editor Area itself rather than of a Module, because every content Module's submissions land
 * in it -- Widget content, News, and whatever content type comes next.
 */
export const PHI_EDITOR_RELEASES_DATA_PROVIDER_KEY = createPhiSharedRuntimeDataProviderKey("tables", "editor-releases");

/** The one resource the queue's Provider answers. */
export const PHI_EDITOR_RELEASES_RESOURCE_KEY = "items";

export const PHI_EDITOR_RELEASES_PAGE_PRESET_KEY = "editor-releases-page";

export const PHI_EDITOR_RELEASES_WIDGET_ID = createPhiPresetCmsInstanceId({
  domain: "page",
  ownerModuleId: PHI_EDITOR_RUNTIME_MODULE_ID,
  presetKey: PHI_EDITOR_RELEASES_PAGE_PRESET_KEY,
  nodeKey: "widgetReleases",
});

/** The Texts list: every Widget text of the Site, to find one without knowing its Page. */
export const PHI_EDITOR_TEXTS_DATA_PROVIDER_KEY = createPhiSharedRuntimeDataProviderKey("tables", "editor-texts");
export const PHI_EDITOR_TEXTS_RESOURCE_KEY = "texts";
export const PHI_EDITOR_TEXTS_PAGE_PRESET_KEY = "editor-texts-page";

/** The Pages workspace: one Page, or an Area's header and footer, with its texts editable in place. */
export const PHI_EDITOR_PAGES_PAGE_PRESET_KEY = "editor-pages-page";
export const PHI_EDITOR_PAGE_TEXTS_WIDGET_TYPE_KEY = "editor-page-texts";

/** The address of the Pages workspace as the Area serves it, and the two query parameters it reads. */
export const PHI_EDITOR_PAGES_PATH = "/editor/phis/ui/pages";
export const PHI_EDITOR_PAGES_AREA_PARAM = "area";
export const PHI_EDITOR_PAGES_PAGE_PARAM = "page";
/** The `page` value that names an Area's header and footer instead of a Page. */
export const PHI_EDITOR_PAGES_SHELL_VALUE = "chrome";
