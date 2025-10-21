# Backend themes for Smart Fulfillment (Odoo 18 CE)

Vanilla Odoo 18 Community is fine functionally but looks generic in portfolio screenshots. These **third-party LGPL themes** work with this repo’s Docker stack (`addons/` on the path).

## Recommended: **Saturn Backend** (installed by default in this fork)

| | |
| --- | --- |
| **Repo** | [parabol123654/saturn-backend](https://github.com/parabol123654/saturn-backend) (branch `18.0`) |
| **Why it fits** | Sidebar + full-screen app drawer, light/dark toggle, “modern SaaS” chrome — strong first impression for recruiters without touching `smart_fulfillment` code. |
| **Depends** | `web`, `mail` (already in the demo stack) |
| **Install** | `make theme-saturn` then `make theme-install` |

After install: hard-refresh the browser (`Ctrl+Shift+R`). Use the sidebar scheme toggle for dark mode in demo videos.

## Alternative: **AIRIV Linear** (data-dense / ops focus)

| | |
| --- | --- |
| **Repo** | [arivonto/airiv_theme_linear](https://github.com/arivonto/airiv_theme_linear) (branch `18.0`) |
| **Why it fits** | Linear / Raycast aesthetic, **compact list rows** and sticky headers — pairs well with warehouse pickings, quotations with margin %, and the KPI dashboard. |
| **Depends** | `base`, `web` only |
| **Install** | `make theme-airiv` then `make theme-install MODULE=airiv_theme_linear` |

Only install **one** full backend theme at a time (Saturn vs AIRIV). Uninstall the other from **Apps** before switching.

## Lighter touches (OCA, no full re-skin)

From [OCA/web](https://github.com/OCA/web) branch `18.0`:

- `web_theme_classic` — clearer form field borders (V17+ “invisible” fields).
- `web_dark_mode` + `web_responsive` — dark toggle + mobile layout (does not replace the app menu).

Good if you want subtle UX fixes without a theme module.

## Not recommended for this project

| Theme | Reason |
| --- | --- |
| **MuK Backend** | Multi-module stack; reported conflicts with OCA `web_responsive` on 18. |
| **Neo Brutal** | Bold/brutalist — memorable but less “enterprise logistics” for IdooGroup-style interviews. |
| **Odoo Enterprise themes** | N/A on Community Edition. |

## Compatibility note

Backend themes restyle the **web client only**. They do not change portal (`/my/orders`), PDF reports, or your OWL widgets inside `smart_fulfillment` — those keep working; only surrounding chrome/colors may shift.