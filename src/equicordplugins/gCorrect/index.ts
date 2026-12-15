/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { EquicordDevs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";

const settings = definePluginSettings({
    custom: {
        type: OptionType.STRING,
        description: "Your own corrections, one per line as wrong=right (e.g. teh=the).",
        default: "",
        multiline: true
    }
});

// Only unambiguous fixes. Words that are also valid on their own (were, well,
// id, ill, its, wed, shell, hell) are deliberately left out.
const CORRECTIONS: Record<string, string> = {
    i: "I",
    im: "I'm", ive: "I've",
    youre: "you're", youve: "you've", youll: "you'll", youd: "you'd",
    theyre: "they're", theyve: "they've", theyll: "they'll", theyd: "they'd",
    weve: "we've", werent: "weren't",
    cant: "can't", dont: "don't", doesnt: "doesn't", didnt: "didn't",
    wont: "won't", wouldnt: "wouldn't", couldnt: "couldn't", shouldnt: "shouldn't",
    isnt: "isn't", arent: "aren't", wasnt: "wasn't",
    hasnt: "hasn't", havent: "haven't", hadnt: "hadn't",
    shouldve: "should've", couldve: "could've", wouldve: "would've", mustve: "must've",
    thats: "that's", whats: "what's", whos: "who's", wheres: "where's", hows: "how's",
    heres: "here's", theres: "there's", lets: "let's",
    hes: "he's", shes: "she's", whatre: "what're", yall: "y'all"
};

function applyCustom() {
    const map = { ...CORRECTIONS };
    for (const line of settings.store.custom.split("\n")) {
        const [wrong, right] = line.split("=");
        if (wrong?.trim() && right?.trim()) map[wrong.trim().toLowerCase()] = right.trim();
    }
    return map;
}

const SKIP_OR_WORD = /(```[\s\S]*?```|`[^`]*`|https?:\/\/\S+|<@!?\d+>|<#\d+>|<a?:\w+:\d+>|:\w+:)|([A-Za-z']+)/g;

function correct(text: string): string {
    const map = applyCustom();
    return text.replace(SKIP_OR_WORD, (match, skip, word) => {
        if (skip) return skip;
        if (!word) return match;

        const replacement = map[word.toLowerCase()];
        if (!replacement) return word;

        if (word[0] === word[0].toUpperCase() && replacement[0] === replacement[0].toLowerCase())
            return replacement[0].toUpperCase() + replacement.slice(1);
        return replacement;
    });
}

export default definePlugin({
    name: "GCorrect",
    description: "Fixes common contractions and typos as you send, like youre to you're and cant to can't.",
    authors: [EquicordDevs.nobody],
    enabledByDefault: true,
    settings,

    onBeforeMessageSend(_channelId, message) {
        if (message.content) message.content = correct(message.content);
    },

    onBeforeMessageEdit(_channelId, _messageId, message) {
        if (message.content) message.content = correct(message.content);
    }
});
