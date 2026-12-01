/** @odoo-module **/

import { Component, useEffect, useRef, useState } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { useService } from "@web/core/utils/hooks";
import { useSortable } from "@web/core/utils/sortable_owl";
import { NavBar } from "@web/webclient/navbar/navbar";

export class AppTabs extends Component {
    static template = "nexidoo_complete_theme.AppTabs";
    static props = {};

    setup() {
        this.appTabs = useService("nexidoo_app_tabs");
        this.menu = useService("menu");
        this.ui = useState(this.env.services.ui);
        this.state = useState(this.appTabs.state);
        this.root = useRef("root");

        // Publish the strip's real height so fixed overlays that sit under the
        // header (apps drawer, sidebar, backdrop) start below the navbar
        // instead of at --o-navbar-height, which ignores this strip.
        useEffect(
            (el) => {
                const rootStyle = document.documentElement.style;
                const publish = () =>
                    rootStyle.setProperty("--nx-app-tabs-height", `${el ? el.offsetHeight : 0}px`);
                publish();
                if (!el) {
                    return;
                }
                const observer = new ResizeObserver(publish);
                observer.observe(el);
                return () => {
                    observer.disconnect();
                    rootStyle.setProperty("--nx-app-tabs-height", "0px");
                };
            },
            () => [this.root.el]
        );

        // Drag a tab to reorder; a plain click still activates it.
        useSortable({
            ref: this.root,
            elements: ".o_nx_app_tab",
            enable: () => this.visible && this.state.tabs.length > 1,
            cursor: "grabbing",
            tolerance: 6,
            onDrop: ({ element, next }) => {
                this.appTabs.move(
                    Number(element.dataset.tabId),
                    next ? Number(next.dataset.tabId) : null
                );
            },
        });
    }

    get visible() {
        return !this.ui.isSmall && this.state.tabs.length > 0;
    }

    app(tab) {
        return tab.appId ? this.menu.getMenu(tab.appId) : null;
    }

    iconSrc(tab) {
        const app = this.app(tab);
        const data = app?.webIconData;
        if (!data) {
            return null;
        }
        if (data.startsWith("data:") || data.startsWith("/")) {
            return data;
        }
        const mimetype = app.webIconDataMimetype || "image/png";
        return `data:${mimetype};base64,${data}`;
    }

    label(tab) {
        return this.app(tab)?.name || tab.title || _t("New tab");
    }

    subtitle(tab) {
        const label = this.label(tab);
        return tab.title && tab.title !== label ? tab.title : "";
    }

    tooltip(tab) {
        const crumbs = (tab.routerState?.actionStack || [])
            .map((a) => a.displayName)
            .filter(Boolean);
        return crumbs.length ? crumbs.join(" / ") : this.label(tab);
    }

    closeLabel(tab) {
        return _t("Close %s", this.label(tab));
    }

    onClick(tab) {
        this.appTabs.activate(tab.id);
    }

    onAuxClick(ev, tab) {
        if (ev.button === 1) {
            ev.preventDefault();
            this.appTabs.close(tab.id);
        }
    }

    onKeydown(ev, tab) {
        const tabs = this.state.tabs;
        const index = tabs.findIndex((t) => t.id === tab.id);
        let target;
        switch (ev.key) {
            case "Enter":
            case " ":
                this.appTabs.activate(tab.id);
                break;
            case "Delete":
                this.appTabs.close(tab.id);
                break;
            case "ArrowRight":
                target = tabs[(index + 1) % tabs.length];
                break;
            case "ArrowLeft":
                target = tabs[(index - 1 + tabs.length) % tabs.length];
                break;
            default:
                return;
        }
        ev.preventDefault();
        if (target) {
            ev.currentTarget.parentElement
                .querySelector(`[data-tab-id="${target.id}"]`)
                ?.focus();
        }
    }
}

Object.assign(NavBar.components, { AppTabs });
