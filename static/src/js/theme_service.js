/** @odoo-module **/
/**
 * Nexidoo Theme Service
 * Applies theme colors globally on page load and keeps them persistent
 */

import { registry } from "@web/core/registry";

export const nexidooThemeService = {
    dependencies: ["orm"],
    
    async start(env, { orm }) {
        // Load and apply active theme on page load
        await loadAndApplyTheme(orm);
        
        // Re-apply theme when navigating between views
        const applyThemeInterval = setInterval(() => {
            const lastTheme = sessionStorage.getItem('nexidoo_active_theme');
            if (lastTheme) {
                try {
                    const theme = JSON.parse(lastTheme);
                    applyThemeToDOM(theme);
                } catch (e) {
                    console.error('[THEME SERVICE] Error parsing cached theme:', e);
                }
            }
        }, 500);
        
        return {
            loadAndApplyTheme: () => loadAndApplyTheme(orm),
        };
    },
};

async function loadAndApplyTheme(orm) {
    try {
        // Get active theme for current user
        const activeTheme = await orm.call('nexidoo.theme.config', 'find_active', []);
        
        if (activeTheme) {
            // Cache theme in session storage for quick re-application
            sessionStorage.setItem('nexidoo_active_theme', JSON.stringify(activeTheme));
            // Store menu_type separately for easy access
            sessionStorage.setItem('nexidoo_menu_type', activeTheme.menu_type || 'drawer');
            applyThemeToDOM(activeTheme);
        }
    } catch (error) {
        console.error('[THEME SERVICE] Error loading theme:', error);
    }
}

function applyThemeToDOM(theme) {
    const mainColor = theme.theme_main_color || '#1e3a8a';
    const secondaryColor = theme.drawer_bg_color || '#3b82f6';
    const fontColor = theme.theme_font_color || '#ffffff';
    const viewFontColor = theme.view_font_color || '#333333';
    
    // Set CSS variables
    const root = document.documentElement;
    root.style.setProperty("--nexidoo-theme-main-color", mainColor);
    root.style.setProperty("--nexidoo-theme-font-color", fontColor);
    root.style.setProperty("--nexidoo-view-font-color", viewFontColor);
    root.style.setProperty("--nexidoo-drawer-bg-color", secondaryColor);
    
    // Apply gradient to navbar
    const navbar = document.querySelector('.o_main_navbar');
    if (navbar) {
        navbar.style.background = `linear-gradient(135deg, ${mainColor} 0%, ${secondaryColor} 100%)`;
        navbar.style.backgroundColor = '';
    }
    
    // Apply font color to navbar items
    document.querySelectorAll('.o_main_navbar .dropdown-toggle, .o_main_navbar .o_menu_brand, .o_main_navbar .o_menu_sections > li > a, .o_main_navbar .o_menu_systray > li > a').forEach(item => {
        item.style.color = fontColor;
    });
    
    // Apply gradient to primary buttons
    document.querySelectorAll('.btn-primary, .o_form_button_save').forEach(btn => {
        btn.style.background = `linear-gradient(135deg, ${mainColor} 0%, ${secondaryColor} 100%)`;
        btn.style.backgroundColor = '';
        btn.style.borderColor = mainColor;
        btn.style.color = fontColor;
    });
    
    // Apply view font color to content
    document.querySelectorAll('.o_content, .o_form_view, .o_list_view').forEach(el => {
        el.style.color = viewFontColor;
    });
    
    // Apply gradient to app menu dropdown
    document.querySelectorAll('.dropdown-menu-custom, .o_navbar_apps_menu .dropdown-menu').forEach(menu => {
        menu.style.background = `url("../../img/home-menu-bg-overlay.svg"), linear-gradient(to bottom, ${mainColor}, ${secondaryColor})`;
    });
}

registry.category("services").add("nexidoo_theme", nexidooThemeService);
