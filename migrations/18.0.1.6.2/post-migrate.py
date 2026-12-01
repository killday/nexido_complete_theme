# -*- coding: utf-8 -*-
import logging

from odoo import SUPERUSER_ID, api

_logger = logging.getLogger(__name__)

# Shared defaults that shipped with the module (Nexidoo Default, then Night)
SHIPPED_DEFAULTS = ('nexidoo_theme_01', 'nexidoo_theme_night')


def migrate(cr, version):
    """Make Harbour the shared default theme (used by users with no preference).

    Switches databases whose default is still a shipped one (Nexidoo Default,
    or Night from 18.0.1.6.1) or that have none, so an admin's deliberate
    choice is kept. Loading the data file creates new presets already flagged
    as default (create() does not clear other defaults), so the shipped and
    new presets are left out when looking for an admin's choice, and the
    result always has exactly one default.
    Replaces the 18.0.1.6.1 script (Night as default).
    """
    env = api.Environment(cr, SUPERUSER_ID, {})
    Theme = env['nexidoo.theme.config']
    harbour = env.ref('nexidoo_complete_theme.nexidoo_theme_harbour', raise_if_not_found=False)
    if not harbour:
        return
    shipped = Theme.browse()
    for xmlid in SHIPPED_DEFAULTS + ('nexidoo_theme_harbour',):
        shipped |= env.ref('nexidoo_complete_theme.%s' % xmlid, raise_if_not_found=False) or Theme
    active = Theme.search([('user_id', '=', False), ('theme_active', '=', True)])
    chosen = active - shipped
    if chosen:
        chosen[:1].write({'theme_active': True})  # write() clears the other defaults
        _logger.info("nexidoo_complete_theme: default theme kept (%s)", chosen[:1].name)
    else:
        harbour.write({'theme_active': True})
        _logger.info("nexidoo_complete_theme: default theme set to Harbour")
