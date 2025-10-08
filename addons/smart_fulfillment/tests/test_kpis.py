# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo.tests import tagged

from .common import SmartFulfillmentCase


@tagged("post_install", "-at_install")
class TestKpis(SmartFulfillmentCase):
    def test_get_fulfillment_kpis_shape(self):
        self._make_order(self.product_high)
        kpis = self.env["stock.picking"].get_fulfillment_kpis()
        self.assertIn("pickings_by_state", kpis)
        self.assertIn("open_by_3pl_status", kpis)
        self.assertIn("delayed_outgoing", kpis)
        self.assertIn("quotes_by_margin", kpis)
        self.assertIsInstance(kpis["delayed_outgoing"], int)
        self.assertIn("ok", kpis["quotes_by_margin"])
