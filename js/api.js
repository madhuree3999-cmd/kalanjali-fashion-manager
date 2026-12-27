// ============================================================
// KALANJALI ZERO-LATENCY API LAYER v3
// Optimistic UI + Stale-While-Revalidate Cache + Preset Wages + Finances
// ============================================================

(function() {
  const CFG = window.KALANJALI_CONFIG;
  const LOCAL_KEY = "kalanjali_db_v3";
  const CACHE_KEY = "kalanjali_cloud_cache_v3";
  const URL_KEY = "kalanjali_api_url";

  let activeSyncCount = 0;
  let syncListener = null;

  function notifySync(statusText, busy) {
    if (typeof syncListener === "function") syncListener({ statusText, busy, pending: activeSyncCount });
  }

  function todayPlus(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split("T")[0];
  }

  function monthsAgoDate(monthsAgo, dayOfMonth = 15) {
    const d = new Date();
    d.setMonth(d.getMonth() - monthsAgo);
    d.setDate(Math.min(dayOfMonth, 28));
    return d.toISOString().split("T")[0];
  }

  function normalizeAccessLevel(roleStr) {
    const r = String(roleStr || "").toLowerCase();
    if (r === "owner" || r.includes("admin") || r.includes("owner")) return "owner";
    if (r === "front_desk" || r.includes("front") || r.includes("desk") || r.includes("manager") || r.includes("reception")) return "front_desk";
    return "employee";
  }

  function createSeedData() {
    return {
      staff: [
        { id: "STF-1", name: "Admin / Owner", role: "Owner", access_level: "owner", pin: "1234", phone: "" },
        { id: "STF-2", name: "Front Desk", role: "Front Desk", access_level: "front_desk", pin: "2222", phone: "" },
        { id: "STF-3", name: "Master Asha", role: "Cutting Master", access_level: "employee", pin: "3333", phone: "" },
        { id: "STF-4", name: "Master Ramesh", role: "Stitching Master", access_level: "employee", pin: "4444", phone: "" },
        { id: "STF-5", name: "Lakshmi Tailor", role: "Stitching Master", access_level: "employee", pin: "5555", phone: "" },
        { id: "STF-6", name: "Suresh Karigar", role: "Maggam / Karigar", access_level: "employee", pin: "6666", phone: "" }
      ],
      categories: [...CFG.DEFAULT_CATEGORIES],
      products: JSON.parse(JSON.stringify(CFG.DEFAULT_PRODUCTS)),
      addons: JSON.parse(JSON.stringify(CFG.DEFAULT_ADDONS)),
      customers: [
        { id: "K-1001", name: "Priya Sharma", phone: "9845012345", address: "Hanamkonda, Telangana", style_notes: "Prefers silk lining, normal fit, boat neck", created_at: todayPlus(-35) },
        { id: "K-1002", name: "Ananya Reddy", phone: "9440188231", address: "Mancherial, Telangana", style_notes: "Elbow sleeves with gold piping", created_at: todayPlus(-20) },
        { id: "K-1003", name: "Deepika Rao", phone: "9880455112", address: "Warangal, Telangana", style_notes: "Bridal orders — schedule 1 trial prior to event", created_at: todayPlus(-10) }
      ],
      measurements: [
        {
          id: "M-1001",
          customer_id: "K-1001",
          garment_type: "Blouse",
          specs: {
            height: "14.5", full_shoulder: "14.5", back_neck_height: "10",
            front_neck_height: "7", bust_point_center: "9.5", upper_chest: "35",
            center_chest: "36", waist: "30", sleeve_length: "10",
            sleeve_round: "11.5", arm_round: "16", shoulder_finishing: "2.75",
            armhole: "7.5", cloth_normal: "0.8m", cloth_model: "Silk", measurement_ref: "4 Dot Blouse"
          },
          fit_notes: "4 dot bridal blouse, normal fit",
          recorded_at: todayPlus(-25)
        }
      ],
      orders: [
        {
          id: "KAL-1001",
          customer_id: "K-1001",
          customer_name: "Priya Sharma",
          customer_phone: "9845012345",
          customer_address: "Hanamkonda, Telangana",
          garment_type: "Blouse",
          garment_title: "4 Dot Blouse + Lining Blouse",
          items: [
            {
              item_no: "KAL-1001-1",
              category: "Blouse",
              product_name: "4 Dot Blouse",
              qty: 1,
              rate: 600,
              cutting_wage: 80,
              stitching_wage: 180,
              fabric_color: "#8B1E24",
              addons: [{ name: "Cotton Lining", rate: 70 }, { name: "Fall & Pico Combo", rate: 140 }],
              addons_total: 210,
              item_total: 810,
              notes: "Back hook, gold piping"
            },
            {
              item_no: "KAL-1001-2",
              category: "Blouse",
              product_name: "Lining Blouse",
              qty: 1,
              rate: 750,
              cutting_wage: 100,
              stitching_wage: 220,
              fabric_color: "#C9A227",
              addons: [{ name: "Tassels / Latkans", rate: 150 }],
              addons_total: 150,
              item_total: 900,
              notes: "Boat neck with gold tassels"
            }
          ],
          measurements: {
            height: "14.5", full_shoulder: "14.5", back_neck_height: "10",
            front_neck_height: "7", bust_point_center: "9.5", upper_chest: "35",
            center_chest: "36", waist: "30", sleeve_length: "10",
            sleeve_round: "11.5", arm_round: "16", shoulder_finishing: "2.75",
            armhole: "7.5", cloth_normal: "0.8m", cloth_model: "Silk", measurement_ref: "4 Dot Blouse"
          },
          fitting_notes: "Combined 2-blouse order with gold piping",
          photos: [],
          cutting_master: "Master Asha",
          stitching_master: "Master Ramesh",
          cutting_wage_total: 180,
          stitching_wage_total: 400,
          stage: "Stitching",
          order_date: todayPlus(-2),
          delivery_schedule: "Custom Date",
          delivery_date: todayPlus(1),
          due_time: "18:00",
          delivery_charge: 0,
          discount_type: "Fixed",
          discount_value: 0,
          subtotal_products: 1350,
          subtotal_addons: 360,
          total_amount: 1710,
          advance_paid: 710,
          balance_due: 1000,
          payment_status: "Partial",
          created_at: todayPlus(-2)
        },
        {
          id: "KAL-1002",
          customer_id: "K-1002",
          customer_name: "Ananya Reddy",
          customer_phone: "9440188231",
          customer_address: "Mancherial, Telangana",
          garment_type: "Kurti",
          garment_title: "Anarkali Suit",
          items: [
            {
              item_no: "KAL-1002-1",
              category: "Kurti",
              product_name: "Anarkali Suit",
              qty: 1,
              rate: 1600,
              cutting_wage: 180,
              stitching_wage: 450,
              fabric_color: "#7F1D1D",
              addons: [{ name: "Concealed Side Zip", rate: 70 }],
              addons_total: 70,
              item_total: 1670,
              notes: "Full flare with silk lining"
            }
          ],
          measurements: {
            height: "45", full_shoulder: "15", upper_chest: "37", center_chest: "38",
            waist: "32", hip: "40", sleeve_length: "11", sleeve_round: "12", arm_round: "16.5",
            front_neck_height: "6.5", back_neck_height: "8"
          },
          fitting_notes: "Concealed side zip on left",
          photos: [],
          cutting_master: "Master Asha",
          stitching_master: "Lakshmi Tailor",
          cutting_wage_total: 180,
          stitching_wage_total: 450,
          stage: "Ready",
          order_date: todayPlus(-4),
          delivery_schedule: "Custom Date",
          delivery_date: todayPlus(0),
          due_time: "17:00",
          delivery_charge: 0,
          discount_type: "Fixed",
          discount_value: 70,
          subtotal_products: 1600,
          subtotal_addons: 70,
          total_amount: 1600,
          advance_paid: 600,
          balance_due: 1000,
          payment_status: "Partial",
          created_at: todayPlus(-4)
        },
        {
          id: "KAL-1003",
          customer_id: "K-1003",
          customer_name: "Deepika Rao",
          customer_phone: "9880455112",
          customer_address: "Warangal, Telangana",
          garment_type: "Lehenga",
          garment_title: "Bridal Lehenga Set",
          items: [
            {
              item_no: "KAL-1003-1",
              category: "Lehenga",
              product_name: "Bridal Lehenga Set",
              qty: 1,
              rate: 4500,
              cutting_wage: 400,
              stitching_wage: 1100,
              fabric_color: "#991B1B",
              addons: [{ name: "Padded Cups", rate: 150 }, { name: "Tassels / Latkans", rate: 150 }],
              addons_total: 300,
              item_total: 4800,
              notes: "Heavy bridal latkans"
            }
          ],
          measurements: {
            skirt_length: "42", skirt_waist: "29", hip: "37", height: "14",
            full_shoulder: "14", upper_chest: "34", center_chest: "35", waist: "29",
            bust_point_center: "9", sleeve_length: "5", sleeve_round: "12", arm_round: "15.5",
            front_neck_height: "7.5", back_neck_height: "10"
          },
          fitting_notes: "Schedule 1 trial before final delivery",
          photos: [],
          cutting_master: "",
          stitching_master: "",
          cutting_wage_total: 400,
          stitching_wage_total: 1100,
          stage: "Placed",
          order_date: todayPlus(0),
          delivery_schedule: "Custom Date",
          delivery_date: todayPlus(4),
          due_time: "19:00",
          delivery_charge: 0,
          discount_type: "Fixed",
          discount_value: 0,
          subtotal_products: 4500,
          subtotal_addons: 300,
          total_amount: 4800,
          advance_paid: 2000,
          balance_due: 2800,
          payment_status: "Partial",
          created_at: todayPlus(0)
        },
        {
          id: "KAL-1000",
          customer_id: "K-1001",
          customer_name: "Priya Sharma",
          customer_phone: "9845012345",
          customer_address: "Hanamkonda, Telangana",
          garment_type: "Blouse",
          garment_title: "Maggam / Bridal Blouse",
          items: [
            {
              item_no: "KAL-1000-1",
              category: "Blouse",
              product_name: "Maggam / Bridal Blouse",
              qty: 1,
              rate: 2500,
              cutting_wage: 200,
              stitching_wage: 600,
              fabric_color: "#B45309",
              addons: [{ name: "Crepe / Silk Lining", rate: 120 }],
              addons_total: 120,
              item_total: 2620,
              notes: "Completed bridal piece"
            }
          ],
          measurements: {},
          fitting_notes: "Delivered last month",
          photos: [],
          cutting_master: "Master Asha",
          stitching_master: "Master Ramesh",
          cutting_wage_total: 200,
          stitching_wage_total: 600,
          stage: "Delivered",
          order_date: monthsAgoDate(1, 14),
          delivery_schedule: "Custom Date",
          delivery_date: monthsAgoDate(1, 20),
          due_time: "",
          delivery_charge: 0,
          discount_type: "Fixed",
          discount_value: 120,
          subtotal_products: 2500,
          subtotal_addons: 120,
          total_amount: 2500,
          advance_paid: 2500,
          balance_due: 0,
          payment_status: "Paid",
          created_at: monthsAgoDate(1, 14)
        }
      ],
      alterations: [
        { id: "ALT-1", order_id: "KAL-1001", trial_date: todayPlus(0), notes: "Trial 1: Loosen right arm round by 0.25 inch", resolved: false }
      ],
      payments: [
        { id: "PAY-1", order_id: "KAL-1001", amount: 710, method: "UPI", note: "Advance", paid_at: todayPlus(-2) },
        { id: "PAY-2", order_id: "KAL-1002", amount: 600, method: "Cash", note: "Advance", paid_at: todayPlus(-4) },
        { id: "PAY-3", order_id: "KAL-1003", amount: 2000, method: "UPI", note: "Advance", paid_at: todayPlus(0) },
        { id: "PAY-4", order_id: "KAL-1000", amount: 2500, method: "UPI", note: "Full Settlement", paid_at: monthsAgoDate(1, 20) }
      ],
      expenses: [
        { id: "EXP-1", date: todayPlus(-3), category: "Materials", description: "Silk lining rolls & gold piping threads", amount: 850 },
        { id: "EXP-2", date: monthsAgoDate(1, 10), category: "Utilities", description: "Shop electricity & machine oil", amount: 1100 }
      ]
    };
  }

  function computePaymentStatus(total, paid) {
    const t = Number(total) || 0;
    const p = Number(paid) || 0;
    if (t <= 0 || p >= t) return "Paid";
    if (p > 0) return "Partial";
    return "Unpaid";
  }

  function ensureDefaults(db) {
    if (!db.categories || !db.categories.length) db.categories = [...CFG.DEFAULT_CATEGORIES];
    if (!db.products || !db.products.length) db.products = JSON.parse(JSON.stringify(CFG.DEFAULT_PRODUCTS));
    if (!db.addons || !db.addons.length) db.addons = JSON.parse(JSON.stringify(CFG.DEFAULT_ADDONS));
    if (!db.staff) db.staff = [];
    if (!db.customers) db.customers = [];
    if (!db.measurements) db.measurements = [];
    if (!db.orders) db.orders = [];
    if (!db.alterations) db.alterations = [];
    if (!db.payments) db.payments = [];
    if (!db.expenses) db.expenses = [];

    db.staff.forEach((s) => {
      if (!s.access_level) s.access_level = normalizeAccessLevel(s.role);
    });
    db.products.forEach((p) => {
      if (p.cutting_wage === undefined) p.cutting_wage = Math.round((Number(p.rate) || 0) * 0.12);
      if (p.stitching_wage === undefined) p.stitching_wage = Math.round((Number(p.rate) || 0) * 0.28);
    });
    db.orders.forEach((o) => {
      o.balance_due = Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
      o.payment_status = computePaymentStatus(o.total_amount, o.advance_paid);
      if (o.cutting_master === undefined) o.cutting_master = "";
      if (o.stitching_master === undefined) o.stitching_master = o.assigned_tailor || "";
      if (o.cutting_wage_total === undefined) {
        o.cutting_wage_total = (o.items || []).reduce((s, it) => s + (Number(it.cutting_wage) || 0) * (Number(it.qty) || 1), 0);
      }
      if (o.stitching_wage_total === undefined) {
        o.stitching_wage_total = (o.items || []).reduce((s, it) => s + (Number(it.stitching_wage) || 0) * (Number(it.qty) || 1), 0) || Number(o.wage_rate || 0);
      }
    });
    return db;
  }

  function getApiUrl() {
    return (localStorage.getItem(URL_KEY) || CFG.APPS_SCRIPT_URL || "").trim();
  }

  function setApiUrl(url) {
    localStorage.setItem(URL_KEY, (url || "").trim());
  }

  function isCloudMode() {
    return getApiUrl().startsWith("https://script.google.com/");
  }

  function getActiveStorageKey() {
    return isCloudMode() ? CACHE_KEY : LOCAL_KEY;
  }

  function loadCachedDB() {
    try {
      const raw = localStorage.getItem(getActiveStorageKey());
      if (raw) return ensureDefaults(JSON.parse(raw));
    } catch (e) {}
    if (!isCloudMode()) {
      const seed = createSeedData();
      localStorage.setItem(LOCAL_KEY, JSON.stringify(seed));
      return seed;
    }
    return null;
  }

  function saveCachedDB(db) {
    try { localStorage.setItem(getActiveStorageKey(), JSON.stringify(db)); } catch (e) {}
  }

  async function postCloud(action, payload, session) {
    activeSyncCount++;
    notifySync("Syncing...", true);
    try {
      const res = await fetch(getApiUrl(), {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action,
          pin: session ? session.pin : "",
          role: session ? session.access_level : "",
          payload: payload || {}
        })
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Apps Script error");
      return data;
    } finally {
      activeSyncCount = Math.max(0, activeSyncCount - 1);
      notifySync(activeSyncCount > 0 ? "Syncing..." : "Synced", activeSyncCount > 0);
    }
  }

  function compressImage(file, maxDim = 1000, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function nextCode(list, prefix, startNum) {
    let maxNum = startNum - 1;
    (list || []).forEach((item) => {
      const m = String(item.id || "").match(/(\d+)/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return prefix + (maxNum + 1);
  }

  window.KalanjaliAPI = {
    getApiUrl,
    setApiUrl,
    isCloudMode,
    compressImage,
    computePaymentStatus,
    normalizeAccessLevel,
    onSyncChange(fn) { syncListener = fn; },
    getCachedData() { return loadCachedDB(); },

    resetDemoData() {
      const seed = createSeedData();
      localStorage.setItem(LOCAL_KEY, JSON.stringify(seed));
      return seed;
    },

    async testConnection(url) {
      const target = (url || getApiUrl()).trim();
      if (!target) throw new Error("Enter your Google Apps Script Web App URL.");
      const res = await fetch(target, { method: "GET", redirect: "follow" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Invalid response");
      return data;
    },

    async login(pin) {
      if (isCloudMode()) {
        const res = await postCloud("login", { pin: String(pin).trim() });
        const u = res.user;
        u.access_level = u.access_level || normalizeAccessLevel(u.role);
        return u;
      }
      const db = loadCachedDB();
      const user = db.staff.find((s) => String(s.pin) === String(pin).trim());
      if (!user) throw new Error("Invalid PIN. Default PINs: 1234 (Owner), 2222 (Front Desk), 3333 (Master Asha), 4444 (Master Ramesh)");
      user.access_level = user.access_level || normalizeAccessLevel(user.role);
      return user;
    },

    async fetchAllData(session) {
      if (isCloudMode()) {
        const res = await postCloud("getAllData", {}, session);
        const normalized = ensureDefaults(res.data);
        saveCachedDB(normalized);
        return normalized;
      }
      const db = loadCachedDB();
      if (session && session.access_level === "employee") {
        return {
          ...db,
          payments: [],
          expenses: [],
          orders: db.orders.map((o) => ({ ...o, total_amount: 0, advance_paid: 0, balance_due: 0 }))
        };
      }
      return db;
    },

    async uploadPhoto(file, orderCode, session) {
      const dataUrl = await compressImage(file);
      if (isCloudMode()) {
        const base64 = dataUrl.split(",")[1];
        const fileName = `${orderCode || "KAL"}_${Date.now()}.jpg`;
        const res = await postCloud("uploadPhoto", { fileName, mimeType: "image/jpeg", base64 }, session);
        return res.url;
      }
      return dataUrl;
    },

    createOrderOptimistic(db, payload, session, onCloudError) {
      const cleanPhone = String(payload.customer_phone || "").replace(/\D/g, "").slice(-10);
      let customer = db.customers.find((c) => String(c.phone).replace(/\D/g, "").slice(-10) === cleanPhone);
      const today = new Date().toISOString().split("T")[0];
      if (!customer) {
        customer = {
          id: nextCode(db.customers, "K-", 1001),
          name: payload.customer_name,
          phone: cleanPhone,
          address: payload.customer_address || "",
          style_notes: payload.customer_style_notes || "",
          created_at: today
        };
        db.customers.unshift(customer);
      } else {
        customer.name = payload.customer_name || customer.name;
        if (payload.customer_address !== undefined) customer.address = payload.customer_address;
        if (payload.customer_style_notes !== undefined) customer.style_notes = payload.customer_style_notes;
      }

      // Compute preset cutting & stitching wages silently from the preset product catalog!
      const items = (payload.items || []).map((it) => {
        const prodMatch = (db.products || []).find((p) => p.name === it.product_name && p.category === it.category)
          || (db.products || []).find((p) => p.name === it.product_name);
        return {
          ...it,
          cutting_wage: prodMatch ? Number(prodMatch.cutting_wage || 0) : 0,
          stitching_wage: prodMatch ? Number(prodMatch.stitching_wage || 0) : 0
        };
      });
      const cuttingWageTotal = items.reduce((s, it) => s + (Number(it.cutting_wage) || 0) * (Number(it.qty) || 1), 0);
      const stitchingWageTotal = items.reduce((s, it) => s + (Number(it.stitching_wage) || 0) * (Number(it.qty) || 1), 0);

      const orderId = payload.id || nextCode(db.orders, "KAL-", 1001);
      const total = Number(payload.total_amount) || 0;
      const advance = Number(payload.advance_paid) || 0;
      const balance = Math.max(0, total - advance);

      const order = {
        ...payload,
        id: orderId,
        customer_id: customer.id,
        customer_phone: cleanPhone,
        items,
        cutting_master: "",
        stitching_master: "",
        cutting_wage_total: cuttingWageTotal,
        stitching_wage_total: stitchingWageTotal,
        stage: "Placed",
        total_amount: total,
        advance_paid: advance,
        balance_due: balance,
        payment_status: computePaymentStatus(total, advance),
        created_at: today
      };

      db.orders.unshift(order);

      if (payload.measurements && Object.values(payload.measurements).some((v) => String(v || "").trim())) {
        db.measurements.unshift({
          id: "M-" + Date.now(),
          customer_id: customer.id,
          garment_type: payload.garment_type || "Blouse",
          specs: payload.measurements,
          fit_notes: payload.fitting_notes || "",
          recorded_at: today
        });
      }

      if (advance > 0) {
        db.payments.unshift({
          id: "PAY-" + Date.now(),
          order_id: orderId,
          amount: advance,
          method: payload.payment_method || "UPI",
          note: "Advance",
          paid_at: today
        });
      }

      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("createOrder", order, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
      return order;
    },

    updateOrderOptimistic(db, payload, session, onCloudError) {
      const idx = db.orders.findIndex((o) => o.id === payload.id);
      if (idx === -1) return null;
      const old = db.orders[idx];
      const today = new Date().toISOString().split("T")[0];

      const customer = db.customers.find((c) => c.id === old.customer_id);
      if (customer) {
        if (payload.customer_name) customer.name = payload.customer_name;
        if (payload.customer_phone) customer.phone = String(payload.customer_phone).replace(/\D/g, "").slice(-10);
        if (payload.customer_address !== undefined) customer.address = payload.customer_address;
        if (payload.customer_style_notes !== undefined) customer.style_notes = payload.customer_style_notes;
      }

      const measChanged = JSON.stringify(old.measurements || {}) !== JSON.stringify(payload.measurements || {});
      if (measChanged) {
        db.measurements.unshift({
          id: "M-" + Date.now(),
          customer_id: old.customer_id,
          garment_type: payload.garment_type || old.garment_type,
          specs: payload.measurements || {},
          fit_notes: payload.fitting_notes || "Updated in editor",
          recorded_at: today
        });
      }

      const updated = {
        ...old,
        ...payload,
        customer_phone: payload.customer_phone ? String(payload.customer_phone).replace(/\D/g, "").slice(-10) : old.customer_phone
      };
      updated.balance_due = Math.max(0, (Number(updated.total_amount) || 0) - (Number(updated.advance_paid) || 0));
      updated.payment_status = computePaymentStatus(updated.total_amount, updated.advance_paid);
      db.orders[idx] = updated;
      saveCachedDB(db);

      if (isCloudMode()) {
        postCloud("updateOrder", { ...updated, customer_style_notes: payload.customer_style_notes }, session).catch((err) => {
          if (onCloudError) onCloudError(err);
        });
      }
      return updated;
    },

    updateStageAndMasterOptimistic(db, { order_id, stage, cutting_master, stitching_master }, session, onCloudError) {
      const o = db.orders.find((x) => x.id === order_id);
      if (!o) return;
      if (stage) o.stage = stage;
      if (cutting_master !== undefined) o.cutting_master = cutting_master;
      if (stitching_master !== undefined) o.stitching_master = stitching_master;
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("updateStage", { order_id, stage: o.stage, cutting_master: o.cutting_master, stitching_master: o.stitching_master }, session)
          .catch((err) => { if (onCloudError) onCloudError(err); });
      }
    },

    settleAndDeliverOptimistic(db, { order_id, stage, payment_amount, payment_method, payment_note }, session, onCloudError) {
      const o = db.orders.find((x) => x.id === order_id);
      if (!o) return null;
      const amt = Number(payment_amount) || 0;
      const today = new Date().toISOString().split("T")[0];
      if (stage) o.stage = stage;
      if (amt > 0) {
        o.advance_paid = (Number(o.advance_paid) || 0) + amt;
        o.balance_due = Math.max(0, (Number(o.total_amount) || 0) - o.advance_paid);
        o.payment_status = computePaymentStatus(o.total_amount, o.advance_paid);
        db.payments.unshift({
          id: "PAY-" + Date.now(),
          order_id,
          amount: amt,
          method: payment_method || "UPI",
          note: payment_note || (stage === "Delivered" ? "Final Delivery Payment" : "Balance Settlement"),
          paid_at: today
        });
      }
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("deliverAndPay", {
          order_id,
          stage: stage || o.stage,
          amount: amt,
          method: payment_method || "UPI",
          note: payment_note || (stage === "Delivered" ? "Final Delivery Payment" : "Balance Settlement")
        }, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
      return o;
    },

    addAlterationOptimistic(db, orderId, notes, session, onCloudError) {
      const alt = { id: "ALT-" + Date.now(), order_id: orderId, trial_date: new Date().toISOString().split("T")[0], notes, resolved: false };
      db.alterations.unshift(alt);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("addAlteration", alt, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
      return alt;
    },

    toggleAlterationOptimistic(db, altId, resolved, session, onCloudError) {
      const alt = db.alterations.find((a) => a.id === altId);
      if (alt) alt.resolved = resolved;
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("toggleAlteration", { id: altId, resolved }, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
    },

    addCategoryOptimistic(db, categoryName, session, onCloudError) {
      const clean = categoryName.trim();
      if (!clean) return;
      if (!db.categories.includes(clean)) db.categories.push(clean);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("saveCategory", { name: clean }, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
    },

    saveProductOptimistic(db, product, session, onCloudError) {
      const prod = {
        id: product.id || ("PRD-" + Date.now()),
        category: product.category,
        name: product.name.trim(),
        rate: Number(product.rate) || 0,
        cutting_wage: Number(product.cutting_wage) || 0,
        stitching_wage: Number(product.stitching_wage) || 0
      };
      if (!db.categories.includes(prod.category)) db.categories.push(prod.category);
      const idx = db.products.findIndex((p) => p.id === prod.id);
      if (idx > -1) db.products[idx] = prod;
      else db.products.push(prod);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("saveProduct", prod, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
      return prod;
    },

    deleteProductOptimistic(db, id, session, onCloudError) {
      db.products = db.products.filter((p) => p.id !== id);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("deleteProduct", { id }, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
    },

    saveAddonOptimistic(db, addon, session, onCloudError) {
      const item = {
        id: addon.id || ("ADN-" + Date.now()),
        name: addon.name.trim(),
        rate: Number(addon.rate) || 0
      };
      const idx = db.addons.findIndex((a) => a.id === item.id);
      if (idx > -1) db.addons[idx] = item;
      else db.addons.push(item);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("saveAddon", item, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
      return item;
    },

    deleteAddonOptimistic(db, id, session, onCloudError) {
      db.addons = db.addons.filter((a) => a.id !== id);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("deleteAddon", { id }, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
    },

    saveStaffOptimistic(db, staffMember, session, onCloudError) {
      const role = staffMember.role.trim() || "Stitching Master";
      const s = {
        id: staffMember.id || ("STF-" + Date.now()),
        name: staffMember.name.trim(),
        role,
        access_level: staffMember.access_level || normalizeAccessLevel(role),
        pin: String(staffMember.pin || "7777").trim(),
        phone: staffMember.phone || ""
      };
      const idx = db.staff.findIndex((x) => x.id === s.id);
      if (idx > -1) db.staff[idx] = s;
      else db.staff.push(s);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("saveStaff", s, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
      return s;
    },

    deleteStaffOptimistic(db, id, session, onCloudError) {
      db.staff = db.staff.filter((s) => s.id !== id);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("deleteStaff", { id }, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
    },

    addExpenseOptimistic(db, expense, session, onCloudError) {
      const exp = {
        id: "EXP-" + Date.now(),
        date: expense.date || new Date().toISOString().split("T")[0],
        category: expense.category || "Materials",
        description: expense.description.trim(),
        amount: Number(expense.amount) || 0
      };
      db.expenses.unshift(exp);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("addExpense", exp, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
      return exp;
    },

    deleteExpenseOptimistic(db, id, session, onCloudError) {
      db.expenses = db.expenses.filter((x) => x.id !== id);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("deleteExpense", { id }, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
    }
  };
})();
