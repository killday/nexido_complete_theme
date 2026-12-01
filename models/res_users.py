# -*- coding: utf-8 -*-
from odoo import models, fields, api


class ResUsers(models.Model):
    _inherit = 'res.users'

    nexidoo_theme_id = fields.Many2one(
        'nexidoo.theme.config',
        string='Preferred Theme',
        help='Select your preferred theme. This will be applied only for you.',
        ondelete='set null'
    )

    nexidoo_menu_type = fields.Selection(
        [('drawer', 'Drawer Menu'), ('sidebar', 'Sidebar Menu')],
        string='Preferred Menu Type',
        help='Overrides the theme menu type for this user only.'
    )

    @property
    def SELF_READABLE_FIELDS(self):
        return super().SELF_READABLE_FIELDS + ['nexidoo_theme_id', 'nexidoo_menu_type']

    @property
    def SELF_WRITEABLE_FIELDS(self):
        return super().SELF_WRITEABLE_FIELDS + ['nexidoo_theme_id', 'nexidoo_menu_type']

    @api.model
    def get_user_theme(self):
        """Get the current user's theme preference"""
        return self.env['nexidoo.theme.config'].find_active() or {}

    @api.model
    def set_user_theme(self, theme_id):
        """Set the current user's theme preference"""
        # search() applies record rules: only predefined or own themes
        theme = self.env['nexidoo.theme.config'].search([('id', '=', int(theme_id))])
        if not theme:
            return False
        self.env.user.write({'nexidoo_theme_id': theme.id})
        return True
    
    @api.model
    def reset_user_theme(self):
        """Go back to the shared default theme"""
        self.env.user.write({'nexidoo_theme_id': False})
        return self.get_user_theme()

    @api.model
    def update_user_menu_type(self, theme_id, menu_type):
        """Update preferred menu type without cloning themes.
        Stores the preference on the user and leaves themes unchanged.
        """
        user = self.env.user
        if menu_type not in ('drawer', 'sidebar'):
            return {'error': 'Invalid menu type'}
        user.write({'nexidoo_menu_type': menu_type})
        # Return current theme id so the UI skips the clone branch
        current_theme = self.env['nexidoo.theme.config'].browse(int(theme_id))
        return {
            'theme_id': current_theme.id if current_theme.exists() else False
        }
