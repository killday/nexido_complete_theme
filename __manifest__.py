# -*- coding: utf-8 -*-
{
    'name': 'Nexidoo Complete Theme',
    'version': '18.0.1.6.0',
    'category': 'Themes/Backend',
    'summary': 'Apps menu and per-user color theming',
    'description': """
Nexidoo Complete Theme for Odoo 18 - Minimal Version
====================================================

This module provides essential rebranding with minimal modifications:

**Included Features:**
* Apps menu: overlay with search, recents, folders and grouped apps
  (Edit mode for drag-drop, All apps as tiles or a kanban board), or a sidebar
* App tabs: each app opens in its own tab above the navbar; drag to reorder, search filters kept per tab
* Per-user accent color theming: navbar, buttons, links, tabs, checkboxes,
  statusbar and focus rings, with text colors derived for contrast
* A flat, compact look built on Odoo's own $o-* / --bs-* variables,
  with a matching dark scheme for web_dark_mode
* Theme presets: five colour designs (Night, Paper, Harbour, Mist, Signal)
  that restyle the navbar, app tabs and apps overlay, plus accent colours

Debranding (titles, login footer, database manager, mail) and hiding
Enterprise-only apps/settings are left to dedicated modules.

**Disabled Features (to prevent conflicts):**
* Control panel modifications
* Search panel overrides
* Form view controllers
* Responsive design overrides
* Advanced view modifications

This minimal version ensures compatibility and prevents modal/view issues.
    """,
    'author': 'Nexidoo',
    'website': 'https://www.nexidoo.com',
    'depends': [
        'base',
        'mail',
        'web',
    ],
    'data': [
        'security/security_groups.xml',
        'security/ir.model.access.csv',
        
        'data/theme_config_data.xml',
        
        'views/layout.xml',
    ],
    'assets': {
        'web.assets_backend': [
            # $o-* defaults for the bright scheme, ahead of core so they take effect
            ('before', 'web/static/src/scss/primary_variables.scss',
             'nexidoo_complete_theme/static/src/scss/primary_variables.scss'),

            # Accent tokens and their bridge into --bs-* / --NavBar-* / --o-*
            'nexidoo_complete_theme/static/src/scss/tokens.scss',
            'nexidoo_complete_theme/static/src/scss/design_tokens.scss',
            'nexidoo_complete_theme/static/src/scss/backend.scss',

            # Apps menu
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

            # Apps overlay (drawer mode): tokens per data-theme, then components
            'nexidoo_complete_theme/static/src/components/apps_overlay/overlay_tokens.scss',
            'nexidoo_complete_theme/static/src/components/apps_overlay/overlay.scss',
            'nexidoo_complete_theme/static/src/components/apps_overlay/overlay_catalog.js',
            'nexidoo_complete_theme/static/src/components/apps_overlay/overlay.js',
            'nexidoo_complete_theme/static/src/components/apps_overlay/overlay.xml',

            # App tabs above the navbar
            'nexidoo_complete_theme/static/src/components/app_tabs/app_tabs_service.js',
            'nexidoo_complete_theme/static/src/components/app_tabs/app_tabs.js',
            'nexidoo_complete_theme/static/src/components/app_tabs/app_tabs.xml',
            'nexidoo_complete_theme/static/src/components/app_tabs/app_tabs.scss',

            # Theme service and systray picker
            'nexidoo_complete_theme/static/src/js/theme_service.js',
            'nexidoo_complete_theme/static/src/js/systray_theme_menu.js',
            'nexidoo_complete_theme/static/src/xml/systray_ext.xml',
            'nexidoo_complete_theme/static/src/scss/theme_menu.scss',
        ],
        'web.assets_tests': [
            'nexidoo_complete_theme/static/tests/tours/app_tabs_tour.js',
        ],
        # Dark scheme (web_dark_mode or any module serving web.assets_web_dark)
        'web.assets_web_dark': [
            ('before', 'web/static/src/scss/primary_variables.scss',
             'nexidoo_complete_theme/static/src/scss/primary_variables.dark.scss'),
        ],
    },
    'images': [
        'static/description/banner.svg',
        'static/description/theme_screenshot.svg',
    ],
    'installable': True,
    'application': True,
    'auto_install': False,
    'license': 'LGPL-3',
}
