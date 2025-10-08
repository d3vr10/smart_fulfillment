# Copyright 2026 d3vr10
# License LGPL-3.0 or later (https://www.gnu.org/licenses/lgpl-3.0).

from odoo.addons.portal.controllers.portal import CustomerPortal


class SmartFulfillmentPortal(CustomerPortal):
    def _prepare_sale_portal_rendering_values(self, order, access_token=None, **kwargs):
        values = super()._prepare_sale_portal_rendering_values(
            order, access_token=access_token, **kwargs
        )
        pickings = order.picking_ids.filtered(
            lambda p: p.picking_type_code == "outgoing" and p.state != "cancel"
        )
        milestones = []
        for picking in pickings:
            milestones.append(
                {
                    "picking": picking,
                    "steps": [
                        {
                            "key": "confirmed",
                            "label": "Order confirmed",
                            "done": order.state in ("sale", "done"),
                        },
                        {
                            "key": "warehouse",
                            "label": "At warehouse",
                            "done": picking.state in ("assigned", "done"),
                        },
                        {
                            "key": "in_transit",
                            "label": "In transit",
                            "done": picking.sf_shipment_status
                            in ("in_transit", "out_for_delivery", "delivered")
                            or picking.state == "done",
                        },
                        {
                            "key": "delivered",
                            "label": "Delivered",
                            "done": picking.sf_shipment_status == "delivered"
                            or picking.state == "done",
                        },
                    ],
                    "status": picking.sf_shipment_status,
                    "tracking": picking.carrier_tracking_ref,
                    "tracking_url": picking.sf_tracking_url,
                    "exception": picking.sf_shipment_status == "exception",
                }
            )
        values["sf_milestones"] = milestones
        return values
