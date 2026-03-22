/** @odoo-module **/
/**
 * Control Panel Mobile Extensions
 * Adds responsive behavior to the control panel
 */

import { ControlPanel } from "@web/search/control_panel/control_panel";
import { deviceContext } from "@nexidoo_complete_theme/components/ui_context";
import { patch } from "@web/core/utils/patch";

import { useState } from "@odoo/owl";

// Patch ControlPanel to add mobile search mode states
patch(ControlPanel.prototype, {
    setup() {
        super.setup();
        this.mobileState = useState({
            mobileSearchMode: "",
        });
        this.ui = deviceContext;
    },
    
    setMobileSearchMode(mode) {
        this.mobileState.mobileSearchMode = mode;
    },
    
    get isMobile() {
        return this.ui.isSmall;
    },
});
