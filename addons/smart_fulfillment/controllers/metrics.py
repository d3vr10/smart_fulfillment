# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

import logging
import time

from odoo import http
from odoo.http import request

_logger = logging.getLogger(__name__)


def _esc(value):
    return str(value).replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ")


def _line(name, value, labels=None):
    if labels:
        joined = ",".join('%s="%s"' % (k, _esc(v)) for k, v in labels.items())
        return '%s{%s} %s' % (name, joined, value)
    return "%s %s" % (name, value)


class SfMetricsController(http.Controller):
    """Prometheus text exposition for Odoo + Smart Fulfillment behaviour."""

    @http.route(
        "/metrics",
        type="http",
        auth="none",
        csrf=False,
        methods=["GET"],
        save_session=False,
    )
    def metrics(self, **_kwargs):
        started = time.monotonic()
        env = request.env
        cr = env.cr
        lines = [
            "# HELP odoo_up 1 if the Odoo registry answered this scrape",
            "# TYPE odoo_up gauge",
            "odoo_up 1",
        ]

        self._users(cr, lines)
        self._cron(cr, lines)
        self._mail(cr, lines)
        self._sf_log(env, cr, lines)
        self._pickings(cr, lines)
        self._sales(env, cr, lines)
        self._db_size(cr, lines)

        scrape = time.monotonic() - started
        lines += [
            "# HELP odoo_metrics_scrape_seconds Time to assemble this scrape",
            "# TYPE odoo_metrics_scrape_seconds gauge",
            _line("odoo_metrics_scrape_seconds", "%.6f" % scrape),
        ]
        body = "\n".join(lines) + "\n"
        return request.make_response(
            body,
            headers=[
                ("Content-Type", "text/plain; version=0.0.4; charset=utf-8"),
                ("Cache-Control", "no-store"),
            ],
        )

    def _safe_sql(self, cr, sql, params=None):
        try:
            cr.execute(sql, params or ())
            return cr.fetchall()
        except Exception:
            _logger.exception("smart_fulfillment /metrics query failed")
            cr.rollback()
            return None

    def _users(self, cr, lines):
        rows = self._safe_sql(
            cr,
            """
            SELECT COUNT(*) FILTER (WHERE share = false AND active),
                   COUNT(*) FILTER (WHERE share = true AND active)
              FROM res_users
            """,
        )
        if not rows:
            return
        internal, portal = rows[0]
        lines += [
            "# HELP odoo_users_active Active users by kind",
            "# TYPE odoo_users_active gauge",
            _line("odoo_users_active", internal or 0, {"kind": "internal"}),
            _line("odoo_users_active", portal or 0, {"kind": "portal"}),
        ]

    def _cron(self, cr, lines):
        rows = self._safe_sql(
            cr,
            """
            SELECT COUNT(*) FILTER (WHERE active),
                   COUNT(*) FILTER (
                     WHERE active
                       AND nextcall IS NOT NULL
                       AND nextcall < (NOW() AT TIME ZONE 'UTC') - INTERVAL '10 minutes'
                   )
              FROM ir_cron
            """,
        )
        if not rows:
            return
        cron_active, cron_overdue = rows[0]
        lines += [
            "# HELP odoo_cron_jobs ir.cron rows",
            "# TYPE odoo_cron_jobs gauge",
            _line("odoo_cron_jobs", cron_active or 0, {"state": "active"}),
            _line("odoo_cron_jobs", cron_overdue or 0, {"state": "overdue"}),
        ]

    def _mail(self, cr, lines):
        rows = self._safe_sql(
            cr,
            """
            SELECT COALESCE(state, 'unknown'), COUNT(*)
              FROM mail_mail
             GROUP BY 1
            """,
        )
        if rows is None:
            return
        lines += [
            "# HELP odoo_mail_mail Outgoing mail queue by state",
            "# TYPE odoo_mail_mail gauge",
        ]
        if not rows:
            lines.append(_line("odoo_mail_mail", 0, {"state": "none"}))
            return
        for state, count in rows:
            lines.append(_line("odoo_mail_mail", count, {"state": state}))

    def _sf_log(self, env, cr, lines):
        if not env.registry.get("sf.log"):
            return
        rows = self._safe_sql(
            cr,
            """
            SELECT COALESCE(direction, 'unknown'),
                   COALESCE(state, 'unknown'),
                   COUNT(*)
              FROM sf_log
             GROUP BY 1, 2
            """,
        )
        if rows is None:
            return
        lines += [
            "# HELP odoo_sf_log Smart Fulfillment integration log rows",
            "# TYPE odoo_sf_log gauge",
        ]
        if not rows:
            lines.append(
                _line("odoo_sf_log", 0, {"direction": "none", "state": "none"})
            )
            return
        for direction, state, count in rows:
            lines.append(
                _line(
                    "odoo_sf_log",
                    count,
                    {"direction": direction, "state": state},
                )
            )

    def _pickings(self, cr, lines):
        pick_rows = self._safe_sql(
            cr,
            """
            SELECT spt.code, sp.state, COUNT(*)
              FROM stock_picking sp
              JOIN stock_picking_type spt ON spt.id = sp.picking_type_id
             WHERE spt.code = 'outgoing'
               AND sp.state NOT IN ('cancel')
             GROUP BY 1, 2
            """,
        )
        if pick_rows is None:
            return
        lines += [
            "# HELP odoo_stock_picking_outgoing Outgoing transfers by Odoo state",
            "# TYPE odoo_stock_picking_outgoing gauge",
        ]
        if not pick_rows:
            lines.append(_line("odoo_stock_picking_outgoing", 0, {"state": "none"}))
        else:
            for _code, state, count in pick_rows:
                lines.append(
                    _line("odoo_stock_picking_outgoing", count, {"state": state})
                )

        delayed_rows = self._safe_sql(
            cr,
            """
            SELECT COUNT(*)
              FROM stock_picking sp
              JOIN stock_picking_type spt ON spt.id = sp.picking_type_id
             WHERE spt.code = 'outgoing'
               AND sp.state NOT IN ('done', 'cancel')
               AND sp.scheduled_date IS NOT NULL
               AND sp.scheduled_date < (NOW() AT TIME ZONE 'UTC')
            """,
        )
        if not delayed_rows:
            return
        delayed = delayed_rows[0][0] or 0
        lines += [
            "# HELP odoo_stock_picking_delayed Outgoing transfers past scheduled_date",
            "# TYPE odoo_stock_picking_delayed gauge",
            _line("odoo_stock_picking_delayed", delayed),
        ]

    def _sales(self, env, cr, lines):
        if not env.registry.get("sale.order"):
            return
        if "sf_margin_state" not in env["sale.order"]._fields:
            return
        rows = self._safe_sql(
            cr,
            """
            SELECT COALESCE(sf_margin_state, 'unknown'),
                   COALESCE(state, 'unknown'),
                   COUNT(*)
              FROM sale_order
             WHERE state IN ('draft', 'sent', 'sale')
             GROUP BY 1, 2
            """,
        )
        if not rows:
            return
        lines += [
            "# HELP odoo_sale_order Quotations and sales by margin band",
            "# TYPE odoo_sale_order gauge",
        ]
        for margin, state, count in rows:
            lines.append(
                _line(
                    "odoo_sale_order",
                    count,
                    {"margin_state": margin, "state": state},
                )
            )

    def _db_size(self, cr, lines):
        rows = self._safe_sql(cr, "SELECT pg_database_size(current_database())")
        if not rows:
            return
        lines += [
            "# HELP odoo_db_size_bytes PostgreSQL size of the current database",
            "# TYPE odoo_db_size_bytes gauge",
            _line("odoo_db_size_bytes", rows[0][0] or 0),
        ]
