/** @odoo-module **/
/**
 * Nexidoo Apps Menu Component
 * Navbar button plus the apps overlay (drawer mode, see AppsOverlay) or the
 * sidebar, depending on the theme's menu type.
 */

import { Component, useRef, useState, onWillStart, onMounted } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { useBus, useService } from "@web/core/utils/hooks";
import { WebClient } from "@web/webclient/webclient";
import { NavBar } from "@web/webclient/navbar/navbar";
import { patch } from "@web/core/utils/patch";
import { useHotkey } from "@web/core/hotkeys/hotkey_hook";
import { AppMenuItem } from "@nexidoo_complete_theme/components/apps_menu_item/apps_menu_item";
import { AppsMenuSearchBar } from "@nexidoo_complete_theme/components/searchbar/searchbar";
import { AppsOverlay } from "@nexidoo_complete_theme/components/apps_overlay/overlay";
import { pushRecent } from "@nexidoo_complete_theme/components/apps_overlay/overlay_catalog";
import { user } from "@web/core/user";

// Patch WebClient to handle apps menu state
patch(WebClient.prototype, {
    setup() {
        super.setup();
        useBus(this.env.bus, "APPS_MENU:STATE_CHANGED", ({ detail: state }) => {
            document.body.classList.toggle("o_apps_menu_opened", state);
        });
    },
});

/**
 * Apps Menu Component
 */
export class AppsMenu extends Component {
    static template = "nexidoo_complete_theme.AppsMenu";
    static components = { AppMenuItem, AppsMenuSearchBar, AppsOverlay };
    static props = {};

    setup() {
        this.state = useState({ 
            open: false,
            filteredApps: [],
            searching: false,
            folders: [],
            appPositions: {},
            draggedApp: null,
            hoverApp: null,
        });
        this.menuService = useService("menu");
        this.orm = useService("orm");
        this.notification = useService("notification");
        this.themeService = useService("nexidoo_theme");
        this.themeState = useState(this.themeService.state);
        this.buttonRef = useRef("button");
        
        onWillStart(async () => {
            await this._loadAppPositions();
            await this._loadFolders();
            this.state.filteredApps = this.allAppsSorted;
        });
        
        // Recently used apps for the overlay, whichever way the app was opened
        onMounted(() => this._recordRecent());
        useBus(this.env.bus, "MENUS:APP-CHANGED", () => this._recordRecent());
        // submenu inline style holder
        this._submenuStyle = null;
        // submenu close timer
        this._submenuCloseTimer = null;
        
        useBus(this.env.bus, "ACTION_MANAGER:UI-UPDATED", () => {
            this.setOpenState(false);
        });
        
        // Escape closes the sidebar; the search field only keeps it while it
        // still has text to clear (see AppsMenuSearchBar). The overlay
        // registers its own Escape (folder dialog first, then itself).
        useHotkey("escape", () => this.close(), {
            bypassEditableProtection: true,
            isAvailable: () => this.state.open && this.isSidebar,
        });

        // Alt+H toggles the menu anywhere (data-hotkey on the button); plain H
        // too when no text field has focus
        useHotkey("h", () => this.onMenuClick());
    }

    _recordRecent() {
        const app = this.menuService.getCurrentApp();
        if (app) {
            pushRecent(user.userId, app.id);
        }
    }

    onAppHover(appId, ev) {
        // clear any pending close timer
        if (this._submenuCloseTimer) {
            clearTimeout(this._submenuCloseTimer);
            this._submenuCloseTimer = null;
        }
        this.state.hoverApp = appId;
        try {
            const rect = ev.currentTarget.getBoundingClientRect();
            // position submenu to the right of the hovered element
            this._submenuStyle = { top: Math.max(8, Math.floor(rect.top)) + 'px', left: Math.floor(rect.right + 8) + 'px' };
        } catch (e) {
            this._submenuStyle = null;
        }
    }

    onAppUnhover() {
        // delay closing so the user can move pointer to submenu
        if (this._submenuCloseTimer) {
            clearTimeout(this._submenuCloseTimer);
        }
        this._submenuCloseTimer = setTimeout(() => {
            this.state.hoverApp = null;
            this._submenuStyle = null;
            this._submenuCloseTimer = null;
        }, 260);
    }

    onSubmenuEnter(ev) {
        if (this._submenuCloseTimer) {
            clearTimeout(this._submenuCloseTimer);
            this._submenuCloseTimer = null;
        }
    }

    onSubmenuLeave(ev) {
        // same delay as leaving the app
        if (this._submenuCloseTimer) {
            clearTimeout(this._submenuCloseTimer);
        }
        this._submenuCloseTimer = setTimeout(() => {
            this.state.hoverApp = null;
            this._submenuStyle = null;
            this._submenuCloseTimer = null;
        }, 260);
    }

    get submenuStyle() {
        if (!this._submenuStyle) return "";
        return `top: ${this._submenuStyle.top}; left: ${this._submenuStyle.left};`;
    }

    async _loadAppPositions() {
        try {
            this.appPositions = await this.orm.call('user.app.position', 'get_user_app_positions', []);
        } catch (e) {
            this.appPositions = {};
        }
        this.state.appPositions = this.appPositions;
    }

    async _loadFolders() {
        try {
            this.state.folders = await this.orm.call('app.folder', 'get_user_folders', []);
        } catch (e) {
            this.state.folders = [];
        }
    }

    get apps() {
        return this.menuService.getApps();
    }

    get allAppsSorted() {
        // Get ALL apps including those in folders (for sidebar mode)
        return [...this.apps].sort((a, b) => {
            const posA = this.appPositions[a.id] ?? 999;
            const posB = this.appPositions[b.id] ?? 999;
            return posA - posB;
        });
    }

    get currentApp() {
        return this.menuService.getCurrentApp();
    }
    
    get menuType() {
        return this.themeState.theme?.menu_type || "drawer";
    }

    get isSidebar() {
        return this.menuType === "sidebar";
    }

    get isDrawer() {
        return !this.isSidebar;
    }

    setOpenState(open_state) {
        this.state.open = open_state;
        this.env.bus.trigger("APPS_MENU:STATE_CHANGED", open_state);
        
        if (open_state) {
            this.state.filteredApps = this.allAppsSorted;
            this.state.searching = false;
        }
    }

    /** Close and give focus back to the apps button (Escape, close button, backdrop) */
    close() {
        if (!this.state.open) {
            return;
        }
        this.setOpenState(false);
        this.buttonRef.el?.focus();
    }

    onMenuClick() {
        if (this.state.open) {
            this.close();
        } else {
            this.setOpenState(true);
        }
    }

    getMenuItemHref(menu) {
        return `/odoo/${menu.actionPath || "action-" + menu.actionID}`;
    }

    getFirstLevelSubmenus(app) {
        const menuTree = this.menuService.getMenuAsTree(app.id);
        const firstLevel = [];
        
        // Get only direct children (first level) that have actions
        if (menuTree && menuTree.childrenTree) {
            for (const child of menuTree.childrenTree) {
                if (child.actionID) {
                    // The full menu keeps appID, so selecting it keeps the current app
                    firstLevel.push(this.menuService.getMenu(child.id));
                }
            }
        }
        
        return firstLevel;
    }

    hasSubmenus(app) {
        return this.getFirstLevelSubmenus(app).length > 0;
    }

    onNavBarDropdownItemSelection(app) {
        this.menuService.selectMenu(app);
        this.setOpenState(false);
    }

    onSearch(filteredApps, query = "") {
        this.state.filteredApps = filteredApps;
        this.state.searching = Boolean(query);
    }

    // Sidebar drag and drop: reorder apps

    onDragStart(item, ev) {
        this.state.draggedApp = item.data;
    }

    onDragEnd(ev) {
        this.state.draggedApp = null;
        document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    }

    // Handlers for app items - receives (app, ev) from AppMenuItem
    onAppDragOver(app, ev) {
        if (ev && ev.currentTarget) {
            ev.currentTarget.classList.add('drag-over');
        }
    }

    onAppDragLeave(app, ev) {
        if (ev && ev.currentTarget) {
            ev.currentTarget.classList.remove('drag-over');
        }
    }

    async onDrop(targetItem, ev) {
        if (ev && ev.currentTarget) {
            ev.currentTarget.classList.remove('drag-over');
        }
        if (!this.state.draggedApp) {
            return;
        }

        if (targetItem.type === 'app') {
            // Reorder apps - swap positions
            const draggedIndex = this.state.filteredApps.findIndex(a => a.id === this.state.draggedApp.id);
            const targetIndex = this.state.filteredApps.findIndex(a => a.id === targetItem.data.id);
            
            if (draggedIndex !== -1 && targetIndex !== -1 && draggedIndex !== targetIndex) {
                // Reorder the array
                const newApps = [...this.state.filteredApps];
                const [removed] = newApps.splice(draggedIndex, 1);
                newApps.splice(targetIndex, 0, removed);
                this.state.filteredApps = newApps;
                
                // Save new positions
                await this._saveNewPositions();
                this.notification.add(_t("Apps reordered"), { type: "success" });
            }
        }

        this.state.draggedApp = null;
    }

    async _saveNewPositions() {
        // Save app positions based on current order
        const positions = {};
        this.state.filteredApps.forEach((app, index) => {
            positions[app.id] = index;
        });

        try {
            await this.orm.call('user.app.position', 'save_user_app_positions', [positions]);
            await this._loadAppPositions();
        } catch (e) {
            console.error("Error saving positions:", e);
            this.notification.add(_t("Error saving positions"), { type: "danger" });
        }
    }
}

// Patch NavBar.components to add AppsMenu
Object.assign(NavBar.components, { AppsMenu });
