# Upgrading this repo from Odoo 18 → 20

Odoo **does not support in-place major upgrades** for a custom Docker dev DB the way enterprise migration services do. For this project, treat 20 as a **fresh database** plus code/manifest bumps (already applied in tree).

## What changed in the repo

| Area | Change |
| --- | --- |
| Docker | `odoo:20.0-20261203` (`docker-compose.yml`) |
| Addon | `smart_fulfillment` manifest `20.0.1.0.0` |
| OCA UI | `make theme-oca` clones **branch `20.0`** from [OCA/web](https://github.com/OCA/web) |
| Init | Installs OCA only if `web_responsive` manifest version starts with `20.` |

Vendored **18.0** OCA modules under `addons/web_*` are **ignored** on init until you refresh them.

## Operator steps (when the network is healthy)

```bash
# 1. Pull the new runtime image
docker pull docker.io/odoo:20.0-20261203

# 2. Refresh OCA web modules for Odoo 20 (recommended)
make theme-oca

# 3. Drop the 18 database (destroys demo data)
docker compose exec db psql -U odoo -d postgres -c "DROP DATABASE IF EXISTS smart_fulfillment WITH (FORCE);"

# 4. Bootstrap on Odoo 20
make init && make up

# 5. Optional: observability unchanged — make observe
make test
```

## Why not migrate the existing DB?

- Major jumps require Odoo’s official upgrade scripts / [OCA OpenUpgrade](https://github.com/OCA/OpenUpgrade) for production data.
- For this sandbox, reinstall with demo XML is faster than migrating the old database.
- Filestore: if you had attachments in 18, restore `/var/lib/odoo/filestore/smart_fulfillment` into the Odoo 20 volume only if you run a real migration.

## Code compatibility notes (smart_fulfillment)

Built for Odoo 20 with the same patterns as 18:

- `_inherit` + `super()` on `sale.order` / `stock.picking`
- OWL 2 client action + margin widget
- `read_group` KPI helpers (keep an eye on count field naming in tests)
- Public routes: `/api/v1/shipment/status`, `/metrics`

After the first `make init` on 20, fix any view/Python deprecations surfaced in the Odoo log and re-run `make test`.

## PostgreSQL

`postgres:16-alpine` remains valid for Odoo 20. No change required unless Odoo docs recommend a newer Postgres for your exact nightly.

This tree targets **Odoo 20 CE**. The addon is versioned `20.0.x`; OCA web UI is branch `20.0`. A major bump here resets demo data. A real production move would use OpenUpgrade or Odoo’s upgrade services.