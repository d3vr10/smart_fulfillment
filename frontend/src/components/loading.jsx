export function BusyLine({ show }) {
  if (!show) return null;
  return <div className="busy-line" aria-hidden="true" />;
}

export function TableSkeleton({ cols = 7, rows = 8 }) {
  return (
    <tbody>
      {Array.from({ length: rows }, (_, i) => (
        <tr key={i} className="skel-row">
          {Array.from({ length: cols }, (_, j) => (
            <td key={j}>
              <span className={`skel ${j === 0 ? "wide" : ""}`} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

export function Toast({ children }) {
  if (!children) return null;
  return (
    <div className="toast" role="status">
      {children}
    </div>
  );
}

export function LogSkeleton({ rows = 8 }) {
  return Array.from({ length: rows }, (_, i) => (
    <article key={i} className="log-row skel-log" aria-hidden="true">
      <div className="log-main">
        <span className="skel" />
        <span className="skel wide" />
        <span className="skel chip-w" />
        <span className="skel chip-w" />
        <span className="skel" />
        <span className="skel" />
        <span />
      </div>
    </article>
  ));
}

export function DetailSkeleton() {
  return (
    <div className="detail-skel" aria-hidden="true">
      <span className="skel wide" />
      <span className="skel" />
      <div className="detail-skel-grid">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="skel" />
        ))}
      </div>
    </div>
  );
}
