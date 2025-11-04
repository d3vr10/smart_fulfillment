# Backend UI (Odoo 18 CE)

This repository ships the **[OCA/web](https://github.com/OCA/web)** stack (branch `18.0`) — the most widely used community UI enhancement set for Odoo. It is **not** a radical sidebar replacement; it keeps the standard Odoo apps menu and focuses on readability and comfort for long ops sessions (sales, inventory, fulfillment).

## Installed by default

| Module | Role |
| --- | --- |
| `web_responsive` | Mobile-friendly web client improvements ([OCA](https://github.com/OCA/web)) |
| `web_dark_mode` | Per-user dark mode from the user menu ([Apps store](https://apps.odoo.com/apps/modules/18.0/web_dark_mode)) |
| `web_theme_classic` | Visible form field borders and clearer required fields ([OCA](https://github.com/OCA/web)) |

Licenses: LGPL-3 (`web_responsive`) and AGPL-3 (`web_dark_mode`, `web_theme_classic`). Sources vendored under `addons/` from OCA commit on branch `18.0`.

### After login

1. Hard-refresh: **Ctrl+Shift+R**
2. **Dark mode:** user menu (top right) → dark mode switch
3. **Classic forms:** user menu → **Classic Theme** (or enable “Classic Theme Persistent” on the user form)

## Optional alternatives

| Theme | When to use |
| --- | --- |
| [AIRIV Linear](https://github.com/arivonto/airiv_theme_linear) | Compact “Linear” lists; `make theme-airiv` |
| [Saturn Backend](https://github.com/parabol123654/saturn-backend) | Full sidebar + app drawer (removed from this repo default; `make theme-saturn` if you want it back) |

Only use **one** heavy full-theme module at a time alongside OCA.

## Compatibility

OCA modules restyle the **backend web client**. They do not replace `smart_fulfillment` OWL widgets, portal templates, or PDF reports.