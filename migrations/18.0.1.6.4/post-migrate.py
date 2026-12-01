# -*- coding: utf-8 -*-
import logging

from odoo import SUPERUSER_ID, api

_logger = logging.getLogger(__name__)

OLD_NAME = 'Dark Mode'
NEW_NAME = 'Slate'


def migrate(cr, version):
    """Rename the "Dark Mode" preset to "Slate".

    It is a slate accent (#56657e), not a dark scheme, and its name clashed
    with real dark mode (web_dark_mode). The data file is noupdate, so a
    plain upgrade never renames it; this does, by xmlid, and only while it
    still has the shipped name, so an admin's own rename is kept. Users who
    picked it keep it: only the name changes.
    """
    env = api.Environment(cr, SUPERUSER_ID, {})
    theme = env.ref('nexidoo_complete_theme.nexidoo_theme_04', raise_if_not_found=False)
    if theme and theme.name == OLD_NAME:
        theme.write({'name': NEW_NAME})
        _logger.info("nexidoo_complete_theme: preset %r renamed to %r", OLD_NAME, NEW_NAME)
    else:
        _logger.info("nexidoo_complete_theme: preset rename not needed")
