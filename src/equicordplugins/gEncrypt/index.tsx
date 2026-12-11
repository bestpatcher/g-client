/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { EquicordDevs } from "@utils/constants";
import { isAllowed } from "@utils/gAccess";
import definePlugin, { OptionType } from "@utils/types";
import { showToast } from "@webpack/common";

import "./style.css";

import type * as NativeModule from "./native";

const Native = VencordNative.pluginHelpers.GEncrypt as PluginNative<typeof NativeModule>;

export const settings = definePluginSettings({
    enabled: { type: OptionType.CUSTOM, default: false }
});

// Reading rendered message geometry is the whole point here, and there's no
// webpack/React equivalent for a screen rect, so this plugin touches the DOM
// directly on purpose. It stays scoped to measuring message-content nodes.
function resolveBackground() {
    const value = getComputedStyle(document.documentElement).getPropertyValue("--background-primary").trim();
    return value || "#000";
}

function collect() {
    if (!settings.store.enabled) return;

    const nodes = document.querySelectorAll<HTMLElement>('[id^="message-content-"]');
    const bg = resolveBackground();
    const vh = window.innerHeight;
    const items: Array<Record<string, unknown>> = [];

    for (const node of nodes) {
        const rect = node.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > vh || rect.width === 0) continue;
        const style = getComputedStyle(node);
        items.push({
            x: rect.left,
            y: rect.top,
            w: rect.width,
            h: rect.height,
            bg,
            fg: style.color,
            font: style.font || `${style.fontSize} ${style.fontFamily}`,
            text: node.textContent ?? ""
        });
    }

    Native.update(items);
}

let frame = 0;
function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
        frame = 0;
        collect();
    });
}

const observer = new MutationObserver(schedule);

function activate() {
    document.documentElement.classList.add("vc-gencrypt-on");
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    schedule();
}

function deactivate() {
    document.documentElement.classList.remove("vc-gencrypt-on");
    window.removeEventListener("scroll", schedule, { capture: true });
    window.removeEventListener("resize", schedule);
    observer.disconnect();
    if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
    }
}

export async function setEnabled(enabled: boolean) {
    const result = await Native.toggle(enabled);
    if (!result.success) {
        showToast({ text: result.error ?? "Failed to toggle encrypted messages.", variant: "danger" });
        return;
    }
    settings.store.enabled = enabled;
    if (enabled) activate();
    else deactivate();
    showToast({ text: enabled ? "Encrypted messages on, your screen shows $GMT." : "Encrypted messages off.", variant: "success" });
}

export default definePlugin({
    name: "GEncrypt",
    description: "Masks every message as $GMT on screen shares and recordings while you still read the real text.",
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,
    settings,

    start() {
        if (isAllowed() && settings.store.enabled) {
            Native.toggle(true);
            activate();
        }
    },

    stop() {
        deactivate();
        Native.toggle(false);
    },

    setEnabled
});
