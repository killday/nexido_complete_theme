# -*- coding: utf-8 -*-
import json
import logging

from odoo import SUPERUSER_ID, api

_logger = logging.getLogger(__name__)

# Lighter accents for the presets (theme data is noupdate). Only presets still
# on their old color are changed, so admin customizations survive.
PRESET_ACCENTS = {
    'nexidoo_theme_01': ('#1e3a8a', '#2b4cf2'),
    'nexidoo_theme_02': ('#4e1a70', '#7c3aed'),
    'nexidoo_theme_04': ('#404a5e', '#56657e'),
}


def migrate(cr, version):
    env = api.Environment(cr, SUPERUSER_ID, {})
    for xmlid, (old, new) in PRESET_ACCENTS.items():
        theme = env.ref(f'nexidoo_complete_theme.{xmlid}', raise_if_not_found=False)
        if theme and (theme.theme_main_color or '').lower() == old:
            theme.write({
                'theme_main_color': new,
                'base_theme_colors': json.dumps({'theme_main_color': new}),
            })
            _logger.info("nexidoo_complete_theme: preset %s accent %s -> %s", theme.name, old, new)
