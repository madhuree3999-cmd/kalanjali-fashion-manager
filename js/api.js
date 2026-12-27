// ============================================================
// KALANJALI API LAYER (Google Apps Script + Local Demo Fallback)
// ============================================================

(function() {
  const STORAGE_KEY = "kalanjali_local_db_v1";
  const URL_KEY = "kalanjali_api_url";

  function todayPlus(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split("T")[0];
  }

  function createSeedData() {
    return {
      staff: [
        { id: "STF-1", name: "Admin / Owner", role: "owner", pin: "1234", phone: "+91 90000 00001" },
        { id: "STF-2", name: "Front Desk", role: "front_desk", pin: "2222", phone: "+91 90000 00002" },
        { id: "STF-3", name: "Master Ramesh", role: "tailor", pin: "3333", phone: "+91 90000 00003" },
        { id: "STF-4", name: "Master Suresh", role: "tailor", pin: "4444", phone: "+91 90000 00004" },
        { id: "STF-5", name: "Lakshmi Tailor", role: "tailor", pin: "5555", phone: "+91 90000 00005" }
      ],
      customers: [
        { id: "K-1042", name: "Priya Sharma", phone: "9845012345", style_notes: "Prefers silk, zardozi, normal fit, boat neck alignment", created_at: todayPlus(-60) },
        { id: "K-1041", name: "Ananya Reddy", phone: "9440188231", style_notes: "Likes elbow sleeves with subtle gold piping", created_at: todayPlus(-40) },
        { id: "K-1040", name: "Meera Nair", phone: "9912345678", style_notes: "Prefers padded blouses with back hook", created_at: todayPlus(-25) },
        { id: "K-1039", name: "Deepika Rao", phone: "9880455112", style_notes: "Bridal fittings - always schedule 1 trial prior to event", created_at: todayPlus(-14) },
        { id: "K-1038", name: "Vani Prasad", phone: "9008211440", style_notes: "Comfort fit kurtis with side pockets", created_at: todayPlus(-10) },
        { id: "K-1037", name: "Kavitha Patel", phone: "9123456789", style_notes: "Maggam work specialist orders, deep U back neck", created_at: todayPlus(-5) }
      ],
      measurements: [
        {
          id: "M-1",
          customer_id: "K-1042",
          garment_type: "Saree Blouse",
          specs: { length: "14.5", chest: "36", waist: "30", shoulder: "14.5", sleeve_length: "10", armhole: "16", front_neck: "7", back_neck: "10", apex: "9.5" },
          fit_notes: "Original measurements from Oct bridal set",
          recorded_at: todayPlus(-45)
        },
        {
          id: "M-2",
          customer_id: "K-1042",
          garment_type: "Saree Blouse",
          specs: { length: "14.5", chest: "36", waist: "30.5", shoulder: "14.5", sleeve_length: "10", armhole: "16", front_neck: "7", back_neck: "10", apex: "9.5" },
          fit_notes: "Normal fit, front darts, boat neck alignment",
          recorded_at: todayPlus(-2)
        },
        {
          id: "M-3",
          customer_id: "K-1041",
          garment_type: "Kurti",
          specs: { length: "44", chest: "38", waist: "32", hip: "40", shoulder: "15", sleeve_length: "11", armhole: "16.5", front_neck: "6.5", back_neck: "8" },
          fit_notes: "A-line silk cut with lining",
          recorded_at: todayPlus(-3)
        }
      ],
      orders: [
        {
          id: "KAL-1042",
          customer_id: "K-1042",
          customer_name: "Priya Sharma",
          customer_phone: "9845012345",
          garment_type: "Saree Blouse",
          garment_title: "Saree Blouse (Bridal, Zardozi)",
          measurements: { length: "14.5", chest: "36", waist: "30.5", shoulder: "14.5", sleeve_length: "10", armhole: "16", front_neck: "7", back_neck: "10", apex: "9.5" },
          fall_pico: true,
          style_tags: ["Boat Neck", "Back Hook", "Gold Piping", "Padded", "Tassels"],
          fitting_notes: "Normal fit, front darts, boat neck alignment",
          photos: [],
          assigned_tailor: "Master Ramesh",
          stage: "Stitching",
          delivery_date: todayPlus(1),
          total_amount: 4500,
          advance_paid: 1000,
          balance_due: 3500,
          wage_rate: 900,
          created_at: todayPlus(-2)
        },
        {
          id: "KAL-1041",
          customer_id: "K-1041",
          customer_name: "Ananya Reddy",
          customer_phone: "9440188231",
          garment_type: "Kurti",
          garment_title: "Anarkali Suit (Silk)",
          measurements: { length: "44", chest: "38", waist: "32", hip: "40", shoulder: "15", sleeve_length: "11", armhole: "16.5", front_neck: "6.5", back_neck: "8" },
          fall_pico: false,
          style_tags: ["Elbow Sleeve", "Gold Piping", "Lining"],
          fitting_notes: "Full flare with concealed side zip",
          photos: [],
          assigned_tailor: "Master Suresh",
          stage: "Cutting",
          delivery_date: todayPlus(0),
          total_amount: 6000,
          advance_paid: 1200,
          balance_due: 4800,
          wage_rate: 1100,
          created_at: todayPlus(-3)
        },
        {
          id: "KAL-1040",
          customer_id: "K-1040",
          customer_name: "Meera Nair",
          customer_phone: "9912345678",
          garment_type: "Saree Blouse",
          garment_title: "Designer Blouse (Boat Neck)",
          measurements: { length: "14", chest: "34", waist: "28", shoulder: "14", sleeve_length: "9.5", armhole: "15.5", front_neck: "6.5", back_neck: "9.5", apex: "9" },
          fall_pico: true,
          style_tags: ["Boat Neck", "Back Hook", "Padded"],
          fitting_notes: "Neat princess cut finish",
          photos: [],
          assigned_tailor: "Master Ramesh",
          stage: "Stitching",
          delivery_date: todayPlus(2),
          total_amount: 2200,
          advance_paid: 1000,
          balance_due: 1200,
          wage_rate: 550,
          created_at: todayPlus(-2)
        },
        {
          id: "KAL-1039",
          customer_id: "K-1039",
          customer_name: "Deepika Rao",
          customer_phone: "9880455112",
          garment_type: "Lehenga",
          garment_title: "Lehenga Choli (Georgette)",
          measurements: { skirt_length: "42", waist: "29", hip: "37", blouse_length: "14", chest: "35", shoulder: "14", sleeve_length: "5", front_neck: "7.5", back_neck: "10" },
          fall_pico: false,
          style_tags: ["Padded", "Tassels", "Dori Back", "Lining"],
          fitting_notes: "Add heavy cane-cane and custom latkans",
          photos: [],
          assigned_tailor: "Lakshmi Tailor",
          stage: "Trial",
          delivery_date: todayPlus(3),
          total_amount: 12500,
          advance_paid: 4000,
          balance_due: 8500,
          wage_rate: 2200,
          created_at: todayPlus(-5)
        },
        {
          id: "KAL-1038",
          customer_id: "K-1038",
          customer_name: "Vani Prasad",
          customer_phone: "9008211440",
          garment_type: "Salwar",
          garment_title: "Kurti with Palazzo",
          measurements: { top_length: "42", chest: "39", waist: "34", hip: "42", bottom_length: "39", thigh: "24", knee: "18", mohri: "22", sleeve_length: "15" },
          fall_pico: false,
          style_tags: ["Lining"],
          fitting_notes: "Elastic waist on palazzo with pocket",
          photos: [],
          assigned_tailor: "Master Suresh",
          stage: "Ready",
          delivery_date: todayPlus(0),
          total_amount: 2500,
          advance_paid: 1000,
          balance_due: 1500,
          wage_rate: 600,
          created_at: todayPlus(-6)
        },
        {
          id: "KAL-1037",
          customer_id: "K-1037",
          customer_name: "Kavitha Patel",
          customer_phone: "9123456789",
          garment_type: "Saree Blouse",
          garment_title: "Saree Blouse (Silk Maggam)",
          measurements: { length: "15", chest: "37", waist: "31", shoulder: "14.5", sleeve_length: "10.5", armhole: "16", front_neck: "7", back_neck: "10.5", apex: "10" },
          fall_pico: true,
          style_tags: ["Maggam Work", "Back Hook", "Tassels", "Lining"],
          fitting_notes: "Double lining for heavy maggam embroidery",
          photos: [],
          assigned_tailor: "Master Ramesh",
          stage: "Cutting",
          delivery_date: todayPlus(4),
          total_amount: 7500,
          advance_paid: 2500,
          balance_due: 5000,
          wage_rate: 1200,
          created_at: todayPlus(-1)
        }
      ],
      alterations: [
        { id: "ALT-1", order_id: "KAL-1042", trial_date: todayPlus(0), notes: "Trial 1: Loosen right armhole slightly by 0.25 inch", resolved: false }
      ],
      payments: [
        { id: "PAY-1", order_id: "KAL-1042", amount: 1000, method: "UPI", paid_at: todayPlus(-2) },
        { id: "PAY-2", order_id: "KAL-1041", amount: 1200, method: "Cash", paid_at: todayPlus(-3) },
        { id: "PAY-3", order_id: "KAL-1040", amount: 1000, method: "UPI", paid_at: todayPlus(-2) },
        { id: "PAY-4", order_id: "KAL-1039", amount: 4000, method: "UPI", paid_at: todayPlus(-5) },
        { id: "PAY-5", order_id: "KAL-1038", amount: 1000, method: "Cash", paid_at: todayPlus(-6) },
        { id: "PAY-6", order_id: "KAL-1037", amount: 2500, method: "UPI", paid_at: todayPlus(-1) }
      ]
    };
  }

  function loadLocalDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedData();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
        return seed;
      }
      return JSON.parse(raw);
    } catch (e) {
      const seed = createSeedData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
  }

  function saveLocalDB(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function getApiUrl() {
    return (localStorage.getItem(URL_KEY) || window.KALANJALI_CONFIG.APPS_SCRIPT_URL || "").trim();
  }

  function setApiUrl(url) {
    localStorage.setItem(URL_KEY, (url || "").trim());
  }

  function isCloudMode() {
    return getApiUrl().startsWith("https://script.google.com/");
  }

  async function callCloud(action, payload, session) {
    const url = getApiUrl();
    const res = await fetch(url, {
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
    if (!res.ok) throw new Error("Network error: " + res.status);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "Apps Script request failed");
    return data;
  }

  // Compress images in browser to ~120KB JPEG before uploading to Google Drive
  function compressImage(file, maxDim = 1100, quality = 0.74) {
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
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(dataUrl);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function nextOrderCode(orders) {
    let maxNum = 1042;
    (orders || []).forEach((o) => {
      const m = String(o.id || "").match(/(\d+)/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return "KAL-" + (maxNum + 1);
  }

  function nextCustomerCode(customers) {
    let maxNum = 1042;
    (customers || []).forEach((c) => {
      const m = String(c.id || "").match(/(\d+)/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return "K-" + (maxNum + 1);
  }

  window.KalanjaliAPI = {
    getApiUrl,
    setApiUrl,
    isCloudMode,
    compressImage,

    resetDemoData() {
      const seed = createSeedData();
      saveLocalDB(seed);
      return seed;
    },

    async testConnection(url) {
      const target = (url || getApiUrl()).trim();
      if (!target) throw new Error("Please enter your Apps Script Web App URL.");
      const res = await fetch(target, { method: "GET", redirect: "follow" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Invalid response");
      return data;
    },

    async login(pin) {
      if (isCloudMode()) {
        const res = await callCloud("login", { pin: String(pin).trim() });
        return res.user;
      }
      const db = loadLocalDB();
      const user = db.staff.find((s) => String(s.pin) === String(pin).trim());
      if (!user) throw new Error("Invalid PIN. Demo PINs: 1234 (Owner), 2222 (Front Desk), 3333 (Tailor)");
      return user;
    },

    async getAllData(session) {
      if (isCloudMode()) {
        const res = await callCloud("getAllData", {}, session);
        return res.data;
      }
      const db = loadLocalDB();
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
        const res = await callCloud("uploadPhoto", { fileName, mimeType: "image/jpeg", base64 }, session);
        return res.url;
      }
      return dataUrl;
    },

    async createOrder(payload, session) {
      if (isCloudMode()) {
        const res = await callCloud("createOrder", payload, session);
        return res.order;
      }
      const db = loadLocalDB();
      const cleanPhone = String(payload.customer_phone || "").replace(/\D/g, "").slice(-10);
      let customer = db.customers.find((c) => String(c.phone).replace(/\D/g, "").slice(-10) === cleanPhone);
      if (!customer) {
        customer = {
          id: nextCustomerCode(db.customers),
          name: payload.customer_name,
          phone: cleanPhone,
          style_notes: payload.customer_style_notes || "",
          created_at: new Date().toISOString().split("T")[0]
        };
        db.customers.unshift(customer);
      } else {
        customer.name = payload.customer_name || customer.name;
        if (payload.customer_style_notes) customer.style_notes = payload.customer_style_notes;
      }

      const orderId = nextOrderCode(db.orders);
      const total = Number(payload.total_amount) || 0;
      const advance = Number(payload.advance_paid) || 0;
      const balance = Math.max(0, total - advance);

      const order = {
        id: orderId,
        customer_id: customer.id,
        customer_name: customer.name,
        customer_phone: customer.phone,
        garment_type: payload.garment_type,
        garment_title: payload.garment_title || payload.garment_type,
        measurements: payload.measurements || {},
        fall_pico: Boolean(payload.fall_pico),
        style_tags: payload.style_tags || [],
        fitting_notes: payload.fitting_notes || "",
        photos: payload.photos || [],
        assigned_tailor: payload.assigned_tailor || "Master Ramesh",
        stage: "Placed",
        delivery_date: payload.delivery_date,
        total_amount: total,
        advance_paid: advance,
        balance_due: balance,
        wage_rate: Number(payload.wage_rate) || 0,
        created_at: new Date().toISOString().split("T")[0]
      };
      db.orders.unshift(order);

      db.measurements.unshift({
        id: "M-" + Date.now(),
        customer_id: customer.id,
        garment_type: payload.garment_type,
        specs: payload.measurements || {},
        fit_notes: payload.fitting_notes || "",
        recorded_at: new Date().toISOString().split("T")[0]
      });

      if (advance > 0) {
        db.payments.unshift({
          id: "PAY-" + Date.now(),
          order_id: orderId,
          amount: advance,
          method: payload.payment_method || "UPI",
          paid_at: new Date().toISOString().split("T")[0]
        });
      }

      saveLocalDB(db);
      return order;
    },

    async updateOrder(payload, session) {
      if (isCloudMode()) {
        const res = await callCloud("updateOrder", payload, session);
        return res.order;
      }
      const db = loadLocalDB();
      const idx = db.orders.findIndex((o) => o.id === payload.id);
      if (idx === -1) throw new Error("Order not found");
      const old = db.orders[idx];

      const customer = db.customers.find((c) => c.id === old.customer_id);
      if (customer) {
        if (payload.customer_name) customer.name = payload.customer_name;
        if (payload.customer_phone) customer.phone = String(payload.customer_phone).replace(/\D/g, "").slice(-10);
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
          recorded_at: new Date().toISOString().split("T")[0]
        });
      }

      const updated = {
        ...old,
        customer_name: payload.customer_name || old.customer_name,
        customer_phone: payload.customer_phone ? String(payload.customer_phone).replace(/\D/g, "").slice(-10) : old.customer_phone,
        garment_title: payload.garment_title || old.garment_title,
        stage: payload.stage || old.stage,
        assigned_tailor: payload.assigned_tailor || old.assigned_tailor,
        delivery_date: payload.delivery_date || old.delivery_date,
        measurements: payload.measurements || old.measurements,
        fall_pico: payload.fall_pico !== undefined ? payload.fall_pico : old.fall_pico,
        fitting_notes: payload.fitting_notes !== undefined ? payload.fitting_notes : old.fitting_notes,
        photos: payload.photos || old.photos,
        wage_rate: payload.wage_rate !== undefined ? Number(payload.wage_rate) : old.wage_rate
      };
      db.orders[idx] = updated;
      saveLocalDB(db);
      return updated;
    },

    async updateStage(orderId, stage, session) {
      if (isCloudMode()) {
        await callCloud("updateStage", { order_id: orderId, stage }, session);
        return true;
      }
      const db = loadLocalDB();
      const o = db.orders.find((x) => x.id === orderId);
      if (o) {
        o.stage = stage;
        saveLocalDB(db);
      }
      return true;
    },

    async addAlteration(orderId, notes, session) {
      if (isCloudMode()) {
        const res = await callCloud("addAlteration", { order_id: orderId, notes }, session);
        return res.alteration;
      }
      const db = loadLocalDB();
      const alt = {
        id: "ALT-" + Date.now(),
        order_id: orderId,
        trial_date: new Date().toISOString().split("T")[0],
        notes,
        resolved: false
      };
      db.alterations.unshift(alt);
      saveLocalDB(db);
      return alt;
    },

    async toggleAlteration(altId, resolved, session) {
      if (isCloudMode()) {
        await callCloud("toggleAlteration", { id: altId, resolved }, session);
        return true;
      }
      const db = loadLocalDB();
      const alt = db.alterations.find((a) => a.id === altId);
      if (alt) {
        alt.resolved = resolved;
        saveLocalDB(db);
      }
      return true;
    },

    async recordPayment(orderId, amount, method, session) {
      if (isCloudMode()) {
        const res = await callCloud("recordPayment", { order_id: orderId, amount: Number(amount), method }, session);
        return res;
      }
      const db = loadLocalDB();
      const o = db.orders.find((x) => x.id === orderId);
      if (!o) throw new Error("Order not found");
      const amt = Number(amount) || 0;
      const pay = {
        id: "PAY-" + Date.now(),
        order_id: orderId,
        amount: amt,
        method: method || "UPI",
        paid_at: new Date().toISOString().split("T")[0]
      };
      db.payments.unshift(pay);
      o.advance_paid = (Number(o.advance_paid) || 0) + amt;
      o.balance_due = Math.max(0, (Number(o.total_amount) || 0) - o.advance_paid);
      saveLocalDB(db);
      return { payment: pay, order: o };
    },

    async addStaff(staffMember, session) {
      if (isCloudMode()) {
        const res = await callCloud("addStaff", staffMember, session);
        return res.staff;
      }
      const db = loadLocalDB();
      const s = {
        id: "STF-" + Date.now(),
        name: staffMember.name,
        role: staffMember.role || "tailor",
        pin: String(staffMember.pin || "6666"),
        phone: staffMember.phone || ""
      };
      db.staff.push(s);
      saveLocalDB(db);
      return s;
    }
  };
})();
