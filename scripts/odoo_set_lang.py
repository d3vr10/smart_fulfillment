#!/usr/bin/env python3
"""Activate ODOO_LANG and set it on admin + company partner. XML-RPC."""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from odoo_rpc import connect  # noqa: E402


def main():
    lang = (os.environ.get("ODOO_LANG") or "es_ES").strip()
    kw = connect()
    ids = kw(
        "res.lang",
        "search",
        [["code", "=", lang]],
        context={"active_test": False},
    )
    if not ids:
        raise SystemExit(f"Unknown language code {lang}")
    active = kw("res.lang", "search", [["code", "=", lang], ["active", "=", True]])
    if not active:
        try:
            wiz = kw("base.language.install", "create", {"lang_ids": [(6, 0, ids)]})
        except Exception:
            wiz = kw("base.language.install", "create", {"lang": lang, "overwrite": False})
        kw("base.language.install", "lang_install", [wiz])
    admin = kw("res.users", "search", [["login", "=", "admin"]], limit=1)
    if not admin:
        admin = kw("ir.model.data", "check_object_reference", "base", "user_admin")
        # check_object_reference returns (model, id)
        if isinstance(admin, (list, tuple)):
            admin = [admin[1]]
    kw("res.users", "write", admin, {"lang": lang})
    companies = kw("res.company", "search", [], limit=1)
    if companies:
        partner = kw("res.company", "read", companies, ["partner_id"])[0]["partner_id"]
        if partner:
            kw("res.partner", "write", [partner[0]], {"lang": lang})
    print(f"[sf-lang] admin + company lang -> {lang}")


if __name__ == "__main__":
    main()
