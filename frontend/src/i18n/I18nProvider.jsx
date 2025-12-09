import { createContext, useContext, useEffect, useMemo } from "react";
import { catalogs } from "./messages.js";
import { htmlLang, resolveLocale } from "./lang.js";

const I18nContext = createContext(null);

function getPath(obj, path) {
  return path.split(".").reduce((acc, part) => (acc ? acc[part] : undefined), obj);
}

function interpolate(template, vars) {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
    vars[key] !== undefined ? String(vars[key]) : `{{${key}}}`
  );
}

export function I18nProvider({ odooLang, children }) {
  const locale = resolveLocale(odooLang, catalogs);
  const messages = catalogs[locale];

  const api = useMemo(
    () => ({
      locale,
      odooLang: odooLang || locale,
      t(path, vars) {
        const raw = getPath(messages, path);
        if (typeof raw !== "string") return path;
        return interpolate(raw, vars);
      },
      state(value) {
        if (!value) return "";
        const key = `state.${value}`;
        return getPath(messages, key) || String(value).replaceAll("_", " ");
      },
      margin(value) {
        if (!value) return "";
        return getPath(messages, `margin.${value}`) || value;
      },
    }),
    [locale, messages, odooLang]
  );

  useEffect(() => {
    document.documentElement.lang = htmlLang(api.odooLang);
  }, [api.odooLang]);

  return <I18nContext.Provider value={api}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}