(function () {
  const CFG_KEY = "warung_cloud_cfg_v1";
  const SESSION_KEY = "warung_cloud_session_v1";
  const DB_KEY = "warung_pos_db_v1";

  function getConfig() {
    try {
      return JSON.parse(localStorage.getItem(CFG_KEY) || "null");
    } catch {
      return null;
    }
  }

  function saveConfig(url, anonKey) {
    const cleanUrl = String(url || "").trim().replace(/\/+$/, "");
    const cleanKey = String(anonKey || "").trim();
    if (!cleanUrl || !cleanKey) {
      localStorage.removeItem(CFG_KEY);
      return null;
    }
    const cfg = { url: cleanUrl, anonKey: cleanKey };
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    return cfg;
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    } catch {
      return null;
    }
  }

  function setSession(session) {
    if (session) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  async function supaFetch(path, options = {}) {
    const cfg = getConfig();
    if (!cfg) throw new Error("Konfigurasi Supabase (URL & Anon Key) belum diisi");
    const session = getSession();
    const headers = {
      apikey: cfg.anonKey,
      "Content-Type": "application/json",
      ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      ...(options.headers || {}),
    };
    const res = await fetch(`${cfg.url}${path}`, { ...options, headers });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || data.message || "Gagal terhubung ke Cloud");
    }
    return data;
  }

  async function login(email, password) {
    const res = await supaFetch("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const session = {
      access_token: res.access_token,
      user_id: res.user.id,
      email: res.user.email,
      warung_name: res.user.user_metadata?.warung_name || "Warung Berkah",
    };
    setSession(session);
    await pullFromCloud();
    return session;
  }

  async function register(email, password, warungName) {
    const res = await supaFetch("/auth/v1/signup", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim(),
        password,
        data: { warung_name: warungName || "Warung Berkah" },
      }),
    });
    if (!res.access_token) {
      throw new Error("Akun dibuat! Cek email Anda untuk verifikasi sebelum login.");
    }
    const session = {
      access_token: res.access_token,
      user_id: res.user.id,
      email: res.user.email,
      warung_name: warungName || "Warung Berkah",
    };
    setSession(session);
    await pushToCloud();
    return session;
  }

  async function pullFromCloud() {
    const session = getSession();
    if (!session || !getConfig()) return false;
    const rows = await supaFetch(
      `/rest/v1/warung_store?user_id=eq.${session.user_id}&select=data,warung_name`
    );
    if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
      localStorage.setItem(DB_KEY, JSON.stringify(rows[0].data));
      if (rows[0].warung_name) {
        session.warung_name = rows[0].warung_name;
        setSession(session);
      }
      return true;
    }
    await pushToCloud();
    return false;
  }

  async function pushToCloud() {
    const session = getSession();
    if (!session || !getConfig()) return;
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return;
    await supaFetch("/rest/v1/warung_store?on_conflict=user_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({
        user_id: session.user_id,
        warung_name: session.warung_name || "Warung Berkah",
        data: JSON.parse(raw),
        updated_at: new Date().toISOString(),
      }),
    });
  }

  function logout() {
    setSession(null);
  }

  window.cloudSync = {
    getConfig,
    saveConfig,
    getSession,
    login,
    register,
    pullFromCloud,
    pushToCloud,
    logout,
  };
})();
