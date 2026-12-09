/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Flex } from "@components/Flex";
import { Heading } from "@components/Heading";
import { debounce } from "@shared/debounce";
import { identity } from "@utils/misc";
import { Margins } from "@utils/margins";
import { RenderModalProps } from "@vencord/discord-types";
import { Checkbox, Modal, Select, showToast, TextInput, UserStore } from "@webpack/common";

import { BADGE_CATALOG, BadgeDef, GIFT_TIERS, NITRO_TIERS } from "./badges";
import { ProfileSource, publishProfile } from "./directory";
import { EMPTY_PROFILE, settings } from "./settings";

const SETTINGS_KEYS = ["profiles"] as const;

// Publishes the current account's fields so other $G/Private clients can see
// them too. Debounced so typing in a text field doesn't fire a request per
// keystroke.
const schedulePublish = debounce(async () => {
    const id = UserStore.getCurrentUser()?.id;
    if (!id) return;
    const profile = settings.store.profiles[id];
    if (!profile) return;
    const result = await publishProfile(id, profile);
    if (!result.ok) {
        showToast({ text: `Custom Profile didn't publish: ${result.reason}`, variant: "critical" });
    }
}, 1200);

function TierSelect({ label, tiers, value, onChange }: { label: string; tiers: BadgeDef[]; value: string; onChange(v: string): void; }) {
    return (
        <div className={Margins.bottom16}>
            <Heading tag="h5" className={Margins.bottom8}>{label}</Heading>
            <Select
                options={[{ value: "", label: "None" }, ...tiers.map(t => ({ value: t.id, label: t.name }))]}
                serialize={identity}
                isSelected={v => v === value}
                select={onChange}
            />
        </div>
    );
}

function Field({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange(v: string): void; }) {
    return (
        <div className={Margins.bottom16}>
            <Heading tag="h5" className={Margins.bottom8}>{label}</Heading>
            <TextInput value={value} onChange={onChange} placeholder={placeholder} />
        </div>
    );
}

export function CustomProfileModal({ modalProps }: { modalProps: RenderModalProps; }) {
    const currentId = UserStore.getCurrentUser()?.id ?? "";
    const { profiles } = settings.use(SETTINGS_KEYS);
    const profile = profiles[currentId] ?? EMPTY_PROFILE;
    const { username, displayName, avatarUrl, bannerUrl, simulateNitro, badges, nitroTier, giftTier } = profile;

    const update = (patch: Partial<ProfileSource>) => {
        settings.store.profiles = { ...settings.store.profiles, [currentId]: { ...profile, ...patch } };
        schedulePublish();
    };

    const toggleBadge = (id: string) => {
        update({ badges: badges.includes(id) ? badges.filter(b => b !== id) : [...badges, id] });
    };

    return (
        <Modal
            {...modalProps}
            size="md"
            title="Custom Profile"
            subtitle="Visible to everyone on $G and Private, not just you. Set per account."
            actions={[
                {
                    text: "Reset",
                    variant: "dangerPrimary",
                    onClick: () => update(EMPTY_PROFILE)
                },
                {
                    text: "Done",
                    variant: "primary",
                    onClick: modalProps.onClose
                }
            ]}
        >
            <Field label="Username" placeholder="Leave blank to use your real username" value={username} onChange={v => update({ username: v })} />
            <Field label="Display name" placeholder="Leave blank to use your real display name" value={displayName} onChange={v => update({ displayName: v })} />
            <Field label="Avatar URL" placeholder="Leave blank to use your real avatar" value={avatarUrl} onChange={v => update({ avatarUrl: v })} />
            <Field label="Banner URL" placeholder="Leave blank to use your real banner" value={bannerUrl} onChange={v => update({ bannerUrl: v })} />

            <Checkbox
                value={simulateNitro}
                onChange={(_event, checked) => update({ simulateNitro: checked })}
                type="row"
                className={Margins.bottom16}
            >
                Simulate Nitro (gradient glow on your name)
            </Checkbox>

            <Heading tag="h5" className={Margins.bottom8}>Badges</Heading>
            <Flex flexDirection="column" gap={4}>
                {BADGE_CATALOG.map(b => (
                    <Checkbox
                        key={b.id}
                        value={badges.includes(b.id)}
                        onChange={() => toggleBadge(b.id)}
                        type="row"
                    >
                        {b.name}
                    </Checkbox>
                ))}
            </Flex>

            <TierSelect label="Nitro badge" tiers={NITRO_TIERS} value={nitroTier} onChange={v => update({ nitroTier: v })} />
            <TierSelect label="Gifting badge" tiers={GIFT_TIERS} value={giftTier} onChange={v => update({ giftTier: v })} />
        </Modal>
    );
}
