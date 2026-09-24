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

ODOO_LANG="${ODOO_LANG:-es_ES}"
echo "[sf-init] Installing / updating smart_fulfillment on database smart_fulfillment..."
echo "[sf-init] Default language: ${ODOO_LANG}"
INSTALL_MODULES="smart_fulfillment"
# OCA/web stack (must match Odoo major version, e.g. 20.0 modules on Odoo 20)
if [ -d /mnt/extra-addons/web_responsive ] && grep -qE '"version": "20\\.' /mnt/extra-addons/web_responsive/__manifest__.py 2>/dev/null; then
  INSTALL_MODULES="${INSTALL_MODULES},web_responsive,web_dark_mode,web_theme_classic"
  echo "[sf-init] OCA Web UI (20.0) found — will install responsive, dark mode, and classic forms."
elif [ -d /mnt/extra-addons/web_responsive ]; then
  echo "[sf-init] Skipping vendored OCA web (not 20.0). On the host run: make theme-oca" >&2
fi
odoo \
  --db_host=db \
  --db_user=odoo \
  --db_password=odoo \
  -d smart_fulfillment \
  -i "${INSTALL_MODULES}" \
  --stop-after-init \
  --load-language="${ODOO_LANG}"

echo "[sf-init] Done. After Odoo is up, run: make lang   (admin language = ${ODOO_LANG})"
echo "[sf-init] Optional workflow demo: make seed"