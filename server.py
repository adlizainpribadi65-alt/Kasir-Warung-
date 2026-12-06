import json
import mimetypes
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import db

STATIC_DIR = Path(__file__).parent
ALLOWED_STATIC = {"index.html", "styles.css", "app.js", "local_db.js", "cloud_sync.js"}


class WarungHandler(BaseHTTPRequestHandler):
    """HTTP handler serving static frontend assets and SQLite-backed JSON APIs."""

    def log_message(self, format: str, *args) -> None:
        # Keep console output concise
        pass

    def _send_json(self, status: int, payload: object) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length == 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def _serve_static(self, rel_path: str) -> None:
        clean = rel_path.lstrip("/") or "index.html"
        if clean not in ALLOWED_STATIC:
            clean = "index.html"
        target = STATIC_DIR / clean
        mime_type, _ = mimetypes.guess_type(str(target))
        content = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime_type or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if not path.startswith("/api/"):
            self._serve_static(path)
            return

        try:
            with db.get_connection() as conn:
                if path == "/api/categories":
                    self._send_json(200, db.list_categories(conn))
                elif path == "/api/products":
                    include_inactive = qs.get("all", ["0"])[0] == "1"
                    self._send_json(200, db.list_products(conn, include_inactive))
                elif path == "/api/customers":
                    self._send_json(200, db.list_customers(conn))
                elif path.startswith("/api/customers/") and path.endswith("/history"):
                    cid = int(path.split("/")[3])
                    self._send_json(200, db.list_debt_history(conn, cid))
                elif path == "/api/transactions":
                    date_prefix = qs.get("date", [None])[0]
                    start_date = qs.get("start_date", [None])[0]
                    end_date = qs.get("end_date", [None])[0]
                    self._send_json(200, db.list_transactions(conn, date_prefix, start_date, end_date))
                elif path.startswith("/api/transactions/"):
                    tx_id = int(path.split("/")[3])
                    self._send_json(200, db.get_transaction(conn, tx_id))
                elif path == "/api/reports/daily":
                    date_str = qs.get("date", [None])[0]
                    self._send_json(200, db.get_daily_report(conn, date_str))
                elif path == "/api/reports":
                    self._send_json(
                        200,
                        db.get_period_report(
                            conn,
                            period=qs.get("period", [None])[0],
                            start_date=qs.get("start_date", [None])[0],
                            end_date=qs.get("end_date", [None])[0],
                            date_str=qs.get("date", [None])[0],
                        ),
                    )
                elif path == "/api/shift":
                    self._send_json(200, db.get_active_shift(conn))
                elif path == "/api/auth/me":
                    auth = self.headers.get("Authorization", "")
                    token = auth.replace("Bearer ", "").strip()
                    user = db.get_session_user(conn, token)
                    if not user:
                        self._send_json(401, {"error": "Sesi tidak valid"})
                    else:
                        self._send_json(200, {"user": user})
                else:
                    self._send_json(404, {"error": "Endpoint tidak ditemukan"})
        except ValueError as err:
            self._send_json(400, {"error": str(err)})
        except Exception as err:
            self._send_json(500, {"error": str(err)})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        try:
            data = self._read_json()
            with db.get_connection() as conn:
                if path == "/api/auth/register":
                    res = db.register_user(conn, data["username"], data["password"], data.get("warung_name", "Warung Berkah"))
                    self._send_json(200, res)
                elif path == "/api/auth/login":
                    res = db.login_user(conn, data["username"], data["password"])
                    self._send_json(200, res)
                elif path == "/api/auth/logout":
                    auth = self.headers.get("Authorization", "")
                    db.logout_user(conn, auth.replace("Bearer ", "").strip())
                    self._send_json(200, {"ok": True})
                elif path == "/api/products":
                    self._send_json(200, db.save_product(conn, data))
                elif path == "/api/products/stock":
                    res = db.adjust_stock(
                        conn,
                        int(data["product_id"]),
                        float(data["delta"]),
                        data.get("type", "adjustment"),
                        data.get("note", ""),
                    )
                    self._send_json(200, res)
                elif path == "/api/customers":
                    res = db.create_customer(conn, data["name"], data.get("phone", ""))
                    self._send_json(200, res)
                elif path == "/api/customers/pay":
                    res = db.record_debt_payment(
                        conn,
                        int(data["customer_id"]),
                        int(data["amount"]),
                        data.get("note", ""),
                    )
                    self._send_json(200, res)
                elif path == "/api/transactions":
                    self._send_json(200, db.create_transaction(conn, data))
                elif path == "/api/expenses":
                    self._send_json(200, db.record_expense(conn, data))
                elif path == "/api/purchases":
                    self._send_json(200, db.record_purchase(conn, data))
                elif path == "/api/shift/open":
                    res = db.open_shift(
                        conn,
                        int(data.get("opening_cash", 0)),
                        data.get("note", ""),
                        data.get("cashier_name", "Kasir 1"),
                    )
                    self._send_json(200, res)
                elif path == "/api/shift/close":
                    res = db.close_shift(conn, int(data.get("actual_cash", 0)), data.get("note", ""))
                    self._send_json(200, res)
                else:
                    self._send_json(404, {"error": "Endpoint tidak ditemukan"})
        except ValueError as err:
            self._send_json(400, {"error": str(err)})
        except Exception as err:
            self._send_json(500, {"error": str(err)})


def run(host: str = "0.0.0.0", port: int = 8080) -> None:
    db.init_db()
    server = ThreadingHTTPServer((host, port), WarungHandler)
    print(f"Kasir Warung berjalan di http://localhost:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer dihentikan.")
        server.server_close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    run(port=port)
