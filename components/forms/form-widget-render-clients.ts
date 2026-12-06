"use client";

/*
 * The Form Widget's two Render Clients, the frame and the descriptor it frames, as one file for the render client
 * manifest to load both through (`client-manifests/common.ts`).
 *
 * The Widget always draws both, and they share the Form's layout: its responsive tracks and widths, the label's
 * grid range, the Card control. Loaded through an `import()` each, they were two chunk groups, and Turbopack
 * merged that shared code into each of them rather than spend a request on it -- two copies on every page with a
 * Form (contact page, 06.12.2026). One `import()` of this file is one chunk group.
 */
export { PhiFormWidgetFrame } from "./phi-form-widget-frame";
export { PhiFormDescriptorRuntimeClient } from "./form-descriptor-runtime-client";
