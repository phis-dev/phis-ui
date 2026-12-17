import { describe, expect, it, vi } from "vitest";

/** Every label is a string saying its own path: the test reads the wiring, not the words. */
function labelsAt(path: string): unknown {
  return new Proxy({}, {
    get: (_target, key) => (key === Symbol.toPrimitive ? () => path : typeof key === "symbol" || key === "then" ? undefined : labelsAt(`${path}.${key}`)),
    ownKeys: () => [],
    getOwnPropertyDescriptor: () => undefined,
  });
}

vi.mock("../../../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://x", internalToken: "t" }),
}));
vi.mock("./admin-cdn-label-set", () => ({ getPhiAdminCdnPageLabels: async () => labelsAt("labels") }));
vi.mock("../widgets/upload/labels", () => ({ getPhiCdnUploadWidgetLabels: async () => labelsAt("upload") }));

import { PhiCmsPageType, PhiCmsStatus } from "../../../../constants/phi-cms";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../types/access";
import type { PhiCmsPageNode } from "../../../../types/cms";
import { PHI_CDN_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "../data-providers";
import { PHI_CDN_RUNTIME_DATA_PROVIDER_KEYS, PHI_CDN_TABLE_RESOURCE_KEYS } from "../ids";
import { PHI_CDN_TABLE_PARAM_KEYS } from "../table-params";
import { buildPhiDefaultAdminCdnPageTree } from "./phi-default-admin-cdn-page-tree";

const PAGE = {
  id: 11,
  siteId: 1,
  areaMask: 8,
  path: "/admin/cdn",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 8,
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

describe("the Admin CDN page", () => {
  it("selects rows, never a deleted one, and deletes the selection through the Provider", async () => {
    const tree = await buildPhiDefaultAdminCdnPageTree({ page: PAGE, runtime: { locale: { current: "en" } } as never });
    const table = tree.contentWidgets.find((widget) => (widget.config as { source?: { resourceKey?: string } } | null)?.source?.resourceKey === PHI_CDN_TABLE_RESOURCE_KEYS.files)?.config as {
      source: { params: Record<string, unknown> };
      features: {
        rowSelection: unknown;
        actions: { bulk: Array<{ key: string; execution: string; mode?: string; icon?: string; confirm?: { title: unknown } }> };
      };
    };
    expect(table.features.rowSelection).toEqual({
      mode: "multiple",
      preserveSelectedRowIdentities: false,
      disabledWhen: { source: "row", valuePath: "deleteDisabled", operator: "truthy" },
    });
    expect(table.features.actions.bulk).toMatchObject([{ key: "deleteSelected", execution: "provider", mode: "danger", icon: "delete", confirm: expect.anything() }]);
    expect(table.source.params).toHaveProperty(PHI_CDN_TABLE_PARAM_KEYS.deleteFailedText);
  });

  it("shows the access as a badge column and a filter that Core's access parameter takes", async () => {
    const tree = await buildPhiDefaultAdminCdnPageTree({ page: PAGE, runtime: { locale: { current: "en" } } as never });
    const table = tree.contentWidgets.find((widget) => (widget.config as { source?: { resourceKey?: string } } | null)?.source?.resourceKey === PHI_CDN_TABLE_RESOURCE_KEYS.files)?.config as {
      presentation: { columns: Array<{ key: string; renderer?: string; description?: unknown; sizing?: unknown; tagColorMap?: Record<string, unknown> }> };
      features: { filters: Array<{ key: string; defaultValue: string; options: Array<{ value: string }> }> };
    };
    const column = table.presentation.columns.find((entry) => entry.key === "access");
    expect(column).toMatchObject({ renderer: "badge", sizing: { mode: "content" }, tagColorMap: { private: "purple" } });
    expect(column?.description).toBeDefined();
    const filter = table.features.filters.find((entry) => entry.key === "access");
    expect(filter?.defaultValue).toBe("all");
    expect(filter?.options.map((option) => option.value)).toEqual(["all", "public", "private"]);
  });

  it("lists the allowed import hosts read-only, with a hint that the CLI changes them", async () => {
    const tree = await buildPhiDefaultAdminCdnPageTree({ page: PAGE, runtime: { locale: { current: "en" } } as never });
    const table = tree.contentWidgets.find((widget) => (widget.config as { source?: { resourceKey?: string } } | null)?.source?.resourceKey === PHI_CDN_TABLE_RESOURCE_KEYS.importHosts)?.config as {
      presentation: { columns: Array<{ key: string; description?: unknown }>; emptyState: { title: unknown } };
      features: Record<string, unknown>;
    };
    expect(table.presentation.columns).toMatchObject([{ key: "host", description: expect.anything() }]);
    expect(table.presentation.emptyState.title).toBeDefined();
    expect(table.features).not.toHaveProperty("actions");
    expect(table.features).not.toHaveProperty("rowSelection");
  });

  it("describes the bulk delete as a destructive selection action that asks first", () => {
    const provider = PHI_CDN_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((descriptor) => descriptor.key === PHI_CDN_RUNTIME_DATA_PROVIDER_KEYS.table);
    const resources = (provider && "resources" in provider ? provider.resources : undefined) ?? [];
    const files = resources.find((resource) => resource.resourceKey === PHI_CDN_TABLE_RESOURCE_KEYS.files);
    expect(files?.actions).toContainEqual({ key: "deleteSelected", title: "Delete selected", scope: "selection", intent: "destructive", confirmation: "required" });
  });
});
