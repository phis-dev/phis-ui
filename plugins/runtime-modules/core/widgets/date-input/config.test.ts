import { describe, expect, it } from "vitest";

import { PHI_DATE_INPUT_WIDGET_DEFINITION } from "./config";

describe("the date input's zone", () => {
  it("is left to the page where the config names none", () => {
    const parse = PHI_DATE_INPUT_WIDGET_DEFINITION.parseConfig;
    expect(PHI_DATE_INPUT_WIDGET_DEFINITION.defaultConfig).not.toHaveProperty("timeZone");
    expect(parse({}).timeZone).toBeUndefined();
    expect(parse({ timeZone: "Europe/Zurich" }).timeZone).toBe("Europe/Zurich");
  });
});
