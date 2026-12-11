/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { setStyleClassNames } from "@api/Styles";
import { EquicordDevs } from "@utils/constants";
import definePlugin from "@utils/types";
import { findCssClassesLazy } from "@webpack";

import style from "./style.css?managed";

const callStyles = findCssClassesLazy("callContainer");
// "root" alone is too generic and matches unrelated modules, "idle" is the
// sibling key that narrows it down to the voice call root specifically.
const callRootStyles = findCssClassesLazy("root", "idle");

export default definePlugin({
    name: "GTheme",
    description: "Dark settings menu glowing purple mixed with pink for Private Client, white for Developer Build, a different shade on every option.",
    authors: [EquicordDevs.nobody],
    required: true,
    managedStyle: style,
    start() {
        setStyleClassNames(style, {
            callContainer: callStyles.callContainer,
            callRoot: callRootStyles.root
        });
    }
});
