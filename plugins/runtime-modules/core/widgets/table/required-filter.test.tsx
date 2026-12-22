// @vitest-environment happy-dom
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PhiIntlLocaleProvider } from "../../../../../components/root/phi-intl-locale";
import type { PhiTableFilterDefinition } from "../../../../../types/table-widget";
import { TableFilter } from "./client";
import { parsePhiTableWidgetConfig } from "./config";

vi.mock("../../../../../components/root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiConfig: () => ({ token: { paddingXS: 8, paddingXXS: 4, colorBorder: "#ccc", borderRadiusSM: 4 } }),
}));

/* A select filter that is `required`: always holds a choice (TABLES.md, "Filters"). */

const options = [{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }];
const filter = (extra: Partial<PhiTableFilterDefinition> = {}) =>
  ({ key: "ladder", label: "Role", type: "select", required: true, options, ...extra }) as PhiTableFilterDefinition;

function mount(f: PhiTableFilterDefinition, value: unknown, onChange: (v: unknown) => void) {
  return render(
    <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
      <TableFilter filter={f} value={value as never} size="small" onChange={onChange as never} />
    </PhiIntlLocaleProvider>,
  );
}

describe("a required select filter", () => {
  it("is read from the config, and refused on a multiple select", () => {
    const read = (extra: Record<string, unknown>) => parsePhiTableWidgetConfig({
      features: { filters: [{ key: "ladder", label: "Role", type: "select", ...extra }] },
    }).features.filters![0] as { required?: boolean };
    expect(read({ required: true }).required).toBe(true);
    expect(read({}).required).toBeUndefined();
    expect(() => read({ required: true, multiple: true })).toThrow(/required/u);
  });

  it("chooses the first option when it holds nothing, as a person's pick does", () => {
    const onChange = vi.fn();
    mount(filter(), undefined, onChange);
    expect(onChange).toHaveBeenCalledWith("a");
  });

  it("chooses the first option again when the held one is no longer offered", () => {
    const onChange = vi.fn();
    mount(filter(), "gone", onChange);
    expect(onChange).toHaveBeenCalledWith("a");
  });

  it("leaves a held choice alone", () => {
    const onChange = vi.fn();
    mount(filter(), "b", onChange);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("holds nothing where there are no options", () => {
    const onChange = vi.fn();
    mount(filter({ options: [] } as Partial<PhiTableFilterDefinition>), undefined, onChange);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not preselect where it is not required", () => {
    const onChange = vi.fn();
    mount(filter({ required: false } as Partial<PhiTableFilterDefinition>), undefined, onChange);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("a typed filter", () => {
  it("hands its text on once the typing stops, not on each key", async () => {
    const onChange = vi.fn();
    const view = mount({ key: "name", label: "Name", type: "text" } as PhiTableFilterDefinition, "", onChange);
    // The text field's primitive is loaded lazily; the placeholder before it takes nothing.
    await waitFor(() => expect(view.container.querySelector("input:not([readonly])")).toBeTruthy());
    const input = view.container.querySelector("input")!;
    vi.useFakeTimers();
    try {
      fireEvent.change(input, { target: { value: "ch" } });
      fireEvent.change(input, { target: { value: "chair" } });
      expect(onChange).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(250); });
      expect(onChange.mock.calls).toEqual([["chair"]]);
    } finally {
      vi.useRealTimers();
    }
  });
});
