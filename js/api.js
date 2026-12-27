// ============================================================
// KALANJALI ZERO-LATENCY API LAYER
// Stale-While-Revalidate Cache + Optimistic UI + Background Queue
// ============================================================

(function() {
  const CFG = window.KALANJALI_CONFIG;
  const LOCAL_KEY = "kalanjali_db_v2";
  const CACHE_KEY = "kalanjali_cloud_cache_v2";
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

  function createSeedData() {
    return {
      staff: [
        { id: "STF-1", name: "Admin / Owner", role: "owner", pin: "1234", phone: "" },
        { id: "STF-2", name: "Front Desk", role: "front_desk", pin: "2222", phone: "" },
        { id: "STF-3", name: "Master Ramesh", role: "tailor", pin: "3333", phone: "" },
        { id: "STF-4", name: "Master Suresh", role: "tailor", pin: "4444", phone: "" },
        { id: "STF-5", name: "Lakshmi Tailor", role: "tailor", pin: "5555", phone: "" }
      ],
      categories: [...CFG.DEFAULT_CATEGORIES],
      products: JSON.parse(JSON.stringify(CFG.DEFAULT_PRODUCTS)),
      addons: JSON.parse(JSON.stringify(CFG.DEFAULT_ADDONS)),
      customers: [
        { id: "K-1001", name: "Priya Sharma", phone: "9845012345", address: "Hanamkonda, Telangana", style_notes: "Prefers silk lining, normal fit, boat neck", created_at: todayPlus(-30) },
        { id: "K-1002", name: "Ananya Reddy", phone: "9440188231", address: "Mancherial, Telangana", style_notes: "Elbow sleeves with gold piping", created_at: todayPlus(-15) },
        { id: "K-1003", name: "Deepika Rao", phone: "9880455112", address: "Warangal, Telangana", style_notes: "Schedule 1 trial before wedding dates", created_at: todayPlus(-8) }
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
          garment_title: "4 Dot Blouse",
          items: [
            {
              item_no: "KAL-1001-1",
              category: "Blouse",
              product_name: "4 Dot Blouse",
              qty: 1,
              rate: 600,
              fabric_color: "#DC2626",
              addons: [
                { name: "Cotton Lining", rate: 70 },
                { name: "Fall & Pico Combo", rate: 140 }
              ],
              addons_total: 210,
              item_total: 810,
              notes: "Back hook, gold piping"
            }
          ],
          measurements: {
            height: "14.5", full_shoulder: "14.5", back_neck_height: "10",
            front_neck_height: "7", bust_point_center: "9.5", upper_chest: "35",
            center_chest: "36", waist: "30", sleeve_length: "10",
            sleeve_round: "11.5", arm_round: "16", shoulder_finishing: "2.75",
            armhole: "7.5", cloth_normal: "0.8m", cloth_model: "Silk", measurement_ref: "4 Dot Blouse"
          },
          fitting_notes: "Back hook, gold piping, neat princess finishing",
          photos: [],
          assigned_tailor: "Master Ramesh",
          stage: "Stitching",
          order_date: todayPlus(-2),
          delivery_schedule: "Custom Date",
          delivery_date: todayPlus(1),
          due_time: "18:00",
          delivery_charge: 0,
          discount_type: "Fixed",
          discount_value: 0,
          subtotal_products: 600,
          subtotal_addons: 210,
          total_amount: 810,
          advance_paid: 300,
          balance_due: 510,
          payment_status: "Partial",
          wage_rate: 250,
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
              fabric_color: "#0F766E",
              addons: [{ name: "Concealed Side Zip", rate: 70 }],
              addons_total: 70,
              item_total: 1670,
              notes: "Full flare with lining"
            }
          ],
          measurements: {
            height: "45", full_shoulder: "15", upper_chest: "37", center_chest: "38",
            waist: "32", hip: "40", sleeve_length: "11", sleeve_round: "12", arm_round: "16.5",
            front_neck_height: "6.5", back_neck_height: "8"
          },
          fitting_notes: "Concealed side zip on left",
          photos: [],
          assigned_tailor: "Master Suresh",
          stage: "Ready",
          order_date: todayPlus(-4),
          delivery_schedule: "Standard (5 Days)",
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
          wage_rate: 450,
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
              fabric_color: "#9D174D",
              addons: [
                { name: "Padded Cups", rate: 150 },
                { name: "Tassels / Latkans", rate: 150 }
              ],
              addons_total: 300,
              item_total: 4800,
              notes: "Heavy bridal latkans and cane-cane"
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
          assigned_tailor: "Lakshmi Tailor",
          stage: "Cutting",
          order_date: todayPlus(-1),
          delivery_schedule: "Express / Urgent (2 Days)",
          delivery_date: todayPlus(1),
          due_time: "19:00",
          delivery_charge: 150,
          discount_type: "Fixed",
          discount_value: 0,
          subtotal_products: 4500,
          subtotal_addons: 300,
          total_amount: 4950,
          advance_paid: 2000,
          balance_due: 2950,
          payment_status: "Partial",
          wage_rate: 1200,
          created_at: todayPlus(-1)
        }
      ],
      alterations: [
        { id: "ALT-1", order_id: "KAL-1001", trial_date: todayPlus(0), notes: "Trial 1: Loosen right arm round by 0.25 inch", resolved: false }
      ],
      payments: [
        { id: "PAY-1", order_id: "KAL-1001", amount: 300, method: "UPI", note: "Advance", paid_at: todayPlus(-2) },
        { id: "PAY-2", order_id: "KAL-1002", amount: 600, method: "Cash", note: "Advance", paid_at: todayPlus(-4) },
        { id: "PAY-3", order_id: "KAL-1003", amount: 2000, method: "UPI", note: "Advance", paid_at: todayPlus(-1) }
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
    db.orders.forEach((o) => {
      o.balance_due = Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
      o.payment_status = computePaymentStatus(o.total_amount, o.advance_paid);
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
    try {
      localStorage.setItem(getActiveStorageKey(), JSON.stringify(db));
    } catch (e) {
      // Fallback if localStorage approaches quota with local base64 images
      console.warn("Cache storage warning:", e);
    }
  }

  async function postCloud(action, payload, session) {
    activeSyncCount++;
    notifySync("Syncing to Google Sheets...", true);
    try {
      const res = await fetch(getApiUrl(), {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action,
          pin: session ? session.pin : "",
          role: session ? session.role : "",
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

  // Compress images in browser (~100 KB JPEG) for rapid Google Drive upload
  function compressImage(file, maxDim = 1000, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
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
        return res.user;
      }
      const db = loadCachedDB();
      const user = db.staff.find((s) => String(s.pin) === String(pin).trim());
      if (!user) throw new Error("Invalid PIN. Default PINs: 1234 (Owner), 2222 (Front Desk), 3333 (Tailor)");
      return user;
    },

    // Stale-while-revalidate fetch
    async fetchAllData(session) {
      if (isCloudMode()) {
        const res = await postCloud("getAllData", {}, session);
        const normalized = ensureDefaults(res.data);
        saveCachedDB(normalized);
        return normalized;
      }
      const db = loadCachedDB();
      if (session && session.role === "tailor") {
        return {
          ...db,
          payments: [],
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

    // Optimistic Create Order: updates local state immediately (0 ms) and syncs in background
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

      const orderId = payload.id || nextCode(db.orders, "KAL-", 1001);
      const total = Number(payload.total_amount) || 0;
      const advance = Number(payload.advance_paid) || 0;
      const balance = Math.max(0, total - advance);

      const order = {
        ...payload,
        id: orderId,
        customer_id: customer.id,
        customer_phone: cleanPhone,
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
        postCloud("createOrder", order, session).catch((err) => {
          if (onCloudError) onCloudError(err);
        });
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
          fit_notes: payload.fitting_notes || "Updated during edit",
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

    updateStageOptimistic(db, orderId, stage, session, onCloudError) {
      const o = db.orders.find((x) => x.id === orderId);
      if (!o) return;
      o.stage = stage;
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("updateStage", { order_id: orderId, stage }, session).catch((err) => {
          if (onCloudError) onCloudError(err);
        });
      }
    },

    // Atomic Delivery + Payment Settlement (solves the Delivered-still-showing-Pending problem!)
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
          note: payment_note || (stage === "Delivered" ? "Final Delivery Settlement" : "Payment Received"),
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
          note: payment_note || (stage === "Delivered" ? "Final Delivery Settlement" : "Payment Received")
        }, session).catch((err) => {
          if (onCloudError) onCloudError(err);
        });
      }
      return o;
    },

    addAlterationOptimistic(db, orderId, notes, session, onCloudError) {
      const alt = {
        id: "ALT-" + Date.now(),
        order_id: orderId,
        trial_date: new Date().toISOString().split("T")[0],
        notes,
        resolved: false
      };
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
        rate: Number(product.rate) || 0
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

    addStaffOptimistic(db, staffMember, session, onCloudError) {
      const s = {
        id: "STF-" + Date.now(),
        name: staffMember.name.trim(),
        role: staffMember.role || "tailor",
        pin: String(staffMember.pin || "6666"),
        phone: staffMember.phone || ""
      };
      db.staff.push(s);
      saveCachedDB(db);
      if (isCloudMode()) {
        postCloud("addStaff", s, session).catch((err) => { if (onCloudError) onCloudError(err); });
      }
      return s;
    }
  };
})();
