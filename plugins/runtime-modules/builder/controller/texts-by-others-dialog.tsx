"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { PhiDialogControl } from "../../../../components/controls/phi-dialog-control";
import { PhiFlexControl } from "../../../../components/controls/phi-flex-control";
import { PhiTypographyControl } from "../../../../components/controls/phi-typography-control";
import { usePhiIntlLocale, usePhiIntlTimeZone } from "../../../../components/root/phi-intl-locale";
import type { PhiReleaseLabels } from "../../../../components/widgets/label-types/release";
import { formatPhiDateTime } from "../../../../helpers/format-date-time";
import { toPhiCmsTextWords } from "../../../../helpers/cms-text-words";
import type { PhiBuilderTextByOthers, PhiBuilderTextsByOthersAnswer } from "../persistence";

type PhiBuilderTextsByOthersQuestion = {
  texts: readonly PhiBuilderTextByOthers[];
  answer: (answer: PhiBuilderTextsByOthersAnswer) => void;
};

/** Every text the question is about, with who wrote it last and when. */
function PhiBuilderTextsByOthersList({ labels, texts }: {
  labels: PhiReleaseLabels;
  texts: readonly PhiBuilderTextByOthers[];
}) {
  const locale = usePhiIntlLocale();
  const timeZone = usePhiIntlTimeZone();

  return (
    <PhiFlexControl orientation="vertical" gap={12}>
      {texts.map((text) => (
        <PhiFlexControl key={text.contentId} orientation="vertical" gap={0}>
          {/* Words have no space to break at where they are an address or a key. */}
          <span style={{ overflowWrap: "anywhere" }}>
            {text.storage === "asset"
              ? labels.image
              : toPhiCmsTextWords(text.preview ?? "", text.storage)}
          </span>
          <PhiTypographyControl type="secondary">
            {[
              text.writtenBy?.name ?? text.writtenBy?.email ?? labels.unknownWriter,
              formatPhiDateTime(text.writtenAt, locale, timeZone),
            ].filter(Boolean).join(", ")}
          </PhiTypographyControl>
        </PhiFlexControl>
      ))}
      <PhiTypographyControl type="secondary">{labels.othersHint}</PhiTypographyControl>
    </PhiFlexControl>
  );
}

/**
 * The question a publish asks about texts somebody else changed: publish all, publish without them, or
 * cancel. `ask` answers once one of the three was pressed; closing the Dialog is Cancel.
 */
export function usePhiBuilderTextsByOthersDialog(labels: PhiReleaseLabels) {
  const [question, setQuestion] = useState<PhiBuilderTextsByOthersQuestion | null>(null);
  const questionRef = useRef<PhiBuilderTextsByOthersQuestion | null>(null);

  const ask = useCallback((texts: readonly PhiBuilderTextByOthers[]) =>
    new Promise<PhiBuilderTextsByOthersAnswer>((resolve) => {
      const next = { texts, answer: resolve };
      questionRef.current = next;
      setQuestion(next);
    }), []);

  const answer = useCallback((value: PhiBuilderTextsByOthersAnswer) => {
    const current = questionRef.current;
    questionRef.current = null;
    setQuestion(null);
    current?.answer(value);
  }, []);

  // A Builder that leaves while the question stands publishes nothing.
  useEffect(() => () => questionRef.current?.answer("cancel"), []);

  const count = question?.texts.length ?? 0;
  const textsDialog = (
    <PhiDialogControl
      open={question != null}
      title={count === 1 ? labels.othersTitleOne : labels.othersTitleMany.replace("{count}", String(count))}
      centered
      actions={question == null ? [] : [
        { key: "cancel", label: labels.othersCancel, action: "cancel", onClick: () => answer("cancel") },
        { key: "without", label: labels.othersPublishWithout, onClick: () => answer("without") },
        { key: "all", label: labels.othersPublishAll, type: "primary", onClick: () => answer("all") },
      ]}
      onDismiss={() => answer("cancel")}
    >
      {question ? <PhiBuilderTextsByOthersList labels={labels} texts={question.texts} /> : null}
    </PhiDialogControl>
  );

  return { ask, textsDialog };
}
