// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiConfigProvider } from "../../../../../components/root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../../../../../components/root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../../../../../components/root/phi-root-theme-resolver";
import { resolvePhiPublishedThemeCustomColors } from "../../../../../theme/phi-theme-palette";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../../theme/phi-theme-presets";
import { setPhiWellKnownListedNames } from "../../well-known";
import { PhiWellKnownActionsWidgetClient } from "./client";

const listener = vi.hoisted(() => ({ current: null as null | ((signal: unknown) => void) }));
const requestPhiJson = vi.hoisted(() => vi.fn(async () => ({ ok: true, payload: {} })));

vi.mock("../../../../../components/runtime/runtime-signal-bus", () => ({
  usePhiSignalListener: (handler: (signal: unknown) => void) => { listener.current = handler; },
}));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({
  usePhiSignalIdentity: () => ({ receiver: "dialog" }),
  usePhiSignalEmitter: () => vi.fn(),
  emitPhiSignalCapability: vi.fn(),
}));
vi.mock("../../../../../components/runtime/use-phi-application-feedback", () => ({
  usePhiApplicationFeedback: () => ({ showMessage: vi.fn() }),
}));
vi.mock("../../../../../helpers/client-json-request", () => ({ requestPhiJson }));

const labels = new Proxy({
  upload_title: "Upload a file", replace_title: "Replace %1", upload_ok: "Upload", cancel: "Cancel",
  choose_file: "Choose file", replace_label: "Replace", overwrite_title: "Replace %1?",
  overwrite_text: "The Site answers with the new file.", error_invalid_name: "Name not allowed.",
  field_name: "Name",
} as Record<string, string>, { get: (words, key: string) => words[key] ?? key });

const config = {
  signalRoutes: { listens: [{ capabilityId: "tableAction", channel: "action", action: "activate", scope: "page" }] },
} as never;

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

function open(actionKey: "upload" | "replace", rowIdentity?: string) {
  render(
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
        <PhiWellKnownActionsWidgetClient config={config} labels={labels as never} />
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
  act(() => listener.current!({
    channel: "action", action: "activate", receiver: "broadcast",
    value: { actionKey, rowIdentity, selectedRowIdentities: [] },
  }));
}

const nameInput = () => document.body.querySelector<HTMLInputElement>("input:not([type=file])")!;
const button = (text: string) => Array.from(document.body.querySelectorAll("button"))
  .filter((candidate) => candidate.textContent === text).at(-1)!;

async function chooseFile(name: string) {
  await waitFor(() => expect(nameInput()).toBeTruthy());
  fireEvent.change(document.body.querySelector("input[type=file]")!, { target: { files: [new File(["x"], name)] } });
}

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  setPhiWellKnownListedNames([]);
});

describe("the Well-known upload dialog", () => {
  it("opens the file chooser from a Button that can be reached and pressed", async () => {
    open("upload");
    await waitFor(() => expect(button("Choose file")).toBeTruthy());
    expect(button("Choose file").disabled).toBe(false);
    expect(document.body.textContent).not.toContain("antd:upload");
    const picked = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
    fireEvent.click(button("Choose file"));
    expect(picked).toHaveBeenCalled();
    picked.mockRestore();
  });

  it("keeps the name on replace", async () => {
    open("replace", "security.txt");
    await chooseFile("other.txt");
    expect(nameInput().disabled).toBe(true);
    fireEvent.change(nameInput(), { target: { value: "elsewhere.txt" } });
    fireEvent.click(button("Upload"));
    await waitFor(() => expect(requestPhiJson).toHaveBeenCalledWith(
      "/api/site/admin/well-known/security.txt", expect.anything()));
  });

  it("refuses dot segments before any request", async () => {
    open("upload");
    await chooseFile("a.txt");
    fireEvent.change(nameInput(), { target: { value: "../users" } });
    fireEvent.click(button("Upload"));
    await waitFor(() => expect(document.body.textContent).toContain("Name not allowed."));
    expect(requestPhiJson).not.toHaveBeenCalled();
  });

  it("asks before an upload replaces a listed file", async () => {
    setPhiWellKnownListedNames(["security.txt"]);
    open("upload");
    await chooseFile("security.txt");
    await waitFor(() => expect(nameInput().value).toBe("security.txt"));
    fireEvent.click(button("Upload"));
    await waitFor(() => expect(document.body.textContent).toContain("Replace security.txt?"));
    expect(requestPhiJson).not.toHaveBeenCalled();
    fireEvent.click(button("Replace"));
    await waitFor(() => expect(requestPhiJson).toHaveBeenCalledTimes(1));
  });
});
