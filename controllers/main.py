# -*- coding: utf-8 -*-
from odoo import http
from odoo.http import request
import json


class NexidooThemeController(http.Controller):
    
    @http.route('/nexidoo/theme/config', type='http', auth='public')
    def get_theme_config(self):
        """Get theme configuration for frontend/login pages"""
        theme = request.env['nexidoo.theme'].sudo().get_active_theme()
        data = {
            'company_name': theme.company_name,
            'primary_color': theme.primary_color,
            'secondary_color': theme.secondary_color,
            'text_color': theme.text_color,
            'login_background_type': theme.login_background_type,
            'login_background_color': theme.login_background_color,
        }
        
        # Get background image URL if exists
        if theme.login_background and theme.login_background_type == 'image':
            data['login_background_url'] = f'/web/image/nexidoo.theme/{theme.id}/login_background'
            
        return json.dumps(data)
    
    @http.route(['/active_theme'], auth='public', type='http')
    def find_active_theme(self):
        """Find the active theme colors for login page and other public pages"""
        active_theme = request.env['nexidoo.theme.config'].sudo().search_read(
            domain=[('theme_active', '=', True)],
            fields=['theme_main_color', 'view_font_color', 'theme_font_color'])
        active_theme = active_theme[0] if active_theme else {}
        return json.dumps(active_theme)
        
    @http.route('/nexidoo/theme/logo', type='http', auth='public')
    def get_logo(self):
        """Redirect to company logo"""
        company = request.env['res.company'].sudo().search([], limit=1)
        return request.redirect(f'/web/image/res.company/{company.id}/logo')
