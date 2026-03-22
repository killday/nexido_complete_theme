# -*- coding: utf-8 -*-
from odoo import api, models


class ResPartner(models.Model):
    _inherit = 'res.partner'
    
    @api.model
    def _init_nexi_bot(self):
        """Rename System/OdooBot partner to Nexi"""
        bot_partner = self.env.ref('base.partner_root', raise_if_not_found=False)
        if bot_partner and bot_partner.exists():
            if bot_partner.name in ('System', 'OdooBot'):
                bot_partner.write({
                    'name': 'Nexi',
                    'email': 'nexi@nexidoo.com',
                })
        return True
