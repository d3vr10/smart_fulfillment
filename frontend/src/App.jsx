import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { sessionInfo, setRpcLang } from "./api/odoo";
import { I18nProvider } from "./i18n/I18nProvider.jsx";
import { browserOdooLang, odooLangFromSession } from "./i18n/lang.js";
import Login from "./pages/Login.jsx";
import Shell from "./components/Shell.jsx";
import Floor from "./pages/Floor.jsx";
import Deliveries from "./pages/Deliveries.jsx";
import Quotes from "./pages/Quotes.jsx";
import QuoteDetail from "./pages/QuoteDetail.jsx";
import PickingDetail from "./pages/PickingDetail.jsx";
import Log from "./pages/Log.jsx";
import { useI18n } from "./i18n/I18nProvider.jsx";

function BootSplash() {
  const { t } = useI18n();
  return (
    <div className="login">
      <p className="muted">{t("common.connecting")}</p>
    </div>
  );
}

function applySessionLang(session) {
  const lang = odooLangFromSession(session) || "en_US";
  setRpcLang(lang);
  return lang;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [uiLang, setUiLang] = useState(browserOdooLang);
  const [arriving, setArriving] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    sessionInfo()
      .then((info) => {
        if (info && info.uid) {
          setSession(info);
          setUiLang(applySessionLang(info));
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  function onAuthed(info, opts) {
    setUiLang(applySessionLang(info));
    setArriving(Boolean(opts?.arriving));
    setSession(info);
  }

  useEffect(() => {
    if (!arriving) return undefined;
    const id = setTimeout(() => setArriving(false), 800);
    return () => clearTimeout(id);
  }, [arriving]);

  function onLogout() {
    setArriving(false);
    setSession(null);
    const browser = browserOdooLang();
    setUiLang(browser);
    setRpcLang(browser);
  }

  if (!ready) {
    return (
      <I18nProvider odooLang={uiLang}>
        <BootSplash />
      </I18nProvider>
    );
  }

  return (
    <I18nProvider odooLang={uiLang}>
      {!session ? (
        <Login
          onLangKnown={setUiLang}
          onAuthed={onAuthed}
        />
      ) : (
        <Shell session={session} arriving={arriving} onLogout={onLogout}>
          <Routes>
            <Route path="/" element={<Floor />} />
            <Route path="/deliveries" element={<Deliveries />} />
            <Route path="/deliveries/:id" element={<PickingDetail />} />
            <Route path="/quotes" element={<Quotes />} />
            <Route path="/quotes/:id" element={<QuoteDetail />} />
            <Route path="/log" element={<Log />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Shell>
      )}
    </I18nProvider>
  );
}