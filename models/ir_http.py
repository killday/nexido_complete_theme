# -*- coding: utf-8 -*-

from odoo import models
from odoo.http import request


class IrHttp(models.AbstractModel):
    _inherit = 'ir.http'

    def session_info(self):
        """Add user theme color to session info for browser theme-color meta tag"""
        result = super().session_info()
        
        # Get user's current theme color
        user_theme_color = None
        try:
            if request.env.user.nexidoo_theme_id:
                user_theme_color = request.env.user.nexidoo_theme_id.theme_main_color
        except Exception:
            pass
        
        result['user_theme_color'] = user_theme_color
        return result
