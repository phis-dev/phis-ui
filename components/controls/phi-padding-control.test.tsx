// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PHI_PADDING_WIDGET_DEFAULT_LABELS } from "../widgets/label-types/padding";
import { PhiPaddingControl } from "./phi-padding-control";

vi.mock("../root/phi-config-provider", () => ({ usePhiConfig: () => ({ token: { paddingXS: 8 } }) }));

afterEach(cleanup);

describe("a spacing value outside the scale", () => {
  it("is shown as it is stored, and nothing is changed by showing it", () => {
    const onChange = vi.fn();
    const view = render(<PhiPaddingControl value={{ paddingTop: 17, gap: "3rem" }} onChange={onChange} />);
    const shown = (label: string) => view.getByRole("combobox", { name: label }).closest(".ant-select")?.textContent;
    const { fields, scaleSizes } = PHI_PADDING_WIDGET_DEFAULT_LABELS;

    expect(shown(fields.top)).toBe("17");
    expect(shown(fields.gap)).toBe("3rem");
    // A side nothing states still reads "none".
    expect(shown(fields.left)).toBe(scaleSizes.none);
    expect(onChange).not.toHaveBeenCalled();
  });
});
