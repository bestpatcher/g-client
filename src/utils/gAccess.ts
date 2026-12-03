/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useState, UserStore } from "@webpack/common";

const ALLOWED = [
    "69b26ec34e3114f66916832ff3d83160ed9a9e95d131afbad05e0aa29bbec6d4",
    "fa2efd5c423f48f7e34d3826fc6fd26f0b727dc1f98d9cc52d48c38fb1b8cb33",
    "8ee69c2b9b984a4ef884ad21bd5426e795f1f6597bf9f1cd433482262c326746",
    "d8a7056cef8461b0a4caeeb69f7bc67957d81b6b106bc797850bdefd82c5ea74",
    "79f1c43167d6b34b2d13cabee1ce91f99523d4514cb1c92f900e147e03e6e9cf",
    "a16e69db7de77cd93c957050e8f81aedf1389f849d636ff8043f84d07167f2cd",
    "deaff5bec51f08055788d8306ce9c4938b5a65316e94f0ddeafa6911b734a4fa",
    "c233e84e91ab04150123c7652332a8bc3aa01883ae33ae19f020278832fb2051",
    "c98e51388354dd0880ed762b319eddf7ecb811c298814016f9ed379c3079cef8",
    "2f9de470e251fe558129cdb7486cc6b3b5ae397d527f1307e3af9f6570a7eea0",
    "21b2f2e12c475030de42e1fd28a1369c53eb593ca3dafb50389f717282a53e39",
    "910be19c4b515f37a6e5e9a98edfc7d3b27c0a1dc0f449f0d6d087beeb166ff0"
];

// Everyone who should get the full private client, beyond the dev accounts above.
// Dev accounts are always licensed too, see isLicensed(). The exe tool pushes
// add/remove commits here directly, so this starts empty.
const LICENSED: string[] = [
    "8d3ca22fab6a97c418da1fd01bcf3fa7fdfa85ea5cff2979ab425185d5c1a7f8",
    "b1b9f8fcbaecc716d33a63a9dfa45fabbdd64457e2a7947eaf7830d7db96486e",
    "7b0bb5530ee66019817b892b6a35e002767ff32881022919da3ecb1bef24fd0d",
    "279452f14ec755f2bcf1ca5b74b704bd66612f5a8f03cf54eaee84d41186ab51"
];

// Dev accounts that should NOT get a specific dev-only feature, even though
// they're otherwise full dev accounts. Keyed per feature so one account can
// be excluded from just one thing without losing the rest of dev access.
const NO_GHOST_METHOD: string[] = [
    "2f9de470e251fe558129cdb7486cc6b3b5ae397d527f1307e3af9f6570a7eea0",
    "21b2f2e12c475030de42e1fd28a1369c53eb593ca3dafb50389f717282a53e39"
];

let allowed = false;
let licensed = false;
let currentHash = "";
// Switching Discord accounts without restarting the client doesn't remount
// the shield button, so it has to be told to re-check access rather than
// only checking once on mount.
const listeners = new Set<() => void>();

export const isAllowed = () => allowed;
export const isLicensed = () => allowed || licensed;
export const hasGhostMethod = () => allowed && !NO_GHOST_METHOD.includes(currentHash);

export async function checkAccess() {
    const id = new TextEncoder().encode(UserStore.getCurrentUser().id);
    const buf = await crypto.subtle.digest("SHA-256", id);
    const hash = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
    currentHash = hash;
    allowed = ALLOWED.includes(hash);
    licensed = LICENSED.includes(hash);
    listeners.forEach(l => l());
}

// Read-only snapshot for the whitelist viewer. Hashes only, there's no way to
// turn a hash back into a user ID or username from in here.
export function getAccessLists() {
    return {
        allowed: [...ALLOWED],
        licensed: [...LICENSED],
        noGhostMethod: [...NO_GHOST_METHOD],
        currentHash
    };
}

export function resetAccess() {
    allowed = false;
    licensed = false;
    currentHash = "";
    listeners.forEach(l => l());
}

export function useAccess() {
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
    const [ok, setOk] = useState(allowed || licensed);

    useEffect(() => {
        const update = () => setOk(allowed || licensed);
        listeners.add(update);
        checkAccess().then(update);
        return () => void listeners.delete(update);
    }, []);

    return ok;
}
