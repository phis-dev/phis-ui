import "server-only";

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { readPhiServerApiCredentials } from "../helpers/phis-server-credentials";
import { jsonResponse } from "./route-handler-helpers";
import { readPhiSiteInstanceNumber } from "./site-instance";

/**
 * Whether this Site process takes requests: `GET /api/site/ready`, for a balancer that probes it (Apache's
 * `mod_proxy_hcheck`, Caddy's health checks) and for a rollout script that waits for an instance on its
 * new release (phis docs/CLI.md, "Several instances of a Site on one host").
 *
 * `200 { ready: true, instance, release }`, or `503` with `ready: false` while
 *
 * - the instance is drained: `phis-site drain` left the file `drain` in the runtime directory its unit
 *   gives it (`RuntimeDirectory=`, `$RUNTIME_DIRECTORY`). systemd removes that directory when the process
 *   stops, so a restart is ready by itself; or
 * - it cannot read its transport key, without which it reaches Core for nothing.
 *
 * It asks nobody: no call to Core, no Module, one file check per request. A Core that does not answer
 * would otherwise take every instance out at once, where each could still serve what it holds.
 *
 * `instance` is the number its unit runs it under (`PHIS_SITE_INSTANCE`, the template unit's `%i`), `null`
 * for a single unit; `release` is the release id from the `release.json` `phis-site update` put beside the
 * server it runs (`null` for a Site `phis-site` did not build, a development server among them).
 */
export type PhiSiteReadiness = {
  ready: boolean;
  instance: number | null;
  release: string | null;
};

export type PhiSiteReadinessSources = {
  env?: Record<string, string | undefined>;
  /** The directory the server runs in, where its `release.json` is. */
  directory?: string;
  /** Throws when the Site cannot read its transport key. */
  readCredentials?: () => unknown;
};

const RELEASE_KEY = Symbol.for("phis-ui.site-release");

/** What `release.json` says of the release this process runs. */
export type PhiSiteRelease = {
  releaseId: string;
  /** The `@phis/ui` the release was built with; `null` where the file does not state one. */
  uiVersion: string | null;
};

function readRelease(directory: string): PhiSiteRelease | null {
  const file = path.join(directory, "release.json");
  if (!existsSync(file)) return null;
  const record = JSON.parse(readFileSync(file, "utf8")) as { releaseId?: unknown; uiVersion?: unknown };
  if (typeof record.releaseId !== "string" || !record.releaseId) {
    throw new Error(`${file} names no releaseId.`);
  }
  return { releaseId: record.releaseId, uiVersion: typeof record.uiVersion === "string" && record.uiVersion ? record.uiVersion : null };
}

/** The release this process runs, read once: a release does not change under a running process. `null` for a Site `phis-site` did not build, a development server among them. */
export function readPhiSiteRelease(): PhiSiteRelease | null {
  const holder = globalThis as typeof globalThis & { [RELEASE_KEY]?: PhiSiteRelease | null };
  if (holder[RELEASE_KEY] === undefined) holder[RELEASE_KEY] = readRelease(process.cwd());
  return holder[RELEASE_KEY];
}

function credentialsReadable(read: () => unknown) {
  try {
    read();
    return true;
  } catch {
    return false;
  }
}

export function readPhiSiteReadiness(sources: PhiSiteReadinessSources = {}): PhiSiteReadiness {
  const env = sources.env ?? process.env;
  const directory = sources.directory ?? process.cwd();
  const release = (sources.directory === undefined ? readPhiSiteRelease() : readRelease(directory))?.releaseId ?? null;
  const runtimeDirectory = env.RUNTIME_DIRECTORY?.trim();
  const drained = runtimeDirectory ? existsSync(path.join(runtimeDirectory, "drain")) : false;
  const ready = !drained && credentialsReadable(sources.readCredentials ?? readPhiServerApiCredentials);
  return { ready, instance: readPhiSiteInstanceNumber(env.PHIS_SITE_INSTANCE?.trim()), release };
}

export function buildPhiSiteReadyRouteHandler() {
  return async function GET() {
    const readiness = readPhiSiteReadiness();
    return jsonResponse(readiness, readiness.ready ? 200 : 503);
  };
}
