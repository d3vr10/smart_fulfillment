import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ActionMenu from "../components/ActionMenu.jsx";
import CopyButton from "../components/CopyButton.jsx";
import { BusyLine, TableSkeleton, Toast } from "../components/loading.jsx";
import { postShipmentStatus, searchRead } from "../api/odoo";
import { useI18n } from "../i18n/I18nProvider.jsx";

const PAGE = 20;
const TPL = ["pending", "in_transit", "out_for_delivery", "delivered", "exception"];

function warehouseStateTone(s) {
  if (s === "done") return "ok";
  if (s === "assigned") return "info";
  if (s === "confirmed" || s === "waiting") return "warn";
  return "";
}

function tplTone(s) {
  if (s === "delivered") return "ok";
  if (s === "exception") return "bad";
  if (s === "in_transit" || s === "out_for_delivery") return "info";
  if (s === "pending") return "warn";
  return "";
}

function csvEscape(v) {
  const s = v == null ? "" : String(v);
  if (/[",\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

export default function Deliveries() {
  const { t, state } = useI18n();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [filter, setFilter] = useState("all");
  const [warehouse, setWarehouse] = useState("all");
  const [carrier, setCarrier] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  async function load() {
    const pickings = await searchRead(
      "stock.picking",
      [["picking_type_code", "=", "outgoing"], ["state", "not in", ["cancel"]]],
      [
        "name",
        "partner_id",
        "state",
        "sf_shipment_status",
        "carrier_tracking_ref",
        "carrier_id",
        "picking_type_id",
        "scheduled_date",
      ],
      { limit: 200, order: "id desc" }
    );
    const typeIds = [...new Set(pickings.map((p) => p.picking_type_id?.[0]).filter(Boolean))];
    const types = typeIds.length
      ? await searchRead("stock.picking.type", [["id", "in", typeIds]], ["warehouse_id"], {
          limit: typeIds.length,
        })
      : [];
    const typeWh = Object.fromEntries(types.map((t) => [t.id, t.warehouse_id]));
    const carrierIds = [
      ...new Set(pickings.map((p) => p.carrier_id?.[0]).filter(Boolean)),
    ];
    let carriers = [];
    if (carrierIds.length) {
      try {
        carriers = await searchRead(
          "delivery.carrier",
          [["id", "in", carrierIds]],
          ["name"],
          { limit: carrierIds.length }
        );
      } catch {
        carriers = [];
      }
    }
    const carrierName = Object.fromEntries(carriers.map((c) => [c.id, c.name]));
    setRows(
      pickings.map((p) => ({
        ...p,
        warehouse_id: typeWh[p.picking_type_id?.[0]] || false,
        carrier_name: carrierName[p.carrier_id?.[0]] || p.carrier_id?.[1] || "",
      }))
    );
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const warehouses = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      if (r.warehouse_id) map.set(r.warehouse_id[0], r.warehouse_id[1]);
    }
    return [...map.entries()];
  }, [rows]);

  const carriers = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      if (r.carrier_id) map.set(r.carrier_id[0], r.carrier_name || r.carrier_id[1]);
    }
    return [...map.entries()];
  }, [rows]);

  const counts = useMemo(() => {
    const c = { all: rows.length };
    for (const s of TPL) c[s] = 0;
    for (const r of rows) {
      const st = r.sf_shipment_status || "pending";
      c[st] = (c[st] || 0) + 1;
    }
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== "all" && (r.sf_shipment_status || "pending") !== filter) return false;
      if (warehouse !== "all" && r.warehouse_id?.[0] !== Number(warehouse)) return false;
      if (carrier === "none" && r.carrier_id) return false;
      if (carrier !== "all" && carrier !== "none" && r.carrier_id?.[0] !== Number(carrier)) return false;
      if (needle) {
        const blob = `${r.name} ${r.partner_id?.[1] || ""} ${r.carrier_tracking_ref || ""} ${r.carrier_name || ""}`.toLowerCase();
        if (!blob.includes(needle)) return false;
      }
      return true;
    });
  }, [rows, filter, warehouse, carrier, q]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const pageSafe = Math.min(page, pages);
  const slice = filtered.slice((pageSafe - 1) * PAGE, pageSafe * PAGE);

  useEffect(() => {
    setPage(1);
  }, [filter, warehouse, carrier, q]);

  async function simulate(row, status) {
    if (!status) return;
    setBusy(row.id);
    setError("");
    try {
      const ref = row.carrier_tracking_ref || `1Z-UI-${row.id}-${Date.now()}`;
      await postShipmentStatus(row.name, status, ref, t("deliveries.harborNote"));
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  async function copyRef(ref) {
    try {
      await navigator.clipboard.writeText(ref);
      setCopied(ref);
      setTimeout(() => setCopied(null), 1200);
    } catch {
      setError(t("deliveries.copyFailed"));
    }
  }

  function exportCsv() {
    const header = [
      t("deliveries.transfer"),
      t("deliveries.customer"),
      t("deliveries.whState"),
      t("deliveries.tpl"),
      t("deliveries.tracking"),
      t("deliveries.carrier"),
    ];
    const lines = [header.map(csvEscape).join(",")];
    for (const r of filtered) {
      lines.push(
        [
          r.name,
          r.partner_id?.[1] || "",
          r.state,
          r.sf_shipment_status || "",
          r.carrier_tracking_ref || "",
          r.carrier_name || r.carrier_id?.[1] || "",
        ]
          .map(csvEscape)
          .join(",")
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "harbor-deliveries.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    setToast(t("deliveries.csvReady", { n: filtered.length }));
    setTimeout(() => setToast(""), 2200);
  }

  return (
    <>
      <BusyLine show={loading} />
      <Toast>{toast}</Toast>
      <div className="top bi-top">
        <div>
          <h1>{t("deliveries.title")}</h1>
          <p className="lede">{t("deliveries.lede")}</p>
        </div>
      </div>
      {error ? <p className="err-banner">{error}</p> : null}

      <div className="filter-bar">
        <input
          className="inline-search wide"
          placeholder={t("deliveries.search")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t("deliveries.search")}
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label={t("deliveries.tpl")}
        >
          <option value="all">
            {t("deliveries.allTpl")} ({counts.all})
          </option>
          {TPL.map((id) => (
            <option key={id} value={id}>
              {state(id)} ({counts[id] || 0})
            </option>
          ))}
        </select>
        <select
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
          aria-label={t("deliveries.carrier")}
        >
          <option value="all">{t("deliveries.allCarriers")}</option>
          <option value="none">{t("deliveries.noCarrier")}</option>
          {carriers.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          value={warehouse}
          onChange={(e) => setWarehouse(e.target.value)}
          aria-label={t("deliveries.warehouse")}
        >
          <option value="all">{t("deliveries.allWarehouses")}</option>
          {warehouses.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <button className="btn ghost" type="button" onClick={exportCsv}>
          {t("deliveries.exportCsv")}
        </button>
      </div>

      <section className="panel">
        <div className="table-wrap">
          <table className="table dense queue-table">
            <thead>
              <tr>
                <th>{t("deliveries.transfer")}</th>
                <th>{t("deliveries.customer")}</th>
                <th>{t("deliveries.whState")}</th>
                <th>{t("deliveries.tpl")}</th>
                <th>{t("inspect.scheduled")}</th>
                <th>{t("deliveries.tracking")}</th>
                <th>{t("deliveries.carrier")}</th>
                <th>{t("deliveries.actions")}</th>
              </tr>
            </thead>
            {loading ? (
              <TableSkeleton cols={8} rows={8} />
            ) : (
            <tbody>
              {slice.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={`/deliveries/${r.id}`}>
                      <code className="xfer">{r.name}</code>
                    </Link>
                  </td>
                  <td>{r.partner_id?.[1] || t("common.emDash")}</td>
                  <td>
                    <span className={`chip ${warehouseStateTone(r.state)}`}>{state(r.state)}</span>
                  </td>
                  <td>
                    <span className={`chip ${tplTone(r.sf_shipment_status)}`}>
                      {state(r.sf_shipment_status)}
                    </span>
                  </td>
                  <td className="nowrap">
                    {r.scheduled_date
                      ? new Date(r.scheduled_date).toLocaleDateString()
                      : t("common.emDash")}
                  </td>
                  <td className="tracking">
                    {r.carrier_tracking_ref ? (
                      <span className="track">
                        <span className="track-ref">{r.carrier_tracking_ref}</span>
                        <CopyButton
                          copied={copied === r.carrier_tracking_ref}
                          label={t("deliveries.copy")}
                          onClick={() => copyRef(r.carrier_tracking_ref)}
                        />
                      </span>
                    ) : (
                      t("common.emDash")
                    )}
                  </td>
                  <td className="carrier" title={r.carrier_name || ""}>
                    {r.carrier_name || t("common.emDash")}
                  </td>
                  <td className="actions">
                    <ActionMenu
                      label={t("deliveries.actions")}
                      items={[
                        {
                          id: "inspect",
                          type: "link",
                          to: `/deliveries/${r.id}`,
                          label: t("deliveries.inspect"),
                        },
                        {
                          id: "view",
                          type: "href",
                          href: `http://127.0.0.1:8069/web#id=${r.id}&model=stock.picking&view_type=form`,
                          label: t("inspect.openOdoo"),
                        },
                        {
                          id: "simulate",
                          type: "group",
                          label: t("deliveries.simulate"),
                          items: TPL.map((s) => ({
                            id: s,
                            label: state(s),
                            onClick: () => simulate(r, s),
                          })),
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
        {loading ? null : (
        <footer className="pager">
          <span>
            {t("deliveries.showing", {
              from: filtered.length ? (pageSafe - 1) * PAGE + 1 : 0,
              to: Math.min(pageSafe * PAGE, filtered.length),
              total: filtered.length,
            })}
          </span>
          <div>
            {Array.from({ length: pages }, (_, i) => i + 1)
              .filter((n) => n === 1 || n === pages || Math.abs(n - pageSafe) < 3)
              .map((n, i, arr) => (
                <span key={n}>
                  {i > 0 && arr[i - 1] !== n - 1 ? " … " : null}
                  <button
                    type="button"
                    className={`pill ${pageSafe === n ? "on" : ""}`}
                    onClick={() => setPage(n)}
                  >
                    {n}
                  </button>
                </span>
              ))}
          </div>
        </footer>
        )}
      </section>
    </>
  );
}