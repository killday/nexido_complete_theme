# -*- coding: utf-8 -*-
{
    'name': 'Nexidoo Complete Theme',
    'version': '18.0.1.0.0',
    'category': 'Theme/Backend',
    'summary': 'Complete Nexidoo branding with responsive design and dynamic color customization',
    'description': """
Nexidoo Complete Theme for Odoo 18
==================================

This module provides a comprehensive solution for rebranding Odoo to Nexidoo with advanced features:

**Branding Features:**
* Database manager customization
* Login page branding
* Backend theme with Nexidoo colors
* Nexi bot (formerly System/OdooBot)
* Documentation link replacement
* Mobile app reference replacement
* Email template debranding
* Website and survey footer customization

**Dynamic Theme Customization:**
* Multiple theme presets (Default Blue, Deep Purple, Green, Dark Mode, Orange)
* Live color picker for navbar, buttons, and text colors
* Create, switch, and manage unlimited custom themes
* Real-time theme application without code changes
* Per-user theme preferences

**Responsive Design:**
* Fully responsive web client for all devices
* Fullscreen app menu with quick search
* Mobile-optimized control panels and buttons
* Collapsible search panels on small screens
* Desktop keyboard shortcuts
* Full-width form sheets
* Touch-friendly controls

All customizations are done without modifying core Odoo modules, ensuring better
compatibility with updates and easier maintenance.
    """,
    'author': 'Nexidoo',
    'website': 'https://www.nexidoo.com',
    'depends': [
        'base',
        'web',
        'mail',
        'portal',
        'website',
        'auth_signup',
        'base_setup',
    ],
    'data': [
        'security/security_groups.xml',
        'security/ir.model.access.csv',
        
        'data/ir_config_parameter.xml',
        'data/attachments.xml',
        'data/theme_config_data.xml',
        'data/res_partner_data.xml',
        
        'views/login_templates.xml',
        #'views/website_templates.xml',
        'views/layout.xml',
    ],
    'assets': {
        'web.assets_backend': [
            # SCSS Variables (must load first)
            'nexidoo_complete_theme/static/src/scss/variables.scss',
            
            # Core Theme SCSS
            'nexidoo_complete_theme/static/src/scss/backend.scss',
            'nexidoo_complete_theme/static/src/scss/sidebar.scss',
            'nexidoo_complete_theme/static/src/scss/theme_extras.scss',
            'nexidoo_complete_theme/static/src/scss/navbar_apps.scss',
            'nexidoo_complete_theme/static/src/scss/theme_accent.scss',
            'nexidoo_complete_theme/static/src/scss/theme.scss',
            'nexidoo_complete_theme/static/src/scss/web_responsive.scss',
            
            # Color Picker
            'nexidoo_complete_theme/static/src/css/wcolpick.css',
            'nexidoo_complete_theme/static/src/css/theme_selector.css',
            
            # OWL Components
            'nexidoo_complete_theme/static/src/components/ui_context.js',
            'nexidoo_complete_theme/static/src/components/apps_menu_tools.js',
            'nexidoo_complete_theme/static/src/components/apps_menu_item/apps_menu_item.js',
            'nexidoo_complete_theme/static/src/components/apps_menu_item/apps_menu_item.scss',
            'nexidoo_complete_theme/static/src/components/apps_menu_item/apps_menu_item.xml',
            'nexidoo_complete_theme/static/src/components/app_folder/app_folder.js',
            'nexidoo_complete_theme/static/src/components/app_folder/app_folder.scss',
            'nexidoo_complete_theme/static/src/components/app_folder/app_folder.xml',
            'nexidoo_complete_theme/static/src/components/searchbar/searchbar.js',
            'nexidoo_complete_theme/static/src/components/searchbar/searchbar.scss',
            'nexidoo_complete_theme/static/src/components/searchbar/searchbar.xml',
            'nexidoo_complete_theme/static/src/components/apps_menu/apps_menu.js',
            'nexidoo_complete_theme/static/src/components/apps_menu/apps_menu.scss',
            'nexidoo_complete_theme/static/src/components/apps_menu/apps_menu.xml',
            'nexidoo_complete_theme/static/src/components/control_panel/control_panel.js',
            'nexidoo_complete_theme/static/src/components/control_panel/control_panel.scss',
            'nexidoo_complete_theme/static/src/components/control_panel/control_panel.xml',
            'nexidoo_complete_theme/static/src/components/search_panel/search_panel.js',
            'nexidoo_complete_theme/static/src/components/search_panel/search_panel.scss',
            'nexidoo_complete_theme/static/src/components/search_panel/search_panel.xml',
            'nexidoo_complete_theme/static/src/components/hotkey/hotkey.scss',
            'nexidoo_complete_theme/static/src/components/hotkey/hotkey.xml',
            
            # Core JS
            'nexidoo_complete_theme/static/src/js/theme_service.js',
            'nexidoo_complete_theme/static/src/js/theme_manager.js',
            'nexidoo_complete_theme/static/src/js/systray_theme_menu.js',
            'nexidoo_complete_theme/static/src/js/sidebar_menu.js',
            
            # XML Templates
            'nexidoo_complete_theme/static/src/xml/sidebar.xml',
            'nexidoo_complete_theme/static/src/xml/systray_ext.xml',
            
            # Form views
            'nexidoo_complete_theme/static/src/views/form/form_controller.js',
            'nexidoo_complete_theme/static/src/views/form/form_controller.scss',
            'nexidoo_complete_theme/static/src/scss/backend_modern_rebuild.scss',
        ],
        'web.assets_frontend': [
            'nexidoo_complete_theme/static/src/scss/variables.scss',
            'nexidoo_complete_theme/static/src/scss/login.scss',
        ],
        'web.assets_common': [
            'nexidoo_complete_theme/static/src/scss/variables.scss',
            'nexidoo_complete_theme/static/src/scss/websiteui.scss',
            'nexidoo_complete_theme/static/src/js/title_change.js',
        ],
    },
    'images': [
        'static/description/banner.svg',
        'static/description/theme_screenshot.svg',
    ],
    'installable': True,
    'application': True,
    'auto_install': False,
    'post_init_hook': 'post_init_hook',
    'license': 'LGPL-3',
}
