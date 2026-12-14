import { describe, expect, it } from "vitest";

import { PhisThreadMessageFlag } from "../../../../../constants/threads";
import type { PhisThreadMessage } from "../../../../../types/threads";
import { PHI_THREAD_CONVERSATION_DEFAULT_LABELS } from "../../messaging/label-defaults";
import { readPhiThreadAuthorName } from "./author-name";

const labels = PHI_THREAD_CONVERSATION_DEFAULT_LABELS;

function message(author: PhisThreadMessage["author"], flags = 0) {
  return { author, flags };
}

describe("thread message author name", () => {
  it("names a deleted account as one, not as someone or as the system", () => {
    const removed = message({ kind: "user", user: { userId: 0, displayName: null, companyName: null } }, PhisThreadMessageFlag.AuthorRemoved);
    expect(readPhiThreadAuthorName(removed, labels)).toBe("Deleted account");
    expect(labels.removedAuthorLabel).not.toBe(labels.unnamedAuthorLabel);
    expect(labels.removedAuthorLabel).not.toBe(labels.systemAuthorLabel);
  });

  it("keeps Someone for a person without a name and System for the system", () => {
    expect(readPhiThreadAuthorName(message({ kind: "user", user: { userId: 4, displayName: null, companyName: null } }), labels)).toBe("Someone");
    expect(readPhiThreadAuthorName(message({ kind: "user", user: { userId: 4, displayName: "Ada", companyName: null } }), labels)).toBe("Ada");
    expect(readPhiThreadAuthorName(message({ kind: "system" }), labels)).toBe("System");
  });
});
