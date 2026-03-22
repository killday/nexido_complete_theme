# -*- coding: utf-8 -*-

from odoo import models, fields, api


class UserAppPosition(models.Model):
    _name = 'user.app.position'
    _description = 'User App Icon Position'
    _order = 'user_id, position'

    user_id = fields.Many2one('res.users', string='User', required=True, ondelete='cascade', index=True)
    menu_id = fields.Integer(string='Menu ID', required=True)
    position = fields.Integer(string='Position', required=True, default=0)

    _sql_constraints = [
        ('unique_user_menu', 'UNIQUE(user_id, menu_id)', 'Each menu can only have one position per user!')
    ]

    @api.model
    def get_user_app_positions(self):
        """Get current user's app positions"""
        positions = self.search([('user_id', '=', self.env.user.id)])
        return {pos.menu_id: pos.position for pos in positions}

    @api.model
    def save_user_app_positions(self, positions):
        """Save user's app positions
        positions: dict with {menu_id: position}
        """
        # Delete existing positions
        self.search([('user_id', '=', self.env.user.id)]).unlink()
        
        # Create new positions
        for menu_id, position in positions.items():
            self.create({
                'user_id': self.env.user.id,
                'menu_id': int(menu_id),
                'position': position
            })
        
        return True
