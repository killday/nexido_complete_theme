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
        user = self.env.user
        if user.nexidoo_theme_id:
            data = user.nexidoo_theme_id.read([
                'id', 'name', 'theme_main_color', 'theme_font_color', 
                'view_font_color', 'drawer_bg_color', 'theme_active', 'is_custom', 'menu_type'
            ])[0]
            if user.nexidoo_menu_type:
                data['menu_type'] = user.nexidoo_menu_type
            return data
        else:
            # Return default theme if user has no preference
            default_theme = self.env['nexidoo.theme.config'].search([
                ('theme_active', '=', True)
            ], limit=1)
            if not default_theme:
                default_theme = self.env['nexidoo.theme.config'].search([], limit=1)
            if default_theme:
                data = default_theme.read([
                    'id', 'name', 'theme_main_color', 'theme_font_color',
                    'view_font_color', 'drawer_bg_color', 'theme_active', 'is_custom', 'menu_type'
                ])[0]
                if user.nexidoo_menu_type:
                    data['menu_type'] = user.nexidoo_menu_type
                return data
        return {}

    @api.model
    def set_user_theme(self, theme_id):
        """Set the current user's theme preference"""
        # Validate theme exists
        theme = self.env['nexidoo.theme.config'].browse(theme_id)
        if not theme.exists():
            return False
            
        # Only load theme to restore colors if it's a predefined theme
        # Custom themes should keep their modified colors
        if not theme.is_custom:
            self.env['nexidoo.theme.config'].load_theme(theme_id)
        
        # Set as user's preference
        self.env.user.write({'nexidoo_theme_id': theme_id})
        return True
    
    @api.model
    def update_user_theme_color(self, vals):
        """Update theme color for current user - creates personal copy if needed"""
        user = self.env.user
        theme_id = vals.get('theme_id')
        
        if not theme_id:
            return {'error': 'No theme ID provided'}
        
        current_theme = self.env['nexidoo.theme.config'].browse(int(theme_id))
        
        if not current_theme.exists():
            return {'error': 'Theme not found'}
        
        # If it's a predefined theme, create a personal copy
        if not current_theme.is_custom:
            # Create a personal theme for this user
            personal_theme = self.env['nexidoo.theme.config'].create({
                'name': f'{user.name} - {current_theme.name}',
                'theme_main_color': current_theme.theme_main_color,
                'view_font_color': current_theme.view_font_color,
                'theme_font_color': current_theme.theme_font_color,
                'drawer_bg_color': current_theme.drawer_bg_color,
                'theme_active': False,
                'is_custom': True,
            })
            
            # Update color on personal theme
            vals_data = {vals['key']: '#' + vals['value']}
            personal_theme.write(vals_data)
            
            # Set as user's preference
            user.write({'nexidoo_theme_id': personal_theme.id})
            
            return {
                'theme_id': personal_theme.id,
                'theme_data': self.env['nexidoo.theme.config'].search_read([])
            }
        else:
            # Update custom theme directly
            vals_data = {vals['key']: '#' + vals['value']}
            current_theme.write(vals_data)
            return {
                'theme_id': current_theme.id,
                'theme_data': self.env['nexidoo.theme.config'].search_read([])
            }
    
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
