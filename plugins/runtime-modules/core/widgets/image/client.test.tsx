import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PHI_IMAGE_WIDGET_DEFAULT_LABELS } from "../../../../../components/widgets/label-types/image";
import { PhiImageWidget } from "./client";

vi.mock("../../../../../components/root/phi-config-provider", () => ({
  usePhiConfig: () => ({ token: new Proxy({}, { get: () => 1 }) }),
}));
vi.mock("../../../../../components/shell/phi-icon", () => ({ PhiIcon: () => <i data-icon /> }));

const labels = PHI_IMAGE_WIDGET_DEFAULT_LABELS;
const draw = (props: Record<string, unknown>) =>
  renderToStaticMarkup(<PhiImageWidget labels={labels} {...(props as object)} />);

describe("PhiImageWidget without a picture", () => {
  it("draws nothing live when bound to a record field", () => {
    expect(draw({ config: { sourceKind: "url", recordField: "icon" } })).toBe("");
  });
  it("says where the picture comes from on the canvas", () => {
    expect(draw({ config: { sourceKind: "url", recordField: "icon" }, authoringCanvas: true })).toContain("From the record: icon");
  });
  it("keeps the record placeholder inside a stated size, without text lines", () => {
    const html = draw({ config: { sourceKind: "url", recordField: "icon", imageSize: { width: 34, height: 34 } }, authoringCanvas: true });
    expect(html).toContain("34px");
    expect(html).toContain('title="From the record: icon"');
    expect(html).not.toContain("min-height");
  });
  it("keeps the unconfigured empty state", () => {
    expect(draw({ config: { sourceKind: "url" } })).toContain("No image source configured.");
  });
  it("clips the unconfigured empty state to a stated size", () => {
    const html = draw({ config: { sourceKind: "url", imageSize: { width: 34, height: 34 } } });
    expect(html).not.toContain(">No image source configured.<");
    expect(html).toContain("overflow:hidden");
  });
});
