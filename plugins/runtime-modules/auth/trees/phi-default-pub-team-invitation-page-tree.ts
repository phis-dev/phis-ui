import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import { PHI_TEAM_INVITATION_FORM_ID } from "../team-invitation";
import { buildPhiPubTokenFormPageTree } from "./phi-default-pub-confirm-page-tree";

/** Accepting a Team invitation (0.12): the confirmation's Page with the invitation's Form and words. */
export function buildPhiDefaultPubTeamInvitationPageTree({
  page,
  presetKey,
}: {
  page: PhiCmsPageNode;
  presetKey: string;
}): Promise<PhiResolvedCmsPageTree> {
  return buildPhiPubTokenFormPageTree({
    page,
    presetKey,
    regionId: -211,
    formId: PHI_TEAM_INVITATION_FORM_ID,
    openStatus: "open",
    label: "pub team invitation",
    routeKeyPrefix: "pub-team-invitation",
    text: {
      eyebrow: "Team invitation",
      title: "Join the Team",
      description: "You were invited into a Team of this Site. Accept the invitation to join it.",
      asideTitle: "What happens next",
      asideItems: [
        "A new address becomes a staff account in the Team, and you receive an email to set your password.",
        "An existing staff account joins the Team right away.",
        "Any other account is put to the Site's administrators, who decide.",
      ],
      footer: "If the invitation is no longer valid, ask the Team for a new one.",
      missingToken: "No invitation token was provided. Open the link from your invitation email.",
    },
  });
}
