"use client";

/*
 * The Modal itself, behind `PhiModalControl`, which loads this file the first time an Overlay opens.
 * Everything Ant Design's Modal brings -- the dialog, its motion and focus trap -- is paid by the pages
 * that open one, not by every page that could.
 */

import { useEffect, useRef } from "react";
import { Modal } from "antd";

import { PHI_CONTROL, PHI_SPACE } from "../../theme/antd-css-var-contract";
import { resolvePhiMotionDurationMs } from "../../helpers/motion";
import { usePhiConfig } from "../root/phi-config-provider";
import {
  PHI_OVERLAY_DEFAULT_MASK,
  resolvePhiModalGeometry,
  resolvePhiOverlayDismissSource,
  resolvePhiOverlayMaskPresentation,
} from "./phi-overlay-control-contract";
import type { PhiModalControlProps } from "./phi-modal-control";
import { usePhiDialogHeaderTabs } from "../overlays/phi-dialog-header-tabs-context";
import { PhiDialogHeaderControl } from "./phi-dialog-header-control";
import { usePhiHydrated } from "../state/use-phi-hydrated";
import { readPhiReducedMotion } from "../motion/use-phi-reduced-motion";

/** What a dialog opens on: the first thing to type into or choose from, never a button or a hint. */
const PHI_MODAL_FIRST_FIELD_SELECTOR = [
  "input:not([type=hidden]):not(:disabled)",
  "textarea:not(:disabled)",
  "select:not(:disabled)",
  "[contenteditable=true]",
].join(", ");

const PHI_MODAL_TAB_STOP_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not([type=hidden]):not(:disabled)",
  "textarea:not(:disabled)",
  "select:not(:disabled)",
  "[contenteditable=true]",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

/** About a second: a Form that loads its descriptor late still gets the focus, a slower one does not. */
const PHI_MODAL_FIRST_FIELD_MAX_FRAMES = 60;

const PHI_MODAL_HEADER_MIN_BLOCK_SIZE =
  `calc(${PHI_CONTROL.md} + ${PHI_SPACE.xs} + ${PHI_SPACE.xs})`;

export function PhiModalControlAdapter({
  open,
  title,
  header,
  body,
  footer,
  closable = true,
  keyboard = true,
  mask = PHI_OVERLAY_DEFAULT_MASK,
  mountPolicy = "remount",
  centered = false,
  controlSize,
  size,
  minSize,
  maxSize,
  toldSize,
  rootClassName,
  containerStyle,
  onDismiss,
  afterOpenChange,
  panelRef,
  onKeyDown,
}: PhiModalControlProps) {
  const { token } = usePhiConfig();
  const hydrated = usePhiHydrated();
  const geometry = resolvePhiModalGeometry({ size, minSize, maxSize, toldSize, controlSize });
  const blockSize = geometry.blockSize;
  const bodyMeasureRef = useRef<HTMLDivElement | null>(null);
  const bodyContentRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const resizeAnimationRef = useRef<Animation | null>(null);
  useEffect(() => {
    const bodyMeasure = bodyMeasureRef.current;
    const bodyContent = bodyContentRef.current;
    if (!open || !bodyMeasure || !bodyContent || blockSize != null || typeof ResizeObserver === "undefined") {
      return undefined;
    }

    let targetBlockSize = bodyContent.getBoundingClientRect().height;
    const reducedMotion = readPhiReducedMotion();
    const duration = resolvePhiMotionDurationMs(token.motionDurationMid);
    const animateResize = (from: number, to: number) => {
      if (reducedMotion || duration <= 0 || typeof bodyMeasure.animate !== "function") return;
      const animation = bodyMeasure.animate(
        [{ height: `${from}px` }, { height: `${to}px` }],
        { duration, easing: token.motionEaseInOut },
      );
      resizeAnimationRef.current = animation;
      animation.addEventListener("finish", () => {
        if (resizeAnimationRef.current !== animation) return;
        resizeAnimationRef.current = null;
      }, { once: true });
      animation.addEventListener("cancel", () => {
        if (resizeAnimationRef.current === animation) resizeAnimationRef.current = null;
      }, { once: true });
    };
    const observer = new ResizeObserver(() => {
      const nextBlockSize = bodyContent.getBoundingClientRect().height;
      if (Math.abs(nextBlockSize - targetBlockSize) < 1) return;
      const previousBlockSize = resizeAnimationRef.current
        ? bodyMeasure.getBoundingClientRect().height
        : targetBlockSize;
      resizeAnimationRef.current?.cancel();
      targetBlockSize = nextBlockSize;
      animateResize(previousBlockSize, nextBlockSize);
    });
    observer.observe(bodyContent);
    return () => {
      observer.disconnect();
      resizeAnimationRef.current?.cancel();
      resizeAnimationRef.current = null;
    };
  }, [open, blockSize, token.motionDurationMid, token.motionEaseInOut]);
  /*
   * Ant Design's lock moves the focus to the first focusable element, which is the close button, so a
   * dialog with a Form could not be typed into until Tab was pressed. The field may mount a few frames
   * late, and once the person has pressed a key or the pointer the focus is theirs.
   */
  useEffect(() => {
    if (!open) return undefined;
    let frame = 0;
    let frames = 0;
    let settled = false;
    const settle = () => { settled = true; };
    window.addEventListener("keydown", settle, true);
    window.addEventListener("pointerdown", settle, true);
    const tryFocus = () => {
      if (settled) return;
      const content = bodyContentRef.current;
      const field = content?.querySelector<HTMLElement>(PHI_MODAL_FIRST_FIELD_SELECTOR);
      if (field != null && !content?.contains(document.activeElement)) {
        field.focus({ preventScroll: true });
      }
      if (field != null || content?.contains(document.activeElement)) return;
      frames += 1;
      if (frames < PHI_MODAL_FIRST_FIELD_MAX_FRAMES) frame = window.requestAnimationFrame(tryFocus);
    };
    frame = window.requestAnimationFrame(tryFocus);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", settle, true);
      window.removeEventListener("pointerdown", settle, true);
    };
  }, [open]);
  const resolvedMask = resolvePhiOverlayMaskPresentation(mask);
  const headerTabs = usePhiDialogHeaderTabs();
  const renderedTitle = headerTabs && header != null
    ? <PhiDialogHeaderControl title={title} header={header} />
    : header == null ? title : (
    <div
      style={{
        display: "grid",
        minBlockSize: PHI_MODAL_HEADER_MIN_BLOCK_SIZE,
        minWidth: 0,
        position: "relative",
        width: "100%",
      }}
    >
      {header}
      {title == null ? null : (
        <div
          style={{
            insetInlineStart: PHI_SPACE.base,
            minWidth: 0,
            position: "absolute",
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 1,
          }}
        >
          {title}
        </div>
      )}
    </div>
  );
  // The wrapper covers the viewport; letting the pointer through means opening it, not just the mask.
  const passesOutsidePointer = !resolvedMask.capturesOutsidePointer;

  return (
    <Modal
      open={open}
      title={renderedTitle}
      closable={closable}
      keyboard={keyboard}
      mask={resolvedMask.adapterMask}
      destroyOnHidden={mountPolicy === "remount"}
      forceRender={hydrated && mountPolicy === "eager"}
      centered={centered}
      width={geometry.width}
      style={{
        ...(geometry.minWidth == null ? null : { minWidth: geometry.minWidth }),
        maxWidth: geometry.maxWidth,
        transition: `width ${token.motionDurationMid} ${token.motionEaseInOut}`,
      }}
      rootClassName={rootClassName}
      footer={footer ?? null}
      focusable={{ trap: true, focusTriggerAfterClose: true }}
      styles={{
        mask: resolvedMask.maskStyle,
        ...(passesOutsidePointer ? { wrapper: { pointerEvents: "none" as const } } : null),
        container: {
          ...(passesOutsidePointer ? { pointerEvents: "auto" as const } : null),
          display: "flex",
          flexDirection: "column",
          gap: 0,
          ...(blockSize == null ? {} : { blockSize }),
          ...(geometry.minBlockSize == null ? {} : { minBlockSize: geometry.minBlockSize }),
          maxBlockSize: geometry.maxBlockSize,
          overflow: "hidden",
          ...containerStyle,
          padding: 0,
        },
        header: {
          flex: "0 0 auto",
          display: header == null ? "flex" : undefined,
          alignItems: header == null ? "center" : undefined,
          minBlockSize: PHI_MODAL_HEADER_MIN_BLOCK_SIZE,
          marginBlock: 0,
          padding: 0,
          background: "transparent",
        },
        title: header == null
          ? { minWidth: 0, marginInlineStart: PHI_SPACE.base }
          : { width: "100%", minWidth: 0 },
        close: {
          top: PHI_SPACE.xs,
          insetInlineEnd: PHI_SPACE.xs,
        },
        body: {
          flex: "1 1 auto",
          minBlockSize: 0,
          overflowY: "auto",
          scrollbarGutter: "auto",
          padding: 0,
          background: "transparent",
        },
        footer: {
          flex: "0 0 auto",
          padding: 0,
          background: "transparent",
        },
      }}
      onCancel={(event) => onDismiss?.(resolvePhiOverlayDismissSource(event))}
      afterOpenChange={afterOpenChange}
      modalRender={(node) => (
        <div
          ref={(element) => {
            dialogRef.current = element;
            panelRef?.(element);
          }}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={onKeyDown}
        >
          {node}
          {/*
            The dialog is the last thing in the document, so Tab on its last button left the page
            altogether, and antd's lock only took the focus back on the way in. This stop wraps it
            instead: arriving from inside means forward, arriving from outside means Shift+Tab.
          */}
          <span
            tabIndex={0}
            data-phi-modal-focus-wrap="true"
            style={{ position: "fixed", inlineSize: 0, blockSize: 0, overflow: "hidden" }}
            onFocus={(event) => {
              const dialog = dialogRef.current;
              if (dialog == null) return;
              const stops = [...dialog.querySelectorAll<HTMLElement>(PHI_MODAL_TAB_STOP_SELECTOR)]
                .filter((stop) => stop !== event.currentTarget && stop.checkVisibility());
              const forward = event.relatedTarget instanceof Node && dialog.contains(event.relatedTarget);
              (forward ? stops[0] : stops[stops.length - 1])?.focus({ preventScroll: true });
            }}
          />
        </div>
      )}
    >
      <div
        ref={bodyMeasureRef}
        data-phi-modal-body-measure="true"
        style={{
          display: "flow-root",
          minWidth: 0,
          // Contain child margins without making this wrapper a scrollport; sticky descendants use the body's own.
          overflow: "clip",
          width: "100%",
          ...(blockSize == null ? {} : { minBlockSize: "100%" }),
        }}
      >
        <div
          ref={bodyContentRef}
          data-phi-modal-body-content="true"
          style={{ minWidth: 0, width: "100%" }}
        >
          {body}
        </div>
      </div>
    </Modal>
  );
}
