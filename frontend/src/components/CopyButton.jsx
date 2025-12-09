export function CopyGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect
        x="8"
        y="8"
        width="12"
        height="12"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      />
      <path
        d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      />
    </svg>
  );
}

export default function CopyButton({ copied, label, onClick }) {
  return (
    <button type="button" className="icon-btn" title={label} aria-label={label} onClick={onClick}>
      {copied ? <span className="copied">✓</span> : <CopyGlyph />}
    </button>
  );
}
