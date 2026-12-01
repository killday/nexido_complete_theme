/** @odoo-module **/
/**
 * Apps overlay catalog: categories, default folders, recents and theme choice.
 * Pure helpers (no OWL), so the overlay component stays about rendering.
 *
 * Apps are matched on their root menu xmlid ("account.menu_finance"), which
 * stays stable across databases and languages, unlike menu names.
 */

import { _t } from "@web/core/l10n/translation";

// = Categories for the "All apps" list (first match wins, "other" last)
// ----------------------------------------------------------------------------
export const CATEGORIES = [
    {
        key: "finance",
        label: _t("Finance"),
        match: [
            /^account(_\w+)?\./, /^hr_expense\./, /^purchase\./, /^stock\./,
            /subscription/, /^contract\./, /^point_of_sale\./, /^mrp\./,
        ],
    },
    {
        key: "sales",
        label: _t("Sales & CRM"),
        match: [/^sale(_\w+)?\./, /^crm\./, /^contacts\./, /^partner/, /^loyalty\./],
    },
    {
        key: "productivity",
        label: _t("Productivity"),
        match: [
            /^project(_\w+)?\./, /^hr_timesheet\./, /todo/, /knowledge/, /^documents?\./,
            /^dms\./, /^calendar\./, /^mail\./, /^hr(_\w+)?\./, /^planning\./,
            /shift_planning/, /^helpdesk\./, /^repair\./, /^fleet\./, /^maintenance\./,
            /^resource_booking\./, /^field_service|^fieldservice/, /^note\./,
        ],
    },
    {
        key: "marketing",
        label: _t("Marketing & Website"),
        match: [
            /^website(_\w+)?\./, /^mass_mailing(_\w+)?\./, /^im_livechat\./, /^link_tracker\./,
            /^utm\./, /^social/, /^survey\./, /^event(_\w+)?\./, /^sms\./, /^marketing/,
            /whatsapp/, /^donation/,
        ],
    },
    {
        key: "admin",
        label: _t("Admin"),
        match: [
            /^base\./, /^saas/, /^queue_job\./, /voip|asterisk|pbx/, /dashboard|odashboard/,
            /^bi_|_bi_|bi_dashboard/, /^base_/, /^web_/, /^auditlog/, /server_tools?/,
        ],
    },
];

export const OTHER_CATEGORY = { key: "other", label: _t("Other") };

export function categoryOf(app) {
    const xmlid = app.xmlid || "";
    return CATEGORIES.find((cat) => cat.match.some((re) => re.test(xmlid))) || OTHER_CATEGORY;
}

/** Apps grouped by category, in CATEGORIES order, each group keeping the given order */
export function groupApps(apps) {
    const groups = new Map([...CATEGORIES, OTHER_CATEGORY].map((c) => [c.key, { ...c, apps: [] }]));
    for (const app of apps) {
        groups.get(categoryOf(app).key).apps.push(app);
    }
    return [...groups.values()].filter((g) => g.apps.length);
}

// = Default folders, created once per user when they have none
// ----------------------------------------------------------------------------
export const DEFAULT_FOLDERS = [
    {
        name: _t("Finance"),
        match: [/^account\./, /^sale\./, /^purchase\./, /^hr_expense\./, /subscription/, /^stock\./],
    },
    {
        name: _t("Marketing"),
        match: [/^website\./, /^mass_mailing(_sms)?\./, /^sms\./, /^im_livechat\./, /^link_tracker\./, /^utm\./, /^social/],
    },
    {
        name: _t("Productivity"),
        match: [/^project\./, /^hr_timesheet\./, /todo/, /knowledge/, /^documents?\./, /^dms\./, /^calendar\./, /^mail\./],
    },
    {
        name: _t("Admin"),
        match: [/^base\.menu_administration$/, /^base\.menu_management$/, /^saas/, /^queue_job\./, /voip|asterisk|pbx/, /bi_dashboard|odashboard|dashboard/],
    },
];

/** [{name, appIds}] for the default folders that would hold at least one installed app */
export function defaultFolderSpecs(apps) {
    return DEFAULT_FOLDERS.map((folder) => ({
        name: folder.name,
        appIds: apps
            .filter((app) => folder.match.some((re) => re.test(app.xmlid || "")))
            .map((app) => app.id),
    })).filter((spec) => spec.appIds.length);
}

// = Per-user browser storage (recents, seeding flag, theme)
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
export const RECENTS_SHOWN = 4;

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

const SEEDED_KEY = "nx_folders_seeded";

export function isFoldersSeeded(userId) {
    return Boolean(readStore(SEEDED_KEY)[userId]);
}

export function markFoldersSeeded(userId) {
    writeStore(SEEDED_KEY, userId, true);
}

// = Colour themes (tokens live in overlay_tokens.scss under [data-theme])
// ----------------------------------------------------------------------------
const THEME_KEY = "nx_overlay_theme";

export const THEMES = [
    { key: "night", label: _t("Night") },
    { key: "auto", label: _t("Auto (Paper 7–19h)") },
    { key: "paper", label: _t("Paper") },
    { key: "harbour", label: _t("Harbour") },
    { key: "mist", label: _t("Mist") },
    { key: "signal", label: _t("Signal (high contrast)") },
];

export function getThemePreference(userId) {
    const value = readStore(THEME_KEY)[userId];
    return THEMES.some((t) => t.key === value) ? value : "night";
}

export function setThemePreference(userId, value) {
    writeStore(THEME_KEY, userId, value);
}

/** The theme actually applied: "auto" is Paper by day, Night otherwise */
export function resolveTheme(preference, date = new Date()) {
    if (preference !== "auto") {
        return preference;
    }
    const hour = date.getHours();
    return hour >= 7 && hour < 19 ? "paper" : "night";
}
