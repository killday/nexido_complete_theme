# -*- coding: utf-8 -*-
# Copyright 2019-2020 Onestein (<https://www.onestein.eu>)
# License AGPL-3.0 or later (https://www.gnu.org/licenses/agpl).

from odoo import api, models


class IrModuleModule(models.Model):
    """
    Hide enterprise modules that require purchase in the Apps menu
    """
    _inherit = "ir.module.module"

    @api.model
    def search(self, domain, offset=0, limit=None, order=None):
        """
        Override search to exclude modules that require enterprise purchase (to_buy=True)
        This prevents enterprise upgrade prompts from appearing in the Apps menu
        """
        domain = list(domain) + [("to_buy", "=", False)]
        return super().search(domain, offset=offset, limit=limit, order=order)
