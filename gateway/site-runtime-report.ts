import "server-only";

import { readFile, rename, rm, writeFile } from "node:fs/promises";

import { fetchPhiSiteApi } from "./site-api-request";
import { readPhiSiteInstanceId } from "./site-instance";

/**
 * This process reporting its memory to Core (`POST /api/v1/site/runtime-metrics`), for the Admin Dashboard's
 * runtime card (`site-runtime.ts` reads what Core kept).
 *
 * The same report carries the kills for lack of memory the Site's units recorded in the file
 * `PHIS_SITE_MEMORY_KILLS_FILE` names, one line `<UTC time> <unit> <host>` each. The process renames that file
 * to a name of its own instance, sends it, and removes it once Core has answered; a file left over goes first.
 * Without the variable nothing is read. Beside it the process reads its own cgroup: it warns once when the
 * memory in use, not counting file cache the kernel can free (`memory.current` less `inactive_file` of
 * `memory.stat`), reaches `MEMORY_WARN_SHARE` of the limit (`memory.max`), and again only after
 * a report found it below; and where the count of being held at the soft limit (`high` of `memory.events`) grew.
 * Without a limit or without cgroup files, nothing.
 *
 * The report starts with the process's first request (`loadPhiSiteRequestContext`), because that is when the
 * Site's key is known, and once: a guard on `globalThis` holds across the duplicate module instances Next bundles. The timer is
 * unreferenced, so it never holds the process open, and a report that fails is logged and tried again at
 * the next boundary -- nothing a visitor waits for depends on it.
 */

/** How often a process reports. Core stamps each report with its own five-minute boundary. */
const PHI_SITE_RUNTIME_REPORT_INTERVAL_MS = 5 * 60_000;

const REPORT_KEY = Symbol.for("phis-ui.site-runtime-report");
const USER_AGENT = "phis-ui-runtime/1.0";
/** As many kills as Core takes in one report. */
const MEMORY_KILLS_MAX = 50;
/** The share of the unit's memory limit from which the journal is warned, ahead of the kill at the limit. */
const MEMORY_WARN_SHARE = 0.9;
const MEMORY_KILL_LINE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z) (single|build|[1-9]\d{0,3}) ([A-Za-z0-9._-]{1,253})$/u;

type PhiSiteRuntimeCredentials = { apiBaseUrl: string; internalToken: string; siteKey: string };

type PhiSiteMemoryKill = { unit: string; host: string; at: string };

function isMissing(error: unknown) {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function readIfPresent(file: string) {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/**
 * The next kills to send: of this instance's claimed file, else of the file the units append to, renamed so
 * that no other instance sends it too. `done` removes what was sent and keeps what did not fit.
 */
async function claimPhiSiteMemoryKills(instanceId: string) {
  const file = process.env.PHIS_SITE_MEMORY_KILLS_FILE;
  if (!file) return null;
  const claimed = `${file}.sending-${instanceId}`;
  let text = await readIfPresent(claimed);
  if (text === null) {
    try {
      await rename(file, claimed);
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
    text = await readFile(claimed, "utf8");
  }
  const kills: PhiSiteMemoryKill[] = [];
  const lines: string[] = [];
  for (const line of text.split("\n").filter(Boolean)) {
    const [, at, unit, host] = MEMORY_KILL_LINE.exec(line) ?? [];
    if (!at || !unit || !host || Number.isNaN(Date.parse(at))) {
      console.warn(`[phi-runtime] Dropped a line of ${claimed} that records no kill: ${JSON.stringify(line)}`);
      continue;
    }
    kills.push({ unit, host, at });
    lines.push(line);
  }
  return {
    kills: kills.slice(0, MEMORY_KILLS_MAX),
    async done() {
      const rest = lines.slice(MEMORY_KILLS_MAX);
      if (rest.length === 0) {
        await rm(claimed, { force: true });
        return;
      }
      await writeFile(`${claimed}.tmp`, `${rest.join("\n")}\n`);
      await rename(`${claimed}.tmp`, claimed);
    },
  };
}

/** A file of this process's own cgroup (v2); null where there is none. */
async function readPhiSiteCgroupFile(name: "memory.current" | "memory.events" | "memory.max" | "memory.stat") {
  try {
    const cgroup = /^0::(\/.*)$/mu.exec(await readFile("/proc/self/cgroup", "utf8"))?.[1];
    return cgroup ? await readFile(`/sys/fs/cgroup${cgroup}/${name}`, "utf8") : null;
  } catch {
    return null;
  }
}

/** How often this process's cgroup was held at `MemoryHigh`. */
async function readPhiSiteMemoryHighCount() {
  const high = /^high (\d+)$/mu.exec(await readPhiSiteCgroupFile("memory.events") ?? "")?.[1];
  return high === undefined ? null : Number(high);
}

/**
 * The unit's memory in use, not counting file cache the kernel can free, and its limit, in bytes; null without a
 * limit (`max`) or without the files.
 */
async function readPhiSiteMemoryUse() {
  const [current, max, stat] = await Promise.all([
    readPhiSiteCgroupFile("memory.current"), readPhiSiteCgroupFile("memory.max"), readPhiSiteCgroupFile("memory.stat"),
  ]);
  if (!/^\d+\n?$/u.test(current ?? "") || !/^\d+\n?$/u.test(max ?? "")) return null;
  const reclaimable = Number(/^inactive_file (\d+)$/mu.exec(stat ?? "")?.[1] ?? 0);
  return { used: Math.max(0, Number(current) - reclaimable), limit: Number(max) };
}

async function reportPhiSiteRuntime(credentials: PhiSiteRuntimeCredentials) {
  const instanceId = readPhiSiteInstanceId();
  let memoryKills: Awaited<ReturnType<typeof claimPhiSiteMemoryKills>> = null;
  try {
    memoryKills = await claimPhiSiteMemoryKills(instanceId);
  } catch (error) {
    console.warn("[phi-runtime] The record of kills for lack of memory could not be read.", error);
  }
  try {
    await fetchPhiSiteApi({
      context: "reportPhiSiteRuntime",
      ...credentials,
      path: "/api/v1/site/runtime-metrics",
      method: "POST",
      body: {
        instanceId,
        rssBytes: process.memoryUsage.rss(),
        ...(memoryKills?.kills.length ? { memoryKills: memoryKills.kills } : {}),
      },
      failure: "Runtime report failed",
      userAgent: USER_AGENT,
    });
    await memoryKills?.done();
  } catch (error) {
    console.warn("[phi-runtime] This process could not report its memory to Core.", error);
  }
}

/**
 * Starts this process's memory report, once. Not while `next build` renders pages: those workers are not
 * the Site that serves.
 */
export function ensurePhiSiteRuntimeReport(credentials: PhiSiteRuntimeCredentials) {
  const holder = globalThis as typeof globalThis & { [REPORT_KEY]?: NodeJS.Timeout };
  if (holder[REPORT_KEY] || process.env.NEXT_PHASE === "phase-production-build") {
    return;
  }
  let high = 0;
  let nearLimit = false;
  let reporting = false;
  const report = async () => {
    // One at a time: a slow report must not send the same kills again beside itself.
    if (reporting) return;
    reporting = true;
    try {
      const memory = await readPhiSiteMemoryUse();
      if (memory) {
        const near = memory.used >= memory.limit * MEMORY_WARN_SHARE;
        if (near && !nearLimit) {
          const megabytes = (bytes: number) => Math.round(bytes / (1024 * 1024));
          console.warn(`[phi-runtime] This unit uses ${megabytes(memory.used)} MB of its memory limit of ${megabytes(memory.limit)} MB; the process is ended at the limit.`);
        }
        nearLimit = near;
      }
      const count = await readPhiSiteMemoryHighCount();
      if (count !== null && count > high) {
        console.warn(`[phi-runtime] This process's memory was held at its soft limit (MemoryHigh) ${count - high} time(s) since the last report: it runs slowed, near the hard limit.`);
        high = count;
      }
      await reportPhiSiteRuntime(credentials);
    } finally {
      reporting = false;
    }
  };
  holder[REPORT_KEY] = setInterval(() => void report(), PHI_SITE_RUNTIME_REPORT_INTERVAL_MS);
  holder[REPORT_KEY].unref();
  void report();
}

