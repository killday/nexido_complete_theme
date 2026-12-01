/** @odoo-module **/
/**
 * Apps Menu Search Bar - Advanced Search with Submenu Support
 * Similar to web_responsive with fuzzy lookup and keyboard navigation
 */

import { Component, useState, useRef, onMounted, onPatched, onWillPatch } from "@odoo/owl";
import { useService, useAutofocus } from "@web/core/utils/hooks";
import { fuzzyLookup } from "@web/core/utils/search";
import { debounce } from "@web/core/utils/timing";
import { scrollTo } from "@web/core/utils/scrolling";
import { getWebIconData } from "@nexidoo_complete_theme/components/apps_menu_tools";

export class AppsMenuSearchBar extends Component {
    static template = "nexidoo_complete_theme.AppsMenuSearchBar";
    static props = {
        apps: Array,
        allApps: { type: Array, optional: true },
        onSearch: Function,
        // Overlay: matches it shows itself (folders), counted in "N results"
        extraCount: { type: Number, optional: true },
        slots: { type: Object, optional: true },
    };

    setup() {
        super.setup();
        this.menuService = useService("menu");
        this.state = useState({
            searchValue: "",
            rootItems: [],
            subItems: [],
            offset: 0,
            hasResults: false,
        });
        this.searchBarInput = useAutofocus({ refName: "searchInput" });
        this._searchMenus = debounce(this._searchMenus.bind(this), 200);
        this.searchItemsRef = useRef("searchItems");
        
        // Collect all menu items on setup
        this.rootMenuItems = this.getRootMenuItems();
        this.subMenuItems = this.getSubMenuItems();
        
        onWillPatch(this._computeResultOffset.bind(this));
        onPatched(this._scrollToHighlight.bind(this));
    }

    /**
     * Get root menu items (apps) - includes foldered apps when allApps is provided
     */
    getRootMenuItems() {
        // Use allApps if provided (drawer mode with folders), otherwise use apps
        const appsToShow = this.props.allApps || this.props.apps;
        return appsToShow.map(app => ({
            id: app.id,
            name: app.name,
            displayName: app.name,
            actionID: app.actionID,
            webIconData: getWebIconData(app),
            type: "app",
        }));
    }

    /**
     * Get submenu items from all apps (including foldered apps if available)
     */
    getSubMenuItems() {
        const response = [];
        // Use allApps if provided (drawer mode with folders), otherwise use apps
        const appsToSearch = this.props.allApps || this.props.apps;
        for (const app of appsToSearch) {
            const menuTree = this.menuService.getMenuAsTree(app.id);
            this._collectSubMenuItems(response, null, menuTree, app);
        }
        return response;
    }

    /**
     * Recursively collect submenu items
     */
    _collectSubMenuItems(memo, parentMenu, menu, app) {
        const menuCopy = { ...menu };
        menuCopy.displayName = menu.name.trim();
        
        if (parentMenu) {
            menuCopy.displayName = `${parentMenu.displayName} / ${menuCopy.displayName}`;
        }
        
        if (menuCopy.actionID && !(menu.actionID && app && menu.id === app.id)) {
            menuCopy.type = "submenu";
            menuCopy.appID = app?.id;
            menuCopy.appName = app?.name;
            memo.push(menuCopy);
        }
        
        for (const child of menuCopy.childrenTree || []) {
            this._collectSubMenuItems(memo, menuCopy, child, app);
        }
        
        return memo;
    }

    /**
     * Get total items count
     */
    get totalItemsCount() {
        return this.state.rootItems.length + this.state.subItems.length;
    }

    /**
     * Check if there are items to display
     */
    get hasItemsToDisplay() {
        return this.totalItemsCount > 0;
    }

    /** Everything the query matched, including what the parent shows (folders) */
    get resultCount() {
        return this.totalItemsCount + (this.props.extraCount || 0);
    }

    /**
     * Get highlight class for item
     */
    highlighted(index, isSubMenu = false) {
        let _index = index;
        if (isSubMenu) {
            _index = this.state.rootItems.length + index;
        }
        return _index === this.state.offset ? "highlight" : "";
    }

    onInput(ev) {
        const value = ev.target.value;
        this.state.searchValue = value;
        this.state.offset = 0;
        this._searchMenus(value);
    }

    _searchMenus(query) {
        this.state.hasResults = query !== "";
        
        if (!this.state.hasResults) {
            this.state.rootItems = [];
            this.state.subItems = [];
            this.props.onSearch(this.props.apps, "");
            return;
        }

        const searchField = (item) => item.displayName;
        
        // Fuzzy search on root items (apps)
        this.state.rootItems = fuzzyLookup(query, this.rootMenuItems, searchField);
        
        // Fuzzy search on submenu items
        this.state.subItems = fuzzyLookup(query, this.subMenuItems, searchField);
        
        // Process results to include breadcrumb paths
        for (const root of this.state.rootItems) {
            if (root.actionID) {
                root.path = `/odoo/action-${root.actionID}`;
            }
        }
        
        for (const item of this.state.subItems) {
            if (item.actionID) {
                item.path = `/odoo/action-${item.actionID}`;
            }
        }
        
        // Notify parent to update filtered apps
        if (this.state.rootItems.length > 0) {
            const appIds = this.state.rootItems.map(item => item.id);
            const filteredApps = this.props.apps.filter(app => appIds.includes(app.id));
            this.props.onSearch(filteredApps, query);
        } else {
            this.props.onSearch([], query);
        }
    }

    _computeResultOffset() {
        // Only write when the value changes: writing state in onWillPatch
        // schedules another render, and with no results the old clamp
        // alternated between -1 and 0 forever.
        const { state } = this;
        const maxOffset = Math.max(0, state.rootItems.length + state.subItems.length - 1);
        const offset = Math.min(Math.max(state.offset, 0), maxOffset);
        if (offset !== state.offset) {
            state.offset = offset;
        }
    }

    _scrollToHighlight() {
        const element = this.searchItemsRef.el;
        if (!element) return;
        
        const highlightedElement = element.querySelector(".highlight");
        if (highlightedElement) {
            scrollTo(highlightedElement, {
                behavior: "auto",
                block: "nearest",
            });
        }
    }

    onKeydown(ev) {
        const code = ev.code;
        
        if (code === "Escape") {
            // With text: clear it. Empty: let the apps menu close.
            if (this.state.searchValue) {
                ev.stopPropagation();
                ev.preventDefault();
                this.clear();
            }
        } else if (code === "Tab") {
            if (this.searchItemsRef.el) {
                ev.preventDefault();
                if (ev.shiftKey) {
                    this.state.offset--;
                } else {
                    this.state.offset++;
                }
            }
        } else if (code === "ArrowUp") {
            if (this.searchItemsRef.el) {
                ev.preventDefault();
                this.state.offset--;
            }
        } else if (code === "ArrowDown") {
            if (this.searchItemsRef.el) {
                ev.preventDefault();
                this.state.offset++;
            }
        } else if (code === "Enter") {
            if (this.hasItemsToDisplay && this.searchItemsRef.el) {
                ev.preventDefault();
                this._selectHighlightedSearchItem();
            }
        } else if (code === "Home") {
            if (this.searchItemsRef.el) {
                ev.preventDefault();
                this.state.offset = 0;
            }
        } else if (code === "End") {
            if (this.searchItemsRef.el) {
                ev.preventDefault();
                this.state.offset = this.totalItemsCount - 1;
            }
        }
    }

    _selectHighlightedSearchItem() {
        const element = this.searchItemsRef.el;
        if (!element) return;
        
        const highlightedElement = element.querySelector(".highlight > .search-item__link");
        if (highlightedElement) {
            highlightedElement.click();
        }
    }

    onRootItemClick(item) {
        const app = this.menuService.getMenu(item.id);
        if (app) {
            this.menuService.selectMenu(app);
            this.clear();
        }
    }

    onSubMenuItemClick(item) {
        // Navigate to the menu item's action
        if (item.actionID) {
            const menuItem = this.menuService.getMenu(item.id);
            if (menuItem) {
                this.menuService.selectMenu(menuItem);
                this.clear();
            }
        }
    }

    getAppLabel(item) {
        return item.appName || "";
    }

    clear() {
        this.state.searchValue = "";
        this.state.rootItems = [];
        this.state.subItems = [];
        this.state.hasResults = false;
        this.state.offset = 0;
        this.props.onSearch(this.props.apps, "");
        if (this.searchBarInput.el) {
            this.searchBarInput.el.focus();
        }
    }
}
