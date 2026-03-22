# -*- coding: utf-8 -*-
from odoo import api, fields, models

class NexidooTheme(models.Model):
    _name = 'nexidoo.theme'
    _description = "Nexidoo Theme Configuration"

    name = fields.Char(string="Name", required=True)
    active = fields.Boolean(string="Active", default=False)
    
    # Colors
    primary_color = fields.Char(string="Primary Color", default="#2B4CF2")
    secondary_color = fields.Char(string="Secondary Color", default="#4E1A70")
    text_color = fields.Char(string="Text Color", default="#333333")
    
    # Branding
    company_name = fields.Char(string="Company Name", default="Nexidoo")
    logo = fields.Binary(string="Logo")
    favicon = fields.Binary(string="Favicon")
    
    # Email
    email_signature = fields.Html(string="Email Signature")
    email_footer = fields.Html(string="Email Footer")
    
    # Login Page
    login_background = fields.Binary(string="Login Background")
    login_background_type = fields.Selection([
        ('color', 'Color'),
        ('image', 'Image'),
    ], string="Login Background Type", default="color")
    login_background_color = fields.Char(string="Login Background Color", default="#4E1A70")
    
    @api.model
    def get_active_theme(self):
        """Get the active theme configuration"""
        active_theme = self.search([('active', '=', True)], limit=1)
        if not active_theme:
            # Create default theme if none exists
            active_theme = self.create({
                'name': 'Nexidoo Default',
                'active': True,
                'primary_color': '#2B4CF2',
                'secondary_color': '#4E1A70',
                'text_color': '#333333',
                'company_name': 'Nexidoo',
            })
        return active_theme
    
    def write(self, vals):
        """Ensure only one theme is active"""
        if vals.get('active') and vals['active']:
            self.search([('id', '!=', self.id)]).write({'active': False})
        return super().write(vals)
