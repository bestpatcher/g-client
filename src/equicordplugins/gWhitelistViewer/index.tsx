/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { SettingsTab, wrapTab } from "@components/settings/tabs/BaseTab";
import SettingsPlugin from "@plugins/_core/settings";
import { EquicordDevs } from "@utils/constants";
import { canViewWhitelist, getAccessLists } from "@utils/gAccess";
import { Margins } from "@utils/margins";
import { removeFromArray } from "@utils/misc";
import definePlugin from "@utils/types";

function ListIcon(props: { width?: number; height?: number; }) {
    return (
        <svg width={props.width ?? 16} height={props.height ?? 16} viewBox="0 0 24 24" fill="currentColor">
            <path d="M4 5h2v2H4V5Zm4 0h12v2H8V5ZM4 11h2v2H4v-2Zm4 0h12v2H8v-2ZM4 17h2v2H4v-2Zm4 0h12v2H8v-2Z" />
        </svg>
    );
}

function HashRow({ hash, you }: { hash: string; you: boolean; }) {
    return (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", fontFamily: "monospace", fontSize: 12 }}>
            <span style={{ opacity: 0.8, wordBreak: "break-all" }}>{hash}</span>
            {you && <span style={{ opacity: 0.6, fontFamily: "var(--font-primary)", fontSize: 12, flexShrink: 0 }}>(you)</span>}
        </div>
    );
}

function Section({ title, hashes, currentHash }: { title: string; hashes: string[]; currentHash: string; }) {
    return (
        <div className={Margins.bottom16}>
            <Heading tag="h5" className={Margins.bottom8}>{title} ({hashes.length})</Heading>
            {hashes.length === 0
                ? <Paragraph style={{ opacity: 0.6 }}>Nobody here.</Paragraph>
                : hashes.map(h => <HashRow key={h} hash={h} you={h === currentHash} />)}
        </div>
    );
}

function WhitelistViewerTab() {
    const { allowed, fakeDev, licensed, noGhostMethod, currentHash } = getAccessLists();

    return (
        <SettingsTab title="Whitelist">
            <Paragraph className={Margins.bottom16} style={{ opacity: 0.7 }}>
                These are stored as one-way hashes of Discord user IDs, so there are no
                usernames to show here, just whether a hash matches your own account.
            </Paragraph>
            <Section title="Dev build" hashes={allowed} currentHash={currentHash} />
            <Section title="Fake Dev Build" hashes={fakeDev} currentHash={currentHash} />
            <Section title="Private Client" hashes={licensed} currentHash={currentHash} />
            <Section title="No Ghost Method" hashes={noGhostMethod} currentHash={currentHash} />
        </SettingsTab>
    );
}

export default definePlugin({
    name: "GWhitelistViewer",
    description: "Adds a Whitelist tab showing the current dev/private access lists, restricted to a couple of real dev accounts.",
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,

    start() {
        if (!canViewWhitelist()) return;
        SettingsPlugin.customEntries.push({
            key: "equicord_whitelist_viewer",
            title: "Whitelist",
            Component: wrapTab(WhitelistViewerTab, "GWhitelistViewer"),
            Icon: ListIcon,
        });
    },

    stop() {
        removeFromArray(SettingsPlugin.customEntries, (e: any) => e.key === "equicord_whitelist_viewer");
    }
});
