# Kasir Warung POS

Aplikasi kasir (*Point of Sale*) dan pembukuan sederhana berbasis web lokal (*offline-first*) yang dirancang khusus untuk kebutuhan warung di Indonesia.

## Fitur Utama
- **Layar Kasir (POS):** Pencarian cepat & scan barcode, filter kategori, item manual, tahan/panggil pesanan (*hold*), diskon, dan kalkulator kembalian cepat.
- **Metode Pembayaran:** Tunai, QRIS / Transfer, dan **Kasbon (Hutang Pelanggan)**.
- **Produk & Stok:** Kelola harga modal (HPP), harga jual, satuan (`pcs`, `kg`, `bks`, dll.), peringatan stok menipis, dan penyesuaian stok.
- **Buku Kasbon:** Catat piutang pelanggan, cicilan/pelunasan, dan tombol pengingat tagihan via WhatsApp.
- **Laporan & Shift:** Ringkasan omzet harian, estimasi laba kotor, produk terlaris, riwayat transaksi, cetak struk thermal 58mm, dan Buka/Tutup Shift Kasir.

## Cara Menjalankan
Aplikasi ini menggunakan Python 3 standar + SQLite (tanpa perlu instalasi dependensi eksternal).

```bash
python server.py
```

Lalu buka browser dan akses:
`http://localhost:8080`

## Pengujian
```bash
python -m unittest discover -s tests -v
```
