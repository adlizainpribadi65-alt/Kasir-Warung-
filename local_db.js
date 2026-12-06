(function () {
  const STORAGE_KEY = "warung_pos_db_v1";

  function nowIso() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return (
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
      `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    );
  }

  function todayStr() {
    return nowIso().slice(0, 10);
  }

  function createSeedDb() {
    const categories = [
      { id: 1, name: "Sembako" },
      { id: 2, name: "Makanan" },
      { id: 3, name: "Minuman" },
      { id: 4, name: "Rokok & Korek" },
      { id: 5, name: "Kebutuhan Rumah" },
    ];
    const products = [
      { id: 1, barcode: "8998866200011", name: "Indomie Goreng", category_id: 2, cost_price: 2700, sell_price: 3500, stock: 48, min_stock: 10, unit: "bks", is_active: 1 },
      { id: 2, barcode: "8998866200028", name: "Indomie Soto Mie", category_id: 2, cost_price: 2600, sell_price: 3500, stock: 32, min_stock: 10, unit: "bks", is_active: 1 },
      { id: 3, barcode: "8992761139018", name: "Beras Ramos 1 Kg", category_id: 1, cost_price: 13500, sell_price: 15500, stock: 25, min_stock: 5, unit: "kg", is_active: 1 },
      { id: 4, barcode: "8992761139025", name: "Minyak Goreng 1 L", category_id: 1, cost_price: 15500, sell_price: 18000, stock: 18, min_stock: 5, unit: "btl", is_active: 1 },
      { id: 5, barcode: "8992761139032", name: "Gula Pasir 1 Kg", category_id: 1, cost_price: 15000, sell_price: 17500, stock: 14, min_stock: 5, unit: "kg", is_active: 1 },
      { id: 6, barcode: "8992761139049", name: "Telur Ayam Negeri", category_id: 1, cost_price: 25000, sell_price: 28500, stock: 10, min_stock: 3, unit: "kg", is_active: 1 },
      { id: 7, barcode: "8996001300114", name: "Kopi Kapal Api Special", category_id: 3, cost_price: 1400, sell_price: 2000, stock: 40, min_stock: 10, unit: "sch", is_active: 1 },
      { id: 8, barcode: "8992775210101", name: "Teh Pucuk Harum 350ml", category_id: 3, cost_price: 2800, sell_price: 4000, stock: 24, min_stock: 6, unit: "btl", is_active: 1 },
      { id: 9, barcode: "8992775210200", name: "Aqua Gelas 220ml", category_id: 3, cost_price: 500, sell_price: 1000, stock: 48, min_stock: 12, unit: "gl", is_active: 1 },
      { id: 10, barcode: "8999909001112", name: "Gudang Garam Surya 12", category_id: 4, cost_price: 23500, sell_price: 26000, stock: 15, min_stock: 4, unit: "bks", is_active: 1 },
      { id: 11, barcode: "8991002100551", name: "Sabun Lifebuoy Merah", category_id: 5, cost_price: 3500, sell_price: 4500, stock: 12, min_stock: 4, unit: "pcs", is_active: 1 },
      { id: 12, barcode: "8991002100667", name: "Gas LPG 3 Kg (Isi Ulang)", category_id: 5, cost_price: 18500, sell_price: 22000, stock: 4, min_stock: 3, unit: "tbg", is_active: 1 },
    ];
    const customers = [
      { id: 1, name: "Pak Budi (RT 03)", phone: "6281234567890", total_debt: 35000 },
      { id: 2, name: "Bu Siti (Warung Kue)", phone: "6285678901234", total_debt: 0 },
      { id: 3, name: "Mas Andi", phone: "6289876543210", total_debt: 18000 },
    ];
    return {
      categories,
      products,
      customers,
      transactions: [],
      shifts: [],
      nextId: { product: 13, customer: 4, tx: 1, shift: 1 },
    };
  }

  function loadDb() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
  }

  function saveDb(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function enrichProduct(db, p) {
    const cat = db.categories.find((c) => c.id === p.category_id);
    return { ...p, category_name: cat ? cat.name : "Lainnya" };
  }

  window.localApi = async function (url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const parsed = new URL(url, "http://localhost");
    const path = parsed.pathname;
    const body = options.body ? JSON.parse(options.body) : {};
    const db = loadDb();

    if (method === "GET" && path === "/api/categories") {
      return db.categories;
    }

    if (method === "GET" && path === "/api/products") {
      const includeAll = parsed.searchParams.get("all") === "1";
      return db.products
        .filter((p) => includeAll || p.is_active === 1)
        .map((p) => enrichProduct(db, p))
        .sort((a, b) => a.name.localeCompare(b.name));
    }

    if (method === "POST" && path === "/api/products") {
      if (body.id) {
        const idx = db.products.findIndex((p) => p.id === Number(body.id));
        if (idx === -1) throw new Error("Produk tidak ditemukan");
        db.products[idx] = {
          ...db.products[idx],
          barcode: String(body.barcode || "").trim(),
          name: String(body.name || "").trim(),
          category_id: body.category_id ? Number(body.category_id) : null,
          cost_price: Number(body.cost_price || 0),
          sell_price: Number(body.sell_price || 0),
          stock: Number(body.stock || 0),
          min_stock: Number(body.min_stock || 5),
          unit: String(body.unit || "pcs").trim() || "pcs",
        };
        saveDb(db);
        return enrichProduct(db, db.products[idx]);
      }
      const prod = {
        id: db.nextId.product++,
        barcode: String(body.barcode || "").trim(),
        name: String(body.name || "").trim(),
        category_id: body.category_id ? Number(body.category_id) : null,
        cost_price: Number(body.cost_price || 0),
        sell_price: Number(body.sell_price || 0),
        stock: Number(body.stock || 0),
        min_stock: Number(body.min_stock || 5),
        unit: String(body.unit || "pcs").trim() || "pcs",
        is_active: 1,
      };
      db.products.push(prod);
      saveDb(db);
      return enrichProduct(db, prod);
    }

    if (method === "POST" && path === "/api/products/stock") {
      const prod = db.products.find((p) => p.id === Number(body.product_id));
      if (!prod) throw new Error("Produk tidak ditemukan");
      prod.stock = Math.max(0, Number(prod.stock) + Number(body.delta || 0));
      saveDb(db);
      return enrichProduct(db, prod);
    }

    if (method === "GET" && path === "/api/customers") {
      return [...db.customers].sort((a, b) => b.total_debt - a.total_debt || a.name.localeCompare(b.name));
    }

    if (method === "POST" && path === "/api/customers") {
      const cust = {
        id: db.nextId.customer++,
        name: String(body.name || "").trim(),
        phone: String(body.phone || "").trim(),
        total_debt: 0,
      };
      db.customers.push(cust);
      saveDb(db);
      return cust;
    }

    if (method === "POST" && path === "/api/customers/pay") {
      const cust = db.customers.find((c) => c.id === Number(body.customer_id));
      if (!cust) throw new Error("Pelanggan tidak ditemukan");
      const amount = Number(body.amount || 0);
      if (amount <= 0) throw new Error("Nominal pembayaran harus lebih dari 0");
      cust.total_debt = Math.max(0, Number(cust.total_debt) - amount);
      saveDb(db);
      return cust;
    }

    if (method === "POST" && path === "/api/transactions") {
      const items = body.items || [];
      if (!items.length) throw new Error("Keranjang belanja kosong");
      const pm = body.payment_method || "cash";
      const customerId = body.customer_id ? Number(body.customer_id) : null;
      if (pm === "debt" && !customerId) throw new Error("Pilih pelanggan untuk transaksi kasbon");

      let totalAmount = 0;
      const preparedItems = items.map((item) => {
        const qty = Number(item.qty);
        let prod = null;
        if (item.product_id) {
          prod = db.products.find((p) => p.id === Number(item.product_id));
        }
        const sellPrice = Number(item.sell_price ?? (prod ? prod.sell_price : 0));
        const costPrice = prod ? Number(prod.cost_price) : Number(item.cost_price || 0);
        const subtotal = Math.round(qty * sellPrice);
        totalAmount += subtotal;
        if (prod) {
          prod.stock = Math.max(0, Number(prod.stock) - qty);
        }
        return {
          product_id: prod ? prod.id : null,
          product_name: prod ? prod.name : String(item.product_name || "Item Manual"),
          qty,
          cost_price: costPrice,
          sell_price: sellPrice,
          subtotal,
        };
      });

      const discount = Math.max(0, Number(body.discount || 0));
      const finalAmount = Math.max(0, totalAmount - discount);
      let cashReceived = Number(body.cash_received || 0);
      let changeAmount = 0;
      if (pm === "cash") {
        if (cashReceived < finalAmount) throw new Error("Uang tunai kurang dari total belanja");
        changeAmount = cashReceived - finalAmount;
      } else if (pm === "qris") {
        cashReceived = finalAmount;
      } else {
        cashReceived = 0;
      }

      const cust = customerId ? db.customers.find((c) => c.id === customerId) : null;
      if (pm === "debt" && cust) {
        cust.total_debt += finalAmount;
      }

      const id = db.nextId.tx++;
      const d = todayStr().replace(/-/g, "");
      const tx = {
        id,
        invoice_no: `WRG-${d}-${String(id).padStart(4, "0")}`,
        customer_id: customerId,
        customer_name: cust ? cust.name : null,
        customer_phone: cust ? cust.phone : null,
        total_amount: totalAmount,
        discount,
        final_amount: finalAmount,
        payment_method: pm,
        cash_received: cashReceived,
        change_amount: changeAmount,
        status: "completed",
        created_at: nowIso(),
        items: preparedItems,
      };
      db.transactions.push(tx);
      saveDb(db);
      return tx;
    }

    if (method === "GET" && path === "/api/transactions") {
      const datePrefix = parsed.searchParams.get("date");
      return [...db.transactions]
        .filter((t) => !datePrefix || t.created_at.startsWith(datePrefix))
        .reverse()
        .slice(0, 100);
    }

    if (method === "GET" && path.startsWith("/api/transactions/")) {
      const id = Number(path.split("/")[3]);
      const tx = db.transactions.find((t) => t.id === id);
      if (!tx) throw new Error("Transaksi tidak ditemukan");
      return tx;
    }

    if (method === "GET" && path === "/api/reports/daily") {
      const targetDate = parsed.searchParams.get("date") || todayStr();
      const txs = db.transactions.filter(
        (t) => t.status === "completed" && t.created_at.startsWith(targetDate)
      );
      let totalOmzet = 0;
      let totalCash = 0;
      let totalQris = 0;
      let totalDebt = 0;
      let grossProfit = 0;
      const sellerMap = {};

      for (const t of txs) {
        totalOmzet += t.final_amount;
        if (t.payment_method === "cash") totalCash += t.final_amount;
        if (t.payment_method === "qris") totalQris += t.final_amount;
        if (t.payment_method === "debt") totalDebt += t.final_amount;
        grossProfit -= t.discount;
        for (const i of t.items) {
          grossProfit += i.subtotal - Math.round(i.qty * i.cost_price);
          if (!sellerMap[i.product_name]) {
            sellerMap[i.product_name] = { product_name: i.product_name, total_qty: 0, total_sales: 0 };
          }
          sellerMap[i.product_name].total_qty += i.qty;
          sellerMap[i.product_name].total_sales += i.subtotal;
        }
      }

      return {
        date: targetDate,
        tx_count: txs.length,
        total_omzet: totalOmzet,
        gross_profit: Math.max(0, grossProfit),
        total_cash: totalCash,
        total_qris: totalQris,
        total_debt: totalDebt,
        low_stock_count: db.products.filter((p) => p.is_active === 1 && p.stock <= p.min_stock).length,
        total_receivable: db.customers.reduce((s, c) => s + Number(c.total_debt), 0),
        best_sellers: Object.values(sellerMap)
          .sort((a, b) => b.total_qty - a.total_qty)
          .slice(0, 5),
      };
    }

    if (method === "GET" && path === "/api/shift") {
      const active = [...db.shifts].reverse().find((s) => s.status === "open");
      if (!active) return null;
      const cashSales = db.transactions
        .filter((t) => t.status === "completed" && t.payment_method === "cash" && t.created_at >= active.opened_at)
        .reduce((s, t) => s + t.final_amount, 0);
      return { ...active, cash_sales: cashSales, expected_cash: active.opening_cash + cashSales };
    }

    if (method === "POST" && path === "/api/shift/open") {
      const existing = [...db.shifts].reverse().find((s) => s.status === "open");
      if (existing) return existing;
      const shift = {
        id: db.nextId.shift++,
        opened_at: nowIso(),
        closed_at: null,
        opening_cash: Number(body.opening_cash || 0),
        expected_cash: Number(body.opening_cash || 0),
        actual_cash: null,
        note: body.note || "",
        status: "open",
      };
      db.shifts.push(shift);
      saveDb(db);
      return shift;
    }

    if (method === "POST" && path === "/api/shift/close") {
      const active = [...db.shifts].reverse().find((s) => s.status === "open");
      if (!active) throw new Error("Tidak ada shift kasir yang sedang terbuka");
      const cashSales = db.transactions
        .filter((t) => t.status === "completed" && t.payment_method === "cash" && t.created_at >= active.opened_at)
        .reduce((s, t) => s + t.final_amount, 0);
      active.closed_at = nowIso();
      active.expected_cash = active.opening_cash + cashSales;
      active.actual_cash = Number(body.actual_cash || 0);
      active.note = body.note || "";
      active.status = "closed";
      saveDb(db);
      return active;
    }

    throw new Error("Endpoint tidak ditemukan");
  };
})();
