# -*- coding: utf-8 -*-
from odoo.exceptions import AccessError, ValidationError
from odoo.tests import TransactionCase, new_test_user, tagged

from odoo.addons.nexidoo_complete_theme.models import theme_config


@tagged('post_install', '-at_install')
class TestThemeConfig(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.user_a = new_test_user(cls.env, login='theme_a', groups='base.group_user')
        cls.user_b = new_test_user(cls.env, login='theme_b', groups='base.group_user')
        cls.Theme = cls.env['nexidoo.theme.config']
        cls.predefined = cls.Theme.create({'name': 'Shared', 'theme_main_color': '#112233'})
        cls.predefined.theme_active = True

    def test_select_theme_is_per_user(self):
        other = self.Theme.create({'name': 'Other shared'})
        self.env['res.users'].with_user(self.user_a).set_user_theme(other.id)
        self.assertEqual(self.user_a.nexidoo_theme_id, other)
        self.assertTrue(self.predefined.theme_active, "Selecting a theme must not change the shared default")
        self.assertEqual(self.Theme.with_user(self.user_b).find_active()['id'], self.predefined.id)
        self.assertEqual(self.Theme.with_user(self.user_a).find_active()['id'], other.id)

    def test_users_cannot_modify_predefined_themes(self):
        with self.assertRaises(AccessError):
            self.predefined.with_user(self.user_a).write({'theme_main_color': '#000000'})
        with self.assertRaises(AccessError):
            self.predefined.with_user(self.user_a).unlink()

    def test_update_color_copies_predefined_theme(self):
        result = self.predefined.with_user(self.user_a).update_color('theme_main_color', 'abcdef')
        copy = self.Theme.browse(result['theme_id'])
        self.assertNotEqual(copy, self.predefined)
        self.assertEqual(copy.user_id, self.user_a)
        self.assertEqual(copy.theme_main_color, '#abcdef')
        self.assertEqual(self.predefined.theme_main_color, '#112233')
        self.assertEqual(self.user_a.nexidoo_theme_id, copy)

    def test_update_color_rejects_other_fields_and_bad_values(self):
        own = self.Theme.with_user(self.user_a).create_new_theme()[0]
        own = self.Theme.with_user(self.user_a).browse(own)
        with self.assertRaises(ValidationError):
            own.update_color('user_id', '1')
        with self.assertRaises(ValidationError):
            own.update_color('theme_main_color', 'red;}body{display:none')

    def test_custom_themes_are_private(self):
        own_id = self.Theme.with_user(self.user_a).create_new_theme()[0]
        visible_to_b = self.Theme.with_user(self.user_b).search([]).ids
        self.assertNotIn(own_id, visible_to_b)
        self.assertIn(self.predefined.id, visible_to_b)
        self.assertFalse(self.env['res.users'].with_user(self.user_b).set_user_theme(own_id))
        self.assertEqual(
            self.Theme.with_user(self.user_b).check_for_removal(own_id), False)
        self.assertTrue(self.Theme.browse(own_id).exists())

    def test_single_default(self):
        other = self.Theme.create({'name': 'Other shared'})
        other.theme_active = True
        self.assertFalse(self.predefined.theme_active)
        self.assertTrue(other.theme_active)

    def test_accent_tokens_meet_contrast(self):
        light_surface = theme_config.LIGHT_SURFACE
        dark_surface = theme_config.DARK_SURFACE
        for accent in ('#1e3a8a', '#6fb702', '#f39b12', '#777777', '#ffff00', '#ffffff', '#000000', '#fff'):
            tokens = theme_config.accent_tokens(accent)
            self.assertGreaterEqual(
                theme_config.contrast(tokens['on_accent'], tokens['accent']), 4.5, accent)
            self.assertGreaterEqual(
                theme_config.contrast(tokens['on_accent'], tokens['accent_deep']), 4.5, accent)
            self.assertGreaterEqual(theme_config.contrast(tokens['ink'], light_surface), 4.5, accent)
            self.assertGreaterEqual(theme_config.contrast(tokens['ink_dark'], dark_surface), 4.5, accent)
            # Drawer and sidebar: white text on the deepened accent and its gradient stop
            self.assertGreaterEqual(theme_config.contrast('#ffffff', tokens['drawer']), 5.0, accent)
            self.assertGreaterEqual(theme_config.contrast('#ffffff', tokens['drawer_deep']), 5.0, accent)
            # Accent text (badges, links) on the drawer's white cards
            self.assertGreaterEqual(theme_config.contrast(tokens['ink'], '#ffffff'), 4.5, accent)

    def test_find_active_returns_css_variables(self):
        data = self.Theme.with_user(self.user_a).find_active()
        css = data['css']
        self.assertEqual(css['--nx-accent'], '#112233')
        self.assertEqual(css['--nx-accent-rgb'], '17, 34, 51')
        self.assertEqual(css['--nx-on-accent'], '#ffffff')
        self.assertEqual(css['--nx-drawer'], '#112233')
        self.assertEqual(data['menu_type'], 'drawer')
        self.assertFalse(data['is_user_choice'])

    def test_reset_user_theme(self):
        other = self.Theme.create({'name': 'Other shared'})
        Users = self.env['res.users'].with_user(self.user_a)
        Users.set_user_theme(other.id)
        self.assertTrue(self.Theme.with_user(self.user_a).find_active()['is_user_choice'])
        Users.reset_user_theme()
        self.assertFalse(self.user_a.nexidoo_theme_id)
        self.assertEqual(self.Theme.with_user(self.user_a).find_active()['id'], self.predefined.id)

    def test_design_presets_exist(self):
        designs = set(self.Theme.search([('user_id', '=', False)]).mapped('design'))
        self.assertTrue({'night', 'paper', 'harbour', 'mist', 'signal'} <= designs)

    def test_find_active_returns_design(self):
        night = self.env.ref('nexidoo_complete_theme.nexidoo_theme_night')
        self.env['res.users'].with_user(self.user_a).set_user_theme(night.id)
        self.assertEqual(self.Theme.with_user(self.user_a).find_active()['design'], 'night')
        self.assertEqual(self.Theme.with_user(self.user_b).find_active()['design'], 'accent')

    def test_update_color_keeps_design(self):
        paper = self.env.ref('nexidoo_complete_theme.nexidoo_theme_paper')
        result = paper.with_user(self.user_a).update_color('theme_main_color', '#123456')
        self.assertEqual(self.Theme.browse(result['theme_id']).design, 'paper')


@tagged('post_install', '-at_install')
class TestAppLayout(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.user_a = new_test_user(cls.env, login='layout_a', groups='base.group_user')
        cls.user_b = new_test_user(cls.env, login='layout_b', groups='base.group_user')

    def test_order_only_save_keeps_categories(self):
        Position = self.env['user.app.position'].with_user(self.user_a)
        Position.save_user_app_positions({'1': 0, '2': 1}, {'2': 'finance'})
        # The sidebar saves the order alone
        Position.save_user_app_positions({'2': 0, '1': 1})
        self.assertEqual(Position.get_user_app_positions(), {2: 0, 1: 1})
        self.assertEqual(Position.get_user_app_categories(), {2: 'finance'})

    def test_category_can_be_reset(self):
        Position = self.env['user.app.position'].with_user(self.user_a)
        Position.save_user_app_positions({'1': 0}, {'1': 'admin'})
        Position.save_user_app_positions({'1': 0}, {'1': False})
        self.assertEqual(Position.get_user_app_categories(), {})

    def test_layout_is_per_user(self):
        self.env['user.app.position'].with_user(self.user_a).save_user_app_positions({'1': 0}, {'1': 'admin'})
        self.assertEqual(self.env['user.app.position'].with_user(self.user_b).get_user_app_categories(), {})
