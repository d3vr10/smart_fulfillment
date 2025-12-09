import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ActionMenu from "../components/ActionMenu.jsx";
import { searchRead } from "../api/odoo";
import { HealthBar, Scatter } from "../components/charts.jsx";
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

export default function Quotes() {
  const { t, state, margin } = useI18n();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  function load() {
    return searchRead(
      "sale.order",
      [["state", "in", ["draft", "sent", "sale"]]],
      [
        "name",
        "partner_id",
        "state",
        "date_order",
        "sf_margin_state",
        "sf_margin_percent",
        "sf_estimated_shipping",
        "sf_margin_approved",
        "sf_latest_shipment_status",
        "amount_total",
      ],
      { limit: 80, order: "id desc" }
    ).then(setRows);
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    const c = { all: rows.length, ok: 0, warn: 0, block: 0, approval: 0, pending3pl: 0 };
    for (const r of rows) {
      if (r.sf_margin_state === "ok") c.ok += 1;
      if (r.sf_margin_state === "warn") c.warn += 1;
      if (r.sf_margin_state === "block") c.block += 1;
      if (r.sf_margin_state === "block" && !r.sf_margin_approved) c.approval += 1;
      if (r.sf_latest_shipment_status === "pending") c.pending3pl += 1;
    }
    return c;
  }, [rows]);

  const avg = useMemo(() => {
    if (!rows.length) return 0;
    return rows.reduce((s, r) => s + (r.sf_margin_percent || 0), 0) / rows.length;
  }, [rows]);

  const carrierRatio = useMemo(() => {
    const tot = rows.reduce((s, r) => s + (r.amount_total || 0), 0);
    const cost = rows.reduce((s, r) => s + (r.sf_estimated_shipping || 0), 0);
    return tot ? (cost / tot) * 100 : 0;
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "ok" && r.sf_margin_state !== "ok") return false;
      if (filter === "warn" && r.sf_margin_state !== "warn") return false;
      if (filter === "block" && r.sf_margin_state !== "block") return false;
      if (filter === "approval" && !(r.sf_margin_state === "block" && !r.sf_margin_approved)) return false;
      if (filter === "pending3pl" && r.sf_latest_shipment_status !== "pending") return false;
      if (needle && !`${r.name} ${r.partner_id?.[1] || ""}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [rows, filter, q]);

  const scatterRows = shown.map((r) => {
    const total = r.amount_total || 0;
    const ship = r.sf_estimated_shipping || 0;
    return {
      name: r.name,
      x: total,
      y: total ? (ship / total) * 100 : 0,
      tone: r.sf_margin_state || "ok",
    };
  });

  function day(iso) {
    if (!iso) return t("common.emDash");
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString();
  }

  const chips = [
    { id: "all", label: t("bi.filterAll") },
    { id: "ok", label: t("bi.filterHealthy") },
    { id: "warn", label: t("bi.filterWarn") },
    { id: "block", label: t("bi.filterBlock") },
    { id: "approval", label: t("bi.filterApproval") },
    { id: "pending3pl", label: t("bi.filterPending3pl") },
  ];

  return (
    <>
      <BusyLine show={loading} />
      <div className="top bi-top">
        <div>
          <h1>{t("bi.quotesTitle")}</h1>
        </div>
        <div className="toolbar">
          <input
            className="inline-search"
            placeholder={t("bi.search")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      {error ? <p className="err-banner">{error}</p> : null}

      <div className="chips-row">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`pill ${filter === c.id ? "on" : ""}`}
            onClick={() => setFilter(c.id)}
          >
            {c.label}
            <b>{counts[c.id] ?? ""}</b>
          </button>
        ))}
      </div>

      <div className="bi-split">
        <section className="panel">
          <header className="panel-head">
            <h2>{t("bi.healthTiers")}</h2>
          </header>
          <HealthBar ok={counts.ok} warn={counts.warn} block={counts.block} t={t} />
          <p className="avg-line">
            {t("bi.avgNetMargin")} <strong>{pct(avg)}</strong>
            <span>
              {rows.length} {t("bi.totalOrders")} · {counts.block} {t("bi.blocked")}
            </span>
          </p>
        </section>
        <section className="panel">
          <header className="panel-head">
            <h2>{t("bi.carrierVsTotal")}</h2>
            <small>
              {t("bi.avgCarrierRatio")} {pct(carrierRatio)}
            </small>
          </header>
          <Scatter rows={scatterRows} avgRatio={carrierRatio} />
        </section>
      </div>

      <section className="panel">
        <header className="panel-head">
          <h2>{t("bi.quotesTable")}</h2>
        </header>
        <div className="table-wrap">
          <table className="table dense">
            <thead>
              <tr>
                <th>{t("quotes.number")}</th>
                <th>{t("inspect.ordered")}</th>
                <th>{t("quotes.customer")}</th>
                <th>{t("quotes.state")}</th>
                <th>{t("quotes.margin")}</th>
                <th>{t("bi.carrierCost")}</th>
                <th>{t("quotes.total")}</th>
                <th>{t("bi.actions")}</th>
              </tr>
            </thead>
            {loading ? (
              <TableSkeleton cols={8} rows={8} />
            ) : (
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link className="link" to={`/quotes/${r.id}`}>
                      {r.name}
                    </Link>
                  </td>
                  <td>{day(r.date_order)}</td>
                  <td>{r.partner_id?.[1]}</td>
                  <td>{state(r.state)}</td>
                  <td>
                    <span
                      className={`chip ${
                        r.sf_margin_state === "block" ? "bad" : r.sf_margin_state === "warn" ? "warn" : "ok"
                      }`}
                    >
                      {margin(r.sf_margin_state)} {pct(r.sf_margin_percent)}
                    </span>
                  </td>
                  <td className="money">{money(r.sf_estimated_shipping)}</td>
                  <td className="money">{money(r.amount_total)}</td>
                  <td className="actions">
                    <ActionMenu
                      label={t("bi.actions")}
                      items={[
                        {
                          id: "view",
                          type: "link",
                          to: `/quotes/${r.id}`,
                          label: t("bi.view"),
                        },
                        {
                          id: "odoo",
                          type: "href",
                          href: `http://127.0.0.1:8069/web#id=${r.id}&model=sale.order&view_type=form`,
                          label: t("inspect.openOdoo"),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
            )}
          </table>
        </div>
      </section>
    </>
  );
}