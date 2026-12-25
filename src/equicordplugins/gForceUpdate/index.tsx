/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { EquicordDevs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import { Margins } from "@utils/margins";
import { ModalContent, ModalRoot, ModalSize, openModal } from "@utils/modal";
import { relaunch } from "@utils/native";
import definePlugin from "@utils/types";
import { checkForUpdates, isNewer, update } from "@utils/updater";

const logger = new Logger("GForceUpdate");

async function doUpdate() {
    try {
        await update();
        relaunch();
    } catch (e) {
        logger.error("Failed to apply the forced update", e);
    }
}

function showMandatoryUpdate() {
    // onCloseRequest with no close call makes the modal non-dismissible: escape
    // and backdrop clicks do nothing, and there is no close button.
    openModal(props => (
        <ModalRoot {...props} size={ModalSize.SMALL}>
            <ModalContent>
                <div className={Margins.top16}>
                    <h2 style={{ color: "var(--header-primary)", margin: "0 0 8px", fontSize: 20, fontWeight: 600 }}>
                        Update required
                    </h2>
                    <p style={{ color: "var(--text-normal)", margin: "0 0 16px", lineHeight: 1.4 }}>
                        A required update for the client is available. You need to update to keep using it.
                    </p>
                    <Button variant="primary" onClick={doUpdate}>
                        Update and restart
                    </Button>
                </div>
            </ModalContent>
        </ModalRoot>
    ), { onCloseRequest: () => { } });
}

export default definePlugin({
    name: "GForceUpdate",
    description: "Blocks the client with a mandatory update prompt when a new build is available.",
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,

    async start() {
        try {
            const outdated = await checkForUpdates();
            if (outdated && !isNewer) showMandatoryUpdate();
        } catch (e) {
            logger.error("Failed to check for updates", e);
        }
    }
});
