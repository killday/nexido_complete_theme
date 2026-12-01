/** @odoo-module **/
/**
 * Nexidoo Apps Menu Component  
 * Drawer or Sidebar menu based on theme settings with drag-drop and folders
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
import { AppFolder } from "@nexidoo_complete_theme/components/app_folder/app_folder";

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
    static components = { AppMenuItem, AppsMenuSearchBar, AppFolder };
    static props = {};

    setup() {
        this.state = useState({ 
            open: false,
            filteredApps: [],
            searching: false,
            folders: [],
            openFolder: null,
            draggedApp: null,
            draggedFolder: null,
            draggedFolderAppId: null,
            hoverApp: null,
        });
        this.menuService = useService("menu");
        this.orm = useService("orm");
        this.dialog = useService("dialog");
        this.notification = useService("notification");
        this.themeService = useService("nexidoo_theme");
        this.themeState = useState(this.themeService.state);
        this.buttonRef = useRef("button");
        
        onWillStart(async () => {
            await this._loadAppPositions();
            await this._loadFolders();
            // In sidebar mode, show all apps; in drawer mode, show only non-foldered apps
            this.state.filteredApps = this.isSidebar ? this.allAppsSorted : this.sortedApps;
        });
        
        onMounted(() => {
            this._setupDragDrop();
        });
        // submenu inline style holder
        this._submenuStyle = null;
        // submenu close timer
        this._submenuCloseTimer = null;
        
        useBus(this.env.bus, "ACTION_MANAGER:UI-UPDATED", () => {
            this.setOpenState(false);
        });
        
        // Escape closes the folder first, then the menu; the search field only
        // keeps it while it still has text to clear (see AppsMenuSearchBar)
        useHotkey("escape", () => {
            if (this.state.openFolder) {
                this.state.openFolder = null;
            } else {
                this.close();
            }
        }, {
            bypassEditableProtection: true,
            isAvailable: () => this.state.open || Boolean(this.state.openFolder),
        });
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

    get sortedApps() {
        // Filter out apps that are in folders (for drawer mode)
        const appsInFolders = new Set();
        this.state.folders.forEach(folder => {
            folder.app_ids.forEach(id => appsInFolders.add(id));
        });

        const freeApps = this.apps.filter(app => !appsInFolders.has(app.id));
        
        // Sort by saved position
        return freeApps.sort((a, b) => {
            const posA = this.appPositions[a.id] ?? 999;
            const posB = this.appPositions[b.id] ?? 999;
            return posA - posB;
        });
    }

    get allAppsSorted() {
        // Get ALL apps including those in folders (for sidebar mode)
        return this.apps.sort((a, b) => {
            const posA = this.appPositions[a.id] ?? 999;
            const posB = this.appPositions[b.id] ?? 999;
            return posA - posB;
        });
    }

    get displayItems() {
        // Merge folders and apps for drawer display
        if (!this.isDrawer) {
            return this.state.filteredApps;
        }

        const items = [];
        const foldersSorted = [...this.state.folders].sort((a, b) => a.position - b.position);
        
        // Add folders first
        foldersSorted.forEach(folder => {
            items.push({ type: 'folder', data: folder });
        });

        // Add regular apps
        this.state.filteredApps.forEach(app => {
            items.push({ type: 'app', data: app });
        });

        return items;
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
            // In sidebar mode, show all apps; in drawer mode, show only non-foldered apps
            this.state.filteredApps = this.isSidebar ? this.allAppsSorted : this.sortedApps;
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

    onFolderAppClick(app) {
        // Close folder modal and navigate to app
        this.state.openFolder = null;
        this.menuService.selectMenu(app);
        this.setOpenState(false);
    }

    async removeAppFromFolder(appId) {
        if (!this.state.openFolder) return;
        
        try {
            await this.orm.call('app.folder', 'remove_app_from_folder', [this.state.openFolder.id, appId]);
            
            // Update local state
            const updatedAppIds = this.state.openFolder.app_ids.filter(id => id !== appId);
            this.state.openFolder = { ...this.state.openFolder, app_ids: updatedAppIds };
            
            // Reload folders to sync state
            await this._loadFolders();
            
            // Update filtered apps to include the removed app
            this.state.filteredApps = this.sortedApps;
            
            this.notification.add(_t("App removed from folder"), { type: "success" });
            
            // If folder is now empty, optionally close the dialog
            if (updatedAppIds.length === 0) {
                // Keep dialog open to show empty state
            }
        } catch (e) {
            console.error("Error removing app from folder:", e);
            this.notification.add(_t("Error removing app"), { type: "danger" });
        }
    }

    onSearch(filteredApps, query = "") {
        this.state.filteredApps = filteredApps;
        this.state.searching = Boolean(query);
    }

    async onFolderClick(folder) {
        this.state.openFolder = folder;
    }

    closeFolderDialog() {
        this.state.openFolder = null;
    }

    async createNewFolder() {
        const name = prompt(_t("Folder name"));
        if (!name || !name.trim()) return;

        try {
            const folder = await this.orm.call('app.folder', 'create_folder', [name.trim(), [], this.state.folders.length]);
            if (folder && folder.id) {
                this.state.folders = [...this.state.folders, folder];
                this.notification.add(_t('Folder "%s" created', name), { type: "success" });
            } else {
                throw new Error('Invalid response');
            }
        } catch (e) {
            console.error("Error creating folder:", e);
            // Provide more helpful error message
            let message = _t("Error creating folder");
            if (e.message && e.message.includes('does not exist')) {
                message = _t("Please upgrade the module to enable folders (Settings > Apps > Upgrade)");
            }
            this.notification.add(message, { type: "danger" });
        }
    }

    _setupDragDrop() {
        // Drag-drop setup complete
    }

    async onDragStart(item, ev) {
        if (item.type === 'folder') {
            this.state.draggedFolder = item.data;
        } else {
            this.state.draggedApp = item.data;
        }
    }

    onDragEnd(ev) {
        this.state.draggedApp = null;
        this.state.draggedFolder = null;
        document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    }

    // Handlers for folder drop zones
    onFolderZoneDragOver(ev) {
        if (ev && ev.currentTarget) {
            ev.currentTarget.classList.add('drag-over');
        }
    }

    onFolderZoneDragLeave(ev) {
        if (ev && ev.currentTarget) {
            ev.currentTarget.classList.remove('drag-over');
        }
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

    // Keep old methods for compatibility
    onDragOver(app, ev) {
        // Add visual feedback - app is passed first from AppMenuItem
        if (ev && ev.currentTarget) {
            ev.currentTarget.classList.add('drag-over');
        }
    }

    onDragLeave(app, ev) {
        if (ev && ev.currentTarget) {
            ev.currentTarget.classList.remove('drag-over');
        }
    }

    async onDrop(targetItem, ev) {
        if (ev && ev.currentTarget) {
            ev.currentTarget.classList.remove('drag-over');
        }
        // Handle folder reordering
        if (this.state.draggedFolder && targetItem.type === 'folder') {
            if (this.state.draggedFolder.id !== targetItem.data.id) {
                await this._reorderFolders(this.state.draggedFolder, targetItem.data);
            }
            this.state.draggedFolder = null;
            return;
        }
        
        if (!this.state.draggedApp) {
            return;
        }
        
        if (targetItem.type === 'folder') {
            // Add app to folder
            try {
                await this.orm.call('app.folder', 'add_app_to_folder', [targetItem.data.id, this.state.draggedApp.id]);
                await this._loadFolders();
                this.state.filteredApps = this.sortedApps;
                this.notification.add(_t("App added to folder"), { type: "success" });
            } catch (e) {
                console.error("Error adding app to folder:", e);
                this.notification.add(_t("Error adding to folder"), { type: "danger" });
            }
        } else if (targetItem.type === 'app') {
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
        this.state.draggedFolder = null;
    }

    async _reorderFolders(draggedFolder, targetFolder) {
        // Find indices
        const draggedIndex = this.state.folders.findIndex(f => f.id === draggedFolder.id);
        const targetIndex = this.state.folders.findIndex(f => f.id === targetFolder.id);
        
        if (draggedIndex === -1 || targetIndex === -1 || draggedIndex === targetIndex) return;
        
        // Reorder locally
        const newFolders = [...this.state.folders];
        const [removed] = newFolders.splice(draggedIndex, 1);
        newFolders.splice(targetIndex, 0, removed);
        
        // Update positions
        try {
            for (let i = 0; i < newFolders.length; i++) {
                if (newFolders[i].position !== i) {
                    await this.orm.call('app.folder', 'update_folder', [newFolders[i].id, { position: i }]);
                    newFolders[i].position = i;
                }
            }
            this.state.folders = newFolders;
            this.notification.add(_t("Folders reordered"), { type: "success" });
        } catch (e) {
            console.error("Error reordering folders:", e);
            this.notification.add(_t("Error reordering folders"), { type: "danger" });
        }
    }

    // Folder app drag handlers
    onFolderAppDragStart(appId, ev) {
        this.state.draggedFolderAppId = appId;
        ev.dataTransfer.setData('text/plain', appId.toString());
        ev.dataTransfer.effectAllowed = 'move';
        ev.currentTarget.classList.add('dragging');
    }

    onFolderAppDragEnd(ev) {
        ev.currentTarget.classList.remove('dragging');
        this.state.draggedFolderAppId = null;
    }

    onFolderAppDragOver(ev) {
        ev.currentTarget.classList.add('drag-over');
    }

    onFolderAppDragLeave(ev) {
        ev.currentTarget.classList.remove('drag-over');
    }

    async onFolderAppDrop(targetAppId, ev) {
        ev.currentTarget.classList.remove('drag-over');
        
        if (!this.state.draggedFolderAppId || !this.state.openFolder) return;
        if (this.state.draggedFolderAppId === targetAppId) return;
        
        const appIds = [...this.state.openFolder.app_ids];
        const draggedIndex = appIds.indexOf(this.state.draggedFolderAppId);
        const targetIndex = appIds.indexOf(targetAppId);
        
        if (draggedIndex === -1 || targetIndex === -1) return;
        
        // Reorder
        const [removed] = appIds.splice(draggedIndex, 1);
        appIds.splice(targetIndex, 0, removed);
        
        try {
            await this.orm.call('app.folder', 'update_folder', [this.state.openFolder.id, { app_ids: appIds }]);
            this.state.openFolder = { ...this.state.openFolder, app_ids: appIds };
            await this._loadFolders();
            this.notification.add(_t("Apps reordered in folder"), { type: "success" });
        } catch (e) {
            console.error("Error reordering apps in folder:", e);
            this.notification.add(_t("Error reordering apps"), { type: "danger" });
        }
        
        this.state.draggedFolderAppId = null;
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
