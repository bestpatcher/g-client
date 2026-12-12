/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { addProfileBadge, BadgePosition, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { findGroupChildrenByChildId } from "@api/ContextMenu";
import ErrorBoundary from "@components/ErrorBoundary";
import { copyToClipboard } from "@utils/clipboard";
import { EquicordDevs } from "@utils/constants";
import { isAllowed } from "@utils/gAccess";
import definePlugin from "@utils/types";
import { User, UserProfile, UserProfileBase } from "@vencord/discord-types";
import { findStoreLazy } from "@webpack";
import { closeModal, IconUtils, Menu, openModal, SnowflakeUtils, UserProfileStore, UserStore } from "@webpack/common";

import { BADGE_CATALOG, BadgeDef, GIFT_TIERS, NITRO_TIERS } from "./badges";
import { CustomProfileModal } from "./CustomProfileModal";
import { getRemoteProfile, ProfileSource, setOnRefresh, startDirectorySync, stopDirectorySync } from "./directory";
import { EMPTY_PROFILE, settings } from "./settings";

// Switch Accounts reads its rows from here, not from UserStore: it has to know
// about accounts the current session was never signed into, so it keeps its
// own small local cache of { id, username, avatar, ... } instead.
interface CachedAccount { id: string; username: string; [key: string]: unknown; }
const MultiAccountStore = findStoreLazy("MultiAccountStore") as { getUsers(): CachedAccount[]; };

let realGetUser: typeof UserStore.getUser | null = null;
let realGetCurrentUser: typeof UserStore.getCurrentUser | null = null;
let realGetUserAvatarURL: typeof IconUtils.getUserAvatarURL | null = null;
let realGetUserBannerURL: typeof IconUtils.getUserBannerURL | null = null;
let realGetMultiAccountUsers: typeof MultiAccountStore.getUsers | null = null;
let realGetUserProfile: typeof UserProfileStore.getUserProfile | null = null;
let realGetGuildMemberProfile: typeof UserProfileStore.getGuildMemberProfile | null = null;
let realExtractTimestamp: typeof SnowflakeUtils.extractTimestamp | null = null;

const proxyCache = new WeakMap<User, User>();
const accountOverrideCache = new WeakMap<CachedAccount, CachedAccount>();

function isSelf(id: string | undefined) {
    return !!id && !!realGetCurrentUser && realGetCurrentUser()?.id === id;
}

// My own client edits locally for instant preview. Everyone else's fake
// profile (including how OTHER $G/Private clients see mine) comes from the
// synced directory, since this client has no way to locally edit anyone
// else's settings.
function hasAnyOverride(p: ProfileSource): boolean {
    return !!(p.username || p.displayName || p.avatarUrl || p.bannerUrl || p.simulateNitro
        || p.badges.length || p.nitroTier || p.giftTier || p.joinDate || p.bio
        || p.accentColor || p.themeColors.length || p.fakeUserId || p.rawBadges.length);
}

function resolveOverride(userId: string | undefined): ProfileSource | undefined {
    if (!userId) return undefined;
    // A local spoof applied onto this person (dev-only, never published) wins first,
    // then this account's own edits (which fall back to the published directory copy
    // so they survive a reinstall), then whatever the directory has for anyone else.
    const localTarget = isAllowed() ? settings.store.localOverrides[userId] : undefined;
    const localSelf = isSelf(userId) && isAllowed() ? settings.store.profiles[userId] : undefined;
    const raw = localTarget ?? localSelf ?? getRemoteProfile(userId);
    if (!raw) return undefined;
    // Reset stores an all-empty profile; treat that (and empty directory entries)
    // as no override so real badges, Nitro and the rest come back fully.
    // ...EMPTY_PROFILE first so profiles saved before a field like rawBadges
    // existed still get it, instead of crashing on a .length read.
    const resolved = { ...EMPTY_PROFILE, ...raw };
    return hasAnyOverride(resolved) ? resolved : undefined;
}

function overrideUser(user: User): User {
    if (!resolveOverride(user.id)) return user;

    const cached = proxyCache.get(user);
    if (cached) return cached;

    const proxy = new Proxy(user, {
        get(target, prop, _receiver) {
            const source = resolveOverride(target.id);
            if (source) {
                if (prop === "username" && source.username) return source.username;
                if (prop === "globalName" && source.displayName) return source.displayName;
                if (prop === "getAvatarURL" && source.avatarUrl) return () => source.avatarUrl;
                // Just needs to be truthy so whatever reads it decides there
                // is a banner to render at all; IconUtils.getUserBannerURL
                // below is what actually turns it into the real URL.
                if (prop === "banner" && source.bannerUrl) return "gclient-custom-profile";
                if (prop === "displayNameStyles") {
                    return source.simulateNitro ? { colors: [0xff4fd8, 0x3a5fff], effect_id: 0, font_id: 0 } : null;
                }
                // A copied theme only paints if Discord thinks this user can use
                // premium profile customization, so report Nitro when the copy has one.
                if (prop === "premiumType" && (source.simulateNitro || source.themeColors.length)) return 2;
                if (prop === "createdAt" && source.joinDate) return new Date(source.joinDate);
            }
            return Reflect.get(target, prop, target);
        }
    });
    proxyCache.set(user, proxy);
    return proxy;
}

function overrideAccount(account: CachedAccount): CachedAccount {
    const source = resolveOverride(account.id);
    if (!source?.username) return account;

    const cached = accountOverrideCache.get(account);
    if (cached) return cached;

    const overridden = { ...account, username: source.username };
    accountOverrideCache.set(account, overridden);
    return overridden;
}

// Banner, bio, accent color and badges on the full profile popout come from
// here, not from the User object above: UserProfileStore holds its own
// separately fetched record. The banner only needs to be truthy, since the
// real hash never reaches the renderer anyway, every path that turns it
// into a URL goes through the IconUtils.getUserBannerURL override below.
// Badges replace the real array outright rather than appending, since
// Discord's native badge row reads profile.badges directly: appending
// alongside it (the earlier approach, via the Badges API) showed the real
// account's own Nitro badge next to the copied one instead of replacing it.
function overrideProfile<T extends UserProfileBase>(userId: string | undefined, profile: T | null | undefined): T | null | undefined {
    if (!profile) return profile;
    const source = resolveOverride(userId);
    if (!source) return profile;

    const patch: Partial<T> = {};
    if (source.bannerUrl) patch.banner = "gclient-custom-profile" as T["banner"];
    if (source.accentColor) patch.accentColor = parseInt(source.accentColor.replace("#", ""), 16) as T["accentColor"];
    if (source.bio) patch.bio = source.bio as T["bio"];
    if (source.themeColors.length) (patch as Partial<UserProfile> & { themeColors?: number[]; }).themeColors = source.themeColors;
    // Replace the badge row outright, even when the copied account had none, so
    // the real account's own badges (Nitro included) never leak through a copy.
    patch.badges = source.rawBadges.map((b, i) => ({
        id: `gcustomprofile-${i}`,
        description: b.description,
        icon: b.icon
    })) as T["badges"];
    // Drop the real Nitro section unless the copy is meant to show one.
    (patch as Partial<UserProfile>).premiumType = source.simulateNitro || source.themeColors.length ? 2 : 0;
    return { ...profile, ...patch };
}

function applyOverrides() {
    if (realGetUser) return;

    realGetUser = UserStore.getUser.bind(UserStore);
    UserStore.getUser = (id: string) => {
        const user = realGetUser!(id);
        return user ? overrideUser(user) : user;
    };

    realGetCurrentUser = UserStore.getCurrentUser.bind(UserStore);
    UserStore.getCurrentUser = () => {
        const user = realGetCurrentUser!();
        return user ? overrideUser(user) : user;
    };

    realGetUserAvatarURL = IconUtils.getUserAvatarURL.bind(IconUtils);
    IconUtils.getUserAvatarURL = (user, ...rest: unknown[]) => {
        const override = resolveOverride(user?.id);
        if (override?.avatarUrl) return override.avatarUrl;
        return (realGetUserAvatarURL as (...args: unknown[]) => string)(user, ...rest);
    };

    realGetUserBannerURL = IconUtils.getUserBannerURL.bind(IconUtils);
    IconUtils.getUserBannerURL = args => {
        const override = resolveOverride(args?.id);
        if (override?.bannerUrl) return override.bannerUrl;
        return realGetUserBannerURL!(args);
    };

    realGetMultiAccountUsers = MultiAccountStore.getUsers.bind(MultiAccountStore);
    MultiAccountStore.getUsers = () => realGetMultiAccountUsers!().map(overrideAccount);

    realGetUserProfile = UserProfileStore.getUserProfile.bind(UserProfileStore);
    UserProfileStore.getUserProfile = (userId: string) => overrideProfile(userId, realGetUserProfile!(userId)) as UserProfile | undefined;

    realGetGuildMemberProfile = UserProfileStore.getGuildMemberProfile.bind(UserProfileStore);
    UserProfileStore.getGuildMemberProfile = (userId: string, guildId: string | undefined) =>
        overrideProfile(userId, realGetGuildMemberProfile!(userId, guildId)) as UserProfileBase | null;

    // "Member since" on the profile popout is computed straight from the id's
    // snowflake timestamp, not from user.createdAt, so that getter override
    // alone never reached it. Keyed on the snowflake string, so it fakes the
    // join date for our own copies and for profiles applied onto other people.
    realExtractTimestamp = SnowflakeUtils.extractTimestamp.bind(SnowflakeUtils);
    SnowflakeUtils.extractTimestamp = (snowflake: string) => {
        const real = realExtractTimestamp!(snowflake);
        if (!isAllowed()) return real;
        const joinDate = resolveOverride(snowflake)?.joinDate;
        return joinDate ? new Date(joinDate).getTime() : real;
    };
}

function removeOverrides() {
    if (realGetUser) UserStore.getUser = realGetUser;
    if (realGetCurrentUser) UserStore.getCurrentUser = realGetCurrentUser;
    if (realGetUserAvatarURL) IconUtils.getUserAvatarURL = realGetUserAvatarURL;
    if (realGetUserBannerURL) IconUtils.getUserBannerURL = realGetUserBannerURL;
    if (realGetMultiAccountUsers) MultiAccountStore.getUsers = realGetMultiAccountUsers;
    if (realGetUserProfile) UserProfileStore.getUserProfile = realGetUserProfile;
    if (realGetGuildMemberProfile) UserProfileStore.getGuildMemberProfile = realGetGuildMemberProfile;
    if (realExtractTimestamp) SnowflakeUtils.extractTimestamp = realExtractTimestamp;
    realGetUser = realGetCurrentUser = realGetUserAvatarURL = realGetUserBannerURL = null;
    realGetMultiAccountUsers = null;
    realGetUserProfile = realGetGuildMemberProfile = realExtractTimestamp = null;
}

function GemIcon({ name, color }: { name: string; color: string; }) {
    return (
        <svg
            title={name}
            className="vc-gcustomprofile-badge"
            viewBox="0 0 20 20"
            width="20"
            height="20"
        >
            <path
                d="M10 0.5 L19.5 10 L10 19.5 L0.5 10 Z"
                fill={color}
                stroke="rgba(0,0,0,0.25)"
                strokeWidth="0.5"
            />
            <path d="M10 0.5 L19.5 10 L10 10 Z" fill="rgba(255,255,255,0.35)" />
        </svg>
    );
}

function makeBadge(def: BadgeDef, hasBadge: (source: ProfileSource) => boolean): ProfileBadge {
    const displayName = def.displayName ?? def.name;
    const base = {
        id: `gcustomprofile-${def.id}`,
        description: displayName,
        name: displayName,
        infoLabel: def.infoLabel ?? "Discord",
        position: BadgePosition.START,
        shouldShow: ({ userId }: { userId: string; }) => {
            const source = resolveOverride(userId);
            return !!source && hasBadge(source);
        }
    };

    // Real Discord badge: render through the native iconSrc path so it gets
    // Discord's own badge image element, sizing and CSS, identical to a real one.
    if (def.url) {
        return { ...base, iconSrc: def.url };
    }

    // No verified real asset for this one, show a gem placeholder sized to match.
    return { ...base, component: () => <GemIcon name={def.name} color={def.color} /> };
}

// Copied badges (rawBadges) are NOT registered here through the Badges API:
// that would append alongside Discord's native badge row instead of
// replacing it, showing the real account's own Nitro badge next to the
// copied one. They're spliced into profile.badges itself in overrideProfile
// above, so Discord's own native rendering shows only the copied set.
const registeredBadges = [
    ...BADGE_CATALOG.map(def => makeBadge(def, s => s.badges.includes(def.id))),
    ...NITRO_TIERS.map(def => makeBadge(def, s => s.nitroTier === def.id)),
    ...GIFT_TIERS.map(def => makeBadge(def, s => s.giftTier === def.id))
];

// Make "Copy User ID" copy the spoofed id for any profile we override. The child
// id is "devmode-copy-id" or "devmode-copy-id-<id>" depending on the menu, so
// match on the prefix.
function patchCopyUserId(children: Array<React.ReactElement | null>, userId: string | undefined) {
    const fake = resolveOverride(userId)?.fakeUserId;
    if (!fake) return;

    const group = findGroupChildrenByChildId("devmode-copy-id", children, true);
    if (!group) return;

    const index = group.findIndex(c => typeof c?.props?.id === "string" && c.props.id.startsWith("devmode-copy-id"));
    if (index < 0) return;

    const original = group[index];
    if (!original) return;
    group[index] = (
        <Menu.MenuItem
            id={original.props.id}
            label={original.props.label}
            icon={original.props.icon}
            action={() => copyToClipboard(fake)}
        />
    );
}

function openCustomProfileModal() {
    if (!isAllowed()) return;
    const key = openModal(modalProps => (
        <ErrorBoundary noop onError={() => closeModal(key)}>
            <CustomProfileModal modalProps={modalProps} />
        </ErrorBoundary>
    ));
}

export default definePlugin({
    name: "GCustomProfile",
    description: "Lets dev accounts fake their username, avatar, banner, bio, accent color and badges across the whole client.",
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,
    settings,

    // Discord discards a profile's theme colors unless it considers the account
    // themeable (Nitro), so a copied theme never paints on its own. Mark our
    // overridden profiles as themeable and feed the copied colors into the preview.
    patches: [
        {
            find: "}getPreviewThemeColors(",
            replacement: [
                {
                    match: /(}getPreviewThemeColors\(.+?)this\.themeColors/,
                    replace: "$1$self.themeColorsHook(this)",
                    noWarn: true
                },
                {
                    match: /(?<=canEditThemes\(\){return )/,
                    replace: "$self.hasOverrideTheme(this)||"
                }
            ]
        }
    ],

    themeColorsHook(profile: { userId?: string; themeColors?: number[]; }) {
        const source = resolveOverride(profile?.userId);
        return source?.themeColors.length ? source.themeColors : profile?.themeColors;
    },

    hasOverrideTheme(profile: { userId?: string; }) {
        return !!resolveOverride(profile?.userId)?.themeColors.length;
    },

    openModal: openCustomProfileModal,

    contextMenus: {
        "user-context"(children, props: { user?: User; }) { patchCopyUserId(children, props?.user?.id); },
        "user-profile-actions"(children, props: { user?: User; }) { patchCopyUserId(children, props?.user?.id); },
        "user-profile-overflow-menu"(children, props: { user?: User; }) { patchCopyUserId(children, props?.user?.id); }
    },

    start() {
        applyOverrides();
        registeredBadges.forEach(b => addProfileBadge(b));
        setOnRefresh(() => {
            UserStore.emitChange();
            UserProfileStore.emitChange();
        });
        startDirectorySync();
    },

    stop() {
        stopDirectorySync();
        removeOverrides();
        registeredBadges.forEach(b => removeProfileBadge(b));
    }
});
