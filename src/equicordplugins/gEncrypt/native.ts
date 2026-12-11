/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { BrowserWindow, type IpcMainInvokeEvent } from "electron";

let overlay: BrowserWindow | null = null;
let tracked: BrowserWindow | null = null;
let onBounds: (() => void) | null = null;

// Injected once into the overlay. Draws opaque text boxes at the positions the
// renderer reports, so the person reading sees their real messages while the
// capture (which skips this content-protected window) keeps the "$GMT" beneath.
const DRAW_FN = `window.__gDraw=items=>{const r=document.body;r.textContent="";for(const it of items){const d=document.createElement("div");d.style.cssText="position:absolute;left:"+it.x+"px;top:"+it.y+"px;width:"+it.w+"px;min-height:"+it.h+"px;background:"+it.bg+";color:"+it.fg+";font:"+it.font+";white-space:pre-wrap;word-break:break-word;overflow:hidden;";d.textContent=it.text;r.appendChild(d);}};`;

function findDiscord() {
    return BrowserWindow.getAllWindows().find(w => w.getTitle() === "Discord") ?? BrowserWindow.getFocusedWindow();
}

function teardown() {
    if (tracked && onBounds) {
        tracked.off("move", onBounds);
        tracked.off("resize", onBounds);
    }
    if (overlay && !overlay.isDestroyed()) overlay.destroy();
    overlay = null;
    tracked = null;
    onBounds = null;
}

export async function toggle(_event: IpcMainInvokeEvent, enabled: unknown) {
    if (typeof enabled !== "boolean") return { success: false, error: "Invalid value." };

    if (!enabled) {
        teardown();
        return { success: true };
    }

    if (overlay && !overlay.isDestroyed()) return { success: true };

    const win = findDiscord();
    if (!win) return { success: false, error: "Discord window not found." };

    overlay = new BrowserWindow({
        parent: win,
        frame: false,
        transparent: true,
        resizable: false,
        focusable: false,
        skipTaskbar: true,
        hasShadow: false,
        show: false,
        webPreferences: { sandbox: true }
    });
    tracked = win;

    overlay.setIgnoreMouseEvents(true, { forward: true });
    overlay.setContentProtection(true);
    overlay.setAlwaysOnTop(true, "screen-saver");
    overlay.setBounds(win.getContentBounds());

    onBounds = () => {
        if (overlay && !overlay.isDestroyed() && tracked) overlay.setBounds(tracked.getContentBounds());
    };
    win.on("move", onBounds);
    win.on("resize", onBounds);
    win.once("closed", teardown);

    await overlay.loadURL("data:text/html,<body style='margin:0;overflow:hidden;background:transparent'></body>");
    await overlay.webContents.executeJavaScript(DRAW_FN);
    overlay.showInactive();

    return { success: true };
}

export async function update(_event: IpcMainInvokeEvent, items: unknown) {
    if (!overlay || overlay.isDestroyed() || !Array.isArray(items)) return { success: false };

    const safe = (items as unknown[]).slice(0, 600).map(raw => {
        const o = (raw ?? {}) as Record<string, unknown>;
        return {
            x: Number(o.x) || 0,
            y: Number(o.y) || 0,
            w: Number(o.w) || 0,
            h: Number(o.h) || 0,
            bg: typeof o.bg === "string" ? o.bg.slice(0, 48) : "transparent",
            fg: typeof o.fg === "string" ? o.fg.slice(0, 48) : "#fff",
            font: typeof o.font === "string" ? o.font.slice(0, 160) : "14px sans-serif",
            text: typeof o.text === "string" ? o.text.slice(0, 4000) : ""
        };
    });

    try {
        await overlay.webContents.executeJavaScript(`window.__gDraw&&window.__gDraw(${JSON.stringify(safe)})`);
    } catch {
        return { success: false, error: "Overlay unavailable." };
    }
    return { success: true };
}
