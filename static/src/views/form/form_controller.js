/** @odoo-module **/
/**
 * Form Controller Extensions
 * Adds responsive form behavior
 */

import { FormController } from "@web/views/form/form_controller";
import { patch } from "@web/core/utils/patch";

// Patch FormController to always load attachment alongside chatter on sidebar
patch(FormController.prototype, {
    setup() {
        super.setup();
        this.hasAttachmentViewerInArch = false;
    },
});
