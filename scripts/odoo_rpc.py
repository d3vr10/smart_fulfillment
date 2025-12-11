"""Session JSON-RPC helper used by seed/lang scripts (stdlib only)."""

from __future__ import annotations

import http.cookiejar
import json
import os
import urllib.request
import uuid


def connect():
    url = os.environ.get("ODOO_URL", "http://127.0.0.1:8069").rstrip("/")
    db = os.environ.get("ODOO_DB", "smart_fulfillment")
    login = os.environ.get("ODOO_USER", "admin")
    password = os.environ.get("ODOO_PASSWORD", "admin")
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def post(path, params):
        payload = {
            "jsonrpc": "2.0",
            "method": "call",
            "params": params,
            "id": str(uuid.uuid4()),
        }
        req = urllib.request.Request(
            f"{url}{path}",
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with opener.open(req, timeout=120) as res:
            data = json.loads(res.read().decode())
        if data.get("error"):
            err = data["error"]
            msg = err.get("data", {}).get("message") or err.get("message") or str(err)
            raise RuntimeError(msg)
        return data.get("result")

    session = post(
        "/web/session/authenticate",
        {"db": db, "login": login, "password": password},
    )
    uid = session.get("uid") if isinstance(session, dict) else session
    if not uid:
        raise SystemExit(f"Could not authenticate {login}@{db} on {url}")

    def kw(model, method, *args, **kwargs):
        return post(
            "/web/dataset/call_kw",
            {
                "model": model,
                "method": method,
                "args": list(args),
                "kwargs": kwargs,
            },
        )

    return kw
