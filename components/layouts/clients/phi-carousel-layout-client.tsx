"use client";

import { usePhiConfig } from "../../root/phi-config-provider";
import { useCallback, useMemo } from "react";

import { PhiButtonControl } from "../../controls/phi-button-control";

import type {
  PhiMotionEasing,
  PhiSequenceAnchor,
  PhiSequenceTransition,
} from "../../../helpers/motion";
import { PhiSequenceViewport } from "../../motion/phi-sequence-viewport";
import { usePhiSequenceAutoplay } from "../../motion/use-phi-sequence-autoplay";
import { usePhiSequenceGestures } from "../../motion/use-phi-sequence-gestures";
import { resolvePhiLayoutInset } from "../phi-layout-contract";
import { resolvePhiBaseLayoutChrome } from "../phi-layout-view-model";
import { isRenderablePhiNode } from "../phi-layout-scaffold-utils";
import { PhiLayoutSurfaceBox } from "../phi-layout-surface-box";
import { PhiLayoutAnchoredOverlay } from "./phi-layout-anchored-overlay";
import { PhiSequenceSlotEditor } from "./phi-sequence-slot-editor";
import { usePhiSequenceLayout, type PhiSequenceLayoutProps } from "./use-phi-sequence-layout";
import {
  resolvePhiCarouselCurrentPage,
  resolvePhiCarouselPageStarts,
  resolvePhiCarouselStep,
} from "../phi-carousel-pages";
import { PhiIcon } from "../../shell/phi-icon";

/**
 * A Stack with a wider window.
 *
 * Semantically the two are different acts, which is why they are two entries in the picker rather
 * than one with a switch: a Stack has one slot that is current, and a Carousel has a run of them in
 * view at once. Underneath they are the same three layers -- a viewport that knows children and an
 * index, a sequence that owns the index and its signals, and this, which says what an index means
 * once more than one slot is showing.
 *
 * Two things belong to a Carousel alone. It moves by itself, which a Stack never does, so the timer
 * lives here and writes through the same state a signal writes. And its slots are compacted: a
 * layout has twelve slots whether or not anybody filled them, and an empty one on a Stack is simply
 * never shown, while on a track it would be a gap that scrolls past. Only the filled slots ride the
 * track -- but they keep their slot indices outwards, so a pager Widget still names the slot a
 * person authored rather than a position in a list that changes as slots are filled.
 *
 * Mounting is not offered as a setting. The window already decides what exists, and a Carousel that
 * dropped a slot the moment it left the window would re-run its content every time somebody stepped
 * back. It is fixed to `lazy-keep`: nothing mounts before it is first needed, nothing unmounts until
 * the page goes.
 */

export type PhiCarouselLayoutProps = PhiSequenceLayoutProps & {
  visibleSlots?: number;
  windowAnchor?: PhiSequenceAnchor;
  transition?: PhiSequenceTransition;
  transitionDurationMs?: number;
  transitionEasing?: PhiMotionEasing;
  slotGap?: number | string;
  loop?: boolean;
  controls?: "none" | "arrows" | "dots" | "both";
  /**
   * The words a screen reader says on the arrows.
   *
   * Passed in rather than translated here: a Layout client has no translation of its own, and the
   * dots need none -- they are named after the slots, which carry whatever the person who authored
   * them wrote.
   */
  controlLabels?: { previous?: string; next?: string; pause?: string; play?: string; region?: string };
  /** Absent or zero means it does not move on its own. */
  autoplayMs?: number;
  lookahead?: number;
};

export function PhiCarouselLayout({
  slots,
  slotKeys,
  slotMeta,
  defaultActiveSlotKey,
  visibleSlots = 1,
  windowAnchor = "start",
  transition = "slide",
  transitionDurationMs,
  transitionEasing,
  slotGap = 0,
  loop = false,
  controls = "arrows",
  controlLabels,
  autoplayMs = 0,
  lookahead = 1,
  slotAnchor = "center",
  ...layoutProps
}: PhiCarouselLayoutProps) {
  const { token } = usePhiConfig();
  const {
    blockId,
    layoutKind,
    style,
    isEditMode,
    storedChrome,
    activeIndex,
    setActiveIndex,
    slotMeta: resolvedSlotMeta,
    editor,
  } = usePhiSequenceLayout({
    slots,
    slotKeys,
    slotMeta,
    defaultActiveSlotKey,
    defaultLayoutKind: "carousel",
    layoutProps,
  });

  /*
   * The filled slots, in order, and the slot index each of them came from.
   *
   * Everything outwards -- the signals, the pager Widgets, the Inspector -- speaks slot indices,
   * because that is what a person authored. Everything on the track speaks positions. This is the
   * only place the two meet.
   */
  const track = useMemo(
    () => slots
      .map((slot, slotIndex) => ({ slot, slotIndex }))
      .filter((entry) => isRenderablePhiNode(entry.slot)),
    [slots],
  );
  // The first filled slot at or after the one the sequence points at, so an index that lands on an
  // empty slot moves forward to the next real one rather than back to the beginning.
  const nextFilled = track.findIndex((entry) => entry.slotIndex >= activeIndex);
  const trackIndex = nextFilled >= 0 ? nextFilled : Math.max(track.length - 1, 0);
  const span = Math.min(Math.max(visibleSlots, 1), Math.max(track.length, 1));
  // Where the window stops: a window at a time, and the last window rather than the last slot -- past
  // it the window would hang off the end. The arrows, the dots and the timer all read this one list.
  const pageStarts = useMemo(
    () => resolvePhiCarouselPageStarts(track.length, span),
    [span, track.length],
  );
  const lastTrackStart = pageStarts[pageStarts.length - 1] ?? 0;

  const stepTo = useCallback((nextTrackIndex: number) => {
    const entry = track[nextTrackIndex];
    if (entry) setActiveIndex(entry.slotIndex);
  }, [setActiveIndex, track]);

  const step = useCallback(
    (direction: 1 | -1) => stepTo(resolvePhiCarouselStep(pageStarts, trackIndex, direction, loop)),
    [loop, pageStarts, stepTo, trackIndex],
  );

  const advance = useCallback(() => step(1), [step]);

  // Movement nobody asked for, and every way to decline it, shared with the Gallery (`components/motion`).
  const autoplay = usePhiSequenceAutoplay({
    intervalMs: autoplayMs,
    active: !isEditMode && track.length > span,
    advance,
  });
  // A step somebody took: the next automatic one is a whole interval away again.
  const stepByHand = useCallback((direction: 1 | -1) => {
    step(direction);
    autoplay.restart();
  }, [autoplay, step]);
  const gestures = usePhiSequenceGestures({ step: stepByHand });

  if (isEditMode) {
    return <PhiSequenceSlotEditor {...editor} slotNoun="carousel slot" />;
  }

  const resolvedLayoutInset = resolvePhiLayoutInset(storedChrome);
  const resolvedChrome = resolvePhiBaseLayoutChrome(storedChrome);
  /*
   * One dot per window, not per slot: with a wide window the slots move a window at a time, so a dot
   * per slot would offer positions the Carousel never stops at. Each is named after the first slot it
   * brings into view -- the label a person gave the block, which needs no translating. The last dot's
   * window is the last window, so that first slot is not always a multiple of the window.
   */
  const pageCount = pageStarts.length;
  const currentPage = resolvePhiCarouselCurrentPage(pageStarts, trackIndex);
  const slotLabelAt = (position: number) => {
    const entry = track[position];
    const meta = entry && resolvedSlotMeta.find((candidate) => candidate.index === entry.slotIndex);
    return meta?.label ?? `Slot ${position + 1}`;
  };
  const showArrows = (controls === "arrows" || controls === "both") && track.length > span;
  const showDots = (controls === "dots" || controls === "both") && pageCount > 1;
  const atStart = trackIndex <= 0;
  const atEnd = trackIndex >= lastTrackStart;

  return (
    <PhiLayoutSurfaceBox
      blockId={blockId}
      surface={storedChrome.surface}
      ground={resolvedChrome.ground}
      data-layout-kind={layoutKind}
      data-phi-carousel-transition={transition}
      data-phi-carousel-controls={controls}
      role="region"
      aria-roledescription="carousel"
      aria-label={controlLabels?.region ?? "Carousel"}
      {...autoplay.holdHandlers}
      {...gestures.handlers}
      /*
       * The Layout's own box, named as one: the fill rules address `.phi-layout`
       * (`.phi-slot-child--block-fill > .phi-layout`, styles/layout.css), and this box carried a
       * `height: 100%` of its own instead, so the class was never missed. Without it the box would
       * take the width its frame gives and no height at all.
       */
      className="phi-layout"
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        minHeight: 0,
        boxSizing: "border-box",
        ...gestures.style,
        ...resolvedChrome.style,
        ...style,
      }}
    >
      {/* Announced only while it stands still: a moving sequence read aloud is noise. */}
      <div
        style={{ position: "relative", flex: "1 1 auto", minWidth: 0, minHeight: 0 }}
        aria-live={autoplay.running ? "off" : "polite"}
      >
        <PhiSequenceViewport
          items={track.map((entry) => entry.slot)}
          activeIndex={trackIndex}
          visibleCount={span}
          anchor={windowAnchor}
          transition={transition}
          {...(transitionDurationMs === undefined ? {} : { durationMs: transitionDurationMs })}
          {...(transitionEasing === undefined ? {} : { easing: transitionEasing })}
          lookahead={lookahead}
          gap={slotGap}
          style={{ width: "100%", height: "100%", minHeight: 0 }}
          renderItem={(slot) => (
            <PhiLayoutAnchoredOverlay
              anchor={slotAnchor}
              positionMode="flow"
              fillAvailableInline
              fillAvailableBlock
              inset={resolvedLayoutInset}
            >
              {slot}
            </PhiLayoutAnchoredOverlay>
          )}
        />
        {showArrows ? (
          <>
            <div style={{ position: "absolute", insetBlockStart: "50%", insetInlineStart: token.marginXS, transform: "translateY(-50%)", zIndex: 1 }}>
              <PhiButtonControl
                icon={<PhiIcon name="left" size="inherit" />}
                ariaLabel={controlLabels?.previous ?? "Previous"}
                shape="circle"
                disabled={atStart && !loop}
                onClick={() => stepByHand(-1)}
              />
            </div>
            <div style={{ position: "absolute", insetBlockStart: "50%", insetInlineEnd: token.marginXS, transform: "translateY(-50%)", zIndex: 1 }}>
              <PhiButtonControl
                icon={<PhiIcon name="right" size="inherit" />}
                ariaLabel={controlLabels?.next ?? "Next"}
                shape="circle"
                disabled={atEnd && !loop}
                onClick={() => stepByHand(1)}
              />
            </div>
          </>
        ) : null}
        {autoplay.offered ? (
          // The one stop a finger has: hovering and tabbing are not things a touch screen does.
          <div style={{ position: "absolute", insetBlockEnd: token.marginXS, insetInlineEnd: token.marginXS, zIndex: 1 }}>
            <PhiButtonControl
              icon={<PhiIcon name={autoplay.stopped ? "play-circle" : "pause-circle"} size="inherit" />}
              ariaLabel={autoplay.stopped ? (controlLabels?.play ?? "Play") : (controlLabels?.pause ?? "Pause")}
              ariaPressed={autoplay.stopped}
              shape="circle"
              onClick={autoplay.toggleStopped}
            />
          </div>
        ) : null}
      </div>
      {showDots ? (
        <div role="group" aria-label="Pages" style={{ display: "flex", flex: "0 0 auto", justifyContent: "center", gap: token.marginXXS, paddingBlockStart: token.marginXS }}>
          {Array.from({ length: pageCount }, (_, page) => (
            <button
              key={page}
              type="button"
              aria-label={slotLabelAt(pageStarts[page] ?? 0)}
              aria-current={page === currentPage || undefined}
              onClick={() => {
                stepTo(pageStarts[page] ?? 0);
                autoplay.restart();
              }}
              style={{
                width: page === currentPage ? token.controlHeightXS : token.marginXS,
                height: token.marginXS,
                padding: 0,
                border: "none",
                cursor: "pointer",
                borderRadius: token.borderRadiusSM,
                background: page === currentPage ? token.colorPrimary : token.colorFill,
                transition: `width ${token.motionDurationMid}, background ${token.motionDurationMid}`,
              }}
            />
          ))}
        </div>
      ) : null}
    </PhiLayoutSurfaceBox>
  );
}
