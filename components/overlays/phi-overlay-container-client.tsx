"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { PhiCmsInstanceId } from "../../types/cms-instance-id";
import { shouldPhiCmsContentStayMounted } from "../../types/cms-mount-policy";
import {
  parsePhiCmsOverlayConfig,
  resolvePhiCmsOverlayBehaviour,
  type PhiOverlayCloseSource,
  type PhiCmsOverlayType,
} from "../../types/cms-overlay";
import { readPhiControlSize, type PhiControlSize } from "../../types/control";
import { readPhiDimensionValue } from "../../types/dimension";
import type { PhiRenderableBlockSize } from "../../types/renderable-block";
import { resolvePhiCmsContainerSurface } from "../../helpers/cms-container-chrome";
import type { PhiSignal, PhiSignalRoute, PhiSignalScope } from "../../types/signals";
import {
  createPhiSignalAddress,
  findPhiSignalRoutesByCapabilityId,
} from "../../types/signals";
import { readPhiAnnouncedAction } from "../../helpers/announced-action";
import {
  emitPhiSignalCapability,
  usePhiSignalEmitter,
  PhiSignalIdentityProvider,
} from "../runtime/runtime-signal-identity";
import { usePhiSignalListener } from "../runtime/runtime-signal-bus";
import { registerPhiSignalInstance } from "../runtime/runtime-signal-registry";
import { usePhiSignalRuntimePartition } from "../runtime/runtime-signal-partition";
import { usePhiVisualAnchor } from "../runtime/runtime-visual-anchors";
import type { PhiVisualAnchorAddress } from "../../types/visual-anchors";
import { PhiModalControl } from "../controls/phi-modal-control";
import { PhiDrawerControl } from "../controls/phi-drawer-control";
import { PhiAlertControl } from "../controls/phi-alert-control";
import { usePhiOverlayZonesLoaderIfAny } from "./phi-overlay-zones-loader";
import { isPhiDeploymentSkew, reloadOnPhiDeploymentSkew } from "../../helpers/deployment-skew";
import { PhiDialogHeaderTabsProvider } from "./phi-dialog-header-tabs-context";
import { PhiDialogBodyProvider } from "./phi-dialog-body-context";
import { PhiDialogPrimaryProvider, usePhiDialogPrimaryKeyDown } from "./phi-dialog-primary";
import { usePhiOverlayTitle } from "./phi-overlay-title";
import type {
  PhiCmsLoadedOverlayZones,
  PhiCmsOverlayZones,
  PhiCmsOverlayZonesRequest,
} from "../../types/cms-overlay-zones";
import { usePhiPathname } from "../runtime/use-phi-pathname";

export type PhiOverlayContainerClientProps = {
  overlayId: PhiCmsInstanceId;
  overlayType: PhiCmsOverlayType;
  config: Record<string, unknown>;
  signalScope: Extract<PhiSignalScope, "area" | "page">;
  header?: ReactNode;
  body?: ReactNode;
  footer?: ReactNode;
  /**
   * Set instead of the zones while the Overlay has not been opened: what to ask the Site's Server Action
   * for the first time it opens (`types/cms-overlay-zones.ts`).
   */
  deferredZones?: PhiCmsOverlayZonesRequest;
};

type PhiLoadedOverlayZones = {
  /** Which request and which address the zones were rendered for. */
  key: string;
  zones: PhiCmsLoadedOverlayZones;
};

/**
 * The zones could not be had, said in the body where they would have been.
 *
 * Closing the Overlay instead left the visitor with a click that did nothing and a message in a console
 * nobody reads. The shell stays open with the failure in it; closing it forgets the failure, so the next
 * open asks again.
 */
type PhiFailedOverlayZones = {
  key: string;
  failure: string;
};

function renderOverlayZonesFailure(failure: string) {
  return (
    <PhiAlertControl
      level="error"
      title="This content could not be shown."
      description={failure}
    />
  );
}

/** Stands where the body will be while the zones are on their way, so the shell opens at once. */
const PHI_OVERLAY_ZONES_PENDING = (
  <div aria-busy="true" style={{ minBlockSize: "calc(var(--phi-control-height) * 3)" }} />
);

/**
 * Whether an `open` carried on an action channel is meant for this Overlay.
 *
 * A Table announces every action on one channel and names the action in the message, and so does a
 * Collection View (`collection-action`), so an Overlay subscribed to either hears `test` and `delete` as
 * loudly as the one it is for. `openActionKey` is the filter, and it is the same field the Form and
 * Record Widgets read for the same reason.
 *
 * Every other `open` passes untouched: a `dialog` route carries no value and has nothing to match on.
 * An action-shaped `open` without a key opens for nothing rather than for everything -- the quiet failure
 * is a dialog that will not come up, not one that comes up whenever a row is deleted.
 */
function matchesOpenAction(signal: PhiSignal, route: PhiSignalRoute, openActionKey: string | null) {
  const announced = readPhiAnnouncedAction(route.valueSchema, signal.value);
  if (announced === undefined) return true;
  if (!openActionKey) return false;
  return announced?.actionKey === openActionKey;
}

function matchesRoute(signal: PhiSignal, route: PhiSignalRoute) {
  return route.receiver === signal.receiver &&
    route.channel === signal.channel &&
    route.action === signal.action &&
    route.valueType === signal.valueType &&
    route.valueSchema === signal.valueSchema;
}

export function PhiOverlayContainerClient({
  overlayId,
  overlayType,
  config: rawConfig,
  signalScope,
  header,
  body,
  footer,
  deferredZones,
}: PhiOverlayContainerClientProps) {
  const configKey = JSON.stringify(rawConfig);
  const config = useMemo(
    () => parsePhiCmsOverlayConfig(JSON.parse(configKey) as Record<string, unknown>, overlayType),
    [configKey, overlayType],
  );
  const behaviour = useMemo(() => resolvePhiCmsOverlayBehaviour(config), [config]);
  const receiver = useMemo(() => createPhiSignalAddress("cms", overlayId), [overlayId]);
  const signalPartition = usePhiSignalRuntimePartition();
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [runtimeControlSizeOverride, setRuntimeControlSizeOverride] = useState<{
    config: typeof config;
    value: PhiControlSize;
  } | null>(null);
  const [runtimeSizeOverride, setRuntimeSizeOverride] = useState<{
    config: typeof config;
    value: PhiRenderableBlockSize;
  } | null>(null);
  const { title: runtimeTitle, tell: tellTitle, forget: forgetTitle } = usePhiOverlayTitle(config);
  /*
   * Whether work the Overlay holds is under way -- a Form in the Body saving. While it is, a reader's
   * dismissal (close button, mask, Escape) is not taken: closing would abandon the save's answer. A
   * `close` sent on purpose still closes, which is how a Form that went through ends its dialog. Told
   * through the `busy` input by whoever knows, so a dialog needs no Controller to refuse a close.
   */
  const [busy, setBusy] = useState(false);
  const runtimeControlSize = runtimeControlSizeOverride?.config === config
    ? runtimeControlSizeOverride.value
    : null;
  const runtimeSize = runtimeSizeOverride?.config === config
    ? runtimeSizeOverride.value
    : null;
  const emittedOpenRef = useRef(false);
  const openedAtPathname = useRef<string | null>(null);
  const pathname = usePhiPathname();
  const emitSignal = usePhiSignalEmitter(receiver);
  // The Overlay's panel, found by a Tour under the Overlay's own address while it is drawn.
  const panelRef = usePhiVisualAnchor<HTMLElement>(receiver as PhiVisualAnchorAddress);
  const loadZones = usePhiOverlayZonesLoaderIfAny();
  const [loadedZones, setLoadedZones] = useState<PhiLoadedOverlayZones | PhiFailedOverlayZones | null>(null);
  const listenRoutes = useMemo(() => config.signalRoutes?.listens ?? [], [config.signalRoutes?.listens]);

  useEffect(() => registerPhiSignalInstance(signalPartition, {
    address: receiver,
    scope: signalScope,
  }), [receiver, signalPartition, signalScope]);

  const emitOpenChange = useCallback((nextOpen: boolean) => {
    for (const route of findPhiSignalRoutesByCapabilityId(config.signalRoutes?.emits, "openChange")) {
      if (route.receiver == null) continue;
      emitSignal({
        scope: route.scope,
        channel: route.channel,
        action: route.action,
        value: nextOpen,
        valueType: "boolean",
        valueSchema: null,
        receiver: route.receiver,
      });
    }
  }, [config.signalRoutes?.emits, emitSignal]);

  const emitCapability = useCallback((capabilityId: string, value: PhiSignal["value"], correlationId?: string) => {
    emitPhiSignalCapability(emitSignal, config.signalRoutes?.emits, capabilityId, value, correlationId);
  }, [config.signalRoutes?.emits, emitSignal]);

  const updateOpen = useCallback((nextOpen: boolean) => {
    if (nextOpen) setHasOpened(true);
    // A failed load is forgotten on close, so the next open asks the server again.
    if (!nextOpen) setLoadedZones((current) => current && "failure" in current ? null : current);
    // A closed Overlay holds no work; a busy state left behind would refuse the next dismissal.
    if (!nextOpen) setBusy(false);
    // Nor a title told for the opening that ends: the next one starts from its own (`usePhiOverlayTitle`).
    if (!nextOpen) forgetTitle();
    setOpen(nextOpen);
  }, [forgetTitle]);

  /*
   * The zones of a deferred Overlay, asked for when it opens and kept afterwards.
   *
   * Kept per request and address: an Area Overlay outlives client navigations, and its zones were
   * rendered for the page under it -- a link target resolves against it -- so another address asks again
   * the next time it opens. Asking fails into the open shell, which shows the failure in its body; the
   * next open asks again (`PhiFailedOverlayZones`).
   */
  const deferredZonesKey = deferredZones ? `${JSON.stringify(deferredZones)}@${pathname}` : null;
  useEffect(() => {
    if (!open || !deferredZones || !deferredZonesKey || loadedZones?.key === deferredZonesKey) return;
    if (!loadZones) {
      throw new Error("PhiOverlayZonesLoaderProvider is missing from the application Root Layout.");
    }
    let cancelled = false;
    loadZones(deferredZones).then((zones) => {
      if (cancelled) return;
      if (isPhiDeploymentSkew(zones)) {
        // A page of one release, answered by an instance on another: it rendered nothing for this page.
        if (reloadOnPhiDeploymentSkew(zones)) return;
        console.error(`Overlay ${overlayId} belongs to another release of the Site than the one that answered.`);
        setLoadedZones({
          key: deferredZonesKey,
          failure: "This page is out of date. Load it again.",
        });
        return;
      }
      if (!zones) {
        // The server answered, and the answer is that this viewer has no such Overlay to see here.
        console.error(`Overlay ${overlayId} could not be rendered for this viewer.`);
        setLoadedZones({
          key: deferredZonesKey,
          failure: "It is not available to you on this page.",
        });
        return;
      }
      setLoadedZones({ key: deferredZonesKey, zones });
    }, (error: unknown) => {
      if (cancelled) return;
      // A page of one release, answered by an instance on another that no longer has this Action.
      if (reloadOnPhiDeploymentSkew(error)) return;
      console.error(`Overlay ${overlayId} could not be loaded.`, error);
      setLoadedZones({
        key: deferredZonesKey,
        failure: error instanceof Error && error.message ? error.message : "The request failed.",
      });
    });
    return () => {
      cancelled = true;
    };
  }, [deferredZones, deferredZonesKey, loadZones, loadedZones?.key, open, overlayId]);

  useEffect(() => {
    if (emittedOpenRef.current === open) return;
    emittedOpenRef.current = open;
    emitOpenChange(open);
  }, [emitOpenChange, open]);

  /*
   * An Overlay closes when the address underneath it changes.
   *
   * It was opened over a Page, and after a client navigation that Page is no longer there: the Login's
   * own ways out -- "Create account", "Forgot password" -- left the modal standing over the very Page it
   * had just sent the visitor to. An Area Overlay is mounted in the Shell and survives the navigation,
   * so nothing else was going to take it down.
   *
   * Not a close request: by the time this runs the address has already changed, and there is nothing
   * left for a Controller to decide about work that can no longer be finished here. The `openChange`
   * route still carries the new state to whoever declared one.
   *
   * The address is remembered when the Overlay opens rather than compared against the previous render,
   * because an Overlay opened *by* arriving somewhere -- a route that fires as the Page mounts -- would
   * otherwise close itself in the same breath.
   */
  useEffect(() => {
    if (!open) {
      openedAtPathname.current = null;
      return;
    }
    if (openedAtPathname.current == null) {
      openedAtPathname.current = pathname;
      return;
    }
    if (openedAtPathname.current !== pathname) {
      openedAtPathname.current = null;
      updateOpen(false);
    }
  }, [open, pathname, updateOpen]);

  usePhiSignalListener(useCallback((signal) => {
    if (signal.receiver !== receiver && signal.receiver !== "broadcast") return;
    const route = listenRoutes.find((candidate) => matchesRoute(signal, candidate));
    if (!route) return;
    if (route.capabilityId === "open") {
      if (!matchesOpenAction(signal, route, config.openActionKey)) return;
      updateOpen(true);
    } else if (route.capabilityId === "close") {
      updateOpen(false);
    } else if (route.capabilityId === "busy" && signal.valueType === "boolean") {
      setBusy(signal.value === true);
    } else if (route.capabilityId === "toggle") {
      updateOpen(typeof signal.value === "boolean" ? signal.value : !open);
    } else if (route.capabilityId === "title" && signal.valueType === "string") {
      tellTitle(signal.value);
    } else if (route.capabilityId === "controlSize" && overlayType === "modal") {
      const nextControlSize = readPhiControlSize(signal.value);
      if (nextControlSize) {
        setRuntimeControlSizeOverride({ config, value: nextControlSize });
        setRuntimeSizeOverride((current) => {
          const currentSize = current?.config === config ? current.value : null;
          return currentSize?.height == null
            ? null
            : { config, value: { height: currentSize.height } };
        });
      }
    } else if (route.capabilityId === "size" && overlayType === "modal") {
      const nextSize = readPhiDimensionValue(signal.value);
      if (nextSize) setRuntimeSizeOverride({ config, value: nextSize });
    }
  }, [config, listenRoutes, open, overlayType, receiver, tellTitle, updateOpen]), useMemo(() => ({
    scopes: [signalScope],
    receiver,
  }), [receiver, signalScope]), receiver);

  const requestClose = useCallback((source: PhiOverlayCloseSource) => {
    if (busy) return;
    if (config.closeMode === "request") {
      emitCapability("closeRequest", { source });
      return;
    }
    updateOpen(false);
  }, [busy, config.closeMode, emitCapability, updateOpen]);

  // An Overlay's window is simply "open", which is why it can share the rule with a Carousel whose
  // window is several slots wide.
  const shouldRenderContent = shouldPhiCmsContentStayMounted({
    policy: config.mountPolicy,
    insideWindow: open,
    hasEnteredWindow: hasOpened,
  });
  // Enter in a Modal presses the footer's primary button; the footer registers it, the Modal's own box listens.
  const dialogPrimary = usePhiDialogPrimaryKeyDown();
  const renderZone = (zone: ReactNode) => shouldRenderContent && zone != null ? (
    <PhiSignalIdentityProvider value={{ sender: receiver, receiver, scope: signalScope }}>
      {zone}
    </PhiSignalIdentityProvider>
  ) : null;
  const zones: PhiCmsOverlayZones | null = !deferredZones
    ? { header, body, footer }
    : loadedZones && loadedZones.key === deferredZonesKey
      ? "failure" in loadedZones
        ? { header: null, body: renderOverlayZonesFailure(loadedZones.failure), footer: null }
        : loadedZones.zones
      : open ? { header: null, body: PHI_OVERLAY_ZONES_PENDING, footer: null } : null;
  /*
   * The Controllers that came with the zones, mounted for as long as this Overlay is, open or not.
   *
   * Taken from the last load even after a navigation made its zones stale: the next open asks again and
   * the new answer takes their place, while a Controller in the middle of something keeps its state.
   */
  const zoneControllers = loadedZones && "zones" in loadedZones ? loadedZones.zones.controllers : null;
  /*
   * The container draws its Surface through the Drawer or Modal primitive's own box, which has no layer
   * beneath its content to give a softened paint: a `blur` Filter there paints unsoftened, the way every
   * Surface without a ground layer does (LAYOUTING.md, "Background filter").
   */
  const surfaceStyle = { ...resolvePhiCmsContainerSurface(config).style, padding: 0 };

  if (overlayType === "drawer") {
    return (
      <>
      {zoneControllers}
      <PhiDialogHeaderTabsProvider binding={config.headerTabs}>
      <PhiDrawerControl
        open={open}
        title={runtimeTitle}
        header={renderZone(zones?.header)}
        body={renderZone(zones?.body)}
        footer={renderZone(zones?.footer)}
        closable={behaviour.closable}
        keyboard={behaviour.keyboard}
        mask={behaviour.mask}
        mountPolicy={config.mountPolicy}
        placement={config.placement}
        size={config.size}
        minSize={config.minSize}
        maxSize={config.maxSize}
        resizable={behaviour.resizable}
        push={behaviour.push}
        containerStyle={surfaceStyle}
        onDismiss={requestClose}
        panelRef={panelRef}
      />
      </PhiDialogHeaderTabsProvider>
      </>
    );
  }

  return (
    <>
    {zoneControllers}
    <PhiDialogHeaderTabsProvider binding={config.headerTabs}>
    <PhiModalControl
      open={open}
      title={runtimeTitle}
      header={renderZone(zones?.header)}
      body={renderZone(zones?.body == null ? null : <PhiDialogBodyProvider>{zones.body}</PhiDialogBodyProvider>)}
      footer={renderZone(zones?.footer == null ? null : (
        <PhiDialogPrimaryProvider registrar={dialogPrimary.registrar}>{zones.footer}</PhiDialogPrimaryProvider>
      ))}
      closable={behaviour.closable}
      keyboard={behaviour.keyboard}
      mask={behaviour.mask}
      mountPolicy={config.mountPolicy}
      onKeyDown={dialogPrimary.onKeyDown}
      centered={behaviour.centered}
      controlSize={runtimeControlSize ?? config.controlSize}
      size={config.size}
      minSize={config.minSize}
      maxSize={config.maxSize}
      toldSize={runtimeSize}
      containerStyle={surfaceStyle}
      onDismiss={requestClose}
      panelRef={panelRef}
    />
    </PhiDialogHeaderTabsProvider>
    </>
  );
}
