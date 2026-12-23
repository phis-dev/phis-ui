// @vitest-environment happy-dom
import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const emit = vi.fn();
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("thread=5") }));
vi.mock("../../../../../components/runtime/runtime-signal-bus", () => ({ usePhiSignalListener: () => undefined }));
vi.mock("../../../../../components/runtime/runtime-signal-identity", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../../../../components/runtime/runtime-signal-identity")>(),
  usePhiSignalEmitter: () => emit,
  usePhiSignalIdentity: () => ({ receiver: "cms:conversation", sender: "cms:conversation" }),
}));
vi.mock("../../../../../components/root/phi-config-provider", () => ({ usePhiConfig: () => ({ token: {} }) }));
// Drawing needs the theme; only what the Widget does is in question here.
vi.mock("../../../../../components/controls/phi-card-control", () => ({ PhiCardControl: () => null }));
vi.mock("../../../../../components/root/phi-intl-locale", () => ({ usePhiIntlTimeZone: () => "UTC" }));

const { PhiThreadConversationWidgetClient } = await import("./client");

afterEach(() => vi.unstubAllGlobals());

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("the conversation's read report", () => {
  it("tells the listing once the read marker moved", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => String(input).endsWith("/read")
      ? answer({ threadId: 5 })
      : answer({
        thread: {
          thread: { id: 5, subject: "Sample", status: 1, flags: 0 },
          messages: [{ id: 9, body: "Hello", authorUserId: 2, authorName: "A", createdAt: "2026-01-01T00:00:00Z", flags: 0, attachments: [] }],
          participants: [],
          hasMoreMessages: false,
        },
      })));
    const route = {
      routeKey: "read", capabilityId: "read", scope: "page", channel: "reload", action: "activate",
      valueType: "none", receiver: "cms:inbox",
    };
    render(<PhiThreadConversationWidgetClient
      runtime={{ site: { availableLocales: [] }, locale: { current: "en" }, viewer: {} } as never}
      labels={{ feedback: {}, empty: "" } as never}
      config={{ signalRoutes: { emits: [route], listens: [] } } as never}
    />);
    await waitFor(() => expect(emit).toHaveBeenCalledWith(expect.objectContaining({ channel: "reload", receiver: "cms:inbox" })));
  });
});
