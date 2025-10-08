# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo import fields, models


class ResUsers(models.Model):
    _inherit = "res.users"

    sf_warehouse_ids = fields.Many2many(
        comodel_name="stock.warehouse",
        relation="res_users_sf_warehouse_rel",
        column1="user_id",
        column2="warehouse_id",
        string="Fulfillment Warehouses",
        help="When set, Fulfillment Users only see pickings and sales "
        "for these warehouses. Managers bypass this isolation.",
    )

    def _sf_warehouse_domain_ids(self):
        self.ensure_one()
        return self.sf_warehouse_ids.ids
