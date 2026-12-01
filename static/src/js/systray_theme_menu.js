/** @odoo-module **/
/**
 * Nexidoo Theme Systray Menu
 * Pick a theme (a colour design or an accent colour), change its accent,
 * choose drawer or sidebar navigation.
 */

import { Component, useState } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { Dropdown } from "@web/core/dropdown/dropdown";

const THEME_FIELDS = ["id", "name", "theme_main_color", "theme_active", "is_custom", "menu_type", "design"];

// Swatch colours for the fixed designs: [bar surface, accent] (design_tokens.scss)
const DESIGN_SWATCHES = {
    night: ["#0A1024", "#1E3A8A"],
    paper: ["#FFFFFF", "#1D4ED8"],
    harbour: ["#132157", "#1D4ED8"],
    mist: ["#EEF2F7", "#0E7490"],
    signal: ["#000000", "#67E8F9"],
};

export class NexidooThemeMenu extends Component {
    static template = "nexidoo_complete_theme.ThemeMenu";
    static components = { Dropdown };
    static props = {};

    setup() {
        this.orm = useService("orm");
        this.notification = useService("notification");
        this.themeService = useService("nexidoo_theme");
        this.current = useState(this.themeService.state);
        this.state = useState({ themes: [], loaded: false, busy: false });
    }

    get activeTheme() {
        return this.current.theme;
    }

    get menuType() {
        return this.themeService.menuType;
    }

    get designThemes() {
        return this.state.themes.filter((t) => DESIGN_SWATCHES[t.design]);
    }

    get accentThemes() {
        return this.state.themes.filter((t) => !DESIGN_SWATCHES[t.design]);
    }

    get hasDesign() {
        return Boolean(DESIGN_SWATCHES[this.activeTheme?.design]);
    }

    swatchStyle(theme) {
        const design = DESIGN_SWATCHES[theme.design];
        return design
            ? `background: linear-gradient(135deg, ${design[0]} 0 55%, ${design[1]} 55% 100%)`
            : `background-color: ${theme.theme_main_color}`;
    }

    get canDeleteTheme() {
        const theme = this.state.themes.find((t) => t.id === this.activeTheme?.id);
        return Boolean(theme?.is_custom);
    }

    /** Themes are only needed once the menu is open */
    async loadThemes() {
        this.state.themes = await this.orm.searchRead("nexidoo.theme.config", [], THEME_FIELDS, {
            order: "is_custom, id",
        });
        this.state.loaded = true;
    }

    async _run(callback, errorMessage) {
        if (this.state.busy) {
            return;
        }
        this.state.busy = true;
        try {
            await callback();
        } catch (error) {
            this.notification.add(errorMessage, { type: "danger" });
            throw error;
        } finally {
            this.state.busy = false;
        }
    }

    async selectTheme(theme) {
        if (theme.id === this.activeTheme?.id) {
            return;
        }
        await this._run(async () => {
            await this.orm.call("res.users", "set_user_theme", [theme.id]);
            await this.themeService.refresh();
        }, _t("The theme could not be applied."));
    }

    /** Live preview while the picker is open; stored on change */
    onAccentInput(ev) {
        this.themeService.applyCssVariables({ "--nx-accent": ev.target.value });
    }

    async onAccentChange(ev) {
        const theme = this.activeTheme;
        if (!theme) {
            return;
        }
        await this._run(async () => {
            const result = await this.orm.call("nexidoo.theme.config", "update_color", [
                theme.id,
                "theme_main_color",
                ev.target.value,
            ]);
            await this.themeService.refresh();
            if (result.theme_id !== theme.id) {
                // A shared theme was copied into a personal one
                await this.loadThemes();
            }
        }, _t("The accent color could not be saved."));
    }

    async setMenuType(menuType) {
        if (menuType === this.menuType) {
            return;
        }
        await this._run(async () => {
            await this.orm.call("res.users", "update_user_menu_type", [
                this.activeTheme?.id || 0,
                menuType,
            ]);
            await this.themeService.refresh();
        }, _t("The menu type could not be saved."));
    }

    async createTheme() {
        await this._run(async () => {
            const [themeId] = await this.orm.call("nexidoo.theme.config", "create_new_theme", [
                this.activeTheme?.id,
            ]);
            await this.orm.call("res.users", "set_user_theme", [themeId]);
            await Promise.all([this.loadThemes(), this.themeService.refresh()]);
        }, _t("The theme could not be created."));
    }

    async deleteTheme() {
        const theme = this.activeTheme;
        if (!this.canDeleteTheme) {
            return;
        }
        await this._run(async () => {
            const result = await this.orm.call("nexidoo.theme.config", "check_for_removal", [theme.id]);
            if (result?.error) {
                this.notification.add(result.error, { type: "warning" });
                return;
            }
            await Promise.all([this.loadThemes(), this.themeService.refresh()]);
        }, _t("The theme could not be deleted."));
    }

    async resetTheme() {
        await this._run(async () => {
            this.themeService.setTheme(await this.orm.call("res.users", "reset_user_theme", []));
        }, _t("The default theme could not be restored."));
    }
}

registry.category("systray").add(
    "nexidoo_theme_menu",
    { Component: NexidooThemeMenu },
    { sequence: 50 }
);
