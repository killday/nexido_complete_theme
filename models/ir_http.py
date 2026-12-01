# -*- coding: utf-8 -*-

from odoo import models
from odoo.http import request


class IrHttp(models.AbstractModel):
    _inherit = 'ir.http'

    def session_info(self):
        """Ship the user's theme with the page so the web client starts themed without an RPC"""
        result = super().session_info()
        internal = request.env.user._is_internal()
        theme = internal and request.env['nexidoo.theme.config'].find_active()
        result['user_theme_color'] = theme and theme['theme_main_color'] or None
        result['nexidoo_theme'] = theme or None
        # App order for the apps menu, so the navbar renders without an RPC
        result['nexidoo_app_positions'] = (
            request.env['user.app.position'].get_user_app_positions() if internal else {}
        )
        return result
