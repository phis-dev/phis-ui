import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PHI_BUILDER_AREA_OPTIONS, PHI_CMS_AREAS } from "../../../constants/cms-areas";
import { usePhiControlOptionsProvider } from "../../../components/controls/phi-options-provider";
import { PhiIntlLocaleProvider } from "../../../components/root/phi-intl-locale";
import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS } from "./data-providers";
import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS } from "./client-data-providers";
import { PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS } from "./ids";
import { PhiBuilderAreasOptionsProviderClient } from "./options-providers";

/*
 * The Area selector asks a static provider for its Areas instead of carrying a copy in its stored
 * config, so a new Area (intra) is offered without anybody editing a saved structure -- and the server
 * HTML still holds the options, because a static provider needs no store.
 */
describe("builder areas options provider", () => {
  it("is declared static and registered for live and authoring", () => {
    const key = PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.builderAreas;
    const descriptor = PHI_BUILDER_RUNTIME_DATA_PROVIDER_DESCRIPTORS.find((entry) => entry.key === key);
    expect(descriptor?.kind).toBe("options");
    expect(descriptor?.executionMode).toBe("static");
    const client = PHI_BUILDER_RUNTIME_DATA_PROVIDER_CLIENT_DEFINITIONS.find((entry) => entry.key === key);
    expect(client?.loadLive).toBeTypeOf("function");
    expect(client?.loadAuthoring).toBeTypeOf("function");
  });

  it("serves every registry Area, intra included, in the server render", () => {
    let seen: readonly { value: string; label?: string }[] = [];
    function Probe() {
      seen = usePhiControlOptionsProvider({
        options: [],
        optionsProvider: { providerKey: PHI_BUILDER_RUNTIME_DATA_PROVIDER_KEYS.builderAreas },
      }).options as readonly { value: string; label?: string }[];
      return null;
    }
    renderToStaticMarkup(createElement(
      PhiIntlLocaleProvider,
      { locale: "en", timeZone: "UTC", renderedAt: 0 } as never,
      createElement(PhiBuilderAreasOptionsProviderClient, null, createElement(Probe)),
    ));
    expect(seen).toEqual(PHI_BUILDER_AREA_OPTIONS.map((option) => ({ ...option })));
    expect(seen.map((option) => option.value)).toEqual(PHI_CMS_AREAS.map((area) => area.key));
    expect(seen.some((option) => option.value === "intra")).toBe(true);
  });
});
