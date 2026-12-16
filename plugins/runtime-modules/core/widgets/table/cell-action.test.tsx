// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { validatePhiTableWidgetBinding } from "../../../../../helpers/table-widget-binding";
import type { PhiTableColumnDefinition, PhiTableProviderResourceDescriptor } from "../../../../../types/table-widget";
import { PHI_TABLE_WIDGET_DEFINITION, parsePhiTableWidgetConfig } from "./config";
import { renderTableValue } from "./client";

/* A column's cell action: the cell as a button that sends a row action's signal for another field's value (TABLES.md, "Columns"). */

const resource: PhiTableProviderResourceDescriptor = {
  resourceKey: "logs",
  title: "Logs",
  rowIdentityPath: "id",
  fields: [
    { key: "id", title: "ID", type: "string", required: true },
    { key: "userId", title: "User", type: "string" },
    { key: "message", title: "Message", type: "string" },
    { key: "meta", title: "Meta", type: "json" },
  ],
  query: { search: false, sorting: "none", pagination: "offset", total: true },
};

const parse = (cellAction: unknown) => parsePhiTableWidgetConfig({
  presentation: { columns: [{ key: "user", title: "User", fieldKey: "userId", cellAction }] },
});

describe("a Table column's cell action", () => {
  it("is read as the action key and the identity field, and absent where the column has none", () => {
    expect(parse({ actionKey: "user", identityFieldKey: "userId" }).presentation.columns[0]!.cellAction)
      .toEqual({ actionKey: "user", identityFieldKey: "userId" });
    expect(parse(undefined).presentation.columns[0]!.cellAction).toBeUndefined();
  });

  it("refuses what it cannot read", () => {
    expect(() => parse("user")).toThrow(/cellAction/u);
    expect(() => parse({ identityFieldKey: "userId" })).toThrow(/cellAction\.actionKey/u);
    expect(() => parse({ actionKey: "user" })).toThrow(/cellAction\.identityFieldKey/u);
    expect(() => parse({ actionKey: 3, identityFieldKey: "userId" })).toThrow(/cellAction\.actionKey/u);
    expect(() => parse({ actionKey: "user", identityFieldKey: 3 })).toThrow(/cellAction\.identityFieldKey/u);
  });

  it("is held to a declared string or number field of the resource where the config is made", () => {
    expect(validatePhiTableWidgetBinding(parse({ actionKey: "user", identityFieldKey: "userId" }), resource)).toEqual([]);
    expect(validatePhiTableWidgetBinding(parse({ actionKey: "user", identityFieldKey: "nope" }), resource))
      .toEqual(['Table column "user" cell action references undeclared field "nope".']);
    expect(validatePhiTableWidgetBinding(parse({ actionKey: "user", identityFieldKey: "meta" }), resource))
      .toEqual(['Table column "user" cell action field "meta" must be a string or number field.']);
  });

  it("is offered in the Inspector", () => {
    const columns = PHI_TABLE_WIDGET_DEFINITION.fields.find((field) => field.key === "presentation.columns");
    if (columns?.type !== "collection") throw new Error("The Table has no columns collection.");
    const keys = columns.itemFields.map((field) => field.key);
    expect(keys).toContain("cellAction.actionKey");
    expect(keys).toContain("cellAction.identityFieldKey");
  });
});

describe("a cell with a cell action", () => {
  afterEach(cleanup);
  const column = parse({ actionKey: "user", identityFieldKey: "userId" }).presentation.columns[0] as PhiTableColumnDefinition;
  const labels = {} as never;
  const draw = (row: Record<string, unknown>, onCell: (identity: string | number) => void, onRow = vi.fn()) =>
    render(<div onClick={onRow}>{renderTableValue(row.userId, column, row, labels, undefined, onCell, "small")}</div>);

  it("is a button with the row's field value, and presses send that value without activating the row", () => {
    const onCell = vi.fn();
    const onRow = vi.fn();
    const view = draw({ id: "7", userId: "42" }, onCell, onRow);
    const button = view.getByRole("button");
    expect(button.textContent).toContain("42");
    fireEvent.click(button);
    expect(onCell).toHaveBeenCalledWith("42");
    expect(onRow).not.toHaveBeenCalled();
  });

  it("sends the identity field's value, not the shown one", () => {
    const onCell = vi.fn();
    const other = { ...column, fieldKey: "message" };
    const view = render(<div>{renderTableValue("hello", other, { userId: 9, message: "hello" }, labels, undefined, onCell, "small")}</div>);
    fireEvent.click(view.getByRole("button"));
    expect(onCell).toHaveBeenCalledWith(9);
  });

  it("shows plain text without a button where the field holds nothing", () => {
    for (const userId of [null, undefined, "", "  "]) {
      const view = draw({ id: "7", userId }, vi.fn());
      expect(view.queryByRole("button")).toBeNull();
      view.unmount();
    }
  });

  it("shows plain text without a button where the placement gave no handler", () => {
    const view = render(<div>{renderTableValue("42", column, { userId: "42" }, labels, undefined, undefined, "small")}</div>);
    expect(view.queryByRole("button")).toBeNull();
    expect(view.container.textContent).toContain("42");
  });
});
