"use client";

import { createPhiAuthoringWidgetModule } from "../client-authoring-widget-module";

/**
 * The visitor log contributes no Widgets of its own: its page is Core's Table and Form Widgets. What is
 * left is the Module's Builder entry, which every Module has whether or not it brings Widgets
 * (`validate-runtime-module-manifests.mjs` checks that union).
 */
export default createPhiAuthoringWidgetModule([]);
