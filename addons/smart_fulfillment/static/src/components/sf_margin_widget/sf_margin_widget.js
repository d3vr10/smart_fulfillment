/** @odoo-module **/

import { Component } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { standardFieldProps } from "@web/views/fields/standard_field_props";

export class SfMarginWidget extends Component {
    static template = "smart_fulfillment.SfMarginWidget";
    static props = { ...standardFieldProps };

    get data() {
        return this.props.record.data[this.props.name] || {};
    }

    get stateClass() {
        const state = this.data.state;
        if (state === "block") {
            return "sf-margin--block";
        }
        if (state === "warn") {
            return "sf-margin--warn";
        }
        return "sf-margin--ok";
    }

    formatMoney(value) {
        const amount = Number(value || 0);
        const currency = this.data.currency || "";
        return `${amount.toFixed(2)} ${currency}`.trim();
    }
}

registry.category("fields").add("sf_margin_widget", {
    component: SfMarginWidget,
    supportedTypes: ["json"],
});
