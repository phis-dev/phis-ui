"use client";

import {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import { PhiAlertControl } from "../../../../components/controls/phi-alert-control";
import { PhiButtonControl } from "../../../../components/controls/phi-button-control";
import { usePhiConfirmDialog } from "../../../../components/controls/phi-confirm-dialog";
import { PhiDialogControl } from "../../../../components/controls/phi-dialog-control";
import { PhiFlexControl } from "../../../../components/controls/phi-flex-control";
import { PhiSelectControl } from "../../../../components/controls/phi-select-control";
import { PhiTypographyControl } from "../../../../components/controls/phi-typography-control";
import { PhiMediaPickerLabelsProvider } from "../../../../components/media/phi-media-picker-labels";
import type { PhiAssetWidgetLabels } from "../../../../components/media/media-widget-labels";
import { PhiIcon } from "../../../../components/shell/phi-icon";
import { PHI_COLOR } from "../../../../theme/antd-css-var-contract";
import { usePhiIntlLocale, usePhiIntlTimeZone } from "../../../../components/root/phi-intl-locale";
import { PhiRuntimeModuleDataProviderClientHost } from "../../../../components/runtime/runtime-module-data-provider-client-manifest";
import { PhiAuthoringToolsLabelsProvider } from "../../../../components/widgets/client/shared/phi-authoring-tools-labels";
import type { PhiAuthoringToolsLabels } from "../../../../components/widgets/label-types/authoring-tools";
import type { PhiReleaseLabels } from "../../../../components/widgets/label-types/release";
import { formatPhiDateTime } from "../../../../helpers/format-date-time";
import type { PhiRuntimeDataProviderKey } from "../../../../types/runtime-data-provider";
import { fetchPhiGrantViewerUserId } from "../../viewer-user-id";
import {
  PHI_EDITOR_PAGES_AREA_PARAM,
  PHI_EDITOR_PAGES_PAGE_PARAM,
  PHI_EDITOR_PAGES_PATH,
  PHI_EDITOR_PAGES_SHELL_VALUE,
} from "../ids";
import { toPhiCmsTextWords } from "../../../../helpers/cms-text-words";
import type { PhiEditorPagesLabels } from "../trees/editor-pages-label-set";
import { PhiEditorTextField } from "./field";
import {
  applyPhiEditorContentState,
  buildPhiEditorContentItemChunks,
  isPhiEditorTextDirty,
  listPhiEditorPublishTexts,
  listPhiEditorSubmitTexts,
  listPhiEditorTextsByOthers,
  type PhiEditorPageText,
  type PhiEditorPageTextValue,
} from "./model";
import {
  fetchPhiEditorContentStates,
  savePhiEditorText,
  sendPhiEditorContentItems,
  type PhiEditorTextPlace,
} from "./requests";

type PhiEditorPageTextsContextValue = {
  labels: PhiEditorPagesLabels;
  texts: ReadonlyMap<string, PhiEditorPageText>;
  busy: boolean;
  setValue: (instanceId: string, value: PhiEditorPageTextValue) => void;
  useTheirs: (instanceId: string) => void;
  keepMine: (instanceId: string) => void;
};

const PhiEditorPageTextsContext = createContext<PhiEditorPageTextsContextValue | null>(null);

/*
 * The canvas is drawn inside the workspace's own Page: nothing of it may stick, stand fixed or be layered
 * over the controls above it, so a Shell is its Regions one below the other. The toolbar is what sticks.
 */
const PHI_EDITOR_PAGES_CSS = `
.phi-editor-pages__canvas { position: relative; z-index: 0; isolation: isolate; width: 100%; min-width: 0; }
.phi-editor-pages__canvas .phi-cms-region-shell {
  position: relative !important;
  inset: auto !important;
  z-index: auto !important;
  height: auto !important;
  margin-block: 0 !important;
}
/* A header's row has no room for a placeholder's explanation: it would squeeze its neighbours to a letter. */
.phi-editor-pages__canvas--shell .phi-widget-preview-fallback > :not(:first-child),
.phi-editor-pages__canvas--shell .phi-widget-preview-fallback > :first-child > :not(:first-child) {
  display: none;
}
.phi-editor-pages__canvas--shell [data-phi-slot-child-frame]:has(> .phi-widget-preview-fallback) {
  min-width: min(8rem, 100%);
}
.phi-editor-pages__toolbar {
  position: sticky;
  top: 0;
  z-index: 10;
  padding: 8px;
  border-radius: 8px;
  background: ${PHI_COLOR.bgElevated};
}
`;

/* A hidden mark beside a drawn Widget: the box that frames the Widget answers nothing. */
function makePhiEditorFrameInert(mark: HTMLElement | null) {
  const frame = mark?.parentElement;
  if (!frame) return undefined;
  frame.inert = true;
  return () => {
    frame.inert = false;
  };
}

/*
 * The toolbar sticks under the Page's Header, wherever that ends right now. Measured here rather than by
 * the Shell's own reader, which would count the header bands the canvas draws as well.
 */
function placePhiEditorToolbar(toolbar: HTMLElement | null) {
  const shell = toolbar?.closest("[data-phi-shell-layout]");
  if (!toolbar || !shell) return undefined;
  const place = () => {
    let bottom = 0;
    for (const band of shell.querySelectorAll('[data-phi-region-key^="header_"]:not([hidden])')) {
      if (band.closest(".phi-editor-pages__canvas")) continue;
      bottom = Math.max(bottom, band.getBoundingClientRect().bottom);
    }
    toolbar.style.top = `${Math.round(bottom)}px`;
  };
  place();
  window.addEventListener("scroll", place, { passive: true });
  window.addEventListener("resize", place);
  return () => {
    window.removeEventListener("scroll", place);
    window.removeEventListener("resize", place);
  };
}

/**
 * A Widget with no text of its own, as the canvas shows it: inert, and named in its place where drawing
 * it fails in the browser. No element stands around it, or the slot's own rules would no longer reach it.
 */
export class PhiEditorInertWidget extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return (
      <>
        {this.state.failed ? this.props.fallback : this.props.children}
        <span ref={makePhiEditorFrameInert} style={{ display: "none" }} />
      </>
    );
  }
}

/** The frame around a bound Widget on the canvas: its text as a field, and nothing else of the Widget. */
export function PhiEditorTextFrame({ instanceId }: { instanceId: string }) {
  const context = useContext(PhiEditorPageTextsContext);
  const locale = usePhiIntlLocale();
  const timeZone = usePhiIntlTimeZone();
  const text = context?.texts.get(instanceId);
  if (!context || !text) return null;
  const { labels, busy } = context;
  const conflict = text.conflict;
  return (
    <div
      data-phi-editor-text={instanceId}
      style={{ outline: "1px dashed var(--phi-color-border, rgba(0, 0, 0, 0.2))", outlineOffset: 2, width: "100%", minWidth: 0 }}
    >
      <PhiEditorTextField
        key={`${instanceId}:${text.reloadKey}`}
        text={text}
        labels={labels}
        disabled={busy}
        onChange={(value) => context.setValue(instanceId, value)}
      />
      {text.withdrawn ? <PhiTypographyControl type="secondary">{labels.withdrawn}</PhiTypographyControl> : null}
      {conflict ? (
        <PhiFlexControl orientation="vertical" gap={4}>
          <PhiAlertControl
            level="warning"
            title={labels.changedBy
              .replace("%1", conflict.writtenBy?.name || labels.unknownWriter)
              .replace("%2", formatPhiDateTime(conflict.writtenAt, locale, timeZone))}
            description={text.storage === "asset"
              ? null
              : toPhiCmsTextWords(String(conflict.value ?? ""), text.storage)}
          />
          <PhiFlexControl gap={8}>
            <PhiButtonControl size="small" label={labels.useTheirs} disabled={busy} onClick={() => context.useTheirs(instanceId)} />
            <PhiButtonControl size="small" label={labels.keepMine} disabled={busy} onClick={() => context.keepMine(instanceId)} />
          </PhiFlexControl>
        </PhiFlexControl>
      ) : null}
    </div>
  );
}

type PhiEditorNotice = {
  level: "success" | "info" | "warning" | "error";
  title: string;
  description?: string;
  /** Said while a conflict stands, and gone once every one is resolved. */
  conflicts?: true;
};

type PhiEditorQuestion = {
  texts: readonly PhiEditorPageText[];
  answer: (answer: "all" | "without" | "cancel") => void;
};

export type PhiEditorPagesWorkspaceClientProps = {
  labels: PhiEditorPagesLabels;
  releaseLabels: PhiReleaseLabels;
  toolsLabels: PhiAuthoringToolsLabels;
  mediaLabels: PhiAssetWidgetLabels;
  area: string;
  areaOptions: readonly { value: string; label: string }[];
  /** `null` where the address names a Page the Area does not have. */
  pageValue: string | null;
  pageOptions: readonly { value: string; label: string }[];
  texts: readonly PhiEditorPageText[];
  place: PhiEditorTextPlace;
  notPublished: boolean;
  /** Said where the Page is shown as its Module ships it. */
  shippedNotes: readonly string[];
  /** Why the Page could not be read; the picker stays usable. */
  sourceError: string | null;
  publishes: boolean;
  pickerProviderKeys: readonly PhiRuntimeDataProviderKey[];
  /** The Page as it is laid out, drawn on the server; its bound Widgets are `PhiEditorTextFrame`s. */
  canvas: ReactNode;
  /** The bound Widgets the canvas does not draw (a dialog, a Sider of the Shell). */
  offCanvasIds: readonly string[];
};

export function PhiEditorPagesWorkspaceClient({
  labels,
  releaseLabels,
  toolsLabels,
  mediaLabels,
  area,
  areaOptions,
  pageValue,
  pageOptions,
  texts: initialTexts,
  place,
  notPublished,
  shippedNotes,
  sourceError,
  publishes,
  pickerProviderKeys,
  canvas,
  offCanvasIds,
}: PhiEditorPagesWorkspaceClientProps) {
  const router = useRouter();
  const locale = usePhiIntlLocale();
  const timeZone = usePhiIntlTimeZone();
  const { confirm, confirmDialog } = usePhiConfirmDialog();
  const [texts, setTexts] = useState(() => new Map(initialTexts.map((text) => [text.instanceId, text])));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<PhiEditorNotice | null>(null);
  const [question, setQuestion] = useState<PhiEditorQuestion | null>(null);
  // What the buttons read: a field that reports on blur is in here before the click that follows it.
  const textsRef = useRef(texts);

  const commit = useCallback((update: (current: Map<string, PhiEditorPageText>) => void) => {
    const next = new Map(textsRef.current);
    update(next);
    textsRef.current = next;
    setTexts(next);
  }, []);

  const change = useCallback((instanceId: string, patch: (text: PhiEditorPageText) => PhiEditorPageText) => {
    commit((next) => {
      const text = next.get(instanceId);
      if (text) next.set(instanceId, patch(text));
    });
  }, [commit]);

  const dirtyCount = [...texts.values()].filter(isPhiEditorTextDirty).length;

  useEffect(() => {
    if (dirtyCount === 0) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyCount]);

  const refresh = useCallback(async () => {
    const states = await fetchPhiEditorContentStates([...textsRef.current.keys()]);
    commit((next) => {
      for (const [instanceId, state] of states) {
        const text = next.get(instanceId);
        if (text) next.set(instanceId, applyPhiEditorContentState(text, state));
      }
    });
  }, [commit]);

  /** Saves the named texts one by one, so one conflict holds back none of the others. */
  const save = useCallback(async (instanceIds: readonly string[]) => {
    let complete = true;
    let conflicted = false;
    let failure: PhiEditorNotice | null = null;
    for (const instanceId of instanceIds) {
      const text = textsRef.current.get(instanceId);
      // A cleared image is saved as "no image"; a text always holds words.
      if (!text || !isPhiEditorTextDirty(text) || (text.value == null && text.storage !== "asset")) continue;
      const result = await savePhiEditorText(text, area, place);
      if (result.kind === "saved") {
        change(instanceId, (current) => ({
          ...current,
          contentId: result.contentId,
          versionId: result.versionId,
          // Words typed while the save ran stay, and stay unsaved.
          value: current.value === text.value ? result.value : current.value,
          savedValue: result.value,
          conflict: null,
        }));
        continue;
      }
      complete = false;
      if (result.kind === "failed") {
        failure = result.sameStart
          ? { level: "error", title: labels.sameStart, description: labels.sameStartHint }
          : { level: "error", title: result.message };
        continue;
      }
      conflicted = true;
      const theirs = (await fetchPhiEditorContentStates([instanceId])).get(instanceId);
      if (theirs) change(instanceId, (current) => ({ ...current, conflict: theirs }));
    }
    if (failure) setNotice(failure);
    else if (conflicted) setNotice({ level: "warning", title: labels.conflicts, conflicts: true });
    return complete;
  }, [area, change, labels.conflicts, labels.sameStart, labels.sameStartHint, place]);

  const run = useCallback(async (act: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    try {
      await act();
    } catch (error) {
      setNotice({ level: "error", title: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  }, []);

  const saveAll = useCallback(async () => {
    const saved = await save([...textsRef.current.keys()]);
    if (textsRef.current.size > 0) await refresh();
    return saved;
  }, [refresh, save]);

  const handleSave = useCallback(() => run(async () => {
    if (![...textsRef.current.values()].some(isPhiEditorTextDirty)) {
      setNotice({ level: "info", title: labels.nothingToSave });
      return;
    }
    if (await saveAll()) setNotice({ level: "success", title: labels.saved });
  }), [labels.nothingToSave, labels.saved, run, saveAll]);

  const send = useCallback(async (act: "submit" | "publish", chosen: readonly PhiEditorPageText[]) => {
    for (const items of buildPhiEditorContentItemChunks(chosen)) {
      const refusal = await sendPhiEditorContentItems(act, items);
      if (refusal) {
        await refresh();
        setNotice({ level: "error", title: refusal });
        return false;
      }
    }
    await refresh();
    return true;
  }, [refresh]);

  const handleSubmit = useCallback(() => run(async () => {
    if (!await saveAll()) return;
    const chosen = listPhiEditorSubmitTexts([...textsRef.current.values()]);
    if (chosen.length === 0) {
      setNotice({ level: "info", title: labels.nothingToSubmit });
      return;
    }
    if (await send("submit", chosen)) setNotice({ level: "success", title: labels.submitted });
  }), [labels.nothingToSubmit, labels.submitted, run, saveAll, send]);

  const handlePublish = useCallback(() => run(async () => {
    if (!await saveAll()) return;
    let chosen = listPhiEditorPublishTexts([...textsRef.current.values()]);
    const others = chosen.length > 0
      ? listPhiEditorTextsByOthers(chosen, await fetchPhiGrantViewerUserId())
      : [];
    if (others.length > 0) {
      const answer = await new Promise<"all" | "without" | "cancel">((resolve) => {
        setQuestion({ texts: others, answer: resolve });
      });
      setQuestion(null);
      if (answer === "cancel") return;
      if (answer === "without") chosen = chosen.filter((text) => !others.includes(text));
    }
    if (chosen.length === 0) {
      setNotice({ level: "info", title: labels.nothingToPublish });
      return;
    }
    if (await send("publish", chosen)) setNotice({ level: "success", title: labels.published });
  }), [labels.nothingToPublish, labels.published, run, saveAll, send]);

  const open = useCallback((nextArea: string, nextPage: string | null) => {
    const params = new URLSearchParams({ [PHI_EDITOR_PAGES_AREA_PARAM]: nextArea });
    if (nextPage) params.set(PHI_EDITOR_PAGES_PAGE_PARAM, nextPage);
    const go = () => router.push(`${PHI_EDITOR_PAGES_PATH}?${params.toString()}`);
    if (![...textsRef.current.values()].some(isPhiEditorTextDirty)) {
      go();
      return;
    }
    confirm({
      title: labels.leaveTitle,
      content: labels.leaveDescription,
      confirmLabel: labels.leaveOk,
      cancelLabel: labels.leaveCancel,
      danger: true,
      onConfirm: go,
    });
  }, [confirm, labels, router]);

  const context = useMemo<PhiEditorPageTextsContextValue>(() => ({
    labels,
    texts,
    busy,
    setValue: (instanceId, value) => {
      if (textsRef.current.get(instanceId)?.value === value) return;
      // What was said about the texts before the change no longer holds; a refusal or a conflict stands.
      setNotice((current) => current?.level === "success" || current?.level === "info" ? null : current);
      change(instanceId, (text) => ({ ...text, value }));
    },
    useTheirs: (instanceId) => change(instanceId, (text) => text.conflict ? {
      ...text,
      value: text.conflict.value,
      savedValue: text.conflict.value,
      versionId: text.conflict.currentVersionId,
      publishedVersionId: text.conflict.publishedVersionId,
      submittedVersionId: text.conflict.submittedVersionId,
      withdrawn: text.conflict.withdrawn,
      writtenBy: text.conflict.writtenBy,
      writtenAt: text.conflict.writtenAt,
      conflict: null,
      reloadKey: text.reloadKey + 1,
    } : text),
    keepMine: (instanceId) => {
      change(instanceId, (text) => text.conflict
        ? { ...text, versionId: text.conflict.currentVersionId, conflict: null }
        : text);
      void run(async () => {
        if (await save([instanceId])) setNotice({ level: "success", title: labels.saved });
        await refresh();
      });
    },
  }), [busy, change, labels, refresh, run, save, texts]);

  const shell = pageValue === PHI_EDITOR_PAGES_SHELL_VALUE;
  const offCanvas = offCanvasIds.filter((instanceId) => texts.has(instanceId));
  const shownNotice = notice?.conflicts && ![...texts.values()].some((text) => text.conflict) ? null : notice;

  return (
    <PhiEditorPageTextsContext.Provider value={context}>
      <PhiAuthoringToolsLabelsProvider labels={toolsLabels}>
        <PhiMediaPickerLabelsProvider labels={mediaLabels}>
          <PhiRuntimeModuleDataProviderClientHost providerKeys={pickerProviderKeys} mode="live">
            <style href="phi-editor-pages-workspace" precedence="default">{PHI_EDITOR_PAGES_CSS}</style>
            <PhiFlexControl orientation="vertical" gap={12} style={{ width: "100%", minWidth: 0 }}>
              <div ref={placePhiEditorToolbar} className="phi-editor-pages__toolbar">
                <PhiFlexControl wrap align="center" gap={8}>
                  <PhiSelectControl
                    ariaLabel={labels.area}
                    value={area}
                    options={areaOptions}
                    fitOptions
                    disabled={busy}
                    onChange={(value) => open(value, null)}
                  />
                  <PhiSelectControl
                    ariaLabel={labels.page}
                    value={pageValue ?? undefined}
                    options={pageOptions}
                    fitOptions
                    disabled={busy}
                    onChange={(value) => open(area, value)}
                  />
                  <PhiButtonControl label={labels.save} icon={<PhiIcon name="save" size="inherit" />} loading={busy && question == null} disabled={busy} onClick={() => void handleSave()} />
                  <PhiButtonControl
                    type="primary"
                    label={publishes ? labels.publish : labels.submit}
                    icon={<PhiIcon name={publishes ? "cloud-upload" : "check"} size="inherit" />}
                    disabled={busy}
                    onClick={() => void (publishes ? handlePublish() : handleSubmit())}
                  />
                  {dirtyCount > 0 ? (
                    <PhiTypographyControl type="secondary">
                      {dirtyCount === 1 ? labels.dirtyOne : labels.dirtyMany.replace("%1", String(dirtyCount))}
                    </PhiTypographyControl>
                  ) : null}
                </PhiFlexControl>
              </div>
              <PhiFlexControl wrap align="center" gap={8}>
                <PhiTypographyControl type="secondary">{labels.hint}</PhiTypographyControl>
                {/*
                  * A tab of its own: following it here would drop what is not saved. Only an anchor opens
                  * one, a route taken in place never does, so the link is said to be `external`.
                  */}
                <PhiButtonControl type="link" label={labels.translations} href="/editor/phis/ui/translations" newTab external />
              </PhiFlexControl>
              {notPublished ? <PhiAlertControl level="info" title={labels.notPublished} /> : null}
              {shownNotice ? (
                <PhiAlertControl
                  level={shownNotice.level}
                  title={shownNotice.title}
                  description={shownNotice.description}
                  dismissible
                  onDismiss={() => setNotice(null)}
                />
              ) : null}
              {pageValue == null ? <PhiAlertControl level="warning" title={labels.pageNotFound} /> : null}
              {sourceError ? <PhiAlertControl level="error" title={sourceError} /> : null}
              {shippedNotes.map((note) => <PhiAlertControl key={note} level="info" title={note} />)}
              {pageValue != null && !sourceError && texts.size === 0 ? <PhiAlertControl level="info" title={labels.noTexts} /> : null}
              <div className={shell ? "phi-editor-pages__canvas phi-editor-pages__canvas--shell" : "phi-editor-pages__canvas"}>
                {canvas}
              </div>
              {offCanvas.length > 0 ? (
                <PhiFlexControl orientation="vertical" gap={12}>
                  <PhiTypographyControl presentation="title" level={2} size={4}>{labels.otherTexts}</PhiTypographyControl>
                  {offCanvas.map((instanceId) => (
                    <PhiFlexControl key={instanceId} orientation="vertical" gap={4}>
                      <PhiTypographyControl type="secondary">{texts.get(instanceId)?.label}</PhiTypographyControl>
                      <PhiEditorTextFrame instanceId={instanceId} />
                    </PhiFlexControl>
                  ))}
                </PhiFlexControl>
              ) : null}
            </PhiFlexControl>
            {confirmDialog}
            <PhiDialogControl
              open={question != null}
              title={question?.texts.length === 1
                ? releaseLabels.othersTitleOne
                : releaseLabels.othersTitleMany.replace("{count}", String(question?.texts.length ?? 0))}
              centered
              actions={question == null ? [] : [
                { key: "cancel", label: releaseLabels.othersCancel, action: "cancel", onClick: () => question.answer("cancel") },
                { key: "without", label: releaseLabels.othersPublishWithout, onClick: () => question.answer("without") },
                { key: "all", label: releaseLabels.othersPublishAll, type: "primary", onClick: () => question.answer("all") },
              ]}
              onDismiss={() => question?.answer("cancel")}
            >
              <PhiFlexControl orientation="vertical" gap={12}>
                {question?.texts.map((text) => (
                  <PhiFlexControl key={text.instanceId} orientation="vertical" gap={0}>
                    <span style={{ overflowWrap: "anywhere" }}>
                      {text.storage === "asset"
                        ? releaseLabels.image
                        : toPhiCmsTextWords(String(text.value ?? ""), text.storage)
                          .slice(0, 200)}
                    </span>
                    <PhiTypographyControl type="secondary">
                      {[
                        text.writtenBy?.name || releaseLabels.unknownWriter,
                        formatPhiDateTime(text.writtenAt, locale, timeZone),
                      ].join(", ")}
                    </PhiTypographyControl>
                  </PhiFlexControl>
                ))}
                <PhiTypographyControl type="secondary">{releaseLabels.othersHint}</PhiTypographyControl>
              </PhiFlexControl>
            </PhiDialogControl>
          </PhiRuntimeModuleDataProviderClientHost>
        </PhiMediaPickerLabelsProvider>
      </PhiAuthoringToolsLabelsProvider>
    </PhiEditorPageTextsContext.Provider>
  );
}
