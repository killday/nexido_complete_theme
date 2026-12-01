/** @odoo-module **/
import { Component } from "@odoo/owl";
import { getWebIconData } from "@nexidoo_complete_theme/components/apps_menu_tools";

export class AppFolder extends Component {
    static template = "nexidoo_complete_theme.AppFolder";
    static props = {
        folder: Object,
        apps: { type: Array, optional: true },  // All apps to get icons
        onClick: Function,
        onDragStart: { type: Function, optional: true },
        onDragEnd: { type: Function, optional: true },
        // Overlay: folders only drag in Edit mode. Left out, they always drag.
        draggable: { type: Boolean, optional: true },
    };

    get canDrag() {
        return this.props.draggable ?? true;
    }

    get label() {
        const count = this.props.folder.app_ids.length;
        return `${this.props.folder.name} (${count})`;
    }

    get className() {
        return "nexidoo-app-folder";
    }

    get folderApps() {
        // Get up to 4 apps for the folder preview
        if (!this.props.apps || !this.props.folder.app_ids) return [];
        return this.props.folder.app_ids
            .slice(0, 4)
            .map(id => this.props.apps.find(a => a.id === id))
            .filter(Boolean);
    }

    get emptySlots() {
        // Return array of indices for empty slots (up to 4 total)
        const count = Math.max(0, 4 - this.folderApps.length);
        return Array.from({ length: count }, (_, i) => i);
    }

    getAppIcon(app) {
        return getWebIconData(app);
    }

    onClick(ev) {
        // Only trigger if not dragging
        if (!ev.target.dragging) {
            if (typeof this.props.onClick === "function") {
                this.props.onClick(this.props.folder);
            }
        }
    }

    onKeydown(ev) {
        if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            this.props.onClick(this.props.folder);
        }
    }

    onDragStart(ev) {
        if (!this.canDrag) {
            ev.preventDefault();
            return;
        }
        ev.dataTransfer.setData('text/plain', 'folder_' + this.props.folder.id);
        ev.dataTransfer.effectAllowed = 'move';
        ev.currentTarget.classList.add('dragging');
        if (typeof this.props.onDragStart === "function") {
            this.props.onDragStart(this.props.folder, ev);
        }
    }

    onDragEnd(ev) {
        ev.currentTarget.classList.remove('dragging');
        if (typeof this.props.onDragEnd === "function") {
            this.props.onDragEnd(ev);
        }
    }
}
