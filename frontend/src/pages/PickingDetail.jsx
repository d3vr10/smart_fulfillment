import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import CopyButton from "../components/CopyButton.jsx";
import { BusyLine, DetailSkeleton } from "../components/loading.jsx";
import { postShipmentStatus, searchReadFlex } from "../api/odoo";
import { useI18n } from "../i18n/I18nProvider.jsx";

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

function stamp(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { hour12: false });
}

export default function PickingDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, state } = useI18n();
  const [row, setRow] = useState(null);
  const [moves, setMoves] = useState([]);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const waiting = !row && !error;

  async function load() {
    const pickings = await searchReadFlex(
      "stock.picking",
      [["id", "=", Number(id)]],
      [
        "name",
        "partner_id",
        "state",
        "sf_shipment_status",
        "sf_last_status_at",
        "sf_tracking_url",
        "carrier_tracking_ref",
        "carrier_id",
        "scheduled_date",
        "origin",
        "picking_type_id",
        "sale_id",
        "shipping_weight",
        "weight",
        "products_availability",
      ],
      { limit: 1 }
    );
    const rec = pickings[0] || null;
    setRow(rec);
    if (!rec) return;
    const [lines, events] = await Promise.all([
      searchReadFlex(
        "stock.move",
        [["picking_id", "=", rec.id]],
        ["product_id", "product_uom_qty", "quantity", "product_uom"],
        { limit: 80, order: "id" }
      ),
      searchReadFlex(
        "sf.log",
        [["picking_id", "=", rec.id]],
        ["direction", "state", "http_status", "write_date", "error_message"],
        { limit: 12, order: "id desc" }
      ).catch(() => []),
    ]);
    setMoves(lines);
    setLogs(events);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [id]);

  async function copyRef(ref) {
    try {
      await navigator.clipboard.writeText(ref);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      setError(t("deliveries.copyFailed"));
    }
  }

  async function simulate(status) {
    if (!status || !row) return;
    setBusy(true);
    setError("");
    try {
      const ref = row.carrier_tracking_ref || `1Z-UI-${row.id}-${Date.now()}`;
      await postShipmentStatus(row.name, status, ref, t("deliveries.harborNote"));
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
        <Link className="link" to="/deliveries">
          {t("inspect.backDeliveries")}
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="top bi-top">
        <div>
          <button type="button" className="back-link" onClick={() => nav("/deliveries")}>
            ← {t("inspect.backDeliveries")}
          </button>
          <h1>
            <code className="xfer">{row.name}</code>
          </h1>
          <p className="lede">{row.partner_id?.[1] || t("common.emDash")}</p>
        </div>
        <div className="toolbar">
          <select
            className="sim-select"
            disabled={busy}
            value=""
            aria-label={t("deliveries.simulate")}
            onChange={(e) => {
              const v = e.target.value;
              e.target.value = "";
              simulate(v);
            }}
          >
            <option value="">{t("deliveries.simulate")}</option>
            {TPL.map((s) => (
              <option key={s} value={s}>
                {state(s)}
              </option>
            ))}
          </select>
          <a
            className="btn ghost"
            href={`http://127.0.0.1:8069/web#id=${row.id}&model=stock.picking&view_type=form`}
            target="_blank"
            rel="noreferrer"
          >
            {t("inspect.openOdoo")}
          </a>
        </div>
      </div>
      {error ? <p className="err-banner">{error}</p> : null}

      <section className="panel">
        <dl className="kv">
          <div>
            <dt>{t("deliveries.whState")}</dt>
            <dd>
              <span className={`chip ${warehouseStateTone(row.state)}`}>{state(row.state)}</span>
            </dd>
          </div>
          <div>
            <dt>{t("deliveries.tpl")}</dt>
            <dd>
              <span className={`chip ${tplTone(row.sf_shipment_status)}`}>
                {state(row.sf_shipment_status)}
              </span>
            </dd>
          </div>
          <div>
            <dt>{t("inspect.lastTpl")}</dt>
            <dd>{stamp(row.sf_last_status_at)}</dd>
          </div>
          <div>
            <dt>{t("inspect.scheduled")}</dt>
            <dd>{stamp(row.scheduled_date)}</dd>
          </div>
          <div>
            <dt>{t("deliveries.tracking")}</dt>
            <dd>
              {row.carrier_tracking_ref ? (
                <span className="track">
                  <span className="track-ref">{row.carrier_tracking_ref}</span>
                  <CopyButton
                    copied={copied}
                    label={t("deliveries.copy")}
                    onClick={() => copyRef(row.carrier_tracking_ref)}
                  />
                </span>
              ) : (
                t("common.emDash")
              )}
            </dd>
          </div>
          <div>
            <dt>{t("inspect.availability")}</dt>
            <dd>{row.products_availability || t("common.emDash")}</dd>
          </div>
          <div>
            <dt>{t("inspect.weight")}</dt>
            <dd>{row.shipping_weight || row.weight || t("common.emDash")}</dd>
          </div>
          <div>
            <dt>{t("inspect.trackUrl")}</dt>
            <dd>
              {row.sf_tracking_url ? (
                <a className="link" href={row.sf_tracking_url} target="_blank" rel="noreferrer">
                  {row.sf_tracking_url}
                </a>
              ) : (
                t("common.emDash")
              )}
            </dd>
          </div>
          <div>
            <dt>{t("deliveries.carrier")}</dt>
            <dd>{row.carrier_id?.[1] || t("common.emDash")}</dd>
          </div>
          <div>
            <dt>{t("inspect.origin")}</dt>
            <dd>
              {row.sale_id ? (
                <Link className="link" to={`/quotes/${row.sale_id[0]}`}>
                  {row.sale_id[1]}
                </Link>
              ) : (
                row.origin || t("common.emDash")
              )}
            </dd>
          </div>
          <div>
            <dt>{t("inspect.operation")}</dt>
            <dd>{row.picking_type_id?.[1] || t("common.emDash")}</dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>{t("inspect.operations")}</h2>
        </header>
        <div className="table-wrap">
          <table className="table dense">
            <thead>
              <tr>
                <th>{t("inspect.product")}</th>
                <th>{t("inspect.demand")}</th>
                <th>{t("inspect.qty")}</th>
              </tr>
            </thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td>{m.product_id?.[1]}</td>
                  <td>{m.product_uom_qty}</td>
                  <td>{m.quantity ?? t("common.emDash")}</td>
                </tr>
              ))}
              {!moves.length ? (
                <tr>
                  <td colSpan={3} className="muted">
                    {t("inspect.noLines")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>{t("inspect.relatedLogs")}</h2>
        </header>
        {logs.length ? (
          <div className="table-wrap">
            <table className="table dense">
              <thead>
                <tr>
                  <th>{t("log.when")}</th>
                  <th>{t("log.direction")}</th>
                  <th>{t("log.state")}</th>
                  <th>{t("log.http")}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>{stamp(l.write_date)}</td>
                    <td>{t(`log.${l.direction}`)}</td>
                    <td>{state(l.state)}</td>
                    <td className="mono">{l.http_status || t("common.emDash")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted pad">{t("log.empty")}</p>
        )}
      </section>
    </>
  );
}
