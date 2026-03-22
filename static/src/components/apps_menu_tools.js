/** @odoo-module **/
/**
 * Apps Menu Tools
 * Utility functions for app menu
 */

export function getWebIconData(menu) {
    const result = "/web/static/img/placeholder.png";
    const webIcon = menu.webIcon;
    if (webIcon && webIcon.split(",").length === 2) {
        const path = webIcon.replace(",", "/");
        return path.startsWith("/") ? path : "/" + path;
    }
    const iconData = menu.webIconData;
    if (!menu.webIcon) {
        return result;
    }
    const prefix = iconData.startsWith("P")
        ? "data:image/svg+xml;base64,"
        : "data:image/png;base64,";
    if (iconData.startsWith("data:image")) {
        return iconData;
    }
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
