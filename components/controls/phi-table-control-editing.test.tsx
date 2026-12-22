// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiIntlLocaleProvider } from "../root/phi-intl-locale";

vi.mock("../root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiConfig: () => ({ token: new Proxy({}, { get: () => 4 }) }),
}));

vi.mock("../runtime/runtime-module-calendar-adapter-client-manifest", async () => {
  const { PHI_GREGORY_CALENDAR_ADAPTER_CLIENT: adapter } = await import("../calendar/gregory-calendar-adapter-client");
  return { usePhiCalendarAdapterClient: () => adapter };
});

const { PhiTableControl } = await import("./phi-table-control");

afterEach(cleanup);

function renderTable(props: Record<string, unknown>) {
  return render(
    <PhiIntlLocaleProvider locale="en" timeZone="Europe/Zurich" renderedAt={0}>
      <PhiTableControl
        rows={[{ id: 1, name: "stored" }]}
        rowIdentityPath="id"
        columns={[]}
        columnOrder={["name"]}
        layout={{ mode: "auto", overflowX: "auto" } as never}
        sortingMode="none"
        sorts={[]}
        {...props as object}
      />
    </PhiIntlLocaleProvider>,
  );
}

/** The text field is loaded lazily; until then a stand-in takes its place. */
const loaded = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 100); }));

const nameColumn = { key: "name", title: "Name", fieldPath: "name", editor: { type: "string" } };

describe("PhiTableControl row order in a tree", () => {
  it("moves a child past its sibling with the row's buttons", () => {
    const onMove = vi.fn();
    renderTable({
      rows: [{ id: "p", name: "parent" }, { id: "a", name: "first", parentId: "p" }, { id: "b", name: "second", parentId: "p" }],
      columns: [{ key: "name", title: "Name", fieldPath: "name" }],
      tree: {
        parentRowIdentityPath: "parentId",
        expandColumnKey: "name",
        expandedRowIdentities: ["p"],
        onExpandedRowIdentitiesChange: () => {},
      },
      rowReordering: { enabled: true, moveDownLabel: "Down", onMove },
    });
    const down = screen.getAllByRole("button", { name: "Down" });

    expect(down.map((button) => (button as HTMLButtonElement).disabled)).toEqual([true, false, true]);
    fireEvent.click(down[1]!);
    expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ movedRowIdentity: "a" }));
  });
});

describe("PhiTableControl editing", () => {
  it("puts a cell back on the stored value when its commit is refused", async () => {
    const onCommit = vi.fn(() => Promise.resolve(false));
    renderTable({ columns: [{ ...nameColumn, onCommit }] });
    await loaded();
    const input = screen.getByDisplayValue("stored");

    fireEvent.change(input, { target: { value: "refused" } });
    await act(async () => { fireEvent.blur(input); });

    expect(onCommit).toHaveBeenCalled();
    expect(screen.getByDisplayValue("stored")).toBeTruthy();
  });

  it("keeps a row open with what was typed when its save is refused", async () => {
    const onCommit = vi.fn(() => Promise.resolve(false));
    renderTable({ columns: [nameColumn], editing: { mode: "row", onCommit } });

    fireEvent.click(screen.getByRole("button", { name: "Edit row" }));
    await loaded();
    const input = screen.getByDisplayValue("stored");
    fireEvent.change(input, { target: { value: "typed" } });
    fireEvent.blur(input);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save row" })); });

    expect(onCommit).toHaveBeenCalledWith(expect.anything(), { name: "stored" }, { name: "typed" });
    expect(screen.getByDisplayValue("typed")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save row" })).toBeTruthy();
  });

  it("shows a datetime cell in the Site's time zone", async () => {
    renderTable({
      rows: [{ id: 1, name: "2026-12-21T10:00:00Z" }],
      columns: [{ ...nameColumn, editor: { type: "datetime" }, onCommit: () => {} }],
    });
    await loaded();

    expect((screen.getByRole("textbox") as HTMLInputElement).value).toContain("11:00");
  });
});
