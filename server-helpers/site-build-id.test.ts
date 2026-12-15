import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getPhiSiteBuildId, isPhiRequestOfAnotherBuild, readPhiSiteBuildId } from "./site-build-id";

const missing = () => {
  throw Object.assign(new Error("no such file"), { code: "ENOENT" });
};

describe("readPhiSiteBuildId", () => {
  it("returns the trimmed content of BUILD_ID in the given directory of a production build", () => {
    const readFile = vi.fn(() => "OQF9YHNQF81YLqk-X3mB9\n");
    expect(readPhiSiteBuildId({ directory: "/site/.next", readFile, production: true })).toBe("OQF9YHNQF81YLqk-X3mB9");
    expect(readFile).toHaveBeenCalledWith(path.join("/site/.next", "BUILD_ID"));
  });

  // A page rendered at build time would otherwise name another build than the process serving it.
  it("fails a production build without the file, or with an empty one", () => {
    expect(() => readPhiSiteBuildId({ directory: "/none", readFile: missing, production: true })).toThrow("no such file");
    expect(() => readPhiSiteBuildId({ directory: "/site/.next", readFile: () => " \n", production: true }))
      .toThrow("names no build");
  });

  it("makes its own id outside a production build, without reading anything", () => {
    const readFile = vi.fn(() => "OQF9YHNQF81YLqk-X3mB9\n");
    const id = readPhiSiteBuildId({ directory: "/site/.next", readFile, production: false });
    expect(id).toMatch(/^process-/);
    expect(readPhiSiteBuildId({ directory: "/site/.next", readFile, production: false })).not.toBe(id);
    expect(readFile).not.toHaveBeenCalled();
  });
});

describe("getPhiSiteBuildId", () => {
  it("is stable within the process", () => {
    expect(getPhiSiteBuildId()).toBe(getPhiSiteBuildId());
  });
});

describe("isPhiRequestOfAnotherBuild", () => {
  afterEach(() => vi.restoreAllMocks());

  it("passes a request that names this process's build", () => {
    expect(isPhiRequestOfAnotherBuild({ code: 404, build: getPhiSiteBuildId() })).toBe(false);
  });

  it("stops a request that names another build, or none", () => {
    expect(isPhiRequestOfAnotherBuild({ code: 404, build: "another" })).toBe(true);
    expect(isPhiRequestOfAnotherBuild({ code: 404 })).toBe(true);
    expect(isPhiRequestOfAnotherBuild({ code: 404, build: null })).toBe(true);
  });

  it("leaves what is no request to the Action's own reading", () => {
    expect(isPhiRequestOfAnotherBuild(404)).toBe(false);
    expect(isPhiRequestOfAnotherBuild(null)).toBe(false);
  });
});
