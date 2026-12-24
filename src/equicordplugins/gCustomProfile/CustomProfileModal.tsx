/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Flex } from "@components/Flex";
import { Heading } from "@components/Heading";
import { debounce } from "@shared/debounce";
import { fetchUserProfile } from "@utils/discord";
import { classes, identity } from "@utils/misc";
import { Margins } from "@utils/margins";
import { RenderModalProps, User, UserProfile } from "@vencord/discord-types";
import { Checkbox, IconUtils, Modal, Select, showToast, TabBar, TextArea, TextInput, useState, UserProfileStore, UserStore } from "@webpack/common";

import { BADGE_CATALOG, BadgeDef, GIFT_TIERS, NITRO_TIERS } from "./badges";
import { getRemoteProfile, ProfileSource, publishProfile } from "./directory";
import { EMPTY_PROFILE, settings } from "./settings";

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

// Only username is exact-match lookups against the client's own user cache
// (people you share a server or DM with), same as how mentions resolve.
// There's no API for Discord to look up an arbitrary username that isn't
// already cached locally.
function findUserByUsername(input: string): User | undefined {
    const trimmed = input.trim().replace(/^@/, "");
    const hashIdx = trimmed.lastIndexOf("#");
    if (hashIdx > 0 && /^\d{4}$/.test(trimmed.slice(hashIdx + 1))) {
        return UserStore.findByTag(trimmed.slice(0, hashIdx), trimmed.slice(hashIdx + 1));
    }
    return UserStore.findByTag(trimmed);
}

// Nitro tier, gift tier and the catalog badge checkboxes are all left
// untouched by a copy: they're our own guesses at what a badge should look
// like, which drift out of date whenever Discord redesigns one (the Nitro
// badge has). profile.badges is Discord's own current badge list for the
// account, icon hash and all, so copying that instead stays correct through
// any redesign without us needing to notice it happened.
// Banner, bio and accent color live on the full profile (UserProfileStore)
// too, not the lightweight User object cached from guild/presence payloads,
// so those fall back to the basic user fields only when no profile could be
// fetched at all.
function profileFromUser(user: User, profile?: UserProfile): ProfileSource {
    const banner = profile?.banner ?? user.banner;
    return {
        username: user.username,
        displayName: user.globalName ?? "",
        avatarUrl: IconUtils.getUserAvatarURL(user, true, 512),
        bannerUrl: banner ? IconUtils.getUserBannerURL({ id: user.id, banner, canAnimate: true, size: 512 }) : "",
        simulateNitro: ((profile?.premiumType ?? user.premiumType) ?? 0) > 0,
        badges: [],
        nitroTier: "",
        giftTier: "",
        joinDate: user.createdAt.toISOString(),
        bio: profile?.bio ?? "",
        accentColor: profile?.accentColor != null ? `#${profile.accentColor.toString(16).padStart(6, "0")}` : "",
        themeColors: (profile as { themeColors?: number[]; } | undefined)?.themeColors?.slice(0, 2) ?? [],
        fakeUserId: user.id,
        rawBadges: profile?.badges?.map(b => ({ icon: b.icon, description: b.description })) ?? []
    };
}

export function CustomProfileModal({ modalProps }: { modalProps: RenderModalProps; }) {
    const currentId = UserStore.getCurrentUser()?.id ?? "";

    // Typing drives this local state directly, not the settings proxy: reading
    // a nested OptionType.CUSTOM object back through settings.use() rewraps it
    // in a fresh Proxy on every access, which was the actual cause of
    // keystrokes not sticking. Settings are still the source of truth; this
    // just reads them once on open and writes back out on every change.
    const [profile, setProfile] = useState<ProfileSource>(() => ({ ...EMPTY_PROFILE, ...(settings.plain.profiles[currentId] ?? getRemoteProfile(currentId)) }));
    const { username, displayName, avatarUrl, bannerUrl, simulateNitro, badges, nitroTier, giftTier, joinDate, bio, accentColor, fakeUserId } = profile;

    const [tab, setTab] = useState<"edit" | "copy">("edit");
    const [copyInput, setCopyInput] = useState("");
    const [sourceInput, setSourceInput] = useState("");
    const [targetInput, setTargetInput] = useState("");

    const update = (patch: Partial<ProfileSource>) => {
        const next = { ...profile, ...patch };
        setProfile(next);
        settings.store.profiles = { ...settings.store.profiles, [currentId]: next };
        schedulePublish();
    };

    const toggleBadge = (id: string) => {
        update({ badges: badges.includes(id) ? badges.filter(b => b !== id) : [...badges, id] });
    };

    const handleCopy = async () => {
        const target = findUserByUsername(copyInput);
        if (!target) {
            showToast({ text: "Couldn't find anyone by that username. They need to be in a server or DM with you.", variant: "critical" });
            return;
        }
        // Banner, bio and accent color aren't on the cached User object, only
        // on the full profile, which may not have been fetched yet.
        const profile = await fetchUserProfile(target.id).catch(() => undefined);
        update(profileFromUser(target, profile));
        setCopyInput("");
        setTab("edit");
        showToast({ text: `Copied ${target.username}'s profile.`, variant: "success" });
    };

    const handleApplyOnto = async () => {
        const source = findUserByUsername(sourceInput);
        const target = findUserByUsername(targetInput);
        if (!source || !target) {
            showToast({ text: "Couldn't find one of those usernames. Both need to share a server or DM with you.", variant: "critical" });
            return;
        }
        const sourceProfile = await fetchUserProfile(source.id).catch(() => undefined);
        settings.store.localOverrides = { ...settings.store.localOverrides, [target.id]: profileFromUser(source, sourceProfile) };
        UserStore.emitChange();
        UserProfileStore.emitChange();
        setSourceInput("");
        setTargetInput("");
        showToast({ text: `${target.username} now shows as ${source.username}, only to you.`, variant: "success" });
    };

    const clearAppliedProfiles = () => {
        settings.store.localOverrides = {};
        UserStore.emitChange();
        UserProfileStore.emitChange();
        showToast({ text: "Cleared every profile you applied onto others.", variant: "success" });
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
            <TabBar type="top" look="brand" className={Margins.bottom16} selectedItem={tab} onItemSelect={setTab}>
                <TabBar.Item key="edit" id="edit">Edit</TabBar.Item>
                <TabBar.Item key="copy" id="copy">Copy Profile</TabBar.Item>
            </TabBar>

            {tab === "copy" ? (
                <>
                    <Field
                        label="Username"
                        placeholder="Their username, e.g. ghost"
                        value={copyInput}
                        onChange={setCopyInput}
                    />
                    <Button variant="primary" onClick={handleCopy} disabled={!copyInput.trim()}>
                        Copy their profile onto mine
                    </Button>

                    <Heading tag="h5" className={classes(Margins.top16, Margins.bottom8)}>Apply onto someone else (only you see this)</Heading>
                    <Field
                        label="Whose profile to copy"
                        placeholder="Source username, e.g. ghost"
                        value={sourceInput}
                        onChange={setSourceInput}
                    />
                    <Field
                        label="Put it onto"
                        placeholder="Target username, e.g. yourfriend"
                        value={targetInput}
                        onChange={setTargetInput}
                    />
                    <Flex>
                        <Button variant="primary" onClick={handleApplyOnto} disabled={!sourceInput.trim() || !targetInput.trim()}>
                            Apply
                        </Button>
                        <Button variant="secondary" onClick={clearAppliedProfiles}>
                            Clear all
                        </Button>
                    </Flex>
                </>
            ) : (
                <>
                    <Field label="Username" placeholder="Leave blank to use your real username" value={username} onChange={v => update({ username: v })} />
                    <Field label="Display name" placeholder="Leave blank to use your real display name" value={displayName} onChange={v => update({ displayName: v })} />
                    <Field label="Avatar URL" placeholder="Leave blank to use your real avatar" value={avatarUrl} onChange={v => update({ avatarUrl: v })} />
                    <Field label="Banner URL" placeholder="Leave blank to use your real banner" value={bannerUrl} onChange={v => update({ bannerUrl: v })} />
                    <Field label="Accent color" placeholder="Leave blank to use your real accent color, e.g. #5865f2" value={accentColor} onChange={v => update({ accentColor: v })} />
                    <Button
                        variant="secondary"
                        className={Margins.bottom8}
                        onClick={() => update({ bannerUrl: "", accentColor: "", themeColors: [] })}
                    >
                        Reset banner and colors
                    </Button>
                    <Field label="Member since" placeholder="Leave blank to use your real account creation date" value={joinDate} onChange={v => update({ joinDate: v })} />
                    <Field label="Copied user ID" placeholder="What Copy User ID should copy, blank for your real id" value={fakeUserId} onChange={v => update({ fakeUserId: v })} />

                    <div className={Margins.bottom16}>
                        <Heading tag="h5" className={Margins.bottom8}>Bio</Heading>
                        <TextArea value={bio} onChange={v => update({ bio: v })} placeholder="Leave blank to use your real bio" />
                    </div>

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
                </>
            )}
        </Modal>
    );
}
