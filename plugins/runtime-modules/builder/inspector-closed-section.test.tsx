// @vitest-environment happy-dom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PhiBaseLayoutSlotScope, usePhiBaseLayoutSlotOpen } from "../../../components/layouts/phi-layout-slot-state";
import { setPhiDeveloperRegionDraft, usePhiDeveloperRegionDrafts } from "./developer-workspace-store";
import type { PhiDeveloperBuilderRegionDraft } from "./developer-workspace-types";

const renders = { open: 0, closed: 0 };
const seen = { open: 0, closed: 0 };

function record(name: "open" | "closed", draftCount: number) {
  renders[name] += 1;
  seen[name] = draftCount;
}

function Section({ name }: { name: "open" | "closed" }) {
  const drafts = usePhiDeveloperRegionDrafts(usePhiBaseLayoutSlotOpen());
  record(name, Object.keys(drafts).length);
  return null;
}

// Held, so that a rerender of the tree around them is not what renders them.
const openSection = <Section name="open" />;
const closedSection = <Section name="closed" />;

function sections(secondOpen: boolean) {
  return (
    <>
      <PhiBaseLayoutSlotScope slotIndex={0}>{openSection}</PhiBaseLayoutSlotScope>
      <PhiBaseLayoutSlotScope slotIndex={1} open={secondOpen}>{closedSection}</PhiBaseLayoutSlotScope>
    </>
  );
}

// Unmounted before the DOM goes: work React still has scheduled must not run without a window.
afterEach(cleanup);

describe("a closed Inspector section", () => {
  it("is not rendered for a draft change, and reads the drafts as they are when opened", async () => {
    const view = render(sections(false));
    const before = { ...renders };

    await act(async () => {
      setPhiDeveloperRegionDraft("public:one", {} as PhiDeveloperBuilderRegionDraft);
    });
    expect(renders.open).toBeGreaterThan(before.open);
    expect(renders.closed).toBe(before.closed);

    view.rerender(sections(true));
    expect(seen.closed).toBe(1);
  });
});
