import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PhiThreadAttachments } from "./attachments";

vi.mock("../../../../../components/root/phi-config-provider", () => ({
  usePhiConfig: () => ({ token: { colorBgMask: "rgba(0, 0, 0, 0.45)" } }),
}));


const base = "/api/site/threads/1/messages/2/assets";
const assets = [
  { assetId: 5, fileName: "shot.png", contentType: "image/png", href: `${base}/5` },
  { assetId: 6, fileName: "log.txt", contentType: "text/plain", href: `${base}/6` },
] as never;

describe("thread attachments", () => {
  const markup = renderToStaticMarkup(createElement(PhiThreadAttachments, { assets }));

  it("draws a picture as a thumbnail, named by its file", () => {
    expect(markup).toContain(`src="${base}/5?variant=0"`);
    expect(markup).toContain('alt="shot.png"');
    expect(markup).toContain('title="shot.png"');
  });

  it("does not load the original before a click", () => {
    expect(markup).not.toContain(`src="${base}/5"`);
  });

  it("keeps other files as links", () => {
    expect(markup).toContain(`href="${base}/6"`);
    expect(markup).not.toContain(`${base}/6?variant`);
  });
});
