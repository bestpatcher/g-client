/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2022 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { fetchBuffer, fetchJson } from "@main/utils/http";
import { VENCORD_USER_AGENT } from "@shared/vencordUserAgent";
import { writeFileSync } from "original-fs";

import gitHash from "~git-hash";
import gitRemote from "~git-remote";

import { Updater } from ".";
import { ASAR_FILE } from "./common";

const API_BASE = `https://api.github.com/repos/${gitRemote}`;
let PendingUpdate: string | null = null;

async function githubGet<T = any>(endpoint: string) {
    return fetchJson<T>(API_BASE + endpoint, {
        headers: {
            Accept: "application/vnd.github+json",
            // "All API requests MUST include a valid User-Agent header.
            // Requests with no User-Agent header will be rejected."
            "User-Agent": VENCORD_USER_AGENT
        }
    });
}

// Not /releases/latest: the real build is tagged v2 and published as a
// pre-release, so that endpoint skips it and resolves to the separate
// "retired" release instead, overwriting a working install with its dummy
// asar.
async function getLatestRelease() {
    return githubGet("/releases/tags/v2");
}

// build-g.yml puts the exact commit it built from in the release notes
// ("G client build <hash>"), since the v2 tag's own target commit never
// moves once the release exists, only its uploaded asset does. Comparing
// against that commit instead of raw HEAD matters because HEAD advances on
// every commit to the repo, including ones that never touch src/** (the
// synced profile directory's own auto-commits), so comparing against HEAD
// flagged an update as available forever even when the build hadn't
// changed at all.
function parseReleaseHash(body: string | null | undefined): string | null {
    return /G client build ([0-9a-f]{40})/.exec(body ?? "")?.[1] ?? null;
}

async function listUpdates() {
    const release = await getLatestRelease();
    const releaseHash = parseReleaseHash(release.body);
    if (!releaseHash || releaseHash === gitHash) return [];

    const data = await githubGet(`/compare/${gitHash}...${releaseHash}`);
    return data.commits.map((c: any) => ({
        hash: c.sha,
        author: c.author?.login ?? c.commit?.author?.name ?? "Unknown Author",
        message: c.commit.message.split("\n")[0]
    }));
}

async function fetchUpdate() {
    const release = await getLatestRelease();
    const releaseHash = parseReleaseHash(release.body);
    if (!releaseHash || releaseHash === gitHash) return false;

    const asset = release.assets.find(a => a.name === ASAR_FILE);
    PendingUpdate = asset.browser_download_url;

    return true;
}

async function applyUpdate() {
    if (!PendingUpdate) return true;

    const data = await fetchBuffer(PendingUpdate);
    writeFileSync(__dirname, data, { flush: true });

    PendingUpdate = null;

    return true;
}

const HttpUpdater: Updater = {
    getRepo: async () => `https://github.com/${gitRemote}`,
    listUpdates,
    fetchUpdate,
    applyUpdate
};

export default HttpUpdater;
