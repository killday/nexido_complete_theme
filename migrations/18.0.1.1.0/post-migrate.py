# -*- coding: utf-8 -*-
import json
import logging

from odoo import SUPERUSER_ID, api

from odoo.addons.nexidoo_complete_theme.hooks import _init_nexi_bot

_logger = logging.getLogger(__name__)


def migrate(cr, version):
    env = api.Environment(cr, SUPERUSER_ID, {})
    Theme = env['nexidoo.theme.config'].with_context(active_test=False)

    # Rebranding data is noupdate, so -u does not remove it by itself
    for xmlid in ('favicon_attachment', 'logo_attachment', 'nexidoo_system_name'):
        record = env.ref(f'nexidoo_complete_theme.{xmlid}', raise_if_not_found=False)
        if record:
            record.unlink()
    cr.execute("""
        DELETE FROM ir_model_data
         WHERE module = 'nexidoo_complete_theme' AND model = 'nexidoo.theme'
    """)
    # The nexidoo.theme model was removed; Odoo drops its ir.model but keeps the table
    cr.execute("DROP TABLE IF EXISTS nexidoo_theme CASCADE")

    # Custom themes without an owner were visible to everyone; drop them
    Theme.search([('is_custom', '=', True), ('user_id', '=', False)]).unlink()

    # The active flag used to be a shared toggle: turn each user's active
    # custom theme into their preference, keep the flag on predefined themes only
    for theme in Theme.search([('user_id', '!=', False), ('theme_active', '=', True)]):
        if not theme.user_id.nexidoo_theme_id:
            theme.user_id.nexidoo_theme_id = theme
    Theme.search([('user_id', '!=', False), ('theme_active', '=', True)]).write({'theme_active': False})
    predefined = Theme.search([('user_id', '=', False)])
    if predefined and not predefined.filtered('theme_active'):
        default = env.ref('nexidoo_complete_theme.nexidoo_theme_01', raise_if_not_found=False)
        (default or predefined[0]).write({'theme_active': True})

    # Predefined themes could be recolored by any user; restore their colors
    for theme in predefined.filtered('base_theme_colors'):
        try:
            colors = json.loads(theme.base_theme_colors)
        except ValueError:
            continue
        vals = {key: value for key, value in colors.items() if key in theme._fields and value}
        if vals:
            theme.write(vals)

    _init_nexi_bot(env)
    _logger.info("nexidoo_complete_theme: rebranding removed, themes migrated to per-user preferences")
