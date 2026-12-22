// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiConfig: () => ({ token: new Proxy({}, { get: () => 4 }) }),
}));

const { PhiTreeControl } = await import("./phi-tree-control");

afterEach(cleanup);

/** The text field is loaded lazily; until then a stand-in takes its place. */
const loaded = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 100); }));

describe("PhiTreeControl title editing", () => {
  it("goes back to the node's title when the Provider answers the rename with a refusal", async () => {
    const onCommitField = vi.fn(() => Promise.resolve({ status: "rejected" }));
    render(
      <PhiTreeControl
        nodes={[{ id: 1, name: "stored" }]}
        nodeIdentityPath="id"
        parentNodeIdentityPath="parentId"
        presentation={{ node: { titleFieldKey: "name", titleEditor: { enabled: true } } } as never}
        editing
        selectedNodeIdentities={[]}
        checkedNodeIdentities={[]}
        expandedNodeIdentities={[]}
        onSelectionChange={() => {}}
        onCheckingChange={() => {}}
        onExpansionChange={() => {}}
        onCommitField={onCommitField}
      />,
    );
    await loaded();
    const input = screen.getByDisplayValue("stored");

    fireEvent.change(input, { target: { value: "refused" } });
    await act(async () => { fireEvent.blur(input); });
    await act(async () => { fireEvent.blur(input); });

    expect(screen.getByDisplayValue("stored")).toBeTruthy();
    expect(onCommitField).toHaveBeenCalledTimes(1);
  });
});
