# Observability design — Smart Fulfillment / Odoo 20

**Goal:** watch Odoo’s behaviour (HTTP, cron, mail, 3PL webhooks, warehouse delay, margin quotes) plus the runtime (container RAM/CPU, Postgres). Grafana for humans; Prometheus + Alertmanager for Telegram.

Observability is Compose profile `observability`. Ports bind **127.0.0.1** only. TSDB retention **7 days**.

---

## Architecture

```
                    ┌──────────────┐
  browser / ops ───►│ Grafana :3000│── PromQL ──┐
                    └──────────────┘            │
                                                ▼
  Telegram ◄── Alertmanager :9093 ◄── rules ◄── Prometheus :9090
                                                │
                    scrape 15s (cAdvisor 30s)   │
          ┌─────────────────────────────────────┴──────────────┐
          ▼            ▼              ▼             ▼          ▼
     odoo:8069    blackbox:9115   pg-exporter    cadvisor   AM self
     /metrics     /probe →        :9187          :8080
                  /web/health
                  /web/login
```

No Node Exporter. Host metrics are not the point; **cAdvisor** covers the containers that can OOM (`sf-odoo` 1.5 GiB, `sf-postgres` 512 MiB).

### Compose services (profile `observability`)

| Container | Image (pin) | RAM cap | Role |
| --- | --- | --- | --- |
| `sf-prometheus` | `docker.io/prom/prometheus:v2.54.1` | 384 m | Scrape, rules, 7d TSDB |
| `sf-grafana` | `docker.io/grafana/grafana:11.3.1` | 192 m | Provisioned dashboards (Postgres, Odoo, blackbox, cAdvisor, Smart Fulfillment) |
| `sf-alertmanager` | `docker.io/prom/alertmanager:v0.27.0` | 64 m | Group + Telegram (or local sink) |
| `sf-postgres-exporter` | `docker.io/prometheuscommunity/postgres-exporter:v0.16.0` | 64 m | Built-in PG stats + custom queries |
| `sf-blackbox` | `docker.io/prom/blackbox-exporter:v0.25.0` | 32 m | HTTP 2xx/303 probes |
| `sf-cadvisor` | `gcr.io/cadvisor/cadvisor:v0.47.2` | 192 m | Container CPU/memory |

`make observe` / `make observe-down`. Secrets from `.env` (see `env.example`). Docker Hub pulls: prefer `docker.io/…` — the UCLV mirror is slow/flaky.

---

## How we measure (four layers)

### 1. Odoo application — `GET /metrics` (job `odoo`)

Controller: `addons/smart_fulfillment/controllers/metrics.py`  
Auth: `none` (Compose network + localhost). Exposition 0.0.4. Raw SQL on the request cursor (record rules do not apply). Tests: `tests/test_metrics.py`.

Restart Odoo after controller edits (`docker compose restart odoo`). `make update` is not enough for a running threaded process.

| Metric | Type | Labels | Measurement |
| --- | --- | --- | --- |
| `odoo_up` | gauge | — | Always `1` if the route ran (registry loaded). Absence / `up{job="odoo"}==0` = scrape fail. |
| `odoo_users_active` | gauge | `kind=internal\|portal` | `res_users`: `share=false` vs `true`, `active`. |
| `odoo_cron_jobs` | gauge | `state=active\|overdue` | `ir_cron.active`; overdue = `nextcall < now() - 10 minutes`. |
| `odoo_mail_mail` | gauge | `state` | `GROUP BY mail_mail.state` (`outgoing`, `exception`, `sent`, …). |
| `odoo_sf_log` | gauge | `direction`, `state` | `sf_log` counts (inbound/outbound × pending/done/failed/skipped). |
| `odoo_stock_picking_outgoing` | gauge | `state` | Outgoing `stock_picking` joined to `stock_picking_type.code='outgoing'`, not cancelled. |
| `odoo_stock_picking_delayed` | gauge | — | Outgoing, not done/cancel, `scheduled_date < now()`. |
| `odoo_sale_order` | gauge | `margin_state`, `state` | `sale_order` in `draft/sent/sale` grouped by `sf_margin_state`. |
| `odoo_db_size_bytes` | gauge | — | `pg_database_size(current_database())`. |
| `odoo_metrics_scrape_seconds` | gauge | — | Wall time of the controller. |

**Intentionally not in `/metrics`:** per-request RPS/latency histograms (would need a WSGI middleware or workers). HTTP latency comes from **blackbox**. Per-cron names omitted to keep cardinality tiny.

### 2. HTTP blackbox (job `odoo-http`)

Module `http_2xx`: GET, follow redirects, valid **200 and 303**, 8s timeout.

| Target | Why |
| --- | --- |
| `http://odoo:8069/web/health` | Odoo 18/20 liveness JSON |
| `http://odoo:8069/web/login` | Real login page (assets / DB routing) |

Useful series: `probe_success`, `probe_duration_seconds`, `probe_http_status_code`. Relabel: `instance` = original URL.

### 3. Postgres exporter (job `postgres`)

DSN: `postgresql://odoo:odoo@db:5432/smart_fulfillment?sslmode=disable`

**Built-in (used in alerts/dashboard):** `pg_stat_database_numbackends{datname="smart_fulfillment"}` vs `max_connections=40`.

**Custom** (`observability/postgres-exporter/queries.yml`):

| Metric | Measurement |
| --- | --- |
| `pg_database_size_size_bytes` | `pg_database_size` per `datname` |
| `pg_stat_activity_odoo_active` | backends `state='active'` |
| `pg_stat_activity_odoo_idle_in_transaction` | idle-in-transaction |
| `pg_stat_activity_odoo_waiting_locks` | `wait_event_type='Lock'` |
| `pg_stat_activity_odoo_longest_tx_seconds` | `max(now()-xact_start)` |

If `PG_EXPORTER_EXTEND_QUERY_PATH` is ignored on this image, built-ins still suffice; custom queries are a nicety.

### 4. cAdvisor (job `cadvisor`)

Flags: `--docker_only=true`, housekeeping 30s, `--store_container_labels=false`, noisy metric families disabled (tcp/udp/sched/process/…). Privileged + `/var/run/docker.sock` + `/sys` + docker lib dir.

**Match containers by Docker name**, not compose labels (labels storage is off):

- `container_memory_working_set_bytes{name="sf-odoo"}`
- `container_memory_working_set_bytes{name="sf-postgres"}`
- `rate(container_cpu_usage_seconds_total{name=~"sf-odoo|sf-postgres"}[5m])`

Working set (not RSS) is what hits the cgroup limit. Thresholds sit **just under** Compose `mem_limit`.

---

## Grafana dashboards

Provisioned from `observability/grafana/dashboards/` (`foldersFromFilesStructure: true`). Datasource UID `prometheus`. Home dashboard: **Smart Fulfillment** (`uid: sf-app`).

Each concern is its own dashboard. Runtime (Postgres, HTTP, containers) uses Grafana.com community dashboards; Odoo platform + Smart Fulfillment are the custom `/metrics` series.

| Folder | File | UID | Source |
| --- | --- | --- | --- |
| postgres | `postgres-exporter.json` | `pg-exporter-9628` | Grafana.com **9628** — PostgreSQL Database (community; sessions, locks, WAL, cache, checkpoints). Helm `release` matchers stripped so it works with docker postgres_exporter. Grafana Labs **14114** is only a 4-panel quickstart. |
| blackbox | `blackbox-http.json` | `blackbox-http-13659` | Grafana.com **13659** — Blackbox Exporter (HTTP prober) |
| cadvisor | `cadvisor.json` | `cadvisor-14282` | Grafana.com **14282** — cAdvisor exporter (`name` label) |
| odoo | `odoo-platform.json` | `odoo-platform` | Custom: `odoo_up`, users, cron, mail, DB size, scrape duration. **No Grafana.com Prometheus Odoo dashboard exists** (Odoo does not ship `/metrics`; paid Apps exporters use different series). |
| smart-fulfillment | `sf-app.json` | `sf-app` | Custom: pickings, delayed SLA, `odoo_sf_log`, sale margin bands |

Blackbox/Odoo scrape targets use hostname `sf-odoo` (Compose `container_name`). HTTP probes: `/web/health` and `/web/login`.

Refresh 30s, last 6h on the custom boards. Community boards keep their own variables (`job`, `instance`, `db`, `host`, `container`).

---

## Alertmanager

### Routing

- Group: `alertname`, `severity`
- `group_wait` 20s · `group_interval` 5m · `repeat_interval` 4h · `resolve_timeout` 5m
- Inhibit: `OdooDown` suppresses other `service=odoo` alerts (same `stack` label)

### Telegram vs local

`observability/alertmanager/docker-entrypoint.sh`:

- If `TELEGRAM_BOT_TOKEN` is empty/`changeme` **or** `TELEGRAM_CHAT_ID` is empty/`0` → receiver `local` (no notifier). AM still stores firing alerts on `:9093`.
- Else substitute `alertmanager.yml.tpl`. **`chat_id: 0` is invalid** (AM 0.27: `missing chat_id on telegram_config`).

After editing `.env`: `docker compose --profile observability up -d alertmanager --force-recreate`.

### Telegram payload (HTML)

```
🔥 Smart Fulfillment          # or ✅ when Status=resolved

OdooHttpUnhealthy [critical]
Odoo HTTP probe failed (http://odoo:8069/web/login)
Blackbox GET http://odoo:8069/web/login is not returning HTTP 2xx.
```

Template fields: emoji from `.Status`, then per alert `Labels.alertname`, `Labels.severity`, `Annotations.summary`, `Annotations.description`. `send_resolved: true`. Parse mode HTML.

---

## Prometheus alert rules

File: `observability/prometheus/rules/odoo.yml`  
Eval every 15s.

### Availability (`critical`)

| Alert | Expr | For | Meaning |
| --- | --- | --- | --- |
| `OdooDown` | `up{job="odoo"} == 0` | 1m | `/metrics` scrape dead |
| `OdooHttpUnhealthy` | `probe_success{job="odoo-http"} == 0` | 1m | health or login not 2xx/303 |
| `PostgresDown` | `up{job="postgres"} == 0` | 1m | exporter or DB unreachable |

### Resources (`warning`)

| Alert | Expr | For | Why that number |
| --- | --- | --- | --- |
| `OdooHighMemory` | `container_memory_working_set_bytes{name="sf-odoo"} > 1.4e9` | 5m | cgroup 1.5 GiB |
| `PostgresHighMemory` | `…{name="sf-postgres"} > 4.5e8` | 5m | cgroup 512 MiB |
| `PostgresConnectionsHigh` | `pg_stat_database_numbackends{datname="smart_fulfillment"} > 32` | 5m | `max_connections=40` |

### Behaviour (`warning` unless noted)

| Alert | Expr | For | Operator action |
| --- | --- | --- | --- |
| `OdooCronOverdue` | `odoo_cron_jobs{state="overdue"} > 0` | 10m | Stuck `ir.cron` / Odoo overloaded |
| `OdooMailBacklog` | `odoo_mail_mail{state="outgoing"} > 20` | 15m | SMTP / `ir.mail_server` |
| `OdooMailExceptions` | `odoo_mail_mail{state="exception"} > 0` | 10m | Failed sends (demo DB often already has these) |
| `SfWebhookFailures` | `odoo_sf_log{direction="outbound",state="failed"} > 0` | 5m | Integration Log + webhook URL |
| `SfWebhookPendingStuck` | `odoo_sf_log{direction="outbound",state="pending"} > 5` | 20m | Retry cron stalled |
| `OdooDelayedDeliveries` | `odoo_stock_picking_delayed > 5` | 30m | **info** — warehouse SLA, not infra |
| `PostgresLongTransaction` | `pg_stat_activity_odoo_longest_tx_seconds > 300` | 5m | Stuck xact / idle in transaction |
| `OdooMetricsSlow` | `odoo_metrics_scrape_seconds > 2` | 10m | `/metrics` SQL is too heavy |

---

## What is *not* in scope (do not add tomorrow unless asked)

- UPS/FedEx live tracing
- Loki / Odoo log shipping (not in this stack)
- Grafana-managed Telegram (we use Alertmanager only)
- Auth on `/metrics` (optional token later)
- Per-RPC histograms / OpenTelemetry traces
- Node Exporter / host disk

---

## Repo map

```
observability/
  prometheus/prometheus.yml
  prometheus/rules/odoo.yml
  alertmanager/alertmanager.yml.tpl
  alertmanager/docker-entrypoint.sh
  blackbox/config.yml
  postgres-exporter/queries.yml
  grafana/provisioning/datasources/prometheus.yml
  grafana/provisioning/dashboards/dashboards.yml
  grafana/dashboards/{postgres,blackbox,cadvisor,odoo,smart-fulfillment}/
addons/smart_fulfillment/controllers/metrics.py
addons/smart_fulfillment/tests/test_metrics.py
env.example
docker-compose.yml          # profile observability
```

URLs: Grafana `http://127.0.0.1:3000` (admin/admin), Prometheus `:9090`, Alertmanager `:9093`, Odoo metrics `:8069/metrics`.

---

## Known issues

1. **No image pull on `make observe`:** Compose `pull_policy: never` + `--pull never`. If a tag is missing locally, `up` fails instead of hanging on the UCLV mirror. Pull by hand only when the network is healthy: `docker pull docker.io/prom/prometheus:v2.54.1` (etc.).
2. **Alertmanager without Telegram** must use the `local` receiver — do not render `chat_id: 0`.
3. **`/metrics` 500** if using `request.env(user=SUPERUSER_ID).sudo()` — Environment has no `sudo`. Controller uses `request.env.cr` and **per-query rollback** so one bad SQL does not 500 the scrape.
4. After Python controller changes: **restart** `sf-odoo`, not only `-u`.
5. Demo data can fire `OdooMailExceptions` immediately (`mail_mail` in `exception`) — expected; raise threshold or silence in AM for local demo.
6. `OdooDelayedDeliveries` may already be >5 on the demo DB.
7. Grafana SQLite “database is locked” on first boot is transient; wait for `finished to provision dashboards`.
8. Last verified scrape jobs **up** (Odoo 18 image, 2026-12-11): `odoo`, `odoo-http` ×2, `postgres`, `cadvisor`, `alertmanager`, `prometheus`. Re-verify after Odoo **20** image + fresh DB.
9. Wire Telegram: BotFather → message the bot → `getUpdates` → `.env` → recreate Alertmanager → `make observe-smoke`.
10. cAdvisor `--disable_metrics` list was shortened for **v0.47.2**. If the container crash-loops, drop the flag entirely.
11. postgres-exporter custom queries: if the process exits, remove `PG_EXPORTER_EXTEND_QUERY_PATH` and rely on built-in `pg_stat_database_*`.
12. Odoo 20 `/web/health` status codes: blackbox allows 200–304. If health 404s, drop that target from `prometheus.yml`.

## Debug (do not pull unless images are missing)

```bash
docker images | grep -E 'prometheus|grafana|alertmanager|blackbox|postgres-exporter|cadvisor'
make observe          # --pull never
make observe-smoke
# Grafana http://127.0.0.1:3000  folders: postgres, blackbox, cadvisor, odoo, smart-fulfillment
# Prometheus http://127.0.0.1:9090/targets
# Alertmanager http://127.0.0.1:9093
docker compose --profile observability logs --tail 80 prometheus alertmanager grafana cadvisor postgres-exporter
```

If `make observe` says image not found, pull **one** image at a time from `docker.io`, then retry. Do not `docker compose pull` the whole profile on a slow mirror.
