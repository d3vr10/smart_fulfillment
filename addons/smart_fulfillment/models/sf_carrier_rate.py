# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo import api, fields, models
from odoo.exceptions import ValidationError


class SfCarrierRate(models.Model):
    """Configurable rate card used to estimate outbound carrier cost.

    Real UPS/FedEx connectors are intentionally out of scope so the
    module stays demoable without third-party credentials.
    """

    _name = "sf.carrier.rate"
    _description = "Smart Fulfillment Carrier Rate"
    _order = "sequence, weight_from, id"
    _check_company_auto = True

    name = fields.Char(required=True)
    sequence = fields.Integer(default=10)
    active = fields.Boolean(default=True)
    company_id = fields.Many2one(
        "res.company",
        required=True,
        default=lambda self: self.env.company,
        index=True,
    )
    currency_id = fields.Many2one(related="company_id.currency_id")
    carrier_code = fields.Selection(
        [
            ("ground", "Ground"),
            ("express", "Express"),
            ("freight", "Freight"),
        ],
        required=True,
        default="ground",
        index=True,
    )
    zone = fields.Selection(
        [
            ("domestic", "Domestic"),
            ("regional", "Regional"),
            ("international", "International"),
        ],
        required=True,
        default="domestic",
        index=True,
    )
    weight_from = fields.Float(string="Weight From (kg)", required=True, default=0.0)
    weight_to = fields.Float(
        string="Weight To (kg)",
        required=True,
        default=9999.0,
        help="Inclusive upper bound for the parcel weight.",
    )
    price = fields.Monetary(required=True, currency_field="currency_id")

    _sql_constraints = [
        (
            "weight_positive",
            "CHECK (weight_from >= 0 AND weight_to > 0)",
            "Weight bounds must be positive.",
        ),
    ]

    @api.constrains("weight_from", "weight_to")
    def _check_weight_bounds(self):
        for rate in self:
            if rate.weight_to <= rate.weight_from:
                raise ValidationError(
                    self.env._("Weight To must be greater than Weight From.")
                )

    @api.model
    def estimate_cost(self, weight, zone, company=None, carrier_code=None):
        """Return (rate_record, price) for the given parcel. Empty recordset if none."""
        company = company or self.env.company
        domain = [
            ("company_id", "=", company.id),
            ("zone", "=", zone),
            ("weight_from", "<=", weight),
            ("weight_to", ">=", weight),
        ]
        if carrier_code:
            domain.append(("carrier_code", "=", carrier_code))
        rate = self.search(domain, order="sequence, price, id", limit=1)
        if not rate and carrier_code:
            rate = self.search(
                [
                    ("company_id", "=", company.id),
                    ("zone", "=", zone),
                    ("weight_from", "<=", weight),
                    ("weight_to", ">=", weight),
                ],
                order="sequence, price, id",
                limit=1,
            )
        return rate, rate.price if rate else 0.0
