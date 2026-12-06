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
      expenses: [],
      purchases: [],
      stock_movements: [],
      nextId: { product: 13, customer: 4, tx: 1, shift: 1, expense: 1, purchase: 1, movement: 1 },
    };
  }

  function loadDb() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const db = JSON.parse(raw);
    db.expenses = db.expenses || [];
    db.purchases = db.purchases || [];
    db.stock_movements = db.stock_movements || [];
    db.nextId = { expense: 1, purchase: 1, movement: 1, ...(db.nextId || {}) };
    return db;
  }

  function saveDb(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function enrichProduct(db, p) {
    const cat = db.categories.find((c) => c.id === p.category_id);
    return { ...p, category_name: cat ? cat.name : "Lainnya" };
  }

  function addMovement(db, product, type, qty, note) {
    db.stock_movements.push({
      id: db.nextId.movement++,
      product_id: product.id,
      product_name: product.name,
      unit: product.unit,
      type,
      qty,
      note: note || "",
      created_at: nowIso(),
    });
  }

  function resolveRange(period, startDate, endDate, dateStr) {
    if (startDate && endDate) return [startDate, endDate];
    if (dateStr && !period) return [dateStr, dateStr];
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const today = fmt(now);
    const p = (period || "daily").toLowerCase();
    if (p === "weekly") {
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1;
      const monday = new Date(now);
      monday.setDate(now.getDate() - diff);
      return [fmt(monday), today];
    }
    if (p === "monthly") {
      return [`${today.slice(0, 8)}01`, today];
    }
    if (p === "yearly") {
      return [`${today.slice(0, 4)}-01-01`, today];
    }
    const d = dateStr || today;
    return [d, d];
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
      if (prod.stock > 0) addMovement(db, prod, "in", prod.stock, "Stok awal");
      saveDb(db);
      return enrichProduct(db, prod);
    }

    if (method === "POST" && path === "/api/products/stock") {
      const prod = db.products.find((p) => p.id === Number(body.product_id));
      if (!prod) throw new Error("Produk tidak ditemukan");
      const delta = Number(body.delta || 0);
      prod.stock = Math.max(0, Number(prod.stock) + delta);
      addMovement(db, prod, delta >= 0 ? "in" : "out", delta, body.note || "Penyesuaian stok");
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

    if (method === "POST" && path === "/api/expenses") {
      const amount = Number(body.amount || 0);
      const description = String(body.description || "").trim();
      if (amount <= 0) throw new Error("Nominal pengeluaran harus lebih dari 0");
      if (!description) throw new Error("Keterangan pengeluaran wajib diisi");
      const exp = {
        id: db.nextId.expense++,
        category: String(body.category || "Operasional").trim() || "Operasional",
        description,
        amount,
        expense_date: body.expense_date || todayStr(),
        created_at: nowIso(),
      };
      db.expenses.push(exp);
      saveDb(db);
      return exp;
    }

    if (method === "POST" && path === "/api/purchases") {
      const qty = Number(body.qty || 0);
      const unitCost = Number(body.unit_cost || 0);
      if (qty <= 0 || unitCost < 0) throw new Error("Jumlah dan harga beli harus valid");
      const prod = body.product_id ? db.products.find((p) => p.id === Number(body.product_id)) : null;
      if (prod) {
        prod.stock = Number(prod.stock) + qty;
        if (unitCost > 0) prod.cost_price = unitCost;
        addMovement(db, prod, "in", qty, `Kulakan: ${body.supplier || ""}`.trim());
      }
      const pur = {
        id: db.nextId.purchase++,
        supplier: String(body.supplier || "").trim(),
        product_id: prod ? prod.id : null,
        product_name: prod ? prod.name : String(body.product_name || "Pembelian Barang").trim(),
        qty,
        unit_cost: unitCost,
        total_cost: Math.round(qty * unitCost),
        purchase_date: body.purchase_date || todayStr(),
        note: String(body.note || "").trim(),
        created_at: nowIso(),
      };
      db.purchases.push(pur);
      saveDb(db);
      return pur;
    }

    if (method === "POST" && path === "/api/transactions") {
      const items = body.items || [];
      if (!items.length) throw new Error("Keranjang belanja kosong");
      const pm = body.payment_method || "cash";
      const customerId = body.customer_id ? Number(body.customer_id) : null;
      if (pm === "debt" && !customerId) throw new Error("Pilih pelanggan untuk transaksi kasbon");

      const id = db.nextId.tx++;
      const d = todayStr().replace(/-/g, "");
      const invoiceNo = `WRG-${d}-${String(id).padStart(4, "0")}`;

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
          addMovement(db, prod, "out", -qty, `Penjualan ${invoiceNo}`);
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

      const tx = {
        id,
        invoice_no: invoiceNo,
        customer_id: customerId,
        customer_name: cust ? cust.name : null,
        customer_phone: cust ? cust.phone : null,
        cashier_name: String(body.cashier_name || "Kasir 1").trim() || "Kasir 1",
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
      const startDate = parsed.searchParams.get("start_date");
      const endDate = parsed.searchParams.get("end_date");
      const datePrefix = parsed.searchParams.get("date");
      return [...db.transactions]
        .filter((t) => {
          const td = t.created_at.slice(0, 10);
          if (startDate && endDate) return td >= startDate && td <= endDate;
          if (datePrefix) return t.created_at.startsWith(datePrefix);
          return true;
        })
        .reverse()
        .slice(0, 200);
    }

    if (method === "GET" && path.startsWith("/api/transactions/")) {
      const id = Number(path.split("/")[3]);
      const tx = db.transactions.find((t) => t.id === id);
      if (!tx) throw new Error("Transaksi tidak ditemukan");
      return tx;
    }

    if (method === "GET" && (path === "/api/reports/daily" || path === "/api/reports")) {
      const [sDate, eDate] = resolveRange(
        parsed.searchParams.get("period"),
        parsed.searchParams.get("start_date"),
        parsed.searchParams.get("end_date"),
        parsed.searchParams.get("date")
      );
      const txs = db.transactions.filter((t) => {
        const td = t.created_at.slice(0, 10);
        return t.status === "completed" && td >= sDate && td <= eDate;
      });
      let totalOmzet = 0;
      let totalCash = 0;
      let totalQris = 0;
      let totalDebt = 0;
      let grossProfit = 0;
      const sellerMap = {};
      const productQtyMap = {};
      const cashierMap = {};

      for (const t of txs) {
        totalOmzet += t.final_amount;
        if (t.payment_method === "cash") totalCash += t.final_amount;
        if (t.payment_method === "qris") totalQris += t.final_amount;
        if (t.payment_method === "debt") totalDebt += t.final_amount;
        grossProfit -= t.discount;

        const cname = t.cashier_name || "Kasir 1";
        if (!cashierMap[cname]) cashierMap[cname] = { cashier_name: cname, tx_count: 0, total_omzet: 0 };
        cashierMap[cname].tx_count += 1;
        cashierMap[cname].total_omzet += t.final_amount;

        for (const i of t.items) {
          grossProfit += i.subtotal - Math.round(i.qty * i.cost_price);
          if (!sellerMap[i.product_name]) {
            sellerMap[i.product_name] = { product_name: i.product_name, total_qty: 0, total_sales: 0 };
          }
          sellerMap[i.product_name].total_qty += i.qty;
          sellerMap[i.product_name].total_sales += i.subtotal;
          if (i.product_id) {
            productQtyMap[i.product_id] = (productQtyMap[i.product_id] || 0) + i.qty;
          }
        }
      }

      const expenses = [...db.expenses]
        .filter((e) => e.expense_date >= sDate && e.expense_date <= eDate)
        .reverse();
      const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

      const purchases = [...db.purchases]
        .filter((p) => p.purchase_date >= sDate && p.purchase_date <= eDate)
        .reverse();
      const totalPurchases = purchases.reduce((s, p) => s + Number(p.total_cost), 0);

      const stockMovements = [...db.stock_movements]
        .filter((m) => {
          const md = m.created_at.slice(0, 10);
          return md >= sDate && md <= eDate;
        })
        .reverse()
        .slice(0, 100);

      const cashVariances = [...db.shifts]
        .filter((s) => s.status === "closed" && s.opened_at.slice(0, 10) >= sDate && s.opened_at.slice(0, 10) <= eDate)
        .map((s) => ({ ...s, variance: Number(s.actual_cash ?? 0) - Number(s.expected_cash ?? 0) }))
        .reverse();

      const leastSellers = db.products
        .filter((p) => p.is_active === 1)
        .map((p) => ({
          product_name: p.name,
          stock: p.stock,
          unit: p.unit,
          total_qty: productQtyMap[p.id] || 0,
        }))
        .sort((a, b) => a.total_qty - b.total_qty || a.product_name.localeCompare(b.product_name))
        .slice(0, 5);

      return {
        date: sDate,
        start_date: sDate,
        end_date: eDate,
        tx_count: txs.length,
        total_omzet: totalOmzet,
        gross_profit: grossProfit,
        total_expenses: totalExpenses,
        net_profit: grossProfit - totalExpenses,
        total_purchases: totalPurchases,
        total_cash: totalCash,
        total_qris: totalQris,
        total_debt: totalDebt,
        low_stock_count: db.products.filter((p) => p.is_active === 1 && p.stock <= p.min_stock).length,
        total_receivable: db.customers.reduce((s, c) => s + Number(c.total_debt), 0),
        best_sellers: Object.values(sellerMap).sort((a, b) => b.total_qty - a.total_qty).slice(0, 5),
        least_sellers: leastSellers,
        cashier_performance: Object.values(cashierMap).sort((a, b) => b.total_omzet - a.total_omzet),
        expenses,
        purchases,
        stock_movements: stockMovements,
        cash_variances: cashVariances,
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
        cashier_name: String(body.cashier_name || "Kasir 1").trim() || "Kasir 1",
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
