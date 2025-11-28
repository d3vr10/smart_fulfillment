# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from . import models
from . import controllers
from . import wizard


def post_init_hook(env):
    """Ensure every company has an API token after install (demo XML may already set one)."""
    env["res.company"]._sf_apply_default_branding()
    companies = env["res.company"].search(["|", ("sf_api_token", "=", False), ("sf_api_token", "=", "")])
    for company in companies:
        company.sf_api_token = env["res.company"]._sf_generate_token()

    vendor = env.ref("smart_fulfillment.partner_vendor_pacific", raise_if_not_found=False)
    desk = env.ref("smart_fulfillment.product_desk_kit", raise_if_not_found=False)
    tape = env.ref("smart_fulfillment.product_packing_tape", raise_if_not_found=False)
    if vendor and desk and not desk.seller_ids:
        env["product.supplierinfo"].create(
            {
                "partner_id": vendor.id,
                "product_tmpl_id": desk.product_tmpl_id.id,
                "product_id": desk.id,
                "delay": 12,
                "min_qty": 1,
                "price": 88.0,
            }
        )
    if vendor and tape and not tape.seller_ids:
        env["product.supplierinfo"].create(
            {
                "partner_id": vendor.id,
                "product_tmpl_id": tape.product_tmpl_id.id,
                "product_id": tape.id,
                "delay": 5,
                "min_qty": 10,
                "price": 6.5,
            }
        )
