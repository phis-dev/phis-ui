import { describe, expect, it } from "vitest";

import { fillPhiTableActionText, readPhiTableActionTexts } from "./action-texts";
import { parsePhiTableWidgetConfig } from "./config";

const place = { locale: "en", timeZone: "UTC" } as const;
const textValues = [{ valuePath: "endsAt", renderer: "datetime", emptyText: "Unlimited" }, { valuePath: "device.name" }] as const;

describe("the words of a Table action", () => {
  it("name the row's identity and the values the action declares", () => {
    const texts = readPhiTableActionTexts({
      action: { textValues }, row: { endsAt: "2027-01-28T09:59:00.000Z", device: { name: "Studio" } }, identity: "be5f738a", ...place,
    });
    expect(fillPhiTableActionText("Licence %1 on %3, until %2. %1?", texts))
      .toMatch(/^Licence be5f738a on Studio, until Jan 28, 2027, 9:59\sAM\. be5f738a\?$/u);
  });

  it("say the empty text where the row holds nothing, and a dash where there is none", () => {
    for (const row of [{ endsAt: null, device: { name: " " } }, undefined]) {
      expect(readPhiTableActionTexts({ action: { textValues }, row, identity: null, ...place })).toEqual([null, "Unlimited", "\u2014"]);
    }
  });

  it("take a value as it is written, whatever characters it holds", () => {
    const texts = readPhiTableActionTexts({ action: { textValues: [{ valuePath: "name" }] }, row: { name: "$& %1 $1" }, identity: 7, ...place });
    expect(fillPhiTableActionText("Release %2?", texts)).toBe("Release $& %1 $1?");
  });

  it("leave a token nothing answers, and a text that is not there", () => {
    expect(fillPhiTableActionText("%1 of %4", [null, "x"])).toBe("%1 of %4");
    expect(fillPhiTableActionText(undefined, ["x"])).toBeUndefined();
  });

  it("are read from the Widget's config, which refuses a renderer of its own", () => {
    const config = (renderer: string) => parsePhiTableWidgetConfig({
      source: { providerKey: "@phis/test/data-providers/rows", resourceKey: "rows" },
      features: { actions: { row: [{ key: "code", label: "Code", execution: "provider", textValues: [{ valuePath: "endsAt", renderer }] }] } },
    });
    expect(config("datetime").features?.actions?.row?.[0]?.textValues).toMatchObject([{ valuePath: "endsAt", renderer: "datetime" }]);
    expect(() => config("money")).toThrow();
  });
});
