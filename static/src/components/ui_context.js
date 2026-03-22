/** @odoo-module **/
/**
 * UI Context for responsive design
 * Provides device information and responsive utilities
 */

import { reactive } from "@odoo/owl";

// Breakpoints matching Bootstrap/Odoo defaults
const BREAKPOINTS = {
    xs: 0,
    sm: 576,
    md: 768,
    lg: 992,
    xl: 1200,
    xxl: 1400,
};

function getDeviceInfo() {
    const width = window.innerWidth;
    return {
        isSmall: width < BREAKPOINTS.md,
        isMobile: width < BREAKPOINTS.sm,
        isTablet: width >= BREAKPOINTS.sm && width < BREAKPOINTS.lg,
        isDesktop: width >= BREAKPOINTS.lg,
        width: width,
        height: window.innerHeight,
    };
}

export const deviceContext = reactive(getDeviceInfo());

// Update on resize
let resizeTimeout;
window.addEventListener("resize", () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
        Object.assign(deviceContext, getDeviceInfo());
    }, 100);
});

// Fix for iOS Safari viewport height
function setViewportProperty() {
    document.documentElement.style.setProperty("--vh100", document.documentElement.clientHeight + "px");
}
setViewportProperty();
window.addEventListener("resize", setViewportProperty);
