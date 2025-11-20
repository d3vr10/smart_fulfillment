# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo.tests import HttpCase, tagged


@tagged("post_install", "-at_install")
class TestMetrics(HttpCase):
    def test_prometheus_exposition(self):
        response = self.url_open("/metrics")
        self.assertEqual(response.status_code, 200, response.text)
        body = response.text
        self.assertIn("odoo_up 1", body)
        self.assertIn("odoo_cron_jobs", body)
        self.assertIn("odoo_db_size_bytes", body)
