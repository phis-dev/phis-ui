import type { PhisThreadMessage } from "../../../../../types/threads";
import { PhisThreadMessageFlag } from "../../../../../constants/threads";
import type { PhiThreadConversationLabels } from "../../messaging/label-defaults";

/*
 * A person whose account was deleted keeps their words but not their name: Core marks the message
 * (`AuthorRemoved`) and the author arrives with no name. That is drawn as a deleted account, never as
 * "Someone" (a person with no display name) and never as the system. There is no avatar or link to
 * draw for one: this row draws neither for anyone.
 */
export function readPhiThreadAuthorName(
  message: Pick<PhisThreadMessage, "author" | "flags">,
  labels: PhiThreadConversationLabels,
) {
  const { author } = message;
  if (author.kind === "user" && (message.flags & PhisThreadMessageFlag.AuthorRemoved) !== 0) {
    return labels.removedAuthorLabel;
  }
  if (author.kind === "user") {
    return author.user.displayName ?? labels.unnamedAuthorLabel;
  }
  if (author.kind === "integration") {
    /*
     * The outside name, with the provider shown beside it rather than woven into a sentence.
     *
     * An integration is not dressed up as a person: what is relayed says whose words these were and
     * which system they came through, and keeping the two apart avoids composing "X on Y" in a word
     * order that only holds in English.
     */
    return author.externalName ?? author.providerId;
  }
  return labels.systemAuthorLabel;
}
