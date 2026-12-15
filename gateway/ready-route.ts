import "server-only";

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { readPhiServerApiCredentials } from "../helpers/phis-server-credentials";
import { jsonResponse } from "./route-handler-helpers";

/**
 * Whether this Site process takes requests: `GET /api/site/ready`, for a balancer that probes it (Apache's
 * `mod_proxy_hcheck`, Caddy's health checks) and for a rollout script that waits for an instance on its
 * new release (phis docs/CLI.md, "Several instances of a Site on one host").
 *
 * `200 { ready: true, instance, release }`, or `503` with `ready: false` while
 *
 * - the instance is drained: `phis site drain` left the file `drain` in the runtime directory its unit
 *   gives it (`RuntimeDirectory=`, `$RUNTIME_DIRECTORY`). systemd removes that directory when the process
 *   stops, so a restart is ready by itself; or
 * - it cannot read its transport key, without which it reaches Core for nothing.
 *
 * It asks nobody: no call to Core, no Module, one file check per request. A Core that does not answer
 * would otherwise take every instance out at once, where each could still serve what it holds.
 *
 * `instance` is the number its unit runs it under (`PHIS_SITE_INSTANCE`, the template unit's `%i`), `null`
 * for a single unit; `release` is the release id from the `release.json` `phis update` put beside the
 * server it runs (`null` for a Site the phis CLI did not build, a development server among them).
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

/** The release this process runs, read once: a release does not change under a running process. */
function readRelease(directory: string): string | null {
  const file = path.join(directory, "release.json");
  if (!existsSync(file)) return null;
  const releaseId = (JSON.parse(readFileSync(file, "utf8")) as { releaseId?: unknown }).releaseId;
  if (typeof releaseId !== "string" || !releaseId) {
    throw new Error(`${file} names no releaseId.`);
  }
  return releaseId;
}

function readInstance(value: string | undefined): number | null {
  if (value === undefined || value === "") return null;
  const instance = Number(value);
  if (!Number.isInteger(instance) || instance < 1 || String(instance) !== value) {
    throw new Error(`PHIS_SITE_INSTANCE must be the instance number its unit runs it under, not "${value}".`);
  }
  return instance;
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
  let release: string | null;
  if (sources.directory === undefined) {
    const holder = globalThis as typeof globalThis & { [RELEASE_KEY]?: string | null };
    if (holder[RELEASE_KEY] === undefined) holder[RELEASE_KEY] = readRelease(directory);
    release = holder[RELEASE_KEY];
  } else {
    release = readRelease(directory);
  }
  const runtimeDirectory = env.RUNTIME_DIRECTORY?.trim();
  const drained = runtimeDirectory ? existsSync(path.join(runtimeDirectory, "drain")) : false;
  const ready = !drained && credentialsReadable(sources.readCredentials ?? readPhiServerApiCredentials);
  return { ready, instance: readInstance(env.PHIS_SITE_INSTANCE?.trim()), release };
}

export function buildPhiSiteReadyRouteHandler() {
  return async function GET() {
    const readiness = readPhiSiteReadiness();
    return jsonResponse(readiness, readiness.ready ? 200 : 503);
  };
}
