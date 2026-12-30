// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../components/runtime/runtime-module-context", () => ({
  usePhiRuntimeModuleState: () => ({
    moduleIds: new Set(["test"]),
    layoutTypes: { has: () => true },
    widgetTypes: { has: () => true },
    widgetDefinitionsByType: {
      get: () => ({ ownerModuleId: "test", renderPolicies: { authoring: "custom", preview: "custom" } }),
    },
  }),
}));
vi.mock("../../../plugins/runtime-modules/client-authoring-module", () => ({
  usePhiAuthoringLayoutDefinitionResolver: () => () => ({
    ownerModuleId: "test",
    renderPolicies: { authoring: "custom" },
    component: ({ children }: { children: (plugin: unknown) => ReactNode }) => children({
      parseConfig: (config: unknown) => config,
      renderEditor: ({ renderChildren }: { renderChildren: () => ReactNode }) => <div>{renderChildren()}</div>,
    }),
  }),
  usePhiRuntimeModuleAuthoringRegistration: () => ({
    WidgetModule: ({ children }: { children: (plugin: unknown) => ReactNode }) => children({
      title: "Heading",
      parseConfig: (config: unknown) => config,
      renderEditor: () => null,
    }),
  }),
}));
vi.mock("../../../components/runtime/runtime-module-render-client-manifest", async (original) => ({
  ...(await original<object>()),
  // The enhancer of a slot frame draws the scaffold's chrome, where the tools are, beside its content.
  PhiRuntimeModuleRenderClientHost: ({ componentProps }: { componentProps: { children?: ReactNode; chrome?: ReactNode } }) =>
    <>{componentProps.chrome}{componentProps.children}</>,
}));
vi.mock("./clients/widget-effects-editor", () => ({ PhiWidgetEffectsToolButton: () => null }));
vi.mock("./edit-scaffold-drawer", () => ({
  PhiEditScaffoldDrawer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { PhiConfigProvider } from "../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../components/root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../theme/phi-theme-palette";
import { createPhiDraftCmsInstanceId } from "../../../types/cms-instance-id";
import { renderPhiRootNodeScaffold } from "./render-root-node-scaffold";

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

afterEach(cleanup);

describe("the delete button of a Widget on the canvas", () => {
  it("is named for the Widget, not for a layout", () => {
    const root = {
      id: createPhiDraftCmsInstanceId({ domain: "page", draftRevisionId: 1, sequence: 1 }), kind: "layout", typeKey: "core/flex", regionKey: "content", title: "Column",
      childLayouts: [],
      childWidgets: [{ id: createPhiDraftCmsInstanceId({ domain: "page", draftRevisionId: 1, sequence: 2 }), widgetType: "core/heading", label: "Welcome", contentVersionId: null, sortOrder: 0, slotIndex: 0, config: {} }],
    };
    const view = render(
      <PhiConfigProvider
        locale={undefined}
        fonts={{}}
        fontFamilies={[]}
        mode="light"
        theme={themeState.themes.light}
        presets={PHI_CORE_THEME_PRESET_PLUGINS}
        customColors={resolvePhiPublishedThemeCustomColors(siteTheme, "light", PHI_CORE_THEME_PRESET_PLUGINS)}
        rootClassName=""
        rootStyle={{}}
        controlShape="rounded"
      >
        {renderPhiRootNodeScaffold(root as never, undefined, () => {}, () => {})}
      </PhiConfigProvider>,
    );

    expect(view.getByRole("button", { name: "Delete Welcome" })).toBeTruthy();
    expect(view.queryByRole("button", { name: "Delete layout" })).toBeNull();
  });
});
