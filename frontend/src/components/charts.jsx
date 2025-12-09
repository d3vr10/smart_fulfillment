export function Sparkline({ values, color = "#7ee0a8" }) {
  const nums = values.filter((v) => Number.isFinite(v));
  if (nums.length < 2) return null;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const w = 120;
  const h = 42;
  const pts = nums
    .map((v, i) => {
      const x = (i / (nums.length - 1)) * w;
      const y = h - 4 - ((v - min) / span) * (h - 8);
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="2.4" points={pts} />
    </svg>
  );
}

export function ComboChart({ rows, t }) {
  if (!rows.length) return <p className="muted">{t("bi.noChart")}</p>;
  const maxCost = Math.max(1, ...rows.map((r) => r.cost));
  const maxPct = 100;
  const w = 640;
  const h = 220;
  const pad = { l: 36, r: 44, t: 16, b: 36 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const gap = innerW / rows.length;
  const barW = Math.max(8, gap * 0.46);
  const line = rows
    .map((r, i) => {
      const x = pad.l + gap * i + gap / 2;
      const y = pad.t + innerH - (Math.max(0, r.margin) / maxPct) * innerH;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg className="combo" viewBox={`0 0 ${w} ${h}`} role="img">
      {[0, 0.25, 0.5, 0.75, 1].map((g) => {
        const y = pad.t + innerH * (1 - g);
        return (
          <g key={g}>
            <line x1={pad.l} x2={w - pad.r} y1={y} y2={y} className="gridline" />
            <text x={pad.l - 6} y={y + 4} className="tick" textAnchor="end">
              {Math.round(maxPct * g)}%
            </text>
            <text x={w - pad.r + 6} y={y + 4} className="tick">
              ${Math.round(maxCost * g)}
            </text>
          </g>
        );
      })}
      {rows.map((r, i) => {
        const x = pad.l + gap * i + (gap - barW) / 2;
        const bh = (r.cost / maxCost) * innerH;
        return (
          <rect
            key={r.name}
            x={x}
            y={pad.t + innerH - bh}
            width={barW}
            height={bh}
            className="combo-bar"
            rx="4"
          />
        );
      })}
      <polyline className="combo-line" fill="none" points={line} />
      {rows.map((r, i) => {
        const x = pad.l + gap * i + gap / 2;
        const y = pad.t + innerH - (Math.max(0, r.margin) / maxPct) * innerH;
        return <circle key={`${r.name}-dot`} cx={x} cy={y} r="3.2" className="combo-dot" />;
      })}
      {rows.map((r, i) => (
        <text
          key={`${r.name}-x`}
          x={pad.l + gap * i + gap / 2}
          y={h - 8}
          className="tick"
          textAnchor="middle"
        >
          {r.name.replace(/^S0+/, "S")}
        </text>
      ))}
    </svg>
  );
}

export function Donut({ slices, center, t }) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const r = 54;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 140 140" className="donut" aria-hidden="true">
        <circle cx="70" cy="70" r={r} className="donut-track" />
        {slices.map((sl) => {
          const len = (sl.value / total) * c;
          const el = (
            <circle
              key={sl.key}
              cx="70"
              cy="70"
              r={r}
              className={`donut-seg ${sl.key}`}
              strokeDasharray={`${len} ${c - len}`}
              strokeDashoffset={-offset}
            />
          );
          offset += len;
          return el;
        })}
        <text x="70" y="66" textAnchor="middle" className="donut-num">
          {center}
        </text>
        <text x="70" y="84" textAnchor="middle" className="donut-sub">
          {t("bi.total")}
        </text>
      </svg>
      <ul className="legend">
        {slices.map((sl) => (
          <li key={sl.key}>
            <i className={sl.key} />
            <span>{sl.label}</span>
            <b>{Math.round((sl.value / total) * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HealthBar({ ok, warn, block, t }) {
  const total = Math.max(1, ok + warn + block);
  return (
    <div>
      <div className="health-track" role="img" aria-label={t("bi.healthTiers")}>
        <span className="ok" style={{ width: `${(ok / total) * 100}%` }} />
        <span className="warn" style={{ width: `${(warn / total) * 100}%` }} />
        <span className="block" style={{ width: `${(block / total) * 100}%` }} />
      </div>
      <ul className="health-key">
        <li>
          <i className="ok" /> {t("bi.healthy")} {Math.round((ok / total) * 100)}%
        </li>
        <li>
          <i className="warn" /> {t("bi.warning")} {Math.round((warn / total) * 100)}%
        </li>
        <li>
          <i className="block" /> {t("bi.blocked")} {Math.round((block / total) * 100)}%
        </li>
      </ul>
    </div>
  );
}

function moneyTick(n) {
  if (n >= 1000) return `$${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return `$${Math.round(n)}`;
}

/** Freight share (%) vs order size. Absolute $ vs $ collapses onto rate-card bands. */
export function Scatter({ rows, avgRatio = 0 }) {
  if (!rows.length) return null;
  const maxX = Math.max(1, ...rows.map((r) => r.x));
  const maxY = Math.max(1.5, ...rows.map((r) => r.y), avgRatio) * 1.15;
  const w = 420;
  const h = 220;
  const pad = { l: 36, r: 12, t: 10, b: 28 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const buckets = new Map();
  const placed = rows.map((r) => {
    const key = `${Math.round((r.x / maxX) * 40)}:${Math.round((r.y / maxY) * 24)}`;
    const n = buckets.get(key) || 0;
    buckets.set(key, n + 1);
    const jitter = n ? ((n % 2 ? 1 : -1) * Math.ceil(n / 2) * 4) : 0;
    return { ...r, jitter };
  });
  const avgY = pad.t + innerH - (Math.min(avgRatio, maxY) / maxY) * innerH;
  return (
    <svg className="scatter" viewBox={`0 0 ${w} ${h}`} role="img">
      {[0, 0.5, 1].map((g) => {
        const y = pad.t + innerH * (1 - g);
        return (
          <g key={g}>
            <line x1={pad.l} x2={w - pad.r} y1={y} y2={y} className="gridline" />
            <text x={pad.l - 6} y={y + 4} className="tick" textAnchor="end">
              {(maxY * g).toFixed(1)}%
            </text>
          </g>
        );
      })}
      {avgRatio > 0 ? (
        <line x1={pad.l} x2={w - pad.r} y1={avgY} y2={avgY} className="avg-ref" />
      ) : null}
      {placed.map((r) => {
        const x = pad.l + (r.x / maxX) * innerW;
        const y = pad.t + innerH - (r.y / maxY) * innerH;
        return (
          <circle
            key={r.name}
            cx={x}
            cy={y + r.jitter}
            r="5"
            className={`dot ${r.tone}`}
          >
            <title>
              {r.name}: {r.y.toFixed(1)}% freight · {moneyTick(r.x)}
            </title>
          </circle>
        );
      })}
      <text x={w / 2} y={h - 4} className="tick" textAnchor="middle">
        {moneyTick(0)} → {moneyTick(maxX)}
      </text>
    </svg>
  );
}