import { catalogs } from "./messages.js";

/** Odoo locale from authenticate / get_session_info (e.g. en_US, es_ES). */
export function odooLangFromSession(session) {
  if (!session) return null;
  return session.user_context?.lang || session.bundle_params?.lang || null;
}

/** Map browser / OS language tags to the closest Harbor catalog (pre-login). */
export function browserOdooLang() {
  const tags =
    typeof navigator !== "undefined" && navigator.languages?.length
      ? navigator.languages
      : [typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US"];

  for (const tag of tags) {
    const odooStyle = tag.replace("-", "_");
    const locale = resolveLocale(odooStyle, catalogs);
    if (locale !== "en_US" || odooStyle.toLowerCase().startsWith("en")) {
      return locale;
    }
  }
  return resolveLocale(tags[0]?.replace("-", "_") || "en_US", catalogs);
}

/** Pick the best message catalog for an Odoo lang code. */
export function resolveLocale(odooLang, catalogMap = catalogs) {
  const code = odooLang || "en_US";
  const keys = Object.keys(catalogMap);
  if (keys.includes(code)) return code;
  const short = code.split("_")[0];
  const regional = keys.find((k) => k.startsWith(`${short}_`));
  if (regional) return regional;
  if (keys.includes(short)) return short;
  return keys.includes("en_US") ? "en_US" : keys[0];
}

export function htmlLang(odooLang) {
  return (odooLang || "en_US").replace("_", "-").split("-")[0];
}