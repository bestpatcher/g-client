/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useState, UserStore } from "@webpack/common";

// Real dev build. Gets everything, including the shield and Ghost Method.
const ALLOWED = [
    "279452f14ec755f2bcf1ca5b74b704bd66612f5a8f03cf54eaee84d41186ab51",   // 305480190325424129
    "79f1c43167d6b34b2d13cabee1ce91f99523d4514cb1c92f900e147e03e6e9cf",   // 1320894611572396042
    "deaff5bec51f08055788d8306ce9c4938b5a65316e94f0ddeafa6911b734a4fa",   // 1431755116456706108
    "910be19c4b515f37a6e5e9a98edfc7d3b27c0a1dc0f449f0d6d087beeb166ff0",   // 281767002740359169
    "571c3177fc138842dee1936a4a74feb3ad1b0a5f9513c8ff08b6db533cae7192"    // 1313633542084755579
];

// Looks and behaves like dev build everywhere else, but never gets the
// shield icon or Ghost Method, no matter what. See isAllowed() below.
const FAKE_DEV: string[] = [];

// Everyone who should get the full private client, beyond the dev accounts above.
// Dev accounts are always licensed too, see isLicensed(). The exe tool pushes
// add/remove commits here directly, so this starts empty.
const LICENSED: string[] = [
    "6bd8715624a6fab024964fabecd3553967b7624595c55e0faafcd4d3508f4914",   // 461312221310615552
    "b1b9f8fcbaecc716d33a63a9dfa45fabbdd64457e2a7947eaf7830d7db96486e"   // 766015571044859914
];

// Real dev accounts that should NOT get a specific dev-only feature, even
// though they're otherwise full dev accounts. Keyed per feature so one
// account can be excluded from just one thing without losing the rest of
// dev access. Doesn't apply to fake dev, which never gets these at all.
const NO_GHOST_METHOD: string[] = [];

// Only these real dev accounts can see the Whitelist tab at all.
const WHITELIST_VIEWERS = [
    "279452f14ec755f2bcf1ca5b74b704bd66612f5a8f03cf54eaee84d41186ab51",   // 305480190325424129
    "deaff5bec51f08055788d8306ce9c4938b5a65316e94f0ddeafa6911b734a4fa"    // 1431755116456706108
];

let allowed = false;
let fakeDev = false;
let licensed = false;
let currentHash = "";
// Switching Discord accounts without restarting the client doesn't remount
// the shield button, so it has to be told to re-check access rather than
// only checking once on mount.
const listeners = new Set<() => void>();

// Real dev build only. Use for the shield and anything else that fake dev
// must never get.
export const isRealDev = () => allowed;
// Real dev build OR fake dev build. Use for ordinary dev-only features.
export const isAllowed = () => allowed || fakeDev;
export const isLicensed = () => isAllowed() || licensed;
export const hasGhostMethod = () => allowed && !NO_GHOST_METHOD.includes(currentHash);
export const canViewWhitelist = () => WHITELIST_VIEWERS.includes(currentHash);

export async function checkAccess() {
    const id = new TextEncoder().encode(UserStore.getCurrentUser().id);
    const buf = await crypto.subtle.digest("SHA-256", id);
    const hash = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
    currentHash = hash;
    allowed = ALLOWED.includes(hash);
    fakeDev = FAKE_DEV.includes(hash);
    licensed = LICENSED.includes(hash);
    listeners.forEach(l => l());
}

// Read-only snapshot for the whitelist viewer. Hashes only, there's no way to
// turn a hash back into a user ID or username from in here.
export function getAccessLists() {
    return {
        allowed: [...ALLOWED],
        fakeDev: [...FAKE_DEV],
        licensed: [...LICENSED],
        noGhostMethod: [...NO_GHOST_METHOD],
        currentHash
    };
}

export function resetAccess() {
    allowed = false;
    fakeDev = false;
    licensed = false;
    currentHash = "";
    listeners.forEach(l => l());
}

export function useAccess() {
    const [ok, setOk] = useState(allowed || fakeDev);

    useEffect(() => {
        const update = () => setOk(allowed || fakeDev);
        listeners.add(update);
        checkAccess().then(update);
        return () => void listeners.delete(update);
    }, []);

    return ok;
}

export function useRealDev() {
    const [ok, setOk] = useState(allowed);

    useEffect(() => {
        const update = () => setOk(allowed);
        listeners.add(update);
        checkAccess().then(update);
        return () => void listeners.delete(update);
    }, []);

    return ok;
}

export function useLicense() {
    const [ok, setOk] = useState(allowed || fakeDev || licensed);

    useEffect(() => {
        const update = () => setOk(allowed || fakeDev || licensed);
        listeners.add(update);
        checkAccess().then(update);
        return () => void listeners.delete(update);
    }, []);

    return ok;
}
