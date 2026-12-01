# -*- coding: utf-8 -*-

from odoo import models, fields, api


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
        return self.search([('user_id', '=', self.env.user.id)])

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
