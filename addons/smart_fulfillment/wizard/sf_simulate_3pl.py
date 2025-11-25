# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo import fields, models


class SfSimulate3plWizard(models.TransientModel):
    _name = "sf.simulate.3pl.wizard"
    _description = "Simulate 3PL Tracking Update"

    picking_id = fields.Many2one("stock.picking", required=True, ondelete="cascade")
    status = fields.Selection(
        [
            ("pending", "Pending pickup"),
            ("in_transit", "In transit"),
            ("out_for_delivery", "Out for delivery"),
            ("delivered", "Delivered"),
            ("exception", "Exception"),
        ],
        required=True,
        default="in_transit",
    )
    tracking_ref = fields.Char(
        string="Tracking number",
        default=lambda self: self.env.context.get("default_tracking_ref")
        or "1Z-DEMO-%s" % fields.Datetime.now().strftime("%H%M%S"),
    )
    note = fields.Char(default="Simulated 3PL update (demo)")

    def action_apply(self):
        self.ensure_one()
        self.picking_id._sf_apply_tracking_update(
            self.tracking_ref, self.status, self.note
        )
        return {"type": "ir.actions.act_window_close"}
