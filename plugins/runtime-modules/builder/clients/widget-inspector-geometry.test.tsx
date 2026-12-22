// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createPhiPresetCmsInstanceId } from "../../../../types/cms-instance-id";
import { PhiDeveloperBuilderWidgetInspectorWidgetClient } from "./widget-inspector";

/* The geometry control writes size, minimum and maximum back together, so it has to be handed them whole. */

afterEach(cleanup);

describe("the Widget Inspector's geometry", () => {
  it("keeps sizes stated per profile when another geometry value changes", () => {
    const sizes = {
      size: { width: { compact: 200, medium: 300 } },
      minSize: { height: { wide: 120 } },
      maxSize: { width: { medium: "50%" } },
    };
    const onGeometryChange = vi.fn();
    render(
      <PhiDeveloperBuilderWidgetInspectorWidgetClient
        section="viewport"
        selectedStructureNodeKind="widget"
        currentDraft={{ id: createPhiPresetCmsInstanceId({ domain: "page", ownerModuleId: "@phis/ui/builder", presetKey: "test", nodeKey: "widget" }), config: sizes } as never}
        onGeometryChange={onGeometryChange}
      />,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "Wide" }));

    expect(onGeometryChange).toHaveBeenCalledWith(expect.objectContaining(sizes));
  });
});
