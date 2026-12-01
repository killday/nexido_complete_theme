# -*- coding: utf-8 -*-
import re

from odoo import _, api, fields, models
from odoo.exceptions import ValidationError

COLOR_FIELDS = ('theme_main_color',)
THEME_READ_FIELDS = ['id', 'name', *COLOR_FIELDS, 'theme_active', 'is_custom', 'menu_type', 'design']
HEX_COLOR_RE = re.compile(r'^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$')
DEFAULT_ACCENT = '#2b4cf2'

# Colour designs for the navbar, app tabs and apps overlay. "accent" derives
# them from the theme accent; the others are fixed palettes (design_tokens.scss
# and overlay_tokens.scss), set as data-nx-design on <html>.
DESIGNS = [
    ('accent', 'Classic (accent colour)'),
    ('night', 'Night'),
    ('paper', 'Paper'),
    ('harbour', 'Harbour'),
    ('mist', 'Mist'),
    ('signal', 'Signal (high contrast)'),
]

# Surfaces that accent text (links, tabs, focus rings) must stay readable on:
# the light webclient background and the raised dark surface (tokens.scss)
LIGHT_SURFACE = '#f5f6f8'
DARK_SURFACE = '#272b33'
INK_DARK_TEXT = '#15181e'
# White text on the apps drawer and sidebar (a deepened accent) stays at least
# this readable, also for light accents such as green or orange
DRAWER_TEXT_CONTRAST = 5.0


def _rgb(color):
    """'#abc', '#aabbcc' or with alpha -> (r, g, b); alpha is ignored"""
    digits = color.lstrip('#')
    if len(digits) in (3, 4):
        digits = ''.join(c * 2 for c in digits[:3])
    return tuple(int(digits[i:i + 2], 16) for i in (0, 2, 4))


def _hex(rgb):
    return '#%02x%02x%02x' % tuple(round(c) for c in rgb)


def _luminance(color):
    def channel(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(c) for c in _rgb(color))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(color_a, color_b):
    """WCAG contrast ratio between two hex colors"""
    lighter, darker = sorted((_luminance(color_a), _luminance(color_b)), reverse=True)
    return (lighter + 0.05) / (darker + 0.05)


def _readable_on(color, surface, toward):
    """Mix color toward `toward` until it reaches 4.5:1 on surface"""
    rgb, target = _rgb(color), _rgb(toward)
    for step in range(21):
        t = step / 20
        mixed = _hex([c + (d - c) * t for c, d in zip(rgb, target)])
        if contrast(mixed, surface) >= 4.5:
            return mixed
    return toward


def _toward(color, target, t):
    return _hex([c + (d - c) * t for c, d in zip(_rgb(color), _rgb(target))])


def _drawer_color(accent, ratio=DRAWER_TEXT_CONTRAST):
    """The accent, darkened only as far as needed for white text to reach `ratio`"""
    for step in range(21):
        mixed = _toward(accent, '#000000', step / 20)
        if contrast('#ffffff', mixed) >= ratio:
            return mixed
    return '#000000'


def accent_tokens(accent):
    """Colors derived from a theme accent, all at least 4.5:1 where text is involved"""
    accent = _hex(_rgb(accent or DEFAULT_ACCENT))
    if contrast('#ffffff', accent) >= 4.5:
        on_accent = '#ffffff'
    elif contrast(INK_DARK_TEXT, accent) >= 4.5:
        on_accent = INK_DARK_TEXT
    else:
        on_accent = '#000000'
    # Second stop for the drawer/sidebar gradient: pushed away from the text
    # color, so text stays at least as readable as on the accent itself
    away = '#000000' if on_accent == '#ffffff' else '#ffffff'
    deep = _hex([c + (d - c) * 0.22 for c, d in zip(_rgb(accent), _rgb(away))])
    drawer = _drawer_color(accent)
    return {
        'accent': accent,
        'accent_deep': deep,
        'drawer': drawer,
        'drawer_deep': _toward(drawer, '#000000', 0.18),
        'on_accent': on_accent,
        'ink': _readable_on(accent, LIGHT_SURFACE, '#000000'),
        'ink_dark': _readable_on(accent, DARK_SURFACE, '#ffffff'),
    }


def css_variables(accent):
    """CSS custom properties set on <html> for an accent (see tokens.scss)"""
    tokens = accent_tokens(accent)
    variables = {}
    for key, var in (('accent', '--nx-accent'), ('accent_deep', '--nx-accent-deep'),
                     ('drawer', '--nx-drawer'), ('drawer_deep', '--nx-drawer-deep'),
                     ('on_accent', '--nx-on-accent'),
                     ('ink', '--nx-ink'), ('ink_dark', '--nx-ink-dark')):
        variables[var] = tokens[key]
        if key not in ('on_accent', 'accent_deep', 'drawer', 'drawer_deep'):
            variables[var + '-rgb'] = ', '.join(str(c) for c in _rgb(tokens[key]))
    return variables


class NexidooThemeConfig(models.Model):
    """Model for storing configuration settings related to the Nexidoo theme colors"""
    _name = 'nexidoo.theme.config'
    _description = "Nexidoo Theme Color Configuration"

    name = fields.Char(string="Theme Name", required=True)
    user_id = fields.Many2one('res.users', string='User', ondelete='cascade', index=True,
                              help="User who owns this theme. Empty for predefined themes.")
    theme_main_color = fields.Char(
        string="Accent Color",
        help="Accent for the navbar, buttons, links and selection. "
             "Text colors are derived from it to stay readable.",
        default=DEFAULT_ACCENT
    )
    theme_active = fields.Boolean(
        string="Default",
        help="Predefined theme used for users without a personal preference. "
             "Only one predefined theme can be the default."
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
    design = fields.Selection(
        DESIGNS,
        string="Design",
        default='accent',
        required=True,
        help="Colour design of the navbar, app tabs and apps overlay. "
             "Classic derives them from the accent colour.",
    )
    menu_type = fields.Selection(
        [('drawer', 'Drawer Menu'), ('sidebar', 'Sidebar Menu')],
        string="Menu Type",
        default='drawer',
        help="Choose between drawer menu (default) or sidebar menu"
    )

    @api.constrains(*COLOR_FIELDS)
    def _check_colors(self):
        for theme in self:
            for fname in COLOR_FIELDS:
                value = theme[fname]
                if value and not HEX_COLOR_RE.match(value):
                    raise ValidationError(_("%(value)s is not a valid hex color.", value=value))

    def write(self, vals_data):
        """Only one predefined theme can be the default"""
        if vals_data.get('theme_active'):
            self.search([
                ('user_id', '=', False),
                ('theme_active', '=', True),
                ('id', 'not in', self.ids),
            ]).write({'theme_active': False})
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
    def _get_default_theme(self):
        """Predefined theme used when the user has no preference"""
        return (self.search([('user_id', '=', False), ('theme_active', '=', True)], limit=1)
                or self.search([('user_id', '=', False)], limit=1))

    @api.model
    def _get_current_theme(self):
        """Theme in effect for the current user"""
        return self.env.user.nexidoo_theme_id or self._get_default_theme()

    @api.model
    def create_new_theme(self, current_theme_id=None):
        """Create a new theme with default values for current user"""
        theme_data = self.theme_defaults()
        theme_data['user_id'] = self.env.user.id
        
        # If current_theme_id provided, copy colors from that theme
        if current_theme_id:
            current_theme = self.search([('id', '=', current_theme_id)])
            if current_theme:
                theme_data['theme_main_color'] = current_theme.theme_main_color
                theme_data['design'] = current_theme.design
        
        theme_obj = self.create(theme_data)
        theme_data = self._get_user_themes()
        return [theme_obj.id, theme_data]

    def update_color(self, key, value):
        """Update a color - predefined themes are copied into a personal theme first"""
        self.ensure_one()
        if key not in COLOR_FIELDS:
            raise ValidationError(_("%(field)s is not a theme color.", field=key))
        if not value.startswith('#'):
            value = '#' + value

        user_theme = self
        if not self.is_custom:
            user_theme = self.create({
                'name': _("%(theme)s (custom)", theme=self.name),
                'user_id': self.env.user.id,
                'theme_main_color': self.theme_main_color,
                'design': self.design,
                'menu_type': self.menu_type,
                'is_custom': True,
            })
            self.env.user.write({'nexidoo_theme_id': user_theme.id})

        user_theme.write({key: value})
        return {
            'theme_id': user_theme.id,
            'theme_data': self._get_user_themes(),
            'css': css_variables(user_theme.theme_main_color),
        }
    
    @api.model
    def _get_user_themes(self):
        """Get themes visible to current user (predefined + user's own, via record rules)"""
        return self.search_read([])

    @api.model
    def load_theme(self, theme_id):
        """Read a theme"""
        return self.search([('id', '=', int(theme_id))]).read(THEME_READ_FIELDS)

    @api.model
    def find_active(self):
        """Find the theme in effect for current user"""
        theme = self._get_current_theme()
        if not theme:
            return False
        data = theme.read(THEME_READ_FIELDS)[0]
        data['menu_type'] = self.env.user.nexidoo_menu_type or data['menu_type'] or 'drawer'
        data['css'] = css_variables(theme.theme_main_color)
        data['is_user_choice'] = bool(self.env.user.nexidoo_theme_id)
        return data

    @api.model
    def check_for_removal(self, theme_id):
        """Remove one of the current user's custom themes"""
        theme_rec = self.search([('id', '=', int(theme_id))])
        
        if not theme_rec:
            return False
        
        # Don't allow deletion of predefined themes
        if not theme_rec.is_custom or not theme_rec.user_id:
            return {'error': _('Cannot delete predefined themes')}
        
        # Only allow deletion of user's own themes
        if theme_rec.user_id != self.env.user:
            return {'error': _("Cannot delete other users' themes")}
        
        theme_rec.unlink()
        return self._get_user_themes()

    def theme_defaults(self):
        """Generate default theme values"""
        count = self.search_count([('user_id', '=', self.env.user.id), ('is_custom', '=', True)])
        return {
            'name': _('Custom Theme %(number)s', number=count + 1),
            'theme_main_color': DEFAULT_ACCENT,
            'theme_active': False,
            'is_custom': True,
        }
