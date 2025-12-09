import { useEffect, useMemo, useState } from "react";
import { callKw, searchRead } from "../api/odoo";
import { ComboChart, Donut, Sparkline } from "../components/charts.jsx";
import { BusyLine, TableSkeleton } from "../components/loading.jsx";
import { useI18n } from "../i18n/I18nProvider.jsx";

function money(n) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString(undefined, { style: "currency", currency: "USD" });
}

function pct(n) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return `${Number(n).toFixed(1)}%`;
}

function withinDays(iso, days) {
  if (days === "all" || !iso) return true;
  const t = new Date(iso).getTime();
  return Date.now() - t <= Number(days) * 86400000;
}

export default function Floor() {
  const { t, state } = useI18n();
  const [kpis, setKpis] = useState(null);
  const [orders, setOrders] = useState([]);
  const [pos, setPos] = useState([]);
  const [q, setQ] = useState("");
  const [range, setRange] = useState("30");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  function load() {
    return Promise.all([
      callKw("stock.picking", "get_fulfillment_kpis", []),
      searchRead(
        "sale.order",
        [["state", "in", ["draft", "sent", "sale"]]],
        [
          "name",
          "partner_id",
          "state",
          "date_order",
          "amount_total",
          "sf_margin_percent",
          "sf_margin_state",
          "sf_estimated_shipping",
          "sf_latest_shipment_status",
        ],
        { limit: 80, order: "id desc" }
      ),
      searchRead(
        "purchase.order",
        [["state", "=", "draft"]],
        ["name", "amount_total", "origin"],
        { limit: 40, order: "id desc" }
      ),
    ]).then(([k, o, po]) => {
      setKpis(k);
      setOrders(o);
      setPos(po);
    });
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const scopedOrders = useMemo(
    () => orders.filter((o) => withinDays(o.date_order, range)),
    [orders, range]
  );

  const avgMargin = useMemo(() => {
    if (!scopedOrders.length) return null;
    const sum = scopedOrders.reduce((s, o) => s + (o.sf_margin_percent || 0), 0);
    return sum / scopedOrders.length;
  }, [scopedOrders]);

  const spark = scopedOrders.slice(0, 12).map((o) => o.sf_margin_percent).reverse();
  const blocked = scopedOrders.filter((o) => o.sf_margin_state === "block");
  const pendingReview = blocked.filter((o) => o.state === "draft" || o.state === "sent");

  const statusCounts = kpis?.open_by_3pl_status || {};
  const active3pl =
    (statusCounts.in_transit || 0) +
    (statusCounts.out_for_delivery || 0) +
    (statusCounts.pending || 0) +
    (statusCounts.exception || 0);

  const replenish = pos.filter((p) =>
    (p.origin || "").toLowerCase().includes("smart fulfillment")
  );
  const poSource = replenish.length ? replenish : pos;
  const poTotal = poSource.reduce((s, p) => s + (p.amount_total || 0), 0);

  const comboRows = [...scopedOrders]
    .slice(0, 12)
    .reverse()
    .map((o) => ({
      name: o.name,
      margin: o.sf_margin_percent || 0,
      cost: o.sf_estimated_shipping || 0,
    }));

  const donutSlices = [
    { key: "in_transit", label: t("state.in_transit"), value: statusCounts.in_transit || 0 },
    {
      key: "out_for_delivery",
      label: t("state.out_for_delivery"),
      value: statusCounts.out_for_delivery || 0,
    },
    { key: "delivered", label: t("state.delivered"), value: statusCounts.delivered || 0 },
    { key: "pending", label: t("state.pending"), value: statusCounts.pending || 0 },
    { key: "exception", label: t("state.exception"), value: statusCounts.exception || 0 },
  ].filter((s) => s.value > 0);

  const tableRows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return scopedOrders.filter((o) => {
      if (!needle) return true;
      return `${o.name} ${o.partner_id?.[1] || ""}`.toLowerCase().includes(needle);
    });
  }, [scopedOrders, q]);

  return (
    <>
      <BusyLine show={loading} />
      <div className="top bi-top">
        <div>
          <h1>{t("bi.floorTitle")}</h1>
          <p className="lede">{t("bi.floorLede")}</p>
        </div>
        <div className="toolbar">
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label={t("bi.range")}>
            <option value="30">{t("bi.last30")}</option>
            <option value="90">{t("bi.last90")}</option>
            <option value="all">{t("bi.allTime")}</option>
          </select>
          <button className="btn ghost" type="button" onClick={() => load().catch((e) => setError(e.message))}>
            {t("bi.refresh")}
          </button>
        </div>
      </div>
      {error ? <p className="err-banner">{error}</p> : null}

      <div className="kpi-row">
        <article className="kpi">
          <header>{t("bi.netMarginAvg")}</header>
          <div className="kpi-body">
            <em>{loading ? <span className="skel wide" /> : pct(avgMargin)}</em>
            <Sparkline values={spark} />
          </div>
          <small>{t("bi.targetHint")}</small>
        </article>
        <article className="kpi alert">
          <header>{t("bi.blockedLow")}</header>
          <em>{loading ? <span className="skel" /> : blocked.length}</em>
          <small>{t("bi.requiresApproval")}</small>
          <p className="kpi-foot">{t("bi.pendingReview", { n: pendingReview.length })}</p>
        </article>
        <article className="kpi">
          <header>{t("bi.active3pl")}</header>
          <em>{loading ? <span className="skel" /> : active3pl}</em>
          <small>
            {t("bi.shipmentMix", {
              transit: statusCounts.in_transit || 0,
              out: statusCounts.out_for_delivery || 0,
              delivered: statusCounts.delivered || 0,
            })}
          </small>
        </article>
        <article className="kpi">
          <header>{t("bi.draftPos")}</header>
          <em>
            {loading ? (
              <span className="skel" />
            ) : (
              <>
                {poSource.length} <span>{t("bi.orders")}</span>
              </>
            )}
          </em>
          <small>{money(poTotal)} {t("bi.poTotal")}</small>
        </article>
      </div>

      <div className="bi-split">
        <section className="panel">
          <header className="panel-head">
            <h2>{t("bi.marginVsCarrier")}</h2>
            <div className="legend-inline">
              <span className="swatch lime" /> {t("bi.netMargin")}
              <span className="swatch blue" /> {t("bi.carrierCost")}
            </div>
          </header>
          <ComboChart rows={comboRows} t={t} />
        </section>
        <section className="panel">
          <header className="panel-head">
            <h2>{t("bi.shipmentStatus")}</h2>
          </header>
          <Donut slices={donutSlices} center={active3pl} t={t} />
        </section>
      </div>

      <section className="panel">
        <header className="panel-head">
          <h2>{t("bi.opsTable")}</h2>
          <input
            className="inline-search"
            placeholder={t("bi.search")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </header>
        <div className="table-wrap">
          <table className="table dense">
            <thead>
              <tr>
                <th>{t("quotes.number")}</th>
                <th>{t("quotes.customer")}</th>
                <th>{t("quotes.state")}</th>
                <th>{t("quotes.margin")}</th>
                <th>{t("bi.carrierCost")}</th>
                <th>{t("deliveries.tpl")}</th>
                <th>{t("quotes.total")}</th>
              </tr>
            </thead>
            {loading ? (
              <TableSkeleton cols={7} rows={8} />
            ) : (
            <tbody>
              {tableRows.map((o) => (
                <tr key={o.id}>
                  <td>{o.name}</td>
                  <td>{o.partner_id?.[1] || t("floor.noPartner")}</td>
                  <td>{state(o.state)}</td>
                  <td>
                    <span className={`chip ${o.sf_margin_state === "block" ? "bad" : o.sf_margin_state === "warn" ? "warn" : "ok"}`}>
                      {pct(o.sf_margin_percent)}
                    </span>
                  </td>
                  <td className="money">{money(o.sf_estimated_shipping)}</td>
                  <td>{state(o.sf_latest_shipment_status) || t("common.emDash")}</td>
                  <td className="money">{money(o.amount_total)}</td>
                </tr>
              ))}
            </tbody>
            )}
          </table>
          {!loading && !tableRows.length ? <p className="muted pad">{t("floor.noMatches")}</p> : null}
        </div>
      </section>
    </>
  );
}