# -*- coding: utf-8 -*-
import importlib.util

from odoo.modules.module import get_module_path
from odoo.tests import HttpCase, TransactionCase, new_test_user, tagged


def _load_migration(version):
    path = '%s/migrations/%s/post-migrate.py' % (get_module_path('nexidoo_complete_theme'), version)
    spec = importlib.util.spec_from_file_location('nx_theme_migration_%s' % version.replace('.', '_'), path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@tagged('post_install', '-at_install')
class TestSlateRename(TransactionCase):

    def setUp(self):
        super().setUp()
        self.preset = self.env.ref('nexidoo_complete_theme.nexidoo_theme_04')
        self.migration = _load_migration('18.0.1.6.4')

    def test_shipped_name_is_slate(self):
        self.assertEqual(self.preset.name, 'Slate')

    def test_migration_renames_dark_mode(self):
        self.preset.name = 'Dark Mode'
        self.env.flush_all()
        self.migration.migrate(self.env.cr, '18.0.1.6.3')
        self.env.invalidate_all()
        self.assertEqual(self.preset.name, 'Slate')

    def test_migration_keeps_admin_rename(self):
        self.preset.name = 'Our grey'
        self.env.flush_all()
        self.migration.migrate(self.env.cr, '18.0.1.6.3')
        self.env.invalidate_all()
        self.assertEqual(self.preset.name, 'Our grey')


@tagged('post_install', '-at_install')
class TestSessionInfoPositions(HttpCase):

    def test_session_info_ships_app_positions(self):
        """The navbar's apps menu starts from session_info, without an RPC."""
        user = new_test_user(self.env, login='nx_positions', password='nx_positions_pw', groups='base.group_user')
        menu = self.env.ref('base.menu_administration')
        self.env['user.app.position'].with_user(user).save_user_app_positions({str(menu.id): 4})
        self.authenticate('nx_positions', 'nx_positions_pw')
        info = self.make_jsonrpc_request('/web/session/get_session_info')
        self.assertEqual(info['nexidoo_app_positions'], {str(menu.id): 4})

    def test_portal_user_gets_no_positions(self):
        new_test_user(self.env, login='nx_portal', password='nx_portal_pw', groups='base.group_portal')
        self.authenticate('nx_portal', 'nx_portal_pw')
        info = self.make_jsonrpc_request('/web/session/get_session_info')
        self.assertEqual(info['nexidoo_app_positions'], {})
