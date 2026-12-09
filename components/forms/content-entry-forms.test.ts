import { describe, expect, it } from "vitest";

import { buildPhiContentEntryFormDescriptor } from "./content-entry-forms";
import { resolvePhiFormColumnCount, resolvePhiFormFieldRanges, resolvePhiFormLayout } from "./form-descriptor-contract";
import { resolvePhiDialogFormGeometry } from "../../helpers/cms-dialog";

const descriptor = buildPhiContentEntryFormDescriptor("news", "news-entry", "news" as never);
const layout = resolvePhiFormLayout(descriptor.layout);

function ranges(key: string, mode: "compact" | "medium" | "wide" | "spacious") {
  const field = descriptor.fields.find((entry) => entry.key === key)!;
  const { label, control } = resolvePhiFormFieldRanges(layout, field.placement, mode, key);
  return { label: [label.start, label.end], control: [control.start, control.end] };
}

describe("content entry Form placement", () => {
  it("stacks every field at compact", () => {
    for (const key of ["slug", "title", "subtitle", "content"]) {
      expect(ranges(key, "compact")).toEqual({ label: [1, 25], control: [1, 25] });
    }
  });

  it("puts labels beside controls in one column at medium, as the default layout does, the body stacked", () => {
    for (const key of ["slug", "title", "subtitle"]) {
      expect(ranges(key, "medium")).toEqual({ label: [1, 11], control: [11, 25] });
      expect(ranges(key, "medium")).toEqual({
        label: [layout.label.medium.start, layout.label.medium.end],
        control: [layout.control.medium.start, layout.control.medium.end],
      });
    }
    expect(ranges("content", "medium")).toEqual({ label: [1, 25], control: [1, 25] });
  });

  it("pairs address and title from wide", () => {
    for (const mode of ["wide", "spacious"] as const) {
      expect(ranges("slug", mode)).toEqual({ label: [1, 5], control: [5, 13] });
      expect(ranges("title", mode)).toEqual({ label: [13, 17], control: [17, 25] });
      expect(ranges("subtitle", mode)).toEqual({ label: [1, 5], control: [5, 25] });
      expect(ranges("content", mode)).toEqual({ label: [1, 25], control: [1, 25] });
    }
  });

  it("counts two columns at wide only, so the dialog gets the two-column width", () => {
    expect(resolvePhiFormColumnCount(descriptor, "medium")).toBe(1);
    expect(resolvePhiFormColumnCount(descriptor, "wide")).toBe(2);
    expect(resolvePhiDialogFormGeometry(descriptor).size.width).toBe(987);
  });
});
