import { useEffect, useMemo, useState } from "react";
import { callKw, searchRead } from "../api/odoo";
import { BusyLine, LogSkeleton } from "../components/loading.jsx";
import { useI18n } from "../i18n/I18nProvider.jsx";

function prettyJson(raw) {
  if (!raw) return "";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return String(raw);
  }
}

function httpTone(code) {
  if (!code) return "";
  if (code < 300) return "ok";
  if (code < 500) return "warn";
  return "bad";
}

function isRetrying(row) {
  return row.state === "pending" && (row.attempt_count || 0) > 0;
}

const PAGE = 25;

function stamp(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { hour12: false });
}

export default function Log() {
  const { t, state } = useI18n();
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [httpBand, setHttpBand] = useState("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const logFields = [
    "name",
    "direction",
    "state",
    "http_status",
    "picking_id",
    "write_date",
    "create_date",
    "attempt_count",
    "payload",
    "response_body",
    "error_message",
    "url",
    "attempt_history",
  ];

  function load() {
    return searchRead("sf.log", [], logFields, { limit: 200, order: "id desc" })
      .catch((e) => {
        if (!String(e.message || e).includes("attempt_history")) throw e;
        return searchRead(
          "sf.log",
          [],
          logFields.filter((f) => f !== "attempt_history"),
          { limit: 200, order: "id desc" }
        );
      })
      .then(setRows);
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    const c = { all: rows.length, trouble: 0, pending: 0, inbound: 0, outbound: 0 };
    for (const r of rows) {
      if (r.direction === "inbound") c.inbound += 1;
      if (r.direction === "outbound") c.outbound += 1;
      if (r.state === "pending") c.pending += 1;
      if (r.state === "failed" || isRetrying(r)) c.trouble += 1;
    }
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "inbound" && r.direction !== "inbound") return false;
      if (filter === "outbound" && r.direction !== "outbound") return false;
      if (filter === "pending" && r.state !== "pending") return false;
      if (filter === "trouble" && !(r.state === "failed" || isRetrying(r))) return false;
      const code = r.http_status || 0;
      if (httpBand === "2xx" && !(code >= 200 && code < 300)) return false;
      if (httpBand === "4xx" && !(code >= 400 && code < 500)) return false;
      if (httpBand === "5xx" && !(code >= 500)) return false;
      if (needle) {
        const blob = `${r.picking_id?.[1] || ""} ${r.http_status || ""} ${r.payload || ""} ${r.error_message || ""}`.toLowerCase();
        if (!blob.includes(needle)) return false;
      }
      return true;
    });
  }, [rows, filter, httpBand, q]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const pageSafe = Math.min(page, pages);
  const slice = shown.slice((pageSafe - 1) * PAGE, pageSafe * PAGE);

  useEffect(() => {
    setPage(1);
    setOpenId(null);
  }, [filter, httpBand, q]);

  function eventTitle(row) {
    return row.direction === "inbound" ? t("log.inboundTitle") : t("log.outboundTitle");
  }

  function stateLabel(row) {
    if (isRetrying(row)) {
      return t("log.retrying", { n: row.attempt_count || 0, max: 5 });
    }
    return state(row.state);
  }

  async function retry(row) {
    setBusy(row.id);
    setError("");
    try {
      await callKw("sf.log", "action_dispatch_outbound", [[row.id]]);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  const pills = [
    { id: "all", label: t("log.filterAll"), n: counts.all },
    { id: "trouble", label: t("log.filterTrouble"), n: counts.trouble, tone: "bad" },
    { id: "pending", label: t("log.filterPending"), n: counts.pending, tone: "warn" },
    { id: "inbound", label: t("log.filterInbound"), n: counts.inbound },
    { id: "outbound", label: t("log.filterOutbound"), n: counts.outbound },
  ];

  return (
    <>
      <BusyLine show={loading} />
      <div className="top bi-top">
        <div>
          <h1>{t("log.title")}</h1>
          <p className="lede">{t("log.lede")}</p>
        </div>
      </div>
      {error ? <p className="err-banner">{error}</p> : null}

      <div className="triage">
        <div className="chips-row">
          {pills.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`pill ${filter === p.id ? "on" : ""} ${p.tone || ""}`}
              onClick={() => setFilter(p.id)}
            >
              {p.tone ? <i className={`dot ${p.tone}`} /> : null}
              {p.label}
              <b>{p.n}</b>
            </button>
          ))}
        </div>
        <div className="toolbar">
          <input
            className="inline-search wide"
            placeholder={t("log.search")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="http-pills">
            {["all", "2xx", "4xx", "5xx"].map((band) => (
              <button
                key={band}
                type="button"
                className={`pill ${httpBand === band ? "on" : ""}`}
                onClick={() => setHttpBand(band)}
              >
                {band === "all" ? t("log.httpAll") : band}
              </button>
            ))}
          </div>
        </div>
      </div>

      <section className="panel log-panel">
        <div className="log-head">
          <span>{t("log.when")}</span>
          <span>{t("log.event")}</span>
          <span>{t("log.direction")}</span>
          <span>{t("log.state")}</span>
          <span>{t("log.http")}</span>
          <span>{t("log.picking")}</span>
          <span />
        </div>
        {loading ? <LogSkeleton /> : slice.map((r) => {
          const open = openId === r.id;
          const canRetry =
            r.direction === "outbound" &&
            Boolean(r.url) &&
            (r.state === "failed" || r.state === "pending");
          const history = Array.isArray(r.attempt_history) ? r.attempt_history : [];
          return (
            <article key={r.id} className={`log-row ${open ? "open" : ""} ${r.state}`}>
              <button
                type="button"
                className="log-main"
                onClick={() => setOpenId(open ? null : r.id)}
              >
                <time>{stamp(r.write_date || r.create_date)}</time>
                <strong>{eventTitle(r)}</strong>
                <span className={`chip dir ${r.direction}`}>{t(`log.${r.direction}`)}</span>
                <span className={`chip ${r.state === "failed" ? "bad" : r.state === "done" ? "ok" : "warn"}`}>
                  {stateLabel(r)}
                </span>
                <code className={`http ${httpTone(r.http_status)}`}>
                  {r.http_status || t("common.emDash")}
                </code>
                <span className="pick">{r.picking_id?.[1] || t("common.emDash")}</span>
                <span className="exp">{open ? "▴" : t("log.expand")}</span>
              </button>
              {open ? (
                <div className="log-drawer">
                  <pre>{prettyJson(r.payload) || t("log.emptyPayload")}</pre>
                  {history.length ? (
                    <ol className="attempt-list">
                      {history.map((h, i) => (
                        <li key={`${r.id}-${h.n || i}`} className={h.ok ? "ok" : "bad"}>
                          <b>{t("log.attemptN", { n: h.n || i + 1 })}</b>
                          <span>{stamp(h.at)}</span>
                          <code className={`http ${httpTone(h.http_status)}`}>
                            {h.http_status || t("common.emDash")}
                          </code>
                          <span>{h.ok ? t("state.done") : h.error || t("state.failed")}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="muted">{t("log.noHistory")}</p>
                  )}
                  {r.response_body ? (
                    <details>
                      <summary>{t("log.response")}</summary>
                      <pre>{prettyJson(r.response_body)}</pre>
                    </details>
                  ) : null}
                  <footer>
                    <span>
                      {t("log.attempts")}: {r.attempt_count || 0}/5
                      {r.url ? ` · ${r.url}` : ""}
                    </span>
                    {canRetry ? (
                      <button
                        className="btn lime compact"
                        type="button"
                        disabled={busy === r.id}
                        onClick={() => retry(r)}
                      >
                        {t("log.retryNow")}
                      </button>
                    ) : null}
                  </footer>
                </div>
              ) : null}
            </article>
          );
        })}
        {!loading && !shown.length ? <p className="muted pad">{t("log.empty")}</p> : null}
        {shown.length ? (
          <footer className="pager log-pager">
            <span>
              {t("log.showing", {
                from: (pageSafe - 1) * PAGE + 1,
                to: Math.min(pageSafe * PAGE, shown.length),
                total: shown.length,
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
                      onClick={() => {
                        setPage(n);
                        setOpenId(null);
                      }}
                    >
                      {n}
                    </button>
                  </span>
                ))}
            </div>
          </footer>
        ) : null}
      </section>
    </>
  );
}