/** @odoo-module **/
/**
 * App Menu Item Component
 */

import { Component, onWillUpdateProps } from "@odoo/owl";
import { getWebIconData } from "@nexidoo_complete_theme/components/apps_menu_tools";

export class AppMenuItem extends Component {
    static template = "nexidoo_complete_theme.AppMenuItem";
    static props = {
        app: Object,
        href: String,
        currentApp: {
            type: Object,
            optional: true,
        },
        onClick: Function,
        disableDrag: { type: Boolean, optional: true },
        // Overlay: tiles only drag in Edit mode. Left out, dragging follows disableDrag.
        draggable: { type: Boolean, optional: true },
        // Overlay: small caption under the name ("Current", "2 min ago")
        caption: { type: String, optional: true },
        extraClass: { type: String, optional: true },
        showDragHandle: { type: Boolean, optional: true },
        onDragStart: { type: Function, optional: true },
        onDragEnd: { type: Function, optional: true },
        onDrop: { type: Function, optional: true },
        onDragOver: { type: Function, optional: true },
        onDragLeave: { type: Function, optional: true },
    };

    setup() {
        super.setup();
        this.webIconData = getWebIconData(this.props.app);
        onWillUpdateProps(this.onUpdateProps.bind(this));
    }

    get isActive() {
        const { currentApp } = this.props;
        return currentApp && currentApp.id === this.props.app.id;
    }

    get canDrag() {
        return this.props.draggable ?? !this.props.disableDrag;
    }

    get className() {
        const classItems = ["nexidoo-app-menu-item", "o-app-menu-item"];
        if (this.isActive) {
            classItems.push("active");
        }
        if (!this.canDrag) {
            classItems.push("drag-disabled");
        }
        if (this.props.extraClass) {
            classItems.push(this.props.extraClass);
        }
        return classItems.join(" ");
    }

    onUpdateProps(nextProps) {
        this.webIconData = getWebIconData(nextProps.app);
    }

    onClick() {
        if (typeof this.props.onClick === "function") {
            this.props.onClick(this.props.app);
        }
    }

    onDragStart(ev) {
        if (!this.canDrag) return;
        ev.dataTransfer.setData('text/plain', this.props.app.id.toString());
        ev.dataTransfer.effectAllowed = 'move';
        ev.currentTarget.classList.add('dragging');
        
        if (typeof this.props.onDragStart === "function") {
            this.props.onDragStart(this.props.app, ev);
        }
    }

    onDragEnd(ev) {
        if (!this.canDrag) return;
        ev.currentTarget.classList.remove('dragging');
        if (typeof this.props.onDragEnd === "function") {
            this.props.onDragEnd(ev);
        }
    }

    onDragOver(ev) {
        if (!this.canDrag) return;
        ev.currentTarget.classList.add('drag-over');
        if (typeof this.props.onDragOver === "function") {
            this.props.onDragOver(this.props.app, ev);
        }
    }

    onDragLeave(ev) {
        if (!this.canDrag) return;
        ev.currentTarget.classList.remove('drag-over');
        if (typeof this.props.onDragLeave === "function") {
            this.props.onDragLeave(this.props.app, ev);
        }
    }

    onDrop(ev) {
        if (!this.canDrag) return;
        ev.currentTarget.classList.remove('drag-over');
        if (typeof this.props.onDrop === "function") {
            this.props.onDrop(this.props.app, ev);
        }
    }
}
