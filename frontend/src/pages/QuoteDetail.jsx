import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { searchReadFlex, writeKw } from "../api/odoo";
import { BusyLine, DetailSkeleton } from "../components/loading.jsx";
import { useI18n } from "../i18n/I18nProvider.jsx";

function money(n) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return Number(n).toLocaleString(undefined, { style: "currency", currency: "USD" });
}

function pct(n) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return `${Number(n).toFixed(1)}%`;
}

function tplTone(s) {
  if (s === "delivered") return "ok";
  if (s === "exception") return "bad";
  if (s === "in_transit" || s === "out_for_delivery") return "info";
  if (s === "pending") return "warn";
  return "";
}

export default function QuoteDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, state, margin } = useI18n();
  const [row, setRow] = useState(null);
  const [lines, setLines] = useState([]);
  const [pickings, setPickings] = useState([]);
  const [address, setAddress] = useState("");
  const [floorPct, setFloorPct] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [ask, setAsk] = useState(false);
  const waiting = !row && !error;

  async function load() {
    const orders = await searchReadFlex(
      "sale.order",
      [["id", "=", Number(id)]],
      [
        "name",
        "partner_id",
        "state",
        "date_order",
        "validity_date",
        "sf_margin_state",
        "sf_margin_percent",
        "sf_estimated_shipping",
        "sf_product_cost",
        "sf_net_profit",
        "sf_total_weight",
        "sf_shipping_zone",
        "sf_carrier_rate_id",
        "sf_margin_approved",
        "sf_margin_approval_reason",
        "sf_latest_shipment_status",
        "amount_untaxed",
        "amount_tax",
        "amount_total",
        "client_order_ref",
        "partner_shipping_id",
        "company_id",
      ],
      { limit: 1 }
    );
    const rec = orders[0] || null;
    setRow(rec);
    if (!rec) return;
    const partnerId = rec.partner_shipping_id?.[0] || rec.partner_id?.[0];
    const companyId = rec.company_id?.[0];
    const [ols, outs, partners, companies] = await Promise.all([
      searchReadFlex(
        "sale.order.line",
        [["order_id", "=", rec.id]],
        ["product_id", "product_uom_qty", "price_unit", "price_subtotal", "name", "display_type"],
        { limit: 80, order: "id" }
      ).then((rows) => rows.filter((l) => !l.display_type)),
      searchReadFlex(
        "stock.picking",
        [["sale_id", "=", rec.id], ["picking_type_code", "=", "outgoing"]],
        ["name", "state", "sf_shipment_status", "carrier_tracking_ref"],
        { limit: 20, order: "id desc" }
      ),
      partnerId
        ? searchReadFlex(
            "res.partner",
            [["id", "=", partnerId]],
            ["street", "city", "zip", "country_id"],
            { limit: 1 }
          )
        : Promise.resolve([]),
      companyId
        ? searchReadFlex(
            "res.company",
            [["id", "=", companyId]],
            ["sf_min_margin_percent"],
            { limit: 1 }
          )
        : Promise.resolve([]),
    ]);
    setLines(ols);
    setPickings(outs);
    const p = partners[0];
    setAddress(
      p
        ? [p.street, p.city, p.zip, p.country_id?.[1]].filter(Boolean).join(", ")
        : ""
    );
    setFloorPct(companies[0]?.sf_min_margin_percent ?? null);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [id]);

  async function approve() {
    if (!reason.trim() || !row) return;
    setBusy(true);
    setError("");
    try {
      await writeKw("sale.order", [row.id], {
        sf_margin_approved: true,
        sf_margin_approval_reason: reason.trim(),
      });
      setAsk(false);
      setReason("");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (waiting) {
    return (
      <>
        <BusyLine show />
        <DetailSkeleton />
      </>
    );
  }
  if (!row) {
    return (
      <div>
        <p className="err-banner">{error || t("inspect.notFound")}</p>
        <Link className="link" to="/quotes">
          {t("inspect.backQuotes")}
        </Link>
      </div>
    );
  }

  const needsApprove =
    row.sf_margin_state === "block" &&
    !row.sf_margin_approved &&
    ["draft", "sent"].includes(row.state);

  function zoneLabel(z) {
    if (z === "domestic") return t("inspect.zoneDomestic");
    if (z === "regional") return t("inspect.zoneRegional");
    if (z === "international") return t("inspect.zoneInternational");
    return z || t("common.emDash");
  }

  function stamp(iso) {
    if (!iso) return t("common.emDash");
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString();
  }

  return (
    <>
      <div className="top bi-top">
        <div>
          <button type="button" className="back-link" onClick={() => nav("/quotes")}>
            ← {t("inspect.backQuotes")}
          </button>
          <h1>{row.name}</h1>
          <p className="lede">
            {row.partner_id?.[1] || t("common.emDash")}
            {row.client_order_ref ? ` · ${row.client_order_ref}` : ""}
            {address ? ` · ${address}` : ""}
          </p>
        </div>
        <div className="toolbar">
          {needsApprove ? (
            <button className="btn lime compact" type="button" onClick={() => setAsk(true)}>
              {t("bi.approve")}
            </button>
          ) : null}
          <a
            className="btn ghost"
            href={`http://127.0.0.1:8069/web#id=${row.id}&model=sale.order&view_type=form`}
            target="_blank"
            rel="noreferrer"
          >
            {t("inspect.openOdoo")}
          </a>
        </div>
      </div>
      {error ? <p className="err-banner">{error}</p> : null}

      <dl className="kv" style={{ marginBottom: 14 }}>
        <div>
          <dt>{t("inspect.ordered")}</dt>
          <dd>{stamp(row.date_order)}</dd>
        </div>
        <div>
          <dt>{t("inspect.validity")}</dt>
          <dd>{stamp(row.validity_date)}</dd>
        </div>
        <div>
          <dt>{t("inspect.address")}</dt>
          <dd>{address || t("common.emDash")}</dd>
        </div>
      </dl>

      <div className="kpi-row inspect-kpis">
        <div className="kpi">
          <header>{t("bi.carrierCost")}</header>
          <em>{money(row.sf_estimated_shipping)}</em>
          <small>
            {row.sf_carrier_rate_id?.[1] || t("inspect.noRate")} · {row.sf_total_weight || 0} kg ·{" "}
            {zoneLabel(row.sf_shipping_zone)}
          </small>
        </div>
        <div className="kpi">
          <header>{t("inspect.productCost")}</header>
          <em>{money(row.sf_product_cost)}</em>
        </div>
        <div className="kpi">
          <header>{t("inspect.netProfit")}</header>
          <em>{money(row.sf_net_profit)}</em>
        </div>
        <div className={`kpi ${row.sf_margin_state === "block" ? "alert" : ""}`}>
          <header>{t("quotes.margin")}</header>
          <em>
            {pct(row.sf_margin_percent)}{" "}
            <span className={`chip ${row.sf_margin_state === "block" ? "bad" : row.sf_margin_state === "warn" ? "warn" : "ok"}`}>
              {margin(row.sf_margin_state)}
            </span>
          </em>
          <small>
            {t("quotes.state")}: {state(row.state)}
            {floorPct != null ? ` · ${t("inspect.floor")} ${pct(floorPct)}` : ""}
            {row.sf_latest_shipment_status
              ? ` · ${t("inspect.latestTpl")}: ${state(row.sf_latest_shipment_status)}`
              : ""}
          </small>
        </div>
      </div>

      <section className="panel">
        <header className="panel-head">
          <h2>{t("inspect.orderLines")}</h2>
        </header>
        <div className="table-wrap">
          <table className="table dense">
            <thead>
              <tr>
                <th>{t("inspect.product")}</th>
                <th>{t("inspect.qty")}</th>
                <th>{t("inspect.price")}</th>
                <th>{t("inspect.amount")}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <td>{l.product_id?.[1] || l.name}</td>
                  <td>{l.product_uom_qty}</td>
                  <td className="money">{money(l.price_unit)}</td>
                  <td className="money">{money(l.price_subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="kv totals">
          <div>
            <dt>{t("inspect.untaxed")}</dt>
            <dd>{money(row.amount_untaxed)}</dd>
          </div>
          <div>
            <dt>{t("inspect.tax")}</dt>
            <dd>{money(row.amount_tax)}</dd>
          </div>
          <div>
            <dt>{t("quotes.total")}</dt>
            <dd>
              <strong>{money(row.amount_total)}</strong>
            </dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>{t("deliveries.title")}</h2>
        </header>
        {pickings.length ? (
          <div className="table-wrap">
            <table className="table dense">
              <thead>
                <tr>
                  <th>{t("deliveries.transfer")}</th>
                  <th>{t("deliveries.whState")}</th>
                  <th>{t("deliveries.tpl")}</th>
                  <th>{t("deliveries.tracking")}</th>
                </tr>
              </thead>
              <tbody>
                {pickings.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link className="link" to={`/deliveries/${p.id}`}>
                        {p.name}
                      </Link>
                    </td>
                    <td>{state(p.state)}</td>
                    <td>
                      <span className={`chip ${tplTone(p.sf_shipment_status)}`}>
                        {state(p.sf_shipment_status)}
                      </span>
                    </td>
                    <td className="mono">{p.carrier_tracking_ref || t("common.emDash")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted pad">{t("inspect.noPickings")}</p>
        )}
      </section>

      {row.sf_margin_approved && row.sf_margin_approval_reason ? (
        <p className="muted pad">
          {t("inspect.approved")}: {row.sf_margin_approval_reason}
        </p>
      ) : null}

      {ask ? (
        <div className="modal-scrim" role="dialog" aria-modal="true">
          <form
            className="modal"
            onSubmit={(e) => {
              e.preventDefault();
              approve();
            }}
          >
            <h2>{t("bi.approveTitle", { name: row.name })}</h2>
            <p>{t("bi.approveHint")}</p>
            <textarea
              required
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("bi.approvePlaceholder")}
            />
            <div className="modal-actions">
              <button className="btn ghost" type="button" onClick={() => setAsk(false)}>
                {t("bi.cancel")}
              </button>
              <button className="btn lime" type="submit" disabled={busy}>
                {t("bi.approve")}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
