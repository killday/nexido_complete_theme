# -*- coding: utf-8 -*-

from odoo import models
from odoo.http import request


class IrHttp(models.AbstractModel):
    _inherit = 'ir.http'

    def session_info(self):
        """Ship the user's theme with the page so the web client starts themed without an RPC"""
        result = super().session_info()
        theme = request.env.user._is_internal() and request.env['nexidoo.theme.config'].find_active()
        result['user_theme_color'] = theme and theme['theme_main_color'] or None
        result['nexidoo_theme'] = theme or None
        return result
