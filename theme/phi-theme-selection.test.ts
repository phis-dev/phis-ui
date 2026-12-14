import { describe, expect, it } from "vitest";

import {
  buildPhiSiteThemeSelectOptions,
  createPhiSiteThemeSelectionValue,
  readPhiSiteThemeSelectionState,
  resolvePhiThemeSelectionValue,
} from "./phi-theme-selection";
import { PHI_DEFAULT_THEME_PRESET_KEY } from "./phi-theme-presets";

const derivedFrom = { set: { key: "alpenglow", version: 1, title: "Alpenglow" } };

describe("site theme selection", () => {
  it("stands at the draft while there is one, then at the published Theme, then at the core Set", () => {
    expect(resolvePhiThemeSelectionValue("demo", { published: true, draft: true }))
      .toBe(createPhiSiteThemeSelectionValue("demo", "draft"));
    expect(resolvePhiThemeSelectionValue("demo", { published: true, draft: false }))
      .toBe(createPhiSiteThemeSelectionValue("demo", "published"));
    expect(resolvePhiThemeSelectionValue("demo", { published: false, draft: false }))
      .toBe(PHI_DEFAULT_THEME_PRESET_KEY);
  });

  it("reads back which Site entry a value names, and nothing for a Set", () => {
    expect(readPhiSiteThemeSelectionState(createPhiSiteThemeSelectionValue("demo", "published"), "demo")).toBe("published");
    expect(readPhiSiteThemeSelectionState(createPhiSiteThemeSelectionValue("demo", "draft"), "demo")).toBe("draft");
    expect(readPhiSiteThemeSelectionState(createPhiSiteThemeSelectionValue("other", "draft"), "demo")).toBeNull();
    expect(readPhiSiteThemeSelectionState("alpenglow", "demo")).toBeNull();
  });

  it("always lists both entries, and disables the one that does not exist", () => {
    const options = buildPhiSiteThemeSelectOptions({
      siteKey: "demo",
      published: { theme: { derivedFrom }, revisionId: 7 },
      draft: null,
    });

    expect(options.map((option) => option.label)).toEqual(["Published", "Draft"]);
    expect(options.every((option) => option.group === "Site")).toBe(true);
    expect(options[0]).toMatchObject({ description: "Revision #7 · Derived from Alpenglow" });
    expect(options[0]?.disabled).toBeUndefined();
    expect(options[1]).toMatchObject({ disabled: true });
  });

  it("names an unsaved draft as such", () => {
    const [published, draft] = buildPhiSiteThemeSelectOptions({
      siteKey: "demo",
      published: null,
      draft: { theme: { derivedFrom }, revisionId: null },
    });

    expect(published).toMatchObject({ disabled: true, description: "Not published yet" });
    expect(draft).toMatchObject({ description: "Unsaved · Derived from Alpenglow" });
  });

  it("says every word in the reader's language when given its labels", () => {
    const labels = {
      groupSite: "Seite",
      groupSets: "Sets",
      published: "Veröffentlicht",
      draft: "Entwurf",
      notPublishedYet: "Noch nicht veröffentlicht",
      noChanges: "Keine Änderungen",
      revision: "Revision",
      unsaved: "Ungespeichert",
      derivedFrom: "Abgeleitet von",
    };
    const [published, draft] = buildPhiSiteThemeSelectOptions({
      siteKey: "demo",
      published: { theme: { derivedFrom }, revisionId: 7 },
      draft: { theme: { derivedFrom }, revisionId: null },
      labels,
    });
    expect(published).toMatchObject({ label: "Veröffentlicht", group: "Seite", description: "Revision #7 · Abgeleitet von Alpenglow" });
    expect(draft).toMatchObject({ label: "Entwurf", group: "Seite", description: "Ungespeichert · Abgeleitet von Alpenglow" });
    const [none, noDraft] = buildPhiSiteThemeSelectOptions({ siteKey: "demo", published: null, draft: null, labels });
    expect(none).toMatchObject({ disabled: true, description: "Noch nicht veröffentlicht" });
    expect(noDraft).toMatchObject({ disabled: true, description: "Keine Änderungen" });
  });
});
