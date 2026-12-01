/** @odoo-module **/

/**
 * App tabs: every app opened from the apps menu gets its own tab under the
 * navbar, so users can hop between apps without losing their place.
 *
 * A tab stores the router state of the action stack it was showing (the
 * breadcrumbs, view type and record id) plus the search state of the view it
 * was on (filters, group by, facets, search panel), which the action service
 * restores through the router's hidden `globalState` key. Switching tabs saves the current
 * tab, puts the target tab's state back in the router and lets the web client
 * reload it through its normal ROUTE_CHANGE path, exactly like browser
 * back/forward. Unsaved form changes are committed first (or block the switch
 * if the record is invalid), the same as clicking a breadcrumb.
 *
 * Tabs can be reordered by dragging. Tabs live in sessionStorage: they survive a reload, and each browser tab or
 * window keeps its own set.
 */

import { reactive } from "@odoo/owl";
import { browser } from "@web/core/browser/browser";
import { router, routerBus } from "@web/core/browser/router";
import { registry } from "@web/core/registry";
import { user } from "@web/core/user";
import { clearUncommittedChanges } from "@web/webclient/actions/action_service";

const MAX_TABS = 12;
// Router keys that belong to the session, not to a tab.
const SESSION_KEYS = ["debug", "lang"];

function clone(value) {
    return value ? JSON.parse(JSON.stringify(value)) : value;
}

function nextTick() {
    return new Promise((resolve) => browser.setTimeout(resolve));
}

export const appTabsService = {
    dependencies: ["menu", "ui"],

    start(env, { menu, ui }) {
        const storageKey = `nx_app_tabs_${user.userId}`;
        const state = reactive({ tabs: [], activeId: null });
        let nextId = 1;

        // ------------------------------------------------------------------
        // Persistence
        // ------------------------------------------------------------------
        try {
            const saved = JSON.parse(browser.sessionStorage.getItem(storageKey) || "null");
            if (Array.isArray(saved?.tabs) && saved.tabs.length) {
                state.tabs = saved.tabs;
                state.activeId = saved.activeId;
                nextId = Math.max(...saved.tabs.map((t) => t.id)) + 1;
            }
        } catch {
            // Corrupt or unavailable storage: start with no tabs.
        }
        if (!state.tabs.some((t) => t.id === state.activeId)) {
            state.activeId = state.tabs[0]?.id ?? null;
        }

        function persist() {
            try {
                browser.sessionStorage.setItem(
                    storageKey,
                    JSON.stringify({ tabs: state.tabs, activeId: state.activeId })
                );
            } catch {
                // Storage full or blocked: tabs still work for this page view.
            }
        }

        // ------------------------------------------------------------------
        // Helpers
        // ------------------------------------------------------------------
        function activeTab() {
            return state.tabs.find((t) => t.id === state.activeId);
        }

        function enabled() {
            return !ui.isSmall;
        }

        function createTab(appId) {
            state.tabs.push({
                id: nextId++,
                appId: appId ?? menu.getCurrentApp()?.id ?? null,
                title: "",
                routerState: null,
                globalState: null,
                lastUsed: Date.now(),
            });
            const tab = state.tabs.at(-1);
            state.activeId = tab.id;
            // Over the cap: drop the least recently used tab other than this one.
            if (state.tabs.length > MAX_TABS) {
                const lru = state.tabs
                    .filter((t) => t.id !== tab.id)
                    .reduce((a, b) => (a.lastUsed <= b.lastUsed ? a : b));
                state.tabs.splice(state.tabs.indexOf(lru), 1);
            }
            persist();
            return tab;
        }

        /** Copy the router's current state into the active tab. */
        function sync() {
            const current = router.current;
            if (!current?.actionStack?.length) {
                return;
            }
            const tab = activeTab() || createTab();
            const routerState = clone(current);
            for (const key of SESSION_KEYS) {
                delete routerState[key];
            }
            tab.routerState = routerState;
            tab.title = current.actionStack.at(-1)?.displayName || "";
            const app = menu.getCurrentApp();
            if (app) {
                tab.appId = app.id;
            }
            persist();
        }

        /** Remember the search state (filters, group by...) of the current view. */
        function saveSearch() {
            const tab = activeTab();
            if (!tab) {
                return;
            }
            let globalState = null;
            try {
                globalState = env.services.action.currentController?.getGlobalState?.() || null;
            } catch {
                // A view without exportable state: nothing to keep.
            }
            tab.globalState = clone(globalState);
            persist();
        }

        /**
         * Commit pending changes in the current view and save the current tab.
         * Resolves to false when the view refuses to be left (invalid record).
         */
        async function leaveCurrent() {
            if (!(await clearUncommittedChanges(env))) {
                return false;
            }
            // Let debounced router pushes (e.g. a new record id after save) land
            // in the tab they belong to before the active tab changes.
            await nextTick();
            sync();
            saveSearch();
            return true;
        }

        // Keep the active tab in step with every router update. The router
        // debounces pushes with setTimeout, so sync on the tick after.
        for (const method of ["pushState", "replaceState"]) {
            const original = router[method];
            router[method] = (...args) => {
                original(...args);
                browser.setTimeout(sync);
            };
        }

        env.bus.addEventListener("MENUS:APP-CHANGED", () => {
            const tab = activeTab();
            const app = menu.getCurrentApp();
            if (tab && app && tab.appId !== app.id) {
                tab.appId = app.id;
                persist();
            }
        });

        // ------------------------------------------------------------------
        // Public API
        // ------------------------------------------------------------------
        const originalSelectMenu = menu.selectMenu;

        async function activate(tabId) {
            const tab = state.tabs.find((t) => t.id === tabId);
            if (!tab || tabId === state.activeId) {
                return;
            }
            if (!(await leaveCurrent())) {
                return;
            }
            state.activeId = tab.id;
            tab.lastUsed = Date.now();
            persist();

            if (!tab.routerState) {
                // Never finished loading: start the app again.
                const app = tab.appId && menu.getMenu(tab.appId);
                if (app) {
                    await originalSelectMenu.call(menu, app);
                }
                return;
            }
            if (tab.appId) {
                // loadRouterState uses this to pick the app when several menus
                // point at the same action.
                browser.sessionStorage.setItem("menu_id", tab.appId);
            }
            const routerState = clone(tab.routerState);
            if (tab.globalState) {
                routerState.globalState = clone(tab.globalState);
            } else {
                delete routerState.globalState;
            }
            router.pushState(routerState, { replace: true, sync: true });
            routerBus.trigger("ROUTE_CHANGE");
        }

        async function close(tabId) {
            if (state.tabs.length <= 1) {
                return;
            }
            const index = state.tabs.findIndex((t) => t.id === tabId);
            if (index === -1) {
                return;
            }
            if (tabId === state.activeId) {
                const neighbour = state.tabs[index + 1] || state.tabs[index - 1];
                await activate(neighbour.id);
                if (state.activeId === tabId) {
                    return; // switch was blocked by an unsaved, invalid record
                }
            }
            const i = state.tabs.findIndex((t) => t.id === tabId);
            if (i !== -1) {
                state.tabs.splice(i, 1);
                persist();
            }
        }

        /** Move a tab before another one (or to the end when beforeId is null). */
        function move(tabId, beforeId) {
            const from = state.tabs.findIndex((t) => t.id === tabId);
            if (from === -1 || tabId === beforeId) {
                return;
            }
            const [tab] = state.tabs.splice(from, 1);
            const to = state.tabs.findIndex((t) => t.id === beforeId);
            state.tabs.splice(to === -1 ? state.tabs.length : to, 0, tab);
            persist();
        }

        async function closeOthers(tabId) {
            if (tabId !== state.activeId) {
                await activate(tabId);
                if (state.activeId !== tabId) {
                    return;
                }
            }
            state.tabs = state.tabs.filter((t) => t.id === tabId);
            persist();
        }

        /**
         * Root app chosen (apps menu, folders, search): reuse its tab if one is
         * open, otherwise open a new tab. Sub-menus, and the current app's own
         * entry, keep the stock behaviour inside the current tab.
         */
        menu.selectMenu = async function (target) {
            const item = typeof target === "number" ? menu.getMenu(target) : target;
            if (!enabled() || !item || item.id !== item.appID) {
                return originalSelectMenu.call(menu, target);
            }
            const current = activeTab();
            if (current && current.appId === item.id) {
                return originalSelectMenu.call(menu, target);
            }
            const existing = state.tabs.find((t) => t.appId === item.id);
            if (existing) {
                return activate(existing.id);
            }
            if (current && !(await leaveCurrent())) {
                return;
            }
            createTab(item.id);
            return originalSelectMenu.call(menu, target);
        };

        return {
            state,
            activate,
            close,
            closeOthers,
            move,
            get enabled() {
                return enabled();
            },
        };
    },
};

registry.category("services").add("nexidoo_app_tabs", appTabsService);
