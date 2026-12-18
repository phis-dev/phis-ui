import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const hostCalls: Array<{ type: string; componentProps: Record<string, unknown> }> = [];
vi.mock("../../../../../components/runtime/runtime-module-render-client-manifest", () => ({
  PhiRuntimeModuleRenderClientHost: (props: { type: string; componentProps: Record<string, unknown> }) => {
    hostCalls.push(props);
    return null;
  },
}));

import { PhiCmsWidgetType } from "../../../../../constants/cms-widget-types";
import { PhiDescriptionWidget } from "./server";

describe("the Description, as the server hands it on", () => {
  it("draws nothing itself: the words, filled in, go to the one Client rendering", async () => {
    hostCalls.length = 0;
    const element = await PhiDescriptionWidget({
      labels: {
        eyebrow: "Register",
        title: "Create your account",
        asideItems: [{ text: "Hello %1", values: ["Ada"] }, { text: "" }],
      },
      config: { tone: "success", asideList: "check" } as never,
      runtime: undefined,
      translate: false,
    } as never);

    expect(element.type).toBeTypeOf("function");
    element.type(element.props);
    expect(hostCalls).toHaveLength(1);
    expect(hostCalls[0]?.type).toBe(PhiCmsWidgetType.Description);
    expect(hostCalls[0]?.componentProps).toMatchObject({
      labels: {
        eyebrow: "Register",
        title: "Create your account",
        asideItems: [{ text: "Hello Ada" }],
      },
      config: { tone: "success", asideList: "check" },
    });
    const items = (hostCalls[0]?.componentProps.labels as { asideItems: Array<{ values?: unknown }> }).asideItems;
    expect(items[0]?.values).toBeUndefined();
  });
});
