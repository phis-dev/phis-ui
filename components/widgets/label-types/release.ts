/**
 * What the draft workspaces say about publishing with texts and submitting for release
 * (phis-server CONTENT.md, Publishing with texts and Submission). The Builder's workspaces and the Theme
 * say the same words.
 */
export type PhiReleaseLabels = {
  publishedPage: string;
  publishedPageOneText: string;
  publishedPageTexts: string;
  publishedShell: string;
  publishedShellOneText: string;
  publishedShellTexts: string;
  withdrawnOneText: string;
  withdrawnTexts: string;
  nothingPublished: string;
  othersTitleOne: string;
  othersTitleMany: string;
  othersHint: string;
  othersPublishAll: string;
  othersPublishWithout: string;
  othersCancel: string;
  unknownWriter: string;
  /** What a question names a picture by, which has no words. */
  image: string;
  submitted: string;
  withdrawn: string;
  nothingSubmitted: string;
  nothingToSubmit: string;
  /** What the Theme says where it holds no change to submit. */
  themeNothingToSubmit: string;
  discardWithdraws: string;
  submitFailed: string;
  withdrawFailed: string;
};

export const PHI_RELEASE_DEFAULT_LABELS: PhiReleaseLabels = {
  publishedPage: "Published the Page.",
  publishedPageOneText: "Published the Page and 1 content.",
  publishedPageTexts: "Published the Page and {count} contents.",
  publishedShell: "Published the Shell.",
  publishedShellOneText: "Published the Shell and 1 content.",
  publishedShellTexts: "Published the Shell and {count} contents.",
  withdrawnOneText: "1 withdrawn content stays offline.",
  withdrawnTexts: "{count} withdrawn contents stay offline.",
  nothingPublished: "Nothing was published. The draft is saved.",
  othersTitleOne: "1 text was last changed by others. Publish it too?",
  othersTitleMany: "{count} texts were last changed by others. Publish them too?",
  othersHint: "Publishing without them keeps their published version live; their changes stay drafts.",
  othersPublishAll: "Publish all",
  othersPublishWithout: "Publish without them",
  othersCancel: "Cancel",
  unknownWriter: "Unknown writer",
  image: "Image",
  submitted: "Submitted for release.",
  withdrawn: "Withdrew the submission.",
  nothingSubmitted: "Nothing is submitted.",
  nothingToSubmit: "No module selection changes to submit.",
  themeNothingToSubmit: "Nothing to submit.",
  discardWithdraws: "The submission is withdrawn with it.",
  submitFailed: "Submit for release failed.",
  withdrawFailed: "Withdrawing the submission failed.",
};

/** The words for a publish: the contents that went live, texts and pictures, and the withdrawn ones that did not. */
export function formatPhiPublishedMessage(
  labels: PhiReleaseLabels,
  kind: "page" | "shell",
  contents: number,
  withdrawn: number,
) {
  const [none, one, many] = kind === "page"
    ? [labels.publishedPage, labels.publishedPageOneText, labels.publishedPageTexts]
    : [labels.publishedShell, labels.publishedShellOneText, labels.publishedShellTexts];
  const published = contents === 0 ? none : contents === 1 ? one : many.replace("{count}", String(contents));
  const offline = withdrawn === 0
    ? null
    : withdrawn === 1 ? labels.withdrawnOneText : labels.withdrawnTexts.replace("{count}", String(withdrawn));
  return offline ? `${published} ${offline}` : published;
}
