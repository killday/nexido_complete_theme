# -*- coding: utf-8 -*-
import importlib.util
from unittest.mock import patch

from odoo.modules.module import get_module_path
from odoo.exceptions import ValidationError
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


@tagged('post_install', '-at_install')
class TestOverlayPrefsPerUser(TransactionCase):
    """Recents and the All apps view follow the user, not the browser."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.user_a = new_test_user(cls.env, login='nx_prefs_a', groups='base.group_user')
        cls.user_b = new_test_user(cls.env, login='nx_prefs_b', groups='base.group_user')
        cls.Pos = cls.env['user.app.position']

    def _as(self, user):
        return self.Pos.with_user(user)

    def test_defaults(self):
        self.assertEqual(self._as(self.user_a).get_overlay_prefs(), {'recents': [], 'all_apps_view': 'kanban'})

    def test_push_recent_orders_dedupes_and_caps(self):
        pos = self._as(self.user_a)
        for menu_id in range(1, 11):
            pos.push_recent_app(menu_id)
        pos.push_recent_app(5)
        ids = [r['id'] for r in pos.get_overlay_prefs()['recents']]
        self.assertEqual(ids[0], 5)
        self.assertEqual(len(ids), 8)
        self.assertEqual(len(set(ids)), 8)

    def test_push_same_app_does_not_write(self):
        pos = self._as(self.user_a)
        pos.push_recent_app(3)
        with patch.object(type(self.Pos), '_write_prefs', side_effect=AssertionError('wrote')):
            pos.push_recent_app(3)

    def test_prefs_are_per_user(self):
        self._as(self.user_a).push_recent_app(7)
        self._as(self.user_a).set_all_apps_view('list')
        self.assertEqual(self._as(self.user_b).get_overlay_prefs(), {'recents': [], 'all_apps_view': 'kanban'})
        self.assertEqual(self._as(self.user_a).get_overlay_prefs()['all_apps_view'], 'list')

    def test_merge_keeps_newest_use(self):
        pos = self._as(self.user_a)
        pos.merge_recent_apps([{'id': 4, 'ts': 100}, {'id': 9, 'ts': 300}])
        result = pos.merge_recent_apps([{'id': 4, 'ts': 500}, {'id': 'x', 'ts': 1}, {'id': -2, 'ts': 9}, 'junk'])
        self.assertEqual(result, [{'id': 4, 'ts': 500}, {'id': 9, 'ts': 300}])

    def test_clear_and_bad_input(self):
        pos = self._as(self.user_a)
        pos.push_recent_app(2)
        pos.clear_recent_apps()
        self.assertEqual(pos.get_overlay_prefs()['recents'], [])
        with self.assertRaises(ValidationError):
            pos.set_all_apps_view('grid')
        with self.assertRaises(ValidationError):
            pos.push_recent_app(0)

    def test_sentinel_rows_are_not_apps(self):
        """The prefs and layout rows never show up as app positions, and saving
        the app order never deletes them."""
        pos = self._as(self.user_a)
        pos.push_recent_app(2)
        pos.save_category_layout({'order': ['x'], 'custom': [], 'labels': {}})
        menu = self.env.ref('base.menu_administration')
        pos.save_user_app_positions({str(menu.id): 1})
        self.assertEqual(pos.get_user_app_positions(), {menu.id: 1})
        self.assertEqual(pos.get_user_app_categories(), {})
        self.assertEqual(pos.get_overlay_prefs()['recents'][0]['id'], 2)
        self.assertEqual(pos.get_category_layout()['order'], ['x'])

    def test_overlay_data_in_one_call(self):
        data = self._as(self.user_a).get_overlay_data()
        self.assertEqual(set(data), {'positions', 'categories', 'store', 'layout', 'prefs'})
