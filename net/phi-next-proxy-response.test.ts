import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";

import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildPhiProxyResponseHeaders, PhiNextProxy } from "./phi-next-proxy";

function upstreamHeaders() {
  const headers = new Headers({
    "content-type": "application/json",
    "content-encoding": "gzip",
    "content-length": "31",
    "transfer-encoding": "chunked",
    connection: "keep-alive",
    "cache-control": "no-store",
  });
  headers.append("set-cookie", "a=1; Path=/");
  headers.append("set-cookie", "b=2; Path=/");
  return headers;
}

/*
 * `fetch` decodes what the Server compressed. A proxy that passes the Server's `content-encoding` on
 * makes the browser decode plain bytes again and fail with ERR_CONTENT_DECODING_FAILED.
 */
describe("the headers a proxy door answers with", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the length of a body that carried no encoding", () => {
    const headers = buildPhiProxyResponseHeaders(new Headers({ "content-length": "20971520" }));

    expect(headers.get("content-length")).toBe("20971520");
  });

  it("drops the encoding and length of a body fetch already decoded", () => {
    const headers = buildPhiProxyResponseHeaders(upstreamHeaders());

    expect(headers.get("content-encoding")).toBeNull();
    expect(headers.get("content-length")).toBeNull();
    expect(headers.get("transfer-encoding")).toBeNull();
    expect(headers.get("connection")).toBeNull();
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("cache-control")).toBe("no-store");
    expect(headers.getSetCookie()).toEqual(["a=1; Path=/", "b=2; Path=/"]);
  });

  it("answers a GET without the upstream encoding", async () => {
    const fetchMock = vi.fn(async () => new Response('{"ok":true}', { headers: upstreamHeaders() }));
    vi.stubGlobal("fetch", fetchMock);
    const proxy = PhiNextProxy({
      upstreamBaseUrl: "http://core.test",
      upstreamPrefix: "/api/site",
      timeoutMs: 1000,
      logLabel: "test",
      missingBaseUrlMessage: "missing",
      buildHeaders: () => new Headers(),
    });

    const response = await proxy.GET(new NextRequest("https://site.test/api/site/x"), {
      params: Promise.resolve({ path: ["x"] }),
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("content-length")).toBeNull();
    expect(await response.json()).toEqual({ ok: true });
  });

  it("answers a POST through fetch as well, with the body streamed on and the encoding dropped", async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit) =>
      new Response('{"ok":true}', { status: 201, headers: upstreamHeaders() }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const proxy = PhiNextProxy({
      upstreamBaseUrl: "http://core.test",
      upstreamPrefix: "/api/v1/addons",
      timeoutMs: 1000,
      logLabel: "test",
      missingBaseUrlMessage: "missing",
      buildHeaders: () => new Headers(),
    });

    const response = await proxy.POST(
      new NextRequest("https://site.test/api/addons/x", { method: "POST", body: '{"a":1}' }),
      { params: Promise.resolve({ path: ["x"] }) },
    );

    const init = fetchMock.mock.calls[0]?.[1] as (RequestInit & { duplex?: string }) | undefined;
    expect(init?.method).toBe("POST");
    expect(init?.duplex).toBe("half");
    expect(init?.body).toBeTruthy();
    expect(response.status).toBe(201);
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("content-length")).toBeNull();
    expect(response.headers.getSetCookie()).toEqual(["a=1; Path=/", "b=2; Path=/"]);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("keeps what describes the bytes themselves: range, validators, vary", () => {
    const upstream = new Headers({
      "content-type": "image/png",
      "content-range": "bytes 0-99/1000",
      "accept-ranges": "bytes",
      etag: '"abc"',
      vary: "Accept-Encoding",
    });
    const headers = buildPhiProxyResponseHeaders(upstream);

    expect(headers.get("content-range")).toBe("bytes 0-99/1000");
    expect(headers.get("accept-ranges")).toBe("bytes");
    expect(headers.get("etag")).toBe('"abc"');
    expect(headers.get("vary")).toBe("Accept-Encoding");
  });
});

describe("how long a proxy door waits", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function proxyWith(unbounded: boolean, fetchMock: ReturnType<typeof vi.fn>) {
    vi.stubGlobal("fetch", fetchMock);
    return PhiNextProxy({
      upstreamBaseUrl: "http://core.test",
      upstreamPrefix: "/api/site",
      timeoutMs: 1000,
      logLabel: "test",
      missingBaseUrlMessage: "missing",
      buildHeaders: () => new Headers(),
      unboundedRequest: () => unbounded,
    });
  }

  it("bounds a request by the browser alone where the door says so, and by its timeout otherwise", async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(null, { status: 204 }));
    const request = new NextRequest("https://site.test/api/site/x", { method: "PUT", body: "part" });
    await proxyWith(true, fetchMock).PUT(request, { params: Promise.resolve({ path: ["x"] }) });
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(request.signal);

    const bounded = new NextRequest("https://site.test/api/site/x", { method: "PUT", body: "part" });
    await proxyWith(false, fetchMock).PUT(bounded, { params: Promise.resolve({ path: ["x"] }) });
    expect(fetchMock.mock.calls[1]?.[1]?.signal).not.toBe(bounded.signal);
  });
});

describe("a browser that goes away", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("cancels a read upstream but not a write Core may already be committing", async () => {
    const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const proxy = PhiNextProxy({
      upstreamBaseUrl: "http://core.test",
      upstreamPrefix: "/api/site",
      timeoutMs: 1000,
      logLabel: "test",
      missingBaseUrlMessage: "missing",
      buildHeaders: () => new Headers(),
    });
    const browser = new AbortController();
    const context = { params: Promise.resolve({ path: ["x"] }) };
    await proxy.GET(new NextRequest("https://site.test/api/site/x", { signal: browser.signal }), context);
    await proxy.POST(new NextRequest("https://site.test/api/site/x", { method: "POST", signal: browser.signal }), context);
    browser.abort();

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(fetchMock.mock.calls[1]?.[1]?.signal?.aborted).toBe(false);
  });
});

/* Against a real socket and Node's own `fetch`: what a signal aborts and what gets decoded is theirs. */
describe("a proxy door in front of a real upstream", () => {
  let server: Server | null = null;

  afterEach(async () => {
    server?.closeAllConnections();
    await new Promise((resolve) => (server ? server.close(resolve) : resolve(null)));
    server = null;
  });

  async function get(listener: RequestListener, init: { signal?: AbortSignal } = {}) {
    server = createServer(listener);
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const proxy = PhiNextProxy({
      upstreamBaseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      upstreamPrefix: "/api/site",
      timeoutMs: 200,
      logLabel: "test",
      missingBaseUrlMessage: "missing",
      buildHeaders: () => new Headers(),
    });
    return proxy.GET(new NextRequest("https://site.test/api/site/x", init), {
      params: Promise.resolve({ path: ["x"] }),
    });
  }

  it("streams a body that takes longer than the timeout, with its length", async () => {
    const response = await get((_request, reply) => {
      reply.writeHead(200, { "content-length": "8" });
      reply.write("part");
      setTimeout(() => reply.end("rest"), 500);
    });

    expect(response.headers.get("content-length")).toBe("8");
    expect(await response.text()).toBe("partrest");
  });

  it("gives up on an upstream that sends no headers in time", async () => {
    const response = await get(() => undefined);

    expect(response.status).toBe(504);
  });

  it("cancels the upstream body when the browser goes away", async () => {
    const browser = new AbortController();
    const response = await get((_request, reply) => {
      reply.writeHead(200);
      reply.write("part");
    }, { signal: browser.signal });

    const body = response.text();
    browser.abort();
    await expect(body).rejects.toThrow();
  });

  it("answers decoded bytes without the encoded length", async () => {
    const encoded = gzipSync("x".repeat(1000));
    const response = await get((_request, reply) => {
      reply.writeHead(200, { "content-encoding": "gzip", "content-length": String(encoded.length) });
      reply.end(encoded);
    });

    expect(response.headers.get("content-length")).toBeNull();
    expect(await response.text()).toBe("x".repeat(1000));
  });
});
