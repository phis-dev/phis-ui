import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({ api: vi.fn(), cgroup: new Map<string, string>() }));
vi.mock("./site-api-request", () => ({ fetchPhiSiteApi: mocks.api }));
/* The process's cgroup files are the test's; every other file is the real one. */
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...real,
    readFile: async (file: string, encoding: "utf8") => {
      if (!file.startsWith("/proc/") && !file.startsWith("/sys/")) return real.readFile(file, encoding);
      const content = mocks.cgroup.get(file);
      if (content === undefined) throw Object.assign(new Error("no such file"), { code: "ENOENT" });
      return content;
    },
  };
});

import { ensurePhiSiteRuntimeReport } from "./site-runtime-report";

const REPORT_KEY = Symbol.for("phis-ui.site-runtime-report");
const CREDENTIALS = { apiBaseUrl: "https://core.test", internalToken: "token", siteKey: "site" };
const holder = globalThis as Record<symbol, unknown>;
const timers: NodeJS.Timeout[] = [];
let directory = "";
let file = "";

/** Starts the report as one process of the Site would: a guard of its own, under its instance number. */
function start(instance?: string) {
  delete holder[REPORT_KEY];
  vi.stubEnv("PHIS_SITE_INSTANCE", instance ?? "");
  ensurePhiSiteRuntimeReport(CREDENTIALS);
  timers.push(holder[REPORT_KEY] as NodeJS.Timeout);
}

const bodies = () => mocks.api.mock.calls.map(([input]) => (input as { body: Record<string, unknown> }).body);
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
/** Waits for the reports up to the `count`th, then for what follows the answer. */
async function reported(count: number) {
  await vi.waitFor(() => expect(mocks.api).toHaveBeenCalledTimes(count));
  await settle();
}
async function next() {
  const count = mocks.api.mock.calls.length + 1;
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  await reported(count);
}
const line = (unit: string, minute = 0) => `2026-12-24T19:${String(minute).padStart(2, "0")}:00Z ${unit} web-1`;
const kill = (unit: string, minute = 0) => ({ unit, host: "web-1", at: `2026-12-24T19:${String(minute).padStart(2, "0")}:00Z` });

describe("the Site's runtime report", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    directory = mkdtempSync(path.join(tmpdir(), "phis-runtime-report-"));
    file = path.join(directory, "memory-kills");
    mocks.api.mockReset();
    mocks.api.mockResolvedValue({ ok: true });
    mocks.cgroup.clear();
    vi.stubEnv("PHIS_SITE_MEMORY_KILLS_FILE", file);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await settle();
    for (const timer of timers.splice(0)) clearInterval(timer);
    delete holder[REPORT_KEY];
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rmSync(directory, { recursive: true, force: true });
  });

  it("sends the recorded kills once and removes the file when Core has answered", async () => {
    writeFileSync(file, `${line("single")}\n${line("build", 1)}\n`);
    start();
    await reported(1);
    expect(bodies()[0]).toMatchObject({ instanceId: "single", memoryKills: [kill("single"), kill("build", 1)] });
    expect(readdirSync(directory)).toEqual([]);
    await next();
    expect(bodies()[1]).not.toHaveProperty("memoryKills");
  });

  it("keeps the file while Core is down and sends the leftover before what came since", async () => {
    writeFileSync(file, `${line("1")}\n`);
    mocks.api.mockRejectedValueOnce(new Error("Core is down"));
    start("1");
    await reported(1);
    expect(readdirSync(directory)).toEqual(["memory-kills.sending-1"]);
    writeFileSync(file, `${line("1", 5)}\n`);
    await next();
    expect(bodies()[1]!.memoryKills).toEqual([kill("1")]);
    await next();
    expect(bodies()[2]!.memoryKills).toEqual([kill("1", 5)]);
    expect(readdirSync(directory)).toEqual([]);
  });

  it("sends a leftover of a process that ended", async () => {
    writeFileSync(`${file}.sending-2`, `${line("2")}\n`);
    start("2");
    await reported(1);
    expect(bodies()[0]!.memoryKills).toEqual([kill("2")]);
    expect(readdirSync(directory)).toEqual([]);
  });

  it("sends the lines once where two instances report", async () => {
    writeFileSync(file, `${line("1")}\n`);
    start("1");
    start("2");
    await reported(2);
    expect(bodies()).toHaveLength(2);
    expect(bodies().filter((body) => body.memoryKills)).toHaveLength(1);
  });

  it("sends at most 50 a report and keeps the rest, and drops a line that records no kill", async () => {
    writeFileSync(file, `junk\n${Array.from({ length: 52 }, (_, index) => line("build", index)).join("\n")}\n`);
    start();
    await reported(1);
    expect(bodies()[0]!.memoryKills).toHaveLength(50);
    await next();
    expect(bodies()[1]!.memoryKills).toEqual([kill("build", 50), kill("build", 51)]);
    expect(readdirSync(directory)).toEqual([]);
  });

  it("reads nothing without the variable", async () => {
    writeFileSync(file, `${line("single")}\n`);
    vi.stubEnv("PHIS_SITE_MEMORY_KILLS_FILE", "");
    start();
    await reported(1);
    expect(bodies()[0]).not.toHaveProperty("memoryKills");
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8")).toBe(`${line("single")}\n`);
  });

  it("warns once where the soft limit was reached since the last report, and not without cgroup files", async () => {
    const events = "/sys/fs/cgroup/system.slice/a.service/memory.events";
    mocks.cgroup.set("/proc/self/cgroup", "0::/system.slice/a.service\n");
    mocks.cgroup.set(events, "low 0\nhigh 0\nmax 0\n");
    start();
    await reported(1);
    mocks.cgroup.set(events, "low 0\nhigh 7\nmax 0\n");
    await next();
    await next();
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(vi.mocked(console.warn).mock.calls[0]![0]).toContain("MemoryHigh) 7 time(s)");
    mocks.cgroup.clear();
    await next();
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(mocks.api).toHaveBeenCalledTimes(4);
  });

  const cgroup = "/sys/fs/cgroup/system.slice/a.service";
  const MB = 1024 * 1024;
  /** The unit's cgroup with this much in use of its limit, in MB; `max` is no limit. */
  function memory(used: number, limit: number | "max" = 1000) {
    mocks.cgroup.set("/proc/self/cgroup", "0::/system.slice/a.service\n");
    mocks.cgroup.set(`${cgroup}/memory.current`, `${used * MB}\n`);
    mocks.cgroup.set(`${cgroup}/memory.max`, `${limit === "max" ? limit : limit * MB}\n`);
  }
  async function at(used: number) {
    memory(used);
    await next();
  }

  it("warns when memory use reaches 90 % of the limit, and again only after it was below", async () => {
    memory(899);
    start();
    await reported(1);
    expect(console.warn).not.toHaveBeenCalled();
    await at(900);
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(vi.mocked(console.warn).mock.calls[0]![0]).toBe(
      "[phi-runtime] This unit uses 900 MB of its memory limit of 1000 MB; the process is ended at the limit.",
    );
    await at(920);
    await at(960);
    expect(console.warn).toHaveBeenCalledTimes(1);
    await at(500);
    expect(console.warn).toHaveBeenCalledTimes(1);
    await at(950);
    expect(console.warn).toHaveBeenCalledTimes(2);
  });

  it("does not count file cache the kernel can free", async () => {
    memory(950);
    mocks.cgroup.set(`${cgroup}/memory.stat`, `anon 1\nactive_file ${10 * MB}\ninactive_file ${100 * MB}\n`);
    start();
    await reported(1);
    expect(console.warn).not.toHaveBeenCalled();
    memory(1010);
    await next();
    expect(vi.mocked(console.warn).mock.calls[0]![0]).toContain("uses 910 MB of its memory limit of 1000 MB");
  });

  it("warns of nothing without a limit, and without cgroup files", async () => {
    memory(5000, "max");
    start();
    await reported(1);
    mocks.cgroup.clear();
    await next();
    expect(console.warn).not.toHaveBeenCalled();
  });
});
