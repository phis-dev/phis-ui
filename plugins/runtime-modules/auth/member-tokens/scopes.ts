import { PhiMemberTokenScope } from "@phis/contracts/member-token";

/** Every bit a member's token can carry, in the order the create Form and the Table name them. */
export const PHI_AUTH_MEMBER_TOKEN_SCOPES = [
  { key: "read", bit: PhiMemberTokenScope.Read },
  { key: "content", bit: PhiMemberTokenScope.Content },
  { key: "structure", bit: PhiMemberTokenScope.Structure },
  { key: "publish", bit: PhiMemberTokenScope.Publish },
  { key: "members", bit: PhiMemberTokenScope.Members },
  { key: "settings", bit: PhiMemberTokenScope.Settings },
  { key: "commands", bit: PhiMemberTokenScope.Commands },
  { key: "media", bit: PhiMemberTokenScope.Media },
] as const;

export type PhiAuthMemberTokenScopeKey = (typeof PHI_AUTH_MEMBER_TOKEN_SCOPES)[number]["key"];

export function readPhiAuthMemberTokenScopeKeys(scopeFlags: number): PhiAuthMemberTokenScopeKey[] {
  return PHI_AUTH_MEMBER_TOKEN_SCOPES.filter((scope) => (scopeFlags & scope.bit) !== 0).map((scope) => scope.key);
}
