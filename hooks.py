# -*- coding: utf-8 -*-
import base64
import logging

from odoo.tools.misc import file_open

_logger = logging.getLogger(__name__)


def post_init_hook(env):
    """Run after module installation - Odoo 18 uses env directly"""
    _init_nexi_bot(env)
    _logger.info("Nexidoo Complete Theme initialized successfully")


def _init_nexi_bot(env):
    """Rename System/OdooBot partner to Nexi"""
    bot_partner = env.ref('base.partner_root', raise_if_not_found=False)
    if not bot_partner or bot_partner.name not in ('System', 'OdooBot', 'Nexi'):
        return
    with file_open('nexidoo_complete_theme/static/src/img/nexi_bot.svg', 'rb') as f:
        avatar = base64.b64encode(f.read())
    bot_partner.write({
        'name': 'Nexi',
        'email': 'nexi@nexidoo.com',
        'image_1920': avatar,
    })
    _logger.info("Renamed system bot to Nexi")
