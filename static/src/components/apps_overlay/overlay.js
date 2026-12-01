/** @odoo-module **/
/**
 * Nexidoo apps overlay (drawer mode of the apps menu)
 *
 * Header with Back / breadcrumb / Edit / close, search with result count,
 * recently used apps, folders, and every app grouped by category, as tiles
 * (list) or as a kanban board with a column per category. List tiles only
 * become draggable in Edit mode; kanban cards always are, since arranging is
 * what that view is for. Colours come from overlay_tokens.scss through
 * data-theme on the root, which follows the design of the user's theme
 * (systray picker), so switching theme never touches layout.
 */

import { Component, onMounted, onPatched, onWillStart, onWillUnmount, useEffect, useRef, useState } from "@odoo/owl";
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
    clearRecents,
    defaultFolderSpecs,
    getAllAppsView,
    getRecents,
    groupApps,
    isFoldersSeeded,
    markFoldersSeeded,
    naturalCategoryOf,
    setAllAppsView,
} from "./overlay_catalog";

const { DateTime } = luxon;

const FONTS_URL =
    "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600&display=swap";
let fontsRequested = false;

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Dropping on the middle half of a tile makes a folder, near its edges reorders
const FOLDER_DROP_HALF_WIDTH = 0.25;

// Alt + arrow on a kanban card: [column step, position step]
const CARD_MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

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
        this.themeState = useState(useService("nexidoo_theme").state);

        this.state = useState({
            query: "",
            editing: false,
            openFolderId: null,
            creatingFolder: false,
            newFolderName: "",
            showAllGroups: false,
            allView: getAllAppsView(this.userId),
            categories: {}, // {appId: categoryKey} chosen in the kanban view
            liveMessage: "", // announced after a keyboard move
            recents: getRecents(this.userId),
            dropTarget: null, // {key, mode: "before"|"after"|"folder"}
        });
        this.drag = null; // {type: "app"|"folder", id}
        this.focusCardAfterRender = null; // app id, after a keyboard move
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
            await Promise.all([this._seedDefaultFolders(), this._loadCategories()]);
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

        // A keyboard move re-renders the board and drops focus: put it back
        // on the moved card once OWL has patched the DOM
        onPatched(() => {
            const appId = this.focusCardAfterRender;
            if (appId) {
                this.focusCardAfterRender = null;
                this.rootRef.el?.querySelector(`[data-nx-card="${appId}"] [data-nx-tile]`)?.focus();
            }
        });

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

    _withCollapsed(groups) {
        return groups.map((group) => ({
            ...group,
            collapsed: group.key === "admin" && this.role.collapseAdmin && !this.state.showAllGroups,
        }));
    }

    get groups() {
        return this._withCollapsed(groupApps(this.apps, this.state.categories));
    }

    /** Kanban columns: every category, empty ones included as drop targets */
    get columns() {
        return this._withCollapsed(groupApps(this.apps, this.state.categories, { includeEmpty: true }));
    }

    get isKanban() {
        return this.state.allView === "kanban";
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

    /** Design of the user's theme: "accent" (Classic) or a fixed palette */
    get theme() {
        const design = this.themeState.theme?.design;
        return design && design !== "accent" ? design : "accent";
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

    setAllView(view) {
        this.state.allView = view;
        this.state.dropTarget = null;
        setAllAppsView(this.userId, view);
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

    // = Kanban: drag cards between category columns (always on in this view)
    // ------------------------------------------------------------------------

    async _loadCategories() {
        try {
            this.state.categories = await this.orm.call("user.app.position", "get_user_app_categories", []);
        } catch {
            this.state.categories = {}; // module not upgraded yet: natural categories
        }
    }

    _cardMode(ev) {
        const rect = ev.currentTarget.getBoundingClientRect();
        return ev.clientY - rect.top < rect.height / 2 ? "before" : "after";
    }

    onCardDragOver(app, ev) {
        if (this.drag?.type !== "app" || this.drag.id === app.id) {
            return;
        }
        const key = `card_${app.id}`;
        const mode = this._cardMode(ev);
        if (this.state.dropTarget?.key !== key || this.state.dropTarget.mode !== mode) {
            this.state.dropTarget = { key, mode };
        }
    }

    onCardDragLeave(app) {
        if (this.state.dropTarget?.key === `card_${app.id}`) {
            this.state.dropTarget = null;
        }
    }

    onCardDrop(targetApp, ev) {
        const drag = this.drag;
        const mode = this.state.dropTarget?.mode || this._cardMode(ev);
        this.onDragEnd();
        if (drag?.type !== "app" || drag.id === targetApp.id) {
            return;
        }
        const column = this.columns.find((col) => col.apps.some((a) => a.id === targetApp.id));
        const index = column.apps.findIndex((a) => a.id === targetApp.id) + (mode === "after" ? 1 : 0);
        return this.moveApp(drag.id, column.key, index);
    }

    onColumnDragOver(column) {
        if (this.drag?.type === "app") {
            const key = `col_${column.key}`;
            if (this.state.dropTarget?.key !== key) {
                this.state.dropTarget = { key, mode: "end" };
            }
        }
    }

    onColumnDragLeave(column, ev) {
        // Ignore leaving into a child of the column
        if (!ev.currentTarget.contains(ev.relatedTarget) && this.state.dropTarget?.key === `col_${column.key}`) {
            this.state.dropTarget = null;
        }
    }

    onColumnDrop(column) {
        const drag = this.drag;
        this.onDragEnd();
        if (drag?.type === "app") {
            return this.moveApp(drag.id, column.key, Infinity);
        }
    }

    /**
     * Put an app at `index` of a category column and save, per user, the new
     * order of every app plus the app's category (cleared when it is the one
     * its menu would give anyway). The order follows the board, column by
     * column, so list and kanban show the same sequence.
     */
    async moveApp(appId, categoryKey, index) {
        const app = this.appsById[appId];
        if (!app) {
            return;
        }
        const board = this.columns.map((col) => ({
            key: col.key,
            ids: col.apps.map((a) => a.id).filter((id) => id !== appId),
        }));
        const target = board.find((col) => col.key === categoryKey);
        if (!target) {
            return;
        }
        // An index taken before removing the dragged card shifts by one below it
        const sourceIndex = this.columns.find((c) => c.key === categoryKey)?.apps.findIndex((a) => a.id === appId);
        if (sourceIndex !== undefined && sourceIndex !== -1 && sourceIndex < index) {
            index -= 1;
        }
        target.ids.splice(Math.max(0, Math.min(index, target.ids.length)), 0, appId);
        const positions = Object.fromEntries(board.flatMap((col) => col.ids).map((id, i) => [id, i]));
        const category = naturalCategoryOf(app).key === categoryKey ? false : categoryKey;

        const previous = this.state.categories;
        const categories = { ...previous };
        if (category) {
            categories[appId] = category;
        } else {
            delete categories[appId];
        }
        this.state.categories = categories; // show the move straight away
        try {
            await this.orm.call("user.app.position", "save_user_app_positions", [
                positions,
                { [appId]: category },
            ]);
            await this.props.reloadPositions();
        } catch (error) {
            this.state.categories = previous;
            this.notification.add(_t("The new app layout could not be saved."), { type: "danger" });
            throw error;
        }
    }

    /** Alt + arrows on a focused card: left/right between columns, up/down within one */
    async _moveCardWithKeyboard(ev) {
        const card = ev.target.closest("[data-nx-card]");
        if (!card) {
            return false;
        }
        ev.preventDefault();
        ev.stopPropagation();
        const appId = Number(card.dataset.nxCard);
        const columns = this.columns;
        const colIndex = columns.findIndex((col) => col.apps.some((a) => a.id === appId));
        const column = columns[colIndex];
        const position = column.apps.findIndex((a) => a.id === appId);
        const [colStep, posStep] = CARD_MOVES[ev.key];
        let target = column;
        let index = position + posStep + (posStep > 0 ? 1 : 0); // past itself when moving down
        if (colStep) {
            target = columns[colIndex + colStep];
            index = Math.min(position, target ? target.apps.length : 0);
        }
        if (!target || index < 0 || (!colStep && position + posStep >= column.apps.length)) {
            return true;
        }
        this.focusCardAfterRender = appId;
        await this.moveApp(appId, target.key, index);
        const app = this.appsById[appId];
        this.state.liveMessage = colStep
            ? _t("%(app)s moved to %(category)s", { app: app.name, category: target.label })
            : _t("%(app)s moved to position %(position)s in %(category)s", {
                  app: app.name,
                  position: position + posStep + 1,
                  category: target.label,
              });
        this.focusCardAfterRender = appId; // the message renders once more
        return true;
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
        } else if (!editable && ev.altKey && CARD_MOVES[ev.key] && this.isKanban) {
            this._moveCardWithKeyboard(ev);
        } else if (!editable && ev.key.startsWith("Arrow") && !ev.altKey) {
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
