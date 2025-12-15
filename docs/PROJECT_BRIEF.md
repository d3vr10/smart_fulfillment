# Project brief — Smart Fulfillment

## Why this repo exists

This project is a way to **learn and poke at Odoo’s API** by shipping a real-ish app around it. We are not wrapping a tutorial in Docker. We are building Smart Fulfillment (Odoo module + Harbor UI) so the API work has a job to do: quotes, warehouse, and 3PL tracking.

## The situation

A distributor using plain Odoo can confirm a sale without seeing **carrier cost** in the margin, reorder stock by hand even when **reorder points** already exist, and type **tracking updates** in by hand so customers and sales stay in the dark.

Smart Fulfillment is a thin layer on Sales, Inventory, Purchase, and Accounting. It does not replace core Odoo methods; it extends them.

## What we built

1. **Margin on the quote**  
   Net margin is stored on the sale order (product cost + a simple in-database carrier rate by zone and weight). If the margin is too low, confirm is blocked until a manager approves.

2. **Replenishment**  
   A scheduled action looks at warehouse reorder points and vendor lead times and opens **draft purchase orders**. It should not keep creating the same PO forever.

3. **3PL in and out**  
   Validating a delivery can queue an outbound webhook (`sf.log`, retried by cron). A carrier (or Harbor, or curl) can `POST /api/v1/shipment/status` with an API key to set tracking and a status (`pending`, `in_transit`, `out_for_delivery`, `delivered`, `exception`).

4. **Harbor**  
   A small React console (floor, deliveries, quotes, log) that talks JSON-RPC to Odoo and the public shipment route. It is not a fork of the Odoo backend.

5. **Observability (optional)**  
   Prometheus scrapes Odoo `/metrics`, Postgres, HTTP probes, and containers. Grafana is the place to look.

## How the pieces talk

```
Harbor  ── JSON-RPC / session ──►  Odoo (smart_fulfillment)
curl    ── POST /api/v1/shipment/status ──►  stock.picking + chatter
Odoo    ── queued webhook ──►  3PL URL (or the local mock)

sale.order  →  margin %  →  manager wizard if too low
     ↓
stock.picking  →  validate  →  sf.log  →  HTTP POST
stock.warehouse.orderpoint  →  cron  →  draft purchase.order
```

## Who can do what

- **Fulfillment User** — day-to-day sales and pickings (warehouse-limited if the user has warehouses set).
- **Fulfillment Manager** — rate cards, token, low-margin approval, all warehouses.

Admin is a manager in the demo database.

## What this is not

Not a carrier SDK (no UPS/FedEx keys). Not a production SaaS. Not a rewrite of Odoo Inventory. It is a focused app so we can exercise Odoo’s ORM, HTTP controllers, cron, portal/PDF, and JSON-RPC from Harbor.
