# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo.exceptions import UserError, ValidationError
from odoo.tests import tagged

from .common import SmartFulfillmentCase


@tagged("post_install", "-at_install")
class TestSaleMargin(SmartFulfillmentCase):
    def test_stored_margin_blocks_confirmation(self):
        order = self._make_order(self.product_low, qty=1, price=100.0)
        self.assertEqual(order.sf_shipping_zone, "domestic")
        self.assertAlmostEqual(order.sf_estimated_shipping, 20.0)
        self.assertAlmostEqual(order.sf_product_cost, 90.0)
        # (100 - 90 - 20) / 100 = -10%
        self.assertLess(order.sf_margin_percent, 12.0)
        self.assertEqual(order.sf_margin_state, "block")
        with self.assertRaises(UserError):
            order.action_confirm()

    def test_manager_approval_allows_confirm(self):
        order = self._make_order(self.product_low, qty=1, price=100.0)
        wizard = self.env["sf.margin.approval.wizard"].create(
            {"order_id": order.id, "reason": "Strategic logo placement"}
        )
        wizard.action_approve()
        self.assertTrue(order.sf_margin_approved)
        order.action_confirm()
        self.assertEqual(order.state, "sale")

    def test_healthy_margin_confirms(self):
        order = self._make_order(self.product_high, qty=1, price=200.0)
        self.assertEqual(order.sf_margin_state, "ok")
        order.action_confirm()
        self.assertEqual(order.state, "sale")

    def test_non_manager_cannot_flag_approval(self):
        warehouse = self.env.ref("stock.warehouse0")
        user = self.env["res.users"].with_context(no_reset_password=True).create(
            {
                "name": "Fulfillment Clerk",
                "login": "sf_clerk_test",
                "email": "sf_clerk_test@example.com",
                "sf_warehouse_ids": [(6, 0, [warehouse.id])],
                "groups_id": [
                    (
                        6,
                        0,
                        [
                            self.env.ref("base.group_user").id,
                            self.env.ref("sales_team.group_sale_salesman").id,
                            self.env.ref("smart_fulfillment.group_sf_user").id,
                        ],
                    )
                ],
            }
        )
        order = self._make_order(self.product_low)
        with self.assertRaises(ValidationError):
            order.with_user(user).write({"sf_margin_approved": True})
