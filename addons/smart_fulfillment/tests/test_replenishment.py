# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo.tests import tagged

from .common import SmartFulfillmentCase


@tagged("post_install", "-at_install")
class TestReplenishment(SmartFulfillmentCase):
    def test_cron_creates_draft_purchase_order(self):
        product = self._make_product("Tape Case", 18.0, 6.0, 4.0)
        self.env["product.supplierinfo"].create(
            {
                "partner_id": self.vendor.id,
                "product_tmpl_id": product.product_tmpl_id.id,
                "delay": 5,
                "min_qty": 1,
                "price": 6.0,
            }
        )
        warehouse = self.env.ref("stock.warehouse0")
        self.env["stock.warehouse.orderpoint"].create(
            {
                "name": "Tape OP",
                "product_id": product.id,
                "warehouse_id": warehouse.id,
                "location_id": warehouse.lot_stock_id.id,
                "product_min_qty": 25,
                "product_max_qty": 80,
            }
        )
        Purchase = self.env["purchase.order"]
        before = Purchase.search_count(
            [("partner_id", "=", self.vendor.id), ("state", "=", "draft")]
        )
        self.env["stock.warehouse.orderpoint"]._cron_generate_replenishment_pos()
        after = Purchase.search(
            [
                ("partner_id", "=", self.vendor.id),
                ("state", "=", "draft"),
                ("origin", "=", "Smart Fulfillment replenishment"),
            ]
        )
        self.assertTrue(after)
        self.assertGreaterEqual(len(after), 1)
        self.assertIn(product, after.order_line.mapped("product_id"))
        self.assertGreaterEqual(Purchase.search_count([("partner_id", "=", self.vendor.id)]), before)

        # Second run must not duplicate the product line.
        line_count = sum(len(po.order_line) for po in after)
        self.env["stock.warehouse.orderpoint"]._cron_generate_replenishment_pos()
        after.invalidate_recordset()
        self.assertEqual(sum(len(po.order_line) for po in after), line_count)
