// @vitest-environment happy-dom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PhiIntlLocaleProvider } from "../../root/phi-intl-locale";

import type {
  PhiTableProviderQueryRequest,
  PhiTableProviderResourceDescriptor,
} from "../../../types/table-widget";

/** When a Table reads its source again, and what it shows while it does. */
let total = 21;

const provider = {
  key: "test-table",
  resources: [] as PhiTableProviderResourceDescriptor[],
  query: vi.fn(async ({ query }: PhiTableProviderQueryRequest) => {
    const pageSize = query.pageSize ?? 20;
    const start = ((query.page ?? 1) - 1) * pageSize;
    const rows = Array.from({ length: total }, (_, index) => ({ id: index + 1 })).slice(start, start + pageSize);
    return { rows, total };
  }),
};

let binding: { provider: typeof provider; resource: PhiTableProviderResourceDescriptor; bindingError: null };

vi.mock("../../widgets/client/shared/phi-table-provider", () => ({
  usePhiTableProvider: () => binding,
}));

const { usePhiTableBinding } = await import("./phi-table-binding");

const source = { providerKey: "test-table", resourceKey: "rows" };

function wrapper({ children }: { children: ReactNode }) {
  return <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>{children}</PhiIntlLocaleProvider>;
}

async function mount(pagination: "offset" | "none", lazyChildren = false) {
  binding = {
    provider,
    resource: {
      resourceKey: "rows",
      title: "Rows",
      rowIdentityPath: "id",
      fields: [{ key: "id", title: "ID", type: "number" }],
      query: { pagination, lazyChildren },
    } as PhiTableProviderResourceDescriptor,
    bindingError: null,
  };
  const hook = renderHook(() => usePhiTableBinding({ source: source as never }), { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

beforeEach(() => {
  provider.query.mockClear();
  total = 21;
});

describe("a Table's reads", () => {
  it("goes to the last page there is once the page it asks for is gone", async () => {
    const hook = await mount("offset");
    act(() => hook.result.current.changePage(2, 20));
    await waitFor(() => expect(hook.result.current.rows).toEqual([{ id: 21 }]));

    total = 20;
    act(() => hook.result.current.reload());

    await waitFor(() => expect(hook.result.current.rows).toHaveLength(20));
    expect(hook.result.current.query.page).toBe(1);
  });

  it("does not ask again to turn the page of a resource that does not page", async () => {
    const hook = await mount("none");
    expect(provider.query).toHaveBeenCalledTimes(1);

    await act(async () => hook.result.current.changePage(2, 20));

    expect(hook.result.current.query.page).toBe(2);
    expect(provider.query).toHaveBeenCalledTimes(1);
    expect(hook.result.current.loading).toBe(false);
  });

  it.each(["offset", "none"] as const)("does not ask again to open a row where children come with the list (%s)", async (pagination) => {
    const hook = await mount(pagination);

    await act(async () => hook.result.current.setExpandedRowIdentities([1]));

    expect(provider.query).toHaveBeenCalledTimes(1);
    expect(hook.result.current.loading).toBe(false);
    expect(hook.result.current.resolvedQuery.expandedRowIdentities).toEqual([1]);
  });

  it("asks again, with the rows on screen, to open a row of a resource that loads children then", async () => {
    const hook = await mount("offset", true);
    const seen: boolean[] = [];

    act(() => hook.result.current.setExpandedRowIdentities([1]));
    seen.push(hook.result.current.loading);
    await act(async () => {
      await Promise.resolve();
      seen.push(hook.result.current.loading);
    });

    await waitFor(() => expect(provider.query).toHaveBeenCalledTimes(2));
    expect(seen).toEqual([false, false]);
    expect(hook.result.current.rows).toHaveLength(20);
  });
});
