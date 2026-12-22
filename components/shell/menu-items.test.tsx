import { isValidElement } from "react";
import { describe, expect, it } from "vitest";

import { mapPhiNavItems } from "./menu-items";
import { PhiNavLink } from "./phi-nav-link";

function entry(pathname: string) {
  const [item] = mapPhiNavItems("en", "public", pathname, [{ key: "blog", label: "Blog", href: "/blog" }], ["en"]);
  const { label, className } = item as { label: unknown; className?: string };
  return {
    current: className === "phi-menu-item-current",
    linked: isValidElement(label) && label.type === PhiNavLink,
  };
}

describe("the current navigation entry", () => {
  it("is a bare label on its own page", () => {
    expect(entry("/en/blog")).toEqual({ current: true, linked: false });
    expect(entry("/en/blog/")).toEqual({ current: true, linked: false });
  });

  it("stays highlighted and a link on a sub-page", () => {
    expect(entry("/en/blog/my-post")).toEqual({ current: true, linked: true });
  });

  it("is a plain link elsewhere", () => {
    expect(entry("/en/about")).toEqual({ current: false, linked: true });
  });
});
