// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PHI_HISTORY_DEFAULT_LABELS } from "../../../../components/widgets/label-types/history";
import { PHI_RELEASE_DEFAULT_LABELS } from "../../../../components/widgets/label-types/release";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../types/signals";
import { PhiThemeControllerRuntime } from "./runtime";
import { createPhiThemeControllerAddress } from "./address";
import { PHI_THEME_SIGNAL_CHANNELS } from "./signals";

const bus = vi.hoisted(() => ({
  listener: null as null | ((signal: unknown) => void),
  sent: [] as { channel: string; value: unknown }[],
  messages: [] as { level: string; content: string }[],
  /** Holds a save open, as a Module picture being uploaded does. */
  gate: Promise.resolve() as Promise<void>,
}));

vi.mock("../../../../components/runtime/runtime-signal-bus", () => {
  const dispatch = (signal: { channel: string; value: unknown }) => bus.sent.push(signal);
  return {
    usePhiSignalDispatcher: () => dispatch,
    usePhiSignalListener: (listener: (signal: unknown) => void) => { bus.listener = listener; },
  };
});
vi.mock("../../../../components/runtime/use-phi-application-feedback", () => {
  const showMessage = (message: { level: string; content: string }) => bus.messages.push(message);
  return { usePhiApplicationFeedback: () => ({ showMessage }) };
});
vi.mock("../../../../components/root/phi-config-provider", () => ({ usePhiConfig: () => ({ presets: [] }) }));
vi.mock("../../../../components/root/phi-theme-block-catalog-provider", () => ({
  usePhiThemeBlockCatalog: () => ({ sets: [], palettes: [] }),
}));
vi.mock("../../../../theme/phi-theme-composition", () => ({ resolvePhiThemeComposition: () => ({}) }));
vi.mock("../materialize-images", () => ({
  materializePhiThemeModuleBlocks: async (theme: unknown) => { await bus.gate; return { theme }; },
  materializePhiThemeBrandLogo: async (theme: unknown) => theme,
  materializePhiThemeBrandSignet: async (theme: unknown) => theme,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const published = { mode: "light", preset: "phis", presetVersion: 1 };
const posts: { url: string; body: { theme?: unknown; revisionId?: number; baseRevisionId?: number | null } }[] = [];
let readStatus = 200;

function mockFetch(url: string, init?: RequestInit) {
  if (init?.method !== "POST") {
    return Promise.resolve(Response.json(
      readStatus === 200
        ? { published, draft: null, publishedRevisionId: 1, submission: null }
        : { error: "Read broke." },
      { status: readStatus },
    ));
  }
  const body = JSON.parse(String(init.body));
  posts.push({ url, body });
  const theme = url.endsWith("/publish") ? posts[0]!.body.theme : body.theme;
  return Promise.resolve(Response.json({ revisionId: 2, theme: { theme } }));
}

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

async function mount() {
  const root = createRoot(document.createElement("div"));
  await act(async () => {
    root.render(
      <PhiThemeControllerRuntime
        runtime={{ area: "builder", site: { key: "s", theme: published } } as never}
        config={{} as never}
        setOptions={[]}
        selectLabels={{ published: "Published", draft: "Draft" } as never}
        historyLabels={PHI_HISTORY_DEFAULT_LABELS}
        releaseLabels={PHI_RELEASE_DEFAULT_LABELS}
      />,
    );
  });
  await settle();
  return root;
}

const edit = (radius: number) => act(async () => {
  bus.listener!({
    scope: "area",
    channel: PHI_THEME_SIGNAL_CHANNELS.brandTheme,
    action: "change",
    receiver: createPhiThemeControllerAddress(),
    sender: "widget",
    value: { theme: { ...published, style: { token: { borderRadius: radius } } } },
  });
});

const command = (value: string) => act(async () => {
  bus.listener!({
    scope: "area",
    channel: PHI_THEME_SIGNAL_CHANNELS.command,
    action: "activate",
    valueType: "string",
    receiver: createPhiThemeControllerAddress(),
    value,
  });
});

function shownRadius() {
  const last = bus.sent.filter((signal) => signal.channel === PHI_THEME_SIGNAL_CHANNELS.brandTheme).at(-1);
  return (last?.value as { theme: { style?: { token?: { borderRadius?: number } } } }).theme.style?.token?.borderRadius;
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(mockFetch));
  posts.length = 0;
  bus.sent.length = 0;
  bus.messages.length = 0;
  bus.gate = Promise.resolve();
  readStatus = 200;
});
afterEach(() => vi.unstubAllGlobals());

describe("Theme Controller publish", () => {
  it("keeps an edit made while the implicit save was running", async () => {
    const root = await mount();
    await edit(3);
    let release!: () => void;
    bus.gate = new Promise<void>((resolve) => { release = resolve; });
    await command("publish");
    await edit(7);
    await act(async () => release());
    await settle();

    expect(posts.map((post) => post.url)).toEqual(["/api/site/cms/theme", "/api/site/cms/theme/publish"]);
    expect(shownRadius()).toBe(7);
    act(() => root.unmount());
  });
});

describe("Theme Controller save", () => {
  it("states the stored revision it builds on: what it read, then what it saved", async () => {
    const root = await mount();
    await edit(3);
    await command("save");
    await settle();
    await edit(4);
    await command("save");
    await settle();

    expect(posts.map((post) => post.body.baseRevisionId)).toEqual([1, 2]);
    act(() => root.unmount());
  });
});

describe("Theme Controller after a restore in Revisions", () => {
  it("reads the Theme again and builds the next save on what it read", async () => {
    const root = await mount();
    vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => init?.method === "POST"
      ? mockFetch(url, init)
      : Promise.resolve(Response.json({
        published,
        draft: { revisionId: 8, theme: { theme: published } },
        publishedRevisionId: 1,
        submission: null,
      }))));
    await act(async () => {
      bus.listener!({
        scope: "area",
        channel: PHI_THEME_SIGNAL_CHANNELS.draftStatus,
        action: "change",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.revisionsDraftStatus,
        receiver: "broadcast",
        sender: "revisions",
        value: { status: "draft", revisionId: 8, themeKey: "default" },
      });
    });
    await settle();
    await edit(3);
    await command("save");
    await settle();

    expect(posts.map((post) => post.body.baseRevisionId)).toEqual([8]);
    act(() => root.unmount());
  });
});

describe("Theme Controller after a failed read", () => {
  it("writes nothing on Save or Publish", async () => {
    readStatus = 500;
    const root = await mount();
    await edit(3);
    await command("save");
    await command("publish");
    await settle();

    expect(posts).toEqual([]);
    expect(bus.messages.filter((message) => message.content === "Read broke.")).toHaveLength(3);
    act(() => root.unmount());
  });
});

describe("Theme Controller submit", () => {
  it("says that there is nothing to submit where nothing was changed", async () => {
    const root = await mount();
    await command("submit");
    await settle();

    expect(posts).toEqual([]);
    expect(bus.messages).toEqual([{ level: "info", content: "Nothing to submit." }]);
    act(() => root.unmount());
  });
});
