# Smart Fulfillment (Odoo 18)

Custom Odoo addon that closes the gap between quoting, warehouse replenishment, and 3PL tracking. Built as a **portfolio-grade** module: clean `_inherit`, stored computed margins, OWL widgets, portal + QWeb PDF, inbound REST, outbound webhooks with retry, multi-company / warehouse record rules, and automated tests.

Target runtime: **Odoo 18 Community**. Docker Compose is tuned for an **8GB RAM / Intel i3** laptop (`workers = 0`, memory caps).

## Why this exists

Mid-size distributors using vanilla Odoo still:

1. Confirm sales orders without seeing **carrier cost** or **true net margin**.
2. Reorder stock by hand even though **reorder points + vendor lead times** are already in the database.
3. Type 3PL tracking updates in by hand, so sales and customers stay blind.

`smart_fulfillment` is the missing operations layer on top of Sales, Inventory, Purchase, and Accounting — without replacing standard methods (always `super()`).

## How to test (UI + API + automated)

**Prerequisites:** stack running (`make up` or `make demo`), database `smart_fulfillment`, **admin / admin**.

| What | How |
| --- | --- |
| Automated tests | `make test` (11 tests: margin, replenishment, API, webhooks) |
| API health | `curl -sS http://localhost:8069/api/v1/shipment/health` |
| API token | Settings → **Inventory** app → scroll **Smart Fulfillment** → **Inbound API token** (demo install: `SF-DEMO-TOKEN-0001`) |
| Margin UI | Sales → Quotations → open `DEMO-LOW-MARGIN` → red OWL margin bar; Confirm should error until **Approve low margin** |
| KPI OWL | **Smart Fulfillment → KPI Dashboard** → Refresh |
| Integration log | Validate an outgoing delivery → **Smart Fulfillment → Integration Log** |
| Replenishment | Settings → Technical → Scheduled Actions → run *Smart Fulfillment: draft replenishment POs* → Purchase → draft PO |

If demo quotations are missing (empty Sales list), demo data did not load on first install. Reset and bootstrap again:

```bash
docker compose exec db psql -U odoo -d postgres -c "DROP DATABASE smart_fulfillment WITH (FORCE);"
make init && make up
```

On login, leave **Load demonstration data** enabled if the database selector offers it.

## Recruiter 5-minute tour

```bash
git clone <this-repo>
cd odoo
make demo
```

Open [http://localhost:8069](http://localhost:8069) — database `smart_fulfillment`, login **admin / admin**.

**UI:** [OCA/web](https://github.com/OCA/web) modules (`web_responsive`, `web_dark_mode`, `web_theme_classic`) install with `make demo` — standard community choice for dark mode and readable forms. See [docs/THEMES.md](docs/THEMES.md). Hard-refresh after install (`Ctrl+Shift+R`); toggle dark mode from the user menu.

**Cursor browser debugging (Arch):** `google-chrome-stable` is often missing; use:

```bash
chmod +x scripts/chromium-debug.sh
./scripts/chromium-debug.sh http://localhost:8069
```

Leave that window open so Chrome DevTools MCP can attach to port **9222**.

| Step | What to open | What you should see |
| --- | --- | --- |
| 1 | Sales → quotation `DEMO-LOW-MARGIN` | OWL margin widget **red**; Confirm is blocked |
| 2 | **Approve low margin** (manager) then Confirm | Chatter audit note; delivery created |
| 3 | Quotation `DEMO-HEALTHY-MARGIN` | Green margin; confirms normally |
| 4 | Inventory → Validate a delivery | `Smart Fulfillment → Integration Log` (skipped if no webhook URL) |
| 5 | `curl` the tracking API (below) | Picking 3PL status + chatter on the sale order |
| 6 | Print Delivery Slip | QR with picking / tracking payload |
| 7 | Run replenishment cron | Draft PO to **Pacific Supply Co** for packing tape |
| 8 | **Smart Fulfillment → KPI Dashboard** | OWL client action: delayed pickings, exceptions, quotes below floor |

Inbound tracking (after a delivery exists):

```bash
curl -sS -X POST http://localhost:8069/api/v1/shipment/status \
  -H 'Content-Type: application/json' \
  -H 'X-Api-Key: SF-DEMO-TOKEN-0001' \
  -d '{"picking_name":"WH/OUT/00001","status":"in_transit","tracking_ref":"1ZDEMO","note":"Left Tijuana hub"}'
```

Optional mock 3PL sink: `make webhook` → [http://localhost:8088/hooks](http://localhost:8088/hooks). Set **Settings → Smart Fulfillment → Outbound webhook URL** to `http://webhook-mock:8080/` (from inside the Compose network) or `http://host.docker.internal:8088/` on Docker Desktop.

## Architecture (ADR-001)

| Decision | Choice |
| --- | --- |
| Version | Odoo **18.0** Community (OWL 2, `list` views, `fields.Json`) |
| Inheritance | `_inherit` + `super()` on `action_confirm` / `button_validate` |
| Carrier rates | In-DB rate cards (zone × weight). No UPS/FedEx SDK — demos without API keys |
| Async webhooks | Validate only **queues** `sf.log`; `ir.cron` POSTs with timeout + 5 retries |
| Auth | `X-Api-Key` or `Authorization: Bearer` compared with `hmac.compare_digest` |
| RAM | Compose: Postgres 512MB, Odoo 1.5GB, `workers=0`, `max_cron_threads=1` |

```
sale.order  --compute-->  margin % (stored)  --constraint-->  manager wizard
     |                            |
     v                            v
stock.picking --validate--> sf.log (pending) --cron--> HTTP POST
     ^
     |  POST /api/v1/shipment/status
stock.warehouse.orderpoint --cron--> purchase.order (draft)
```

## Module map

```
addons/smart_fulfillment/
  models/     sale.order, stock.picking, orderpoint cron, rate card, audit log
  controllers/  /api/v1/shipment/status + portal values
  wizard/     low-margin approval
  security/   Fulfillment User / Manager, ir.rule (company + warehouse)
  static/src  OWL margin widget + KPI dashboard
  report/     delivery slip QR
  tests/      TransactionCase + HttpCase
```

## Make targets

| Target | Action |
| --- | --- |
| `make demo` | Init DB with demo data and start Odoo |
| `make up` | Start Postgres + Odoo |
| `make update` | `-u smart_fulfillment` |
| `make test` | Module tests |
| `make lint` | `compileall` (+ flake8 if installed) |
| `make down` | Stop |

## Security groups

- **Fulfillment User** — read rates/logs; warehouse-restricted sales & pickings when `sf_warehouse_ids` is set on the user.
- **Fulfillment Manager** — rate cards, settings, token rotate, low-margin approval, all warehouses.

Admin is in the manager group by default.

## Tests

```bash
make test
```

Coverage: stored margin + confirm guard, manager-only approval, replenishment cron idempotency, `read_group`/SQL KPIs, webhook queue, HTTP 401/200 tracking API.

## Notes for IdooGroup-style interviews

This repo is meant to read like **delivery work**, not a tutorial: upgrade-safe inheritance, an integration you can mock, OWL that talks to an ORM method (not hardcoded DOM hacks), and security that survives multi-company. Swap the rate card for a real carrier later without touching the sale-order margin API.
