import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PhiConfigProvider } from "../../../../../components/root/phi-config-provider";
import { resolvePhiRootThemeState } from "../../../../../components/root/phi-root-theme-resolver";
import { PHI_CORE_THEME_PRESET_PLUGINS } from "../../../../../theme/phi-theme-presets";
import { resolvePhiPublishedThemeCustomColors } from "../../../../../theme/phi-theme-palette";
import { PhiGalleryWidget } from "./client";

const corners = { topLeft: "rounded", topRight: "rounded", bottomRight: "rounded", bottomLeft: "rounded" };
const siteTheme = { preset: "phis", mode: "light", shape: { controls: corners } } as never;
const themeState = resolvePhiRootThemeState({ siteTheme, fonts: {}, presets: PHI_CORE_THEME_PRESET_PLUGINS });

const images = [1, 2, 3].map((id) => ({
  id,
  altText: `Picture ${id}`,
  title: null,
  width: 800,
  height: 450,
  deliveryUrl: `/media/${id}.jpg`,
  contentType: "image/jpeg",
  blurDataUrl: "data:image/png;base64,AAAA",
  variantVersion: 1,
  deliveryRevision: 1,
  focalRect: null,
})) as never;

function render(config: Record<string, unknown>) {
  return renderToStaticMarkup(
    <PhiConfigProvider
      locale={undefined}
      fonts={{}}
      fontFamilies={[]}
      mode="light"
      theme={themeState.themes.light}
      presets={PHI_CORE_THEME_PRESET_PLUGINS}
      customColors={resolvePhiPublishedThemeCustomColors(siteTheme, "light", PHI_CORE_THEME_PRESET_PLUGINS)}
      rootClassName=""
      rootStyle={{}}
      controlShape="rounded"
    >
      <PhiGalleryWidget config={{ source: null, visibleCount: 2, ...config } as never} images={images} />
    </PhiConfigProvider>,
  );
}

describe("a Gallery's first window", () => {
  it("is drawn by the server with the optimiser's preload when the author sets preload", () => {
    const html = render({ preload: true });
    expect(html.match(/<img /g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(html).toContain("%2Fmedia%2F1.jpg");
    expect(html).toMatch(/<link rel="preload" as="image"/);
  });

  it("waits for the viewport like the other slides without preload", () => {
    const html = render({});
    expect(html).not.toContain("<img ");
    expect(html).not.toContain('rel="preload"');
    expect(html).toContain("data:image/png;base64,AAAA");
  });
});
