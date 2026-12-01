/** @odoo-module **/
/**
 * Nexidoo apps overlay (drawer mode of the apps menu)
 *
 * Header with Back / breadcrumb / close, search with result count, a row of
 * recently used apps, and every app grouped by category, as tiles (list) or
 * as a board with a card per category (kanban). Arranging happens on the
 * board: apps are dragged between cards, cards are renamed and rearranged,
 * and the cards pack into a grid (a tall card has short ones beside it). Colours come from overlay_tokens.scss through
 * data-theme on the root, which follows the design of the user's theme
 * (systray picker), so switching theme never touches layout.
 */

import { Component, onMounted, onWillStart, onWillUnmount, useEffect, useRef, useState } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { loadCSS } from "@web/core/assets";
import { user } from "@web/core/user";
import { useAutofocus, useService } from "@web/core/utils/hooks";
import { useHotkey } from "@web/core/hotkeys/hotkey_hook";
import { AppMenuItem } from "@nexidoo_complete_theme/components/apps_menu_item/apps_menu_item";
import { AppsMenuSearchBar } from "@nexidoo_complete_theme/components/searchbar/searchbar";
import {
    RECENTS_SHOWN,
    clearRecents,
    getAllAppsView,
    getRecents,
    buildCategories,
    customKey,
    getCustomCategories,
    newCustomKey,
    OTHER_CATEGORY,
    groupApps,
    naturalCategoryKey,
    setAllAppsView,
    setCustomCategories,
} from "./overlay_catalog";

const { DateTime } = luxon;

const FONTS_URL =
    "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600&display=swap";
let fontsRequested = false;

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// While dragging, a scroll step larger than this (px) is a jump and is undone
const DRAG_SCROLL_JUMP = 150;

// Collapsed for non-admin roles (also holds Settings and Apps, see get_app_store_categories)
const ADMIN_CATEGORY = "base.module_category_administration";


export class AppsOverlay extends Component {
    static template = "nexidoo_complete_theme.AppsOverlay";
    static components = { AppMenuItem, AppsMenuSearchBar };
    static props = {
        appPositions: Object,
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
        this.boardRef = useRef("board");
        this.userId = user.userId;
        this.themeState = useState(useService("nexidoo_theme").state);

        this.state = useState({
            query: "",
            showAllGroups: false,
            allView: getAllAppsView(this.userId),
            categories: {}, // {appId: categoryKey} chosen in the kanban view
            store: { categories: [], apps: {} }, // Apps-module categories (server)
            layout: { order: [], labels: {}, custom: [] }, // card order, names, own categories (server)
            creatingCategory: false,
            newCategoryName: "",
            renamingKey: null,
            renameValue: "",
            recents: getRecents(this.userId),
            dropTarget: null, // {key, mode: "before"|"after"|"end"}
        });
        this.drag = null; // {type: "app"|"category", id}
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
            await this._loadCategories();
        });

        onMounted(() => {
            if (!fontsRequested) {
                fontsRequested = true;
                loadCSS(FONTS_URL).catch(() => {}); // system fonts are the fallback
            }
        });

        // Focus the new category / rename field when it appears
        useAutofocus({ refName: "categoryName" });
        useAutofocus({ refName: "renameInput", selectAll: true });

        // Board: each card spans as many grid rows as its height needs, so
        // short cards fill the space beside tall ones (see .nx-board)
        useEffect(() => this._packBoard());
        const onResize = () => this._packBoard();
        onMounted(() => {
            window.addEventListener("resize", onResize);
            document.fonts?.ready.then(onResize); // text height settles once fonts load
        });

        // Hold the drawer's scroll position while something is dragged: the
        // browser's small edge auto-scroll steps pass, a jump is undone
        this.dragScrollTop = null;
        const root = () => this.rootRef.el;
        const onDragStartCapture = () => {
            this.dragScrollTop = root()?.scrollTop ?? null;
        };
        const onDragFinished = () => {
            this.dragScrollTop = null;
        };
        const onScroll = () => {
            const el = root();
            if (!el || this.dragScrollTop === null) {
                return;
            }
            if (Math.abs(el.scrollTop - this.dragScrollTop) > DRAG_SCROLL_JUMP) {
                el.scrollTop = this.dragScrollTop;
            } else {
                this.dragScrollTop = el.scrollTop;
            }
        };
        onMounted(() => {
            const el = root();
            el.addEventListener("dragstart", onDragStartCapture, true);
            el.addEventListener("dragend", onDragFinished, true);
            el.addEventListener("drop", onDragFinished, true);
            el.addEventListener("scroll", onScroll, { passive: true });
        });
        onWillUnmount(() => {
            const el = root();
            el?.removeEventListener("dragstart", onDragStartCapture, true);
            el?.removeEventListener("dragend", onDragFinished, true);
            el?.removeEventListener("drop", onDragFinished, true);
            el?.removeEventListener("scroll", onScroll);
        });
        onWillUnmount(() => window.removeEventListener("resize", onResize));

        // Escape: cancel a category name being typed, then close the overlay.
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

    get currentApp() {
        return this.menuService.getCurrentApp();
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
            collapsed: group.key === ADMIN_CATEGORY && this.role.collapseAdmin && !this.state.showAllGroups,
        }));
    }

    get groups() {
        return this._withCollapsed(
            groupApps(this.apps, this.categoryList, this.state.store, this.state.categories)
        );
    }

    /**
     * Kanban cards: categories holding apps, plus the user's own empty ones
     * (just made, to drop apps into); other empty cards are hidden.
     */
    get columns() {
        return this._withCollapsed(
            groupApps(this.apps, this.categoryList, this.state.store, this.state.categories, {
                includeEmpty: true,
            }).filter((col) => col.apps.length || col.custom)
        );
    }

    /** Apps-module categories, then the user's own, then Other */
    get categoryList() {
        return buildCategories(this.state.store, this.state.categories, this.state.layout);
    }

    get isKanban() {
        return this.state.allView === "kanban";
    }

    get hasCollapsedGroup() {
        return this.groups.some((g) => g.collapsed);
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

    onEscape() {
        if (this.state.renamingKey) {
            this.cancelRename();
        } else if (this.state.creatingCategory) {
            this.cancelNewCategory();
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

    toggleAllGroups() {
        this.state.showAllGroups = !this.state.showAllGroups;
    }

    // = Kanban: drag apps between category cards, pack the cards in a grid
    // ------------------------------------------------------------------------

    onAppDragStart(app) {
        this.drag = { type: "app", id: app.id };
    }

    onDragEnd() {
        this.drag = null;
        this.state.dropTarget = null;
    }

    dropClass(key) {
        const target = this.state.dropTarget;
        return target && target.key === key ? `nx-drop-${target.mode}` : "";
    }

    /**
     * Masonry packing: the board has small fixed rows (grid-auto-rows) and
     * fills gaps (grid-auto-flow: dense); each card spans the rows its
     * content needs, so one-row cards sit beside a card two or three rows tall.
     */
    _packBoard() {
        const board = this.boardRef.el;
        if (!board) {
            return;
        }
        const style = getComputedStyle(board);
        const row = parseFloat(style.gridAutoRows) || 4;
        const gap = parseFloat(style.rowGap) || 0;
        // Cards are top-aligned, so their height is their content's whatever
        // they span; never reset spans first, as that collapses the board for
        // a moment and the drawer scrolls back to the top (e.g. on drag over)
        for (const card of board.children) {
            const height = card.getBoundingClientRect().height;
            const span = `span ${Math.max(1, Math.ceil((height + gap) / (row + gap)))}`;
            if (card.style.gridRowEnd !== span) {
                card.style.gridRowEnd = span;
            }
        }
    }

    async _loadCategories() {
        const call = (method, fallback) =>
            this.orm.call("user.app.position", method, []).catch(() => fallback);
        const [categories, store, layout] = await Promise.all([
            call("get_user_app_categories", {}),
            call("get_app_store_categories", { categories: [], apps: {} }),
            call("get_category_layout", null),
        ]);
        this.state.categories = categories;
        this.state.store = store;
        if (layout) {
            this.state.layout = layout;
            await this._adoptBrowserCategories();
        }
    }

    /** Own categories an earlier version kept in this browser go to the server layout */
    async _adoptBrowserCategories() {
        const names = getCustomCategories(this.userId);
        if (!names.length) {
            return;
        }
        const layout = this.state.layout;
        const custom = [...layout.custom];
        const labels = { ...layout.labels };
        for (const name of names) {
            const key = customKey(name);
            if (!custom.includes(key)) {
                custom.push(key);
                labels[key] = labels[key] || name.trim();
            }
        }
        if (await this._saveLayout({ ...layout, custom, labels })) {
            setCustomCategories(this.userId, []);
        }
    }

    /** Show the new layout straight away and store it; put the old one back on failure */
    async _saveLayout(layout) {
        const previous = this.state.layout;
        this.state.layout = layout;
        try {
            await this.orm.call("user.app.position", "save_category_layout", [layout]);
            return true;
        } catch {
            this.state.layout = previous;
            this.notification.add(_t("The category layout could not be saved."), { type: "danger" });
            return false;
        }
    }

    /** Another category already has this name (case-insensitive) */
    _labelTaken(name, exceptKey = null) {
        const lower = name.toLowerCase();
        const taken = this.categoryList.find((c) => c.key !== exceptKey && c.label.toLowerCase() === lower);
        if (taken) {
            this.notification.add(_t("There is already a category called %s.", taken.label), {
                type: "warning",
            });
        }
        return Boolean(taken);
    }

    // = The user's own categories (kanban view)
    // ------------------------------------------------------------------------

    startNewCategory() {
        this.state.creatingCategory = true;
        this.state.newCategoryName = "";
    }

    cancelNewCategory() {
        this.state.creatingCategory = false;
        this.state.newCategoryName = "";
    }

    confirmNewCategory() {
        if (!this.state.creatingCategory) {
            return;
        }
        const name = this.state.newCategoryName.trim();
        this.cancelNewCategory();
        if (!name || this._labelTaken(name)) {
            return;
        }
        // A new card goes first, so it is in view to drop apps into
        const key = newCustomKey();
        const layout = this.state.layout;
        const order = this.categoryList.map((c) => c.key).filter((k) => k !== OTHER_CATEGORY.key);
        return this._saveLayout({
            order: [key, ...order],
            custom: [...layout.custom, key],
            labels: { ...layout.labels, [key]: name },
        });
    }

    onNewCategoryKeydown(ev) {
        if (ev.key === "Escape") {
            ev.stopPropagation();
            this.cancelNewCategory();
        }
    }

    /** Remove one of the user's own categories; only offered once it is empty */
    removeCategory(column) {
        if (!column.custom || column.apps.length) {
            return;
        }
        const layout = this.state.layout;
        const labels = { ...layout.labels };
        delete labels[column.key];
        return this._saveLayout({
            order: layout.order.filter((key) => key !== column.key),
            custom: layout.custom.filter((key) => key !== column.key),
            labels,
        });
    }

    // = Rename a category card (an empty name gives the default back)
    // ------------------------------------------------------------------------

    startRename(column) {
        this.state.renamingKey = column.key;
        this.state.renameValue = column.label;
    }

    cancelRename() {
        this.state.renamingKey = null;
        this.state.renameValue = "";
    }

    confirmRename() {
        const key = this.state.renamingKey;
        if (!key) {
            return;
        }
        const column = this.categoryList.find((c) => c.key === key);
        const name = this.state.renameValue.trim();
        this.cancelRename();
        if (!column || name === column.label || (name && this._labelTaken(name, key))) {
            return;
        }
        const labels = { ...this.state.layout.labels };
        if (!name || (name === column.defaultLabel && !column.custom)) {
            if (column.custom) {
                return; // an own category keeps a name
            }
            delete labels[key];
        } else {
            labels[key] = name;
        }
        return this._saveLayout({ ...this.state.layout, labels });
    }

    onRenameKeydown(ev) {
        if (ev.key === "Escape") {
            ev.stopPropagation();
            this.cancelRename();
        } else if (ev.key === "Enter") {
            ev.preventDefault();
            this.confirmRename();
        }
    }

    // = Rearrange category cards: drag a card by its title bar
    // ------------------------------------------------------------------------

    onCategoryDragStart(column, ev) {
        if (column.key === OTHER_CATEGORY.key || this.state.renamingKey === column.key) {
            ev.preventDefault();
            return;
        }
        this.drag = { type: "category", id: column.key };
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", column.label); // needed by Firefox to start a drag
    }

    _categoryDragOver(column, el, ev) {
        if (column.key === this.drag.id || column.key === OTHER_CATEGORY.key) {
            return;
        }
        const rect = el.getBoundingClientRect();
        const mode = ev.clientX - rect.left < rect.width / 2 ? "before" : "after";
        const key = `col_${column.key}`;
        if (this.state.dropTarget?.key !== key || this.state.dropTarget.mode !== mode) {
            this.state.dropTarget = { key, mode };
        }
    }

    /** Move a card before or after another one and store the new card order */
    moveCategory(key, targetKey, mode) {
        if (key === targetKey || targetKey === OTHER_CATEGORY.key) {
            return;
        }
        const order = this.categoryList.map((c) => c.key).filter((k) => k !== OTHER_CATEGORY.key && k !== key);
        const index = order.indexOf(targetKey);
        if (index === -1) {
            return;
        }
        order.splice(index + (mode === "after" ? 1 : 0), 0, key);
        return this._saveLayout({ ...this.state.layout, order });
    }

    _cardMode(ev) {
        const rect = ev.currentTarget.getBoundingClientRect();
        return ev.clientX - rect.left < rect.width / 2 ? "before" : "after";
    }

    _columnOfApp(appId) {
        return this.columns.find((col) => col.apps.some((a) => a.id === appId));
    }

    onCardDragOver(app, ev) {
        if (this.drag?.type === "category") {
            this._categoryDragOver(this._columnOfApp(app.id), ev.currentTarget.closest(".nx-col"), ev);
            return;
        }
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
        if (drag?.type === "category") {
            return this.moveCategory(drag.id, this._columnOfApp(targetApp.id).key, mode);
        }
        if (drag?.type !== "app" || drag.id === targetApp.id) {
            return;
        }
        const column = this.columns.find((col) => col.apps.some((a) => a.id === targetApp.id));
        const index = column.apps.findIndex((a) => a.id === targetApp.id) + (mode === "after" ? 1 : 0);
        return this.moveApp(drag.id, column.key, index);
    }

    onColumnDragOver(column, ev) {
        if (this.drag?.type === "category") {
            this._categoryDragOver(column, ev.currentTarget, ev);
        } else if (this.drag?.type === "app") {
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
        const mode = this.state.dropTarget?.mode;
        this.onDragEnd();
        if (drag?.type === "category") {
            return this.moveCategory(drag.id, column.key, mode);
        }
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
        const category = naturalCategoryKey(app, this.state.store) === categoryKey ? false : categoryKey;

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

    // = Keyboard: focus trap, "/" and "h", arrow keys in tile grids
    // ------------------------------------------------------------------------

    onKeydown(ev) {
        const editable = ev.target.closest("input, textarea, select, [contenteditable]");
        if (ev.key === "Tab") {
            this._trapFocus(ev);
        } else if (!editable && ev.key === "/") {
            ev.preventDefault();
            this.rootRef.el.querySelector(".nexidoo-search-input")?.focus();
        } else if (!editable && ev.key.startsWith("Arrow") && !ev.altKey) {
            this._moveInGrid(ev);
        }
    }

    _trapFocus(ev) {
        const scope = this.rootRef.el;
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
