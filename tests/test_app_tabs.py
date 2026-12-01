# -*- coding: utf-8 -*-
from odoo.tests import HttpCase, tagged


@tagged("post_install", "-at_install")
class TestAppTabs(HttpCase):
    def test_app_tabs_tour(self):
        """Apps open in tabs, keep their breadcrumbs, are reused and close."""
        self.start_tour(
            "/odoo/action-base.action_res_users", "nexidoo_app_tabs", login="admin"
        )
