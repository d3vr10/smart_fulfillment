import { useEffect, useState } from "react";
import { authenticate } from "../api/odoo";
import { useI18n } from "../i18n/I18nProvider.jsx";
import { odooLangFromSession } from "../i18n/lang.js";
import Warehouse from "../components/Warehouse.jsx";

const UNLOCK_MS = 1600;

export default function Login({ onAuthed, onLangKnown }) {
  const { t } = useI18n();
  const [login, setLogin] = useState("admin");
  const [password, setPassword] = useState("admin");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("form");

  useEffect(() => {
    ["/portal/bay-closed.jpg", "/portal/bay-open.jpg"].forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  async function submit(e) {
    e.preventDefault();
    if (phase !== "form") return;
    setBusy(true);
    setError("");
    try {
      const session = await authenticate(login, password);
      if (!session || !session.uid) {
        throw new Error(t("auth.noSession"));
      }
      const lang = odooLangFromSession(session);
      if (lang) onLangKnown?.(lang);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        onAuthed(session, { arriving: false });
        return;
      }
      setPhase("unlock");
      setTimeout(() => onAuthed(session, { arriving: true }), UNLOCK_MS);
    } catch (err) {
      setError(err.message || t("auth.signInFailed"));
      setBusy(false);
    }
  }

  const moving = phase === "unlock";

  return (
    <div className={`portal phase-${phase}`}>
      <Warehouse />

      {phase === "unlock" ? (
        <>
          <div className="reticle reticle-green" aria-hidden="true" />
          <div className="grant" role="status">
            {t("auth.accessGranted")}
          </div>
        </>
      ) : null}

      <p className="portal-kicker">{t("auth.portalKicker")}</p>

      <form className="dock-card" onSubmit={submit}>
        <img className="mark" src="/logo.png" alt="Smart Fulfillment" />
        <label htmlFor="login">{t("auth.username")}</label>
        <input
          id="login"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          autoComplete="username"
          disabled={moving}
        />
        <label htmlFor="password">{t("auth.password")}</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          disabled={moving}
        />
        {error ? <p className="err">{error}</p> : null}
        <button className="sign" type="submit" disabled={busy || moving}>
          {busy && phase === "form" ? t("auth.checking") : t("auth.signIn")}
        </button>
      </form>
    </div>
  );
}