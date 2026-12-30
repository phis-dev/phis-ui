import { describe, expect, it } from "vitest";

import { validatePhiTableWidgetBinding } from "../../../../../helpers/table-widget-binding";
import type { PhiTableProviderResourceDescriptor } from "../../../../../types/table-widget";
import { fillPhiTableActionText, readPhiTableActionTexts } from "../../../../../components/widgets/client/shared/phi-action-texts";
import { parsePhiTableWidgetConfig } from "./config";

const place = { locale: "en", timeZone: "UTC" } as const;
const textValues = [{ fieldKey: "endsAt", renderer: "datetime", emptyText: "Unlimited" }, { fieldKey: "device.name" }] as const;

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
    const texts = readPhiTableActionTexts({ action: { textValues: [{ fieldKey: "name" }] }, row: { name: "$& %1 $1" }, identity: 7, ...place });
    expect(fillPhiTableActionText("Release %2?", texts)).toBe("Release $& %1 $1?");
  });

  it("leave a token nothing answers, and a text that is not there", () => {
    expect(fillPhiTableActionText("%1 of %4", [null, "x"])).toBe("%1 of %4");
    expect(fillPhiTableActionText(undefined, ["x"])).toBeUndefined();
  });

  it("are read from the Widget's config, which refuses a renderer of its own", () => {
    const config = (renderer: string) => parsePhiTableWidgetConfig({
      source: { providerKey: "@phis/test/data-providers/rows", resourceKey: "rows" },
      features: { actions: { row: [{ key: "code", label: "Code", execution: "provider", textValues: [{ fieldKey: "endsAt", renderer }] }] } },
    });
    expect(config("datetime").features?.actions?.row?.[0]?.textValues).toMatchObject([{ fieldKey: "endsAt", renderer: "datetime" }]);
    expect(config("money").features?.actions?.row?.[0]?.textValues).toMatchObject([{ renderer: "money" }]);
    expect(() => config("badge")).toThrow();
  });

  it("write an amount as the Table's money renderer does, and say the empty text for what is none", () => {
    const action = { textValues: [{ fieldKey: "price", renderer: "money", emptyText: "Free" }] } as const;
    const read = (price: unknown) => readPhiTableActionTexts({ action, row: { price }, identity: 1, ...place })[1];
    expect(read({ currency: "CHF", minor: "1990" })).toMatch(/^CHF\s19\.90$/u);
    expect(read({ currency: "JPY", minor: 500 })).toBe("\u00a5500");
    for (const price of [null, "19.90", { currency: "XXX", minor: "1" }]) expect(read(price)).toBe("Free");
  });

  it("are refused beyond eight, and on an action without a row, where the config is read", () => {
    const values = (count: number) => Array.from({ length: count }, () => ({ fieldKey: "name" }));
    const config = (group: "toolbar" | "row" | "bulk", count: number) => parsePhiTableWidgetConfig({
      features: { actions: { [group]: [{ key: "code", label: "Code", execution: "provider", textValues: values(count) }] } },
    });
    expect(config("row", 8).features?.actions?.row?.[0]?.textValues).toHaveLength(8);
    expect(() => config("row", 9)).toThrow(/at most 8 values/u);
    expect(() => config("bulk", 1)).toThrow(/features\.actions\.bulk\[0\]\.textValues/u);
    expect(() => config("toolbar", 0)).toThrow(/only a row action/u);
  });

  it("name fields the resource declares, checked where the config is made", () => {
    const resource = {
      resourceKey: "rows", title: "Rows", rowIdentityPath: "id", query: { pagination: "offset" },
      fields: [{ key: "id", title: "Id", type: "string" }],
      actions: [{ key: "code", title: "Code", scope: "row", intent: "write" }],
    } as const satisfies PhiTableProviderResourceDescriptor;
    const check = (textValue: object) => validatePhiTableWidgetBinding(parsePhiTableWidgetConfig({
      features: { actions: { row: [{ key: "code", label: "Code", execution: "provider", display: "label", textValues: [textValue] }] } },
    }), resource);
    expect(check({ fieldKey: "id" })).toEqual([]);
    expect(check({ fieldKey: "lable" })).toEqual(['Table action "code" text value references undeclared field "lable".']);
    expect(check({ fieldKey: "id", renderer: "money" })).toEqual(['Table action "code" text value renderer is incompatible with field "id".']);
  });
});
