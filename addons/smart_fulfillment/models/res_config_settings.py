# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo import fields, models


class ResConfigSettings(models.TransientModel):
    _inherit = "res.config.settings"

    sf_min_margin_percent = fields.Float(
        related="company_id.sf_min_margin_percent",
        readonly=False,
    )
    sf_warn_margin_percent = fields.Float(
        related="company_id.sf_warn_margin_percent",
        readonly=False,
    )
    sf_webhook_url = fields.Char(
        related="company_id.sf_webhook_url",
        readonly=False,
    )
    sf_webhook_timeout = fields.Integer(
        related="company_id.sf_webhook_timeout",
        readonly=False,
    )
    sf_api_token = fields.Char(
        related="company_id.sf_api_token",
        readonly=False,
    )
    sf_replenishment_lookahead_days = fields.Integer(
        related="company_id.sf_replenishment_lookahead_days",
        readonly=False,
    )

    def action_sf_rotate_api_token(self):
        self.ensure_one()
        self.company_id.sf_api_token = self.env["res.company"]._sf_generate_token()
        return True
