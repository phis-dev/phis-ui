// @vitest-environment happy-dom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PhiAuthRecoveryCodeList } from "../recovery-code-list";
import { readPhiAuthRecoveryCodeRows } from "./recovery-codes-table";

const TOTP = { id: "t", type: 2, confirmedAt: "2026-12-01T00:00:00.000Z" };
const PENDING_TOTP = { id: "p", type: 2, confirmedAt: null };
const PASSKEY = { id: "k", type: 1, confirmedAt: "2026-12-01T00:00:00.000Z" };

const status = (used: Array<{ position: number; usedAt: string }>) => ({
  total: 10,
  remaining: 10 - used.length,
  used,
});

afterEach(cleanup);

describe("the recovery codes Table Provider", () => {
  it("lists the set by position, the used ones with their time, and how many are left", () => {
    const { rows, summary } = readPhiAuthRecoveryCodeRows({
      factors: [TOTP],
      recoveryCodes: status([{ position: 3, usedAt: "2026-12-02T10:00:00.000Z" }, { position: 7, usedAt: "2026-12-03T10:00:00.000Z" }]),
    }, "Code %1");
    expect(rows.map((row) => row.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(rows[2]).toEqual({ position: 3, code: "Code 3", usedAt: "2026-12-02T10:00:00.000Z" });
    expect(rows[0]).toEqual({ position: 1, code: "Code 1", usedAt: null });
    expect(rows.filter((row) => row.usedAt).map((row) => row.code)).toEqual(["Code 3", "Code 7"]);
    expect(summary).toEqual({ remaining: 8, total: 10, fewLeft: false });
  });

  it("counts the email code as a second factor", () => {
    const emailCode = { id: "e", type: 4, confirmedAt: "2026-12-01T00:00:00.000Z" };
    expect(readPhiAuthRecoveryCodeRows({ factors: [emailCode], recoveryCodes: status([]) }, "Code %1").rows).toHaveLength(10);
  });

  it("says few are left at three or fewer", () => {
    const used = [1, 2, 3, 4, 5, 6, 7].map((position) => ({ position, usedAt: "2026-12-02T10:00:00.000Z" }));
    expect(readPhiAuthRecoveryCodeRows({ factors: [PASSKEY], recoveryCodes: status(used) }, "Code %1").summary)
      .toEqual({ remaining: 3, total: 10, fewLeft: true });
    expect(readPhiAuthRecoveryCodeRows({ factors: [PASSKEY], recoveryCodes: status(used.slice(0, 6)) }, "Code %1").summary.fewLeft)
      .toBe(false);
  });

  it("lists nothing without a second factor or without a set", () => {
    const none = { rows: [], summary: { remaining: 0, total: 0, fewLeft: false } };
    expect(readPhiAuthRecoveryCodeRows({ factors: [], recoveryCodes: status([]) }, "Code %1")).toEqual(none);
    expect(readPhiAuthRecoveryCodeRows({ factors: [PENDING_TOTP], recoveryCodes: status([]) }, "Code %1")).toEqual(none);
    expect(readPhiAuthRecoveryCodeRows({ factors: [TOTP], recoveryCodes: null }, "Code %1")).toEqual(none);
  });
});

describe("the recovery code list", () => {
  it("numbers the codes in the order Core answered them and copies the code alone", async () => {
    const view = render(<PhiAuthRecoveryCodeList codes={["AAAAA-11111", "BBBBB-22222", "CCCCC-33333"]} />);
    await waitFor(() => expect(view.container.textContent).toContain("CCCCC-33333"));
    const text = view.container.textContent ?? "";
    expect(text.indexOf("1.")).toBeLessThan(text.indexOf("AAAAA-11111"));
    expect(text.indexOf("2.")).toBeLessThan(text.indexOf("BBBBB-22222"));
    expect(text.indexOf("BBBBB-22222")).toBeLessThan(text.indexOf("3."));
    expect(text.indexOf("3.")).toBeLessThan(text.indexOf("CCCCC-33333"));
    expect(Array.from(view.container.querySelectorAll("code")).map((code) => code.textContent)).toEqual([
      "AAAAA-11111",
      "BBBBB-22222",
      "CCCCC-33333",
    ]);
  });
});
