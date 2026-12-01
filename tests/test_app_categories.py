# -*- coding: utf-8 -*-
from unittest.mock import patch

from odoo.tests import TransactionCase, new_test_user, tagged

from odoo.addons.nexidoo_complete_theme.models import user_app_position


@tagged("post_install", "-at_install")
class TestAppStoreCategories(TransactionCase):
    def test_settings_is_administration(self):
        """Top-level menus get their Apps-module category; Settings (base, filed
        under the hidden Technical category) is reported as Administration."""
        result = self.env["user.app.position"].get_app_store_categories()

        keys = [cat["key"] for cat in result["categories"]]
        self.assertEqual(len(keys), len(set(keys)), "each category is listed once")
        self.assertNotIn("base.module_category_hidden", keys)
        settings = self.env.ref("base.menu_administration")
        self.assertEqual(result["apps"].get(settings.id), "base.module_category_administration")
        self.assertIn("base.module_category_administration", keys)

    def test_merge_rules_fold_categories(self):
        """A category listed in MERGED_CATEGORIES is shown as its target."""
        rules = {"base.module_category_hidden": "base.module_category_sales"}
        with patch.dict(user_app_position.MERGED_CATEGORIES, rules, clear=True):
            result = self.env["user.app.position"].get_app_store_categories()
        settings = self.env.ref("base.menu_administration")
        self.assertEqual(result["apps"].get(settings.id), "base.module_category_sales")
        self.assertNotIn("base.module_category_hidden", [c["key"] for c in result["categories"]])

    def test_plain_user_can_read_categories(self):
        """ir.module.* is admin-only; the lookup must still work for a plain user."""
        user = new_test_user(self.env, login="nx_cat_user", groups="base.group_user")
        result = self.env["user.app.position"].with_user(user).get_app_store_categories()
        self.assertEqual(set(result), {"categories", "apps"})
        listed = {cat["key"] for cat in result["categories"]}
        self.assertTrue(set(result["apps"].values()) <= listed)


@tagged("post_install", "-at_install")
class TestCategoryLayout(TransactionCase):
    def setUp(self):
        super().setUp()
        self.user = new_test_user(self.env, login="nx_layout_user", groups="base.group_user")
        self.Position = self.env["user.app.position"].with_user(self.user)

    def test_layout_round_trip_and_cleaning(self):
        self.assertEqual(self.Position.get_category_layout(), {"order": [], "labels": {}, "custom": []})
        self.Position.save_category_layout({
            "order": ["custom:a", "base.module_category_sales", "custom:a", 5],
            "labels": {"custom:a": "  Daily  ", "base.module_category_sales": "x" * 60, "bad": 3, "empty": " "},
            "custom": ["custom:a"],
            "extra": "dropped",
        })
        self.assertEqual(self.Position.get_category_layout(), {
            "order": ["custom:a", "base.module_category_sales"],
            "labels": {"custom:a": "Daily", "base.module_category_sales": "x" * 40},
            "custom": ["custom:a"],
        })

    def test_layout_row_is_not_an_app_position(self):
        """The layout row must not leak into positions or categories, nor be removed by an order save."""
        self.Position.save_user_app_positions({"7": 0}, {"7": "custom:a"})
        self.Position.save_category_layout({"order": ["custom:a"], "labels": {}, "custom": []})
        self.assertEqual(self.Position.get_user_app_positions(), {7: 0})
        self.assertEqual(self.Position.get_user_app_categories(), {7: "custom:a"})
        self.Position.save_user_app_positions({"8": 0})
        self.assertEqual(self.Position.get_category_layout()["order"], ["custom:a"])

    def test_layout_is_per_user(self):
        other = new_test_user(self.env, login="nx_layout_other", groups="base.group_user")
        self.Position.save_category_layout({"order": [], "labels": {"other": "Misc"}, "custom": []})
        layout = self.env["user.app.position"].with_user(other).get_category_layout()
        self.assertEqual(layout["labels"], {})
