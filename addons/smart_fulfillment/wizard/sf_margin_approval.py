# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo import fields, models
from odoo.exceptions import UserError


class SfMarginApprovalWizard(models.TransientModel):
    _name = "sf.margin.approval.wizard"
    _description = "Approve Low-Margin Sale Order"

    order_id = fields.Many2one("sale.order", required=True, ondelete="cascade")
    reason = fields.Text(required=True)
    sf_margin_percent = fields.Float(related="order_id.sf_margin_percent")
    sf_net_profit = fields.Monetary(
        related="order_id.sf_net_profit",
        currency_field="currency_id",
    )
    currency_id = fields.Many2one(related="order_id.currency_id")

    def action_approve(self):
        self.ensure_one()
        if not self.env.user.has_group("smart_fulfillment.group_sf_manager"):
            raise UserError(self.env._("Only Fulfillment Managers can approve low-margin quotes."))
        order = self.order_id
        order.write(
            {
                "sf_margin_approved": True,
                "sf_margin_approval_reason": self.reason,
            }
        )
        order.message_post(
            body=self.env._("Low-margin quote approved by %(user)s. Reason: %(reason)s")
            % {"user": self.env.user.display_name, "reason": self.reason},
            message_type="comment",
            subtype_xmlid="mail.mt_note",
        )
        return {"type": "ir.actions.act_window_close"}
