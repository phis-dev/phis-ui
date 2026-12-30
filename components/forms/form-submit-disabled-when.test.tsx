// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PhiConfigProvider } from "../root/phi-config-provider";
import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";
import { resolvePhiRootThemeState } from "../root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../theme/phi-theme-palette";
import { checkPhiFormDescriptorFields } from "./form-descriptor-field-check";
import { PhiFormDescriptorRuntimeClient } from "./form-descriptor-runtime-client";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";
import { parsePhiFormWidgetConfig } from "./form-widget-config";
import { PhiFormWidgetFrame } from "./phi-form-widget-frame";

/* A Form's `submit.disabledWhen` (FORMS.md): the button is disabled and no other way submits either. */

const spies = vi.hoisted(() => ({ submit: vi.fn() }));
const stable = vi.hoisted(() => ({
  identity: { sender: "widget:form", receiver: "widget:form", scope: "page" },
  page: { query: {} },
  client: { submit: spies.submit, reset: () => undefined },
  feedback: { showMessage: () => undefined, showNotification: () => undefined },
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

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

const literal = (value: string) => ({ kind: "literal", value });
const FIELDS = [
  { key: "name", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.text, label: literal("Name") },
  {
    key: "intent",
    fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.button,
    controlLabel: literal("Publish"),
    button: { kind: "submit", value: "publish" },
  },
];
const BLOCKED = { source: "form", valuePath: "name", operator: "equals", value: "blocked" };

function mount() {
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
        <PhiFormWidgetFrame submit={{ label: "Save", align: "start" }}>
          <PhiFormDescriptorRuntimeClient
            descriptor={{ schemaVersion: 1, key: "checkout", fields: FIELDS, submit: { disabledWhen: BLOCKED } } as never}
            formId="test"
            formControllerAddress={"controller:form" as never}
            widgetConfig={parsePhiFormWidgetConfig({ submit: "inline", submitOnEnter: true })}
          />
        </PhiFormWidgetFrame>
      </PhiIntlLocaleProvider>
    </PhiConfigProvider>,
  );
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

beforeEach(() => {
  spies.submit.mockResolvedValue({ ok: true, status: 200, payload: null });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("submit.disabledWhen", () => {
  it("disables the submit buttons and refuses Enter and a submit of the form element while it holds", async () => {
    const { container } = mount();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeTruthy());
    // The text Control is loaded on demand: typing before it stands changes nothing.
    await act(async () => { await vi.dynamicImportSettled(); });
    const name = container.querySelector<HTMLInputElement>("input")!;
    expect(button("Save").disabled).toBe(false);

    await act(async () => { fireEvent.change(name, { target: { value: "blocked" } }); });
    await waitFor(() => expect(button("Save").disabled).toBe(true));
    expect(button("Publish").disabled).toBe(true);
    await act(async () => { fireEvent.keyDown(name, { key: "Enter", code: "Enter", keyCode: 13 }); });
    await act(async () => { fireEvent.submit(name.form!); });
    expect(spies.submit).not.toHaveBeenCalled();

    await act(async () => { fireEvent.change(name, { target: { value: "open" } }); });
    await waitFor(() => expect(button("Save").disabled).toBe(false));
    await act(async () => { fireEvent.click(button("Save")); });
    await waitFor(() => expect(spies.submit).toHaveBeenCalledTimes(1));
  });

  it("is checked for reading a button, which holds no value", () => {
    expect(checkPhiFormDescriptorFields({
      fields: FIELDS as never,
      submit: { disabledWhen: { source: "form", valuePath: "intent", operator: "truthy" } },
    })).toEqual([`Submit: disabledWhen reads "intent", a button, which holds no value.`]);
  });
});
