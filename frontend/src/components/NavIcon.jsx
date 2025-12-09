function Svg({ children }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="nav-ic">
      {children}
    </svg>
  );
}

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export default function NavIcon({ name }) {
  if (name === "floor") {
    return (
      <Svg>
        <rect {...stroke} x="3" y="3" width="7" height="7" rx="1.5" />
        <rect {...stroke} x="14" y="3" width="7" height="7" rx="1.5" />
        <rect {...stroke} x="3" y="14" width="7" height="7" rx="1.5" />
        <rect {...stroke} x="14" y="14" width="7" height="7" rx="1.5" />
      </Svg>
    );
  }
  if (name === "deliveries") {
    return (
      <Svg>
        <path {...stroke} d="M3 7h11v10H3z" />
        <path {...stroke} d="M14 10h4l3 3v4h-7" />
        <circle {...stroke} cx="7" cy="18" r="1.6" />
        <circle {...stroke} cx="17.5" cy="18" r="1.6" />
      </Svg>
    );
  }
  if (name === "quotes") {
    return (
      <Svg>
        <path {...stroke} d="M7 3h8l4 4v14H7z" />
        <path {...stroke} d="M15 3v5h5" />
        <path {...stroke} d="M10 12h6M10 16h6" />
      </Svg>
    );
  }
  if (name === "log") {
    return (
      <Svg>
        <path {...stroke} d="M5 5h14M5 12h14M5 19h9" />
        <circle cx="19" cy="19" r="2" fill="currentColor" />
      </Svg>
    );
  }
  return (
    <Svg>
      <path {...stroke} d="M14 5h5v5" />
      <path {...stroke} d="M19 5l-8 8" />
      <path {...stroke} d="M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5" />
    </Svg>
  );
}
