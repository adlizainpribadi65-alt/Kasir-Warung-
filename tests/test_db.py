import tempfile
import unittest
from pathlib import Path

import db


class TestKasirWarungDB(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_warung.db"
        db.init_db(self.db_path, seed=True)

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_seed_and_cash_transaction(self) -> None:
        with db.get_connection(self.db_path) as conn:
            products = db.list_products(conn)
            self.assertGreaterEqual(len(products), 10)
            indomie = next(p for p in products if "Indomie Goreng" in p["name"])
            initial_stock = indomie["stock"]

            tx = db.create_transaction(
                conn,
                {
                    "items": [{"product_id": indomie["id"], "qty": 3, "sell_price": indomie["sell_price"]}],
                    "discount": 500,
                    "payment_method": "cash",
                    "cash_received": 20000,
                },
            )
            self.assertEqual(tx["final_amount"], 10000)
            self.assertEqual(tx["change_amount"], 10000)

            updated = next(p for p in db.list_products(conn) if p["id"] == indomie["id"])
            self.assertEqual(updated["stock"], initial_stock - 3)

            report = db.get_daily_report(conn)
            self.assertEqual(report["tx_count"], 1)
            self.assertEqual(report["total_omzet"], 10000)
            # 3 * (3500 - 2700) - 500 discount = 1900
            self.assertEqual(report["gross_profit"], 1900)

    def test_kasbon_and_payment(self) -> None:
        with db.get_connection(self.db_path) as conn:
            cust = db.create_customer(conn, "Pak Joko", "628111222333")
            self.assertEqual(cust["total_debt"], 0)

            db.create_transaction(
                conn,
                {
                    "items": [{"product_id": None, "product_name": "Kopi Hitam", "qty": 2, "sell_price": 4000}],
                    "payment_method": "debt",
                    "customer_id": cust["id"],
                },
            )
            customers = db.list_customers(conn)
            joko = next(c for c in customers if c["id"] == cust["id"])
            self.assertEqual(joko["total_debt"], 8000)

            after_pay = db.record_debt_payment(conn, cust["id"], 5000, "Cicil")
            self.assertEqual(after_pay["total_debt"], 3000)

    def test_shift_open_and_close(self) -> None:
        with db.get_connection(self.db_path) as conn:
            opened = db.open_shift(conn, 100000, "Pagi")
            self.assertEqual(opened["status"], "open")

            db.create_transaction(
                conn,
                {
                    "items": [{"product_id": None, "product_name": "Air", "qty": 1, "sell_price": 3000}],
                    "payment_method": "cash",
                    "cash_received": 5000,
                },
            )
            active = db.get_active_shift(conn)
            self.assertEqual(active["expected_cash"], 103000)

            closed = db.close_shift(conn, 103000, "Pas")
            self.assertEqual(closed["status"], "closed")
            self.assertEqual(closed["actual_cash"], 103000)

    def test_full_reports_expenses_purchases_and_variance(self) -> None:
        with db.get_connection(self.db_path) as conn:
            products = db.list_products(conn)
            indomie = next(p for p in products if "Indomie Goreng" in p["name"])

            db.open_shift(conn, 50000, "Shift Pagi", cashier_name="Siti")
            db.create_transaction(
                conn,
                {
                    "items": [{"product_id": indomie["id"], "qty": 5, "sell_price": 3500}],
                    "payment_method": "cash",
                    "cash_received": 20000,
                    "cashier_name": "Siti",
                },
            )
            db.close_shift(conn, 66500, "Kurang 1000")

            db.record_expense(conn, {"category": "Operasional", "description": "Plastik", "amount": 2000})
            db.record_purchase(
                conn,
                {"product_id": indomie["id"], "supplier": "Agen Maju", "qty": 10, "unit_cost": 2700},
            )

            rep = db.get_period_report(conn, period="monthly")
            self.assertEqual(rep["total_omzet"], 17500)
            self.assertEqual(rep["gross_profit"], 4000)
            self.assertEqual(rep["total_expenses"], 2000)
            self.assertEqual(rep["net_profit"], 2000)
            self.assertEqual(rep["total_purchases"], 27000)
            self.assertTrue(len(rep["least_sellers"]) > 0)
            self.assertEqual(rep["cashier_performance"][0]["cashier_name"], "Siti")
            self.assertEqual(rep["cash_variances"][0]["variance"], -1000)
            self.assertTrue(len(rep["stock_movements"]) >= 2)

    def test_user_auth_and_session(self) -> None:
        with db.get_connection(self.db_path) as conn:
            # Default admin seeded
            admin = db.login_user(conn, "admin", "admin123")
            self.assertEqual(admin["user"]["username"], "admin")
            self.assertIsNotNone(db.get_session_user(conn, admin["token"]))

            reg = db.register_user(conn, "kasirbaru", "rahasia123", "Warung Maju")
            self.assertEqual(reg["user"]["warung_name"], "Warung Maju")

            db.logout_user(conn, reg["token"])
            self.assertIsNone(db.get_session_user(conn, reg["token"]))


if __name__ == "__main__":
    unittest.main()
