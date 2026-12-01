/** @odoo-module **/
/**
 * Apps overlay catalog: categories, recents and the All apps view.
 * Pure helpers (no OWL), so the overlay component stays about rendering.
 *
 * Apps are matched on their root menu xmlid ("account.menu_finance"), which
 * stays stable across databases and languages, unlike menu names.
 */

import { _t } from "@web/core/l10n/translation";

// = Categories for the "All apps" view
// ----------------------------------------------------------------------------
// Apps are grouped by their Apps-module category (Sales, Accounting, ...),
// read from the server (user.app.position.get_app_store_categories). Users
// can also make their own categories in the kanban view and move apps
// between any of them; a move is stored per user as the category key.

export const OTHER_CATEGORY = { key: "other", label: _t("Other") };

/** Key prefix of a category the user made; the rest of the key is its name */
export const CUSTOM_PREFIX = "custom:";

// Keys saved by the previous, built-in grouping; shown as the user's own
const LEGACY_LABELS = {
    finance: _t("Finance"),
    sales: _t("Sales & CRM"),
    productivity: _t("Productivity"),
    marketing: _t("Marketing & Website"),
    admin: _t("Admin"),
};

/** Key for a category the user makes now (its name lives in the layout labels) */
export function newCustomKey() {
    return CUSTOM_PREFIX + Date.now().toString(36);
}

/** Key of a category made before names were stored in the layout */
export function customKey(name) {
    return CUSTOM_PREFIX + name.trim();
}

function customLabel(key) {
    if (key.startsWith(CUSTOM_PREFIX)) {
        return key.slice(CUSTOM_PREFIX.length);
    }
    return LEGACY_LABELS[key];
}

/**
 * Every category to show, in order: the user's card order first, then the
 * rest in their natural order (Apps-module ones, then the user's own), with
 * Other always last. Labels the user gave replace the defaults.
 * store: {categories: [{key, label}], apps: {menuId: key}}
 * layout: {order: [key], labels: {key: label}, custom: [key]} (per user, server)
 */
export function buildCategories(store, overrides = {}, layout = {}) {
    const labels = layout.labels || {};
    const list = (store.categories || []).map((c) => ({ ...c, custom: false }));
    const known = new Set(list.map((c) => c.key));
    for (const key of [...(layout.custom || []), ...Object.values(overrides)]) {
        const label = key && !known.has(key) && (labels[key] || customLabel(key));
        if (label) {
            known.add(key);
            list.push({ key, label, custom: true });
        }
    }
    for (const cat of list) {
        cat.defaultLabel = cat.label;
        cat.label = labels[cat.key] || cat.label;
    }
    const rank = new Map((layout.order || []).map((key, i) => [key, i]));
    const ordered = list
        .map((cat, i) => ({ cat, i }))
        .sort((a, b) => (rank.get(a.cat.key) ?? rank.size + a.i) - (rank.get(b.cat.key) ?? rank.size + b.i))
        .map(({ cat }) => cat);
    ordered.push({
        ...OTHER_CATEGORY,
        custom: false,
        defaultLabel: OTHER_CATEGORY.label,
        label: labels[OTHER_CATEGORY.key] || OTHER_CATEGORY.label,
    });
    return ordered;
}

/** Category key from the Apps module, ignoring what the user chose */
export function naturalCategoryKey(app, store) {
    return store.apps?.[app.id] || OTHER_CATEGORY.key;
}

/**
 * Apps grouped by category, each group keeping the given order. Empty groups
 * are left out unless includeEmpty (kanban cards are drop targets, so they
 * stay; "Other" only shows when it holds something).
 */
export function groupApps(apps, categories, store, overrides = {}, { includeEmpty = false } = {}) {
    const groups = new Map(categories.map((c) => [c.key, { ...c, apps: [] }]));
    for (const app of apps) {
        const chosen = overrides[app.id];
        const key = groups.has(chosen) ? chosen : naturalCategoryKey(app, store);
        (groups.get(key) || groups.get(OTHER_CATEGORY.key)).apps.push(app);
    }
    return [...groups.values()].filter(
        (g) => g.apps.length || (includeEmpty && g.key !== OTHER_CATEGORY.key)
    );
}

// = Per-user browser storage (recents, All apps view)
// ----------------------------------------------------------------------------
// Each key holds {[userId]: value}, so two users sharing a browser stay apart.

function readStore(key) {
    try {
        return JSON.parse(window.localStorage.getItem(key)) || {};
    } catch {
        return {};
    }
}

function writeStore(key, userId, value) {
    try {
        const store = readStore(key);
        store[userId] = value;
        window.localStorage.setItem(key, JSON.stringify(store));
    } catch {
        // Private mode or blocked storage: the overlay works without it
    }
}

export const RECENTS_KEY = "nx_recents";
const RECENTS_KEPT = 8;
export const RECENTS_SHOWN = 8;

/** [{id, ts}] most recent first, distinct apps */
export function getRecents(userId) {
    const list = readStore(RECENTS_KEY)[userId];
    return Array.isArray(list) ? list.filter((r) => r && r.id) : [];
}

export function pushRecent(userId, appId, now = Date.now()) {
    const list = getRecents(userId).filter((r) => r.id !== appId);
    list.unshift({ id: appId, ts: now });
    writeStore(RECENTS_KEY, userId, list.slice(0, RECENTS_KEPT));
}

export function clearRecents(userId) {
    writeStore(RECENTS_KEY, userId, []);
}

// = Own categories kept in the browser by an earlier version; moved into the
//   server-side layout the next time the overlay opens
// ----------------------------------------------------------------------------
const CUSTOM_KEY = "nx_custom_categories";

export function getCustomCategories(userId) {
    const list = readStore(CUSTOM_KEY)[userId];
    return Array.isArray(list) ? list.filter((name) => typeof name === "string" && name.trim()) : [];
}

export function setCustomCategories(userId, names) {
    writeStore(CUSTOM_KEY, userId, names);
}

// = All apps view: "kanban" (a card per category, the default) or "list" (grouped tiles)
// ----------------------------------------------------------------------------
const VIEW_KEY = "nx_all_apps_view";
export const ALL_APPS_VIEWS = ["list", "kanban"];

export function getAllAppsView(userId) {
    const value = readStore(VIEW_KEY)[userId];
    return ALL_APPS_VIEWS.includes(value) ? value : "kanban";
}

export function setAllAppsView(userId, value) {
    writeStore(VIEW_KEY, userId, value);
}
