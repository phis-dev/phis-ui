// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";


vi.mock("../root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiConfig: () => ({ token: new Proxy({}, { get: () => 4 }) }),
}));

// Imported late: only the Table Widget may import the Control by name (validate-table-contracts).
const { PhiTableControl } = await import("./phi-table-control");

afterEach(cleanup);

const rows = Array.from({ length: 30 }, (_, index) => ({ id: index + 1, name: `row ${index + 1}` }));

function renderTable(onPage: (page: number, pageSize: number) => void, onSorts: (sorts: unknown) => void) {
  return render(
    <PhiTableControl
      rows={rows.slice(0, 10)}
      rowIdentityPath="id"
      columns={[{ key: "name", fieldKey: "name", title: "Name", sortable: true } as never]}
      columnOrder={["name"]}
      layout={{ mode: "auto", overflowX: "auto" } as never}
      sortingMode="single"
      sorts={[]}
      onSortsChange={onSorts as never}
      pagination={{ page: 1, pageSize: 10, total: 30, onChange: onPage }}
    />,
  );
}

describe("PhiTableControl paging", () => {
  it("turning the page reports the page and leaves the sorts alone", () => {
    const onPage = vi.fn();
    const onSorts = vi.fn();
    renderTable(onPage, onSorts);
    const item = screen.getByTitle("2");
    fireEvent.click(item.querySelector("a,button") ?? item);
    expect(onPage).toHaveBeenCalledWith(2, 10);
    expect(onSorts).not.toHaveBeenCalled();
  });
});

describe("PhiTableControl's labels", () => {
  it("names the column moves and the tree expander in the words handed over", () => {
    render(
      <PhiTableControl
        rows={[{ id: 1, name: "a", parent: null }, { id: 2, name: "b", parent: 1 }]}
        rowIdentityPath="id"
        columns={[{ key: "name", fieldKey: "name", fieldPath: "name", title: "Name" } as never]}
        columnOrder={["name"]}
        layout={{ mode: "auto", overflowX: "auto" } as never}
        sortingMode="none"
        sorts={[]}
        columnReordering
        moveColumnLeftLabel="Nach links"
        moveColumnRightLabel="Nach rechts"
        tree={{
          parentRowIdentityPath: "parent",
          expandColumnKey: "name",
          expandedRowIdentities: [],
          expandLabel: "Aufklappen",
          onExpandedRowIdentitiesChange: () => undefined,
        }}
        pagination={false}
      />,
    );
    expect(screen.getByRole("button", { name: "Nach links" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nach rechts" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Aufklappen" })).toBeTruthy();
  });
});

describe("PhiTableControl's fixed columns", () => {
  const columns = [
    { key: "enabled", title: "Enabled", fieldPath: "enabled", fixed: "left" },
    { key: "name", title: "Name", fieldPath: "name", fixed: "left" },
    { key: "email", title: "Email", fieldPath: "email" },
    { key: "actions", title: "Actions", fieldPath: "id", role: "actions", fixed: "right" },
  ] as const;

  function renderFixed(shown: typeof rows, loading = false) {
    return render(
      <PhiTableControl
        rows={shown}
        loading={loading}
        rowIdentityPath="id"
        columns={columns}
        columnOrder={columns.map((column) => column.key)}
        rowSelection={{ mode: "multiple", selectedRowIdentities: [], onChange: () => undefined }}
        layout={{ mode: "auto", overflowX: "auto" }}
        stickyHeader
        sortingMode="none"
        sorts={[]}
        onSortsChange={() => undefined}
        pagination={false}
      />,
    ).container;
  }

  const fixedHeaderCells = (container: HTMLElement) => container.querySelectorAll("th.ant-table-cell-fix").length;

  it("fixes them while there are rows, the selection column with them", () => {
    expect(fixedHeaderCells(renderFixed(rows.slice(0, 2)))).toBe(4);
  });

  it("fixes none while the Table is empty: the header has no offsets of the body's to stand on", () => {
    expect(fixedHeaderCells(renderFixed([]))).toBe(0);
  });

  it("keeps them while the rows load", () => {
    expect(fixedHeaderCells(renderFixed([], true))).toBe(4);
  });

  it("hands a loading header the measured widths, and the style sheet lays it out by them", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(77);
    const header = renderFixed([], true).querySelector(".ant-table-sticky-holder > table")!;
    const widths = [...header.querySelectorAll<HTMLElement>("col")].map((col) => col.style.width);
    expect(widths.slice(0, 5)).toEqual(Array(5).fill("77px"));

    const css = readFileSync("styles/controls.css", "utf8");
    const selector = css.match(/^(\.phi-table-control\S*--sticky-header.*ant-table-sticky-holder.*> table\S*) \{\n  table-layout: fixed/m)![1]!;
    expect(header.matches(selector)).toBe(true);
  });
});
