// @vitest-environment happy-dom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiEditorPagesWorkspaceClient, PhiEditorTextFrame } from "./client";
import type { PhiEditorPageText } from "./model";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../../../components/root/phi-intl-locale", () => ({
  usePhiIntlLocale: () => "en",
  usePhiIntlTimeZone: () => "UTC",
}));
vi.mock("../../../../components/runtime/runtime-module-data-provider-client-manifest", () => ({
  PhiRuntimeModuleDataProviderClientHost: ({ children }: { children: unknown }) => children,
}));
vi.mock("../../../../components/navigation/phi-link", () => ({ PhiLink: () => null }));
vi.mock("../../../../components/shell/phi-icon", () => ({ PhiIcon: () => null }));
vi.mock("./field", () => ({
  PhiEditorTextField: ({ onChange }: { onChange: (value: string) => void }) => (
    <button type="button" onClick={() => onChange("changed")}>Type</button>
  ),
}));
vi.mock("../../../../components/controls/phi-select-control", () => ({ PhiSelectControl: () => null }));

/* Every label is its own key, which is all the test reads. */
const labels = new Proxy({}, { get: (_target, key) => String(key) }) as never;

const text: PhiEditorPageText = {
  instanceId: "a", label: "Title", storage: "text", sourceField: "title", fontSize: null, fontFamily: null,
  contentId: 1, versionId: 1, publishedVersionId: 1, submittedVersionId: null, withdrawn: false,
  writtenBy: null, writtenAt: null, value: "as saved", savedValue: "as saved", conflict: null, reloadKey: 0,
} as PhiEditorPageText;

const button = (name: string) => [...document.querySelectorAll("button")].find((entry) => entry.textContent === name)!;

afterEach(cleanup);

describe("the workspace's notice", () => {
  it("goes away with the next change", async () => {
    const view = render(
      <PhiEditorPagesWorkspaceClient
        labels={labels}
        releaseLabels={labels}
        toolsLabels={labels}
        mediaLabels={labels}
        area="public"
        areaOptions={[]}
        pageValue="p"
        pageOptions={[]}
        texts={[text]}
        place={{} as never}
        notPublished={false}
        shippedNotes={[]}
        sourceError={null}
        publishes={false}
        pickerProviderKeys={[]}
        canvas={<PhiEditorTextFrame instanceId="a" />}
        offCanvasIds={[]}
      />,
    );

    fireEvent.click(button("save"));
    await waitFor(() => expect(view.container.textContent).toContain("nothingToSave"));
    fireEvent.click(button("Type"));

    expect(view.container.textContent).toContain("dirtyOne");
    expect(view.container.textContent).not.toContain("nothingToSave");
  });
});
