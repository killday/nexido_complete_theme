# -*- coding: utf-8 -*-
# Copyright 2019-2020 Onestein (<https://www.onestein.eu>)
# Copyright 2023 Le Filament (https://le-filament.com)
# License AGPL-3.0 or later (https://www.gnu.org/licenses/agpl).

# Disabled: This search override was causing interference with other modules like DMS
# The feature to hide enterprise payment providers is not critical enough to warrant
# the risk of breaking other modules' security and search functionality.

# from odoo import api, models


# class PaymentProvider(models.Model):
#     """
#     Hide enterprise payment providers that require purchase
#     """
#     _inherit = "payment.provider"

#     @api.model
#     def search(self, domain, offset=0, limit=None, order=None):
#         """
#         Override search to filter out payment providers that require enterprise purchase
#         """
#         res = super().search(domain, offset=offset, limit=limit, order=order)
#         res = res.filtered(lambda a: not getattr(a, 'module_to_buy', False))
#         return res
