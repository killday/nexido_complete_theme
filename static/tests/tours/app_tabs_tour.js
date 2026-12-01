/** @odoo-module **/

import { registry } from "@web/core/registry";

function openApp(xmlid) {
    const { menu } = odoo.__WOWL_DEBUG__.root.env.services;
    menu.selectMenu(menu.getAll().find((m) => m.xmlid === xmlid));
}

const TWO_TABS = ".o_nx_app_tabs:has(.o_nx_app_tab:nth-child(2)):not(:has(.o_nx_app_tab:nth-child(3)))";
const ONE_TAB = ".o_nx_app_tabs:not(:has(.o_nx_app_tab:nth-child(2)))";

registry.category("web_tour.tours").add("nexidoo_app_tabs", {
    steps: () => [
        // Start in Settings > Users: the first tab is created for Settings.
        {
            trigger: ".o_nx_app_tab.active:contains('Settings')",
        },
        // Search the users list, then open another app.
        {
            trigger: ".o_list_view .o_searchview_input",
            run: "edit Admin",
        },
        {
            trigger: ".o_list_view .o_searchview_input",
            run: "press Enter",
        },
        {
            trigger: ".o_list_view .o_searchview_facet:contains('Admin')",
            run: () => openApp("mail.menu_root_discuss"),
        },
        {
            trigger: `${TWO_TABS} .o_nx_app_tab.active:contains('Discuss')`,
        },
        // Back to Settings: the list comes back with its search kept.
        {
            trigger: ".o_nx_app_tab:not(.active):contains('Settings')",
            run: "click",
        },
        {
            trigger: ".o_nx_app_tab.active:contains('Settings')",
        },
        {
            trigger: ".o_list_view .o_searchview_facet:contains('Admin')",
        },
        {
            trigger: ".o_list_view .o_data_row td.o_data_cell",
            run: "click",
        },
        // A record is open; switch away and back again.
        {
            trigger: ".o_form_view .o_breadcrumb:contains('Users')",
            run: () => openApp("mail.menu_root_discuss"),
        },
        {
            trigger: `${TWO_TABS} .o_nx_app_tab.active:contains('Discuss')`,
        },
        {
            trigger: ".o_nx_app_tab:not(.active):contains('Settings')",
            run: "click",
        },
        {
            trigger: ".o_nx_app_tab.active:contains('Settings')",
        },
        {
            trigger: ".o_form_view .o_breadcrumb:contains('Users')",
            // Opening an app that already has a tab reuses it.
            run: () => openApp("mail.menu_root_discuss"),
        },
        {
            trigger: `${TWO_TABS} .o_nx_app_tab.active:contains('Discuss')`,
        },
        // Closing the active tab falls back to its neighbour.
        {
            trigger: ".o_nx_app_tab.active .o_nx_app_tab_close",
            run: "click",
        },
        {
            trigger: `${ONE_TAB} .o_nx_app_tab.active:contains('Settings'):not(:has(.o_nx_app_tab_close))`,
        },
        {
            trigger: ".o_form_view .o_breadcrumb:contains('Users')",
        },
    ],
});
