# Harbor — Smart Fulfillment console

React + Vite UI that talks to the Odoo `smart_fulfillment` backend over JSON-RPC (same session as `/web`) plus the public shipment API for 3PL updates.

Layout is a warehouse take on the dock-style dashboard: dark rail, lime selection, white stage.

## Run

Odoo must already be up on `http://127.0.0.1:8069` (database `smart_fulfillment`).

```bash
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173 — Vite proxies `/web`, `/api`, and module static to Odoo so cookies stay first-party.

Sign in with **admin / admin**.

## Language

- **Before sign-in:** the login screen uses the browser’s language (`navigator.languages`), mapped to Harbor catalogs in `src/i18n/messages.js` (`en_US`, `es_ES`, `fr_FR`; other tags fall back by language prefix).
- **After sign-in:** Harbor switches to the user’s **Odoo language** (`user_context.lang` from `/web/session/authenticate` and `/web/session/get_session_info`). JSON-RPC `call_kw` calls pass the same `context.lang`.

To change the in-app language after login, set it on the Odoo user, sign out of Harbor, and sign in again (the login form itself still follows the browser until authentication succeeds).

## What it uses

| Screen | Odoo |
| --- | --- |
| Login | `POST /web/session/authenticate` |
| Floor | `stock.picking.get_fulfillment_kpis`, `search_read` pickings + blocked quotes |
| Deliveries | pickings; **In transit** → `POST /api/v1/shipment/status` (`X-Api-Key: SF-DEMO-TOKEN-0001`) |
| Quotes | `sale.order` margin fields |
| Log | `sf.log` |

Do not expose this SPA to the internet without replacing the demo API key and tightening CORS; the Vite proxy is for local/demo only.
