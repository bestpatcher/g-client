/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { EquicordDevs } from "@utils/constants";
import { isLicensed } from "@utils/gAccess";
import definePlugin from "@utils/types";
import { Alerts } from "@webpack/common";

let shown = false;

export default definePlugin({
    name: "GWelcome",
    description: "Shows a popup message every time Discord opens, Private and Dev builds only.",
    authors: [EquicordDevs.nobody],
    required: true,
    hidden: true,

    flux: {
        CONNECTION_OPEN() {
            if (shown || !isLicensed()) return;
            shown = true;
            Alerts.show({ title: "$G", body: "clowz made dis bih", confirmText: "OK" });
        }
    }
});
