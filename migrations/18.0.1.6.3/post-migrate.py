# -*- coding: utf-8 -*-
import logging

from odoo import SUPERUSER_ID, api

_logger = logging.getLogger(__name__)

# Shipped design presets and the design each one must carry.
DESIGN_PRESETS = {
    'nexidoo_theme_night': 'night',
    'nexidoo_theme_paper': 'paper',
    'nexidoo_theme_harbour': 'harbour',
    'nexidoo_theme_mist': 'mist',
    'nexidoo_theme_signal': 'signal',
}


def migrate(cr, version):
    """Repair design presets that were created with the default design 'accent'.

    On some databases (e.g. zeno-edge) the Night, Paper, Harbour, Mist and
    Signal presets were created as 'accent', so the theme menu shows them as
    plain accent colours instead of designs. The data file is noupdate, so a
    plain upgrade never rewrites them; this does, by xmlid. Only records still
    on 'accent' are touched, so an admin's deliberate change is kept.
    """
    env = api.Environment(cr, SUPERUSER_ID, {})
    fixed = []
    for xmlid, design in DESIGN_PRESETS.items():
        theme = env.ref('nexidoo_complete_theme.%s' % xmlid, raise_if_not_found=False)
        if theme and theme.design == 'accent':
            theme.write({'design': design})
            fixed.append('%s -> %s' % (theme.name, design))
    if fixed:
        _logger.info("nexidoo_complete_theme: repaired design presets: %s", ', '.join(fixed))
    else:
        _logger.info("nexidoo_complete_theme: design presets already correct")
