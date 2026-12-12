/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";

// GCLIENT_PROFILE_TOKEN on the gmt-license-api Render service. Shipping inside
// the client (unlike ADMIN_TOKEN, which never leaves the separate admin tool)
// means a leaked client leaks this too, so the server caps the blast radius:
// it only accepts a write for a userId whose hash is already in gAccess.ts's
// ALLOWED (dev) array, re-checked live against GitHub on every write.
const API_BASE = "https://gmt-license-api-1.onrender.com";
const PROFILE_TOKEN = "-D6TkPZzFZMdCuXOMSXdqgFPjUWMukRQ";
const REFRESH_INTERVAL_MS = 60 * 1000;

const logger = new Logger("GCustomProfile");

export interface ProfileSource {
    username: string;
    displayName: string;
    avatarUrl: string;
    bannerUrl: string;
    simulateNitro: boolean;
    badges: string[];
    nitroTier: string;
    giftTier: string;
    /** ISO date string. Empty means use the real account creation date. */
    joinDate: string;
    bio: string;
    /** Hex color string like "#5865f2". Empty means no override. */
    accentColor: string;
    /** Profile theme as [primary, secondary] ints. Empty means no override. */
    themeColors: number[];
    /** Id that "Copy User ID" copies for this profile. Empty means the real id. */
    fakeUserId: string;
    /**
     * Real badge icons copied byte for byte from a profile fetched via Copy
     * Profile. Not editable in the Edit tab: Discord's own badge art
     * (Nitro's included) changes over time, and this stays correct through
     * those redesigns since it's the exact icon hash the source account had,
     * not our own guess at what it currently looks like.
     */
    rawBadges: Array<{ icon: string; description: string; }>;
}

let directory: Record<string, ProfileSource> = {};
let intervalId: number | undefined;
let abortController: AbortController | undefined;
let onRefresh: (() => void) | undefined;

export function getRemoteProfile(userId: string): ProfileSource | undefined {
    return directory[userId];
}

// Lets the plugin nudge Discord to re-render profiles once fresh directory data
// lands, so a profile viewed before the sync finished still gets its override.
export function setOnRefresh(cb: () => void) {
    onRefresh = cb;
}

export async function refreshDirectory() {
    abortController?.abort();
    abortController = new AbortController();

    try {
        const res = await fetch(`${API_BASE}/v1/gclient/profiles`, { signal: abortController.signal });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.ok) {
            directory = data.profiles ?? {};
            onRefresh?.();
        }
    } catch (e) {
        logger.warn("Failed to refresh Custom Profile directory", e);
    }
}

export interface PublishResult {
    ok: boolean;
    reason?: string;
}

export async function publishProfile(userId: string, profile: ProfileSource): Promise<PublishResult> {
    try {
        const res = await fetch(`${API_BASE}/v1/gclient/profiles`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-GClient-Profile-Token": PROFILE_TOKEN
            },
            body: JSON.stringify({ userId, profile })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
            const reason = data?.reason ?? `HTTP ${res.status}`;
            logger.warn("Custom Profile publish rejected", reason);
            return { ok: false, reason };
        }
        directory = { ...directory, [userId]: profile };
        return { ok: true };
    } catch (e) {
        logger.warn("Failed to publish Custom Profile", e);
        return { ok: false, reason: e instanceof Error ? e.message : "Network error" };
    }
}

export function startDirectorySync() {
    if (intervalId !== undefined) return;
    refreshDirectory();
    intervalId = setInterval(refreshDirectory, REFRESH_INTERVAL_MS) as unknown as number;
}

export function stopDirectorySync() {
    if (intervalId !== undefined) {
        clearInterval(intervalId);
        intervalId = undefined;
    }
    abortController?.abort();
    directory = {};
}
