import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const upstream = vi.hoisted(() => ({
  status: 200,
  headers: null as Headers | null,
  buildHeaders: null as ((request: unknown, path: undefined) => Headers) | null,
  untimedRequest: null as ((request: unknown, path: string[] | undefined) => boolean) | null,
}));
// What the CMS write check answers; `null` lets the write through.
const writeCheck = vi.hoisted(() => ({ refusal: null as Response | null }));

// Core is not reachable in a unit test; every proxied request answers with `upstream.status`.
vi.mock("../net/phi-next-proxy", () => {
  const handle = async (request: unknown) => {
    upstream.headers = (request as { headers?: Headers }).headers ? upstream.buildHeaders!(request, undefined) : null;
    return new Response("upstream", { status: upstream.status });
  };
  return {
    PhiNextProxy: (config: {
      buildHeaders: typeof upstream.buildHeaders;
      untimedRequest: typeof upstream.untimedRequest;
    }) => (upstream.buildHeaders = config.buildHeaders, upstream.untimedRequest = config.untimedRequest, {
      GET: handle,
      HEAD: handle,
      POST: handle,
      PUT: handle,
      PATCH: handle,
      DELETE: handle,
      OPTIONS: handle,
    }),
  };
});

/*
 * The three locally answered paths, stood in for by their names.
 *
 * What is under test is the dispatch -- which addresses stay in the Site, which verbs they offer, and
 * what the read cache does about them. Resolving a Form or a navigation target is each contract's own
 * test, and importing the real ones here would pull the rendering half of this package into a unit test.
 */
vi.mock("./site-form-route", () => ({
  buildPhiSiteFormRouteHandlers: () => ({
    GET: async () => new Response("forms", { status: 200 }),
    POST: async () => new Response("forms", { status: 200 }),
  }),
}));
vi.mock("./module-diagnostics-route", () => ({
  buildPhiSiteModuleDiagnosticsRouteHandler: () =>
    async () => new Response("module-diagnostics", { status: 200 }),
}));
vi.mock("./navigation-target-route", () => ({
  buildPhiNavigationTargetRouteHandler: () =>
    async () => new Response("navigation-target", { status: 200 }),
}));
vi.mock("./dashboard-cards-route", () => ({
  buildPhiDashboardCardsRouteHandler: () =>
    async () => new Response("dashboard-cards", { status: 200 }),
}));

vi.mock("./link-targets-route", () => ({
  buildPhiLinkTargetsRouteHandler: () =>
    async () => new Response("link-targets", { status: 200 }),
}));

vi.mock("./signet-route", () => ({
  buildPhiSignetRouteHandler: () => async () => new Response("signet", { status: 200 }),
}));

vi.mock("./ready-route", () => ({
  buildPhiSiteReadyRouteHandler: () => async () => new Response("ready", { status: 200 }),
}));
/*
 * The CMS write check reads the Widgets' parsers from the Area's catalog; its own rules are the strict
 * reader's and the Table validator's to pin. Here only the door matters: a refusal stops the write before
 * Core, and a write let through goes on as it did.
 */
vi.mock("server-only", () => ({}));
vi.mock("../net/log", () => ({ logRuntimeEvent: () => undefined }));
vi.mock("../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "http://phis.test", internalToken: "site-key" }),
}));
vi.mock("./site-cms-write-validation", () => ({
  isPhiCmsImportPath: (path: string[]) => path.join("/") === "cms/import",
  validatePhiCmsStructureWrite: async () => writeCheck.refusal,
  validatePhiCmsImport: async () => new Response("import refused", { status: 422 }),
}));

import { buildPhiSiteProxyHandlers, isPhiUnboundedSiteRequest } from "./site-proxy";
import { clearPhiSiteReadCache, readPhiSiteReadCache } from "./site-read-cache";

const handlers = buildPhiSiteProxyHandlers({
  upstreamBaseUrl: "http://phis.test",
  timeoutMs: 1000,
  buildHeaders: () => new Headers({ cookie: "phis_session=abc" }),
  loadAreaBridge: async () => null,
});
const request = { headers: new Headers() } as NextRequest;
const tokenRequest = (peer: string) => ({
  headers: new Headers({ "x-phis-member-token": "phismt_t", "x-phis-token": "site-key", "x-forwarded-for": peer }),
}) as unknown as NextRequest;
const context = { params: Promise.resolve({ path: ["cms", "theme", "draft"] }) };
const at = (...path: string[]) => ({ params: Promise.resolve({ path }) });

async function loadsAround(run: () => Promise<unknown>) {
  const load = vi.fn(async () => "value");
  await readPhiSiteReadCache("key", load);
  await run();
  await readPhiSiteReadCache("key", load);
  return load.mock.calls.length;
}

describe("buildPhiSiteProxyHandlers", () => {
  afterEach(() => {
    clearPhiSiteReadCache();
    upstream.status = 200;
    writeCheck.refusal = null;
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"] as const)("clears the read cache after an accepted %s", async (method) => {
    expect(await loadsAround(() => handlers[method](request, context))).toBe(2);
  });

  it("keeps the read cache for a read", async () => {
    expect(await loadsAround(() => handlers.GET(request, context))).toBe(1);
  });

  it.each([["user-state"], ["threads", "42", "messages"], ["account", "avatar"]])(
    "keeps the read cache for a personal write under %s",
    async (...path) => {
      expect(await loadsAround(() => handlers.POST(request, at(...path)))).toBe(1);
    },
  );

  it("refuses a CMS write the Widgets cannot read before it reaches Core", async () => {
    writeCheck.refusal = new Response("invalid-config", { status: 422 });
    const response = await handlers.POST(request, context);
    expect(response.status).toBe(422);
    expect(await response.text()).toBe("invalid-config");
  });

  it("does not check a write outside the CMS", async () => {
    writeCheck.refusal = new Response("invalid-config", { status: 422 });
    const response = await handlers.POST(request, at("media", "upload"));
    expect(await response.text()).toBe("upstream");
  });

  it("keeps the read cache when Core refused the write", async () => {
    upstream.status = 409;
    expect(await loadsAround(() => handlers.PUT(request, context))).toBe(1);
  });

  it.each([
    ["forms", "POST"],
    ["forms", "GET"],
    ["module-diagnostics", "GET"],
    ["navigation-target", "GET"],
    ["dashboard-cards", "GET"],
    ["link-targets", "POST"],
    ["signet", "GET"],
    ["ready", "GET"],
  ] as const)("answers /%s from the Site on %s", async (segment, method) => {
    const response = await handlers[method](request, at(segment));
    expect(await response.text()).toBe(segment);
  });

  /*
   * A Form submit reaches Core through its own resolution, not through this door, so what this Site
   * cached to render with is untouched. The write that clears the cache is a write Core accepted here.
   */
  it("leaves the read cache alone for a locally answered write", async () => {
    expect(await loadsAround(() => handlers.POST(request, at("forms")))).toBe(1);
  });

  it("offers HEAD wherever it offers GET, as a route file of its own would have", async () => {
    expect((await handlers.HEAD(request, at("module-diagnostics"))).status).toBe(200);
  });

  it("refuses a verb a locally answered path has no answer for, and says which it has", async () => {
    const response = await handlers.PUT(request, at("forms"));
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, POST");
  });

  /*
   * One segment, matched exactly. An Asset under `/api/site/media/...` and anything below one of these
   * names belongs to Core, and a prefix match would have quietly taken both.
   */
  it.each([
    ["media", "7", "content"],
    ["forms", "anything"],
  ])("forwards %s to Core", async (...path) => {
    expect(await (await handlers.GET(request, at(...path))).text()).toBe("upstream");
  });
});

describe("the CMS imports", () => {
  it("waits for Core without the header timeout on the two routes that write trees", () => {
    const browser = (method: string) => ({ method, headers: new Headers() });
    const untimed = (method: string, ...path: string[]) => upstream.untimedRequest!(browser(method), path);

    expect(untimed("POST", "cms", "import")).toBe(true);
    expect(untimed("POST", "cms", "import", "publish")).toBe(true);
    expect(untimed("POST", "cms", "import", "settings")).toBe(false);
    expect(untimed("GET", "cms", "import")).toBe(false);
    expect(untimed("POST", "cms", "page", "publish")).toBe(false);
    expect(upstream.untimedRequest!(browser("POST"), undefined)).toBe(false);
    expect(isPhiUnboundedSiteRequest({ method: "POST" }, ["cms", "import"])).toBe(false);
  });
});

describe("isPhiUnboundedSiteRequest", () => {
  it("names a CDN upload part and no other route of the CDN", () => {
    const part = ["admin", "cdn", "uploads", "tok", "parts", "2"];
    expect(isPhiUnboundedSiteRequest({ method: "PUT" }, part)).toBe(true);
    expect(isPhiUnboundedSiteRequest({ method: "POST" }, part)).toBe(false);
    expect(isPhiUnboundedSiteRequest({ method: "PUT" }, ["admin", "cdn", "uploads", "tok", "complete"])).toBe(false);
    expect(isPhiUnboundedSiteRequest({ method: "PUT" }, ["media", "uploads", "tok", "parts", "2"])).toBe(false);
    expect(isPhiUnboundedSiteRequest({ method: "PUT" }, undefined)).toBe(false);
  });

  it("names a Media body sent whole through the Site, and not the routes around it", () => {
    expect(isPhiUnboundedSiteRequest({ method: "PUT" }, ["media", "uploads", "f4bf"])).toBe(true);
    expect(isPhiUnboundedSiteRequest({ method: "POST" }, ["media", "uploads", "f4bf"])).toBe(false);
    expect(isPhiUnboundedSiteRequest({ method: "PUT" }, ["media", "uploads", "init"])).toBe(false);
    expect(isPhiUnboundedSiteRequest({ method: "PUT" }, ["media", "uploads", "f4bf", "finalize"])).toBe(false);
    expect(isPhiUnboundedSiteRequest({ method: "PUT" }, ["media", "f4bf"])).toBe(false);
  });
});

describe("a member's token at the Site's door", () => {
  it("goes to Core without the cookie", async () => {
    await handlers.GET(tokenRequest("127.0.0.1"), at("cms", "export"));

    expect(upstream.headers?.get("x-phis-member-token")).toBe("phismt_t");
    expect(upstream.headers?.get("cookie")).toBeNull();
  });

  it("leaves the cookie where no token is carried", async () => {
    await handlers.GET(request, at("cms", "export"));

    expect(upstream.headers?.get("cookie")).toBe("phis_session=abc");
    expect(upstream.headers?.get("x-phis-member-token")).toBeNull();
  });

  it("never reaches Core from anywhere else", async () => {
    upstream.headers = null;
    const response = await handlers.POST(tokenRequest("203.0.113.7"), at("cms", "import"));

    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("member_token_not_local");
    expect(upstream.headers).toBeNull();
  });

  it.each(["forms", "module-diagnostics", "dashboard-cards", "page-references", "link-targets", "navigation-target", "signet", "ready"])(
    "does not open %s, which the Site answers itself",
    async (path) => {
      const response = await handlers.GET(tokenRequest("127.0.0.1"), at(path));

      expect(response.status).toBe(403);
      expect((await response.json()).code).toBe("member_token_route");
    },
  );

  it("has an import checked before it goes on", async () => {
    const response = await handlers.POST(tokenRequest("127.0.0.1"), at("cms", "import"));

    expect(response.status).toBe(422);
  });
});

/* The door with the real proxy behind it, so that its clock runs. Core answers after ten times `timeoutMs`. */
describe("the header timeout at the Site's door", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function answerOf(method: "GET" | "POST", path: string[], headers: Record<string, string>, leaves = false) {
    vi.doUnmock("../net/phi-next-proxy");
    vi.resetModules();
    const door = (await import("./site-proxy")).buildPhiSiteProxyHandlers({
      upstreamBaseUrl: "http://phis.test",
      timeoutMs: 1000,
      buildHeaders: () => new Headers(),
      loadAreaBridge: async () => null,
    });
    const signals: AbortSignal[] = [];
    vi.stubGlobal("fetch", (_url: unknown, init: RequestInit) => new Promise<Response>((resolve, reject) => {
      signals.push(init.signal!);
      init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
      setTimeout(() => resolve(new Response("ok")), 10_000);
    }));
    vi.useFakeTimers();
    const caller = new AbortController();
    const answer = door[method](
      new NextRequest(`http://site.test/api/site/${path.join("/")}`, { method, headers, signal: caller.signal }),
      at(...path),
    );
    await vi.advanceTimersByTimeAsync(500);
    if (leaves) caller.abort();
    await vi.advanceTimersByTimeAsync(10_000);
    return { status: (await answer).status, signals };
  }

  const token = (peer: string) => ({ "x-phis-member-token": "phismt_t", "x-phis-token": "site-key", "x-forwarded-for": peer });
  const command = ["addons", "shop", "stock", "commands", "rebuild"];

  it.each([["POST", command], ["GET", ["editor", "translations"]]] as const)(
    "does not cut a long %s with a member token, and does cut a browser's",
    async (method, path) => {
      expect((await answerOf(method, [...path], token("127.0.0.1"))).status).toBe(200);
      expect((await answerOf(method, [...path], {})).status).toBe(504);
    },
  );

  it("lets a token write go on when its caller leaves, and cancels a token read", async () => {
    const write = await answerOf("POST", command, token("127.0.0.1"), true);
    expect(write.status).toBe(200);
    expect(write.signals[0]!.aborted).toBe(false);

    const read = await answerOf("GET", ["editor", "translations"], token("127.0.0.1"), true);
    expect(read.status).toBe(504);
    expect(read.signals[0]!.aborted).toBe(true);
  });

  it("refuses a token from elsewhere before Core, as before", async () => {
    const refused = await answerOf("POST", command, token("203.0.113.7"));
    expect(refused.status).toBe(403);
    expect(refused.signals).toHaveLength(0);
  });
});
