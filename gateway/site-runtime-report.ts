import "server-only";

import { fetchPhiSiteApi } from "./site-api-request";
import { readPhiSiteInstanceId } from "./site-instance";

/**
 * This process reporting its memory to Core (`POST /api/v1/site/runtime-metrics`), for the Admin Dashboard's
 * runtime card (`site-runtime.ts` reads what Core kept).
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

type PhiSiteRuntimeCredentials = { apiBaseUrl: string; internalToken: string; siteKey: string };

async function reportPhiSiteRuntime(credentials: PhiSiteRuntimeCredentials) {
  try {
    await fetchPhiSiteApi({
      context: "reportPhiSiteRuntime",
      ...credentials,
      path: "/api/v1/site/runtime-metrics",
      method: "POST",
      body: { instanceId: readPhiSiteInstanceId(), rssBytes: process.memoryUsage.rss() },
      failure: "Runtime report failed",
      userAgent: USER_AGENT,
    });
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
  holder[REPORT_KEY] = setInterval(() => void reportPhiSiteRuntime(credentials), PHI_SITE_RUNTIME_REPORT_INTERVAL_MS);
  holder[REPORT_KEY].unref();
  void reportPhiSiteRuntime(credentials);
}

