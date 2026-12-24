// @vitest-environment happy-dom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiMediaPickerControl } from "./phi-media-picker-control";

vi.mock("../root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  // The picker reads its spacing from the Site's tokens; any number stands for them here.
  usePhiConfig: () => ({ token: new Proxy({}, { get: () => 8 }) }),
}));

const button = (name: string) => [...document.querySelectorAll("button")]
  .find((entry) => entry.textContent === name || entry.getAttribute("aria-label") === name);

function Field({ onValue }: { onValue: (value: number | null) => void }) {
  const [value, setValue] = useState<number | null>(7);
  return (
    <PhiMediaPickerControl
      assets={[]}
      value={value}
      showPagination={false}
      showFolderFilter={false}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

afterEach(cleanup);

describe("a cleared media picker", () => {
  it("keeps the clear when Escape is pressed afterwards", async () => {
    const onValue = vi.fn();
    render(<Field onValue={onValue} />);

    fireEvent.click(button("Select media")!);
    await waitFor(() => expect(button("Clear")).toBeTruthy());
    fireEvent.click(button("Clear")!);
    fireEvent.keyDown(document, { key: "Escape" });

    expect(onValue.mock.calls).toEqual([[null]]);
  });
});
