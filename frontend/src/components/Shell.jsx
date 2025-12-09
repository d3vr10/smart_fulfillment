import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { destroySession } from "../api/odoo";
import { useI18n } from "../i18n/I18nProvider.jsx";
import NavIcon from "./NavIcon.jsx";
import Warehouse from "./Warehouse.jsx";

export default function Shell({ session, arriving, onLogout, children }) {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const accountRef = useRef(null);
  const name = session?.name || session?.username || t("shell.operator");
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const links = [
    { to: "/", label: t("nav.floor"), icon: "floor" },
    { to: "/deliveries", label: t("nav.deliveries"), icon: "deliveries" },
    { to: "/quotes", label: t("nav.quotes"), icon: "quotes" },
    { to: "/log", label: t("nav.log"), icon: "log" },
  ];

  useEffect(() => {
    if (!menuOpen) return undefined;
    function onDoc(e) {
      if (!accountRef.current?.contains(e.target)) setMenuOpen(false);
    }
    function onKey(e) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function logout() {
    setMenuOpen(false);
    try {
      await destroySession();
    } catch {
      /* still leave */
    }
    onLogout();
  }

  return (
    <div className={`app-bg ${arriving ? "from-portal" : ""}`}>
      {arriving ? (
        <div className="portal phase-land">
          <Warehouse />
        </div>
      ) : null}
      <div className={`stage ${arriving ? "land" : ""}`}>
        <aside className="rail">
          <div className="brand">
            <img src="/logo.png" alt="" width={48} height={48} />
            <strong>{t("shell.harbor")}</strong>
          </div>
          <nav>
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                <NavIcon name={l.icon} />
                <span>{l.label}</span>
              </NavLink>
            ))}
            <a href="http://127.0.0.1:8069/web" target="_blank" rel="noreferrer">
              <NavIcon name="odoo" />
              <span>{t("nav.openOdoo")}</span>
            </a>
          </nav>
          <div className={`account ${menuOpen ? "open" : ""}`} ref={accountRef}>
            {menuOpen ? (
              <div className="account-menu" role="menu">
                <button
                  type="button"
                  className="account-menu-item"
                  role="menuitem"
                  onClick={logout}
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
                    />
                  </svg>
                  {t("shell.signOut")}
                </button>
              </div>
            ) : null}
            <button
              type="button"
              className="account-id"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <div className="who-avatar" aria-hidden="true">
                {initials}
              </div>
              <div className="who-meta">
                <span className="who-name" title={name}>
                  {name}
                </span>
                <small title={session?.db || "smart_fulfillment"}>
                  {session?.db || "smart_fulfillment"}
                </small>
              </div>
            </button>
          </div>
        </aside>
        <section className="main">{children}</section>
      </div>
    </div>
  );
}