# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

import json

from odoo.tests import HttpCase, tagged


@tagged("post_install", "-at_install")
class TestShipmentApi(HttpCase):
    def setUp(self):
        super().setUp()
        self.company = self.env.company
        self.company.sf_api_token = "SF-TEST-TOKEN"
        partner = self.env["res.partner"].create({"name": "API Ship Partner"})
        product = self.env["product.product"].create(
            {
                "name": "API Ship Product",
                "is_storable": True,
                "list_price": 50.0,
                "standard_price": 10.0,
            }
        )
        wh = self.env.ref("stock.warehouse0")
        self.picking = self.env["stock.picking"].create(
            {
                "partner_id": partner.id,
                "picking_type_id": wh.out_type_id.id,
                "location_id": wh.lot_stock_id.id,
                "location_dest_id": self.env.ref("stock.stock_location_customers").id,
            }
        )
        self.env["stock.move"].create(
            {
                "name": product.name,
                "product_id": product.id,
                "product_uom_qty": 1,
                "product_uom": product.uom_id.id,
                "picking_id": self.picking.id,
                "location_id": wh.lot_stock_id.id,
                "location_dest_id": self.env.ref("stock.stock_location_customers").id,
            }
        )

    def test_health(self):
        response = self.url_open("/api/v1/shipment/health")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json().get("ok"))

    def test_rejects_missing_token(self):
        response = self.url_open(
            "/api/v1/shipment/status",
            data=json.dumps({"picking_name": self.picking.name, "status": "in_transit"}),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(response.status_code, 401)

    def test_updates_picking_and_logs(self):
        response = self.url_open(
            "/api/v1/shipment/status",
            data=json.dumps(
                {
                    "picking_name": self.picking.name,
                    "status": "in_transit",
                    "tracking_ref": "1ZTEST123",
                    "note": "Departed hub",
                }
            ),
            headers={
                "Content-Type": "application/json",
                "X-Api-Key": "SF-TEST-TOKEN",
            },
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.picking.invalidate_recordset()
        self.assertEqual(self.picking.sf_shipment_status, "in_transit")
        self.assertEqual(self.picking.carrier_tracking_ref, "1ZTEST123")
        log = self.env["sf.log"].search(
            [("direction", "=", "inbound"), ("picking_id", "=", self.picking.id)],
            limit=1,
        )
        self.assertTrue(log)
        self.assertEqual(log.http_status, 200)

    def test_simulate_3pl_wizard(self):
        action = self.picking.action_sf_simulate_3pl()
        self.assertEqual(action["res_model"], "sf.simulate.3pl.wizard")
        wizard = self.env["sf.simulate.3pl.wizard"].with_context(
            **action["context"]
        ).create({})
        wizard.action_apply()
        self.picking.invalidate_recordset()
        self.assertTrue(self.picking.carrier_tracking_ref)
        self.assertTrue(self.picking.sf_last_status_at)
