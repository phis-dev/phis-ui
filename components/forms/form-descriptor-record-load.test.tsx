// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiFormDescriptorRuntimeClient } from "./form-descriptor-runtime-client";
import { PHI_FORM_FIELD_PROVIDER_KEYS } from "./form-provider-contract";

/*
 * A Form that is opened on one row after another: what a failed read may leave behind. The Control is
 * stood in for by one that shows the values it was started with.
 */

const bus = vi.hoisted(() => ({
  listener: null as null | ((signal: Record<string, unknown>) => void),
  read: vi.fn(),
  control: null as null | Record<string, (...args: never[]) => unknown>,
}));
const recordSource = vi.hoisted(() => ({ read: bus.read, error: null }));
const stable = vi.hoisted(() => ({
  identity: { sender: "widget:form", receiver: "widget:form", scope: "page" },
  page: { query: {} },
}));

vi.mock("../runtime/runtime-signal-bus", () => ({
  createPhiSignalCorrelationId: () => "id",
  usePhiSignalListener: (listener: (signal: Record<string, unknown>) => void) => {
    bus.listener = listener;
  },
}));
vi.mock("../runtime/runtime-signal-identity", () => ({
  emitPhiSignalCapability: () => undefined,
  usePhiSignalEmitter: () => () => undefined,
  usePhiSignalIdentity: () => stable.identity,
}));
vi.mock("../root/phi-intl-locale", () => ({ usePhiIntlLocale: () => "en", usePhiIntlTimeZone: () => "UTC" }));
vi.mock("./form-relay-area", () => ({ usePhiFormRelayArea: () => null }));
vi.mock("./form-record-source", () => ({
  usePhiFormRecordSource: () => recordSource,
  readPhiFormRecordOpenKey: (_schema: unknown, value: string) => value,
}));
vi.mock("./runtime-form-client", () => ({ usePhiRuntimeFormClient: () => ({ submit: async () => ({ ok: true, payload: null }) }) }));
vi.mock("./runtime-form-binding", () => ({
  usePhiRuntimeFormBinding: () => ({ publishSnapshot: () => undefined, onValuesChange: () => undefined }),
}));
vi.mock("../runtime/runtime-page-condition-state", () => ({ usePhiRuntimePageConditionState: () => stable.page }));
vi.mock("../runtime/use-phi-application-feedback", () => ({ usePhiApplicationFeedback: () => ({}) }));
vi.mock("../controls/phi-form-control", () => ({
  PhiFormControl: (props: { initialValues: Record<string, unknown> }) => {
    useEffect(() => undefined, []);
    bus.control = props as never;
    return <div data-testid="form">{JSON.stringify(props.initialValues)}</div>;
  },
}));
vi.mock("../controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => <div role="alert">{title}</div>,
}));
vi.mock("../controls/phi-skeleton-control", () => ({ PhiSkeletonControl: () => <div data-testid="loading" /> }));

function mount(options: { openActionKey?: string | null; descriptor?: Record<string, unknown>; execution?: string } = {}) {
  render(
    <PhiFormDescriptorRuntimeClient
      descriptor={{ key: "test", fields: [], ...options.descriptor } as never}
      formId="test"
      formControllerAddress={"controller:form" as never}
      widgetConfig={{
        source: { resourceKey: "rows" },
        openActionKey: options.openActionKey === undefined ? "edit" : options.openActionKey,
        formConfig: {},
        execution: { mode: options.execution ?? "signal" },
        signalRoutes: { listens: [
          { capabilityId: "recordOpen", scope: "area", channel: "open", action: "activate", valueType: "string" },
          { capabilityId: "reload", scope: "area", channel: "reload", action: "activate", valueType: "string" },
        ] },
      } as never}
    />,
  );
}

async function send(channel: "open" | "reload", value = "") {
  await act(async () => {
    bus.listener!({ receiver: "widget:form", sender: "widget:table", channel, action: "activate", valueType: "string", value });
  });
}

describe("a record read that fails", () => {
  afterEach(cleanup);

  it("leaves nothing of the previous row to save", async () => {
    bus.read.mockResolvedValueOnce({ installationKey: "a" });
    mount();
    await send("open", "a");
    expect(screen.getByTestId("form").textContent).toContain('"a"');

    bus.read.mockRejectedValueOnce(new Error("loading failed"));
    await send("open", "b");

    expect(screen.queryByTestId("form")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("loading failed");
    // Nor is row A read again under the dialog opened for B.
    await send("reload");
    expect(bus.read).toHaveBeenCalledTimes(2);

    bus.read.mockResolvedValueOnce({ installationKey: "b" });
    await send("open", "b");
    expect(screen.getByTestId("form").textContent).toContain('"b"');
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the values of the same row", async () => {
    bus.read.mockResolvedValueOnce({ installationKey: "a" });
    mount();
    await send("open", "a");

    bus.read.mockRejectedValueOnce(new Error("loading failed"));
    await send("reload");

    expect(screen.getByTestId("form").textContent).toContain('"a"');
    expect(screen.getByRole("alert").textContent).toBe("loading failed");
  });
});

describe("a record form without rows", () => {
  afterEach(() => {
    cleanup();
    bus.read.mockReset();
  });

  it("draws nothing to save when the first read fails, and reads again on reload", async () => {
    bus.read.mockRejectedValueOnce(new Error("loading failed"));
    await act(async () => mount({ openActionKey: null }));

    expect(screen.queryByTestId("form")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("loading failed");

    bus.read.mockResolvedValueOnce({ installationKey: "a" });
    await send("reload");
    expect(screen.getByTestId("form").textContent).toContain('"a"');
  });

  it("keeps the form mounted while it reads the record again", async () => {
    bus.read.mockResolvedValueOnce({ installationKey: "a" });
    await act(async () => mount({ openActionKey: null, execution: "submit" }));

    let answer!: (value: unknown) => void;
    bus.read.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    await act(async () => { await bus.control!.onSubmit!({} as never); });

    expect(screen.queryByTestId("loading")).toBeNull();
    expect(screen.getByTestId("form").textContent).toContain('"a"');
    await act(async () => answer({ installationKey: "b" }));
    expect(screen.getByTestId("form").textContent).toContain('"b"');
  });

  it("forgets a success when another row is opened", async () => {
    bus.read.mockResolvedValue({});
    await act(async () => mount({
      descriptor: { success: { title: { key: "done", fallback: "Saved" } } },
    }));
    await send("open", "a");
    await act(async () => { await bus.control!.onSubmit!({} as never); });
    expect(screen.getByRole("alert").textContent).toBe("Saved");

    await send("open", "b");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps secrets out of the session draft", () => {
    bus.read.mockResolvedValue({});
    window.sessionStorage.clear();
    render(
      <PhiFormDescriptorRuntimeClient
        descriptor={{
          key: "draft",
          persistDraft: true,
          fields: [
            { key: "email", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.email },
            { key: "password", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.password },
            { key: "next", fieldProviderKey: PHI_FORM_FIELD_PROVIDER_KEYS.hidden },
          ],
        } as never}
        formId="test"
        formControllerAddress={"controller:form" as never}
      />,
    );
    act(() => {
      bus.control!.onValuesChange!({} as never, { email: "a@example.com", password: "secret", next: "/x" } as never);
    });
    expect(window.sessionStorage.getItem("phi.form.draft:draft")).toBe('{"email":"a@example.com"}');
  });
});

describe("a submit refused before its values were there", () => {
  afterEach(cleanup);

  it("is asked again once a Widget has set them", async () => {
    render(
      <PhiFormDescriptorRuntimeClient
        descriptor={{ key: "test", fields: [] } as never}
        formId="test"
        formControllerAddress={"controller:form" as never}
        widgetConfig={{
          source: null,
          formConfig: {},
          execution: { mode: "signal" },
          signalRoutes: { listens: [
            { capabilityId: "submit", scope: "page", channel: "submit", action: "activate", valueType: "none" },
            { capabilityId: "valuesSet", scope: "page", channel: "values", action: "change", valueType: "json", valueSchema: "values" },
          ] },
        } as never}
      />,
    );
    const form = { submit: vi.fn(), setFieldsValue: vi.fn() };
    const signal = (channel: string, more: Record<string, unknown>) => act(async () => {
      bus.listener!({ receiver: "widget:form", sender: "widget:body", channel, ...more });
    });
    const press = () => signal("submit", { action: "activate", valueType: "none" });
    await act(async () => bus.control!.onFormReady!(form as never));
    await act(async () => bus.control!.onValidationFailed!({ valid: false, errors: {} } as never));

    await press();
    expect(form.submit).not.toHaveBeenCalled();

    await signal("values", { action: "change", valueType: "json", valueSchema: "values", value: { values: { response: "made" } } });
    await press();
    expect(form.submit).toHaveBeenCalledTimes(1);
  });
});
