#!/bin/bash
# Local checks after `make observe --pull never`. Does not pull images.
set -u
fail=0
check() {
  local name="$1" url="$2"
  code=$(curl -sS -o /tmp/sf-obs-body -w '%{http_code}' --max-time 5 "$url" || echo 000)
  if [ "$code" = "200" ] || [ "$code" = "302" ] || [ "$code" = "303" ]; then
    echo "OK  $code  $name  $url"
  else
    echo "FAIL $code  $name  $url"
    fail=1
  fi
}

check "odoo /metrics" "http://127.0.0.1:8069/metrics"
check "odoo /web/health" "http://127.0.0.1:8069/web/health"
check "prometheus" "http://127.0.0.1:9090/-/ready"
check "alertmanager" "http://127.0.0.1:9093/-/ready"
check "grafana login" "http://127.0.0.1:3000/login"

if command -v python3 >/dev/null; then
  python3 - <<'PY' || fail=1
import json, urllib.request
try:
    with urllib.request.urlopen("http://127.0.0.1:9090/api/v1/targets", timeout=5) as r:
        data = json.load(r)
    for t in data["data"]["activeTargets"]:
        job = t["labels"].get("job")
        health = t.get("health")
        err = t.get("lastError") or ""
        mark = "OK" if health == "up" else "FAIL"
        print(f"{mark}  scrape job={job} health={health} {err}")
except Exception as exc:
    print("FAIL  prometheus targets:", exc)
    raise SystemExit(1)
PY
fi

exit $fail
