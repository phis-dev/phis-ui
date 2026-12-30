// @vitest-environment happy-dom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PhiIntlLocaleProvider } from "../../../../../components/root/phi-intl-locale";
import { validatePhiTableWidgetBinding } from "../../../../../helpers/table-widget-binding";
import type { PhiTableProviderResourceDescriptor } from "../../../../../types/table-widget";
import { parsePhiTableWidgetConfig } from "./config";

/* A footer whose line is a count label: `%1` chooses the plural category (TABLES.md, "Footer and summary"). */

let footer: { content: string } | undefined;
let total = 1;

const resource: PhiTableProviderResourceDescriptor = {
  resourceKey: "rows",
  title: "Rows",
  rowIdentityPath: "id",
  fields: [{ key: "id", title: "ID", type: "number" }],
  query: { sorting: "single", pagination: "offset", total: true },
};
const provider = {
  key: "test-table",
  query: vi.fn(async () => ({ rows: [{ id: 1 }], total })),
};

vi.mock("../../../../../components/widgets/client/shared/phi-table-provider", () => ({
  usePhiTableProvider: () => ({ provider, resource, bindingError: null }),
  requestPhiTableProviderMutation: vi.fn(),
}));
vi.mock("../../../../../components/runtime/runtime-signal-identity", () => ({
  usePhiSignalIdentity: () => ({ sender: "cms:1", receiver: "cms:1" }),
  usePhiSignalEmitter: () => () => {},
  emitPhiSignalCapability: () => {},
}));
vi.mock("../../../../../components/controls/phi-table-control", async (importOriginal) => ({
  ...await importOriginal<object>(),
  PhiTableControl: (props: { footer?: { content: string } }) => { footer = props.footer; return null; },
}));
vi.mock("../../../../../components/root/phi-config-provider", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiConfig: () => ({ token: { paddingSM: 12, paddingXS: 8, paddingXXS: 4 } }),
}));
vi.mock("../../../../../components/runtime/use-phi-application-feedback", () => ({
  usePhiApplicationFeedback: () => ({ showMessage: () => {} }),
}));
vi.mock("../../../../../components/runtime/runtime-visual-anchors", () => ({ usePhiVisualAnchorParts: () => {} }));
vi.mock("../../../../../components/runtime/runtime-signal-bus", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePhiSignalListener: () => {},
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...await importOriginal<object>(),
  usePathname: () => "/en/rows",
  useSearchParams: () => new URLSearchParams(),
}));

const { PhiTableWidgetClient } = await import("./client");

const totalRows = { source: "core", fieldKey: "totalRows" } as const;
const source = { providerKey: "@phis/test/data-providers/rows", resourceKey: "rows" };
const parse = (template: unknown, values: unknown[] = [{ key: "rows", value: totalRows }]) =>
  parsePhiTableWidgetConfig({ source, presentation: { footer: { template, values } } });

async function footerText(template: unknown, rows: number, locale = "en", values?: unknown[]) {
  total = rows;
  footer = undefined;
  provider.query.mockClear();
  render(
    <PhiIntlLocaleProvider locale={locale} timeZone="UTC" renderedAt={0}>
      <PhiTableWidgetClient renderMode="live" config={parse(template, values)} />
    </PhiIntlLocaleProvider>,
  );
  await waitFor(() => expect(provider.query).toHaveBeenCalled());
  await waitFor(() => expect(footer?.content).not.toContain("—"));
  const content = footer!.content;
  cleanup();
  return content;
}

afterEach(cleanup);

describe("a Table footer's count label", () => {
  const files = { one: "%1 file", other: "%1 files" };

  it("takes the template of the count's plural category in the reader's locale", async () => {
    expect(await footerText(files, 1)).toBe("1 file");
    expect(await footerText(files, 1234)).toBe("1,234 files");
    expect(await footerText({ one: "%1 plik", few: "%1 pliki", many: "%1 plików", other: "%1 pliku" }, 5, "pl")).toBe("5 plików");
  });

  it("fills the further values as before, and reads `other` for a `%1` that is no number", async () => {
    const two = [{ key: "rows", value: totalRows }, { key: "page", value: { source: "core", fieldKey: "page" } }];
    expect(await footerText({ one: "%1 entry on page %2", other: "%1 entries on page %2" }, 1, "en", two))
      .toBe("1 entry on page 1");
    const missing = [{ key: "name", value: { source: "provider", fieldKey: "name" } }];
    total = 1;
    footer = undefined;
    render(
      <PhiIntlLocaleProvider locale="en" timeZone="UTC" renderedAt={0}>
        <PhiTableWidgetClient renderMode="live" config={parse(files, missing)} />
      </PhiIntlLocaleProvider>,
    );
    await waitFor(() => expect(footer?.content).toBe("— files"));
  });

  it("leaves a plain sentence as written", async () => {
    expect(await footerText("%1 files", 1)).toBe("1 files");
  });

  it("is read strictly, in the line and in a variant", () => {
    expect(parse(files).presentation.footer?.template).toEqual(files);
    expect(() => parse({ one: "%1 file" })).toThrow(/presentation\.footer\.template\.other/u);
    expect(() => parse({ single: "%1 file", other: "%1 files" })).toThrow(/plural category/u);
    expect(() => parse({ one: 1, other: "%1 files" })).toThrow(/template\.one/u);
    const config = parsePhiTableWidgetConfig({
      source,
      presentation: { footer: { template: "x", values: [], variants: [
        { when: { value: totalRows, operator: "truthy" }, template: files, values: [{ key: "rows", value: totalRows }] },
      ] } },
    });
    expect(config.presentation.footer?.variants?.[0]?.template).toEqual(files);
  });

  it("wants every template's placeholders to match the values", () => {
    const mismatch = "Table footer template placeholders must match its ordered values.";
    expect(validatePhiTableWidgetBinding(parse(files), resource)).not.toContain(mismatch);
    expect(validatePhiTableWidgetBinding(parse({ one: "One file", other: "%1 files" }), resource)).toContain(mismatch);
  });
});
