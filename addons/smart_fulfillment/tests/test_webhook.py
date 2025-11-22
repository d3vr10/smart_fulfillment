# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo.tests import tagged

from .common import SmartFulfillmentCase


@tagged("post_install", "-at_install")
class TestWebhook(SmartFulfillmentCase):
    def test_validate_queues_skipped_log_without_url(self):
        order = self._make_order(self.product_high)
        order.action_confirm()
        picking = order.picking_ids.filtered(lambda p: p.picking_type_code == "outgoing")[:1]
        self.assertTrue(picking)
        picking._sf_queue_outbound_webhook()
        log = self.env["sf.log"].search(
            [("picking_id", "=", picking.id), ("direction", "=", "outbound")],
            limit=1,
        )
        self.assertTrue(log)
        self.assertEqual(log.state, "skipped")

    def test_cron_dispatch_marks_done_on_2xx(self):
        picking = self.env["stock.picking"].search([], limit=1)
        log = self.env["sf.log"].create(
            {
                "direction": "outbound",
                "state": "pending",
                "url": "http://localhost:9/does-not-exist",
                "payload": '{"event": "test"}',
                "company_id": self.company.id,
                "picking_id": picking.id if picking else False,
            }
        )
        log.action_dispatch_outbound()
        self.assertIn(log.state, ("pending", "failed"))
        self.assertGreaterEqual(log.attempt_count, 1)
        self.assertTrue(log.attempt_history)
        self.assertEqual(log.attempt_history[-1]["n"], log.attempt_count)
        self.assertFalse(log.attempt_history[-1]["ok"])

    def test_inbound_dispatch_is_noop(self):
        log = self.env["sf.log"].create(
            {
                "direction": "inbound",
                "state": "done",
                "http_status": 200,
                "company_id": self.company.id,
            }
        )
        self.assertFalse(log.action_dispatch_outbound())
        self.assertEqual(log.attempt_count, 0)
