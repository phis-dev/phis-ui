import type { PhiCmsPageNode, PhiResolvedCmsPageTree } from "../../../../types/cms";
import { PHI_TEAM_INVITATION_FORM_ID } from "../team-invitation";
import { buildPhiPubTokenFormPageTree } from "./phi-default-pub-confirm-page-tree";

/** Accepting a group invitation: the confirmation's Page with the invitation's Form and words. */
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
    asideOnlyWhileOpen: true,
    label: "pub team invitation",
    routeKeyPrefix: "pub-team-invitation",
    text: {
      eyebrow: "Group invitation",
      title: "Join the group",
      description: "You were invited into a group of this Site. Accept the invitation to join it.",
      asideTitle: "What happens next",
      asideItems: [
        "The account with the address this invitation was sent to joins the group.",
        "For a Company or a Project, register with that address first if you have no account on this Site.",
        "For a Team, a new address becomes a staff account, and any other account is put to the Site's administrators.",
      ],
      footer: "If the invitation is no longer valid, ask the group for a new one.",
      missingToken: "No invitation token was provided. Open the link from your invitation email.",
    },
  });
}
