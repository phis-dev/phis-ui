// @vitest-environment happy-dom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PhiSecretInstancePicker, type PhiSecretInstancePickerProps } from "./phi-secret-instance-picker-control";

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function mount(props: PhiSecretInstancePickerProps) {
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
      <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
        <PhiSecretInstancePicker {...props} />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
}

const INSTANCE = {
  id: "0b9f2c3e-0000-4000-8000-000000000001",
  kind: "registrar.ionos",
  label: "IONOS main",
  ownerAddonId: "@phis/domains",
  version: 3,
  state: "active",
  publicFields: {},
  createdAt: "2026-12-01T00:00:00Z",
  rotatedAt: null,
  withdrawnAt: null,
  lastReadAt: null,
  boundLabel: null,
  grantedTo: [],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PhiSecretInstancePicker", () => {
  it("asks Core for this Add-on's instances of the kind and shows the chosen one's status", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ instances: [INSTANCE] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const view = mount({ addonId: "@phis/domains", kind: "registrar.ionos", value: INSTANCE.id, onChange: () => undefined });
    await waitFor(() => expect(view.container.textContent).toContain("Unused"));
    const [path] = fetchMock.mock.calls[0] as unknown as [string];
    expect(path).toBe("/api/site/admin/secrets/instances?addon=%40phis%2Fdomains&kind=registrar.ionos");
  });

  it("lists only the instances that exist, and creates one from the New button beside the select", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ instances: [INSTANCE] }), { status: 200 })));
    const view = mount({ addonId: "@phis/domains", kind: "registrar.ionos", value: INSTANCE.id, onChange: () => undefined });
    await waitFor(() => expect(view.container.textContent).toContain("Unused"));
    const select = view.container.querySelector<HTMLElement>(".ant-select")!;
    fireEvent.mouseDown(select.querySelector<HTMLElement>("input") ?? select);
    await waitFor(() => expect(document.querySelectorAll(".ant-select-item-option").length).toBeGreaterThan(0));
    const entries = [...document.querySelectorAll(".ant-select-item-option")].map((option) => option.textContent);
    expect(entries).toEqual([expect.stringContaining("IONOS main")]);

    const create = view.getByRole("button", { name: "New credential" });
    expect(create.textContent).toBe("New");
    // Beside the select, in the same row.
    expect(create.closest(".ant-flex")).toBe(select.closest(".ant-flex"));
    fireEvent.click(create);
    await waitFor(() => expect(document.querySelector("[data-phi-modal-body-content]")).not.toBeNull());
  });

  it("says so, and asks Core nothing, where the Form has no Add-on or the field no kind", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const noAddon = mount({ addonId: undefined, kind: "k", onChange: () => undefined });
    expect(noAddon.container.textContent).toMatch(/not part of an Add-on/u);
    noAddon.unmount();
    const noKind = mount({ addonId: "a", kind: null, onChange: () => undefined });
    expect(noKind.container.textContent).toMatch(/names no kind/u);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
