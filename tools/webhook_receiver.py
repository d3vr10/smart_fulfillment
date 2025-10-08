#!/usr/bin/env python3
"""Minimal 3PL webhook sink for local demos. stdlib only."""
from http.server import BaseHTTPRequestHandler, HTTPServer
import datetime
import json

HOST = "0.0.0.0"
PORT = 8080
RECEIVED = []


class Handler(BaseHTTPRequestHandler):
    def _json(self, code, payload):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._json(200, {"ok": True, "count": len(RECEIVED), "events": RECEIVED[-20:]})

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length).decode("utf-8") if length else ""
        try:
            data = json.loads(raw) if raw else {}
        except json.JSONDecodeError:
            data = {"raw": raw}
        event = {
            "at": datetime.datetime.utcnow().isoformat() + "Z",
            "path": self.path,
            "payload": data,
        }
        RECEIVED.append(event)
        print(json.dumps(event), flush=True)
        self._json(200, {"received": True})

    def log_message(self, fmt, *args):
        print("%s - %s" % (self.address_string(), fmt % args), flush=True)


if __name__ == "__main__":
    print("Webhook mock listening on %s:%s" % (HOST, PORT), flush=True)
    HTTPServer((HOST, PORT), Handler).serve_forever()
