/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { app } from "electron";

import updater from "./updater";

const logger = new Logger("GForceUpdate");

// Force everyone onto the latest build at launch. Access is baked into each
// build, so without this a removed account could keep its access by sitting on
// an old version. Once updated the new build's hash matches the release, so the
// check passes and there's no relaunch loop. Skipped in dev and when the
// updater is disabled.
if (!IS_DEV && !IS_UPDATER_DISABLED) {
    app.whenReady().then(async () => {
        try {
            if (!await updater.fetchUpdate()) return;
            if (!await updater.applyUpdate()) return;
            logger.info("Applied a forced update, relaunching.");
            app.relaunch();
            app.exit(0);
        } catch (e) {
            logger.error("Failed to force the update", e);
        }
    });
}
