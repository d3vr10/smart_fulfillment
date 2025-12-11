#!/usr/bin/env python3
"""Push Harbor workflow demo into a running Odoo via XML-RPC. Idempotent."""

from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from odoo_rpc import connect  # noqa: E402

PREFIX = "HARBOR-SEED"


def one(kw, model, domain, vals):
    found = kw(model, "search", domain, limit=1)
    if found:
        return found[0]
    return kw(model, "create", vals)


def main():
    kw = connect()
    company = kw("res.company", "search", [], limit=1)[0]
    current = kw(
        "res.company",
        "read",
        [company],
        ["sf_min_margin_percent", "sf_warn_margin_percent", "sf_api_token", "country_id"],
    )[0]
    us = kw("res.country", "search", [["code", "=", "US"]], limit=1)[0]
    mx = kw("res.country", "search", [["code", "=", "MX"]], limit=1)[0]
    kw(
        "res.company",
        "write",
        [company],
        {
            "sf_min_margin_percent": current.get("sf_min_margin_percent") or 12.0,
            "sf_warn_margin_percent": current.get("sf_warn_margin_percent") or 20.0,
            "sf_api_token": current.get("sf_api_token") or "SF-DEMO-TOKEN-0001",
            "country_id": (current.get("country_id") or [False])[0] or us,
        },
    )

    partner_us = one(
        kw,
        "res.partner",
        [["name", "=", "Harbor Retail LLC"]],
        {
            "name": "Harbor Retail LLC",
            "company_type": "company",
            "customer_rank": 1,
            "country_id": us,
            "email": "orders@harbor-retail.example",
            "street": "120 Harbor Blvd",
            "city": "San Diego",
            "zip": "92101",
        },
    )
    partner_mx = one(
        kw,
        "res.partner",
        [["name", "=", "Comercial del Pacífico SA"]],
        {
            "name": "Comercial del Pacífico SA",
            "company_type": "company",
            "customer_rank": 1,
            "country_id": mx,
            "email": "compras@cdpacifico.example",
            "city": "Tijuana",
        },
    )
    vendor = one(
        kw,
        "res.partner",
        [["name", "=", "Pacific Supply Co"]],
        {
            "name": "Pacific Supply Co",
            "company_type": "company",
            "supplier_rank": 1,
            "country_id": us,
            "email": "purchasing@pacific-supply.example",
        },
    )

    def product(code, name, list_price, cost, weight):
        pid = kw("product.product", "search", [["default_code", "=", code]], limit=1)
        if pid:
            return pid[0]
        return kw(
            "product.product",
            "create",
            {
                "name": name,
                "default_code": code,
                "is_storable": True,
                "list_price": list_price,
                "standard_price": cost,
                "weight": weight,
                "sale_ok": True,
                "purchase_ok": True,
                "seller_ids": [(0, 0, {"partner_id": vendor, "delay": 3, "min_qty": 1})],
            },
        )

    desk = product("SF-DESK-01", "Executive Desk Kit", 100.0, 88.0, 28.0)
    arm = product("SF-ARM-02", "Dual Monitor Arm", 240.0, 70.0, 3.2)
    tape = product("SF-TAPE-09", "Industrial Packing Tape (case)", 18.0, 6.5, 4.0)
    lamp = product("SF-LAMP-04", "Task Lamp", 55.0, 18.0, 1.4)
    crate = product("SF-CRATE-11", "Export Crate (empty)", 420.0, 310.0, 42.0)

    if not kw("sf.carrier.rate", "search", [["company_id", "=", company]], limit=1):
        for vals in (
            {
                "name": "Ground US 0-5kg",
                "carrier_code": "ground",
                "zone": "domestic",
                "weight_from": 0,
                "weight_to": 5,
                "price": 8.50,
                "company_id": company,
            },
            {
                "name": "Ground US 5-30kg",
                "carrier_code": "ground",
                "zone": "domestic",
                "weight_from": 5,
                "weight_to": 30,
                "price": 22.00,
                "company_id": company,
            },
            {
                "name": "Ground US 30-100kg",
                "carrier_code": "ground",
                "zone": "domestic",
                "weight_from": 30,
                "weight_to": 100,
                "price": 48.00,
                "company_id": company,
            },
            {
                "name": "Regional MX 0-30kg",
                "carrier_code": "express",
                "zone": "regional",
                "weight_from": 0,
                "weight_to": 30,
                "price": 35.00,
                "company_id": company,
            },
        ):
            kw("sf.carrier.rate", "create", vals)

    warehouses = kw("stock.warehouse", "search", [["company_id", "=", company]], limit=1)
    loc = kw("stock.warehouse", "read", warehouses, ["lot_stock_id"])[0]["lot_stock_id"][0]
    for prod in (desk, arm, tape, lamp, crate):
        quants = kw(
            "stock.quant",
            "search_read",
            [["product_id", "=", prod], ["location_id", "=", loc]],
            fields=["quantity"],
            limit=1,
        )
        onhand = quants[0]["quantity"] if quants else 0
        if onhand >= 200:
            continue
        qid = kw(
            "stock.quant",
            "create",
            {"product_id": prod, "location_id": loc, "inventory_quantity": 400},
            context={"inventory_mode": True},
        )
        try:
            kw("stock.quant", "action_apply_inventory", [qid])
        except Exception as exc:
            print(f"[sf-seed] inventory apply skipped for product {prod}: {exc}")

    carriers = kw("delivery.carrier", "search", [], limit=1)
    carrier = carriers[0] if carriers else False

    blueprints = [
        {
            "ref": f"{PREFIX}-LOW",
            "partner": partner_us,
            "lines": [(desk, 1, 100.0)],
            "confirm": False,
        },
        {
            "ref": f"{PREFIX}-OK",
            "partner": partner_us,
            "lines": [(arm, 2, 240.0)],
            "confirm": True,
            "tpl": "in_transit",
            "tracking": "1Z-SEED-OK",
        },
        {
            "ref": f"{PREFIX}-WARN",
            "partner": partner_us,
            "lines": [(crate, 1, 420.0)],
            "confirm": True,
            "tpl": "out_for_delivery",
            "tracking": "1Z-SEED-WARN",
        },
        {
            "ref": f"{PREFIX}-MX",
            "partner": partner_mx,
            "lines": [(arm, 1, 240.0), (lamp, 4, 55.0)],
            "confirm": True,
            "tpl": "delivered",
            "tracking": "1Z-SEED-MX",
        },
        {
            "ref": f"{PREFIX}-EX",
            "partner": partner_us,
            "lines": [(tape, 12, 18.0), (lamp, 2, 55.0)],
            "confirm": True,
            "tpl": "exception",
            "tracking": "1Z-SEED-EX",
        },
        {
            "ref": f"{PREFIX}-PEND",
            "partner": partner_us,
            "lines": [(lamp, 8, 55.0)],
            "confirm": True,
            "tpl": "pending",
        },
        {
            "ref": f"{PREFIX}-BIG",
            "partner": partner_us,
            "lines": [(arm, 10, 240.0), (desk, 6, 160.0)],
            "confirm": True,
            "approve": True,
            "tpl": "in_transit",
            "tracking": "1Z-SEED-BIG",
        },
        {
            "ref": f"{PREFIX}-DRAFT",
            "partner": partner_mx,
            "lines": [(crate, 2, 390.0)],
            "confirm": False,
        },
    ]

    pick_ids = []
    for spec in blueprints:
        oid = one(
            kw,
            "sale.order",
            [["client_order_ref", "=", spec["ref"]]],
            {
                "partner_id": spec["partner"],
                "partner_invoice_id": spec["partner"],
                "partner_shipping_id": spec["partner"],
                "client_order_ref": spec["ref"],
            },
        )
        lines = kw("sale.order.line", "search", [["order_id", "=", oid]], limit=1)
        if not lines:
            for product_id, qty, price in spec["lines"]:
                kw(
                    "sale.order.line",
                    "create",
                    {
                        "order_id": oid,
                        "product_id": product_id,
                        "product_uom_qty": qty,
                        "price_unit": price,
                    },
                )
        rec = kw("sale.order", "read", [oid], ["state", "sf_margin_state", "sf_margin_approved"])[0]
        if spec.get("approve") or spec.get("confirm"):
            if rec["sf_margin_state"] == "block" and not rec["sf_margin_approved"]:
                kw(
                    "sale.order",
                    "write",
                    [oid],
                    {
                        "sf_margin_approved": True,
                        "sf_margin_approval_reason": "Harbor seed: demo override",
                    },
                )
        if spec.get("confirm") and rec["state"] in ("draft", "sent"):
            kw("sale.order", "action_confirm", [oid])
        picks = kw(
            "stock.picking",
            "search",
            [
                ["sale_id", "=", oid],
                ["picking_type_code", "=", "outgoing"],
                ["state", "!=", "cancel"],
            ],
        )
        pick_ids.extend(picks)
        if not spec.get("tpl"):
            continue
        vals = {"sf_shipment_status": spec["tpl"]}
        if spec.get("tracking"):
            vals["carrier_tracking_ref"] = spec["tracking"]
        if carrier:
            vals["carrier_id"] = carrier
        if picks:
            kw("stock.picking", "write", picks, vals)

    def ensure_log(picking_id, direction, state, http_status, extra=None, history=None):
        picking = kw(
            "stock.picking",
            "read",
            [picking_id],
            ["name", "sf_shipment_status", "carrier_tracking_ref", "sale_id"],
        )[0]
        existing = kw(
            "sf.log",
            "search",
            [
                ["picking_id", "=", picking_id],
                ["direction", "=", direction],
                ["payload", "ilike", PREFIX],
            ],
            limit=1,
        )
        payload = json.dumps(
            {
                "source": PREFIX,
                "picking": picking["name"],
                "status": picking["sf_shipment_status"],
                "tracking_ref": picking["carrier_tracking_ref"] or False,
            },
            sort_keys=True,
        )
        sale = picking["sale_id"][0] if picking["sale_id"] else False
        vals = {
            "direction": direction,
            "state": state,
            "company_id": company,
            "picking_id": picking_id,
            "sale_order_id": sale,
            "http_status": http_status,
            "attempt_count": 1,
            "attempt_history": history
            or [
                {
                    "n": 1,
                    "ok": state == "done",
                    "http_status": http_status,
                    "at": "2026-12-11 12:00:00",
                    "error": extra,
                }
            ],
            "payload": payload,
            "url": "http://webhook-mock:8080/" if direction == "outbound" else False,
            "error_message": extra or False,
        }
        if existing:
            kw("sf.log", "write", existing, vals)
            return existing[0]
        return kw("sf.log", "create", vals)

    sample = pick_ids[:5]
    if len(sample) >= 1:
        ensure_log(sample[0], "inbound", "done", 200)
    if len(sample) >= 2:
        ensure_log(sample[1], "outbound", "done", 204)
    if len(sample) >= 3:
        ensure_log(sample[2], "outbound", "failed", 502, extra="Bad gateway (seed)")
    if len(sample) >= 4:
        ensure_log(
            sample[3],
            "outbound",
            "pending",
            0,
            extra="Waiting retry (seed)",
            history=[
                {
                    "n": 1,
                    "ok": False,
                    "http_status": 504,
                    "at": "2026-12-11 10:00:00",
                    "error": "gateway timeout",
                },
                {
                    "n": 2,
                    "ok": False,
                    "http_status": 0,
                    "at": "2026-12-11 12:40:00",
                    "error": "connection reset",
                },
            ],
        )
        kw("sf.log", "write", kw("sf.log", "search", [["picking_id", "=", sample[3]], ["payload", "ilike", PREFIX]], limit=1), {"attempt_count": 2})
    if len(sample) >= 5:
        ensure_log(sample[4], "inbound", "done", 200)

    n_orders = kw("sale.order", "search_count", [["client_order_ref", "like", f"{PREFIX}%"]])
    n_logs = kw("sf.log", "search_count", [["payload", "ilike", PREFIX]])
    print(f"[sf-seed] orders={n_orders} outgoing pickings={len(pick_ids)} logs={n_logs}")


if __name__ == "__main__":
    main()
