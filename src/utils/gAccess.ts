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
    "c233e84e91ab04150123c7652332a8bc3aa01883ae33ae19f020278832fb2051"
];

// Everyone who should get the full private client, beyond the dev accounts above.
// Dev accounts are always licensed too, see isLicensed(). The exe tool pushes
// add/remove commits here directly, so this starts empty.
const LICENSED: string[] = [
    "d8918cdc8a69cc35e9cca1fcd5240b55008b81949c097a4a7e172b175cf28191",
    "a16e69db7de77cd93c957050e8f81aedf1389f849d636ff8043f84d07167f2cd",
    "4690e2f1d071d38be23c70b4951ec6f2f37ed7e12dbd310fa8f00c352f6e53f2",
    "c7b920308fb5e30c4afa49a55061ea43b6878e8b8d0a3aad860657eccc40bdf7",
    "7b1b21a088178f8a858e8f9919576ddbfab0c3ffa4d104b5b51fc5588e7ba976",
    "d8a7056cef8461b0a4caeeb69f7bc67957d81b6b106bc797850bdefd82c5ea74",
    "7b0bb5530ee66019817b892b6a35e002767ff32881022919da3ecb1bef24fd0d",
    "79f1c43167d6b34b2d13cabee1ce91f99523d4514cb1c92f900e147e03e6e9cf",
    "c98e51388354dd0880ed762b319eddf7ecb811c298814016f9ed379c3079cef8",
    "2f9de470e251fe558129cdb7486cc6b3b5ae397d527f1307e3af9f6570a7eea0",
    "c233e84e91ab04150123c7652332a8bc3aa01883ae33ae19f020278832fb2051"
];

let allowed = false;
let licensed = false;
// Switching Discord accounts without restarting the client doesn't remount
// the shield button, so it has to be told to re-check access rather than
// only checking once on mount.
const listeners = new Set<() => void>();

export const isAllowed = () => allowed;
export const isLicensed = () => allowed || licensed;

export async function checkAccess() {
    const id = new TextEncoder().encode(UserStore.getCurrentUser().id);
    const buf = await crypto.subtle.digest("SHA-256", id);
    const hash = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
    allowed = ALLOWED.includes(hash);
    licensed = LICENSED.includes(hash);
    listeners.forEach(l => l());
}

export function resetAccess() {
    allowed = false;
    licensed = false;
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
