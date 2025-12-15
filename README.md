# Smart Fulfillment

This repo is a sandbox for **Odoo’s API**. The way we explore it is by building **this** app: Smart Fulfillment, plus a small warehouse console (Harbor) that talks to the same backend.

The app sits on top of Sales, Inventory, and Purchase. It helps you see **true margin** on a quote (including a simple carrier rate), **draft replenishment POs** from reorder points, and **3PL tracking** in both directions (Odoo can POST out; a carrier can POST status back).

It runs on **Odoo 20 Community**.

If you want the story of the product without install steps, read [docs/PROJECT_BRIEF.md](docs/PROJECT_BRIEF.md).

---

## What you need

- Docker (Compose)
- Make
- For Harbor: Node.js (npm)

---

## Run Odoo

From the repo root:

```bash
make demo
```

That creates the `smart_fulfillment` database (with demo data) and starts Postgres + Odoo.

Then open [http://localhost:8069](http://localhost:8069).

- Database: **smart_fulfillment** (pick it on the login screen if Odoo asks)
- User: **admin**
- Password: **admin**

Already initialized later? Just start the stack:

```bash
make up
```

Logs: `make logs`. Stop: `make down`.

If Sales looks empty, demo data did not land. Drop the database and run `make demo` again (this deletes local Odoo data):

```bash
docker compose exec db psql -U odoo -d postgres -c "DROP DATABASE smart_fulfillment WITH (FORCE);"
make demo
```

---

## Harbor (warehouse console)

Harbor is a React app that uses Odoo’s JSON-RPC and the shipment API. Odoo must be up first.

```bash
make ui
```

Open [http://localhost:5173](http://localhost:5173) and sign in with **admin / admin**.

More detail: [frontend/README.md](frontend/README.md).

To load extra warehouse demo (quotes, deliveries, 3PL statuses):

```bash
make seed
```

---

## Try the shipment API

Demo inbound token: `SF-DEMO-TOKEN-0001` (also in **Settings → Inventory → Smart Fulfillment**).

Health:

```bash
curl -sS http://localhost:8069/api/v1/shipment/health
```

Push a tracking update (use a real picking name from Inventory, e.g. `WH/OUT/00001`):

```bash
curl -sS -X POST http://localhost:8069/api/v1/shipment/status \
  -H 'Content-Type: application/json' \
  -H 'X-Api-Key: SF-DEMO-TOKEN-0001' \
  -d '{"picking_name":"WH/OUT/00001","status":"in_transit","tracking_ref":"1ZDEMO","note":"Left the hub"}'
```

Optional mock receiver for outbound webhooks: `make webhook` → [http://localhost:8088/hooks](http://localhost:8088/hooks). Point **Settings → Smart Fulfillment → Outbound webhook URL** at `http://webhook-mock:8080/` (from inside Compose).

---

## Tests and module upgrade

```bash
make test      # module tests
make update    # upgrade smart_fulfillment after code changes
make lint      # byte-compile
```

---

## Grafana / Prometheus (optional)

After Odoo is running:

```bash
cp env.example .env   # only if you want Telegram alerts
make observe
```

| Where | What |
| --- | --- |
| [http://localhost:3000](http://localhost:3000) | Grafana (admin / admin) |
| [http://localhost:9090](http://localhost:9090) | Prometheus |
| [http://localhost:9093](http://localhost:9093) | Alertmanager |
| [http://localhost:8069/metrics](http://localhost:8069/metrics) | Odoo metrics |

Design notes: [docs/OBSERVABILITY.md](docs/OBSERVABILITY.md).

---

## Other docs

- [docs/PROJECT_BRIEF.md](docs/PROJECT_BRIEF.md) — what the app is
- [docs/THEMES.md](docs/THEMES.md) — OCA web UI modules
- [docs/UPGRADE_TO_20.md](docs/UPGRADE_TO_20.md) — Odoo 18 → 20 notes
