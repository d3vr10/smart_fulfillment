# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo.tests import TransactionCase


class SmartFulfillmentCase(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.company = cls.env.company
        cls.company.write(
            {
                "sf_min_margin_percent": 12.0,
                "sf_warn_margin_percent": 20.0,
                "sf_api_token": "SF-TEST-TOKEN",
                "sf_webhook_url": False,
                "country_id": cls.env.ref("base.us").id,
            }
        )
        cls.partner = cls.env["res.partner"].create(
            {
                "name": "Test Customer",
                "country_id": cls.env.ref("base.us").id,
            }
        )
        cls.vendor = cls.env["res.partner"].create(
            {
                "name": "Test Vendor",
                "supplier_rank": 1,
            }
        )
        cls.env["sf.carrier.rate"].create(
            {
                "name": "Test Ground 0-50",
                "carrier_code": "ground",
                "zone": "domestic",
                "weight_from": 0,
                "weight_to": 50,
                "price": 20.0,
                "company_id": cls.company.id,
            }
        )
        cls.product_low = cls._make_product("Low Margin SKU", 100.0, 90.0, 10.0)
        cls.product_high = cls._make_product("High Margin SKU", 200.0, 40.0, 2.0)

    @classmethod
    def _make_product(cls, name, list_price, cost, weight):
        return cls.env["product.product"].create(
            {
                "name": name,
                "is_storable": True,
                "list_price": list_price,
                "standard_price": cost,
                "weight": weight,
                "sale_ok": True,
                "purchase_ok": True,
            }
        )

    def _make_order(self, product, qty=1, price=None):
        order = self.env["sale.order"].create(
            {
                "partner_id": self.partner.id,
                "partner_invoice_id": self.partner.id,
                "partner_shipping_id": self.partner.id,
            }
        )
        self.env["sale.order.line"].create(
            {
                "order_id": order.id,
                "product_id": product.id,
                "product_uom_qty": qty,
                "price_unit": price if price is not None else product.list_price,
            }
        )
        return order
