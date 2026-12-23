import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getCurrentCmsPageDraft } from "./site-page";

const options = {
  apiBaseUrl: "http://phis.test",
  internalToken: "token",
  siteKey: "site",
  area: "public",
  path: "/about",
};

const answer = (body: unknown, status = 200) =>
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status })));

afterEach(() => vi.unstubAllGlobals());

describe("getCurrentCmsPageDraft", () => {
  it("answers null where the Page has no draft", async () => {
    answer({ revisionId: null });

    expect(await getCurrentCmsPageDraft(options)).toBeNull();
  });

  it("answers the draft", async () => {
    const draft = { revisionId: 5, page: { page: { path: "/about" } } };
    answer(draft);

    expect(await getCurrentCmsPageDraft(options)).toEqual(draft);
  });

  it("refuses a 404, which does not say there is no draft", async () => {
    answer({ error: "Not found." }, 404);

    await expect(getCurrentCmsPageDraft(options)).rejects.toThrow("Failed to fetch current CMS page draft (404).");
  });
});
