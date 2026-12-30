import { describe, expect, it, vi } from "vitest";

import { resolvePhiFormFieldLabels } from "../../components/forms/form-field-labels";
import { resolvePhiFormLabels, type PhiFormRenderContext } from "../../components/forms/form-resolution";
import { PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG } from "./catalog";

vi.mock("server-only", () => ({}));
vi.mock("../../helpers/phis-server-credentials", () => ({
  readPhiServerApiCredentials: () => ({ apiBaseUrl: "https://core.test", internalToken: "token" }),
}));
// A translator that marks what it was asked for, so that a text no Label Set holds shows.
vi.mock("../../gateway/tr", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../gateway/tr")>(),
  createGlobalTranslator: () => ({ trBulk: async (texts: string[]) => texts.map((text) => `de:${text}`) }),
}));

/*
 * A Form descriptor names its texts as `label(key, English)`, and whatever its Label Set loader leaves
 * unanswered, or answers with a literal of its own, is drawn in English on every translated page.
 */
const context = (definition: unknown) => ({
  runtime: { site: { key: "site" }, locale: { current: "de" } },
  resolvedForm: { definition },
}) as unknown as PhiFormRenderContext;

function readLabelTexts(value: unknown, found = new Map<string, string>()) {
  if (typeof value !== "object" || value === null) return found;
  const entry = value as { kind?: unknown; key?: unknown; fallback?: unknown };
  if (entry.kind === "label" && typeof entry.key === "string") {
    found.set(entry.key, String(entry.fallback));
  }
  for (const child of Object.values(value)) readLabelTexts(child, found);
  return found;
}

// Names, which every language writes as they are.
const NAMES = /^(role_|provider(Google|Apple|Github|Microsoft)$)/;

const forms = [...PHI_FIRST_PARTY_RUNTIME_MODULE_CATALOG.values()].flatMap((entry) => entry.forms ?? []);

describe("the Forms phis-ui ships", () => {
  it("has its label loader answer every text its descriptor names", async () => {
    expect(forms.length).toBeGreaterThan(0);
    const missing: string[] = [];
    for (const form of forms) {
      const labels = {
        ...await resolvePhiFormFieldLabels(context(form), form.descriptor),
        ...(form.descriptor.labelSetKey ? await resolvePhiFormLabels(context(form)) : {}),
      };
      for (const [key, fallback] of readLabelTexts(form.descriptor)) {
        if (labels[key] === undefined || (!labels[key].includes("de:") && !NAMES.test(key))) {
          missing.push(`${form.formId}: ${key} "${fallback}"`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
