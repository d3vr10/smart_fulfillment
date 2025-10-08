/** @odoo-module **/

import { Component, onWillStart, useState } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
export class SfKpiDashboard extends Component {
    static template = "smart_fulfillment.SfKpiDashboard";
    static props = { "*": true };

    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.state = useState({
            loading: true,
            kpis: {
                pickings_by_state: {},
                open_by_3pl_status: {},
                delayed_outgoing: 0,
                quotes_by_margin: {},
            },
        });
        onWillStart(async () => {
            await this.refresh();
        });
    }

    async refresh() {
        this.state.loading = true;
        this.state.kpis = await this.orm.call("stock.picking", "get_fulfillment_kpis", []);
        this.state.loading = false;
    }

    openPickings() {
        this.action.doAction("stock.action_picking_tree_outgoing");
    }

    openQuotes() {
        this.action.doAction("sale.action_quotations_with_onboarding");
    }

    count(map, key) {
        return (map && map[key]) || 0;
    }

    marginCount(key) {
        const row = this.state.kpis.quotes_by_margin[key];
        return row ? row.count : 0;
    }
}

registry.category("actions").add("smart_fulfillment.kpi_dashboard", SfKpiDashboard);
