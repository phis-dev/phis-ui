// @vitest-environment happy-dom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiColorWidget } from "./client";

let field: { value?: string; onChange: (value: string) => void };
let wired: { onSetValue?: (value: string | undefined) => void };

vi.mock("../../../../../components/controls/phi-color-field-control", () => ({
  PhiColorFieldControl: (props: typeof field) => { field = props; return null; },
}));
vi.mock("../../../../../components/widgets/client/shared/phi-control-signals", () => ({
  usePhiControlSignalController: (options: typeof wired) => {
    wired = options;
    return { disabled: false, readOnly: false, emitChange: () => {}, emitClear: () => {} };
  },
}));

afterEach(cleanup);

describe("the Color widget", () => {
  it("keeps a picked colour and takes a set one", () => {
    render(<PhiColorWidget config={{ value: "#000000" }} />);
    act(() => field.onChange("#ff0000"));
    expect(field.value).toBe("#ff0000");
    act(() => wired.onSetValue!("#00ff00"));
    expect(field.value).toBe("#00ff00");
  });
});
