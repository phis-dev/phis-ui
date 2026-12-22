// @vitest-environment happy-dom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiIntlLocaleProvider } from "../../../../../components/root/phi-intl-locale";
import type { PhiTableProviderQueryRequest, PhiTableProviderResourceDescriptor } from "../../../../../types/table-widget";
import { parsePhiTableWidgetConfig } from "./config";

/* What the Table announces and asks on its own: a selection it cleared itself, and "Reset". */

const emitted: { capabilityId: string; value: unknown }[] = [];
let control: {
  rowSelection?: { onChange: (identities: number[]) => void };
  pagination?: { onChange: (page: number, pageSize: number) => void } | false;
};

const resource: PhiTableProviderResourceDescriptor = {
  resourceKey: "rows",
  title: "Rows",
  rowIdentityPath: "id",
  fields: [{ key: "id", title: "ID", type: "number" }],
  query: { sorting: "single", pagination: "offset" },
};
const provider = {
  key: "test-table",
  query: vi.fn(async ({ query }: PhiTableProviderQueryRequest) =>
    ({ rows: [{ id: (query.page ?? 1) * 10 }], total: 40 })),
};

vi.mock("../../../../../components/widgets/client/shared/phi-table-provider", () => ({
  usePhiTableProvider: () => ({ provider, resource, bindingError: null }),
  requestPhiTableProviderMutation: vi.fn(),
}));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({
  usePhiSignalIdentity: () => ({ sender: "cms:1", receiver: "cms:1" }),
  usePhiSignalEmitter: () => () => {},
  emitPhiSignalCapability: (_emit: unknown, _routes: unknown, capabilityId: string, value: unknown) =>
    emitted.push({ capabilityId, value }),
}));
vi.mock("../../../../../components/controls/phi-table-control", async (importOriginal) => ({
  ...await importOriginal<object>(),
  PhiTableControl: (props: typeof control) => { control = props; return null; },
}));
vi.mock("../../../../../components/root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiConfig: () => ({ token: { paddingSM: 12, paddingXS: 8, paddingXXS: 4 } }),
}));
vi.mock("../../../../../components/runtime/use-phi-application-feedback", () => ({
  usePhiApplicationFeedback: () => ({ showMessage: () => {} }),
}));

vi.mock("../../../../../components/runtime/runtime-visual-anchors", () => ({ usePhiVisualAnchorParts: () => {} }));
vi.mock("../../../../../components/runtime/runtime-signal-bus", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiSignalListener: () => {},
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePathname: () => "/en/rows",
  useSearchParams: () => new URLSearchParams(),
}));

const { PhiTableWidgetClient } = await import("./client");

const selections = () => emitted.filter((entry) => entry.capabilityId === "selectionChange")
  .map((entry) => (entry.value as { selectedRowIdentities: number[] }).selectedRowIdentities);

function mount(config: Record<string, unknown>) {
  return render(
    <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
      <PhiTableWidgetClient renderMode="live" config={parsePhiTableWidgetConfig({
        source: { providerKey: "@phis/test/data-providers/rows", resourceKey: "rows" },
        ...config,
      })} />
    </PhiIntlLocaleProvider>,
  );
}

afterEach(cleanup);

describe("the Table's own changes", () => {
  it("announces a selection it dropped on turning the page, and nothing before one was made", async () => {
    mount({ features: { rowSelection: { mode: "multiple" }, pagination: { pageSize: 1 } } });
    await waitFor(() => expect(provider.query).toHaveBeenCalled());
    expect(selections()).toEqual([]);

    act(() => control.rowSelection!.onChange([10]));
    act(() => { if (control.pagination) control.pagination.onChange(2, 1); });
    await waitFor(() => expect(selections()).toEqual([[10], []]));
  });

  it("resets to the sorting it opened with", async () => {
    provider.query.mockClear();
    const view = mount({ features: {
      sorting: { mode: "single", defaultSorts: [{ key: "id", direction: "descending" }] },
      search: { enabled: true },
      tools: { mode: "self-contained", reset: true, reload: true },
    } });
    await waitFor(() => expect(provider.query).toHaveBeenCalled());
    act(() => view.getByLabelText("Reset").click());
    await waitFor(() => expect(provider.query.mock.lastCall![0].query.sorts).toEqual([{ key: "id", direction: "descending" }]));
  });
});
