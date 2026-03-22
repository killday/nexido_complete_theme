# -*- coding: utf-8 -*-
from odoo import models, fields, api
import json


class AppFolder(models.Model):
    _name = 'app.folder'
    _description = 'App Folder for grouping applications'
    _order = 'user_id, position'

    name = fields.Char(string='Folder Name', required=True)
    user_id = fields.Many2one('res.users', string='User', required=True, ondelete='cascade', index=True)
    position = fields.Integer(string='Position', default=0)
    app_ids = fields.Char(string='App IDs (JSON)', help='JSON array of menu IDs in this folder')
    color = fields.Char(string='Folder Color', default='#3b82f6')
    icon = fields.Char(string='Folder Icon', default='fa-folder')

    @api.model
    def get_user_folders(self):
        """Get current user's folders with their apps"""
        folders = self.search([('user_id', '=', self.env.user.id)])
        result = []
        for folder in folders:
            app_ids = json.loads(folder.app_ids) if folder.app_ids else []
            result.append({
                'id': folder.id,
                'name': folder.name,
                'position': folder.position,
                'app_ids': app_ids,
                'color': folder.color,
                'icon': folder.icon,
            })
        return result

    @api.model
    def create_folder(self, name, app_ids=None, position=0):
        """Create a new folder"""
        folder = self.create({
            'name': name,
            'user_id': self.env.user.id,
            'position': position,
            'app_ids': json.dumps(app_ids or []),
        })
        return {
            'id': folder.id,
            'name': folder.name,
            'position': folder.position,
            'app_ids': json.loads(folder.app_ids),
            'color': folder.color,
            'icon': folder.icon,
        }

    @api.model
    def update_folder(self, folder_id, vals):
        """Update folder properties"""
        folder = self.browse(folder_id)
        if folder.user_id.id != self.env.user.id:
            return {'error': 'Permission denied'}
        
        update_vals = {}
        if 'name' in vals:
            update_vals['name'] = vals['name']
        if 'app_ids' in vals:
            update_vals['app_ids'] = json.dumps(vals['app_ids'])
        if 'position' in vals:
            update_vals['position'] = vals['position']
        if 'color' in vals:
            update_vals['color'] = vals['color']
        if 'icon' in vals:
            update_vals['icon'] = vals['icon']
        
        folder.write(update_vals)
        return {
            'id': folder.id,
            'name': folder.name,
            'position': folder.position,
            'app_ids': json.loads(folder.app_ids),
            'color': folder.color,
            'icon': folder.icon,
        }

    @api.model
    def delete_folder(self, folder_id):
        """Delete a folder"""
        folder = self.browse(folder_id)
        if folder.user_id.id != self.env.user.id:
            return {'error': 'Permission denied'}
        folder.unlink()
        return True

    @api.model
    def add_app_to_folder(self, folder_id, menu_id):
        """Add an app to a folder"""
        folder = self.browse(folder_id)
        if folder.user_id.id != self.env.user.id:
            return {'error': 'Permission denied'}
        
        app_ids = json.loads(folder.app_ids) if folder.app_ids else []
        if menu_id not in app_ids:
            app_ids.append(menu_id)
            folder.write({'app_ids': json.dumps(app_ids)})
        return True

    @api.model
    def remove_app_from_folder(self, folder_id, menu_id):
        """Remove an app from a folder"""
        folder = self.browse(folder_id)
        if folder.user_id.id != self.env.user.id:
            return {'error': 'Permission denied'}
        
        app_ids = json.loads(folder.app_ids) if folder.app_ids else []
        if menu_id in app_ids:
            app_ids.remove(menu_id)
            folder.write({'app_ids': json.dumps(app_ids)})
        return True
