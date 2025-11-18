COMPOSE := docker compose
DB := smart_fulfillment

THEME_MODULES ?= web_responsive,web_dark_mode,web_theme_classic
THEME_MODULE ?= web_dark_mode

.PHONY: help up down logs init demo update test lint restart psql webhook \
	theme-oca theme-saturn theme-airiv theme-install observe observe-down observe-smoke ui \
	seed lang

help:
	@echo "smart_fulfillment — Odoo 20 demo"
	@echo "  make demo     First-time: init DB + start Odoo (http://localhost:8069)"
	@echo "  make up       Start Postgres + Odoo"
	@echo "  make init     Create/update DB and install the module with demo data"
	@echo "  make update   Upgrade smart_fulfillment"
	@echo "  make test     Run module tests"
	@echo "  make lint     Byte-compile / flake8 if available"
	@echo "  make webhook  Start optional local webhook receiver on :8088"
	@echo "  make theme-oca        Refresh OCA web UI modules from GitHub"
	@echo "  make theme-install  Install OCA stack (THEME_MODULES=...) or one module"
	@echo "  make theme-saturn / theme-airiv  Optional full themes"
	@echo "  make down     Stop stack"
	@echo "  make observe  Prometheus + Grafana + Alertmanager (--pull never)"
	@echo "  make observe-smoke  Curl Grafana/Prom/Odoo metrics (no image pull)"
	@echo "  make ui      React/Vite Harbor console (http://localhost:5173)"
	@echo "  make seed    Push Harbor workflow demo (quotes, 3PL, logs) into Odoo"
	@echo "  make lang    Set admin language from ODOO_LANG (default es_ES)"
	@echo "  make observe-down  Stop observability profile"
	@echo "  make logs     Tail Odoo logs"

up:
	$(COMPOSE) up -d db odoo

down:
	$(COMPOSE) --profile init --profile full --profile observability down

observe:
	$(COMPOSE) --profile observability up -d --pull never
	@echo ""
	@echo "Grafana       http://localhost:3000  (admin / admin unless .env)"
	@echo "Prometheus    http://localhost:9090"
	@echo "Alertmanager  http://localhost:9093"
	@echo "Odoo metrics  http://localhost:8069/metrics"
	@echo "Telegram: copy env.example -> .env and set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID"
	@echo "Then: docker compose --profile observability up -d alertmanager --force-recreate"

observe-down:
	$(COMPOSE) --profile observability stop prometheus alertmanager grafana postgres-exporter blackbox cadvisor

observe-smoke:
	bash scripts/observe-smoke.sh

ODOO_LANG ?= es_ES
RPC := docker exec -e ODOO_LANG=$(ODOO_LANG) -e ODOO_URL=http://127.0.0.1:8069 \
	-e ODOO_DB=$(DB) -e ODOO_USER=admin -e ODOO_PASSWORD=admin sf-odoo python3

ui:
	@cd frontend && npm install && npm run dev

seed:
	$(RPC) /opt/sf-scripts/seed_harbor.py

lang:
	$(RPC) /opt/sf-scripts/odoo_set_lang.py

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

theme-oca:
	rm -rf addons/web_responsive addons/web_dark_mode addons/web_theme_classic
	git clone --depth 1 --branch 20.0 https://github.com/OCA/web.git /tmp/oca-web-dl
	cp -a /tmp/oca-web-dl/web_responsive /tmp/oca-web-dl/web_dark_mode /tmp/oca-web-dl/web_theme_classic addons/
	@echo "OCA web UI modules ready — run: make theme-install THEME_MODULES=$(THEME_MODULES)"

theme-saturn:
	rm -rf addons/saturn_backend
	git clone --depth 1 --branch 20.0 https://github.com/parabol123654/saturn-backend.git /tmp/saturn-backend-dl 2>/dev/null || git clone --depth 1 --branch 18.0 https://github.com/parabol123654/saturn-backend.git /tmp/saturn-backend-dl
	cp -a /tmp/saturn-backend-dl/saturn_backend addons/
	@echo "Saturn Backend ready in addons/saturn_backend — run: make theme-install"

theme-airiv:
	rm -rf addons/airiv_theme_linear
	git clone --depth 1 --branch 20.0 https://github.com/arivonto/airiv_theme_linear.git /tmp/airiv-dl 2>/dev/null || git clone --depth 1 --branch 18.0 https://github.com/arivonto/airiv_theme_linear.git /tmp/airiv-dl
	cp -a /tmp/airiv-dl/airiv_theme_linear addons/
	@echo "AIRIV Linear ready — run: make theme-install THEME_MODULE=airiv_theme_linear"

theme-install:
	$(COMPOSE) stop odoo
	$(COMPOSE) run --rm --no-deps odoo odoo -d $(DB) --db_host=db --db_user=odoo --db_password=odoo \
		-i $(THEME_MODULES) --stop-after-init
	$(COMPOSE) up -d odoo
	@echo "Installed $(THEME_MODULES). Hard-refresh your browser (Ctrl+Shift+R)."
