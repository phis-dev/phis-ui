import "server-only";

import { definePhiLabelSet, definePhiMessageLabel, getPhiLabelSet } from "../../../gateway/label-set";
import { PHI_TR_CTX_WEB_UI_LABEL, type PhiGlobalTranslatorOptions } from "../../../gateway/tr";
import { PHI_RELEASE_DEFAULT_LABELS, type PhiReleaseLabels } from "../label-types/release";

const D = PHI_RELEASE_DEFAULT_LABELS;

const PHI_RELEASE_LABEL_SET = definePhiLabelSet({
  key: "widget:release",
  ctx: PHI_TR_CTX_WEB_UI_LABEL,
  labels: {
    published_page: definePhiMessageLabel(D.publishedPage),
    published_page_one_text: definePhiMessageLabel(D.publishedPageOneText),
    published_page_texts: definePhiMessageLabel(D.publishedPageTexts),
    published_shell: definePhiMessageLabel(D.publishedShell),
    published_shell_one_text: definePhiMessageLabel(D.publishedShellOneText),
    published_shell_texts: definePhiMessageLabel(D.publishedShellTexts),
    withdrawn_one_text: definePhiMessageLabel(D.withdrawnOneText),
    withdrawn_texts: definePhiMessageLabel(D.withdrawnTexts),
    nothing_published: definePhiMessageLabel(D.nothingPublished),
    others_title_one: definePhiMessageLabel(D.othersTitleOne),
    others_title_many: definePhiMessageLabel(D.othersTitleMany),
    others_hint: definePhiMessageLabel(D.othersHint),
    others_publish_all: D.othersPublishAll,
    others_publish_without: D.othersPublishWithout,
    others_cancel: D.othersCancel,
    unknown_writer: D.unknownWriter,
    image: D.image,
    submitted: definePhiMessageLabel(D.submitted),
    withdrawn: definePhiMessageLabel(D.withdrawn),
    nothing_submitted: definePhiMessageLabel(D.nothingSubmitted),
    nothing_to_submit: definePhiMessageLabel(D.nothingToSubmit),
    theme_nothing_to_submit: definePhiMessageLabel(D.themeNothingToSubmit),
    discard_withdraws: definePhiMessageLabel(D.discardWithdraws),
    submit_failed: definePhiMessageLabel(D.submitFailed),
    withdraw_failed: definePhiMessageLabel(D.withdrawFailed),
  },
});

export async function getPhiReleaseLabels(options: PhiGlobalTranslatorOptions): Promise<PhiReleaseLabels> {
  const labels = await getPhiLabelSet(options, PHI_RELEASE_LABEL_SET);
  return {
    publishedPage: labels.published_page,
    publishedPageOneText: labels.published_page_one_text,
    publishedPageTexts: labels.published_page_texts,
    publishedShell: labels.published_shell,
    publishedShellOneText: labels.published_shell_one_text,
    publishedShellTexts: labels.published_shell_texts,
    withdrawnOneText: labels.withdrawn_one_text,
    withdrawnTexts: labels.withdrawn_texts,
    nothingPublished: labels.nothing_published,
    othersTitleOne: labels.others_title_one,
    othersTitleMany: labels.others_title_many,
    othersHint: labels.others_hint,
    othersPublishAll: labels.others_publish_all,
    othersPublishWithout: labels.others_publish_without,
    othersCancel: labels.others_cancel,
    unknownWriter: labels.unknown_writer,
    image: labels.image,
    submitted: labels.submitted,
    withdrawn: labels.withdrawn,
    nothingSubmitted: labels.nothing_submitted,
    nothingToSubmit: labels.nothing_to_submit,
    themeNothingToSubmit: labels.theme_nothing_to_submit,
    discardWithdraws: labels.discard_withdraws,
    submitFailed: labels.submit_failed,
    withdrawFailed: labels.withdraw_failed,
  };
}
