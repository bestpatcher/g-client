/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { HeaderBarButton } from "@api/HeaderBar";
import { EquicordDevs } from "@utils/constants";
import { copyWithToast } from "@utils/discord";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { FluxDispatcher, RestAPI, showToast, UserStore, useEffect, useState } from "@webpack/common";

const logger = new Logger("GFriendInviteLink");

// Discord's own (undocumented, mobile-only in the official app) friend invite
// link feature. Reuses the same contact-matching endpoint the official
// clients use under the hood to mint one, same mechanism Vencord's old
// upstream FriendInvites plugin used.
const FriendInvites = findByPropsLazy("createFriendInvite");

const FRIENDS_PATH = "/channels/@me";

function useIsOnFriendsPage() {
    const [isFriends, setIsFriends] = useState(() => window.location.pathname === FRIENDS_PATH);

    useEffect(() => {
        const update = () => setIsFriends(window.location.pathname === FRIENDS_PATH);
        FluxDispatcher.subscribe("CHANNEL_SELECT", update);
        return () => FluxDispatcher.unsubscribe("CHANNEL_SELECT", update);
    }, []);

    return isFriends;
}

function timeout(ms: number): Promise<never> {
    return new Promise((_, reject) => setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms));
}

async function createFriendInviteLink(): Promise<string | null> {
    if (!UserStore.getCurrentUser().phone) {
        showToast({ text: "Add a phone number to your account first, Discord requires one for friend invite links.", variant: "critical" });
        return null;
    }

    const contactId = crypto.randomUUID();

    try {
        const res = await Promise.race([
            RestAPI.post({
                url: "/friend-finder/find-friends",
                body: {
                    modified_contacts: { [contactId]: [1, "", ""] },
                    phone_contact_methods_count: 1
                }
            }),
            timeout(10_000)
        ]);

        const suggestion = res.body?.invite_suggestions?.[0];
        if (!suggestion) {
            logger.warn("No invite_suggestions in find-friends response", res.body);
            showToast({ text: "Discord didn't return an invite code, try again in a bit.", variant: "critical" });
            return null;
        }

        const invite = await Promise.race([
            FriendInvites.createFriendInvite({
                code: suggestion[3],
                recipient_phone_number_or_email: contactId,
                contact_visibility: 1,
                filter_visibilities: [],
                filtered_invite_suggestions_index: 1
            }),
            timeout(10_000)
        ]);

        return invite.code as string;
    } catch (e) {
        logger.error("Failed to create a friend invite link", e);
        showToast({ text: "Couldn't create a friend invite link.", variant: "critical" });
        return null;
    }
}

function LinkIcon({ width, height }: { width?: number; height?: number; }) {
    return (
        <svg width={width} height={height} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1ZM8 13h8v-2H8v2Zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5Z" />
        </svg>
    );
}

function FriendInviteLinkButton() {
    const [working, setWorking] = useState(false);

    if (!useIsOnFriendsPage()) return null;

    return (
        <HeaderBarButton
            icon={LinkIcon}
            tooltip={working ? "Creating link..." : "Copy a friend invite link"}
            onClick={async () => {
                if (working) return;
                setWorking(true);
                try {
                    const code = await createFriendInviteLink();
                    if (!code) return;

                    const link = `https://discord.gg/${code}`;
                    try {
                        await copyWithToast(link, "Friend invite link copied!");
                    } catch (e) {
                        logger.error("Generated the link but couldn't copy it", e);
                        showToast({ text: `Couldn't copy, here's your link: ${link}`, variant: "critical" });
                    }
                } finally {
                    setWorking(false);
                }
            }}
        />
    );
}

export default definePlugin({
    name: "GFriendInviteLink",
    description: "Adds a button to the Friends page that copies a friend invite link, like the mobile app has.",
    authors: [EquicordDevs.nobody],
    dependencies: ["HeaderBarAPI"],
    required: true,
    hidden: true,

    headerBarButton: {
        icon: LinkIcon,
        render: FriendInviteLinkButton
    }
});
