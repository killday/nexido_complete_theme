/** @odoo-module **/
/**
 * Nexidoo apps overlay (drawer mode of the apps menu)
 *
 * Header with Back / breadcrumb / Edit / close, search with result count,
 * recently used apps, folders, and every app grouped by category. Tiles only
 * become draggable in Edit mode. Colours come from overlay_tokens.scss through
 * data-theme on the root, so switching theme never touches layout.
 */

import { Component, onMounted, onWillStart, onWillUnmount, useEffect, useRef, useState } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { loadCSS } from "@web/core/assets";
import { user } from "@web/core/user";
import { useAutofocus, useService } from "@web/core/utils/hooks";
import { useHotkey } from "@web/core/hotkeys/hotkey_hook";
import { fuzzyLookup } from "@web/core/utils/search";
import { AppMenuItem } from "@nexidoo_complete_theme/components/apps_menu_item/apps_menu_item";
import { AppFolder } from "@nexidoo_complete_theme/components/app_folder/app_folder";
import { AppsMenuSearchBar } from "@nexidoo_complete_theme/components/searchbar/searchbar";
import {
    RECENTS_SHOWN,
    THEMES,
    clearRecents,
    defaultFolderSpecs,
    getRecents,
    getThemePreference,
    groupApps,
    isFoldersSeeded,
    markFoldersSeeded,
    resolveTheme,
    setThemePreference,
} from "./overlay_catalog";

const { DateTime } = luxon;

const FONTS_URL =
    "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600&display=swap";
let fontsRequested = false;

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Dropping on the middle half of a tile makes a folder, near its edges reorders
const FOLDER_DROP_HALF_WIDTH = 0.25;

export class AppsOverlay extends Component {
    static template = "nexidoo_complete_theme.AppsOverlay";
    static components = { AppMenuItem, AppFolder, AppsMenuSearchBar };
    static props = {
        folders: Array,
        appPositions: Object,
        reloadFolders: Function,
        reloadPositions: Function,
        onSelect: Function,
        onClose: Function,
    };

    setup() {
        this.menuService = useService("menu");
        this.actionService = useService("action");
        this.orm = useService("orm");
        this.notification = useService("notification");
        this.rootRef = useRef("root");
        this.folderDialogRef = useRef("folderDialog");
        this.userId = user.userId;
        this.themes = THEMES;

        this.state = useState({
            query: "",
            editing: false,
            openFolderId: null,
            creatingFolder: false,
            newFolderName: "",
            showAllGroups: false,
            themePref: getThemePreference(this.userId),
            recents: getRecents(this.userId),
            dropTarget: null, // {key, mode: "before"|"after"|"folder"}
        });
        this.drag = null; // {type: "app"|"folder", id}
        this.role = { label: _t("User"), collapseAdmin: true };

        onWillStart(async () => {
            const [isAccountant, isBilling] = await Promise.all([
                user.hasGroup("account.group_account_manager").catch(() => false),
                user.hasGroup("account.group_account_invoice").catch(() => false),
            ]);
            if (user.isSystem) {
                this.role = { label: _t("Admin"), collapseAdmin: false };
            } else if (isAccountant) {
                this.role = { label: _t("Accountant"), collapseAdmin: true };
            } else if (isBilling) {
                this.role = { label: _t("Billing"), collapseAdmin: true };
            }
            await this._seedDefaultFolders();
        });

        onMounted(() => {
            if (!fontsRequested) {
                fontsRequested = true;
                loadCSS(FONTS_URL).catch(() => {}); // system fonts are the fallback
            }
        });

        // body.editing while organising, removed again on exit or close
        useEffect(
            (editing) => {
                document.body.classList.toggle("editing", editing);
                return () => document.body.classList.remove("editing");
            },
            () => [this.state.editing]
        );
        onWillUnmount(() => document.body.classList.remove("editing"));

        // Focus the new folder name field when it appears
        useAutofocus();

        // Move focus into the folder dialog when it opens
        useEffect(
            (folderId) => {
                if (folderId) {
                    this.folderDialogRef.el?.querySelector(FOCUSABLE)?.focus();
                }
            },
            () => [this.state.openFolderId]
        );

        // Escape: cancel the folder name, then the folder dialog, then the overlay.
        // The search field keeps Escape while it still has text (AppsMenuSearchBar).
        useHotkey("escape", () => this.onEscape(), { bypassEditableProtection: true });
    }

    // = Data
    // ------------------------------------------------------------------------

    get apps() {
        const positions = this.props.appPositions || {};
        return [...this.menuService.getApps()].sort(
            (a, b) => (positions[a.id] ?? 999) - (positions[b.id] ?? 999)
        );
    }

    get appsById() {
        return Object.fromEntries(this.menuService.getApps().map((app) => [app.id, app]));
    }

    get folders() {
        return [...this.props.folders].sort((a, b) => a.position - b.position);
    }

    get currentApp() {
        return this.menuService.getCurrentApp();
    }

    get openFolder() {
        return this.props.folders.find((f) => f.id === this.state.openFolderId) || null;
    }

    get recentItems() {
        const byId = this.appsById;
        return this.state.recents
            .filter((r) => byId[r.id])
            .slice(0, RECENTS_SHOWN)
            .map((r) => ({ app: byId[r.id], ts: r.ts }));
    }

    get groups() {
        return groupApps(this.apps).map((group) => ({
            ...group,
            collapsed: group.key === "admin" && this.role.collapseAdmin && !this.state.showAllGroups,
        }));
    }

    get hasCollapsedGroup() {
        return this.groups.some((g) => g.collapsed);
    }

    get matchedFolders() {
        const query = this.state.query.trim();
        if (!query) {
            return this.folders;
        }
        const byId = this.appsById;
        const names = (folder) =>
            [folder.name, ...folder.app_ids.map((id) => byId[id]?.name || "")].join(" ");
        return fuzzyLookup(query, this.folders, names);
    }

    // = Header
    // ------------------------------------------------------------------------

    get controllerTitle() {
        const controller = this.actionService.currentController;
        return controller?.displayName || controller?.action?.display_name || controller?.action?.name || "";
    }

    get backLabel() {
        const title = this.controllerTitle || this.currentApp?.name;
        return title ? _t("Back to %s", title) : _t("Back");
    }

    get breadcrumb() {
        const parts = [];
        if (this.currentApp) {
            parts.push(this.currentApp.name);
        }
        const title = this.controllerTitle;
        if (title && title !== this.currentApp?.name) {
            parts.push(title);
        }
        return parts;
    }

    get theme() {
        return resolveTheme(this.state.themePref);
    }

    getHref(menu) {
        return `/odoo/${menu.actionPath || "action-" + menu.actionID}`;
    }

    relativeTime(ts) {
        return DateTime.fromMillis(ts).toRelative({ locale: user.lang?.replace("_", "-") }) || "";
    }

    isCurrent(app) {
        return this.currentApp?.id === app.id;
    }

    // = Actions
    // ------------------------------------------------------------------------

    close() {
        this.props.onClose();
    }

    onSelectApp(app) {
        this.props.onSelect(app);
    }

    onSelectFolderApp(app) {
        this.state.openFolderId = null;
        this.props.onSelect(app);
    }

    onEscape() {
        if (this.state.creatingFolder) {
            this.cancelNewFolder();
        } else if (this.state.openFolderId) {
            this.closeFolder();
        } else {
            this.close();
        }
    }

    onSearch(filteredApps, query = "") {
        this.state.query = query;
    }

    onClearRecents() {
        clearRecents(this.userId);
        this.state.recents = [];
    }

    onThemeChange(ev) {
        this.state.themePref = ev.target.value;
        setThemePreference(this.userId, ev.target.value);
    }

    toggleEditing() {
        this.state.editing = !this.state.editing;
        this.state.dropTarget = null;
    }

    toggleAllGroups() {
        this.state.showAllGroups = !this.state.showAllGroups;
    }

    // = Folders
    // ------------------------------------------------------------------------

    async _seedDefaultFolders() {
        if (this.props.folders.length || isFoldersSeeded(this.userId)) {
            return;
        }
        markFoldersSeeded(this.userId);
        const specs = defaultFolderSpecs(this.menuService.getApps());
        try {
            for (const [position, spec] of specs.entries()) {
                await this.orm.call("app.folder", "create_folder", [spec.name, spec.appIds, position]);
            }
            await this.props.reloadFolders();
        } catch {
            // Folders model missing (module not upgraded): the overlay works without folders
        }
    }

    openFolderDialog(folder) {
        if (this.drag) {
            return;
        }
        this.state.openFolderId = folder.id;
    }

    closeFolder() {
        const id = this.state.openFolderId;
        this.state.openFolderId = null;
        // Hand focus back to the folder tile that opened the dialog
        requestAnimationFrame(() =>
            this.rootRef.el?.querySelector(`.nexidoo-app-folder[data-folder-id="${id}"]`)?.focus()
        );
    }

    startNewFolder() {
        this.state.creatingFolder = true;
        this.state.newFolderName = "";
    }

    cancelNewFolder() {
        this.state.creatingFolder = false;
        this.state.newFolderName = "";
    }

    /** Enter (form submit) or leaving the field; runs once per new folder */
    async confirmNewFolder() {
        if (!this.state.creatingFolder) {
            return;
        }
        const name = this.state.newFolderName.trim();
        if (!name) {
            this.cancelNewFolder();
            return;
        }
        this.cancelNewFolder();
        const folder = await this._createFolder(name, []);
        if (folder) {
            // A new folder is empty: switch to Edit mode so apps can be dropped in
            this.state.editing = true;
        }
    }

    async _createFolder(name, appIds) {
        try {
            const folder = await this.orm.call("app.folder", "create_folder", [
                name,
                appIds,
                this.props.folders.length,
            ]);
            await this.props.reloadFolders();
            return folder;
        } catch {
            this.notification.add(_t("Folders need the module to be upgraded first."), { type: "danger" });
            return null;
        }
    }

    async renameFolder(ev) {
        const folder = this.openFolder;
        const name = ev.target.value.trim();
        if (!folder || !name || name === folder.name) {
            ev.target.value = folder?.name || "";
            return;
        }
        await this.orm.call("app.folder", "update_folder", [folder.id, { name }]);
        await this.props.reloadFolders();
    }

    async deleteFolder() {
        const folder = this.openFolder;
        if (!folder) {
            return;
        }
        this.state.openFolderId = null;
        await this.orm.call("app.folder", "delete_folder", [folder.id]);
        await this.props.reloadFolders();
        this.notification.add(_t('Folder "%s" deleted', folder.name), { type: "info" });
    }

    async removeFromFolder(appId) {
        const folder = this.openFolder;
        if (folder) {
            await this.orm.call("app.folder", "remove_app_from_folder", [folder.id, appId]);
            await this.props.reloadFolders();
        }
    }

    // = Drag and drop (Edit mode only)
    // ------------------------------------------------------------------------

    onAppDragStart(app) {
        this.drag = { type: "app", id: app.id };
    }

    onFolderDragStart(folder) {
        this.drag = { type: "folder", id: folder.id };
    }

    onDragEnd() {
        this.drag = null;
        this.state.dropTarget = null;
    }

    _dropMode(ev) {
        const rect = ev.currentTarget.getBoundingClientRect();
        const x = (ev.clientX - rect.left) / rect.width;
        if (Math.abs(x - 0.5) < FOLDER_DROP_HALF_WIDTH) {
            return "folder";
        }
        return x < 0.5 ? "before" : "after";
    }

    onAppDragOver(app, ev) {
        if (!this.drag || (this.drag.type === "app" && this.drag.id === app.id)) {
            return;
        }
        const mode = this.drag.type === "app" ? this._dropMode(ev) : null;
        const key = `app_${app.id}`;
        if (mode && (this.state.dropTarget?.key !== key || this.state.dropTarget.mode !== mode)) {
            this.state.dropTarget = { key, mode };
        }
    }

    onAppDragLeave(app) {
        if (this.state.dropTarget?.key === `app_${app.id}`) {
            this.state.dropTarget = null;
        }
    }

    onFolderDragOver(folder) {
        if (this.drag && !(this.drag.type === "folder" && this.drag.id === folder.id)) {
            this.state.dropTarget = { key: `folder_${folder.id}`, mode: "folder" };
        }
    }

    onFolderDragLeave(folder) {
        if (this.state.dropTarget?.key === `folder_${folder.id}`) {
            this.state.dropTarget = null;
        }
    }

    dropClass(key) {
        const target = this.state.dropTarget;
        return target && target.key === key ? `nx-drop-${target.mode}` : "";
    }

    async onAppDrop(targetApp, ev) {
        const drag = this.drag;
        const mode = this.state.dropTarget?.mode || this._dropMode(ev);
        this.onDragEnd();
        if (!drag || drag.type !== "app" || drag.id === targetApp.id) {
            return;
        }
        if (mode === "folder") {
            const folder = await this._createFolder(_t("New folder"), [targetApp.id, drag.id]);
            if (folder?.id) {
                this.state.openFolderId = folder.id;
                // Name it straight away
                requestAnimationFrame(() => this.folderDialogRef.el?.querySelector("input")?.select());
            }
            return;
        }
        const order = this.apps.map((app) => app.id).filter((id) => id !== drag.id);
        const index = order.indexOf(targetApp.id) + (mode === "after" ? 1 : 0);
        order.splice(index, 0, drag.id);
        const positions = Object.fromEntries(order.map((id, i) => [id, i]));
        await this.orm.call("user.app.position", "save_user_app_positions", [positions]);
        await this.props.reloadPositions();
    }

    async onFolderDrop(folder) {
        const drag = this.drag;
        this.onDragEnd();
        if (!drag) {
            return;
        }
        if (drag.type === "app") {
            if (!folder.app_ids.includes(drag.id)) {
                await this.orm.call("app.folder", "add_app_to_folder", [folder.id, drag.id]);
                await this.props.reloadFolders();
                const app = this.appsById[drag.id];
                this.notification.add(_t("%(app)s added to %(folder)s", { app: app?.name, folder: folder.name }), {
                    type: "success",
                });
            }
        } else if (drag.id !== folder.id) {
            const order = this.folders.map((f) => f.id).filter((id) => id !== drag.id);
            order.splice(order.indexOf(folder.id), 0, drag.id);
            for (const [position, id] of order.entries()) {
                await this.orm.call("app.folder", "update_folder", [id, { position }]);
            }
            await this.props.reloadFolders();
        }
    }

    // Reordering inside the folder dialog
    onFolderAppDragStart(appId) {
        if (this.state.editing) {
            this.drag = { type: "folderApp", id: appId };
        }
    }

    onFolderAppDragOver(appId) {
        if (this.drag?.type === "folderApp" && this.drag.id !== appId) {
            this.state.dropTarget = { key: `fapp_${appId}`, mode: "before" };
        }
    }

    async onFolderAppDrop(targetId) {
        const drag = this.drag;
        const folder = this.openFolder;
        this.onDragEnd();
        if (drag?.type !== "folderApp" || !folder || drag.id === targetId) {
            return;
        }
        const appIds = folder.app_ids.filter((id) => id !== drag.id);
        appIds.splice(appIds.indexOf(targetId), 0, drag.id);
        await this.orm.call("app.folder", "update_folder", [folder.id, { app_ids: appIds }]);
        await this.props.reloadFolders();
    }

    // = Keyboard: focus trap, "/" and "h", arrow keys in tile grids
    // ------------------------------------------------------------------------

    onKeydown(ev) {
        const editable = ev.target.closest("input, textarea, select, [contenteditable]");
        if (ev.key === "Tab") {
            this._trapFocus(ev);
        } else if (!editable && ev.key === "/" && !this.state.openFolderId) {
            ev.preventDefault();
            this.rootRef.el.querySelector(".nexidoo-search-input")?.focus();
        } else if (!editable && ev.key.startsWith("Arrow")) {
            this._moveInGrid(ev);
        }
    }

    _trapFocus(ev) {
        const scope = this.state.openFolderId ? this.folderDialogRef.el : this.rootRef.el;
        if (!scope) {
            return;
        }
        const items = [...scope.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length);
        if (!items.length) {
            return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (!scope.contains(active)) {
            ev.preventDefault();
            first.focus();
        } else if (ev.shiftKey && active === first) {
            ev.preventDefault();
            last.focus();
        } else if (!ev.shiftKey && active === last) {
            ev.preventDefault();
            first.focus();
        }
    }

    _moveInGrid(ev) {
        const grid = ev.target.closest("[data-nx-grid]");
        if (!grid) {
            return;
        }
        const tiles = [...grid.querySelectorAll("[data-nx-tile]")].filter((el) => el.getClientRects().length);
        const index = tiles.indexOf(ev.target);
        if (index === -1) {
            return;
        }
        const top = tiles[0].getBoundingClientRect().top;
        const columns = Math.max(1, tiles.filter((el) => Math.abs(el.getBoundingClientRect().top - top) < 4).length);
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[ev.key];
        const next = tiles[index + step];
        if (next) {
            ev.preventDefault();
            next.focus();
        }
    }
}
