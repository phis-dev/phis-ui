// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiFormDescriptorRuntimeClient } from "./form-descriptor-runtime-client";

/*
 * A Form that is opened on one row after another: what a failed read may leave behind. The Control is
 * stood in for by one that shows the values it was started with.
 */

const bus = vi.hoisted(() => ({
  listener: null as null | ((signal: Record<string, unknown>) => void),
  read: vi.fn(),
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
vi.mock("./runtime-form-client", () => ({ usePhiRuntimeFormClient: () => ({}) }));
vi.mock("./runtime-form-binding", () => ({ usePhiRuntimeFormBinding: () => ({}) }));
vi.mock("../runtime/runtime-page-condition-state", () => ({ usePhiRuntimePageConditionState: () => stable.page }));
vi.mock("../runtime/use-phi-application-feedback", () => ({ usePhiApplicationFeedback: () => ({}) }));
vi.mock("../controls/phi-form-control", () => ({
  PhiFormControl: ({ initialValues }: { initialValues: Record<string, unknown> }) => {
    useEffect(() => undefined, []);
    return <div data-testid="form">{JSON.stringify(initialValues)}</div>;
  },
}));
vi.mock("../controls/phi-alert-control", () => ({
  PhiAlertControl: ({ title }: { title: string }) => <div role="alert">{title}</div>,
}));
vi.mock("../controls/phi-skeleton-control", () => ({ PhiSkeletonControl: () => <div data-testid="loading" /> }));

function mount() {
  render(
    <PhiFormDescriptorRuntimeClient
      descriptor={{ key: "test", fields: [] } as never}
      formId="test"
      formControllerAddress={"controller:form" as never}
      widgetConfig={{
        source: { resourceKey: "rows" },
        openActionKey: "edit",
        formConfig: {},
        execution: { mode: "signal" },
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
