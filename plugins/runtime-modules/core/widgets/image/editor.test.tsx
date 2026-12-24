import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PhiImageWidgetEditor } from "./editor";

vi.mock("../../../../../components/media/use-authoring-asset-details", () => ({ usePhiAuthoringAssetDetails: () => null }));
vi.mock("./client", () => ({ PhiImageWidget: () => <div data-picture /> }));

describe("PhiImageWidgetEditor", () => {
  // The canvas puts this in a flex row, whose items do not shrink below their content unless they say so.
  it("lets its box come down to a slot narrower than the picture", () => {
    expect(renderToStaticMarkup(<PhiImageWidgetEditor config={{ sourceKind: "url" }} />))
      .toContain("min-width:0;max-width:100%");
  });
});
