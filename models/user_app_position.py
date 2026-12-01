# -*- coding: utf-8 -*-

import json

from odoo import _, api, fields, models
from odoo.exceptions import ValidationError

# Row with this menu_id holds the user's category layout for the apps overlay
# (card order, renamed and own categories) as JSON in `category`, so the
# layout needs no column of its own. Real menu ids start at 1.
LAYOUT_MENU_ID = 0
LAYOUT_MAX_KEYS = 200
LAYOUT_MAX_LABEL = 40

# Apps overlay: small Apps-module categories folded into a main one, so the
# All apps view is not split into one-app cards. Keyed by the top-level
# category's xmlid; a category not listed keeps its own card.
_SALES = 'base.module_category_sales'
_SERVICES = 'base.module_category_services'
_ACCOUNTING = 'base.module_category_accounting'
_WEBSITE = 'base.module_category_website'
_PRODUCTIVITY = 'base.module_category_productivity'
_INDUSTRIES = 'base.module_category_industries'
_ADMIN = 'base.module_category_administration'
MERGED_CATEGORIES = {
    'base.module_category_hidden': _ADMIN,                      # Technical: Settings, Apps
    'base.module_category_contract': _SALES,                    # Agreements
    'base.module_category_subscription_management': _SALES,     # Subscriptions
    'base.module_category_after-sales': _SERVICES,              # Helpdesk
    'base.module_category_services_helpdesk': _SERVICES,
    'base.module_category_appointments': _SERVICES,             # Resource Bookings
    'base.module_category_field_service': _SERVICES,
    'base.module_category_accounting_and_finance': _ACCOUNTING,
    'base.module_category_localization': _ACCOUNTING,
    'base.module_category_theme': _WEBSITE,
    'base.module_category_document_management': _PRODUCTIVITY,  # Documents
    'base.module_category_knowledge': _PRODUCTIVITY,
    'base.module_category_emails': _PRODUCTIVITY,               # Email Management
    'base.module_category_phone': _PRODUCTIVITY,                # PBX
    'base.module_category_uncategorized': _PRODUCTIVITY,        # Sign, Spreadsheets
    'base.module_category_sales_sign': _PRODUCTIVITY,
    'base.module_category_vault': _PRODUCTIVITY,
    'base.module_category_web': _PRODUCTIVITY,                  # BI Dashboard
    'base.module_category_hotel_management': _INDUSTRIES,
    'base.module_category_generic_modules': _ADMIN,             # Job Queue
    'base.module_category_saas': _ADMIN,
    'base.module_category_customizations': _ADMIN,
}


class UserAppPosition(models.Model):
    _name = 'user.app.position'
    _description = 'User App Icon Position'
    _order = 'user_id, position'

    user_id = fields.Many2one('res.users', string='User', required=True, ondelete='cascade', index=True)
    menu_id = fields.Integer(string='Menu ID', required=True)
    position = fields.Integer(string='Position', required=True, default=0)
    category = fields.Char(
        string='Category',
        help="Apps overlay category chosen by the user (kanban view). "
             "Empty means the category is derived from the app's menu.",
    )

    _sql_constraints = [
        ('unique_user_menu', 'UNIQUE(user_id, menu_id)', 'Each menu can only have one position per user!')
    ]

    def _own_rows(self):
        return self.search([('user_id', '=', self.env.user.id), ('menu_id', '!=', LAYOUT_MENU_ID)])

    def _layout_row(self):
        return self.search([('user_id', '=', self.env.user.id), ('menu_id', '=', LAYOUT_MENU_ID)], limit=1)

    @api.model
    def get_category_layout(self):
        """The current user's category layout: {order: [key], labels: {key: label}, custom: [key]}"""
        try:
            layout = json.loads(self._layout_row().category or '{}')
        except ValueError:
            layout = {}
        return self._clean_layout(layout if isinstance(layout, dict) else {})

    @api.model
    def save_category_layout(self, layout):
        """Store the current user's category layout (see get_category_layout)."""
        if not isinstance(layout, dict):
            raise ValidationError(_("Invalid category layout."))
        value = json.dumps(self._clean_layout(layout))
        row = self._layout_row()
        if row:
            row.category = value
        else:
            self.create({'user_id': self.env.user.id, 'menu_id': LAYOUT_MENU_ID, 'position': 0, 'category': value})
        return True

    @api.model
    def _clean_layout(self, layout):
        def keys(value):
            items = value if isinstance(value, list) else []
            return list(dict.fromkeys(k for k in items if isinstance(k, str) and 0 < len(k) <= 100))[:LAYOUT_MAX_KEYS]

        labels = layout.get('labels') if isinstance(layout.get('labels'), dict) else {}
        return {
            'order': keys(layout.get('order')),
            'custom': keys(layout.get('custom')),
            'labels': {
                k: v.strip()[:LAYOUT_MAX_LABEL]
                for k, v in list(labels.items())[:LAYOUT_MAX_KEYS]
                if isinstance(k, str) and len(k) <= 100 and isinstance(v, str) and v.strip()
            },
        }

    @api.model
    def get_user_app_positions(self):
        """Get current user's app positions"""
        return {pos.menu_id: pos.position for pos in self._own_rows()}

    @api.model
    def get_user_app_categories(self):
        """{menu_id: category} for the apps the current user moved to another category"""
        return {pos.menu_id: pos.category for pos in self._own_rows() if pos.category}

    @api.model
    def save_user_app_positions(self, positions, categories=None):
        """Save the current user's app order, and optionally categories.

        positions: {menu_id: position} for every app, in the new order.
        categories: {menu_id: category key or False}; apps left out keep theirs.
        Rows are updated in place so a save from the sidebar, which only knows
        the order, keeps the categories chosen in the overlay.
        """
        positions = {int(menu_id): int(pos) for menu_id, pos in positions.items()}
        categories = {int(menu_id): cat or False for menu_id, cat in (categories or {}).items()}
        rows = {row.menu_id: row for row in self._own_rows()}

        stale = self.browse([row.id for menu_id, row in rows.items()
                             if menu_id not in positions and not row.category])
        stale.unlink()

        to_create = []
        for menu_id, position in positions.items():
            vals = {'position': position}
            if menu_id in categories:
                vals['category'] = categories[menu_id]
            row = rows.get(menu_id)
            if row:
                if any(row[key] != value for key, value in vals.items()):
                    row.write(vals)
            else:
                to_create.append({'user_id': self.env.user.id, 'menu_id': menu_id, **vals})
        if to_create:
            self.create(to_create)
        return True

    @api.model
    def get_app_store_categories(self):
        """Apps-module category of each top-level menu, for the apps overlay.

        Returns {'categories': [{key, label}], 'apps': {menu_id: key}}, with the
        categories in Apps-module order. A menu takes the top-level category of
        the module that defines it, folded into a main category per
        MERGED_CATEGORIES (Technical, where base files Settings and Apps, becomes
        Administration). Menus without a category are left out (the overlay puts
        them under Other). Categories without a sequence go last. Read with sudo: only names and sequences are exposed,
        and ir.module.* is restricted to administrators.
        """
        Data = self.env['ir.model.data'].sudo()
        menus = self.env['ir.ui.menu'].search([('parent_id', '=', False)])
        menu_modules = {}
        for row in Data.search_read([('model', '=', 'ir.ui.menu'), ('res_id', 'in', menus.ids)],
                                    ['module', 'res_id'], order='id'):
            menu_modules.setdefault(row['res_id'], row['module'])
        modules = self.env['ir.module.module'].sudo().search([('name', 'in', list(set(menu_modules.values())))])
        module_category = {mod.name: mod.category_id for mod in modules}
        merged = {}

        def top(category):
            while category.parent_id:
                category = category.parent_id
            if category.id not in merged:
                target_xmlid = MERGED_CATEGORIES.get(category.get_external_id().get(category.id))
                target = target_xmlid and self.env.ref(target_xmlid, raise_if_not_found=False)
                merged[category.id] = target.sudo() if target else category
            return merged[category.id]

        apps, tops = {}, self.env['ir.module.category'].sudo()
        for menu_id, module in menu_modules.items():
            category = module_category.get(module)
            if category:
                category = top(category)
                apps[menu_id] = category.id
                tops |= category
        xmlids = tops.get_external_id()
        keys = {cat.id: xmlids.get(cat.id) or 'category_%s' % cat.id for cat in tops}
        categories = [{'key': keys[cat.id], 'label': cat.name}
                      for cat in tops.sorted(lambda c: (c.sequence or 1000, c.name))]
        return {'categories': categories, 'apps': {menu_id: keys[cid] for menu_id, cid in apps.items()}}
