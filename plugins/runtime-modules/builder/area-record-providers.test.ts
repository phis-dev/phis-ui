import { describe, expect, it } from "vitest";

import type { PhiRuntimeModuleDataProviderDescriptor } from "../contracts";
import { filterPhiBuilderAreaDataProviders } from "./area-record-providers";

/*
 * A record read for the viewer is offered only on Pages of signed-in Areas (owner, 2026-12-13): Public
 * never reads one, so binding it there would only ever draw an error card.
 */

const descriptor = (key: string, kind: string, audience?: "public" | "viewer") => ({
  key,
  kind,
  title: key,
  ...(audience ? { record: { audience, fields: [] } } : {}),
}) as unknown as PhiRuntimeModuleDataProviderDescriptor;

const descriptors = [
  descriptor("@acme/shop/records/product", "record", "public"),
  descriptor("@acme/shop/records/account-product", "record", "viewer"),
  descriptor("@acme/shop/records/trail", "record"),
  descriptor("@acme/shop/products", "table"),
];

describe("filterPhiBuilderAreaDataProviders", () => {
  it("offers no viewer record on a Public Page, and everything else", () => {
    expect(filterPhiBuilderAreaDataProviders(descriptors, "public").map((entry) => entry.key)).toEqual([
      "@acme/shop/records/product",
      "@acme/shop/records/trail",
      "@acme/shop/products",
    ]);
  });

  it("offers viewer records on the Pages of a signed-in Area", () => {
    expect(filterPhiBuilderAreaDataProviders(descriptors, "app")).toEqual(descriptors);
  });
});
