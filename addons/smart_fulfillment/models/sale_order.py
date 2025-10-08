# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo import api, fields, models
from odoo.exceptions import UserError, ValidationError


class SaleOrder(models.Model):
    _inherit = "sale.order"

    sf_total_weight = fields.Float(
        string="Fulfillment Weight (kg)",
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
        digits=(16, 3),
    )
    sf_shipping_zone = fields.Selection(
        [
            ("domestic", "Domestic"),
            ("regional", "Regional"),
            ("international", "International"),
        ],
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
    )
    sf_carrier_rate_id = fields.Many2one(
        "sf.carrier.rate",
        string="Matched Rate Card",
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
    )
    sf_estimated_shipping = fields.Monetary(
        string="Est. Carrier Cost",
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
        currency_field="currency_id",
        help="Internal carrier cost from the rate card (not the amount charged to the customer).",
    )
    sf_product_cost = fields.Monetary(
        string="Product Cost",
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
        currency_field="currency_id",
    )
    sf_net_profit = fields.Monetary(
        string="Net Profit",
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
        currency_field="currency_id",
        help="Untaxed revenue minus product cost minus estimated carrier cost.",
    )
    sf_margin_percent = fields.Float(
        string="Net Margin %",
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
        index=True,
        digits=(16, 2),
    )
    sf_margin_state = fields.Selection(
        [
            ("ok", "Healthy"),
            ("warn", "Thin margin"),
            ("block", "Below threshold"),
        ],
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
        index=True,
    )
    sf_margin_json = fields.Json(
        compute="_compute_sf_margin",
        compute_sudo=True,
        store=True,
        help="Serialized payload consumed by the OWL margin widget.",
    )
    sf_margin_approved = fields.Boolean(
        string="Low-Margin Approved",
        copy=False,
        tracking=True,
    )
    sf_margin_approval_reason = fields.Text(copy=False)
    sf_latest_shipment_status = fields.Selection(
        related="picking_ids.sf_shipment_status",
        string="Latest Shipment Status",
    )

    def _sf_shipping_zone(self):
        self.ensure_one()
        partner = self.partner_shipping_id or self.partner_id
        country = partner.country_id
        company_country = self.company_id.country_id
        if not country or not company_country or country == company_country:
            return "domestic"
        company_continent = company_country.code and company_country.code[:1]
        # Simple, deterministic demo mapping: US/CA/MX = regional for a US/MX company.
        north_america = {"US", "CA", "MX"}
        if (
            company_country.code in north_america
            and country.code in north_america
            and country != company_country
        ):
            return "regional"
        if country.code and company_country.code and country.code[:1] == company_continent:
            return "regional"
        return "international"

    def _sf_line_is_delivery(self, line):
        return bool(getattr(line, "is_delivery", False))

    @api.depends(
        "order_line.product_id",
        "order_line.product_uom_qty",
        "order_line.price_subtotal",
        "order_line.product_id.weight",
        "order_line.product_id.standard_price",
        "partner_shipping_id",
        "partner_shipping_id.country_id",
        "partner_id.country_id",
        "company_id",
        "company_id.sf_min_margin_percent",
        "company_id.sf_warn_margin_percent",
        "amount_untaxed",
        "currency_id",
    )
    def _compute_sf_margin(self):
        Rate = self.env["sf.carrier.rate"]
        for order in self:
            weight = 0.0
            product_cost = 0.0
            for line in order.order_line:
                if not line.product_id or line.display_type:
                    continue
                qty = line.product_uom_qty
                if not order._sf_line_is_delivery(line):
                    weight += (line.product_id.weight or 0.0) * qty
                    product_cost += (line.product_id.standard_price or 0.0) * qty
            zone = order._sf_shipping_zone() if order.partner_id else "domestic"
            rate, shipping = Rate.estimate_cost(
                weight=weight or 0.01,
                zone=zone,
                company=order.company_id,
            )
            revenue = order.amount_untaxed
            net = revenue - product_cost - shipping
            margin = (net / revenue * 100.0) if revenue else 0.0
            min_m = order.company_id.sf_min_margin_percent or 0.0
            warn_m = order.company_id.sf_warn_margin_percent or min_m
            if revenue and margin < min_m:
                state = "block"
            elif revenue and margin < warn_m:
                state = "warn"
            else:
                state = "ok"
            order.sf_total_weight = weight
            order.sf_shipping_zone = zone
            order.sf_carrier_rate_id = rate.id if rate else False
            order.sf_estimated_shipping = shipping
            order.sf_product_cost = product_cost
            order.sf_net_profit = net
            order.sf_margin_percent = margin
            order.sf_margin_state = state
            order.sf_margin_json = {
                "weight": weight,
                "zone": zone,
                "carrier": rate.display_name if rate else False,
                "shipping": shipping,
                "product_cost": product_cost,
                "revenue": revenue,
                "profit": net,
                "margin": margin,
                "state": state,
                "min_margin": min_m,
                "currency": order.currency_id.name,
                "approved": bool(order.sf_margin_approved),
            }

    @api.constrains("sf_margin_approved")
    def _check_sf_margin_approval_rights(self):
        if self.env.su:
            return
        if self.env.user.has_group("smart_fulfillment.group_sf_manager"):
            return
        for order in self:
            if order.sf_margin_approved:
                raise ValidationError(
                    self.env._(
                        "Only Fulfillment Managers can approve a low-margin quote."
                    )
                )

    def action_confirm(self):
        for order in self:
            if order.sf_margin_state == "block" and not order.sf_margin_approved:
                raise UserError(
                    self.env._(
                        "Cannot confirm %(name)s: net margin %(margin).1f%% is below "
                        "the %(min).1f%% threshold. A Fulfillment Manager must approve "
                        "the low-margin quote first."
                    )
                    % {
                        "name": order.name,
                        "margin": order.sf_margin_percent,
                        "min": order.company_id.sf_min_margin_percent,
                    }
                )
        return super().action_confirm()

    def action_open_sf_margin_approval(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Approve Low Margin"),
            "res_model": "sf.margin.approval.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {"default_order_id": self.id},
        }
