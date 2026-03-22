# -*- coding: utf-8 -*-
from odoo import api, fields, models


class NexidooThemeConfig(models.Model):
    """Model for storing configuration settings related to the Nexidoo theme colors"""
    _name = 'nexidoo.theme.config'
    _description = "Nexidoo Theme Color Configuration"

    name = fields.Char(string="Theme Name", required=True)
    user_id = fields.Many2one('res.users', string='User', ondelete='cascade', index=True,
                              help="User who owns this theme. Empty for predefined themes.")
    theme_main_color = fields.Char(
        string="Main Theme Color", 
        help="Main theme color for navbar, buttons, etc.",
        default="#2B4CF2"
    )
    view_font_color = fields.Char(
        string="View Font Color", 
        help="Backend view font color for content text",
        default="#333333"
    )
    theme_font_color = fields.Char(
        string="Theme Font Color", 
        help="Font color on colored backgrounds (navbar, buttons)",
        default="#ffffff"
    )
    drawer_bg_color = fields.Char(
        string="Drawer Background Color",
        help="Background color for the app drawer menu",
        default="#7C5AB8"
    )
    theme_active = fields.Boolean(
        string="Active",
        help="Only one theme can be active at a time"
    )
    is_custom = fields.Boolean(
        string="Is Custom Theme",
        default=False,
        help="True for user-defined themes, False for predefined themes"
    )
    base_theme_colors = fields.Char(
        string="Base Theme Colors",
        help="Original colors for this theme (JSON format)"
    )
    menu_type = fields.Selection(
        [('drawer', 'Drawer Menu'), ('sidebar', 'Sidebar Menu')],
        string="Menu Type",
        default='drawer',
        help="Choose between drawer menu (default) or sidebar menu"
    )

    @api.model
    def search(self, domain, offset=0, limit=None, order=None):
        """Override search to enforce per-user filtering"""
        # Add user filter to domain
        if domain is None:
            domain = []
        
        # Add filter: predefined themes (no user_id) OR user's own themes
        user_filter = ['|', ('user_id', '=', False), ('user_id', '=', self.env.user.id)]
        domain = user_filter + list(domain)
        
        return super().search(domain, offset=offset, limit=limit, order=order)

    @api.model
    def search_read(self, domain=None, fields=None, offset=0, limit=None, order=None, **read_kwargs):
        """Override search_read to enforce per-user filtering"""
        # Add user filter to domain
        if domain is None:
            domain = []
        
        # Add filter: predefined themes (no user_id) OR user's own themes
        user_filter = ['|', ('user_id', '=', False), ('user_id', '=', self.env.user.id)]
        domain = user_filter + list(domain)
        
        return super().search_read(domain=domain, fields=fields, offset=offset, limit=limit, order=order, **read_kwargs)

    def write(self, vals_data):
        """Only one theme can be active at a time per user"""
        if 'theme_active' in vals_data and vals_data['theme_active']:
            # Deactivate all other themes for this user
            domain = [
                '|',
                ('user_id', '=', self.env.user.id),
                ('user_id', '=', False)  # Include predefined themes
            ]
            for theme_rec in self.search(domain):
                if theme_rec.id != self.id:
                    super().write({'theme_active': False})
        return super().write(vals_data)

    @api.model_create_multi
    def create(self, vals_list):
        """Override create to ensure custom themes have user_id set"""
        for vals in vals_list:
            # If creating a custom theme and user_id is not set, set it to current user
            if vals.get('is_custom') and not vals.get('user_id'):
                vals['user_id'] = self.env.user.id
        
        return super().create(vals_list)

    @api.model
    def create_new_theme(self, current_theme_id=None):
        """Create a new theme with default values for current user"""
        theme_data = self.theme_defaults()
        theme_data['user_id'] = self.env.user.id
        
        # If current_theme_id provided, copy colors from that theme
        if current_theme_id:
            current_theme = self.browse(current_theme_id)
            if current_theme.exists():
                # Copy all relevant colors from the source theme
                theme_data['theme_main_color'] = current_theme.theme_main_color
                theme_data['view_font_color'] = current_theme.view_font_color
                theme_data['theme_font_color'] = current_theme.theme_font_color
                theme_data['drawer_bg_color'] = current_theme.drawer_bg_color or current_theme.theme_main_color
        
        theme_obj = self.create(theme_data)
        theme_data = self._get_user_themes()
        return [theme_obj.id, theme_data]

    def update_color(self, key, value):
        """Update a specific color field - saves to user's custom theme"""
        current_theme = self
        
        # Check if current theme is a predefined theme (not custom)
        if not current_theme.is_custom:
            # Find or create user's custom theme
            user_theme = self.search([
                ('user_id', '=', self.env.user.id),
                ('is_custom', '=', True)
            ], limit=1)
            
            if not user_theme:
                # Create custom theme for this user with current theme colors
                user_theme = self.create({
                    'name': 'My Custom Theme',
                    'user_id': self.env.user.id,
                    'theme_main_color': current_theme.theme_main_color,
                    'view_font_color': current_theme.view_font_color,
                    'theme_font_color': current_theme.theme_font_color,
                    'drawer_bg_color': current_theme.drawer_bg_color,
                    'theme_active': True,
                    'is_custom': True,
                })
                # Deactivate current theme for this user
                current_theme.theme_active = False
            else:
                # Update existing custom theme
                user_theme.write({'theme_active': True})
                current_theme.theme_active = False
            
            # Update the color on custom theme
            if not value.startswith('#'):
                value = '#' + value
            vals_data = {key: value}
            user_theme.write(vals_data)
            
            return {
                'theme_id': user_theme.id,
                'theme_data': self._get_user_themes()
            }
        else:
            # Update the custom theme directly
            if not value.startswith('#'):
                value = '#' + value
            vals_data = {key: value}
            current_theme.write(vals_data)
            return {
                'theme_id': current_theme.id,
                'theme_data': self._get_user_themes()
            }
    
    @api.model
    def _get_user_themes(self):
        """Get themes visible to current user (predefined + user's own)"""
        domain = [
            '|',
            ('user_id', '=', False),  # Predefined themes
            ('user_id', '=', self.env.user.id)  # User's own themes
        ]
        
        return self.search_read(domain)

    @api.model
    def load_theme(self, theme_id):
        """Load a theme and reset predefined themes to their original colors"""
        theme = self.browse(int(theme_id))
        
        # If it's a predefined theme with base colors, restore them
        if not theme.is_custom and theme.base_theme_colors:
            import json
            base_colors = json.loads(theme.base_theme_colors)
            theme.write({
                'theme_main_color': base_colors.get('theme_main_color'),
                'view_font_color': base_colors.get('view_font_color'),
                'theme_font_color': base_colors.get('theme_font_color'),
            })
        
        return theme.read(['id', 'name', 'theme_main_color', 'view_font_color', 'theme_font_color', 'theme_active', 'is_custom'])

    @api.model
    def find_active(self):
        """Find the currently active theme for current user"""
        # First check user's own themes
        active_theme = self.search_read([
            ('theme_active', '=', True),
            ('user_id', '=', self.env.user.id)
        ])
        
        # If no user theme active, check predefined themes (no user_id)
        if not active_theme:
            active_theme = self.search_read([
                ('theme_active', '=', True),
                ('user_id', '=', False)
            ])
        
        return active_theme[0] if active_theme else False

    @api.model
    def update_active_theme(self, theme_id):
        """Update which theme is active and restore predefined theme colors"""
        theme = self.browse(int(theme_id))
        
        # Load the theme (this will restore colors if needed)
        self.load_theme(theme_id)
        
        # Set as active - only deactivate user's own themes or predefined themes
        domain = [
            '|',
            ('user_id', '=', self.env.user.id),
            ('user_id', '=', False)  # Predefined themes
        ]
        for theme_obj in self.search(domain):
            if theme_obj.theme_active and theme_obj.id != int(theme_id):
                super(NexidooThemeConfig, theme_obj).write({'theme_active': False})
            elif not theme_obj.theme_active and theme_obj.id == int(theme_id):
                super(NexidooThemeConfig, theme_obj).write({'theme_active': True})
        return True

    @api.model
    def check_for_removal(self, theme_id):
        """Remove a theme if it's not active and is custom"""
        theme_rec = self.browse(int(theme_id))
        
        if not theme_rec:
            return False
        
        # Don't allow deletion of predefined themes
        if not theme_rec.is_custom:
            return {'error': 'Cannot delete predefined themes'}
        
        # Don't allow deletion of themes without user_id
        if not theme_rec.user_id:
            return {'error': 'Cannot delete legacy themes. Please create a new custom theme.'}
        
        # Only allow deletion of user's own themes
        if theme_rec.user_id.id != self.env.user.id:
            return {'error': 'Cannot delete other users\' themes'}
        
        if not theme_rec.theme_active:
            theme_rec.unlink()
        
        return self._get_user_themes()

    def theme_defaults(self):
        """Generate default theme values"""
        cr = self._cr
        cr.execute("SELECT COUNT(*) FROM nexidoo_theme_config WHERE is_custom = true")
        max_id = cr.fetchone()
        return {
            'name': 'Custom Theme ' + str(max_id[0] + 1 if max_id else 1),
            'theme_main_color': '#1e3a8a',
            'view_font_color': '#333333',
            'theme_font_color': '#ffffff',
            'drawer_bg_color': '#3b82f6',
            'theme_active': False,
            'is_custom': True,
        }
