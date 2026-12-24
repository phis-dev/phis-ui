import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const directory = dirname(fileURLToPath(import.meta.url));

describe("the email code Widget's client", () => {
  it("is registered by the App Area alone", () => {
    const naming = readdirSync(directory)
      .filter((file) => !file.endsWith(".test.ts"))
      .filter((file) => /EMAIL_CODE_RENDER_CLIENT_LOADER|widgets\/email-code/.test(readFileSync(join(directory, file), "utf8")))
      .sort();
    expect(naming).toEqual(["app.tsx", "auth-app-render-clients.ts"]);
  });
});
