const state = {
  categories: [],
  products: [],
  customers: [],
  cart: [],
  selectedCategory: "all",
  paymentMethod: "cash",
  selectedCustomerId: null,
  activeShift: null,
  activeCashier: localStorage.getItem("warung_cashier_name") || "Kasir 1",
  reportPeriod: "daily",
  heldCarts: JSON.parse(localStorage.getItem("warung_held_carts") || "[]"),
};

const fmtRp = (num) => "Rp " + Number(num || 0).toLocaleString("id-ID");
const fmtNum = (num) => Number(num || 0).toLocaleString("id-ID");

const esc = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function toast(msg, isError = false) {
  const el = document.createElement("div");
  el.className = "toast" + (isError ? " error" : "");
  el.textContent = msg;
  document.getElementById("toast-container").appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

const IS_STATIC_HOST =
  window.location.hostname.endsWith("github.io") ||
  window.location.protocol === "file:";

async function runLocalWithSync(url, options = {}) {
  const result = await window.localApi(url, options);
  const method = (options.method || "GET").toUpperCase();
  if (method === "POST" && window.cloudSync?.getSession()) {
    window.cloudSync.pushToCloud().catch(() => {});
  }
  return result;
}

async function api(url, options = {}) {
  if (IS_STATIC_HOST && typeof window.localApi === "function") {
    return runLocalWithSync(url, options);
  }
  try {
    const token = localStorage.getItem("warung_local_token");
    const res = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...options,
    });
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new Error("STATIC_FALLBACK");
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Terjadi kesalahan");
    return data;
  } catch (err) {
    if (
      typeof window.localApi === "function" &&
      (err.message === "STATIC_FALLBACK" || err instanceof TypeError)
    ) {
      return runLocalWithSync(url, options);
    }
    throw err;
  }
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function switchTab(tab) {
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".top-pill").forEach((b) => b.classList.toggle("active", b.dataset.nav === tab));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tab}`));
  document.getElementById("drawer-backdrop").classList.add("hidden");
  if (tab === "reports") loadReports();
}

function switchPosMode(mode) {
  document.querySelectorAll(".mode-tab").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  document.getElementById("mode-products-view").classList.toggle("hidden", mode !== "products");
  document.getElementById("mode-barcode-view").classList.toggle("hidden", mode !== "barcode");
  document.getElementById("mode-manual-view").classList.toggle("hidden", mode !== "manual");
  if (mode === "barcode") {
    setTimeout(() => document.getElementById("barcode-direct-input").focus(), 40);
  }
}

function getCategoryVisual(categoryName) {
  const name = (categoryName || "").toLowerCase();
  if (name.includes("sembako")) {
    return {
      cls: "cat-sembako",
      svg: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none"><path d="M6 7h12l1.2 13H4.8L6 7z" fill="#fbbf24" stroke="#b45309" stroke-width="1.6"/><path d="M9 7a3 3 0 0 1 6 0" stroke="#b45309" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    };
  }
  if (name.includes("makanan")) {
    return {
      cls: "cat-makanan",
      svg: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none"><path d="M4 12h16a7 7 0 0 1-16 0z" fill="#fb923c" stroke="#c2410c" stroke-width="1.6"/><path d="M8 9l1.5-3M12 9V5M16 9l-1.5-3" stroke="#c2410c" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    };
  }
  if (name.includes("minuman")) {
    return {
      cls: "cat-minuman",
      svg: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none"><path d="M7 7h10l-1.2 12H8.2L7 7z" fill="#38bdf8" stroke="#0369a1" stroke-width="1.6"/><path d="M12 7l2-3.5h2" stroke="#0369a1" stroke-width="1.7" stroke-linecap="round"/></svg>`,
    };
  }
  if (name.includes("rokok")) {
    return {
      cls: "cat-rokok",
      svg: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none"><rect x="3" y="10" width="18" height="6" rx="1.2" fill="#cbd5e1" stroke="#334155" stroke-width="1.6"/><rect x="16" y="10" width="5" height="6" fill="#f59e0b" stroke="#334155" stroke-width="1.4"/><path d="M18 4c0 2-2 2-2 4" stroke="#64748b" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    };
  }
  return {
    cls: "cat-rumah",
    svg: `<svg width="32" height="32" viewBox="0 0 24 24" fill="none"><rect x="4" y="7" width="16" height="13" rx="2" fill="#5eead4" stroke="#0f766e" stroke-width="1.6"/><path d="M8 7V4h8v3" stroke="#0f766e" stroke-width="1.6"/></svg>`,
  };
}

async function loadInitialData() {
  const [categories, products, customers, shift] = await Promise.all([
    api("/api/categories"),
    api("/api/products"),
    api("/api/customers"),
    api("/api/shift"),
  ]);
  state.categories = categories;
  state.products = products;
  state.customers = customers;
  state.activeShift = shift;

  renderCategories();
  renderPosProducts();
  renderProductsTable();
  renderCustomersTable();
  renderShiftButton();
  updateHoldBadge();
  updateLowStockBadge();
}

function updateLowStockBadge() {
  const lowCount = state.products.filter((p) => p.stock <= p.min_stock).length;
  const badge = document.getElementById("low-stock-badge");
  badge.textContent = lowCount;
  badge.classList.toggle("hidden", lowCount === 0);
}

/* ---------- POS CATALOG & BILL ---------- */
function renderCategories() {
  const wrap = document.getElementById("pos-categories");
  const pills = [{ id: "all", name: "Semua kategori" }, ...state.categories];
  wrap.innerHTML = pills
    .map(
      (c) =>
        `<button class="cat-pill ${String(state.selectedCategory) === String(c.id) ? "active" : ""}" data-cat="${c.id}">${esc(c.name)}</button>`
    )
    .join("");
  const current = pills.find((c) => String(c.id) === String(state.selectedCategory));
  document.getElementById("active-cat-label").textContent = current ? current.name : "Semua kategori";
}

function renderPosProducts() {
  const q = document.getElementById("pos-search").value.trim().toLowerCase();
  const filtered = state.products.filter((p) => {
    const matchCat =
      state.selectedCategory === "all" ||
      String(p.category_id) === String(state.selectedCategory);
    const matchQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.barcode && p.barcode.toLowerCase().includes(q));
    return matchCat && matchQ;
  });

  const grid = document.getElementById("pos-product-grid");
  if (!filtered.length) {
    grid.innerHTML = `<div style="color:#fff;padding:1rem;">Tidak ada produk yang cocok.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((p) => {
      const isLow = p.stock <= p.min_stock;
      const vis = getCategoryVisual(p.category_name);
      return `
        <button class="product-card ${p.stock <= 0 ? "out-of-stock" : ""}" data-add-prod="${p.id}">
          <span class="prod-corner ${isLow ? "low" : ""}"></span>
          <div>
            <div class="prod-visual ${vis.cls}">${vis.svg}</div>
            <div class="prod-name">${esc(p.name)}</div>
          </div>
          <div class="prod-bottom">
            <span class="prod-stock-mini">${p.stock} ${esc(p.unit)}</span>
            <span class="prod-price">${fmtNum(p.sell_price)}</span>
          </div>
        </button>
      `;
    })
    .join("");
}

function addToCart(product) {
  const existing = state.cart.find((item) => item.product_id === product.id);
  if (existing) {
    existing.qty += 1;
  } else {
    state.cart.push({
      product_id: product.id,
      product_name: product.name,
      sell_price: product.sell_price,
      cost_price: product.cost_price,
      qty: 1,
    });
  }
  renderCart();
}

function addManualToCart(name, price, qty) {
  state.cart.push({
    product_id: null,
    product_name: name,
    sell_price: Number(price),
    cost_price: 0,
    qty: Number(qty),
  });
  renderCart();
}

function getCartTotals() {
  const subtotal = state.cart.reduce(
    (sum, item) => sum + Math.round(item.qty * item.sell_price),
    0
  );
  const discount = Math.max(
    0,
    Number(document.getElementById("cart-discount").value || 0)
  );
  const total = Math.max(0, subtotal - discount);
  return { subtotal, discount, total };
}

function renderCart() {
  const container = document.getElementById("cart-items");
  const { total } = getCartTotals();

  if (!state.cart.length) {
    container.innerHTML = `<div class="cart-empty">Belum ada barang.<br/>Pilih produk di sebelah kanan.</div>`;
  } else {
    container.innerHTML = state.cart
      .map(
        (item, idx) => `
      <div class="bill-row">
        <div>
          <div class="bill-item-name">${esc(item.product_name)}</div>
          <div class="bill-item-unit">${fmtNum(item.sell_price)}</div>
        </div>
        <div class="bill-qty-ctrl">
          <button class="qty-btn" data-qty-idx="${idx}" data-delta="-1">-</button>
          <span class="qty-val">${item.qty}x</span>
          <button class="qty-btn" data-qty-idx="${idx}" data-delta="1">+</button>
        </div>
        <div class="bill-item-sub">${fmtNum(Math.round(item.qty * item.sell_price))}</div>
      </div>
    `
      )
      .join("");
  }

  document.getElementById("cart-total").textContent = fmtRp(total);
  document.getElementById("btn-checkout").disabled = state.cart.length === 0;

  const itemCount = state.cart.reduce((s, i) => s + i.qty, 0);
  document.getElementById("mobile-item-count").textContent = itemCount;
  document.getElementById("mobile-cart-total").textContent = fmtRp(total);
}

function updateHoldBadge() {
  document.getElementById("hold-count").textContent = state.heldCarts.length;
}

/* ---------- CHECKOUT & RECEIPT ---------- */
function openCheckoutModal() {
  if (!state.cart.length) return;
  const { total } = getCartTotals();
  document.getElementById("pay-total-display").textContent = fmtRp(total);
  document.getElementById("pay-cash-input").value = total;
  updateChangeDisplay();

  const custSelect = document.getElementById("pay-customer-select");
  custSelect.innerHTML = state.customers
    .map(
      (c) =>
        `<option value="${c.id}">${esc(c.name)} (Kasbon: ${fmtRp(c.total_debt)})</option>`
    )
    .join("");

  setPaymentMethod("cash");
  openModal("modal-checkout");
  setTimeout(() => document.getElementById("pay-cash-input").focus(), 50);
}

function setPaymentMethod(method) {
  state.paymentMethod = method;
  document.querySelectorAll(".pay-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.method === method);
  });
  document.getElementById("pay-cash-section").classList.toggle("hidden", method !== "cash");
  document.getElementById("pay-qris-section").classList.toggle("hidden", method !== "qris");
  document.getElementById("pay-debt-section").classList.toggle("hidden", method !== "debt");
}

function updateChangeDisplay() {
  const { total } = getCartTotals();
  const received = Number(document.getElementById("pay-cash-input").value || 0);
  const change = received - total;
  const el = document.getElementById("pay-change-display");
  el.textContent = change >= 0 ? fmtRp(change) : "Kurang " + fmtRp(Math.abs(change));
  el.style.color = change >= 0 ? "var(--pos-green)" : "var(--danger)";
}

async function confirmPayment() {
  const { discount, total } = getCartTotals();
  const method = state.paymentMethod;
  const cashReceived = Number(document.getElementById("pay-cash-input").value || 0);
  const customerId = document.getElementById("pay-customer-select").value || null;

  if (method === "cash" && cashReceived < total) {
    toast("Uang tunai masih kurang!", true);
    return;
  }

  try {
    const tx = await api("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        items: state.cart,
        discount,
        payment_method: method,
        cash_received: cashReceived,
        customer_id: method === "debt" ? Number(customerId) : null,
        cashier_name: state.activeCashier,
      }),
    });

    state.cart = [];
    document.getElementById("cart-discount").value = 0;
    renderCart();
    closeModal("modal-checkout");
    document.getElementById("pos-cart-panel").classList.remove("mobile-open");
    toast("Transaksi berhasil disimpan!");

    await loadInitialData();
    showReceipt(tx);
  } catch (err) {
    toast(err.message, true);
  }
}

function showReceipt(tx) {
  const methodLabel =
    tx.payment_method === "cash"
      ? "TUNAI"
      : tx.payment_method === "qris"
      ? "QRIS/TRANSFER"
      : "KASBON";

  const itemsHtml = tx.items
    .map(
      (i) => `
      <div>${esc(i.product_name)}</div>
      <div class="receipt-row">
        <span>${i.qty} x ${fmtRp(i.sell_price)}</span>
        <span>${fmtRp(i.subtotal)}</span>
      </div>`
    )
    .join("");

  document.getElementById("receipt-paper").innerHTML = `
    <div class="receipt-center">
      <strong>WARUNG BERKAH POS</strong><br/>
      <span>Nota: ${esc(tx.invoice_no)}</span><br/>
      <span>${esc(tx.created_at.replace("T", " "))}</span>
    </div>
    <div class="receipt-divider"></div>
    ${itemsHtml}
    <div class="receipt-divider"></div>
    <div class="receipt-row"><span>Subtotal</span><span>${fmtRp(tx.total_amount)}</span></div>
    ${tx.discount > 0 ? `<div class="receipt-row"><span>Diskon</span><span>-${fmtRp(tx.discount)}</span></div>` : ""}
    <div class="receipt-row"><strong>TOTAL</strong><strong>${fmtRp(tx.final_amount)}</strong></div>
    <div class="receipt-row"><span>Bayar (${methodLabel})</span><span>${fmtRp(tx.cash_received)}</span></div>
    ${tx.payment_method === "cash" ? `<div class="receipt-row"><span>Kembali</span><span>${fmtRp(tx.change_amount)}</span></div>` : ""}
    ${tx.customer_name ? `<div class="receipt-row"><span>Pelanggan</span><span>${esc(tx.customer_name)}</span></div>` : ""}
    <div class="receipt-divider"></div>
    <div class="receipt-center">Terima kasih sudah berbelanja!</div>
  `;

  const lines = [
    `*WARUNG BERKAH*`,
    `Nota: ${tx.invoice_no}`,
    ...tx.items.map((i) => `- ${i.product_name} (${i.qty}x) = ${fmtRp(i.subtotal)}`),
    `Total: *${fmtRp(tx.final_amount)}* (${methodLabel})`,
    `Terima kasih!`,
  ].join("\n");
  const phone = tx.customer_phone ? tx.customer_phone.replace(/\D/g, "") : "";
  const waUrl = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(lines)}`
    : `https://wa.me/?text=${encodeURIComponent(lines)}`;
  document.getElementById("btn-wa-receipt").href = waUrl;

  openModal("modal-receipt");
}

/* ---------- PRODUCTS & STOCK ---------- */
function renderProductsTable() {
  const q = document.getElementById("prod-search").value.trim().toLowerCase();
  const onlyLow = document.getElementById("prod-filter-low").checked;

  const list = state.products.filter((p) => {
    const matchQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.barcode && p.barcode.toLowerCase().includes(q));
    const matchLow = !onlyLow || p.stock <= p.min_stock;
    return matchQ && matchLow;
  });

  document.getElementById("products-tbody").innerHTML = list
    .map(
      (p) => `
    <tr>
      <td>
        <strong>${esc(p.name)}</strong>
        <div class="muted">${esc(p.barcode || "-")}</div>
      </td>
      <td>${esc(p.category_name)}</td>
      <td class="num">${fmtRp(p.cost_price)}</td>
      <td class="num"><strong>${fmtRp(p.sell_price)}</strong></td>
      <td class="num">
        <span class="prod-stock ${p.stock <= p.min_stock ? "low" : ""}">
          ${p.stock} ${esc(p.unit)}
        </span>
      </td>
      <td class="actions">
        <button class="btn btn-xs btn-outline" data-stock-id="${p.id}">Atur Stok</button>
        <button class="btn btn-xs btn-outline" data-edit-prod="${p.id}">Edit</button>
      </td>
    </tr>
  `
    )
    .join("");
}

function openProductModal(product = null) {
  const catSelect = document.getElementById("pf-category");
  catSelect.innerHTML = state.categories
    .map((c) => `<option value="${c.id}">${esc(c.name)}</option>`)
    .join("");

  document.getElementById("modal-product-title").textContent = product
    ? "Edit Produk"
    : "Tambah Produk";
  document.getElementById("pf-id").value = product ? product.id : "";
  document.getElementById("pf-name").value = product ? product.name : "";
  document.getElementById("pf-barcode").value = product ? product.barcode : "";
  document.getElementById("pf-category").value = product?.category_id || (state.categories[0]?.id ?? "");
  document.getElementById("pf-unit").value = product ? product.unit : "pcs";
  document.getElementById("pf-cost").value = product ? product.cost_price : 0;
  document.getElementById("pf-sell").value = product ? product.sell_price : 0;
  document.getElementById("pf-stock").value = product ? product.stock : 0;
  document.getElementById("pf-min-stock").value = product ? product.min_stock : 5;
  openModal("modal-product");
}

/* ---------- CUSTOMERS / KASBON ---------- */
function renderCustomersTable() {
  const totalAll = state.customers.reduce((s, c) => s + Number(c.total_debt), 0);
  document.getElementById("debts-total-all").textContent = fmtRp(totalAll);

  document.getElementById("customers-tbody").innerHTML = state.customers
    .map((c) => {
      const waText = encodeURIComponent(
        `Halo ${c.name}, izin mengingatkan saldo kasbon di Warung Berkah saat ini sebesar ${fmtRp(c.total_debt)}. Terima kasih.`
      );
      const cleanPhone = (c.phone || "").replace(/\D/g, "");
      const waBtn =
        c.total_debt > 0 && cleanPhone
          ? `<a class="btn btn-xs btn-outline" href="https://wa.me/${cleanPhone}?text=${waText}" target="_blank" rel="noopener">Ingatkan WA</a>`
          : "";
      return `
      <tr>
        <td><strong>${esc(c.name)}</strong></td>
        <td>${esc(c.phone || "-")}</td>
        <td class="num"><strong>${fmtRp(c.total_debt)}</strong></td>
        <td class="actions">
          ${waBtn}
          <button class="btn btn-xs btn-primary" data-pay-debt="${c.id}" ${c.total_debt <= 0 ? "disabled" : ""}>Bayar</button>
        </td>
      </tr>
    `;
    })
    .join("");
}

/* ---------- REPORTS & SHIFT ---------- */
async function loadReports() {
  const startInp = document.getElementById("report-start");
  const endInp = document.getElementById("report-end");
  let query = `period=${state.reportPeriod}`;
  if (state.reportPeriod === "custom" && startInp.value && endInp.value) {
    query = `start_date=${startInp.value}&end_date=${endInp.value}`;
  }

  const rep = await api(`/api/reports?${query}`);
  startInp.value = rep.start_date;
  endInp.value = rep.end_date;

  const txs = await api(`/api/transactions?start_date=${rep.start_date}&end_date=${rep.end_date}`);

  document.getElementById("rep-period-label").textContent =
    `Periode: ${rep.start_date} s/d ${rep.end_date}`;
  document.getElementById("rep-omzet").textContent = fmtRp(rep.total_omzet);
  document.getElementById("rep-tx-count").textContent = `${rep.tx_count} transaksi`;
  document.getElementById("rep-profit").textContent = fmtRp(rep.gross_profit);
  document.getElementById("rep-expenses").textContent = fmtRp(rep.total_expenses);
  document.getElementById("rep-purchases").textContent = fmtRp(rep.total_purchases);
  document.getElementById("rep-net-profit").textContent = fmtRp(rep.net_profit);
  document.getElementById("rep-methods").textContent = `${fmtRp(rep.total_cash)} / ${fmtRp(rep.total_qris)} / ${fmtRp(rep.total_debt)}`;

  document.getElementById("rep-best-sellers").innerHTML = rep.best_sellers.length
    ? rep.best_sellers
        .map((b) => `<li><span>${esc(b.product_name)}</span><strong>${b.total_qty} terjual</strong></li>`)
        .join("")
    : `<li class="muted">Belum ada penjualan</li>`;

  document.getElementById("rep-least-sellers").innerHTML = rep.least_sellers.length
    ? rep.least_sellers
        .map((b) => `<li><span>${esc(b.product_name)} <small class="muted">(stok ${b.stock})</small></span><strong>${b.total_qty} terjual</strong></li>`)
        .join("")
    : `<li class="muted">Belum ada data produk</li>`;

  document.getElementById("transactions-tbody").innerHTML = txs.length
    ? txs
        .map(
          (t) => `
        <tr>
          <td><strong>${esc(t.invoice_no)}</strong></td>
          <td>${esc(t.created_at.replace("T", " ").slice(0, 16))}</td>
          <td>${esc(t.cashier_name || "Kasir 1")}</td>
          <td>${esc(t.payment_method.toUpperCase())}</td>
          <td>${esc(t.customer_name || "Umum")}</td>
          <td class="num"><strong>${fmtRp(t.final_amount)}</strong></td>
          <td class="actions">
            <button class="btn btn-xs btn-outline" data-view-tx="${t.id}">Lihat Struk</button>
          </td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="7" class="muted">Belum ada transaksi pada periode ini.</td></tr>`;

  document.getElementById("expenses-tbody").innerHTML = rep.expenses.length
    ? rep.expenses
        .map(
          (e) => `
        <tr>
          <td>${esc(e.expense_date)}</td>
          <td>${esc(e.category)}</td>
          <td>${esc(e.description)}</td>
          <td class="num"><strong>${fmtRp(e.amount)}</strong></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted">Belum ada pengeluaran pada periode ini.</td></tr>`;

  document.getElementById("purchases-tbody").innerHTML = rep.purchases.length
    ? rep.purchases
        .map(
          (p) => `
        <tr>
          <td>${esc(p.purchase_date)}</td>
          <td><strong>${esc(p.product_name)}</strong><div class="muted">${esc(p.supplier || "-")}</div></td>
          <td class="num">${p.qty}</td>
          <td class="num"><strong>${fmtRp(p.total_cost)}</strong></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted">Belum ada pembelian barang pada periode ini.</td></tr>`;

  document.getElementById("stock-movements-tbody").innerHTML = rep.stock_movements.length
    ? rep.stock_movements
        .map(
          (m) => `
        <tr>
          <td>${esc(m.created_at.replace("T", " ").slice(0, 16))}</td>
          <td><strong>${esc(m.product_name)}</strong></td>
          <td>${m.type === "in" ? '<span class="text-pos">MASUK</span>' : '<span class="text-neg">KELUAR</span>'}</td>
          <td class="num"><strong>${m.qty > 0 ? "+" + m.qty : m.qty} ${esc(m.unit || "")}</strong></td>
          <td>${esc(m.note || "-")}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">Belum ada mutasi stok pada periode ini.</td></tr>`;

  document.getElementById("cashier-perf-tbody").innerHTML = rep.cashier_performance.length
    ? rep.cashier_performance
        .map(
          (c) => `
        <tr>
          <td><strong>${esc(c.cashier_name)}</strong></td>
          <td class="num">${c.tx_count}</td>
          <td class="num"><strong>${fmtRp(c.total_omzet)}</strong></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="3" class="muted">Belum ada transaksi kasir pada periode ini.</td></tr>`;

  document.getElementById("cash-variance-tbody").innerHTML = rep.cash_variances.length
    ? rep.cash_variances
        .map((v) => {
          const cls = v.variance === 0 ? "" : v.variance > 0 ? "text-pos" : "text-neg";
          const prefix = v.variance > 0 ? "+" : "";
          return `
          <tr>
            <td><strong>${esc(v.cashier_name || "Kasir 1")}</strong><div class="muted">${esc((v.closed_at || "").replace("T", " ").slice(0, 16))}</div></td>
            <td class="num">${fmtRp(v.expected_cash)}</td>
            <td class="num">${fmtRp(v.actual_cash)}</td>
            <td class="num ${cls}">${prefix}${fmtRp(v.variance)}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="4" class="muted">Belum ada shift kasir yang ditutup pada periode ini.</td></tr>`;
}

function renderShiftButton() {
  const lbl = document.getElementById("shift-label-text");
  if (lbl) lbl.textContent = state.activeShift ? "Shift: Buka (Tutup Kasir)" : "Shift: Tutup (Buka Kasir)";
}

async function openShiftModal() {
  state.activeShift = await api("/api/shift");
  renderShiftButton();
  const body = document.getElementById("shift-modal-body");
  const title = document.getElementById("shift-modal-title");
  const submit = document.getElementById("btn-shift-submit");

  if (!state.activeShift) {
    title.textContent = "Buka Shift Kasir";
    submit.textContent = "Buka Kasir";
    body.innerHTML = `
      <div>
        <label class="field-label">Modal Awal Laci (Rp)</label>
        <input type="number" id="shift-cash-input" min="0" value="100000" required />
      </div>
      <div>
        <label class="field-label">Catatan</label>
        <input type="text" id="shift-note-input" placeholder="Shift Pagi / Kasir 1" />
      </div>
    `;
  } else {
    title.textContent = "Tutup Shift Kasir";
    submit.textContent = "Tutup Kasir";
    body.innerHTML = `
      <div class="info-box">
        <div>Modal Awal: <strong>${fmtRp(state.activeShift.opening_cash)}</strong></div>
        <div>Penjualan Tunai: <strong>${fmtRp(state.activeShift.cash_sales)}</strong></div>
        <div>Seharusnya di Laci: <strong>${fmtRp(state.activeShift.expected_cash)}</strong></div>
      </div>
      <div>
        <label class="field-label">Uang Fisik Aktual di Laci (Rp)</label>
        <input type="number" id="shift-cash-input" min="0" value="${state.activeShift.expected_cash}" required />
      </div>
      <div>
        <label class="field-label">Catatan Selisih</label>
        <input type="text" id="shift-note-input" placeholder="Sesuai / keterangan selisih" />
      </div>
    `;
  }
  openModal("modal-shift");
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
  localStorage.setItem("warung_theme", isDark ? "dark" : "light");
  const btn = document.getElementById("btn-theme-toggle");
  if (btn) btn.textContent = isDark ? "Light" : "Dark";
}

function showApp(userLabel, isCloud = false) {
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-wrapper").classList.remove("hidden");
  document.getElementById("drawer-user-info").textContent = userLabel;
  const av = document.getElementById("drawer-avatar");
  if (av) av.textContent = (userLabel.trim()[0] || "W").toUpperCase();
  document.getElementById("btn-sync-cloud").style.display = isCloud ? "flex" : "none";
  loadInitialData().catch((err) => toast(err.message, true));
}

function showAuthScreen() {
  document.getElementById("app-wrapper").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  document.getElementById("drawer-backdrop").classList.add("hidden");
}

async function initAuthAndApp() {
  const cfg = window.cloudSync?.getConfig();
  if (cfg) {
    document.getElementById("cloud-url").value = cfg.url;
    document.getElementById("cloud-key").value = cfg.anonKey;
  }

  const cloudSession = window.cloudSync?.getSession();
  if (cloudSession && cfg) {
    try {
      await window.cloudSync.pullFromCloud();
      showApp(`${cloudSession.warung_name} (${cloudSession.email})`, true);
      return;
    } catch {
      window.cloudSync.logout();
    }
  }

  const localToken = localStorage.getItem("warung_local_token");
  if (localToken && !IS_STATIC_HOST) {
    try {
      const me = await api("/api/auth/me");
      if (me?.user) {
        showApp(`${me.user.warung_name} (@${me.user.username})`, false);
        return;
      }
    } catch {
      localStorage.removeItem("warung_local_token");
    }
  }

  if (localStorage.getItem("warung_offline_mode") === "1") {
    showApp("Mode Offline (Lokal)", false);
    return;
  }

  showAuthScreen();
}

/* ---------- EVENT WIRING ---------- */
document.addEventListener("DOMContentLoaded", () => {
  applyTheme(localStorage.getItem("warung_theme") || "light");
  document.getElementById("btn-theme-toggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(current === "dark" ? "light" : "dark");
  });

  const cashierBtn = document.getElementById("btn-cashier-switch");
  cashierBtn.textContent = state.activeCashier;
  cashierBtn.addEventListener("click", () => {
    const nextName = prompt("Masukkan nama kasir aktif:", state.activeCashier);
    if (nextName && nextName.trim()) {
      state.activeCashier = nextName.trim();
      localStorage.setItem("warung_cashier_name", state.activeCashier);
      cashierBtn.textContent = state.activeCashier;
      toast(`Kasir aktif: ${state.activeCashier}`);
    }
  });

  // Auth 2-panel toggle & quick buttons
  let authMode = "login";
  document.getElementById("btn-switch-auth-mode").addEventListener("click", () => {
    authMode = authMode === "login" ? "register" : "login";
    const isReg = authMode === "register";
    document.getElementById("auth-heading").textContent = isReg ? "Buat Akun" : "Sign in";
    document.getElementById("auth-subtext").textContent = isReg
      ? "atau gunakan email untuk mendaftar"
      : "atau gunakan akun anda";
    document.getElementById("auth-warung-wrap").classList.toggle("hidden", !isReg);
    document.getElementById("btn-auth-submit").textContent = isReg ? "SIGN UP" : "SIGN IN";
    document.getElementById("auth-overlay-title").textContent = isReg ? "Selamat Datang!" : "Halo, Teman!";
    document.getElementById("auth-overlay-desc").textContent = isReg
      ? "Sudah punya akun warung? Masuk di sini untuk melihat data Anda"
      : "Daftarkan diri anda dan mulai gunakan layanan kasir warung kami segera";
    document.getElementById("btn-switch-auth-mode").textContent = isReg ? "SIGN IN" : "SIGN UP";
  });

  document.getElementById("btn-toggle-cloud-panel").addEventListener("click", () => {
    document.getElementById("cloud-setup-box").classList.toggle("hidden");
  });

  document.getElementById("btn-fill-demo").addEventListener("click", () => {
    document.getElementById("auth-username").value = "admin";
    document.getElementById("auth-password").value = "admin123";
    toast("Akun demo lokal (admin / admin123) diisi.");
  });

  document.getElementById("btn-auth-theme").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(current === "dark" ? "light" : "dark");
  });

  document.getElementById("btn-save-cloud").addEventListener("click", () => {
    const url = document.getElementById("cloud-url").value;
    const key = document.getElementById("cloud-key").value;
    window.cloudSync.saveConfig(url, key);
    toast(url && key ? "Pengaturan Cloud Supabase disimpan." : "Pengaturan Cloud dihapus.");
  });

  document.getElementById("form-auth").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = document.getElementById("auth-username").value.trim();
    const password = document.getElementById("auth-password").value;
    const warungName = document.getElementById("auth-warung").value.trim() || "Warung Berkah";
    const cfg = window.cloudSync?.getConfig();

    try {
      if (cfg) {
        const session =
          authMode === "register"
            ? await window.cloudSync.register(username, password, warungName)
            : await window.cloudSync.login(username, password);
        toast("Berhasil terhubung ke Cloud Database!");
        showApp(`${session.warung_name} (${session.email})`, true);
        return;
      }

      if (IS_STATIC_HOST) {
        toast("Klik ikon awan untuk isi Pengaturan Cloud (Supabase), atau klik Masuk Mode Offline.", true);
        document.getElementById("cloud-setup-box").classList.remove("hidden");
        return;
      }

      const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, warung_name: warungName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal masuk");
      localStorage.setItem("warung_local_token", data.token);
      localStorage.removeItem("warung_offline_mode");
      toast("Berhasil masuk!");
      showApp(`${data.user.warung_name} (@${data.user.username})`, false);
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById("btn-offline-demo").addEventListener("click", () => {
    localStorage.setItem("warung_offline_mode", "1");
    showApp("Mode Offline (Lokal)", false);
  });

  document.getElementById("btn-sync-cloud").addEventListener("click", async () => {
    try {
      await window.cloudSync.pushToCloud();
      await window.cloudSync.pullFromCloud();
      await loadInitialData();
      toast("Data berhasil disinkronkan dengan Cloud!");
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById("btn-logout").addEventListener("click", async () => {
    const token = localStorage.getItem("warung_local_token");
    if (token && !IS_STATIC_HOST) {
      fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    localStorage.removeItem("warung_local_token");
    localStorage.removeItem("warung_offline_mode");
    window.cloudSync?.logout();
    showAuthScreen();
  });

  initAuthAndApp();

  // Drawer & top navigation
  document.getElementById("btn-menu-drawer").addEventListener("click", () => {
    document.getElementById("drawer-backdrop").classList.remove("hidden");
  });
  document.getElementById("btn-close-drawer").addEventListener("click", () => {
    document.getElementById("drawer-backdrop").classList.add("hidden");
  });
  document.getElementById("drawer-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "drawer-backdrop") e.target.classList.add("hidden");
  });

  document.getElementById("nav-tabs").addEventListener("click", (e) => {
    const sub = e.target.closest("[data-report-jump]");
    if (sub) {
      const targetSub = sub.dataset.reportJump;
      switchTab("reports");
      document.querySelectorAll(".subtab-btn").forEach((b) => b.classList.toggle("active", b.dataset.subtab === targetSub));
      document.querySelectorAll(".subtab-panel").forEach((p) => p.classList.toggle("active", p.id === `subtab-${targetSub}`));
      return;
    }
    const btn = e.target.closest(".nav-btn[data-tab]");
    if (btn) {
      if (btn.id === "drawer-reports-btn") {
        document.getElementById("drawer-report-sublinks").classList.toggle("collapsed");
      }
      switchTab(btn.dataset.tab);
    }
  });

  document.getElementById("drawer-search").addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll("#nav-tabs .nav-btn, #nav-tabs .drawer-sub-btn").forEach((el) => {
      const match = !q || el.textContent.toLowerCase().includes(q);
      el.style.display = match ? "" : "none";
    });
  });

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.nav));
  });

  // Top-right POS mode tabs (Produk / Barcode / Custom/Manual)
  document.getElementById("pos-mode-tabs").addEventListener("click", (e) => {
    const tab = e.target.closest(".mode-tab");
    if (tab) {
      switchTab("pos");
      switchPosMode(tab.dataset.mode);
    }
  });

  // Close modal buttons
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  // Search & Barcode
  const searchInput = document.getElementById("pos-search");
  searchInput.addEventListener("input", renderPosProducts);
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const q = searchInput.value.trim().toLowerCase();
      const exact = state.products.find((p) => p.barcode && p.barcode.toLowerCase() === q);
      if (exact) {
        addToCart(exact);
        searchInput.value = "";
        renderPosProducts();
      }
    }
  });

  document.getElementById("barcode-direct-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const code = e.target.value.trim().toLowerCase();
      const exact = state.products.find((p) => p.barcode && p.barcode.toLowerCase() === code);
      if (exact) {
        addToCart(exact);
        e.target.value = "";
        toast(`${exact.name} ditambahkan`);
      } else {
        toast("Barcode tidak ditemukan", true);
      }
    }
  });

  // Inline manual form
  document.getElementById("form-manual-inline").addEventListener("submit", (e) => {
    e.preventDefault();
    addManualToCart(
      document.getElementById("mfi-name").value,
      document.getElementById("mfi-price").value,
      document.getElementById("mfi-qty").value
    );
    e.target.reset();
    document.getElementById("mfi-qty").value = 1;
    toast("Item manual masuk ke nota");
  });

  // Category filter
  document.getElementById("pos-categories").addEventListener("click", (e) => {
    const pill = e.target.closest(".cat-pill");
    if (!pill) return;
    state.selectedCategory = pill.dataset.cat;
    renderCategories();
    renderPosProducts();
  });

  // Click product card -> add to cart
  document.getElementById("pos-product-grid").addEventListener("click", (e) => {
    const card = e.target.closest("[data-add-prod]");
    if (!card) return;
    const prod = state.products.find((p) => p.id === Number(card.dataset.addProd));
    if (prod) addToCart(prod);
  });

  // Cart qty controls
  document.getElementById("cart-items").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-qty-idx]");
    if (!btn) return;
    const idx = Number(btn.dataset.qtyIdx);
    const delta = Number(btn.dataset.delta);
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
    renderCart();
  });

  document.getElementById("cart-discount").addEventListener("input", renderCart);
  document.getElementById("btn-focus-discount").addEventListener("click", () => {
    const inp = document.getElementById("cart-discount");
    inp.focus();
    inp.select();
  });
  document.getElementById("btn-clear-cart").addEventListener("click", () => {
    state.cart = [];
    document.getElementById("cart-discount").value = 0;
    renderCart();
  });

  document.getElementById("btn-select-cust-bill").addEventListener("click", () => switchTab("debts"));
  document.getElementById("btn-quick-manual").addEventListener("click", () => openModal("modal-manual"));

  // Hold & recall cart
  document.getElementById("btn-hold-cart").addEventListener("click", () => {
    if (!state.cart.length) return;
    state.heldCarts.push([...state.cart]);
    localStorage.setItem("warung_held_carts", JSON.stringify(state.heldCarts));
    state.cart = [];
    renderCart();
    updateHoldBadge();
    toast("Pesanan ditahan sementara.");
  });

  document.getElementById("btn-recall-hold").addEventListener("click", () => {
    if (!state.heldCarts.length) return;
    state.cart = state.heldCarts.pop();
    localStorage.setItem("warung_held_carts", JSON.stringify(state.heldCarts));
    renderCart();
    updateHoldBadge();
  });

  // Mobile cart toggle
  document.getElementById("btn-mobile-open-cart").addEventListener("click", () => {
    document.getElementById("pos-cart-panel").classList.toggle("mobile-open");
  });

  // Manual item modal
  document.getElementById("form-manual").addEventListener("submit", (e) => {
    e.preventDefault();
    addManualToCart(
      document.getElementById("mf-name").value,
      document.getElementById("mf-price").value,
      document.getElementById("mf-qty").value
    );
    e.target.reset();
    document.getElementById("mf-qty").value = 1;
    closeModal("modal-manual");
  });

  // Checkout modal
  document.getElementById("btn-checkout").addEventListener("click", openCheckoutModal);
  document.getElementById("pay-methods").addEventListener("click", (e) => {
    const tab = e.target.closest(".pay-tab");
    if (tab) setPaymentMethod(tab.dataset.method);
  });
  document.getElementById("pay-cash-input").addEventListener("input", updateChangeDisplay);
  document.getElementById("btn-exact-cash").addEventListener("click", () => {
    document.getElementById("pay-cash-input").value = getCartTotals().total;
    updateChangeDisplay();
  });
  document.querySelectorAll(".quick-cash").forEach((b) => {
    b.addEventListener("click", () => {
      document.getElementById("pay-cash-input").value = b.dataset.amt;
      updateChangeDisplay();
    });
  });
  document.getElementById("btn-confirm-pay").addEventListener("click", confirmPayment);
  document.getElementById("btn-print-receipt").addEventListener("click", () => window.print());

  // Products tab
  document.getElementById("prod-search").addEventListener("input", renderProductsTable);
  document.getElementById("prod-filter-low").addEventListener("change", renderProductsTable);
  document.getElementById("btn-add-product").addEventListener("click", () => openProductModal(null));

  document.getElementById("products-tbody").addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-edit-prod]");
    if (editBtn) {
      const prod = state.products.find((p) => p.id === Number(editBtn.dataset.editProd));
      if (prod) openProductModal(prod);
      return;
    }
    const stockBtn = e.target.closest("[data-stock-id]");
    if (stockBtn) {
      const prod = state.products.find((p) => p.id === Number(stockBtn.dataset.stockId));
      if (prod) {
        document.getElementById("sf-product-id").value = prod.id;
        document.getElementById("sf-product-name").textContent = `${prod.name} (Stok sekarang: ${prod.stock} ${prod.unit})`;
        document.getElementById("sf-delta").value = "";
        document.getElementById("sf-note").value = "";
        openModal("modal-stock");
      }
    }
  });

  document.getElementById("form-product").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/products", {
        method: "POST",
        body: JSON.stringify({
          id: document.getElementById("pf-id").value || null,
          name: document.getElementById("pf-name").value,
          barcode: document.getElementById("pf-barcode").value,
          category_id: Number(document.getElementById("pf-category").value) || null,
          unit: document.getElementById("pf-unit").value,
          cost_price: Number(document.getElementById("pf-cost").value),
          sell_price: Number(document.getElementById("pf-sell").value),
          stock: Number(document.getElementById("pf-stock").value),
          min_stock: Number(document.getElementById("pf-min-stock").value),
        }),
      });
      closeModal("modal-product");
      toast("Produk disimpan.");
      await loadInitialData();
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById("form-stock").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/products/stock", {
        method: "POST",
        body: JSON.stringify({
          product_id: Number(document.getElementById("sf-product-id").value),
          delta: Number(document.getElementById("sf-delta").value),
          note: document.getElementById("sf-note").value,
        }),
      });
      closeModal("modal-stock");
      toast("Stok diperbarui.");
      await loadInitialData();
    } catch (err) {
      toast(err.message, true);
    }
  });

  // Customers / Debts tab
  document.getElementById("btn-add-customer").addEventListener("click", () => openModal("modal-customer"));
  document.getElementById("form-customer").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/customers", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("cf-name").value,
          phone: document.getElementById("cf-phone").value,
        }),
      });
      e.target.reset();
      closeModal("modal-customer");
      toast("Pelanggan ditambahkan.");
      await loadInitialData();
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById("customers-tbody").addEventListener("click", (e) => {
    const payBtn = e.target.closest("[data-pay-debt]");
    if (!payBtn) return;
    const cust = state.customers.find((c) => c.id === Number(payBtn.dataset.payDebt));
    if (!cust) return;
    document.getElementById("df-customer-id").value = cust.id;
    document.getElementById("df-customer-info").innerHTML = `<strong>${esc(cust.name)}</strong> — Sisa Kasbon: <strong>${fmtRp(cust.total_debt)}</strong>`;
    document.getElementById("df-amount").value = cust.total_debt;
    document.getElementById("df-note").value = "";
    openModal("modal-pay-debt");
  });

  document.getElementById("form-pay-debt").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/customers/pay", {
        method: "POST",
        body: JSON.stringify({
          customer_id: Number(document.getElementById("df-customer-id").value),
          amount: Number(document.getElementById("df-amount").value),
          note: document.getElementById("df-note").value,
        }),
      });
      closeModal("modal-pay-debt");
      toast("Pembayaran kasbon dicatat.");
      await loadInitialData();
    } catch (err) {
      toast(err.message, true);
    }
  });

  // Reports, period filters, subtabs, expenses & purchases
  document.getElementById("report-period-pills").addEventListener("click", (e) => {
    const pill = e.target.closest(".period-pill");
    if (!pill) return;
    state.reportPeriod = pill.dataset.period;
    document.querySelectorAll(".period-pill").forEach((b) => b.classList.toggle("active", b === pill));
    loadReports();
  });

  document.getElementById("report-subtabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".subtab-btn");
    if (!btn) return;
    document.querySelectorAll(".subtab-btn").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".subtab-panel").forEach((p) => p.classList.toggle("active", p.id === `subtab-${btn.dataset.subtab}`));
  });

  document.getElementById("btn-refresh-report").addEventListener("click", () => {
    state.reportPeriod = "custom";
    document.querySelectorAll(".period-pill").forEach((b) => b.classList.toggle("active", b.dataset.period === "custom"));
    loadReports();
  });

  document.getElementById("btn-add-expense").addEventListener("click", () => {
    document.getElementById("ef-date").value = new Date().toISOString().slice(0, 10);
    openModal("modal-expense");
  });

  document.getElementById("form-expense").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/expenses", {
        method: "POST",
        body: JSON.stringify({
          category: document.getElementById("ef-category").value,
          description: document.getElementById("ef-desc").value,
          amount: Number(document.getElementById("ef-amount").value),
          expense_date: document.getElementById("ef-date").value,
        }),
      });
      e.target.reset();
      closeModal("modal-expense");
      toast("Pengeluaran dicatat.");
      loadReports();
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById("btn-add-purchase").addEventListener("click", () => {
    const sel = document.getElementById("puf-product");
    sel.innerHTML = state.products
      .map((p) => `<option value="${p.id}">${esc(p.name)} (Modal: ${fmtRp(p.cost_price)})</option>`)
      .join("");
    document.getElementById("puf-date").value = new Date().toISOString().slice(0, 10);
    if (state.products[0]) document.getElementById("puf-cost").value = state.products[0].cost_price;
    openModal("modal-purchase");
  });

  document.getElementById("form-purchase").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/purchases", {
        method: "POST",
        body: JSON.stringify({
          product_id: Number(document.getElementById("puf-product").value),
          supplier: document.getElementById("puf-supplier").value,
          qty: Number(document.getElementById("puf-qty").value),
          unit_cost: Number(document.getElementById("puf-cost").value),
          purchase_date: document.getElementById("puf-date").value,
        }),
      });
      e.target.reset();
      closeModal("modal-purchase");
      toast("Pembelian barang & stok bertambah.");
      await loadInitialData();
      loadReports();
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.getElementById("transactions-tbody").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-view-tx]");
    if (!btn) return;
    try {
      const tx = await api(`/api/transactions/${btn.dataset.viewTx}`);
      showReceipt(tx);
    } catch (err) {
      toast(err.message, true);
    }
  });

  // Shift management
  document.getElementById("btn-shift-status").addEventListener("click", openShiftModal);
  document.getElementById("form-shift").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const cashVal = Number(document.getElementById("shift-cash-input").value || 0);
      const noteVal = document.getElementById("shift-note-input").value;
      if (!state.activeShift) {
        await api("/api/shift/open", {
          method: "POST",
          body: JSON.stringify({ opening_cash: cashVal, note: noteVal, cashier_name: state.activeCashier }),
        });
        toast("Shift kasir dibuka.");
      } else {
        await api("/api/shift/close", {
          method: "POST",
          body: JSON.stringify({ actual_cash: cashVal, note: noteVal }),
        });
        toast("Shift kasir ditutup.");
      }
      closeModal("modal-shift");
      state.activeShift = await api("/api/shift");
      renderShiftButton();
    } catch (err) {
      toast(err.message, true);
    }
  });

  // Global keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT") {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === "F9" && state.cart.length > 0) {
      e.preventDefault();
      openCheckoutModal();
    }
  });
});
