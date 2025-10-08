# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

import logging

from odoo import api, fields, models

_logger = logging.getLogger(__name__)


class StockWarehouseOrderpoint(models.Model):
    _inherit = "stock.warehouse.orderpoint"

    def _sf_vendor_and_delay(self):
        self.ensure_one()
        seller = self.product_id.seller_ids[:1]
        if not seller:
            return self.env["res.partner"], 0
        return seller.partner_id, seller.delay or 0

    @api.model
    def _cron_generate_replenishment_pos(self):
        """Draft POs for orderpoints that will breach min qty within vendor lead time."""
        orderpoints = self.search([("active", "=", True), ("product_min_qty", ">", 0)])
        created = self.env["purchase.order"]
        grouped = {}
        for op in orderpoints:
            vendor, delay = op._sf_vendor_and_delay()
            if not vendor:
                continue
            lookahead = op.company_id.sf_replenishment_lookahead_days or 0
            product = op.product_id.with_context(
                warehouse=op.warehouse_id.id,
                to_date=fields.Date.add(
                    fields.Date.context_today(op), days=delay + lookahead
                ),
            )
            forecast = product.virtual_available
            if forecast >= op.product_min_qty:
                continue
            qty = max(op.product_max_qty, op.product_min_qty) - forecast
            if qty <= 0:
                qty = op.product_min_qty
            key = (vendor.id, op.company_id.id, op.warehouse_id.id)
            grouped.setdefault(key, []).append((op, qty, vendor))

        for (_vendor_id, _company_id, _wh_id), lines in grouped.items():
            op0, _qty0, vendor = lines[0]
            po = self._sf_find_draft_po(vendor, op0.company_id, op0.warehouse_id)
            if not po:
                picking_type = op0.warehouse_id.in_type_id
                po = self.env["purchase.order"].create(
                    {
                        "partner_id": vendor.id,
                        "company_id": op0.company_id.id,
                        "origin": "Smart Fulfillment replenishment",
                        "picking_type_id": picking_type.id if picking_type else False,
                    }
                )
                created |= po
            existing_products = po.order_line.mapped("product_id")
            for op, qty, _vendor in lines:
                if op.product_id in existing_products:
                    continue
                self.env["purchase.order.line"].create(
                    {
                        "order_id": po.id,
                        "product_id": op.product_id.id,
                        "product_qty": qty,
                        "name": op.product_id.display_name,
                        "product_uom": op.product_id.uom_po_id.id
                        or op.product_id.uom_id.id,
                        "price_unit": op.product_id.standard_price,
                        "date_planned": fields.Datetime.now(),
                    }
                )
            po.message_post(
                body=self.env._(
                    "Drafted by Smart Fulfillment replenishment cron "
                    "(lead-time + lookahead)."
                ),
                message_type="notification",
            )
        if created:
            _logger.info(
                "smart_fulfillment: created %s draft purchase orders: %s",
                len(created),
                created.mapped("name"),
            )
        return True

    @api.model
    def _sf_find_draft_po(self, vendor, company, warehouse):
        domain = [
            ("partner_id", "=", vendor.id),
            ("company_id", "=", company.id),
            ("state", "=", "draft"),
            ("origin", "=", "Smart Fulfillment replenishment"),
        ]
        if warehouse.in_type_id:
            domain.append(("picking_type_id", "=", warehouse.in_type_id.id))
        return self.env["purchase.order"].search(domain, limit=1)
