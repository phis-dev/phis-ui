// @vitest-environment happy-dom
import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PhiMediaAssetTileControl, type PhiMediaAssetTileControlAsset } from "./phi-media-asset-tile-control";

vi.mock("../root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  // A tile reads its spacing and colours from the Site's tokens; any text stands for them here.
  usePhiConfig: () => ({ token: new Proxy({}, { get: () => "#000" }) }),
}));

const asset = { id: 7, kind: "pdf", originalName: "terms.pdf", title: "Terms", contentType: "application/pdf", deliveryUrl: "/media/7" } as unknown as PhiMediaAssetTileControlAsset;
const button = (name: string) => [...document.querySelectorAll("button")]
  .find((entry) => entry.textContent === name || entry.getAttribute("aria-label") === name);

describe("a tile's delete with a confirmation", () => {
  it("asks first and deletes on the answer", async () => {
    const onDelete = vi.fn();
    const { unmount } = render(
      <PhiMediaAssetTileControl
        asset={asset}
        minColumnWidth={120}
        showDeleteAction
        onDelete={onDelete}
        deleteLabel="Delete asset"
        deleteConfirm={{ title: "Delete Terms?", confirmLabel: "Delete", cancelLabel: "Cancel" }}
      />,
    );

    await waitFor(() => expect(button("Delete asset")?.disabled).toBe(false));
    fireEvent.click(button("Delete asset")!);
    await waitFor(() => expect(button("Delete")).toBeTruthy());
    expect(document.body.textContent).toContain("Delete Terms?");
    expect(onDelete).not.toHaveBeenCalled();

    await waitFor(() => expect(button("Delete")?.disabled).toBe(false));
    fireEvent.click(button("Delete")!);
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(asset));
    // The confirmation closes with an animation; left mounted, React still has work when the test's
    // window is gone, and under a loaded run that surfaced as an unhandled "window is not defined".
    unmount();
  });
});
