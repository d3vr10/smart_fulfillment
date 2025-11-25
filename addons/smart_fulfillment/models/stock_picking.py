# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

import logging

from odoo import SUPERUSER_ID, api, fields, models

_logger = logging.getLogger(__name__)

SF_STATUS = [
    ("pending", "Pending pickup"),
    ("in_transit", "In transit"),
    ("out_for_delivery", "Out for delivery"),
    ("delivered", "Delivered"),
    ("exception", "Exception"),
]


class StockPicking(models.Model):
    _inherit = "stock.picking"

    sf_shipment_status = fields.Selection(
        SF_STATUS,
        string="3PL Status",
        default="pending",
        index=True,
        tracking=True,
        copy=False,
    )
    sf_last_status_at = fields.Datetime(
        string="Last 3PL Update",
        index=True,
        copy=False,
    )
    sf_tracking_url = fields.Char(compute="_compute_sf_tracking_url")
    sf_qr_payload = fields.Char(
        compute="_compute_sf_qr_payload",
        help="Value encoded in the delivery-slip QR code.",
    )

    def init(self):
        super().init()
        self.env.cr.execute(
            """
            CREATE INDEX IF NOT EXISTS stock_picking_sf_kpi_idx
            ON stock_picking (company_id, state, sf_shipment_status, scheduled_date)
            """
        )

    @api.depends("carrier_tracking_ref", "carrier_id", "carrier_id.tracking_url")
    def _compute_sf_tracking_url(self):
        for picking in self:
            ref = picking.carrier_tracking_ref
            if picking.carrier_id and ref and picking.carrier_id.tracking_url:
                picking.sf_tracking_url = picking.carrier_id.tracking_url % ref
            elif ref:
                picking.sf_tracking_url = "https://t.17track.net/en#nums=%s" % ref
            else:
                picking.sf_tracking_url = False

    @api.depends("name", "carrier_tracking_ref", "sf_shipment_status", "sale_id")
    def _compute_sf_qr_payload(self):
        for picking in self:
            picking.sf_qr_payload = "|".join(
                filter(
                    None,
                    [
                        picking.name or "",
                        picking.sale_id.name or "",
                        picking.carrier_tracking_ref or "",
                        picking.sf_shipment_status or "",
                    ],
                )
            )

    def button_validate(self):
        res = super().button_validate()
        done_outgoing = self.filtered(
            lambda p: p.state == "done" and p.picking_type_code == "outgoing"
        )
        if done_outgoing:
            done_outgoing._sf_queue_outbound_webhook()
        return res

    def _sf_queue_outbound_webhook(self):
        Log = self.env["sf.log"]
        for picking in self:
            payload = picking._sf_webhook_payload()
            Log._queue_outbound(picking, payload)
            if picking.sale_id:
                picking.sale_id.message_post(
                    body=self.env._(
                        "Delivery %(picking)s validated. 3PL webhook queued."
                    )
                    % {"picking": picking.name},
                    message_type="notification",
                    subtype_xmlid="mail.mt_note",
                )

    def _sf_webhook_payload(self):
        self.ensure_one()
        return {
            "event": "picking.validated",
            "picking_id": self.id,
            "picking_name": self.name,
            "sale_order": self.sale_id.name if self.sale_id else False,
            "partner": self.partner_id.display_name,
            "state": self.state,
            "shipment_status": self.sf_shipment_status,
            "tracking_ref": self.carrier_tracking_ref or False,
            "scheduled_date": fields.Datetime.to_string(self.scheduled_date),
            "company": self.company_id.name,
        }

    def action_sf_simulate_3pl(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Simulate 3PL update"),
            "res_model": "sf.simulate.3pl.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {
                "default_picking_id": self.id,
                "default_tracking_ref": self.carrier_tracking_ref
                or "1Z-DEMO-%s" % (self.id,),
                "default_status": self.sf_shipment_status or "in_transit",
            },
        }

    def _sf_apply_tracking_update(self, tracking_ref, status, note=None):
        """Apply an inbound 3PL payload. Called from the public controller via sudo."""
        self.ensure_one()
        vals = {
            "sf_shipment_status": status or self.sf_shipment_status,
            "sf_last_status_at": fields.Datetime.now(),
        }
        if tracking_ref:
            vals["carrier_tracking_ref"] = tracking_ref
        self.write(vals)
        body = self.env._(
            "3PL tracking update: status=%(status)s, tracking=%(ref)s%(note)s"
        ) % {
            "status": status or "-",
            "ref": tracking_ref or "-",
            "note": (" — %s" % note) if note else "",
        }
        poster = self.with_user(SUPERUSER_ID).sudo()
        poster.message_post(
            body=body,
            message_type="comment",
            subtype_xmlid="mail.mt_note",
        )
        if poster.sale_id:
            poster.sale_id.message_post(
                body=body,
                message_type="comment",
                subtype_xmlid="mail.mt_note",
            )
        return True

    @api.model
    def get_fulfillment_kpis(self):
        """Warehouse header KPIs. Uses read_group + one parameterized SQL query."""
        company = self.env.company
        outgoing_domain = [
            ("company_id", "=", company.id),
            ("picking_type_code", "=", "outgoing"),
            ("state", "not in", ("cancel",)),
        ]
        by_state = self.read_group(
            outgoing_domain,
            ["__count"],
            ["state"],
        )
        by_status = self.read_group(
            outgoing_domain + [("state", "!=", "done")],
            ["__count"],
            ["sf_shipment_status"],
        )
        # Delayed outbound: scheduled_date in the past, not done. Parameterized.
        self.env.cr.execute(
            """
            SELECT COUNT(*) AS delayed
            FROM stock_picking sp
            JOIN stock_picking_type spt ON spt.id = sp.picking_type_id
            WHERE sp.company_id = %s
              AND spt.code = 'outgoing'
              AND sp.state NOT IN ('done', 'cancel')
              AND sp.scheduled_date IS NOT NULL
              AND sp.scheduled_date < (NOW() AT TIME ZONE 'UTC')
            """,
            (company.id,),
        )
        delayed = self.env.cr.fetchone()[0] or 0
        by_margin = self.env["sale.order"].read_group(
            [
                ("company_id", "=", company.id),
                ("state", "in", ("draft", "sent", "sale")),
            ],
            ["__count", "sf_net_profit:sum"],
            ["sf_margin_state"],
        )
        def _count(row, groupby_field):
            return row.get("__count") or row.get("%s_count" % groupby_field) or 0

        return {
            "pickings_by_state": {
                row["state"]: _count(row, "state")
                for row in by_state
                if row.get("state")
            },
            "open_by_3pl_status": {
                row["sf_shipment_status"]: _count(row, "sf_shipment_status")
                for row in by_status
                if row.get("sf_shipment_status")
            },
            "delayed_outgoing": delayed,
            "quotes_by_margin": {
                row["sf_margin_state"]: {
                    "count": _count(row, "sf_margin_state"),
                    "profit": row.get("sf_net_profit", 0.0)
                    or row.get("sf_net_profit_sum", 0.0)
                    or 0.0,
                }
                for row in by_margin
                if row.get("sf_margin_state")
            },
        }
