/** @odoo-module **/
/**
 * Title Change - Replace Odoo with Nexidoo in browser title
 */

// Override document.title setter to replace Odoo with Nexidoo
const originalTitleDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, 'title');

if (originalTitleDescriptor) {
    Object.defineProperty(document, 'title', {
        get: function() {
            return originalTitleDescriptor.get.call(this);
        },
        set: function(value) {
            if (typeof value === 'string') {
                value = value.replace(/Odoo/g, 'Nexidoo').replace(/odoo/g, 'nexidoo');
            }
            originalTitleDescriptor.set.call(this, value);
        },
        configurable: true,
    });
}

// Also watch for title changes via MutationObserver
const titleObserver = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
        if (mutation.type === 'childList' && mutation.target.tagName === 'TITLE') {
            const title = document.title;
            if (title.includes('Odoo') || title.includes('odoo')) {
                document.title = title.replace(/Odoo/g, 'Nexidoo').replace(/odoo/g, 'nexidoo');
            }
        }
    });
});

// Start observing
document.addEventListener('DOMContentLoaded', () => {
    const titleElement = document.querySelector('title');
    if (titleElement) {
        titleObserver.observe(titleElement, { childList: true });
        
        // Initial replacement
        if (document.title.includes('Odoo') || document.title.includes('odoo')) {
            document.title = document.title.replace(/Odoo/g, 'Nexidoo').replace(/odoo/g, 'nexidoo');
        }
    }
});

export default {};
