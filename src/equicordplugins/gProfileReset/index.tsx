/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { EquicordDevs } from "@utils/constants";
import { Margins } from "@utils/margins";
import definePlugin from "@utils/types";
import { FluxDispatcher, showToast } from "@webpack/common";

function reset(guildId?: string) {
    FluxDispatcher.dispatch({
        type: "USER_PROFILE_SETTINGS_SET_PENDING_CHANGES",
        ...(guildId ? { guildId } : {}),
        pendingBanner: null,
        pendingThemeColors: null,
        pendingAccentColor: null
    });
    showToast({ text: "Banner and colors reset. Hit Save to apply.", variant: "success" });
}

export default definePlugin({
    name: "GProfileReset",
    description: "Adds a button to the profile editor that clears your banner and theme colors back to default.",
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,

    patches: [
        {
            find: "UserProfileModalV2EditingPanel",
            replacement: {
                match: /bannerErrorMessage:\i}\)\]}\):.{0,40}?\),/,
                replace: "$&$self.ResetButton(arguments[0]),"
            }
        }
    ],

    ResetButton(props?: { selectedGuildId?: string; }) {
        return (
            <ErrorBoundary noop>
                <Button variant="secondary" className={Margins.top8} onClick={() => reset(props?.selectedGuildId)}>
                    Reset banner and colors
                </Button>
            </ErrorBoundary>
        );
    }
});
