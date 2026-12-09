import { describe, expect, it, vi } from "vitest";

/** Every label is a string saying its own path: the test reads the wiring, not the words. */
function labelsAt(path: string): unknown {
  return new Proxy({}, {
    get: (_target, key) => (key === Symbol.toPrimitive ? () => path : typeof key === "symbol" || key === "then" ? undefined : labelsAt(`${path}.${key}`)),
    ownKeys: () => [],
    getOwnPropertyDescriptor: () => undefined,
  });
}

vi.mock("./editor-translations-label-set", () => ({ getPhiEditorTranslationsPageLabels: async () => labelsAt("labels") }));
vi.mock("./editor-translations-widget-label-set", () => ({ getPhiEditorTranslationsWidgetLabels: async () => labelsAt("widget") }));
vi.mock("../../../../components/widgets/label-sets/runtime-options", () => ({ buildPhiWidgetLabelTranslatorOptions: () => ({}) }));

import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_KEYS } from "../ids";
import { PHI_LOCALIZATION_TABLE_PARAM_KEYS } from "../table-params";
import { buildPhiDefaultEditorTranslationsPageTree } from "./phi-default-editor-translations-page-tree";

const PAGE = {
  id: 12,
  siteId: 1,
  areaMask: 4,
  path: "/editor/translations",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 4,
  accessPolicy: PHI_VIEWER_ACCESS_ANYONE,
  titleMsgId: null,
  descriptionMsgId: null,
  heroRootLayoutNodeId: null,
  headerBottomRootLayoutNodeId: null,
  siderRightRootLayoutNodeId: null,
  footerTopRootLayoutNodeId: null,
  drawerRightRootLayoutNodeId: null,
  contentRootLayoutNodeId: null,
  layoutConfig: {},
} satisfies PhiCmsPageNode;

describe("the Editor translations page", () => {
  it("selects the rows a delete accepts, deletes the selection through the Provider and has no Created column", async () => {
    const tree = await buildPhiDefaultEditorTranslationsPageTree({ page: PAGE, runtime: { locale: { current: "en" }, site: { sourceLocale: "en", availableLocales: [] } } as never });
    const table = tree.contentWidgets.find((widget) => (widget.config as { presentation?: unknown } | null)?.presentation !== undefined)?.config as {
      source: { params: Record<string, unknown> };
      presentation: { columns: Array<{ key: string; secondary?: { fieldKey: string } }> };
      features: {
        rowSelection: unknown;
        actions: { bulk: Array<{ key: string; execution: string; mode?: string; icon?: string; confirm?: unknown }> };
      };
    };
    expect(table.features.rowSelection).toEqual({
      mode: "multiple",
      preserveSelectedRowIdentities: false,
      disabledWhen: { match: "any", conditions: [
        { source: "row", valuePath: "hasTranslation", operator: "falsy" },
        { source: "row", valuePath: "protected", operator: "truthy" },
      ] },
    });
    expect(table.features.actions.bulk).toMatchObject([{ key: "deleteSelected", execution: "provider", mode: "danger", icon: "antd:delete", confirm: expect.anything() }]);
    expect(table.source.params).toHaveProperty(PHI_LOCALIZATION_TABLE_PARAM_KEYS.deleteFailedText);
    const keys = table.presentation.columns.map((column) => column.key);
    expect(keys).not.toContain("createdAt");
    expect(table.presentation.columns.find((column) => column.key === "updatedAt")?.secondary).toEqual({ fieldKey: "lastUsedOn", renderer: "date" });
  });

  it("describes the bulk delete as a destructive selection action that asks first", () => {
    const provider = PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((descriptor) => descriptor.key === PHI_LOCALIZATION_RUNTIME_DATA_PROVIDER_KEYS.table);
    const resources = (provider && "resources" in provider ? provider.resources : undefined) ?? [];
    const editor = resources.find((resource) => resource.resourceKey === "editorTranslations");
    expect(editor?.actions).toContainEqual({ key: "deleteSelected", title: "Delete selected translations", scope: "selection", intent: "destructive", confirmation: "required" });
    expect(editor?.fields.map((field) => field.key)).not.toContain("createdAt");
  });
});
