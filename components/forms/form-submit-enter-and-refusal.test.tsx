// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PhiDialogBodyProvider } from "../overlays/phi-dialog-body-context";
import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { PhiFormDescriptorRuntimeClient } from "./form-descriptor-runtime-client";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";
import { parsePhiFormWidgetConfig } from "./form-widget-config";
import { PhiFormWidgetFrame } from "./phi-form-widget-frame";

/*
 * Two things a placement says about a submit (FORMS.md): `submitOnEnter`, which also has to hold
 * against the browser's implicit submission, and `feedback.error`, where a refusal is said.
 */

const spies = vi.hoisted(() => ({ submit: vi.fn(), showMessage: vi.fn(), showNotification: vi.fn() }));
const stable = vi.hoisted(() => ({
  identity: { sender: "widget:form", receiver: "widget:form", scope: "page" },
  page: { query: {} },
  client: { submit: spies.submit, reset: () => undefined },
  feedback: { showMessage: spies.showMessage, showNotification: spies.showNotification },
}));

vi.mock("../runtime/runtime-signal-bus", () => ({
  createPhiSignalCorrelationId: () => "id",
  usePhiSignalListener: () => undefined,
}));
vi.mock("../runtime/runtime-signal-identity", () => ({
  emitPhiSignalCapability: () => undefined,
  usePhiSignalEmitter: () => () => undefined,
  usePhiSignalIdentity: () => stable.identity,
}));
vi.mock("./form-relay-area", () => ({ usePhiFormRelayArea: () => null }));
vi.mock("./form-record-source", () => ({
  usePhiFormRecordSource: () => ({ read: null, error: null }),
  readPhiFormRecordOpenKey: () => null,
}));
vi.mock("./runtime-form-client", () => ({ usePhiRuntimeFormClient: () => stable.client }));
vi.mock("./runtime-form-binding", () => ({
  usePhiRuntimeFormBinding: () => ({ publishSnapshot: () => undefined, onValuesChange: () => undefined }),
}));
vi.mock("../runtime/runtime-page-condition-state", () => ({ usePhiRuntimePageConditionState: () => stable.page }));
vi.mock("../runtime/use-phi-application-feedback", () => ({ usePhiApplicationFeedback: () => stable.feedback }));
vi.mock("../runtime/runtime-module-calendar-adapter-client-manifest", async () => {
  const { PHI_GREGORY_CALENDAR_ADAPTER_CLIENT: adapter } = await import("../calendar/gregory-calendar-adapter-client");
  return { usePhiCalendarAdapterClient: () => adapter };
});

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

const DATE_AND_NOTE = [
  { key: "paidOn", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.date, label: { kind: "literal", value: "Paid on" } },
  { key: "note", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.textarea, label: { kind: "literal", value: "Note" } },
];
const ONE_TEXT = [
  { key: "name", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text, label: { kind: "literal", value: "Name" } },
];

function mount(config: Record<string, unknown>, fields: readonly unknown[] = ONE_TEXT, inDialog = true) {
  const form = (
    <PhiFormWidgetFrame submit={{ label: "Save", align: "start" }}>
      <PhiFormDescriptorRuntimeClient
        descriptor={{ schemaVersion: 1, key: "refund", fields } as never}
        formId="test"
        formControllerAddress={"controller:form" as never}
        widgetConfig={parsePhiFormWidgetConfig(config)}
      />
    </PhiFormWidgetFrame>
  );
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
        {inDialog ? <PhiDialogBodyProvider>{form}</PhiDialogBodyProvider> : form}
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
}

async function input(container: HTMLElement, selector: string) {
  await waitFor(() => expect(container.querySelector(selector)).not.toBeNull());
  return container.querySelector<HTMLInputElement>(selector)!;
}

/*
 * The DOM here has no implicit submission, so it is stood in for: an Enter nobody cancelled in a form's
 * input is what a browser answers by submitting a form of one input.
 */
async function pressEnter(target: HTMLElement) {
  let kept = false;
  await act(async () => {
    kept = fireEvent.keyDown(target, { key: "Enter", code: "Enter", keyCode: 13 });
    if (kept && target instanceof HTMLInputElement) fireEvent.submit(target.form!);
  });
  return kept;
}

const save = async () => {
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save" })); });
};

beforeEach(() => {
  spies.submit.mockResolvedValue({ ok: true, status: 200, payload: null });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("submitOnEnter: false", () => {
  it("does not submit a Form of one input on Enter, and the button still does", async () => {
    const { container } = mount({ submit: "inline", submitOnEnter: false });
    expect(await pressEnter(await input(container, "input"))).toBe(false);
    expect(spies.submit).not.toHaveBeenCalled();
    await save();
    await waitFor(() => expect(spies.submit).toHaveBeenCalledTimes(1));
  });

  it("commits a typed date without submitting and leaves a textarea its new line", async () => {
    const { container } = mount({ submit: "inline", submitOnEnter: false }, DATE_AND_NOTE);
    const date = await input(container, ".ant-picker input");
    await act(async () => {
      fireEvent.mouseDown(date);
      fireEvent.focus(date);
      fireEvent.click(date);
    });
    await act(async () => { fireEvent.change(date, { target: { value: "2026-12-06" } }); });
    expect(await pressEnter(date)).toBe(false);
    expect(await pressEnter(await input(container, "textarea"))).toBe(true);
    expect(spies.submit).not.toHaveBeenCalled();
    await save();
    await waitFor(() => expect(spies.submit).toHaveBeenCalledTimes(1));
    expect(spies.submit.mock.calls[0]![0].values).toMatchObject({ paidOn: "2026-12-06" });
  });

  it("is the only answer that cancels the key: unstated off a dialog leaves the browser's own submission", async () => {
    const { container } = mount({}, ONE_TEXT, false);
    expect(await pressEnter(await input(container, "input"))).toBe(true);
  });

  it.each([
    ["stated true", { submitOnEnter: true }, false],
    ["unstated in a dialog's body", {}, true],
  ] as const)("submits once on Enter when %s", async (_, config, inDialog) => {
    const { container } = mount(config, ONE_TEXT, inDialog);
    await pressEnter(await input(container, "input"));
    await waitFor(() => expect(spies.submit).toHaveBeenCalledTimes(1));
  });
});

describe("feedback.error: in-place", () => {
  const PLACED = { submit: "inline", feedback: { mode: "message", successText: "Saved.", error: "in-place" } };
  const refuse = () => spies.submit.mockResolvedValue({ ok: false, status: 409, payload: { error: "Already refunded." } });

  it("shows a refusal in the Form and sends no message, until the next submit", async () => {
    refuse();
    mount(PLACED);
    await save();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Already refunded."));
    expect(spies.showMessage).not.toHaveBeenCalled();
    expect(spies.showNotification).not.toHaveBeenCalled();

    spies.submit.mockResolvedValue({ ok: true, status: 200, payload: null });
    await save();
    await waitFor(() => expect(spies.showMessage).toHaveBeenCalledTimes(1));
    expect(spies.showMessage.mock.calls[0]![0]).toEqual({ level: "success", content: "Saved." });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("leaves a placement without it as it was: the refusal is the message, and no alert", async () => {
    refuse();
    mount({ submit: "inline", feedback: { mode: "message" } });
    await save();
    await waitFor(() => expect(spies.showMessage).toHaveBeenCalledTimes(1));
    expect(spies.showMessage.mock.calls[0]![0]).toEqual({ level: "error", content: "Already refunded." });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is read strictly", () => {
    expect(parsePhiFormWidgetConfig(PLACED).feedback).toEqual(PLACED.feedback);
    expect(parsePhiFormWidgetConfig({ feedback: { mode: "message" } }).feedback).toEqual({ mode: "message" });
    for (const error of ["x", true, 1, ["in-place"]]) {
      expect(() => parsePhiFormWidgetConfig({ feedback: { mode: "message", error } })).toThrow(/feedback\.error/u);
    }
  });
});
