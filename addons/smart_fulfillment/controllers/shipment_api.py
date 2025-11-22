# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

import hmac
import json
import logging

from odoo import SUPERUSER_ID, fields, http
from odoo.http import request

_logger = logging.getLogger(__name__)

ALLOWED_STATUS = {
    "pending",
    "in_transit",
    "out_for_delivery",
    "delivered",
    "exception",
}


class ShipmentStatusController(http.Controller):
    def _extract_token(self):
        hdr = request.httprequest.headers
        token = hdr.get("X-Api-Key") or hdr.get("x-api-key")
        if token:
            return token.strip()
        auth = hdr.get("Authorization") or ""
        if auth.lower().startswith("bearer "):
            return auth.split(" ", 1)[1].strip()
        return ""

    def _authenticate_company(self, token):
        if not token:
            return request.env["res.company"]
        companies = request.env["res.company"].sudo().search([("sf_api_token", "!=", False)])
        for company in companies:
            if company.sf_api_token and hmac.compare_digest(company.sf_api_token, token):
                return company
        return request.env["res.company"]

    def _json_response(self, payload, status=200):
        return request.make_json_response(payload, status=status)

    def _log_inbound(self, company, picking, sale, http_status, raw, error):
        if not company:
            return
        try:
            ok = http_status < 400
            request.env["sf.log"].sudo().create(
                {
                    "direction": "inbound",
                    "state": "done" if ok else "failed",
                    "company_id": company.id,
                    "picking_id": picking.id if picking else False,
                    "sale_order_id": sale.id if sale else False,
                    "url": "/api/v1/shipment/status",
                    "http_status": http_status,
                    "attempt_count": 1,
                    "attempt_history": [
                        {
                            "n": 1,
                            "at": fields.Datetime.to_string(fields.Datetime.now()),
                            "ok": ok,
                            "http_status": http_status,
                            "error": error or None,
                        }
                    ],
                    "payload": (raw or "")[:8000],
                    "error_message": error or False,
                }
            )
        except Exception as exc:  # noqa: BLE001
            _logger.exception("Failed to persist inbound sf.log: %s", exc)

    @http.route(
        "/api/v1/shipment/health",
        type="http",
        auth="none",
        methods=["GET"],
        csrf=False,
        save_session=False,
    )
    def health(self, **_kwargs):
        return self._json_response({"ok": True, "service": "smart_fulfillment"})

    @http.route(
        "/api/v1/shipment/status",
        type="http",
        auth="none",
        methods=["POST"],
        csrf=False,
        save_session=False,
        readonly=False,
    )
    def shipment_status(self, **_kwargs):
        raw = request.httprequest.get_data(as_text=True) or "{}"
        token = self._extract_token()
        company = self._authenticate_company(token)
        picking = request.env["stock.picking"]
        sale = request.env["sale.order"]

        if not company:
            return self._json_response(
                {"ok": False, "error": "invalid_or_missing_api_token"}, status=401
            )

        request.update_env(user=SUPERUSER_ID)

        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            self._log_inbound(company, picking, sale, 400, raw, "invalid_json")
            return self._json_response({"ok": False, "error": "invalid_json"}, status=400)

        picking_name = data.get("picking_name") or data.get("picking")
        picking_id = data.get("picking_id")
        status = data.get("status")
        tracking_ref = data.get("tracking_ref") or data.get("tracking")
        note = data.get("note")

        if status and status not in ALLOWED_STATUS:
            self._log_inbound(company, picking, sale, 400, raw, "invalid_status")
            return self._json_response(
                {"ok": False, "error": "invalid_status", "allowed": sorted(ALLOWED_STATUS)},
                status=400,
            )

        domain = [("company_id", "=", company.id)]
        if picking_id:
            domain.append(("id", "=", int(picking_id)))
        elif picking_name:
            domain.append(("name", "=", picking_name))
        else:
            self._log_inbound(company, picking, sale, 400, raw, "picking_name_or_id_required")
            return self._json_response(
                {"ok": False, "error": "picking_name_or_id_required"}, status=400
            )

        picking = request.env["stock.picking"].search(domain, limit=1)
        if not picking:
            self._log_inbound(company, picking, sale, 404, raw, "picking_not_found")
            return self._json_response({"ok": False, "error": "picking_not_found"}, status=404)

        picking._sf_apply_tracking_update(tracking_ref, status, note)
        sale = picking.sale_id
        self._log_inbound(company, picking, sale, 200, raw, False)
        return self._json_response(
            {
                "ok": True,
                "picking": picking.name,
                "status": picking.sf_shipment_status,
                "tracking_ref": picking.carrier_tracking_ref or False,
            }
        )
