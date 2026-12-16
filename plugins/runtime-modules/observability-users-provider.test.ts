import { afterEach, describe, expect, it, vi } from "vitest";

const captured = vi.hoisted(() => ({ registration: null as null | { readRecord: (request: never) => Promise<Record<string, unknown>> } }));
vi.mock("../../components/widgets/client/shared/phi-table-provider", () => ({
  createPhiTableProviderClient: (registration: never) => {
    captured.registration = registration;
    return () => null;
  },
}));

import "./observability/services/table";

const read = (rowIdentity: string | number | null, resourceKey = "users") =>
  captured.registration!.readRecord({ resourceKey, rowIdentity, signal: undefined } as unknown as never);

const answer = (status: number, body: unknown) => vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), { status }));

/* The account dialog's read: Core's `GET /api/site/admin/users?userId=` as the one record of the `users` resource. */
describe("the Observability Provider's users record", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the account from the Core route and shapes name, status and roles", async () => {
    const fetchMock = answer(200, { user: {
      id: 42, email: "a@b.test", firstName: "Ada", lastName: "Lovelace", displayName: "", companyName: "Analytical", enabled: true,
      effectiveRoleTags: ["admin", "maintainer"], customerNumber: "PHI-0000042",
    } });
    vi.stubGlobal("fetch", fetchMock);
    expect(await read("42")).toEqual({
      id: "42", name: "Ada Lovelace", email: "a@b.test", companyName: "Analytical", customerNumber: "PHI-0000042", status: "active",
      roles: ["admin", "maintainer"],
    });
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/site/admin/users?userId=42");
  });

  it("prefers the display name and says blocked for a disabled membership", async () => {
    vi.stubGlobal("fetch", answer(200, { user: { id: 7, displayName: "Ada", firstName: "A", enabled: false, effectiveRoleTags: [] } }));
    expect(await read(7)).toMatchObject({ name: "Ada", status: "blocked", email: null, companyName: null });
  });

  it("answers a deleted account as a record, not a failure (404)", async () => {
    vi.stubGlobal("fetch", answer(404, { error: "User not found." }));
    expect(await read("9")).toEqual({ id: "9", status: "deleted" });
  });

  it("answers a refused viewer as a record, not a crash (403)", async () => {
    vi.stubGlobal("fetch", answer(403, { error: "Forbidden." }));
    expect(await read("9")).toEqual({ id: "9", status: "forbidden" });
  });

  it("fails on any other answer and on an identity that is no user number", async () => {
    vi.stubGlobal("fetch", answer(500, { error: "boom" }));
    await expect(read("9")).rejects.toThrow(/boom/u);
    await expect(read("12abc")).rejects.toThrow(/valid user number/u);
    await expect(read("0")).rejects.toThrow(/valid user number/u);
  });

  it("still reads a log line from the logs resource", async () => {
    vi.stubGlobal("fetch", answer(200, { record: { id: "x", message: "m" } }));
    expect(await read("x", "logs")).toEqual({ id: "x", message: "m" });
  });
});
