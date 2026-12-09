/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * fallback for `hostUpdateHook.ts`. scans for a newer squirrel sibling
 * `app-VERSION` directory on quit and re-applies the patch there.
 */

import { app } from "electron";
import EventEmitter from "events";
import { dirname, join } from "path";

import { findStaleSibling, patchResourcesDir } from "./applyHostPatch";

function patchLatest() {
    if (process.env.DISABLE_UPDATER_AUTO_PATCHING) return;

    try {
        const stale = findStaleSibling(dirname(process.execPath));
        if (stale) patchResourcesDir(stale, join(__dirname, "patcher.js"));
    } catch (err) {
        console.error("[Equicord] Failed to repatch latest host update", err);
    }
}

if (process.platform === "win32" || process.platform === "linux") {
    EventEmitter.prototype.emit = new Proxy(EventEmitter.prototype.emit, {
        apply(target, thisArg, argArray) {
            if (argArray[0] === "host-updated") {
                patchLatest();
            }

            return Reflect.apply(target, thisArg, argArray);
        },
    });

    // Try to patch latest on before-quit
    // Discord's Win32 updater will call app.quit() on restart and open new version on will-quit
    app.on("before-quit", patchLatest);

    // The two mechanisms above both assume the relaunch goes through Discord's
    // own updater module, either by emitting host-updated or by calling
    // app.quit() (which fires before-quit). A manual "click here to update"
    // toast can instead relaunch through a plain app.relaunch() + app.exit(),
    // which skips both: app.exit() never fires before-quit or will-quit at
    // all. Patching the app methods themselves instead of an event catches
    // every relaunch path regardless of which one Discord used. patchLatest()
    // is a cheap no-op when nothing newer exists, so this is safe to run on
    // every quit, not just update ones.
    const originalRelaunch = app.relaunch.bind(app);
    app.relaunch = options => {
        patchLatest();
        originalRelaunch(options);
    };

    const originalExit = app.exit.bind(app);
    app.exit = exitCode => {
        patchLatest();
        originalExit(exitCode);
    };

    const originalQuit = app.quit.bind(app);
    app.quit = () => {
        patchLatest();
        originalQuit();
    };
}
