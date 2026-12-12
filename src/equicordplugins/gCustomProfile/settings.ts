/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { ProfileSource } from "./directory";

export const EMPTY_PROFILE: ProfileSource = {
    username: "",
    displayName: "",
    avatarUrl: "",
    bannerUrl: "",
    simulateNitro: false,
    badges: [],
    nitroTier: "",
    giftTier: "",
    joinDate: "",
    bio: "",
    accentColor: "",
    themeColors: [],
    fakeUserId: "",
    rawBadges: []
};

// Keyed by Discord user ID, since this client gets signed into more than one
// account and a flat store would leak one account's fake profile onto all
// the others.
export const settings = definePluginSettings({
    profiles: { type: OptionType.CUSTOM, default: {} as Record<string, ProfileSource> },
    // Local-only spoofs applied onto other people, keyed by the target's user id.
    // Never published, so only this client sees them.
    localOverrides: { type: OptionType.CUSTOM, default: {} as Record<string, ProfileSource> }
});
