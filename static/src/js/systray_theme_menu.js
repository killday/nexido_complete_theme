/** @odoo-module **/
/**
 * Nexidoo Theme Systray Menu
 * OWL 3 Component for Odoo 18
 * Provides theme selection and customization in the systray
 */

import { Component, useState, onWillStart, onMounted, useRef } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { Dropdown } from "@web/core/dropdown/dropdown";
import { DropdownItem } from "@web/core/dropdown/dropdown_item";

export class NexidooThemeMenu extends Component {
    static template = "nexidoo_complete_theme.ThemeMenu";
    static components = { Dropdown, DropdownItem };
    static props = {};

    setup() {
        this.orm = useService("orm");
        this.notification = useService("notification");
        this.themeService = useService("nexidoo_theme");
        
        this.state = useState({
            isOpen: false,
            themes: [],
            selectedTheme: null,
            themesById: {},
            isAdmin: true,
            colorFields: ['theme_main_color', 'theme_font_color', 'view_font_color', 'drawer_bg_color'],
        });
        
        this.colorPickerRefs = {};
        for (const field of this.state.colorFields) {
            this.colorPickerRefs[field] = useRef(field);
        }
        
        onWillStart(async () => {
            await this._loadThemes();
        });
        
        onMounted(() => {
            this._applyTheme();
        });
    }
    
    async _loadThemes() {
        try {
            // Load all available themes
            let themes = await this.orm.searchRead(
                'nexidoo.theme.config',
                [],
                ['id', 'name', 'theme_main_color', 'theme_font_color', 'view_font_color', 
                 'drawer_bg_color', 'theme_active', 'is_custom', 'menu_type']
            );
            
            // Load user's theme preference
            const userTheme = await this.orm.call('res.users', 'get_user_theme', []);
            
            // Fallback defaults if nothing is returned (safety for missing seed data)
            if (!themes || !themes.length) {
                themes = [{
                    id: 0,
                    name: "Nexidoo Default",
                    theme_main_color: '#2B4CF2',
                    theme_font_color: '#FFFFFF',
                    view_font_color: '#333333',
                    drawer_bg_color: '#2B4CF2',
                    theme_active: true,
                    is_custom: false,
                    menu_type: 'drawer',
                }];
            }

            this.state.themes = themes;
            this.state.themesById = {};
            
            for (const theme of themes) {
                this.state.themesById[theme.id] = theme;
            }
            
            // Set selected theme
            if (userTheme && userTheme.id) {
                this.state.selectedTheme = userTheme;
            } else {
                // Find active theme or use first
                const activeTheme = themes.find(t => t.theme_active);
                this.state.selectedTheme = activeTheme || themes[0] || null;
            }
        } catch (error) {
            console.error('[THEME] Error loading themes:', error);
        }
    }
    
    _applyTheme() {
        const theme = this.state.selectedTheme;
        if (!theme) return;
        
        const root = document.documentElement;
        const mainColor = theme.theme_main_color || '#1e3a8a';
        const secondaryColor = theme.drawer_bg_color || '#3b82f6';
        
        root.style.setProperty("--nexidoo-theme-main-color", mainColor);
        root.style.setProperty("--nexidoo-theme-font-color", theme.theme_font_color);
        root.style.setProperty("--nexidoo-view-font-color", theme.view_font_color);
        root.style.setProperty("--nexidoo-drawer-bg-color", secondaryColor);
        
        // Apply gradient to navbar
        setTimeout(() => {
            const navbar = document.querySelector('.o_main_navbar');
            if (navbar) {
                navbar.style.background = `linear-gradient(135deg, ${mainColor} 0%, ${secondaryColor} 100%)`;
            }
            
            // Apply gradient to buttons
            document.querySelectorAll('.btn-primary').forEach(btn => {
                btn.style.background = `linear-gradient(135deg, ${mainColor} 0%, ${secondaryColor} 100%)`;
                btn.style.borderColor = mainColor;
                btn.style.color = theme.theme_font_color;
            });
        }, 100);
    }
    
    toggleOpen() {
        this.state.isOpen = !this.state.isOpen;
    }
    
    async onThemeSelect(ev) {
        const themeId = parseInt(ev.target.value);
        const theme = this.state.themesById[themeId];
        
        if (!theme) return;
        
        this.state.selectedTheme = theme;
        
        try {
            // Update active theme in database
            await this.orm.call('nexidoo.theme.config', 'update_active_theme', [themeId]);
            
            // Set as user preference
            await this.orm.call('res.users', 'set_user_theme', [themeId]);
            
            // Apply theme via service
            await this.themeService.loadAndApplyTheme();
            
            this.notification.add("Theme applied successfully", { type: "success" });
        } catch (error) {
            console.error('[THEME] Error selecting theme:', error);
            this.notification.add("Error applying theme", { type: "danger" });
        }
    }
    
    async onColorChange(field, ev) {
        const color = ev.target.value;
        const theme = this.state.selectedTheme;
        
        if (!theme) return;
        
        try {
            const result = await this.orm.call(
                'nexidoo.theme.config',
                'update_color',
                [theme.id, field, color]
            );
            
            if (result && result.theme_id) {
                // Update selected theme with new color
                theme[field] = color;
                this.state.selectedTheme = theme;
                
                // If a new theme was created, reload themes
                if (result.theme_id !== theme.id) {
                    await this._loadThemes();
                    this.state.selectedTheme = this.state.themesById[result.theme_id];
                }
                
                // Apply theme via service
                await this.themeService.loadAndApplyTheme();
                this.notification.add("Color updated", { type: "success" });
            }
        } catch (error) {
            console.error('[THEME] Error updating color:', error);
            this.notification.add("Error updating color", { type: "danger" });
        }
    }
    
    async onMenuTypeChange(ev) {
        const menuType = ev.target.value;
        const theme = this.state.selectedTheme;
        
        if (!theme) return;
        
        try {
            await this.orm.call('res.users', 'update_user_menu_type', [theme.id, menuType]);
            
            // Update sessionStorage so AppsMenu component picks it up
            sessionStorage.setItem('nexidoo_menu_type', menuType);
            
            // Update theme in selectedTheme state
            theme.menu_type = menuType;
            
            // Trigger bus event to notify AppsMenu component
            this.env.bus.trigger("THEME:MENU_TYPE_CHANGED", { menuType });
            
            // Apply theme via service to reload everything
            await this.themeService.loadAndApplyTheme();
            
            this.notification.add("Menu type updated", { type: "success" });
        } catch (error) {
            console.error('[THEME] Error updating menu type:', error);
            this.notification.add("Error updating menu type", { type: "danger" });
        }
    }
    
    async onCreateTheme() {
        try {
            const currentThemeId = this.state.selectedTheme?.id;
            const result = await this.orm.call(
                'nexidoo.theme.config', 
                'create_new_theme', 
                [currentThemeId]
            );
            
            if (result && result[0]) {
                await this._loadThemes();
                const newThemeId = result[0];
                this.state.selectedTheme = this.state.themesById[newThemeId];
                this.notification.add("Custom theme created", { type: "success" });
            }
        } catch (error) {
            console.error('[THEME] Error creating theme:', error);
            this.notification.add("Error creating theme", { type: "danger" });
        }
    }
    
    async onDeleteTheme() {
        const theme = this.state.selectedTheme;
        
        if (!theme || !theme.is_custom) {
            this.notification.add("Cannot delete predefined themes", { type: "warning" });
            return;
        }
        
        try {
            const result = await this.orm.call(
                'nexidoo.theme.config',
                'check_for_removal',
                [theme.id]
            );
            
            if (result && result.error) {
                this.notification.add(result.error, { type: "warning" });
            } else {
                await this._loadThemes();
                this.notification.add("Theme deleted", { type: "success" });
            }
        } catch (error) {
            console.error('[THEME] Error deleting theme:', error);
        }
    }
    
    get canDeleteTheme() {
        return this.state.selectedTheme?.is_custom && !this.state.selectedTheme?.theme_active;
    }
}

// Register in systray
registry.category("systray").add("nexidoo_theme_menu", {
    Component: NexidooThemeMenu,
}, { sequence: 50 });
