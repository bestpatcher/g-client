/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { EquicordDevs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import { Margins } from "@utils/margins";
import definePlugin from "@utils/types";
import { Constants, RestAPI, showToast } from "@webpack/common";

const logger = new Logger("GProfileReset");

function patch(body: Record<string, unknown>) {
    return RestAPI.patch({ url: Constants.Endpoints.USER_PROFILE("@me"), body });
}

// Reset straight through the API instead of the profile editor's save flow,
// which chokes on the pending-changes batch. Clear the theme colors first so
// that always lands, then the banner as best-effort.
async function reset() {
    try {
        await patch({ theme_colors: null });
    } catch (e) {
        logger.error("Failed to reset theme colors", e);
        showToast({ text: "Discord rejected the color reset.", variant: "danger" });
        return;
    }

    try {
        await patch({ banner: null });
    } catch (e) {
        logger.warn("Could not reset banner", e);
    }

    showToast({ text: "Profile colors reset to Discord's default.", variant: "success" });
}

export default definePlugin({
    name: "GProfileReset",
    description: "Adds a button to the profile editor that resets your banner and theme colors to Discord's default.",
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,

    patches: [
        {
            find: "UserProfileModalV2EditingPanel",
            replacement: {
                match: /bannerErrorMessage:\i}\)\]}\):.{0,40}?\),/,
                replace: "$&$self.ResetButton(),"
            }
        }
    ],

    ResetButton() {
        return (
            <ErrorBoundary noop>
                <Button variant="secondary" className={Margins.top8} onClick={reset}>
                    Reset banner and colors
                </Button>
            </ErrorBoundary>
        );
    }
});
