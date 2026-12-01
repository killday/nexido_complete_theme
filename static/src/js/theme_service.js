/** @odoo-module **/
/**
 * Nexidoo Theme Service
 * Holds the theme in effect for the user and applies its CSS variables
 * (see tokens.scss). The theme arrives with session_info, so start-up needs
 * no RPC; webclient_bootstrap has already set the same variables early.
 */

import { reactive } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { session } from "@web/session";

function applyCssVariables(css) {
    const root = document.documentElement;
    for (const [name, value] of Object.entries(css || {})) {
        root.style.setProperty(name, value);
    }
    const meta = document.querySelector("meta[name='theme-color']");
    if (meta && css?.["--nx-accent"]) {
        meta.setAttribute("content", css["--nx-accent"]);
    }
}

export const nexidooThemeService = {
    dependencies: ["orm"],

    start(env, { orm }) {
        const state = reactive({ theme: session.nexidoo_theme || null });

        function setTheme(theme) {
            state.theme = theme || null;
            applyCssVariables(theme?.css);
        }

        setTheme(state.theme);

        return {
            state,
            get menuType() {
                return state.theme?.menu_type || "drawer";
            },
            setTheme,
            /** Preview colors without changing the stored theme */
            applyCssVariables,
            async refresh() {
                setTheme(await orm.call("nexidoo.theme.config", "find_active", []));
            },
        };
    },
};

registry.category("services").add("nexidoo_theme", nexidooThemeService);
