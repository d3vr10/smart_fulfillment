# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

import json
import logging

from odoo import api, fields, models

_logger = logging.getLogger(__name__)

try:
    import requests
except ImportError:  # pragma: no cover - stdlib fallback never used in Odoo image
    requests = None


class SfLog(models.Model):
    _name = "sf.log"
    _description = "Smart Fulfillment Integration Log"
    _order = "id desc"
    _check_company_auto = True

    name = fields.Char(compute="_compute_name", store=True)
    direction = fields.Selection(
        [("outbound", "Outbound"), ("inbound", "Inbound")],
        required=True,
        index=True,
    )
    state = fields.Selection(
        [
            ("pending", "Pending"),
            ("done", "Done"),
            ("failed", "Failed"),
            ("skipped", "Skipped"),
        ],
        default="pending",
        required=True,
        index=True,
    )
    company_id = fields.Many2one(
        "res.company",
        required=True,
        default=lambda self: self.env.company,
        index=True,
    )
    picking_id = fields.Many2one("stock.picking", index=True, ondelete="set null")
    sale_order_id = fields.Many2one("sale.order", index=True, ondelete="set null")
    url = fields.Char()
    http_status = fields.Integer()
    attempt_count = fields.Integer(default=0)
    attempt_history = fields.Json(
        default=list,
        help="Append-only list of real dispatch/receive events. Never synthesized.",
    )
    payload = fields.Text()
    response_body = fields.Text()
    error_message = fields.Text()

    MAX_ATTEMPTS = 5

    @api.depends("direction", "picking_id")
    def _compute_name(self):
        for rec in self:
            target = rec.picking_id.name or rec.sale_order_id.name or "#"
            rec.name = "%s %s" % (rec.direction or "log", target)

    def _history_plus(self, event):
        """Return attempt_history with one factual event appended."""
        self.ensure_one()
        history = list(self.attempt_history or [])
        event = dict(event)
        event.setdefault("n", (self.attempt_count or 0) + 1)
        event.setdefault("at", fields.Datetime.to_string(fields.Datetime.now()))
        history.append(event)
        return history

    def _queue_outbound(self, picking, payload):
        company = picking.company_id
        url = company.sf_webhook_url
        state = "pending" if url else "skipped"
        return self.sudo().create(
            {
                "direction": "outbound",
                "state": state,
                "company_id": company.id,
                "picking_id": picking.id,
                "sale_order_id": picking.sale_id.id if picking.sale_id else False,
                "url": url,
                "payload": json.dumps(payload, default=str),
            }
        )

    @api.model
    def _cron_retry_outbound(self, batch_size=20):
        """Process pending outbound webhooks outside the user transaction."""
        pending = self.search(
            [("direction", "=", "outbound"), ("state", "=", "pending")],
            limit=batch_size,
            order="id",
        )
        for log in pending:
            log.action_dispatch_outbound()
        return True

    def action_dispatch_outbound(self):
        self.ensure_one()
        if self.direction != "outbound":
            return False
        if not self.url:
            self.state = "skipped"
            return False
        if not requests:
            attempts = self.attempt_count + 1
            err = "Python requests library is not available."
            self.write(
                {
                    "state": "failed",
                    "error_message": err,
                    "attempt_count": attempts,
                    "attempt_history": self._history_plus(
                        {"n": attempts, "ok": False, "error": err}
                    ),
                }
            )
            return False
        timeout = self.company_id.sf_webhook_timeout or 5
        headers = {"Content-Type": "application/json", "User-Agent": "smart_fulfillment/20.0"}
        try:
            response = requests.post(
                self.url,
                data=self.payload or "{}",
                headers=headers,
                timeout=timeout,
            )
            attempts = self.attempt_count + 1
            ok = 200 <= response.status_code < 300
            err = False if ok else "HTTP %s" % response.status_code
            if ok:
                next_state = "done"
            else:
                next_state = "failed" if attempts >= self.MAX_ATTEMPTS else "pending"
            self.write(
                {
                    "attempt_count": attempts,
                    "http_status": response.status_code,
                    "response_body": (response.text or "")[:4000],
                    "state": next_state,
                    "error_message": err,
                    "attempt_history": self._history_plus(
                        {
                            "n": attempts,
                            "ok": ok,
                            "http_status": response.status_code,
                            "error": err or None,
                        }
                    ),
                }
            )
        except Exception as exc:  # noqa: BLE001 — must never raise into the cron
            _logger.warning("Webhook dispatch failed for %s: %s", self.id, exc)
            attempts = self.attempt_count + 1
            err = str(exc)[:2000]
            self.write(
                {
                    "attempt_count": attempts,
                    "state": "failed" if attempts >= self.MAX_ATTEMPTS else "pending",
                    "error_message": err,
                    "attempt_history": self._history_plus(
                        {"n": attempts, "ok": False, "error": err}
                    ),
                }
            )
        return True
