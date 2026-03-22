/** @odoo-module **/
/**
 * Nexidoo Theme Manager
 * Manages theme application and customization throughout the application
 */

import { WebClient } from "@web/webclient/webclient";
import { patch } from "@web/core/utils/patch";
import { useService, useBus } from "@web/core/utils/hooks";
import { session } from "@web/session";

// Patch the WebClient to apply the theme when the web client is mounted
patch(WebClient.prototype, {
    setup() {
        super.setup();
        // Apply theme when web client is ready
        useBus(this.env.bus, "WEB_CLIENT_READY", () => this._applyNexidooTheme());
    },

    /**
     * Apply Nexidoo theme customizations
     * @private
     */
    async _applyNexidooTheme() {
        // Set the favicon
        this._setFavicon();
        
        // Set the company name in the title
        this._setCompanyName();
        
        // Load and apply the active theme colors and settings
        await this._loadAndApplyActiveTheme();
        
        console.log('Nexidoo theme applied');
    },

    /**
     * Set custom favicon
     * @private
     */
    _setFavicon() {
        const link = document.querySelector("link[rel*='icon']") || document.createElement('link');
        link.type = 'image/x-icon';
        link.rel = 'shortcut icon';
        link.href = '/nexidoo_complete_theme/static/src/img/favicon.ico';
        document.getElementsByTagName('head')[0].appendChild(link);
    },

    /**
     * Set company name in title
     * @private
     */
    _setCompanyName() {
        if (document.title.includes('Odoo')) {
            document.title = document.title.replace(/Odoo/g, 'Nexidoo');
        }
    },

    /**
     * Load the user's theme preference from database and apply its settings
     * @private
     */
    async _loadAndApplyActiveTheme() {
        try {
            const orm = this.env.services.orm;
            
            // Get current user's theme preference
            const userTheme = await orm.call('res.users', 'get_user_theme', []);
            
            if (userTheme && userTheme.id) {
                // Apply CSS variables
                const root = document.documentElement;
                root.style.setProperty("--nexidoo-theme-main-color", userTheme.theme_main_color);
                root.style.setProperty("--nexidoo-theme-font-color", userTheme.theme_font_color);
                root.style.setProperty("--nexidoo-view-font-color", userTheme.view_font_color);
                root.style.setProperty("--nexidoo-drawer-bg-color", userTheme.drawer_bg_color || userTheme.theme_main_color);
                
                // Apply theme colors to elements
                this._applyThemeColors(userTheme);
                
                // Apply menu type
                this._applyMenuTypeSettings(userTheme.menu_type || 'drawer');
            }
        } catch (error) {
            console.error('Error loading user theme:', error);
        }
    },

    /**
     * Apply theme colors to DOM elements
     * @private
     */
    _applyThemeColors(userTheme) {
        setTimeout(() => {
            // Apply to primary buttons
            document.querySelectorAll('.btn-primary').forEach(btn => {
                btn.style.backgroundColor = userTheme.theme_main_color;
                btn.style.borderColor = userTheme.theme_main_color;
                btn.style.color = userTheme.theme_font_color;
            });
            
            // Apply to navbar
            const navbar = document.querySelector('.o_main_navbar');
            if (navbar) {
                navbar.style.backgroundColor = userTheme.theme_main_color;
            }
            
            // Apply drawer background color
            if (userTheme.drawer_bg_color) {
                setTimeout(() => {
                    document.querySelectorAll('.dropdown-menu-custom').forEach(menu => {
                        menu.style.background = `url("/nexidoo_complete_theme/static/src/img/home-menu-bg-overlay.svg"), linear-gradient(to bottom, ${userTheme.drawer_bg_color}, ${userTheme.drawer_bg_color})`;
                        menu.style.backgroundSize = 'cover';
                    });
                }, 600);
            }
        }, 500);
    },

    /**
     * Apply menu type settings (drawer or sidebar)
     * @private
     */
    _applyMenuTypeSettings(menuType) {
        document.body.classList.remove('nexidoo-menu-drawer', 'nexidoo-menu-sidebar');
        document.body.classList.add(`nexidoo-menu-${menuType}`);
    },
});

export default {};
