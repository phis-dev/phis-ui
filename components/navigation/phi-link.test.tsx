// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiLink } from "./phi-link";

vi.mock("../root/phi-config-provider", () => ({ usePhiConfig: () => ({ token: {} }) }));

afterEach(cleanup);

function anchorOf(element: ReactElement) {
  return render(element).container.querySelector("a")!;
}

describe("a new tab", () => {
  it("is opened for a route of the Site", () => {
    const anchor = anchorOf(<PhiLink href="/editor/x" newTab>Words</PhiLink>);
    expect(anchor.getAttribute("target")).toBe("_blank");
    expect(anchor.getAttribute("rel")).toBe("noreferrer noopener");
  });

  it("is not opened for a route of the Site that asks for none", () => {
    const anchor = anchorOf(<PhiLink href="/editor/x">Words</PhiLink>);
    expect(anchor.hasAttribute("target")).toBe(false);
    expect(anchor.hasAttribute("rel")).toBe(false);
  });

  it("is opened for another site where asked, and only there", () => {
    const asked = anchorOf(<PhiLink href="https://example.org/x" newTab>Words</PhiLink>);
    expect(asked.getAttribute("target")).toBe("_blank");
    expect(asked.getAttribute("rel")).toBe("noreferrer noopener");
    cleanup();
    const unasked = anchorOf(<PhiLink href="https://example.org/x">Words</PhiLink>);
    expect(unasked.hasAttribute("target")).toBe(false);
    expect(unasked.hasAttribute("rel")).toBe(false);
  });
});
