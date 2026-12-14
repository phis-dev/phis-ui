// @vitest-environment happy-dom
import { cleanup, render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { PhiCmsPageType, PhiCmsStatus } from "../../../../../constants/phi-cms";
import { PHI_DIALOG_BODY_CONFIG, PHI_DIALOG_COMMANDS_CONFIG } from "../../../../../helpers/cms-dialog";
import { resolvePhiLayoutCreationPreset, resolvePhiLayoutDefaults } from "../../../../../helpers/cms-layout-defaults";
import { createPhiCmsPresetNodes } from "../../../../../helpers/cms-preset-nodes";
import { resolvePhiSurfaceStyle } from "../../../../../helpers/surface-style";
import {
  PHI_DIALOG_ACTIONS_GAP,
  PHI_DIALOG_ACTIONS_PADDING,
  PHI_DIALOG_ACTIONS_TOOLBAR,
  PHI_DIALOG_BODY,
} from "../../../../../helpers/dialog-chrome";
import { PHI_COMMAND_TOOLBAR_WIDGET_DEFINITION } from "./config";
import { PhiCommandToolbarWidget } from "./client";
import { PHI_LAYOUT_GAP, PHI_SPACE } from "../../../../../theme/antd-css-var-contract";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../../theme/phi-theme-palette";
import { PHI_VIEWER_ACCESS_ANYONE } from "../../../../../types/access";
import type { PhiCmsPageNode } from "../../../../../types/cms";
import { createPhiPresetCmsInstanceIdMap } from "../../../../../types/cms-instance-id";
import { PhiSignalRuntimePartitionProvider } from "../../../../../components/runtime/runtime-signal-partition";
import { PhiConfigProvider } from "../../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../../components/root/phi-root-theme-resolver";
import { PhiIcon } from "../../../../../components/shell/phi-icon";
import { PhiDialogActionsControl, resolvePhiDialogActionItem, type PhiDialogAction } from "../../../../../components/controls/phi-dialog-actions-control";
import { PhiDialogControl } from "../../../../../components/controls/phi-dialog-control";

/*
 * A dialog built in code and a dialog in a tree are one look (OVERLAYS.md, "Dialogs that are Controls"). Each
 * path builds its own shape -- node configs on one side, Controls on the other -- from the same values, and
 * these hold the two together where they could drift: the footer's inset, the buttons as the Command
 * Toolbar draws them, and the body's ground, inset and gap.
 */

afterEach(cleanup);

const noop = () => undefined;

const page: PhiCmsPageNode = {
  id: 7,
  siteId: 3,
  areaMask: 2,
  path: "/admin/example",
  pageType: PhiCmsPageType.Standard,
  status: PhiCmsStatus.Published,
  flags: 0,
  visibilityMask: 2,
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
};

const ids = createPhiPresetCmsInstanceIdMap({
  domain: "page",
  ownerModuleId: "@phis/ui/modules/dialog-actions-test",
  presetKey: "dialog-actions-test",
}, ["overlay", "body", "footer", "commands"]);

/** A tree dialog with Cancel, Save and Apply, as `nodes.dialog` builds it: its footer Layout and its toolbar. */
function buildTreeDialog() {
  const dialog = createPhiCmsPresetNodes(page).dialog({
    id: ids.overlay,
    bodyLayoutNodeId: ids.body,
    sortOrder: 0,
    label: "dialog",
    config: { title: "Dialog" },
    commands: {
      footerLayoutNodeId: ids.footer,
      widgetId: ids.commands,
      label: "dialog commands",
      config: {
        key: "dialog-commands",
        buttons: [
          { key: "cancel", emits: [{ capabilityId: "close", value: null }], action: "cancel" },
          { key: "save", emits: [{ capabilityId: "command", value: "save" }], action: "save", variant: "primary" },
          { key: "apply", emits: [{ capabilityId: "command", value: "apply" }], action: "apply" },
        ],
      },
    },
  });
  const footer = dialog.layouts.find((layout) => layout.id === ids.footer)!;
  const toolbar = dialog.widgets.find((widget) => widget.id === ids.commands)!;
  return { footer, toolbar: PHI_COMMAND_TOOLBAR_WIDGET_DEFINITION.parseConfig(toolbar.config) };
}

/* The same three, as code states them: its own words, the part each plays, Save led with as the tree's is. */
const CODE_ACTIONS: PhiDialogAction[] = [
  { key: "cancel", label: "Cancel", action: "cancel", onClick: noop },
  { key: "save", label: "Save", action: "save", type: "primary", onClick: noop },
  { key: "apply", label: "Apply", action: "apply", onClick: noop },
];

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function renderInRoot(children: ReactNode) {
  return render(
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
      {children}
    </PhiConfigProvider>,
  );
}

describe("a dialog's footer, in code and in a tree", () => {
  it("stands as far in from the edges as the `overlay-actions` footer: xs above, below and right, base left", () => {
    expect(PHI_DIALOG_ACTIONS_PADDING).toEqual({
      paddingTop: PHI_SPACE.xs,
      paddingRight: PHI_SPACE.xs,
      paddingBottom: PHI_SPACE.xs,
      paddingLeft: PHI_SPACE.base,
    });
    const preset = resolvePhiLayoutCreationPreset("flex", "overlay-actions");
    expect(preset).toMatchObject({
      ...PHI_DIALOG_ACTIONS_PADDING,
      gap: PHI_DIALOG_ACTIONS_GAP,
      anchor: { horizontal: "right", vertical: "middle" },
      width: "100%",
    });
    // The footer `nodes.dialog` builds is that preset, stated nowhere else.
    expect(buildTreeDialog().footer.config).toMatchObject(PHI_DIALOG_ACTIONS_PADDING);

    const row = renderToStaticMarkup(<PhiDialogActionsControl actions={CODE_ACTIONS} />);
    const style = /^<div[^>]*style="([^"]*)"/u.exec(row)?.[1] ?? "";
    expect(style).toContain(`padding-top:${PHI_SPACE.xs}`);
    expect(style).toContain(`padding-right:${PHI_SPACE.xs}`);
    expect(style).toContain(`padding-bottom:${PHI_SPACE.xs}`);
    expect(style).toContain(`padding-left:${PHI_SPACE.base}`);
    expect(style).toContain("width:100%");
    expect(row).toMatch(/^<div[^>]*class="[^"]*ant-flex-justify-end/u);
    expect(row).toMatch(/^<div[^>]*class="[^"]*ant-flex-align-center/u);
  });

  it("states the toolbar settings the tree's footer toolbar is checked against", () => {
    expect(PHI_DIALOG_COMMANDS_CONFIG).toEqual(PHI_DIALOG_ACTIONS_TOOLBAR);
    expect(buildTreeDialog().toolbar).toMatchObject(PHI_DIALOG_ACTIONS_TOOLBAR);
  });

  it("draws the buttons the Command Toolbar draws in a tree dialog's footer, markup for markup", () => {
    const tree = renderToStaticMarkup(
      <PhiSignalRuntimePartitionProvider id="dialog-actions-test" kind="site" context={{}}>
        <PhiCommandToolbarWidget config={buildTreeDialog().toolbar} blockId={ids.commands} />
      </PhiSignalRuntimePartitionProvider>,
    );
    const code = renderToStaticMarkup(<PhiDialogActionsControl actions={CODE_ACTIONS} />);
    // One compact group of three medium buttons with their icons, and nothing else around them.
    expect(tree).toMatch(/^<div[^>]*class="[^"]*ant-space-compact/u);
    expect(tree.match(/<button/gu)).toHaveLength(3);
    expect(tree).not.toMatch(/ant-btn-(sm|lg)\b/u);
    expect(tree).toContain("ant-btn-primary");
    expect(tree.match(/class="ant-btn-icon"/gu)).toHaveLength(3);
    expect(code).toContain(tree);
  });

  it("gives a role its icon and look, and a stated icon or type wins", () => {
    const icon = <PhiIcon name="copy" size="inherit" />;
    // The icon the Command Toolbar names for the same action (`PHI_COMMON_CONTROL_DEFAULT_LABELS`).
    const iconName = (action: PhiDialogAction) =>
      (resolvePhiDialogActionItem(action).icon as { props: { name: string } }).props.name;
    expect(CODE_ACTIONS.map(iconName)).toEqual(["close", "save", "check"]);
    expect(resolvePhiDialogActionItem({ key: "a", label: "Apply", action: "apply", onClick: noop }))
      .toMatchObject({ type: "primary", ariaLabel: "Apply", danger: false });
    expect(resolvePhiDialogActionItem({ key: "s", label: "Save", action: "save", onClick: noop }).type).toBe("default");
    expect(resolvePhiDialogActionItem({ key: "a", label: "Apply", action: "apply", type: "default", onClick: noop }).type)
      .toBe("default");
    expect(resolvePhiDialogActionItem({ key: "c", label: "Copy", action: "cancel", icon, onClick: noop }).icon).toBe(icon);
    expect(resolvePhiDialogActionItem({ key: "x", label: "Sign out", onClick: noop })).toMatchObject({ type: "default", icon: null });
    expect(resolvePhiDialogActionItem({ key: "d", label: "Delete", type: "primary", danger: true, onClick: noop }))
      .toMatchObject({ type: "primary", danger: true });
  });

  it("draws nothing for no actions", () => {
    expect(renderToStaticMarkup(<PhiDialogActionsControl actions={[]} />)).toBe("");
  });
});

describe("a dialog's body, in code and in a tree", () => {
  it("is the tree body's ground and inset, its children the vertical Flex's gap apart", () => {
    expect(PHI_DIALOG_BODY_CONFIG).toMatchObject(PHI_DIALOG_BODY);
    expect(resolvePhiLayoutDefaults("verticalflex").gap).toBe(PHI_LAYOUT_GAP);
  });

  it("draws that ground, inset and gap around the subject", async () => {
    renderInRoot(
      <PhiDialogControl open title="Dialog" actions={CODE_ACTIONS}>
        <p data-testid="subject">Subject</p>
      </PhiDialogControl>,
    );
    const body = await waitFor(() => {
      const found = document.querySelector<HTMLElement>("[data-phi-modal-body-content] > div");
      expect(found).not.toBeNull();
      return found!;
    });
    expect(body.querySelector("[data-testid='subject']")).not.toBeNull();
    expect(body.style.padding).toBe(PHI_DIALOG_BODY.padding);
    expect(body.style.gap).toBe(PHI_LAYOUT_GAP);
    // What the Surface resolver draws for the tree's body: the wash's colour, and no line or depth to draw.
    const ground = resolvePhiSurfaceStyle(PHI_DIALOG_BODY_CONFIG.surface).style;
    expect(ground).toEqual({ backgroundColor: PHI_DIALOG_BODY.surface.background.base.color, border: "none", boxShadow: "none" });
    expect(body.style.backgroundColor).toBe(ground.backgroundColor);
    expect(body.style.borderTopLeftRadius).toBe("");
  });
});
