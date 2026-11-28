/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { MessageSendListener } from "@api/MessageEvents";
import { definePluginSettings } from "@api/Settings";
import { EquicordDevs } from "@utils/constants";
import { isAllowed } from "@utils/gAccess";
import definePlugin, { IconComponent, OptionType } from "@utils/types";

const CODE_BLOCK = /```[\s\S]*?```|`[\s\S]*?`/g;
const WORD_START = /(^|\s)([a-zA-Z])/g;

const settings = definePluginSettings({
    enabled: {
        type: OptionType.BOOLEAN,
        description: "Capitalize every word as you type.",
        default: true
    }
});

function titleCase(text: string): string {
    const codeBlocks: string[] = [];
    const stripped = text.replace(CODE_BLOCK, match => {
        codeBlocks.push(match);
        return `\0${codeBlocks.length - 1}\0`;
    });

    const cased = stripped.replace(WORD_START, (_, lead, c) => lead + c.toUpperCase());

    return cased.replace(/\0(\d+)\0/g, (_, i) => codeBlocks[Number(i)]);
}

const onBeforeMessageSend: MessageSendListener = (_channelId, msg) => {
    if (!isAllowed() || !settings.store.enabled || !msg.content) return;
    msg.content = titleCase(msg.content);
};

const TitleCaseIcon: IconComponent = ({ width = 20, height = 20, className }) => (
    <svg width={width} height={height} viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path fill="currentColor" d="M3 17 7.5 5h2L14 17h-2.1l-1.1-3H6.2l-1.1 3H3Zm3.8-4.8h3.4L8.5 7.6 6.8 12.2ZM15 17V9h1.8v.9c.5-.7 1.2-1.1 2.1-1.1 1.7 0 2.6 1.1 2.6 2.9V17h-1.8v-5c0-1-.4-1.6-1.3-1.6-.8 0-1.6.6-1.6 1.8V17H15Z" />
    </svg>
);

const TitleCaseButton: ChatBarButtonFactory = ({ isMainChat }) => {
    const { enabled } = settings.use(["enabled"]);

    if (!isMainChat || !isAllowed()) return null;

    return (
        <ChatBarButton
            tooltip={enabled ? "Auto-capitalize: on" : "Auto-capitalize: off"}
            onClick={() => { settings.store.enabled = !settings.store.enabled; }}
        >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path fill={enabled ? "var(--status-positive)" : "currentColor"} d="M3 17 7.5 5h2L14 17h-2.1l-1.1-3H6.2l-1.1 3H3Zm3.8-4.8h3.4L8.5 7.6 6.8 12.2ZM15 17V9h1.8v.9c.5-.7 1.2-1.1 2.1-1.1 1.7 0 2.6 1.1 2.6 2.9V17h-1.8v-5c0-1-.4-1.6-1.3-1.6-.8 0-1.6.6-1.6 1.8V17H15Z" />
            </svg>
        </ChatBarButton>
    );
};

export default definePlugin({
    name: "GTitleCase",
    description: "Capitalizes the first letter of every word as you type, dev accounts only.",
    dependencies: ["MessageEventsAPI", "ChatInputButtonAPI"],
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,
    settings,

    chatBarButton: {
        icon: TitleCaseIcon,
        render: TitleCaseButton
    },

    onBeforeMessageSend
});
