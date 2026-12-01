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
import { session } from "@web/session";
import { localization } from "@web/core/l10n/localization";
import { trapFocus } from "@nexidoo_complete_theme/components/apps_menu_tools";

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
        this.sidebarRef = useRef("sidebar");

        onWillStart(async () => {
            // The page ships the positions (see ir_http.session_info), so the
            // navbar doesn't wait on a request; older pages fall back to one
            const shipped = session.nexidoo_app_positions;
            if (shipped) {
                this.appPositions = shipped;
                this.state.appPositions = shipped;
            } else {
                await this._loadAppPositions();
            }
            this.state.filteredApps = this.allAppsSorted;
        });
        
        // Recently used apps for the overlay, whichever way the app was opened
        onMounted(() => this._recordRecent());
        useBus(this.env.bus, "MENUS:APP-CHANGED", () => this._recordRecent());
        // submenu inline style holder; pinned = opened by click/tap/keyboard,
        // so leaving it with the pointer doesn't close it
        this._submenuStyle = null;
        this._submenuPinned = false;
        // submenu close timer
        this._submenuCloseTimer = null;
        
        useBus(this.env.bus, "ACTION_MANAGER:UI-UPDATED", () => {
            this.setOpenState(false);
        });
        
        // Escape closes the sidebar; the search field only keeps it while it
        // still has text to clear (see AppsMenuSearchBar). The overlay
        // registers its own Escape (an open name field first, then itself).
        useHotkey("escape", () => (this.state.hoverApp ? this.closeSubmenu() : this.close()), {
            bypassEditableProtection: true,
            isAvailable: () => this.state.open && this.isSidebar,
        });

        // Alt+H toggles the menu anywhere (data-hotkey on the button); plain H
        // too when no text field has focus
        useHotkey("h", () => this.onMenuClick());
    }

    /** Recent apps are per user on the server, so every device shows the same ones */
    _recordRecent() {
        const app = this.menuService.getCurrentApp();
        if (!app || app.id === this._lastRecent) {
            return;
        }
        this._lastRecent = app.id;
        this.orm.silent.call("user.app.position", "push_recent_app", [app.id]).catch(() => {
            this._lastRecent = null;
        });
    }

    onAppHover(appId, ev) {
        this._clearSubmenuTimer();
        if (this.state.hoverApp !== appId) {
            this._submenuPinned = false;
        }
        this._placeSubmenu(ev.currentTarget);
        this.state.hoverApp = appId;
    }

    onAppUnhover() {
        // delay closing so the user can move the pointer to the submenu
        this._scheduleSubmenuClose();
    }

    onSubmenuEnter() {
        this._clearSubmenuTimer();
    }

    onSubmenuLeave() {
        this._scheduleSubmenuClose();
    }

    /** The chevron next to an app: opens the flyout for touch and keyboard users */
    toggleSubmenu(appId, ev) {
        this._clearSubmenuTimer();
        if (this.state.hoverApp === appId && this._submenuPinned) {
            this.closeSubmenu();
            return;
        }
        // A tap fires mouseenter first: that opened it unpinned, so pin it
        this._placeSubmenu(ev.currentTarget.closest(".nexidoo-sidebar-app-item-wrapper"));
        this._submenuPinned = true;
        this.state.hoverApp = appId;
    }

    /** Close the flyout and give focus back to its chevron if focus was inside */
    closeSubmenu() {
        const appId = this.state.hoverApp;
        this._clearSubmenuTimer();
        this.state.hoverApp = null;
        this._submenuStyle = null;
        this._submenuPinned = false;
        const sidebar = this.sidebarRef.el;
        if (sidebar && appId && sidebar.contains(document.activeElement)) {
            sidebar.querySelector(`[aria-controls="nexidoo_submenu_${appId}"]`)?.focus();
        }
    }

    _placeSubmenu(anchor) {
        if (!anchor) {
            this._submenuStyle = null;
            return;
        }
        // Beside the app, on the side away from the sidebar (right in LTR, left in RTL)
        const rect = anchor.getBoundingClientRect();
        const top = Math.max(8, Math.floor(rect.top));
        this._submenuStyle =
            localization.direction === "rtl"
                ? { top, right: Math.floor(window.innerWidth - rect.left + 8) }
                : { top, left: Math.floor(rect.right + 8) };
    }

    _clearSubmenuTimer() {
        if (this._submenuCloseTimer) {
            clearTimeout(this._submenuCloseTimer);
            this._submenuCloseTimer = null;
        }
    }

    _scheduleSubmenuClose() {
        this._clearSubmenuTimer();
        if (this._submenuPinned) {
            return;
        }
        this._submenuCloseTimer = setTimeout(() => {
            this._submenuCloseTimer = null;
            this.state.hoverApp = null;
            this._submenuStyle = null;
        }, 260);
    }

    get submenuStyle() {
        if (!this._submenuStyle) {
            return "";
        }
        return Object.entries(this._submenuStyle)
            .map(([prop, value]) => `${prop}: ${value}px;`)
            .join(" ");
    }

    onSidebarKeydown(ev) {
        if (ev.key === "Tab") {
            trapFocus(ev, this.sidebarRef.el);
        }
    }

    /** Reload the user's app order; returns it (the overlay keeps its own copy) */
    async _loadAppPositions() {
        try {
            this.appPositions = await this.orm.call('user.app.position', 'get_user_app_positions', []);
        } catch (e) {
            this.appPositions = this.appPositions || {};
        }
        this.state.appPositions = this.appPositions;
        return this.appPositions;
    }

    get apps() {
        return this.menuService.getApps();
    }

    get allAppsSorted() {
        // Every app, in the user's order (sidebar mode)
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
        if (!open_state) {
            this._clearSubmenuTimer();
            this.state.hoverApp = null;
            this._submenuPinned = false;
        }
        this.env.bus.trigger("APPS_MENU:STATE_CHANGED", open_state);
        
        if (open_state) {
            this.state.filteredApps = this.allAppsSorted;
            this.state.searching = false;
            if (this.isSidebar) {
                // The order may have changed on another device since the page loaded
                this._loadAppPositions().then(() => {
                    if (this.state.open && !this.state.searching) {
                        this.state.filteredApps = this.allAppsSorted;
                    }
                });
            }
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
