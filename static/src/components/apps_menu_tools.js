/** @odoo-module **/
/**
 * Apps Menu Tools
 * Utility functions for app menu
 */

export function getWebIconData(menu) {
    const webIcon = menu.webIcon;
    if (webIcon && webIcon.split(",").length === 2) {
        const path = webIcon.replace(",", "/");
        return path.startsWith("/") ? path : "/" + path;
    }
    // Odoo 18 already serves webIconData as a data: URL; older payloads are bare base64
    const iconData = menu.webIconData;
    if (!iconData) {
        return "/web/static/img/placeholder.png";
    }
    // Apps without an icon come as a URL, sometimes already wrapped in a data: prefix
    // ("data:image/png;base64,/web/static/img/default_icon_app.png")
    const url = iconData.match(/^(?:data:[^,]*,)?(\/[^\s]*)$/);
    if (url) {
        return url[1];
    }
    if (iconData.startsWith("data:image")) {
        return iconData;
    }
    const prefix = iconData.startsWith("P") ? "data:image/svg+xml;base64," : "data:image/png;base64,";
    return prefix + iconData.replace(/\s/g, "");
}

export function updateMenuWebIconData(menu) {
    menu.webIconData = menu.webIconData ? getWebIconData(menu) : "";
}

export function updateMenuDisplayName(menu) {
    menu.displayName = menu.name.trim();
}

export function isRootMenu(menu) {
    return menu.actionID && menu.appID === menu.id;
}

export const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Keep Tab / Shift+Tab inside a modal panel (the apps overlay, the sidebar).
 * Call it from the panel's keydown handler for the Tab key.
 */
export function trapFocus(ev, scope) {
    if (!scope) {
        return;
    }
    const items = [...scope.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length);
    if (!items.length) {
        return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!scope.contains(active)) {
        ev.preventDefault();
        first.focus();
    } else if (ev.shiftKey && active === first) {
        ev.preventDefault();
        last.focus();
    } else if (!ev.shiftKey && active === last) {
        ev.preventDefault();
        first.focus();
    }
}
