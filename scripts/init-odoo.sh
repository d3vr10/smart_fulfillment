#!/bin/bash
# First-time database bootstrap. Safe to re-run: upgrades the module if the DB exists.
set -euo pipefail

echo "[sf-init] Waiting for PostgreSQL..."
for i in $(seq 1 40); do
  if python3 - <<'PY'
import sys
try:
    import psycopg2
    psycopg2.connect(host="db", user="odoo", password="odoo", dbname="postgres").close()
except Exception as exc:
    print(exc)
    sys.exit(1)
sys.exit(0)
PY
  then
    break
  fi
  sleep 2
  if [ "$i" -eq 40 ]; then
    echo "[sf-init] Postgres did not become ready." >&2
    exit 1
  fi
done

echo "[sf-init] Installing / updating smart_fulfillment on database smart_fulfillment..."
INSTALL_MODULES="smart_fulfillment"
# OCA/web stack (community-standard UI: responsive + dark mode + readable forms)
if [ -d /mnt/extra-addons/web_responsive ]; then
  INSTALL_MODULES="${INSTALL_MODULES},web_responsive,web_dark_mode,web_theme_classic"
  echo "[sf-init] OCA Web UI stack found — will install responsive, dark mode, and classic forms."
fi
odoo \
  --db_host=db \
  --db_user=odoo \
  --db_password=odoo \
  -d smart_fulfillment \
  -i "${INSTALL_MODULES}" \
  --stop-after-init \
  --load-language=en_US

echo "[sf-init] Done."