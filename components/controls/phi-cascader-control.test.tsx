// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../root/phi-config-provider", () => ({
  usePhiConfig: () => ({ token: { paddingXS: 8 } }),
}));

const { PhiCascaderControl } = await import("./phi-cascader-control");

afterEach(cleanup);

describe("PhiCascaderControl search", () => {
  it("is dismissed by leaving the field, not taken as the value", () => {
    const onChange = vi.fn();
    render(<PhiCascaderControl options={[{ value: "/photos", label: "Photos" }]} onChange={onChange} ariaLabel="Folder" />);
    const input = screen.getByRole("combobox");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "pho" } });
    fireEvent.blur(input);

    expect(onChange).not.toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("finds a row by the description beside its label", () => {
    render(<PhiCascaderControl options={[{ value: "/walk-r5-html", label: "Walk R5 Html", description: "/walk-r5-html" }]} onChange={vi.fn()} ariaLabel="Page" />);
    const input = screen.getByRole("combobox");

    fireEvent.mouseDown(input);
    fireEvent.change(input, { target: { value: "walk-r5" } });

    expect(document.body.textContent).toContain("Walk R5 Html");
  });
});
