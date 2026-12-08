/**
 * A refused write in the reader's words. The Groups Provider fails with Core's refusal code as its
 * message (`group_create_forbidden`, `not_a_team`, ...); the Page names the codes it knows, and anything
 * else is the general sentence -- never the code itself, and never a word about whether an address has
 * an account.
 */
export function readPhiGroupsControllerRefusal(
  error: unknown,
  errors: Readonly<Record<string, string>> | null,
): string {
  const code = error instanceof Error ? error.message.trim() : "";
  return errors?.[code] ?? errors?.failed ?? "The change was not saved.";
}
