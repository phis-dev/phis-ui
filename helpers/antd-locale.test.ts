import { expect, it } from "vitest";

import { loadPhiAntdLocale } from "./antd-locale";

it("reads Portuguese without a region as the Brazilian one, and the European one by its name", async () => {
  const loaded = await Promise.all(["pt", "pt-BR", "pt-PT"].map((locale) => loadPhiAntdLocale(locale)));
  expect(loaded.map((locale) => locale.locale)).toEqual(["pt-br", "pt-br", "pt"]);
});
