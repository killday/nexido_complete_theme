/** @odoo-module **/
/**
 * Sidebar Menu functionality
 * Handles sidebar menu toggle and navigation
 */

import { NavBar } from "@web/webclient/navbar/navbar";
import { patch } from "@web/core/utils/patch";

// Patch NavBar to add sidebar functionality
patch(NavBar.prototype, {
    setup() {
        super.setup();
        this._sidebarState = {
            isOpen: false,
        };
    },
    
    toggleSidebar() {
        this._sidebarState.isOpen = !this._sidebarState.isOpen;
        document.body.classList.toggle('o_sidebar_open', this._sidebarState.isOpen);
    },
    
    closeSidebar() {
        this._sidebarState.isOpen = false;
        document.body.classList.remove('o_sidebar_open');
    },
});
