COMPOSE := docker compose
DB := smart_fulfillment

.PHONY: help up down logs init demo update test lint restart psql webhook

help:
	@echo "smart_fulfillment — Odoo 18 demo"
	@echo "  make demo     First-time: init DB + start Odoo (http://localhost:8069)"
	@echo "  make up       Start Postgres + Odoo"
	@echo "  make init     Create/update DB and install the module with demo data"
	@echo "  make update   Upgrade smart_fulfillment"
	@echo "  make test     Run module tests"
	@echo "  make lint     Byte-compile / flake8 if available"
	@echo "  make webhook  Start optional local webhook receiver on :8088"
	@echo "  make down     Stop stack"
	@echo "  make logs     Tail Odoo logs"

up:
	$(COMPOSE) up -d db odoo

down:
	$(COMPOSE) --profile init --profile full down

logs:
	$(COMPOSE) logs -f odoo

init:
	$(COMPOSE) --profile init run --rm odoo-init

demo: init up
	@echo ""
	@echo "Odoo is at http://localhost:8069"
	@echo "  Database : $(DB)  (select it on the login screen if prompted)"
	@echo "  Login    : admin / admin"
	@echo "  API key  : SF-DEMO-TOKEN-0001  (header X-Api-Key)"
	@echo ""

update:
	$(COMPOSE) exec odoo odoo -d $(DB) -u smart_fulfillment --stop-after-init

test:
	$(COMPOSE) exec odoo odoo -d $(DB) --test-enable --stop-after-init \
		--http-port=8071 -u smart_fulfillment --log-level=test

lint:
	python3 -m compileall -q addons/smart_fulfillment
	@if command -v flake8 >/dev/null 2>&1; then \
		flake8 addons/smart_fulfillment --max-line-length=88 --extend-ignore=E203,W503; \
	else \
		echo "flake8 not installed locally; compileall passed."; \
	fi

restart:
	$(COMPOSE) restart odoo

psql:
	$(COMPOSE) exec db psql -U odoo -d $(DB)

webhook:
	$(COMPOSE) --profile full up -d webhook-mock
	@echo "Mock receiver: http://localhost:8088/hooks"
