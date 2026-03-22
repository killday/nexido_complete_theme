/** @odoo-module **/
/**
 * Search Panel Mobile Extensions
 */

import { SearchPanel } from "@web/search/search_panel/search_panel";
import { deviceContext } from "@nexidoo_complete_theme/components/ui_context";
import { patch } from "@web/core/utils/patch";

import { useState } from "@odoo/owl";

// Patch SearchPanel to add collapsible behavior on mobile
patch(SearchPanel.prototype, {
    setup() {
        super.setup();
        this.mobileState = useState({
            collapsed: deviceContext.isSmall,
        });
        this.ui = deviceContext;
    },
    
    toggleCollapsed() {
        this.mobileState.collapsed = !this.mobileState.collapsed;
    },
    
    get isCollapsed() {
        return this.ui.isSmall && this.mobileState.collapsed;
    },
});
