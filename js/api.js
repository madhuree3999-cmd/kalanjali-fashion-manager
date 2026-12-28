// ============================================================
// KALANJALI BULLETPROOF API LAYER v6
// - Dual Transport (Fetch POST + JSONP Fallback) + Persistent Offline Retry Queue
// - 3 Employee Pay Structures: Hourly (Cutting Masters), Piece-Rate (Tailors), Monthly Package (Front Desk / Receptionist / Helper)
// - Non-Blocking Check-In & Check-Out Slots for Hourly Masters
// - Owner Daily Tick-Box Attendance for Monthly Salaried Staff (Pro-Rata Monthly Calculation)
// - Per-Product Custom Production Boards / Workflow Stages (auto-skips unselected stages!)
// ============================================================

(function() {
  const CFG = window.KALANJALI_CONFIG;
  const LOCAL_KEY = "kalanjali_db_v6";
  const CACHE_KEY = "kalanjali_cloud_cache_v6";
  const URL_KEY = "kalanjali_api_url_v4";
  const QUEUE_KEY = "kalanjali_sync_queue_v6";

  let activeSyncCount = 0;
  let syncListener = null;

  function loadQueue() { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); } catch (e) { return []; } }
  function saveQueue(q) { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch (e) {} }
  function notifySync(statusText, busy) {
    if (typeof syncListener === "function") syncListener({ statusText, busy, pending: activeSyncCount, queued: loadQueue().length });
  }
  function todayPlus(days) { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().split("T")[0]; }
  function daysInMonth(ym) {
    if (!ym || !ym.includes("-")) return 30;
    const [y, m] = ym.split("-").map(Number);
    return new Date(y, m, 0).getDate();
  }
  function normalizeAccessLevel(roleStr) {
    const r = String(roleStr || "").toLowerCase();
    if (r === "owner" || r.includes("admin") || r.includes("owner")) return "owner";
    if (r === "front_desk" || r.includes("front") || r.includes("desk") || r.includes("manager") || r.includes("reception")) return "front_desk";
    return "employee";
  }
  function inferPayType(roleStr, existingPayType) {
    if (existingPayType === "hourly" || existingPayType === "piece_rate" || existingPayType === "monthly") return existingPayType;
    const r = String(roleStr || "").toLowerCase();
    if (r.includes("cut")) return "hourly";
    if (r.includes("front") || r.includes("desk") || r.includes("recept") || r.includes("helper") || r.includes("manager") || r.includes("assist")) return "monthly";
    return "piece_rate";
  }
  function sanitizeApiUrl(raw) {
    let url = String(raw || "").trim().replace(/^["']|["']$/g, "");
    return url ? url.replace(/\/macros\/u\/\d+\/s\//i, "/macros/s/") : "";
  }
  function getApiUrl() {
    const override = sanitizeApiUrl(localStorage.getItem(URL_KEY));
    return override || sanitizeApiUrl(CFG.APPS_SCRIPT_URL);
  }
  function setApiUrl(url) {
    const clean = sanitizeApiUrl(url);
    if (!clean) { localStorage.removeItem(URL_KEY); localStorage.removeItem("kalanjali_api_url"); }
    else localStorage.setItem(URL_KEY, clean);
    return clean;
  }
  function isCloudMode() { return getApiUrl().startsWith("https://script.google.com/"); }
  function validateUrlFormat(url) {
    if (!url) return "No Google Apps Script URL configured.";
    if (!url.startsWith("https://script.google.com/")) return "URL must start with https://script.google.com/macros/s/";
    if (url.endsWith("/dev")) return "You pasted a /dev test URL. Deploy as a Web App and paste the /exec URL.";
    if (!url.includes("/exec")) return "URL must end with /exec.";
    return "";
  }

  function parseTimeToMins(timeStr) {
    if (!timeStr) return null;
    const str = String(timeStr).trim();
    if (str.includes("T")) { const dt = new Date(str); if (!isNaN(dt.getTime())) return dt.getHours() * 60 + dt.getMinutes(); }
    const m12 = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (m12) {
      let h = parseInt(m12[1], 10);
      const mins = parseInt(m12[2], 10);
      const ap = m12[3].toUpperCase();
      if (ap === "PM" && h < 12) h += 12;
      if (ap === "AM" && h === 12) h = 0;
      return h * 60 + mins;
    }
    const m24 = str.match(/^(\d{1,2}):(\d{2})/);
    if (m24) return parseInt(m24[1], 10) * 60 + parseInt(m24[2], 10);
    return null;
  }
  function formatTime12(timeStr) {
    const mins = parseTimeToMins(timeStr);
    if (mins === null) return timeStr || "-";
    let h = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    const ap = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return `${h}:${String(m).padStart(2, "0")} ${ap}`;
  }
  function nowTimeHHMM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  function calculateShiftHours(checkInStr, checkOutStr, lunchMins = 60, hourlyRate = 0) {
    const inM = parseTimeToMins(checkInStr), outM = parseTimeToMins(checkOutStr);
    if (inM === null || outM === null) return { gross_hours: 0, lunch_mins: Number(lunchMins) || 0, net_hours: 0, wage_earned: 0 };
    let diffMins = outM - inM;
    if (diffMins < 0) diffMins += 24 * 60;
    const grossHours = +(diffMins / 60).toFixed(2);
    const appliedLunch = diffMins > (Number(lunchMins) || 0) ? (Number(lunchMins) || 0) : 0;
    const netMins = Math.max(0, diffMins - appliedLunch);
    const netHours = +(netMins / 60).toFixed(2);
    return { gross_hours: grossHours, lunch_mins: appliedLunch, net_hours: netHours, wage_earned: Math.round(netHours * (Number(hourlyRate) || 0)) };
  }

  function normalizeWorkflowStages(stageNames, masterStages) {
    const masterOrder = (masterStages && masterStages.length ? masterStages : CFG.DEFAULT_WORKFLOW_STAGES).map((s) => typeof s === "string" ? s : s.id);
    const set = new Set(Array.isArray(stageNames) && stageNames.length ? stageNames : ["Placed", "Cutting", "Stitching", "Ready", "Delivered"]);
    set.add("Placed"); set.add("Ready"); set.add("Delivered");
    const ordered = masterOrder.filter((id) => set.has(id));
    set.forEach((id) => {
      if (!ordered.includes(id)) {
        const rIdx = ordered.indexOf("Ready");
        if (rIdx > -1) ordered.splice(rIdx, 0, id); else ordered.push(id);
      }
    });
    return ordered;
  }

  // Fuzzy stage matchers (fixes custom stage spellings like 'Stiching' vs 'Stitching'!)
  function isStitchStage(name) { return /st[iy]t?ch|tailor/i.test(String(name || "")); }
  function isCutStage(name) { return /cut/i.test(String(name || "")); }
  function isMaggamStage(name) { return /maggam|embroider|karigar|work/i.test(String(name || "")); }

  // Smart product lookup (exact -> case-insensitive -> fuzzy word overlap)
  function findProductForItem(itemName, category, products) {
    const list = products || [];
    const nm = String(itemName || "").trim().toLowerCase();
    const cat = String(category || "").trim().toLowerCase();
    if (!nm) return null;
    let found = list.find((p) => String(p.name || "").trim().toLowerCase() === nm && (!cat || String(p.category || "").trim().toLowerCase() === cat));
    if (found) return found;
    found = list.find((p) => String(p.name || "").trim().toLowerCase() === nm);
    if (found) return found;
    // Partial/token match (e.g. "Maggam / Bridal Blouse" <-> "Maggam Blouse")
    const cleanTokens = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter((w) => w.length > 2);
    const targetTokens = cleanTokens(nm);
    let best = null, bestScore = 0;
    list.forEach((p) => {
      const pTokens = cleanTokens(p.name);
      const overlap = pTokens.filter((t) => targetTokens.includes(t)).length;
      if (overlap >= 2 || (overlap === 1 && pTokens.length === 1)) {
        const score = overlap / Math.max(1, pTokens.length);
        if (score > bestScore) { bestScore = score; best = p; }
      }
    });
    return best;
  }

  // Computes effective cutting & stitching piece wages for an order (auto-falls back to current Product Wage Chart if stored value is 0!)
  function resolveOrderWages(order, products) {
    const storedCut = Number(order && order.cutting_wage_total) || 0;
    const storedStitch = Number(order && order.stitching_wage_total) || 0;
    let calcCut = 0, calcStitch = 0;
    const items = (order && Array.isArray(order.items) && order.items.length)
      ? order.items
      : [{ product_name: (order && order.garment_title) || "", category: (order && order.garment_type) || "", qty: 1 }];

    items.forEach((it) => {
      const qty = Math.max(1, Number(it.qty) || 1);
      const pMatch = findProductForItem(it.product_name, it.category || (order && order.garment_type), products);
      const cW = Number(it.cutting_wage) > 0 ? Number(it.cutting_wage) : (pMatch ? Number(pMatch.cutting_wage || 0) : 0);
      const sW = Number(it.stitching_wage) > 0 ? Number(it.stitching_wage) : (pMatch ? Number(pMatch.stitching_wage || 0) : 0);
      calcCut += cW * qty;
      calcStitch += sW * qty;
    });

    return {
      cutting: order && order.wage_override_cut !== undefined && order.wage_override_cut !== "" ? Number(order.wage_override_cut) : (storedCut > 0 ? storedCut : calcCut),
      stitching: order && order.wage_override_stitch !== undefined && order.wage_override_stitch !== "" ? Number(order.wage_override_stitch) : (storedStitch > 0 ? storedStitch : calcStitch)
    };
  }

  function callJsonp(baseUrl, paramsObj, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const cbName = "__kal_cb_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
      const script = document.createElement("script");
      let finished = false;
      const cleanup = () => { finished = true; clearTimeout(timer); try { delete window[cbName]; } catch (e) { window[cbName] = undefined; } if (script.parentNode) script.parentNode.removeChild(script); };
      const timer = setTimeout(() => { if (!finished) { cleanup(); reject(new Error("Connection timed out. Verify Apps Script 'Who has access' is 'Anyone'.")); } }, timeoutMs);
      window[cbName] = (data) => { if (!finished) { cleanup(); resolve(data); } };
      const qp = new URLSearchParams();
      qp.set("callback", cbName);
      Object.keys(paramsObj || {}).forEach((k) => { if (paramsObj[k] !== undefined && paramsObj[k] !== null) qp.set(k, String(paramsObj[k])); });
      script.src = baseUrl + (baseUrl.includes("?") ? "&" : "?") + qp.toString();
      script.async = true;
      script.onerror = () => { if (!finished) { cleanup(); reject(new Error("Could not reach Google Apps Script.")); } };
      document.head.appendChild(script);
    });
  }

  async function callCloud(action, payload, session, customUrl = null) {
    const url = sanitizeApiUrl(customUrl || getApiUrl());
    const formatErr = validateUrlFormat(url);
    if (formatErr) throw new Error(formatErr);
    activeSyncCount++;
    notifySync("Syncing...", true);
    const reqBody = { action, pin: session ? String(session.pin || "") : "", role: session ? String(session.access_level || "") : "", payload: payload || {} };
    try {
      try {
        const res = await fetch(url, { method: "POST", mode: "cors", credentials: "omit", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(reqBody) });
        const text = await res.text();
        let data;
        try { data = JSON.parse(text); } catch (e) { throw new Error("NON_JSON_RESPONSE"); }
        if (!data.ok) throw new Error("APP_ERR:" + (data.error || "Request failed"));
        return data;
      } catch (postErr) {
        if (postErr && String(postErr.message || "").startsWith("APP_ERR:")) throw new Error(postErr.message.replace("APP_ERR:", ""));
        const serializedPayload = JSON.stringify(payload || {});
        if (action !== "uploadPhoto" && serializedPayload.length < 5200) {
          const jsonpRes = await callJsonp(url, { action, pin: reqBody.pin, role: reqBody.role, payload: serializedPayload });
          if (!jsonpRes || typeof jsonpRes !== "object") throw new Error("Invalid backend response. Re-deploy Code.gs v6 as a New Version.");
          if (!jsonpRes.ok) throw new Error(jsonpRes.error || "Backend rejected request");
          return jsonpRes;
        }
        if (postErr && postErr.message === "NON_JSON_RESPONSE") throw new Error("Google returned HTML instead of JSON. Set 'Who has access' to 'Anyone' and re-deploy.");
        throw new Error("Network issue — queued locally and will retry automatically.");
      }
    } finally {
      activeSyncCount = Math.max(0, activeSyncCount - 1);
      notifySync(activeSyncCount > 0 ? "Syncing..." : "Synced", activeSyncCount > 0);
    }
  }

  function sendOrQueue(action, payload, session, onCloudError) {
    if (!isCloudMode()) return;
    callCloud(action, payload, session).catch((err) => {
      const msg = String(err.message || "");
      if (!msg.toLowerCase().includes("not permitted") && !msg.toLowerCase().includes("unauthorized")) {
        const q = loadQueue();
        q.push({ id: "Q-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6), action, payload, ts: Date.now() });
        saveQueue(q);
        notifySync("Pending Sync", false);
      }
      if (onCloudError) onCloudError(err);
    });
  }

  async function flushRetryQueue(session) {
    if (!isCloudMode() || !session) return 0;
    const q = loadQueue();
    if (!q.length) return 0;
    const remaining = [];
    let syncedCount = 0;
    for (const item of q) {
      try { await callCloud(item.action, item.payload, session); syncedCount++; }
      catch (e) { remaining.push(item); }
    }
    saveQueue(remaining);
    notifySync(remaining.length ? "Pending Sync" : "Synced", false);
    return syncedCount;
  }

  function createSeedData() {
    return {
      workflow_stages: JSON.parse(JSON.stringify(CFG.DEFAULT_WORKFLOW_STAGES)),
      staff: [
        { id: "STF-1", name: "Admin / Owner", role: "Owner", access_level: "owner", pay_type: "piece_rate", hourly_rate: 0, monthly_salary: 0, lunch_break_mins: 60, pin: "1234", phone: "" },
        { id: "STF-2", name: "Saritha", role: "Front Desk", access_level: "front_desk", pay_type: "monthly", hourly_rate: 0, monthly_salary: 12000, lunch_break_mins: 60, pin: "2222", phone: "" },
        { id: "STF-3", name: "Master Ramesh", role: "Cutting Master", access_level: "employee", pay_type: "hourly", hourly_rate: 120, monthly_salary: 0, lunch_break_mins: 60, pin: "3333", phone: "" },
        { id: "STF-4", name: "Master Suresh", role: "Cutting Master", access_level: "employee", pay_type: "hourly", hourly_rate: 120, monthly_salary: 0, lunch_break_mins: 60, pin: "4444", phone: "" },
        { id: "STF-5", name: "Saddam", role: "Tailor", access_level: "employee", pay_type: "piece_rate", hourly_rate: 0, monthly_salary: 0, lunch_break_mins: 60, pin: "5555", phone: "" },
        { id: "STF-6", name: "Lakshmi", role: "Helper", access_level: "employee", pay_type: "monthly", hourly_rate: 0, monthly_salary: 9000, lunch_break_mins: 60, pin: "6666", phone: "" }
      ],
      categories: [...CFG.DEFAULT_CATEGORIES],
      products: JSON.parse(JSON.stringify(CFG.DEFAULT_PRODUCTS)),
      addons: JSON.parse(JSON.stringify(CFG.DEFAULT_ADDONS)),
      customers: [
        { id: "K-1001", name: "Priya Sharma", phone: "9845012345", address: "Hanamkonda, Telangana", style_notes: "Prefers silk lining, normal fit", created_at: todayPlus(-30) },
        { id: "K-1002", name: "Ananya Reddy", phone: "9440188231", address: "Mancherial, Telangana", style_notes: "Maggam bridal sets", created_at: todayPlus(-15) }
      ],
      measurements: [
        { id: "M-1001", customer_id: "K-1001", garment_type: "Blouse", specs: { height: "14.5", full_shoulder: "14.5", back_neck_height: "10", front_neck_height: "7", bust_point_center: "9.5", upper_chest: "35", center_chest: "36", waist: "30", sleeve_length: "10", sleeve_round: "11.5", arm_round: "16", shoulder_finishing: "2.75", armhole: "7.5", cloth_normal: "0.8m", cloth_model: "Silk", measurement_ref: "4 Dot Blouse" }, fit_notes: "Normal fit", recorded_at: todayPlus(-20) }
      ],
      orders: [
        {
          id: "KAL-1001", customer_id: "K-1001", customer_name: "Priya Sharma", customer_phone: "9845012345",
          customer_address: "Hanamkonda, Telangana", garment_type: "Blouse", garment_title: "4 Dot Blouse",
          items: [{ item_no: "KAL-1001-1", category: "Blouse", product_name: "4 Dot Blouse", qty: 1, rate: 600, cutting_wage: 80, stitching_wage: 180, fabric_color: "#8B1E24", addons: [{ name: "Cotton Lining", rate: 70 }], addons_total: 70, item_total: 670, notes: "Simple blouse — skips Maggam" }],
          workflow_stages: ["Placed", "Cutting", "Stitching", "Ready", "Delivered"],
          stage_assignments: { Cutting: "Master Ramesh", Stitching: "Saddam" },
          measurements: { height: "14.5", full_shoulder: "14.5", center_chest: "36", waist: "30" },
          fitting_notes: "Simple 4 dot blouse", photos: [],
          cutting_master: "Master Ramesh", stitching_master: "Saddam", cutting_wage_total: 80, stitching_wage_total: 180,
          stage: "Cutting", ready_approval: "", finished_photo: "", ready_note: "", ready_submitted_by: "", ready_submitted_at: "",
          order_date: todayPlus(-1), delivery_schedule: "Custom Date", delivery_date: todayPlus(2), due_time: "18:00",
          delivery_charge: 0, discount_type: "Fixed", discount_value: 0,
          subtotal_products: 600, subtotal_addons: 70, total_amount: 670, advance_paid: 200, balance_due: 470, payment_status: "Partial", created_at: todayPlus(-1)
        },
        {
          id: "KAL-1002", customer_id: "K-1002", customer_name: "Ananya Reddy", customer_phone: "9440188231",
          customer_address: "Mancherial, Telangana", garment_type: "Blouse", garment_title: "Maggam / Bridal Blouse",
          items: [{ item_no: "KAL-1002-1", category: "Blouse", product_name: "Maggam / Bridal Blouse", qty: 1, rate: 2500, cutting_wage: 200, stitching_wage: 600, fabric_color: "#C89D28", addons: [{ name: "Crepe / Silk Lining", rate: 120 }], addons_total: 120, item_total: 2620, notes: "Heavy bridal maggam work" }],
          workflow_stages: ["Placed", "Cutting", "Maggam / Work", "Stitching", "Ironing & Finishing", "Ready", "Delivered"],
          stage_assignments: { Cutting: "Master Ramesh" },
          measurements: { height: "15", center_chest: "38", waist: "32" },
          fitting_notes: "Bridal blouse — goes through Maggam / Work board", photos: [],
          cutting_master: "Master Ramesh", stitching_master: "", cutting_wage_total: 200, stitching_wage_total: 600,
          stage: "Cutting", ready_approval: "", finished_photo: "", ready_note: "", ready_submitted_by: "", ready_submitted_at: "",
          order_date: todayPlus(-1), delivery_schedule: "Custom Date", delivery_date: todayPlus(4), due_time: "17:00",
          delivery_charge: 0, discount_type: "Fixed", discount_value: 0,
          subtotal_products: 2500, subtotal_addons: 120, total_amount: 2620, advance_paid: 1000, balance_due: 1620, payment_status: "Partial", created_at: todayPlus(-1)
        }
      ],
      alterations: [],
      payments: [
        { id: "PAY-1", order_id: "KAL-1001", amount: 200, method: "UPI", note: "Advance", paid_at: todayPlus(-1) },
        { id: "PAY-2", order_id: "KAL-1002", amount: 1000, method: "Cash", note: "Advance", paid_at: todayPlus(-1) }
      ],
      worker_adjustments: [],
      expenses: [{ id: "EXP-1", date: todayPlus(-2), category: "Materials", description: "Silk lining rolls & zari threads", amount: 850 }],
      attendance: [
        { id: "ATT-1", employee_id: "STF-3", employee_name: "Master Ramesh", date: todayPlus(-2), check_in: "10:00", check_out: "18:00", lunch_mins: 60, gross_hours: 8, net_hours: 7, hourly_rate: 120, wage_earned: 840, status: "completed", note: "Full shift" },
        { id: "ATT-2", employee_id: "STF-3", employee_name: "Master Ramesh", date: todayPlus(-1), check_in: "10:00", check_out: "21:00", lunch_mins: 60, gross_hours: 11, net_hours: 10, hourly_rate: 120, wage_earned: 1200, status: "pending_review", note: "Long shift — ready for owner review" },
        { id: "ATT-3", employee_id: "STF-2", employee_name: "Saritha", date: todayPlus(-2), check_in: "", check_out: "", lunch_mins: 0, gross_hours: 0, net_hours: 0, hourly_rate: 0, wage_earned: 0, status: "present", note: "Daily tick" },
        { id: "ATT-4", employee_id: "STF-2", employee_name: "Saritha", date: todayPlus(-1), check_in: "", check_out: "", lunch_mins: 0, gross_hours: 0, net_hours: 0, hourly_rate: 0, wage_earned: 0, status: "present", note: "Daily tick" }
      ]
    };
  }

  function computePaymentStatus(total, paid) {
    const t = Number(total) || 0, p = Number(paid) || 0;
    if (t <= 0 || p >= t) return "Paid";
    if (p > 0) return "Partial";
    return "Unpaid";
  }

  function ensureDefaults(db) {
    if (!db || typeof db !== "object") return createSeedData();
    if (!db.workflow_stages || !db.workflow_stages.length) db.workflow_stages = JSON.parse(JSON.stringify(CFG.DEFAULT_WORKFLOW_STAGES));
    ["Placed", "Ready", "Delivered"].forEach((reqId) => {
      if (!db.workflow_stages.some((s) => s.id === reqId)) {
        if (reqId === "Placed") db.workflow_stages.unshift({ id: "Placed", label: "Placed", locked: true, role_hint: "" });
        else db.workflow_stages.push({ id: reqId, label: reqId, locked: true, role_hint: "" });
      }
    });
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
    if (!db.attendance) db.attendance = [];
    if (!db.worker_adjustments) db.worker_adjustments = [];

    db.staff.forEach((s) => {
      if (!s.access_level) s.access_level = normalizeAccessLevel(s.role);
      s.pay_type = inferPayType(s.role, s.pay_type);
      s.hourly_rate = s.hourly_rate !== undefined && s.hourly_rate !== "" ? Number(s.hourly_rate) : (s.pay_type === "hourly" ? CFG.DEFAULT_CUTTING_HOURLY_RATE : 0);
      s.monthly_salary = s.monthly_salary !== undefined && s.monthly_salary !== "" ? Number(s.monthly_salary) : (s.pay_type === "monthly" ? CFG.DEFAULT_MONTHLY_SALARY : 0);
      s.lunch_break_mins = s.lunch_break_mins !== undefined && s.lunch_break_mins !== "" ? Number(s.lunch_break_mins) : CFG.DEFAULT_LUNCH_BREAK_MINS;
    });

    db.products.forEach((p) => {
      if (p.cutting_wage === undefined) p.cutting_wage = Math.round((Number(p.rate) || 0) * 0.12);
      if (p.stitching_wage === undefined) p.stitching_wage = Math.round((Number(p.rate) || 0) * 0.28);
      if (!Array.isArray(p.workflow_stages) || !p.workflow_stages.length) {
        const nm = String(p.name || "").toLowerCase();
        if (nm.includes("maggam") || nm.includes("bridal")) p.workflow_stages = ["Placed", "Cutting", "Maggam / Work", "Stitching", "Ironing & Finishing", "Ready", "Delivered"];
        else if (nm.includes("fall") && nm.includes("pico")) p.workflow_stages = ["Placed", "Stitching", "Ready", "Delivered"];
        else p.workflow_stages = ["Placed", "Cutting", "Stitching", "Ready", "Delivered"];
      }
      p.workflow_stages = normalizeWorkflowStages(p.workflow_stages, db.workflow_stages);
    });

    db.orders.forEach((o) => {
      if (o.stage === "Trial") o.stage = "Stitching";
      o.balance_due = Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
      o.payment_status = computePaymentStatus(o.total_amount, o.advance_paid);
      if (o.cutting_master === undefined) o.cutting_master = "";
      if (o.stitching_master === undefined) o.stitching_master = o.assigned_tailor || "";
      if (!o.stage_assignments || typeof o.stage_assignments !== "object") {
        o.stage_assignments = {};
        if (o.cutting_master) o.stage_assignments.Cutting = o.cutting_master;
        if (o.stitching_master) o.stage_assignments.Stitching = o.stitching_master;
      } else {
        // Auto-sync fuzzy stage names like 'Stiching' into stitching_master & 'Cuting' into cutting_master
        Object.keys(o.stage_assignments).forEach((stKey) => {
          const empName = o.stage_assignments[stKey];
          if (!empName) return;
          if (!o.stitching_master && isStitchStage(stKey)) o.stitching_master = empName;
          if (!o.cutting_master && isCutStage(stKey)) o.cutting_master = empName;
        });
      }
      if (!o.workshop_meta || typeof o.workshop_meta !== "object") o.workshop_meta = {};
      if (!Array.isArray(o.workflow_stages) || !o.workflow_stages.length) o.workflow_stages = ["Placed", "Cutting", "Stitching", "Ready", "Delivered"];
      o.workflow_stages = normalizeWorkflowStages(o.workflow_stages, db.workflow_stages);
      if (o.cutting_wage_total === undefined) o.cutting_wage_total = (o.items || []).reduce((s, it) => s + (Number(it.cutting_wage) || 0) * (Number(it.qty) || 1), 0);
      if (o.stitching_wage_total === undefined) o.stitching_wage_total = (o.items || []).reduce((s, it) => s + (Number(it.stitching_wage) || 0) * (Number(it.qty) || 1), 0) || Number(o.wage_rate || 0);
      if (o.ready_approval === undefined) o.ready_approval = "";
      if (o.finished_photo === undefined) o.finished_photo = "";
      if (o.ready_note === undefined) o.ready_note = "";
      if (o.ready_submitted_by === undefined) o.ready_submitted_by = "";
      if (o.ready_submitted_at === undefined) o.ready_submitted_at = "";
    });

    db.attendance.forEach((a) => {
      a.lunch_mins = a.lunch_mins !== undefined && a.lunch_mins !== "" ? Number(a.lunch_mins) : CFG.DEFAULT_LUNCH_BREAK_MINS;
      a.gross_hours = Number(a.gross_hours || 0);
      a.net_hours = Number(a.net_hours || 0);
      a.hourly_rate = Number(a.hourly_rate || 0);
      a.wage_earned = Number(a.wage_earned || 0);
      if (a.status === "checkout_pending") a.status = "pending_review";
      if (a.status === "checkin_pending") a.status = "checked_in";
    });
    db.worker_adjustments.forEach((w) => { w.amount = Number(w.amount || 0); w.type = w.type === "deduct" ? "deduct" : "add"; });
    return db;
  }

  function getActiveStorageKey() { return isCloudMode() ? CACHE_KEY : LOCAL_KEY; }
  function loadCachedDB() {
    try { const raw = localStorage.getItem(getActiveStorageKey()); if (raw) return ensureDefaults(JSON.parse(raw)); } catch (e) {}
    if (!isCloudMode()) { const seed = createSeedData(); localStorage.setItem(LOCAL_KEY, JSON.stringify(seed)); return seed; }
    return null;
  }
  function saveCachedDB(db) { try { localStorage.setItem(getActiveStorageKey(), JSON.stringify(db)); } catch (e) {} }

  function compressImage(file, maxDim = 1000, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) { if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; } else { w = Math.round((w * maxDim) / h); h = maxDim; } }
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
    (list || []).forEach((item) => { const m = String(item.id || "").match(/(\d+)/); if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10)); });
    return prefix + (maxNum + 1);
  }

  window.KalanjaliAPI = {
    getApiUrl, setApiUrl, sanitizeApiUrl, validateUrlFormat, isCloudMode, compressImage, computePaymentStatus,
    normalizeAccessLevel, inferPayType, normalizeWorkflowStages, daysInMonth, formatTime12, nowTimeHHMM, calculateShiftHours, isStitchStage, isCutStage, isMaggamStage, resolveOrderWages,
    getQueuedCount() { return loadQueue().length; }, flushRetryQueue, onSyncChange(fn) { syncListener = fn; }, getCachedData() { return loadCachedDB(); },
    resetDemoData() { const seed = createSeedData(); localStorage.setItem(LOCAL_KEY, JSON.stringify(seed)); return seed; },

    async testConnection(url) {
      const target = sanitizeApiUrl(url || getApiUrl());
      const err = validateUrlFormat(target);
      if (err) throw new Error(err);
      try {
        const res = await fetch(target, { method: "GET", mode: "cors", credentials: "omit", redirect: "follow" });
        const data = JSON.parse(await res.text());
        if (!data.ok) throw new Error(data.error || "Invalid response");
        return data;
      } catch (e) {
        const jData = await callJsonp(target, { action: "ping" });
        if (!jData || !jData.ok) throw new Error("Connected, but response invalid. Re-deploy Code.gs v6 as a New Version.");
        return jData;
      }
    },

    async login(pin) {
      const cleanPin = String(pin || "").trim();
      if (!cleanPin) throw new Error("Please enter your Staff PIN.");
      if (isCloudMode()) {
        try {
          const res = await callCloud("login", { pin: cleanPin });
          const u = res.user;
          u.pin = cleanPin;
          u.access_level = u.access_level || normalizeAccessLevel(u.role);
          u.pay_type = inferPayType(u.role, u.pay_type);
          u.hourly_rate = Number(u.hourly_rate || (u.pay_type === "hourly" ? CFG.DEFAULT_CUTTING_HOURLY_RATE : 0));
          u.monthly_salary = Number(u.monthly_salary || (u.pay_type === "monthly" ? CFG.DEFAULT_MONTHLY_SALARY : 0));
          u.lunch_break_mins = u.lunch_break_mins !== undefined && u.lunch_break_mins !== "" ? Number(u.lunch_break_mins) : CFG.DEFAULT_LUNCH_BREAK_MINS;
          return u;
        } catch (err) {
          if (String(err.message || "").toLowerCase().includes("invalid")) throw new Error("Invalid Staff PIN. Please try again.");
          const cached = loadCachedDB();
          if (cached && cached.staff && cached.staff.length) {
            const cachedUser = cached.staff.find((s) => String(s.pin || "").trim() === cleanPin);
            if (cachedUser) return cachedUser;
          }
          throw err;
        }
      }
      const db = loadCachedDB();
      const user = db.staff.find((s) => String(s.pin).trim() === cleanPin);
      if (!user) throw new Error("Invalid Staff PIN. Please try again.");
      return user;
    },

    async fetchAllData(session) {
      if (isCloudMode()) {
        await flushRetryQueue(session);
        const res = await callCloud("getAllData", {}, session);
        const normalized = ensureDefaults(res.data);
        saveCachedDB(normalized);
        return normalized;
      }
      const db = loadCachedDB();
      if (session && session.access_level === "employee") {
        return { ...db, payments: [], expenses: [], worker_adjustments: (db.worker_adjustments || []).filter((w) => w.employee_id === session.id || w.employee_name === session.name), orders: db.orders.map((o) => ({ ...o, total_amount: 0, advance_paid: 0, balance_due: 0 })) };
      }
      return db;
    },

    async uploadPhoto(file, orderCode, session) {
      const dataUrl = await compressImage(file);
      if (isCloudMode()) {
        const res = await callCloud("uploadPhoto", { fileName: `${orderCode || "KAL"}_${Date.now()}.jpg`, mimeType: "image/jpeg", base64: dataUrl.split(",")[1] }, session);
        return res.url;
      }
      return dataUrl;
    },

    createOrderOptimistic(db, payload, session, onCloudError) {
      const cleanPhone = String(payload.customer_phone || "").replace(/\D/g, "").slice(-10);
      let customer = db.customers.find((c) => String(c.phone).replace(/\D/g, "").slice(-10) === cleanPhone);
      const today = new Date().toISOString().split("T")[0];
      if (!customer) {
        customer = { id: nextCode(db.customers, "K-", 1001), name: payload.customer_name, phone: cleanPhone, address: payload.customer_address || "", style_notes: payload.customer_style_notes || "", created_at: today };
        db.customers.unshift(customer);
      } else {
        customer.name = payload.customer_name || customer.name;
        if (payload.customer_address !== undefined) customer.address = payload.customer_address;
        if (payload.customer_style_notes !== undefined) customer.style_notes = payload.customer_style_notes;
      }

      const combinedStageSet = new Set(["Placed", "Ready", "Delivered"]);
      const items = (payload.items || []).map((it) => {
        const prodMatch = (db.products || []).find((p) => p.name === it.product_name && p.category === it.category) || (db.products || []).find((p) => p.name === it.product_name);
        const itemStages = (prodMatch && Array.isArray(prodMatch.workflow_stages) && prodMatch.workflow_stages.length) ? prodMatch.workflow_stages : ["Placed", "Cutting", "Stitching", "Ready", "Delivered"];
        itemStages.forEach((st) => combinedStageSet.add(st));
        return { ...it, cutting_wage: prodMatch ? Number(prodMatch.cutting_wage || 0) : 0, stitching_wage: prodMatch ? Number(prodMatch.stitching_wage || 0) : 0, workflow_stages: itemStages };
      });

      const orderWorkflowStages = payload.workflow_stages && payload.workflow_stages.length
        ? normalizeWorkflowStages(payload.workflow_stages, db.workflow_stages)
        : normalizeWorkflowStages(Array.from(combinedStageSet), db.workflow_stages);

      const cuttingWageTotal = items.reduce((s, it) => s + (Number(it.cutting_wage) || 0) * (Number(it.qty) || 1), 0);
      const stitchingWageTotal = items.reduce((s, it) => s + (Number(it.stitching_wage) || 0) * (Number(it.qty) || 1), 0);
      const orderId = payload.id || nextCode(db.orders, "KAL-", 1001);
      const total = Number(payload.total_amount) || 0, advance = Number(payload.advance_paid) || 0, balance = Math.max(0, total - advance);

      const order = {
        ...payload, id: orderId, customer_id: customer.id, customer_phone: cleanPhone, items,
        workflow_stages: orderWorkflowStages, stage_assignments: {}, cutting_master: "", stitching_master: "",
        cutting_wage_total: cuttingWageTotal, stitching_wage_total: stitchingWageTotal,
        stage: "Placed", ready_approval: "", finished_photo: "", ready_note: "", ready_submitted_by: "", ready_submitted_at: "",
        total_amount: total, advance_paid: advance, balance_due: balance, payment_status: computePaymentStatus(total, advance), created_at: today
      };

      db.orders.unshift(order);
      if (payload.measurements && Object.values(payload.measurements).some((v) => String(v || "").trim())) {
        db.measurements.unshift({ id: "M-" + Date.now(), customer_id: customer.id, garment_type: payload.garment_type || "Blouse", specs: payload.measurements, fit_notes: payload.fitting_notes || "", recorded_at: today });
      }
      if (advance > 0) db.payments.unshift({ id: "PAY-" + Date.now(), order_id: orderId, amount: advance, method: payload.payment_method || "UPI", note: "Advance", paid_at: today });
      saveCachedDB(db);
      sendOrQueue("createOrder", order, session, onCloudError);
      return order;
    },

    updateOrderOptimistic(db, payload, session, onCloudError) {
      const idx = db.orders.findIndex((o) => o.id === payload.id);
      if (idx === -1) return null;
      const old = db.orders[idx], today = new Date().toISOString().split("T")[0];
      const customer = db.customers.find((c) => c.id === old.customer_id);
      if (customer) {
        if (payload.customer_name) customer.name = payload.customer_name;
        if (payload.customer_phone) customer.phone = String(payload.customer_phone).replace(/\D/g, "").slice(-10);
        if (payload.customer_address !== undefined) customer.address = payload.customer_address;
        if (payload.customer_style_notes !== undefined) customer.style_notes = payload.customer_style_notes;
      }
      if (JSON.stringify(old.measurements || {}) !== JSON.stringify(payload.measurements || {})) {
        db.measurements.unshift({ id: "M-" + Date.now(), customer_id: old.customer_id, garment_type: payload.garment_type || old.garment_type, specs: payload.measurements || {}, fit_notes: payload.fitting_notes || "Updated in editor", recorded_at: today });
      }
      const updated = { ...old, ...payload, customer_phone: payload.customer_phone ? String(payload.customer_phone).replace(/\D/g, "").slice(-10) : old.customer_phone };
      if (payload.workflow_stages) updated.workflow_stages = normalizeWorkflowStages(payload.workflow_stages, db.workflow_stages);
      updated.balance_due = Math.max(0, (Number(updated.total_amount) || 0) - (Number(updated.advance_paid) || 0));
      updated.payment_status = computePaymentStatus(updated.total_amount, updated.advance_paid);
      db.orders[idx] = updated;
      saveCachedDB(db);
      sendOrQueue("updateOrder", { ...updated, customer_style_notes: payload.customer_style_notes }, session, onCloudError);
      return updated;
    },

    updateStageAndMasterOptimistic(db, { order_id, stage, assigned_employee, cutting_master, stitching_master }, session, onCloudError) {
      const o = db.orders.find((x) => x.id === order_id);
      if (!o) return;
      if (stage) o.stage = stage;
      if (!o.stage_assignments) o.stage_assignments = {};
      if (stage && assigned_employee !== undefined) {
        o.stage_assignments[stage] = assigned_employee;
        if (isCutStage(stage)) o.cutting_master = assigned_employee;
        if (isStitchStage(stage)) o.stitching_master = assigned_employee;
      }
      if (cutting_master !== undefined) { o.cutting_master = cutting_master; o.stage_assignments.Cutting = cutting_master; }
      if (stitching_master !== undefined) { o.stitching_master = stitching_master; o.stage_assignments.Stitching = stitching_master; }
      saveCachedDB(db);
      sendOrQueue("updateStage", { order_id, stage: o.stage, cutting_master: o.cutting_master, stitching_master: o.stitching_master, stage_assignments: o.stage_assignments }, session, onCloudError);
    },

    submitForReadyOptimistic(db, { order_id, finished_photo, ready_note, submitted_by, direct_approve }, session, onCloudError) {
      const o = db.orders.find((x) => x.id === order_id);
      if (!o) return null;
      const nowStr = new Date().toISOString().split("T")[0] + " " + nowTimeHHMM();
      if (finished_photo) o.finished_photo = finished_photo;
      o.ready_note = ready_note || "";
      o.ready_submitted_by = submitted_by || (session ? session.name : "");
      o.ready_submitted_at = nowStr;
      if (direct_approve) { o.stage = "Ready"; o.ready_approval = "approved"; }
      else { o.ready_approval = "pending"; }
      saveCachedDB(db);
      sendOrQueue("submitReady", { order_id, stage: o.stage, ready_approval: o.ready_approval, finished_photo: o.finished_photo, ready_note: o.ready_note, ready_submitted_by: o.ready_submitted_by, ready_submitted_at: o.ready_submitted_at }, session, onCloudError);
      return o;
    },

    reviewReadyOptimistic(db, { order_id, decision, note }, session, onCloudError) {
      const o = db.orders.find((x) => x.id === order_id);
      if (!o) return null;
      if (decision === "approve") { o.stage = "Ready"; o.ready_approval = "approved"; if (note) o.ready_note = note; }
      else {
        const wf = o.workflow_stages || ["Placed", "Cutting", "Stitching", "Ready", "Delivered"];
        const rIdx = wf.indexOf("Ready");
        o.stage = rIdx > 0 ? wf[rIdx - 1] : "Stitching";
        o.ready_approval = "rejected";
        if (note) o.ready_note = "Owner Note: " + note;
      }
      saveCachedDB(db);
      sendOrQueue("reviewReady", { order_id, stage: o.stage, ready_approval: o.ready_approval, ready_note: o.ready_note }, session, onCloudError);
      return o;
    },

    hourlyCheckInOptimistic(db, { employee, date, check_in, note }, session, onCloudError) {
      const today = date || new Date().toISOString().split("T")[0];
      const rec = {
        id: "ATT-" + Date.now(), employee_id: employee.id, employee_name: employee.name, date: today,
        check_in: check_in || nowTimeHHMM(), check_out: "",
        lunch_mins: Number(employee.lunch_break_mins !== undefined ? employee.lunch_break_mins : CFG.DEFAULT_LUNCH_BREAK_MINS),
        gross_hours: 0, net_hours: 0, hourly_rate: Number(employee.hourly_rate || 0), wage_earned: 0,
        status: "checked_in", note: note || "Checked in"
      };
      db.attendance.unshift(rec);
      saveCachedDB(db);
      sendOrQueue("saveAttendance", rec, session, onCloudError);
      return rec;
    },

    hourlyCheckOutOptimistic(db, { attendance_id, check_out, note }, session, onCloudError) {
      const rec = db.attendance.find((a) => a.id === attendance_id);
      if (!rec) return null;
      rec.check_out = check_out || nowTimeHHMM();
      const calc = calculateShiftHours(rec.check_in, rec.check_out, rec.lunch_mins, rec.hourly_rate);
      rec.gross_hours = calc.gross_hours; rec.lunch_mins = calc.lunch_mins; rec.net_hours = calc.net_hours; rec.wage_earned = calc.wage_earned;
      rec.status = "pending_review";
      if (note) rec.note = note;
      saveCachedDB(db);
      sendOrQueue("saveAttendance", rec, session, onCloudError);
      return rec;
    },

    toggleMonthlyDayAttendanceOptimistic(db, { employee, date, isPresent }, session, onCloudError) {
      const existing = db.attendance.find((a) => (a.employee_id === employee.id || a.employee_name === employee.name) && a.date === date);
      if (isPresent) {
        const rec = {
          id: existing ? existing.id : ("ATT-" + employee.id + "-" + date),
          employee_id: employee.id, employee_name: employee.name, date,
          check_in: "", check_out: "", lunch_mins: 0, gross_hours: 0, net_hours: 0, hourly_rate: 0, wage_earned: 0,
          status: "present", note: "Marked Present"
        };
        if (existing) Object.assign(existing, rec); else db.attendance.unshift(rec);
        saveCachedDB(db);
        sendOrQueue("saveAttendance", rec, session, onCloudError);
      } else if (existing) {
        const delId = existing.id;
        db.attendance = db.attendance.filter((a) => a.id !== delId);
        saveCachedDB(db);
        sendOrQueue("deleteAttendance", { id: delId }, session, onCloudError);
      }
    },

    saveAttendanceOptimistic(db, recPayload, session, onCloudError) {
      const idx = db.attendance.findIndex((a) => a.id === recPayload.id);
      let rec = idx > -1 ? { ...db.attendance[idx], ...recPayload } : { id: "ATT-" + Date.now(), ...recPayload };
      if (rec.check_in && rec.check_out) {
        const calc = calculateShiftHours(rec.check_in, rec.check_out, rec.lunch_mins, rec.hourly_rate);
        rec.gross_hours = calc.gross_hours; rec.lunch_mins = calc.lunch_mins; rec.net_hours = calc.net_hours; rec.wage_earned = calc.wage_earned;
      }
      if (idx > -1) db.attendance[idx] = rec; else db.attendance.unshift(rec);
      saveCachedDB(db);
      sendOrQueue("saveAttendance", rec, session, onCloudError);
      return rec;
    },

    deleteAttendanceOptimistic(db, id, session, onCloudError) {
      db.attendance = db.attendance.filter((a) => a.id !== id);
      saveCachedDB(db);
      sendOrQueue("deleteAttendance", { id }, session, onCloudError);
    },

    addWorkflowStageOptimistic(db, { label, role_hint }, session, onCloudError) {
      const clean = String(label || "").trim();
      if (!clean || db.workflow_stages.some((s) => s.id.toLowerCase() === clean.toLowerCase())) return null;
      const st = { id: clean, label: clean, locked: false, role_hint: String(role_hint || "").trim() };
      const rIdx = db.workflow_stages.findIndex((s) => s.id === "Ready");
      if (rIdx > -1) db.workflow_stages.splice(rIdx, 0, st); else db.workflow_stages.push(st);
      saveCachedDB(db);
      sendOrQueue("saveWorkflowStages", { stages: db.workflow_stages }, session, onCloudError);
      return st;
    },

    deleteWorkflowStageOptimistic(db, stageId, session, onCloudError) {
      const st = db.workflow_stages.find((s) => s.id === stageId);
      if (!st || st.locked) return;
      db.workflow_stages = db.workflow_stages.filter((s) => s.id !== stageId);
      db.products.forEach((p) => { if (Array.isArray(p.workflow_stages)) p.workflow_stages = p.workflow_stages.filter((id) => id !== stageId); });
      saveCachedDB(db);
      sendOrQueue("saveWorkflowStages", { stages: db.workflow_stages }, session, onCloudError);
    },

    settleAndDeliverOptimistic(db, { order_id, stage, payment_amount, payment_method, payment_note }, session, onCloudError) {
      const o = db.orders.find((x) => x.id === order_id);
      if (!o) return null;
      const amt = Number(payment_amount) || 0, today = new Date().toISOString().split("T")[0];
      if (stage) o.stage = stage;
      if (amt > 0) {
        o.advance_paid = (Number(o.advance_paid) || 0) + amt;
        o.balance_due = Math.max(0, (Number(o.total_amount) || 0) - o.advance_paid);
        o.payment_status = computePaymentStatus(o.total_amount, o.advance_paid);
        db.payments.unshift({ id: "PAY-" + Date.now(), order_id, amount: amt, method: payment_method || "UPI", note: payment_note || (stage === "Delivered" ? "Final Delivery Payment" : "Balance Settlement"), paid_at: today });
      }
      saveCachedDB(db);
      sendOrQueue("deliverAndPay", { order_id, stage: stage || o.stage, amount: amt, method: payment_method || "UPI", note: payment_note || (stage === "Delivered" ? "Final Delivery Payment" : "Balance Settlement") }, session, onCloudError);
      return o;
    },

    addAlterationOptimistic(db, orderId, notes, session, onCloudError) {
      const alt = { id: "ALT-" + Date.now(), order_id: orderId, trial_date: new Date().toISOString().split("T")[0], notes, resolved: false };
      db.alterations.unshift(alt); saveCachedDB(db); sendOrQueue("addAlteration", alt, session, onCloudError); return alt;
    },
    toggleAlterationOptimistic(db, altId, resolved, session, onCloudError) {
      const alt = db.alterations.find((a) => a.id === altId); if (alt) alt.resolved = resolved;
      saveCachedDB(db); sendOrQueue("toggleAlteration", { id: altId, resolved }, session, onCloudError);
    },
    addCategoryOptimistic(db, categoryName, session, onCloudError) {
      const clean = categoryName.trim(); if (!clean) return;
      if (!db.categories.includes(clean)) db.categories.push(clean);
      saveCachedDB(db); sendOrQueue("saveCategory", { name: clean }, session, onCloudError);
    },
    saveProductOptimistic(db, product, session, onCloudError) {
      const prod = {
        id: product.id || ("PRD-" + Date.now()), category: product.category, name: product.name.trim(),
        rate: Number(product.rate) || 0, cutting_wage: Number(product.cutting_wage) || 0, stitching_wage: Number(product.stitching_wage) || 0,
        workflow_stages: normalizeWorkflowStages(product.workflow_stages, db.workflow_stages)
      };
      if (!db.categories.includes(prod.category)) db.categories.push(prod.category);
      const idx = db.products.findIndex((p) => p.id === prod.id);
      if (idx > -1) db.products[idx] = prod; else db.products.push(prod);
      saveCachedDB(db); sendOrQueue("saveProduct", prod, session, onCloudError); return prod;
    },
    deleteProductOptimistic(db, id, session, onCloudError) {
      db.products = db.products.filter((p) => p.id !== id); saveCachedDB(db); sendOrQueue("deleteProduct", { id }, session, onCloudError);
    },
    saveAddonOptimistic(db, addon, session, onCloudError) {
      const item = { id: addon.id || ("ADN-" + Date.now()), name: addon.name.trim(), rate: Number(addon.rate) || 0 };
      const idx = db.addons.findIndex((a) => a.id === item.id);
      if (idx > -1) db.addons[idx] = item; else db.addons.push(item);
      saveCachedDB(db); sendOrQueue("saveAddon", item, session, onCloudError); return item;
    },
    deleteAddonOptimistic(db, id, session, onCloudError) {
      db.addons = db.addons.filter((a) => a.id !== id); saveCachedDB(db); sendOrQueue("deleteAddon", { id }, session, onCloudError);
    },
    saveStaffOptimistic(db, staffMember, session, onCloudError) {
      const role = staffMember.role.trim() || "Stitching Master";
      const payType = inferPayType(role, staffMember.pay_type);
      const s = {
        id: staffMember.id || ("STF-" + Date.now()), name: staffMember.name.trim(), role,
        access_level: staffMember.access_level || normalizeAccessLevel(role), pay_type: payType,
        hourly_rate: Number(staffMember.hourly_rate || 0), monthly_salary: Number(staffMember.monthly_salary || 0),
        lunch_break_mins: staffMember.lunch_break_mins !== undefined ? Number(staffMember.lunch_break_mins) : CFG.DEFAULT_LUNCH_BREAK_MINS,
        pin: String(staffMember.pin || "7777").trim(), phone: staffMember.phone || ""
      };
      const idx = db.staff.findIndex((x) => x.id === s.id);
      if (idx > -1) db.staff[idx] = s; else db.staff.push(s);
      saveCachedDB(db); sendOrQueue("saveStaff", s, session, onCloudError); return s;
    },
    deleteStaffOptimistic(db, id, session, onCloudError) {
      db.staff = db.staff.filter((s) => s.id !== id); saveCachedDB(db); sendOrQueue("deleteStaff", { id }, session, onCloudError);
    },
    addExpenseOptimistic(db, expense, session, onCloudError) {
      const exp = { id: "EXP-" + Date.now(), date: expense.date || new Date().toISOString().split("T")[0], category: expense.category || "Materials", description: expense.description.trim(), amount: Number(expense.amount) || 0 };
      db.expenses.unshift(exp); saveCachedDB(db); sendOrQueue("addExpense", exp, session, onCloudError); return exp;
    },
    deleteExpenseOptimistic(db, id, session, onCloudError) {
      db.expenses = db.expenses.filter((x) => x.id !== id); saveCachedDB(db); sendOrQueue("deleteExpense", { id }, session, onCloudError);
    },
    saveWorkerAdjustmentOptimistic(db, adj, session, onCloudError) {
      if (!db.worker_adjustments) db.worker_adjustments = [];
      const item = {
        id: adj.id || ("WAD-" + Date.now()),
        employee_id: adj.employee_id || "",
        employee_name: adj.employee_name || "",
        date: adj.date || new Date().toISOString().split("T")[0],
        type: adj.type === "deduct" ? "deduct" : "add",
        amount: Math.max(0, Number(adj.amount) || 0),
        note: String(adj.note || "").trim()
      };
      const idx = db.worker_adjustments.findIndex((x) => x.id === item.id);
      if (idx > -1) db.worker_adjustments[idx] = item;
      else db.worker_adjustments.unshift(item);
      saveCachedDB(db);
      sendOrQueue("saveWorkerAdjustment", item, session, onCloudError);
      return item;
    },
    deleteWorkerAdjustmentOptimistic(db, id, session, onCloudError) {
      db.worker_adjustments = (db.worker_adjustments || []).filter((x) => x.id !== id);
      saveCachedDB(db);
      sendOrQueue("deleteWorkerAdjustment", { id }, session, onCloudError);
    },
    updateOrderPieceWageOptimistic(db, { order_id, cutting_wage_total, stitching_wage_total }, session, onCloudError) {
      const o = db.orders.find((x) => x.id === order_id);
      if (!o) return null;
      if (cutting_wage_total !== undefined) { o.cutting_wage_total = Number(cutting_wage_total) || 0; o.wage_override_cut = o.cutting_wage_total; }
      if (stitching_wage_total !== undefined) { o.stitching_wage_total = Number(stitching_wage_total) || 0; o.wage_override_stitch = o.stitching_wage_total; }
      saveCachedDB(db);
      sendOrQueue("updateOrderWages", { order_id, cutting_wage_total: o.cutting_wage_total, stitching_wage_total: o.stitching_wage_total }, session, onCloudError);
      return o;
    }
  };
})();
