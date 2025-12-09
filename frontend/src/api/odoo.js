const DB = "smart_fulfillment";

let rpcLang = "en_US";

/** Sync JSON-RPC context.lang with the signed-in Odoo user (user_context.lang). */
export function setRpcLang(odooLang) {
  rpcLang = odooLang || "en_US";
}

export function getRpcLang() {
  return rpcLang;
}

async function rpc(url, params) {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "call",
      params,
      id: Date.now(),
    }),
  });
  const data = await res.json();
  if (data.error) {
    const msg =
      data.error.data?.message || data.error.message || "Odoo request failed";
    throw new Error(msg);
  }
  return data.result;
}

export function authenticate(login, password) {
  return rpc("/web/session/authenticate", { db: DB, login, password }).then((session) => {
    const lang = session?.user_context?.lang || session?.bundle_params?.lang;
    if (lang) setRpcLang(lang);
    return session;
  });
}

export function sessionInfo() {
  return rpc("/web/session/get_session_info", {});
}

export function destroySession() {
  return rpc("/web/session/destroy", {});
}

export function callKw(model, method, args = [], kwargs = {}) {
  const context = { lang: rpcLang, ...(kwargs.context || {}) };
  return rpc("/web/dataset/call_kw", {
    model,
    method,
    args,
    kwargs: { ...kwargs, context },
  });
}

export function searchRead(model, domain, fields, extra = {}) {
  return callKw(model, "search_read", [domain], {
    fields,
    limit: extra.limit ?? 40,
    order: extra.order,
  });
}

/** Drop unknown fields from the request and retry (Odoo 18 vs 20 field drift). */
export async function searchReadFlex(model, domain, fields, extra = {}) {
  let current = [...fields];
  for (let i = 0; i < 8; i += 1) {
    try {
      return await searchRead(model, domain, current, extra);
    } catch (e) {
      const match = String(e.message || e).match(/Invalid field ['"]([^'"]+)['"]/);
      if (!match || !current.includes(match[1])) throw e;
      current = current.filter((f) => f !== match[1]);
    }
  }
  return searchRead(model, domain, current, extra);
}

export function writeKw(model, ids, values) {
  return callKw(model, "write", [ids, values]);
}

export async function postShipmentStatus(pickingName, status, trackingRef, note) {
  const res = await fetch("/api/v1/shipment/status", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": "SF-DEMO-TOKEN-0001",
    },
    body: JSON.stringify({
      picking_name: pickingName,
      status,
      tracking_ref: trackingRef,
      note,
    }),
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}
