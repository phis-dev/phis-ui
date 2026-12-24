// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiLink } from "./phi-link";

vi.mock("../root/phi-config-provider", () => ({ usePhiConfig: () => ({ token: {} }) }));

afterEach(cleanup);

describe("a new tab", () => {
  it("is opened for a route of the Site only by an anchor, which the caller asks for", () => {
    const view = render(<PhiLink href="/editor/x" external newTab>Words</PhiLink>);
    const anchor = view.container.querySelector("a")!;
    expect(anchor.getAttribute("target")).toBe("_blank");
    expect(anchor.getAttribute("rel")).toBe("noreferrer noopener");
  });
});
