import "server-only";

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * The identity of the Site's build: the token Next writes to `BUILD_ID` in its output directory on every
 * `next build`. It is the one thing that says "different code is running" without anyone keeping a number
 * (SEARCH.md, "When the index is written"), and the one a page of one release and an instance of another
 * compare (NEXT_INTEGRATION.md, "Versions side by side").
 *
 * Next has no public runtime API for it, and phis-ui names no output directory anywhere else, so this
 * assumes the default: `.next` under the working directory -- the Site's root while `next build` renders
 * its static pages (Next writes `BUILD_ID` before it renders any), and the directory of its release while
 * a Site's service runs it. It deliberately does not read the Core's `release.json`: that file is written
 * after the build, beside its output, and exists only for Sites the phis CLI built.
 *
 * Read once per process. A production build that has no such file -- a Site that sets `distDir`, an
 * output that lost it -- fails here: a page rendered at build time would otherwise carry another id than
 * the process serving it, and every Server Action it calls would be told it is out of date. Outside a
 * production build (`next dev`, tests) there is no build to name; the process makes its own id once, so a
 * development start indexes anew and a tab left open across a restart is loaded again once.
 */
export type PhiSiteBuildIdOptions = {
  /** The Next output directory; defaults to `.next` under the working directory. */
  directory?: string;
  /** Reads the file's text; defaults to `node:fs`. Throws as `readFileSync` does. */
  readFile?: (filePath: string) => string;
  /** Whether this is a production build; defaults to `NODE_ENV === "production"`. */
  production?: boolean;
};

export function readPhiSiteBuildId(options: PhiSiteBuildIdOptions = {}): string {
  if (!(options.production ?? process.env.NODE_ENV === "production")) return `process-${randomUUID()}`;
  const directory = options.directory ?? path.join(process.cwd(), ".next");
  const readFile = options.readFile ?? ((filePath: string) => readFileSync(filePath, "utf8"));
  const filePath = path.join(directory, "BUILD_ID");
  const id = readFile(filePath).trim();
  if (!id) throw new Error(`${filePath} names no build.`);
  return id;
}

const BUILD_ID_KEY = Symbol.for("phis-ui.site-build-id");

/** The build id of this process, read on first use and kept (also across duplicate module instances). */
export function getPhiSiteBuildId(): string {
  const holder = globalThis as typeof globalThis & { [BUILD_ID_KEY]?: string };
  holder[BUILD_ID_KEY] ??= readPhiSiteBuildId();
  return holder[BUILD_ID_KEY];
}

/**
 * Whether a Server Action's request came from a page of another build than the one answering it.
 *
 * The page names its build in the request it hands the Action (`build`), because the answer is rendered:
 * it carries Client references into this build's chunks, and Next hands an Action's result to the page
 * whatever build answered (NEXT_INTEGRATION.md, "Versions side by side"). Such a request is answered with
 * `PhiDeploymentSkew` and nothing rendered. A request that is no object names no build and is left to the
 * Action's own reading, which refuses it.
 */
export function isPhiRequestOfAnotherBuild(request: unknown): boolean {
  if (typeof request !== "object" || request === null) return false;
  return (request as { build?: unknown }).build !== getPhiSiteBuildId();
}
