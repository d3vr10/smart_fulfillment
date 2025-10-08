# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

import secrets

from odoo import fields, models


class ResCompany(models.Model):
    _inherit = "res.company"

    sf_min_margin_percent = fields.Float(
        string="Minimum Net Margin (%)",
        default=12.0,
        help="Sales orders below this net margin cannot be confirmed "
        "unless a Fulfillment Manager approves the quote.",
    )
    sf_warn_margin_percent = fields.Float(
        string="Warning Margin (%)",
        default=20.0,
        help="Quotes between the minimum and this value are flagged as thin margin.",
    )
    sf_webhook_url = fields.Char(
        string="Outbound Webhook URL",
        help="POST destination fired (asynchronously) when an outgoing "
        "delivery is validated. Leave empty to only write the audit log.",
    )
    sf_webhook_timeout = fields.Integer(
        string="Webhook Timeout (s)",
        default=5,
    )
    sf_api_token = fields.Char(
        string="Inbound API Token",
        copy=False,
        help="Send this value in the X-Api-Key header to /api/v1/shipment/status.",
    )
    sf_replenishment_lookahead_days = fields.Integer(
        string="Replenishment Lookahead (days)",
        default=14,
        help="Extra days added to the vendor lead time when deciding to draft a PO.",
    )

    def _sf_generate_token(self):
        return "SF-%s" % secrets.token_urlsafe(24)
