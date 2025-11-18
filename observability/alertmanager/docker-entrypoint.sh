#!/bin/sh
set -eu
TOKEN="${TELEGRAM_BOT_TOKEN:-changeme}"
CHAT="${TELEGRAM_CHAT_ID:-0}"

if [ "$TOKEN" = "changeme" ] || [ -z "$TOKEN" ] || [ "$CHAT" = "0" ] || [ -z "$CHAT" ]; then
  cat > /tmp/alertmanager.yml <<'EOF'
global:
  resolve_timeout: 5m
route:
  receiver: local
  group_by: ["alertname", "severity"]
  group_wait: 20s
  group_interval: 5m
  repeat_interval: 4h
receivers:
  - name: local
EOF
  echo "Telegram unset (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID). Alertmanager will keep alerts locally."
else
  sed -e "s|__TELEGRAM_BOT_TOKEN__|${TOKEN}|g" \
      -e "s|__TELEGRAM_CHAT_ID__|${CHAT}|g" \
      /etc/alertmanager/alertmanager.yml.tpl > /tmp/alertmanager.yml
  echo "Telegram receiver enabled for chat ${CHAT}."
fi

exec /bin/alertmanager \
  --config.file=/tmp/alertmanager.yml \
  --storage.path=/alertmanager \
  --cluster.listen-address=
