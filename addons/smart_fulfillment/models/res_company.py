# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

import base64
import secrets

from odoo import api, fields, models
from odoo.tools import file_open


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

    @api.model
    def _sf_odoo_placeholder_logo_b64(self):
        """Stock CE image shown on login before a real company logo is uploaded."""
        try:
            with file_open("base/static/img/res_company_logo.png", "rb") as logo_file:
                return base64.b64encode(logo_file.read())
        except FileNotFoundError:
            return False

    @api.model
    def _sf_apply_default_branding(self):
        """Set the Smart Fulfillment logo on login, reports, and PDFs."""
        with file_open("smart_fulfillment/static/src/img/logo.png", "rb") as logo_file:
            logo_b64 = base64.b64encode(logo_file.read())
        odoo_placeholder = self._sf_odoo_placeholder_logo_b64()
        for company in self.search([]):
            if not company.logo or (
                odoo_placeholder and company.logo == odoo_placeholder
            ):
                company.logo = logo_b64
