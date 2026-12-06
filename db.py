from contextlib import contextmanager
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

DB_PATH = Path(__file__).parent / "warung.db"


@contextmanager
def get_connection(db_path: Path = DB_PATH) -> Iterator[sqlite3.Connection]:
    """Yield a SQLite connection that commits/rolls back and always closes."""
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path = DB_PATH, seed: bool = True) -> None:
    """Create database tables if missing and optionally seed initial warung data."""
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE
            );

            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                barcode TEXT DEFAULT '',
                name TEXT NOT NULL,
                category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
                cost_price INTEGER NOT NULL DEFAULT 0,
                sell_price INTEGER NOT NULL DEFAULT 0,
                stock REAL NOT NULL DEFAULT 0,
                min_stock REAL NOT NULL DEFAULT 5,
                unit TEXT NOT NULL DEFAULT 'pcs',
                is_active INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS customers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                phone TEXT DEFAULT '',
                total_debt INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                invoice_no TEXT NOT NULL UNIQUE,
                customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
                total_amount INTEGER NOT NULL,
                discount INTEGER NOT NULL DEFAULT 0,
                final_amount INTEGER NOT NULL,
                payment_method TEXT NOT NULL,
                cash_received INTEGER NOT NULL DEFAULT 0,
                change_amount INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'completed',
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS transaction_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
                product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
                product_name TEXT NOT NULL,
                qty REAL NOT NULL,
                cost_price INTEGER NOT NULL DEFAULT 0,
                sell_price INTEGER NOT NULL,
                subtotal INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS debt_payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
                transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
                amount INTEGER NOT NULL,
                type TEXT NOT NULL,
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS stock_movements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
                type TEXT NOT NULL,
                qty REAL NOT NULL,
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS shifts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                opened_at TEXT NOT NULL,
                closed_at TEXT,
                opening_cash INTEGER NOT NULL DEFAULT 0,
                expected_cash INTEGER NOT NULL DEFAULT 0,
                actual_cash INTEGER,
                note TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'open'
            );
            """
        )

        if seed:
            count = conn.execute("SELECT COUNT(*) FROM categories").fetchone()[0]
            if count == 0:
                _seed_data(conn)


def _seed_data(conn: sqlite3.Connection) -> None:
    categories = ["Sembako", "Makanan", "Minuman", "Rokok & Korek", "Kebutuhan Rumah"]
    for name in categories:
        conn.execute("INSERT INTO categories (name) VALUES (?)", (name,))

    cat_rows = {
        row["name"]: row["id"]
        for row in conn.execute("SELECT id, name FROM categories").fetchall()
    }

    products = [
        ("8998866200011", "Indomie Goreng", cat_rows["Makanan"], 2700, 3500, 48, 10, "bks"),
        ("8998866200028", "Indomie Soto Mie", cat_rows["Makanan"], 2600, 3500, 32, 10, "bks"),
        ("8992761139018", "Beras Ramos 1 Kg", cat_rows["Sembako"], 13500, 15500, 25, 5, "kg"),
        ("8992761139025", "Minyak Goreng 1 L", cat_rows["Sembako"], 15500, 18000, 18, 5, "btl"),
        ("8992761139032", "Gula Pasir 1 Kg", cat_rows["Sembako"], 15000, 17500, 14, 5, "kg"),
        ("8992761139049", "Telur Ayam Negeri", cat_rows["Sembako"], 25000, 28500, 10, 3, "kg"),
        ("8996001300114", "Kopi Kapal Api Special", cat_rows["Minuman"], 1400, 2000, 40, 10, "sch"),
        ("8992775210101", "Teh Pucuk Harum 350ml", cat_rows["Minuman"], 2800, 4000, 24, 6, "btl"),
        ("8992775210200", "Aqua Gelas 220ml", cat_rows["Minuman"], 500, 1000, 48, 12, "gl"),
        ("8999909001112", "Gudang Garam Surya 12", cat_rows["Rokok & Korek"], 23500, 26000, 15, 4, "bks"),
        ("8991002100551", "Sabun Lifebuoy Merah", cat_rows["Kebutuhan Rumah"], 3500, 4500, 12, 4, "pcs"),
        ("8991002100667", "Gas LPG 3 Kg (Isi Ulang)", cat_rows["Kebutuhan Rumah"], 18500, 22000, 4, 3, "tbg"),
    ]
    conn.executemany(
        """
        INSERT INTO products (barcode, name, category_id, cost_price, sell_price, stock, min_stock, unit)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        products,
    )

    customers = [
        ("Pak Budi (RT 03)", "6281234567890", 35000),
        ("Bu Siti (Warung Kue)", "6285678901234", 0),
        ("Mas Andi", "6289876543210", 18000),
    ]
    conn.executemany(
        "INSERT INTO customers (name, phone, total_debt) VALUES (?, ?, ?)",
        customers,
    )

    now = datetime.now().isoformat(timespec="seconds")
    conn.execute(
        "INSERT INTO debt_payments (customer_id, amount, type, note, created_at) VALUES (1, 35000, 'kasbon', 'Saldo awal kasbon', ?)",
        (now,),
    )
    conn.execute(
        "INSERT INTO debt_payments (customer_id, amount, type, note, created_at) VALUES (3, 18000, 'kasbon', 'Saldo awal kasbon', ?)",
        (now,),
    )


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def list_categories(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    rows = conn.execute("SELECT id, name FROM categories ORDER BY id").fetchall()
    return [dict(r) for r in rows]


def list_products(conn: sqlite3.Connection, include_inactive: bool = False) -> list[dict[str, Any]]:
    where = "" if include_inactive else "WHERE p.is_active = 1"
    rows = conn.execute(
        f"""
        SELECT p.*, COALESCE(c.name, 'Lainnya') AS category_name
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        {where}
        ORDER BY p.name ASC
        """
    ).fetchall()
    return [dict(r) for r in rows]


def save_product(conn: sqlite3.Connection, data: dict[str, Any]) -> dict[str, Any]:
    product_id = data.get("id")
    fields = (
        data.get("barcode", "").strip(),
        data["name"].strip(),
        data.get("category_id") or None,
        int(data.get("cost_price", 0)),
        int(data.get("sell_price", 0)),
        float(data.get("stock", 0)),
        float(data.get("min_stock", 5)),
        data.get("unit", "pcs").strip() or "pcs",
        int(data.get("is_active", 1)),
    )
    if product_id:
        conn.execute(
            """
            UPDATE products
            SET barcode=?, name=?, category_id=?, cost_price=?, sell_price=?,
                stock=?, min_stock=?, unit=?, is_active=?
            WHERE id=?
            """,
            (*fields, int(product_id)),
        )
        pid = int(product_id)
    else:
        cur = conn.execute(
            """
            INSERT INTO products (barcode, name, category_id, cost_price, sell_price, stock, min_stock, unit, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            fields,
        )
        pid = cur.lastrowid
        if fields[5] > 0:
            conn.execute(
                "INSERT INTO stock_movements (product_id, type, qty, note, created_at) VALUES (?, 'in', ?, 'Stok awal', ?)",
                (pid, fields[5], now_iso()),
            )
    row = conn.execute(
        """
        SELECT p.*, COALESCE(c.name, 'Lainnya') AS category_name
        FROM products p LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.id = ?
        """,
        (pid,),
    ).fetchone()
    return dict(row)


def adjust_stock(
    conn: sqlite3.Connection, product_id: int, delta: float, movement_type: str, note: str = ""
) -> dict[str, Any]:
    row = conn.execute("SELECT stock FROM products WHERE id = ?", (product_id,)).fetchone()
    if not row:
        raise ValueError("Produk tidak ditemukan")
    new_stock = max(0.0, float(row["stock"]) + float(delta))
    conn.execute("UPDATE products SET stock = ? WHERE id = ?", (new_stock, product_id))
    conn.execute(
        "INSERT INTO stock_movements (product_id, type, qty, note, created_at) VALUES (?, ?, ?, ?, ?)",
        (product_id, movement_type, delta, note, now_iso()),
    )
    updated = conn.execute(
        """
        SELECT p.*, COALESCE(c.name, 'Lainnya') AS category_name
        FROM products p LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.id = ?
        """,
        (product_id,),
    ).fetchone()
    return dict(updated)


def list_customers(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    rows = conn.execute("SELECT * FROM customers ORDER BY total_debt DESC, name ASC").fetchall()
    return [dict(r) for r in rows]


def create_customer(conn: sqlite3.Connection, name: str, phone: str = "") -> dict[str, Any]:
    cur = conn.execute(
        "INSERT INTO customers (name, phone, total_debt) VALUES (?, ?, 0)",
        (name.strip(), phone.strip()),
    )
    row = conn.execute("SELECT * FROM customers WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


def record_debt_payment(
    conn: sqlite3.Connection, customer_id: int, amount: int, note: str = ""
) -> dict[str, Any]:
    if amount <= 0:
        raise ValueError("Nominal pembayaran harus lebih dari 0")
    customer = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
    if not customer:
        raise ValueError("Pelanggan tidak ditemukan")
    new_debt = max(0, int(customer["total_debt"]) - int(amount))
    conn.execute("UPDATE customers SET total_debt = ? WHERE id = ?", (new_debt, customer_id))
    conn.execute(
        "INSERT INTO debt_payments (customer_id, amount, type, note, created_at) VALUES (?, ?, 'bayar', ?, ?)",
        (customer_id, int(amount), note or "Pembayaran kasbon", now_iso()),
    )
    updated = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
    return dict(updated)


def list_debt_history(conn: sqlite3.Connection, customer_id: int) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT * FROM debt_payments WHERE customer_id = ? ORDER BY id DESC LIMIT 50",
        (customer_id,),
    ).fetchall()
    return [dict(r) for r in rows]


def create_transaction(conn: sqlite3.Connection, payload: dict[str, Any]) -> dict[str, Any]:
    items = payload.get("items", [])
    if not items:
        raise ValueError("Keranjang belanja kosong")

    payment_method = payload.get("payment_method", "cash")
    if payment_method not in ("cash", "qris", "debt"):
        raise ValueError("Metode pembayaran tidak valid")

    customer_id = payload.get("customer_id")
    if payment_method == "debt" and not customer_id:
        raise ValueError("Pilih pelanggan untuk transaksi kasbon")

    discount = max(0, int(payload.get("discount", 0)))
    total_amount = 0
    prepared_items = []

    for item in items:
        qty = float(item["qty"])
        if qty <= 0:
            raise ValueError("Jumlah barang harus lebih dari 0")
        pid = item.get("product_id")
        if pid:
            prod = conn.execute("SELECT * FROM products WHERE id = ?", (int(pid),)).fetchone()
            if not prod:
                raise ValueError(f"Produk ID {pid} tidak ditemukan")
            sell_price = int(item.get("sell_price", prod["sell_price"]))
            cost_price = int(prod["cost_price"])
            name = prod["name"]
        else:
            sell_price = int(item["sell_price"])
            cost_price = int(item.get("cost_price", 0))
            name = str(item["product_name"]).strip() or "Item Manual"

        subtotal = round(qty * sell_price)
        total_amount += subtotal
        prepared_items.append(
            {
                "product_id": int(pid) if pid else None,
                "product_name": name,
                "qty": qty,
                "cost_price": cost_price,
                "sell_price": sell_price,
                "subtotal": subtotal,
            }
        )

    final_amount = max(0, total_amount - discount)
    cash_received = int(payload.get("cash_received", final_amount if payment_method == "qris" else 0))
    if payment_method == "cash":
        if cash_received < final_amount:
            raise ValueError("Uang tunai kurang dari total belanja")
        change_amount = cash_received - final_amount
    elif payment_method == "qris":
        cash_received = final_amount
        change_amount = 0
    else:
        cash_received = 0
        change_amount = 0

    created_at = now_iso()
    seq = conn.execute("SELECT COUNT(*) FROM transactions").fetchone()[0] + 1
    invoice_no = f"WRG-{datetime.now().strftime('%Y%m%d')}-{seq:04d}"

    cur = conn.execute(
        """
        INSERT INTO transactions
        (invoice_no, customer_id, total_amount, discount, final_amount, payment_method,
         cash_received, change_amount, status, note, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)
        """,
        (
            invoice_no,
            int(customer_id) if customer_id else None,
            total_amount,
            discount,
            final_amount,
            payment_method,
            cash_received,
            change_amount,
            payload.get("note", ""),
            created_at,
        ),
    )
    tx_id = cur.lastrowid

    for pitem in prepared_items:
        conn.execute(
            """
            INSERT INTO transaction_items
            (transaction_id, product_id, product_name, qty, cost_price, sell_price, subtotal)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                tx_id,
                pitem["product_id"],
                pitem["product_name"],
                pitem["qty"],
                pitem["cost_price"],
                pitem["sell_price"],
                pitem["subtotal"],
            ),
        )
        if pitem["product_id"]:
            conn.execute(
                "UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?",
                (pitem["qty"], pitem["product_id"]),
            )
            conn.execute(
                "INSERT INTO stock_movements (product_id, type, qty, note, created_at) VALUES (?, 'out', ?, ?, ?)",
                (pitem["product_id"], -pitem["qty"], f"Penjualan {invoice_no}", created_at),
            )

    if payment_method == "debt" and customer_id:
        conn.execute(
            "UPDATE customers SET total_debt = total_debt + ? WHERE id = ?",
            (final_amount, int(customer_id)),
        )
        conn.execute(
            "INSERT INTO debt_payments (customer_id, transaction_id, amount, type, note, created_at) VALUES (?, ?, ?, 'kasbon', ?, ?)",
            (int(customer_id), tx_id, final_amount, f"Belanja {invoice_no}", created_at),
        )

    return get_transaction(conn, tx_id)


def get_transaction(conn: sqlite3.Connection, tx_id: int) -> dict[str, Any]:
    tx = conn.execute(
        """
        SELECT t.*, c.name AS customer_name, c.phone AS customer_phone
        FROM transactions t
        LEFT JOIN customers c ON t.customer_id = c.id
        WHERE t.id = ?
        """,
        (tx_id,),
    ).fetchone()
    if not tx:
        raise ValueError("Transaksi tidak ditemukan")
    items = conn.execute(
        "SELECT * FROM transaction_items WHERE transaction_id = ? ORDER BY id",
        (tx_id,),
    ).fetchall()
    result = dict(tx)
    result["items"] = [dict(i) for i in items]
    return result


def list_transactions(conn: sqlite3.Connection, date_prefix: str | None = None) -> list[dict[str, Any]]:
    if date_prefix:
        rows = conn.execute(
            """
            SELECT t.*, c.name AS customer_name
            FROM transactions t
            LEFT JOIN customers c ON t.customer_id = c.id
            WHERE t.created_at LIKE ?
            ORDER BY t.id DESC LIMIT 100
            """,
            (f"{date_prefix}%",),
        ).fetchall()
    else:
        rows = conn.execute(
            """
            SELECT t.*, c.name AS customer_name
            FROM transactions t
            LEFT JOIN customers c ON t.customer_id = c.id
            ORDER BY t.id DESC LIMIT 100
            """
        ).fetchall()
    return [dict(r) for r in rows]


def get_daily_report(conn: sqlite3.Connection, date_str: str | None = None) -> dict[str, Any]:
    target_date = date_str or datetime.now().strftime("%Y-%m-%d")
    like_pattern = f"{target_date}%"

    summary = conn.execute(
        """
        SELECT
            COUNT(*) AS tx_count,
            COALESCE(SUM(final_amount), 0) AS total_omzet,
            COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN final_amount ELSE 0 END), 0) AS total_cash,
            COALESCE(SUM(CASE WHEN payment_method = 'qris' THEN final_amount ELSE 0 END), 0) AS total_qris,
            COALESCE(SUM(CASE WHEN payment_method = 'debt' THEN final_amount ELSE 0 END), 0) AS total_debt
        FROM transactions
        WHERE status = 'completed' AND created_at LIKE ?
        """,
        (like_pattern,),
    ).fetchone()

    profit_row = conn.execute(
        """
        SELECT
            COALESCE(SUM(ti.subtotal - ROUND(ti.qty * ti.cost_price)), 0) AS gross_profit
        FROM transaction_items ti
        JOIN transactions t ON ti.transaction_id = t.id
        WHERE t.status = 'completed' AND t.created_at LIKE ?
        """,
        (like_pattern,),
    ).fetchone()

    best_sellers = conn.execute(
        """
        SELECT ti.product_name, SUM(ti.qty) AS total_qty, SUM(ti.subtotal) AS total_sales
        FROM transaction_items ti
        JOIN transactions t ON ti.transaction_id = t.id
        WHERE t.status = 'completed' AND t.created_at LIKE ?
        GROUP BY ti.product_name
        ORDER BY total_qty DESC
        LIMIT 5
        """,
        (like_pattern,),
    ).fetchall()

    low_stock_count = conn.execute(
        "SELECT COUNT(*) FROM products WHERE is_active = 1 AND stock <= min_stock"
    ).fetchone()[0]

    total_receivable = conn.execute("SELECT COALESCE(SUM(total_debt), 0) FROM customers").fetchone()[0]

    # Discount reduces gross profit
    total_discount = conn.execute(
        "SELECT COALESCE(SUM(discount), 0) FROM transactions WHERE status = 'completed' AND created_at LIKE ?",
        (like_pattern,),
    ).fetchone()[0]

    return {
        "date": target_date,
        "tx_count": summary["tx_count"],
        "total_omzet": summary["total_omzet"],
        "gross_profit": max(0, int(profit_row["gross_profit"]) - int(total_discount)),
        "total_cash": summary["total_cash"],
        "total_qris": summary["total_qris"],
        "total_debt": summary["total_debt"],
        "low_stock_count": low_stock_count,
        "total_receivable": total_receivable,
        "best_sellers": [dict(r) for r in best_sellers],
    }


def get_active_shift(conn: sqlite3.Connection) -> dict[str, Any] | None:
    row = conn.execute("SELECT * FROM shifts WHERE status = 'open' ORDER BY id DESC LIMIT 1").fetchone()
    if not row:
        return None
    shift = dict(row)
    cash_sales = conn.execute(
        """
        SELECT COALESCE(SUM(final_amount), 0)
        FROM transactions
        WHERE status = 'completed' AND payment_method = 'cash' AND created_at >= ?
        """,
        (shift["opened_at"],),
    ).fetchone()[0]
    shift["cash_sales"] = cash_sales
    shift["expected_cash"] = int(shift["opening_cash"]) + int(cash_sales)
    return shift


def open_shift(conn: sqlite3.Connection, opening_cash: int, note: str = "") -> dict[str, Any]:
    active = get_active_shift(conn)
    if active:
        return active
    cur = conn.execute(
        "INSERT INTO shifts (opened_at, opening_cash, expected_cash, note, status) VALUES (?, ?, ?, ?, 'open')",
        (now_iso(), int(opening_cash), int(opening_cash), note),
    )
    return dict(conn.execute("SELECT * FROM shifts WHERE id = ?", (cur.lastrowid,)).fetchone())


def close_shift(conn: sqlite3.Connection, actual_cash: int, note: str = "") -> dict[str, Any]:
    active = get_active_shift(conn)
    if not active:
        raise ValueError("Tidak ada shift kasir yang sedang terbuka")
    conn.execute(
        """
        UPDATE shifts
        SET closed_at = ?, expected_cash = ?, actual_cash = ?, note = ?, status = 'closed'
        WHERE id = ?
        """,
        (now_iso(), int(active["expected_cash"]), int(actual_cash), note, active["id"]),
    )
    return dict(conn.execute("SELECT * FROM shifts WHERE id = ?", (active["id"],)).fetchone())
