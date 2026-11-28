/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { MessageSendListener } from "@api/MessageEvents";
import { EquicordDevs } from "@utils/constants";
import { isAllowed } from "@utils/gAccess";
import definePlugin from "@utils/types";

const CODE_BLOCK = /```[\s\S]*?```|`[\s\S]*?`/g;
const WORD_START = /(^|\s)([a-zA-Z])/g;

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
    if (!isAllowed() || !msg.content) return;
    msg.content = titleCase(msg.content);
};

export default definePlugin({
    name: "GTitleCase",
    description: "Capitalizes the first letter of every word as you type, dev accounts only.",
    dependencies: ["MessageEventsAPI"],
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,
    onBeforeMessageSend
});
