// =========================================================================
// KALANJALI FASHION DESIGNER MANAGEMENT APP — GOOGLE APPS SCRIPT BACKEND v8.0
// =========================================================================
// NEW IN v6:
//  - Monthly Salary pay structure column (monthly_salary) on Staff sheet
//  - Non-blocking Hourly Check-In / Check-Out slots (checked_in -> pending_review -> completed)
//  - Daily Tick-Box Attendance (present/absent) for Monthly Staff
//  - Per-Product Custom Production Boards (workflow_stages_json on Products & Orders + Settings)
//  - Dual Transport (Fetch POST + JSONP GET)
//
// UPGRADE STEPS (Safely Preserves All Existing Data & Staff PINs):
//  1. Open your "Kalanjali_DB" Google Sheet -> Extensions -> Apps Script
//  2. Replace all code with this file and press Ctrl+S
//  3. Select "setupDatabase" in the toolbar and click Run
//  4. Click Deploy -> Manage deployments -> Pencil icon ->
//       Version: New version | Execute as: Me | Who has access: Anyone -> Deploy

const PHOTO_FOLDER_NAME = "Kalanjali_Photos";
const CACHE_KEY_ALL = "kalanjali_all_data_v8";

const DEFAULT_STAGES = [
  { id: "Placed", label: "Placed", locked: true, role_hint: "" },
  { id: "Cutting", label: "Cutting", locked: false, role_hint: "Cutting" },
  { id: "Maggam / Work", label: "Maggam / Work", locked: false, role_hint: "Maggam" },
  { id: "Stitching", label: "Stitching", locked: false, role_hint: "Stitch" },
  { id: "Ironing & Finishing", label: "Ironing & Finishing", locked: false, role_hint: "Ironing" },
  { id: "Ready", label: "Ready", locked: true, role_hint: "" },
  { id: "Delivered", label: "Delivered", locked: true, role_hint: "" }
];

const SHEET_SCHEMAS = {
  Staff: ["id", "name", "role", "access_level", "pay_type", "hourly_rate", "monthly_salary", "lunch_break_mins", "pin", "phone"],
  Customers: ["id", "name", "phone", "address", "style_notes", "created_at"],
  Measurements: ["id", "customer_id", "garment_type", "specs_json", "fit_notes", "recorded_at"],
  Orders: [
    "id", "customer_id", "customer_name", "customer_phone", "customer_address",
    "garment_type", "garment_title", "items_json", "workflow_stages_json", "stage_assignments_json", "workshop_meta_json",
    "measurements_json", "fitting_notes", "photos_json", "cutting_master", "stitching_master",
    "cutting_wage_total", "stitching_wage_total", "stage",
    "ready_approval", "finished_photo", "ready_note", "ready_submitted_by", "ready_submitted_at",
    "order_date", "delivery_schedule", "delivery_date", "due_time",
    "delivery_charge", "discount_type", "discount_value",
    "subtotal_products", "subtotal_addons", "total_amount",
    "advance_paid", "balance_due", "payment_status", "created_at"
  ],
  Attendance: ["id", "employee_id", "employee_name", "date", "check_in", "check_out", "lunch_mins", "gross_hours", "net_hours", "hourly_rate", "wage_earned", "status", "note"],
  Alterations: ["id", "order_id", "trial_date", "notes", "resolved"],
  Payments: ["id", "order_id", "amount", "method", "note", "paid_at"],
  Expenses: ["id", "date", "category", "description", "amount"],
  Worker_Ledger: ["id", "employee_id", "employee_name", "date", "type", "amount", "note"],
  Categories: ["name"],
  Products: ["id", "category", "name", "rate", "cutting_wage", "stitching_wage", "workflow_stages_json"],
  Addons: ["id", "name", "rate"],
  Settings: ["key", "value"]
};

function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  Object.keys(SHEET_SCHEMAS).forEach(function(name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = SHEET_SCHEMAS[name];
    if (sh.getLastRow() === 0) {
      sh.appendRow(headers);
      sh.getRange(1, 1, 1, headers.length).setBackground("#8B1E24").setFontColor("#FFFFFF").setFontWeight("bold");
      sh.setFrozenRows(1);
    } else {
      const existing = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      headers.forEach(function(h) {
        if (existing.indexOf(h) === -1) {
          const newCol = sh.getLastColumn() + 1;
          sh.getRange(1, newCol).setValue(h).setBackground("#8B1E24").setFontColor("#FFFFFF").setFontWeight("bold");
          existing.push(h);
        }
      });
    }
  });

  const staffSheet = ss.getSheetByName("Staff");
  if (staffSheet.getLastRow() === 1) {
    const h = staffSheet.getRange(1, 1, 1, staffSheet.getLastColumn()).getValues()[0];
    [
      { id: "STF-1", name: "Admin / Owner", role: "Owner", access_level: "owner", pay_type: "piece_rate", hourly_rate: 0, monthly_salary: 0, lunch_break_mins: 60, pin: "1234", phone: "" },
      { id: "STF-2", name: "Front Desk", role: "Front Desk", access_level: "front_desk", pay_type: "monthly", hourly_rate: 0, monthly_salary: 12000, lunch_break_mins: 60, pin: "2222", phone: "" },
      { id: "STF-3", name: "Master Ramesh", role: "Cutting Master", access_level: "employee", pay_type: "hourly", hourly_rate: 120, monthly_salary: 0, lunch_break_mins: 60, pin: "3333", phone: "" },
      { id: "STF-4", name: "Master Suresh", role: "Cutting Master", access_level: "employee", pay_type: "hourly", hourly_rate: 120, monthly_salary: 0, lunch_break_mins: 60, pin: "4444", phone: "" }
    ].forEach(function(emp) { appendByHeaders(staffSheet, h, emp); });
  }

  const catSheet = ss.getSheetByName("Categories");
  if (catSheet.getLastRow() === 1) catSheet.getRange(2, 1, 6, 1).setValues([["Blouse"], ["Kurti"], ["Salwar"], ["Lehenga"], ["Saree Services"], ["Dress"]]);

  const prodSheet = ss.getSheetByName("Products");
  if (prodSheet.getLastRow() === 1) {
    const h = prodSheet.getRange(1, 1, 1, prodSheet.getLastColumn()).getValues()[0];
    const simpleWf = JSON.stringify(["Placed", "Cutting", "Stitching", "Ready", "Delivered"]);
    const maggamWf = JSON.stringify(["Placed", "Cutting", "Maggam / Work", "Stitching", "Ironing & Finishing", "Ready", "Delivered"]);
    const sareeWf = JSON.stringify(["Placed", "Stitching", "Ready", "Delivered"]);
    [
      { id: "PRD-1", category: "Blouse", name: "4 Dot Blouse", rate: 600, cutting_wage: 80, stitching_wage: 180, workflow_stages_json: simpleWf },
      { id: "PRD-2", category: "Blouse", name: "Lining Blouse", rate: 750, cutting_wage: 100, stitching_wage: 220, workflow_stages_json: simpleWf },
      { id: "PRD-3", category: "Blouse", name: "Princess Cut Blouse", rate: 900, cutting_wage: 120, stitching_wage: 260, workflow_stages_json: simpleWf },
      { id: "PRD-4", category: "Blouse", name: "Boat Neck / Designer Blouse", rate: 1100, cutting_wage: 130, stitching_wage: 320, workflow_stages_json: simpleWf },
      { id: "PRD-5", category: "Blouse", name: "Maggam / Bridal Blouse", rate: 2500, cutting_wage: 200, stitching_wage: 600, workflow_stages_json: maggamWf },
      { id: "PRD-6", category: "Kurti", name: "Simple Kurti", rate: 550, cutting_wage: 80, stitching_wage: 170, workflow_stages_json: simpleWf },
      { id: "PRD-7", category: "Kurti", name: "Anarkali Suit", rate: 1600, cutting_wage: 180, stitching_wage: 450, workflow_stages_json: simpleWf },
      { id: "PRD-8", category: "Salwar", name: "Salwar Kameez (Normal)", rate: 850, cutting_wage: 110, stitching_wage: 260, workflow_stages_json: simpleWf },
      { id: "PRD-9", category: "Lehenga", name: "Bridal Lehenga Set", rate: 4500, cutting_wage: 400, stitching_wage: 1100, workflow_stages_json: maggamWf },
      { id: "PRD-10", category: "Saree Services", name: "Saree Fall & Pico Only", rate: 150, cutting_wage: 0, stitching_wage: 50, workflow_stages_json: sareeWf }
    ].forEach(function(p) { appendByHeaders(prodSheet, h, p); });
  }

  const addonSheet = ss.getSheetByName("Addons");
  if (addonSheet.getLastRow() === 1) {
    const h = addonSheet.getRange(1, 1, 1, addonSheet.getLastColumn()).getValues()[0];
    [
      { id: "ADN-1", name: "Pico", rate: 50 }, { id: "ADN-2", name: "Fall", rate: 100 },
      { id: "ADN-3", name: "Fall & Pico Combo", rate: 140 }, { id: "ADN-4", name: "Cotton Lining", rate: 70 },
      { id: "ADN-5", name: "Crepe / Silk Lining", rate: 120 }, { id: "ADN-6", name: "Padded Cups", rate: 150 },
      { id: "ADN-7", name: "Gold Piping", rate: 80 }, { id: "ADN-8", name: "Tassels / Latkans", rate: 150 },
      { id: "ADN-9", name: "Dori Back", rate: 50 }, { id: "ADN-10", name: "Concealed Side Zip", rate: 70 }
    ].forEach(function(a) { appendByHeaders(addonSheet, h, a); });
  }

  if (!getSetting(ss, "WORKFLOW_STAGES_JSON")) {
    setSetting(ss, "WORKFLOW_STAGES_JSON", JSON.stringify(DEFAULT_STAGES));
  }

  let folderId = getSetting(ss, "PHOTO_FOLDER_ID");
  if (!folderId) {
    const folders = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(PHOTO_FOLDER_NAME);
    folderId = folder.getId();
    setSetting(ss, "PHOTO_FOLDER_ID", folderId);
  }

  invalidateCache();
  Logger.log("Kalanjali v8.0 Database & Drive ready! Folder ID: " + folderId);
}

function invalidateCache() { try { CacheService.getScriptCache().remove(CACHE_KEY_ALL); } catch (e) {} }
function getSetting(ss, key) {
  const sh = ss.getSheetByName("Settings");
  if (!sh) return "";
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) if (String(data[i][0]) === key) return String(data[i][1]);
  return "";
}
function setSetting(ss, key, value) {
  const sh = ss.getSheetByName("Settings");
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) if (String(data[i][0]) === key) { sh.getRange(i + 1, 2).setValue(value); return; }
  sh.appendRow([key, value]);
}
function buildResponse(obj, callbackName) {
  const json = JSON.stringify(obj);
  if (callbackName && /^[a-zA-Z0-9_$.]+$/.test(String(callbackName))) {
    return ContentService.createTextOutput(String(callbackName) + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
function computePayStatus(total, paid) { const t = Number(total || 0), p = Number(paid || 0); return (t <= 0 || p >= t) ? "Paid" : (p > 0 ? "Partial" : "Unpaid"); }
function normAccess(roleStr, accessStr) {
  if (accessStr) return String(accessStr).toLowerCase();
  const r = String(roleStr || "").toLowerCase();
  if (r.indexOf("owner") > -1 || r.indexOf("admin") > -1) return "owner";
  if (r.indexOf("front") > -1 || r.indexOf("desk") > -1 || r.indexOf("recept") > -1) return "front_desk";
  return "employee";
}
function normPayType(roleStr, payTypeStr) {
  if (payTypeStr === "hourly" || payTypeStr === "piece_rate" || payTypeStr === "monthly") return payTypeStr;
  const r = String(roleStr || "").toLowerCase();
  if (r.indexOf("cut") > -1) return "hourly";
  if (r.indexOf("front") > -1 || r.indexOf("desk") > -1 || r.indexOf("recept") > -1 || r.indexOf("helper") > -1) return "monthly";
  return "piece_rate";
}

function doGet(e) {
  const params = (e && e.parameter) || {}, cb = params.callback || "", action = params.action || "";
  if (!action || action === "ping") return buildResponse({ ok: true, app: "Kalanjali Fashion Designer Management API v8.0", status: "Online" }, cb);
  if (action === "track" && params.order) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const code = String(params.order).trim().toUpperCase();
    const found = readTable(ss, "Orders").find(function(o) { return String(o.id).toUpperCase() === code; });
    if (!found) return buildResponse({ ok: false, error: "Order not found" }, cb);
    const total = Number(found.total_amount || 0), paid = Number(found.advance_paid || 0), bal = Math.max(0, total - paid);
    return buildResponse({
      ok: true,
      order: {
        id: found.id, customer_name: found.customer_name, garment_type: found.garment_type, garment_title: found.garment_title,
        items: safeParse(found.items_json, []),
        workflow_stages: safeParse(found.workflow_stages_json, ["Placed", "Cutting", "Stitching", "Ready", "Delivered"]),
        stage: found.stage === "Trial" ? "Stitching" : (found.stage || "Placed"),
        delivery_date: formatDateCell(found.delivery_date), due_time: found.due_time || "",
        total_amount: total, advance_paid: paid, balance_due: bal, payment_status: computePayStatus(total, paid)
      }
    }, cb);
  }
  return buildResponse(processRequest({ action: action, pin: params.pin || "", role: params.role || "", payload: safeParse(params.payload, {}) }), cb);
}

function doPost(e) {
  let reqObj = {};
  try { reqObj = JSON.parse((e && e.postData && e.postData.contents) || "{}"); }
  catch (err) { return buildResponse({ ok: false, error: "Invalid JSON request" }, ""); }
  return buildResponse(processRequest(reqObj), "");
}

function buildAllPayload(ss) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(CACHE_KEY_ALL);
  if (cached) { try { return JSON.parse(cached); } catch (e) {} }

  const workflow_stages = safeParse(getSetting(ss, "WORKFLOW_STAGES_JSON"), DEFAULT_STAGES);
  const customers = readTable(ss, "Customers").reverse();
  const measurements = readTable(ss, "Measurements").map(function(m) {
    return { id: m.id, customer_id: m.customer_id, garment_type: m.garment_type, specs: safeParse(m.specs_json, {}), fit_notes: m.fit_notes, recorded_at: formatDateCell(m.recorded_at) };
  }).reverse();

  const orders = readTable(ss, "Orders").map(function(o) {
    const total = Number(o.total_amount || 0), paid = Number(o.advance_paid || 0), bal = Math.max(0, total - paid);
    return {
      id: o.id, customer_id: o.customer_id, customer_name: o.customer_name,
      customer_phone: String(o.customer_phone || ""), customer_address: o.customer_address || "",
      garment_type: o.garment_type, garment_title: o.garment_title,
      items: safeParse(o.items_json, []),
      workflow_stages: safeParse(o.workflow_stages_json, ["Placed", "Cutting", "Stitching", "Ready", "Delivered"]),
      stage_assignments: safeParse(o.stage_assignments_json, {}),
      workshop_meta: safeParse(o.workshop_meta_json, {}),
      measurements: safeParse(o.measurements_json, {}),
      fitting_notes: o.fitting_notes || "", photos: safeParse(o.photos_json, []),
      cutting_master: o.cutting_master || "", stitching_master: o.stitching_master || o.assigned_tailor || "",
      cutting_wage_total: Number(o.cutting_wage_total || 0), stitching_wage_total: Number(o.stitching_wage_total || 0),
      stage: o.stage === "Trial" ? "Stitching" : (o.stage || "Placed"),
      ready_approval: o.ready_approval || "", finished_photo: o.finished_photo || "",
      ready_note: o.ready_note || "", ready_submitted_by: o.ready_submitted_by || "", ready_submitted_at: String(o.ready_submitted_at || ""),
      order_date: formatDateCell(o.order_date), delivery_schedule: o.delivery_schedule || "Custom Date",
      delivery_date: formatDateCell(o.delivery_date), due_time: o.due_time || "",
      delivery_charge: Number(o.delivery_charge || 0), discount_type: o.discount_type || "Fixed",
      discount_value: Number(o.discount_value || 0), subtotal_products: Number(o.subtotal_products || 0),
      subtotal_addons: Number(o.subtotal_addons || 0), total_amount: total, advance_paid: paid,
      balance_due: bal, payment_status: computePayStatus(total, paid), created_at: formatDateCell(o.created_at)
    };
  }).reverse();

  const attendance = readTable(ss, "Attendance").map(function(a) {
    return {
      id: a.id, employee_id: a.employee_id, employee_name: a.employee_name,
      date: formatDateCell(a.date), check_in: formatTimeCell(a.check_in), check_out: formatTimeCell(a.check_out),
      lunch_mins: a.lunch_mins !== "" && a.lunch_mins !== undefined ? Number(a.lunch_mins) : 60,
      gross_hours: Number(a.gross_hours || 0), net_hours: Number(a.net_hours || 0),
      hourly_rate: Number(a.hourly_rate || 0), wage_earned: Number(a.wage_earned || 0),
      status: a.status || "completed", note: a.note || ""
    };
  }).reverse();

  const alterations = readTable(ss, "Alterations").map(function(a) {
    return { id: a.id, order_id: a.order_id, trial_date: formatDateCell(a.trial_date), notes: a.notes, resolved: String(a.resolved) === "true" || a.resolved === true };
  }).reverse();
  const payments = readTable(ss, "Payments").map(function(p) { return { id: p.id, order_id: p.order_id, amount: Number(p.amount || 0), method: p.method, note: p.note || "", paid_at: formatDateCell(p.paid_at) }; }).reverse();
  const expenses = readTable(ss, "Expenses").map(function(ex) { return { id: ex.id, date: formatDateCell(ex.date), category: ex.category, description: ex.description, amount: Number(ex.amount || 0) }; }).reverse();
  const worker_adjustments = readTable(ss, "Worker_Ledger").map(function(w) { return { id: w.id, employee_id: w.employee_id, employee_name: w.employee_name, date: formatDateCell(w.date), type: w.type === "deduct" ? "deduct" : "add", amount: Number(w.amount || 0), note: w.note || "" }; }).reverse();
  const categories = readTable(ss, "Categories").map(function(c) { return String(c.name); }).filter(Boolean);
  const products = readTable(ss, "Products").map(function(p) {
    return {
      id: p.id, category: p.category, name: p.name, rate: Number(p.rate || 0),
      cutting_wage: Number(p.cutting_wage || 0), stitching_wage: Number(p.stitching_wage || 0),
      workflow_stages: safeParse(p.workflow_stages_json, [])
    };
  });
  const addons = readTable(ss, "Addons").map(function(a) { return { id: a.id, name: a.name, rate: Number(a.rate || 0) }; });

  const payload = { workflow_stages, customers, measurements, orders, attendance, alterations, payments, expenses, worker_adjustments, categories, products, addons };
  try { const str = JSON.stringify(payload); if (str.length < 95000) cache.put(CACHE_KEY_ALL, str, 120); } catch (e) {}
  return payload;
}

function processRequest(req) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(12000);
    const action = req.action, payload = req.payload || {}, ss = SpreadsheetApp.getActiveSpreadsheet();

    const staffList = readTable(ss, "Staff").map(function(s) {
      s.access_level = normAccess(s.role, s.access_level);
      s.pay_type = normPayType(s.role, s.pay_type);
      s.hourly_rate = s.hourly_rate !== "" && s.hourly_rate !== undefined ? Number(s.hourly_rate) : (s.pay_type === "hourly" ? 100 : 0);
      s.monthly_salary = s.monthly_salary !== "" && s.monthly_salary !== undefined ? Number(s.monthly_salary) : (s.pay_type === "monthly" ? 12000 : 0);
      s.lunch_break_mins = s.lunch_break_mins !== "" && s.lunch_break_mins !== undefined ? Number(s.lunch_break_mins) : 60;
      return s;
    });

    if (action === "login") {
      const found = staffList.find(function(s) { return String(s.pin).trim() === String(payload.pin).trim(); });
      if (!found) return { ok: false, error: "Invalid Staff PIN" };
      return { ok: true, user: found };
    }

    const caller = staffList.find(function(s) { return String(s.pin).trim() === String(req.pin).trim(); });
    if (!caller) return { ok: false, error: "Unauthorized PIN" };

    if (action === "getAllData") {
      const all = buildAllPayload(ss);
      const isEmp = caller.access_level === "employee";
      const safeStaff = staffList.map(function(s) {
        return caller.access_level === "owner" ? s : {
          id: s.id, name: s.name, role: s.role, access_level: s.access_level, pay_type: s.pay_type,
          hourly_rate: s.id === caller.id ? s.hourly_rate : 0,
          monthly_salary: s.id === caller.id ? s.monthly_salary : 0,
          lunch_break_mins: s.lunch_break_mins, phone: s.phone
        };
      });
      const safeAttendance = caller.access_level === "owner"
        ? all.attendance
        : all.attendance.filter(function(a) { return a.employee_id === caller.id || a.employee_name === caller.name; });

      return {
        ok: true,
        data: {
          workflow_stages: all.workflow_stages, customers: all.customers, measurements: all.measurements,
          orders: isEmp ? all.orders.map(function(o) { return Object.assign({}, o, { total_amount: 0, advance_paid: 0, balance_due: 0, cutting_wage_total: 0, stitching_wage_total: 0 }); }) : all.orders,
          attendance: safeAttendance, alterations: all.alterations,
          payments: isEmp ? [] : all.payments,
          expenses: caller.access_level === "owner" ? all.expenses : [],
          worker_adjustments: caller.access_level === "owner" ? all.worker_adjustments : all.worker_adjustments.filter(function(w) { return w.employee_id === caller.id || w.employee_name === caller.name; }),
          categories: all.categories, products: all.products, addons: all.addons, staff: safeStaff
        }
      };
    }

    if (action === "uploadPhoto") {
      const folderId = getSetting(ss, "PHOTO_FOLDER_ID");
      const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.createFolder(PHOTO_FOLDER_NAME);
      const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(payload.base64), payload.mimeType || "image/jpeg", payload.fileName || ("photo_" + Date.now() + ".jpg")));
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return { ok: true, url: "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000" };
    }

    if (action === "saveWorkflowStages") {
      if (caller.access_level === "employee") return { ok: false, error: "Not permitted" };
      setSetting(ss, "WORKFLOW_STAGES_JSON", JSON.stringify(payload.stages || DEFAULT_STAGES));
      invalidateCache();
      return { ok: true };
    }

    if (action === "createOrder") {
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      const cleanPhone = String(payload.customer_phone || "").replace(/\D/g, "").slice(-10);
      const custSheet = ss.getSheetByName("Customers");
      const cHeaders = custSheet.getRange(1, 1, 1, custSheet.getLastColumn()).getValues()[0];
      const customers = readTable(ss, "Customers");
      let cust = customers.find(function(c) { return String(c.phone).replace(/\D/g, "").slice(-10) === cleanPhone; });
      if (!cust) {
        cust = { id: payload.customer_id || ("K-" + (1001 + customers.length)), name: payload.customer_name, phone: cleanPhone, address: payload.customer_address || "", style_notes: payload.customer_style_notes || "", created_at: today };
        appendByHeaders(custSheet, cHeaders, cust);
      }
      const ordSheet = ss.getSheetByName("Orders");
      const oHeaders = ordSheet.getRange(1, 1, 1, ordSheet.getLastColumn()).getValues()[0];
      const total = Number(payload.total_amount || 0), advance = Number(payload.advance_paid || 0), bal = Math.max(0, total - advance);
      const orderRowObj = {
        id: payload.id || ("KAL-" + (1001 + ordSheet.getLastRow())),
        customer_id: cust.id, customer_name: payload.customer_name, customer_phone: cleanPhone, customer_address: payload.customer_address || "",
        garment_type: payload.garment_type || "Blouse", garment_title: payload.garment_title || payload.garment_type,
        items_json: JSON.stringify(payload.items || []),
        workflow_stages_json: JSON.stringify(payload.workflow_stages || ["Placed", "Cutting", "Stitching", "Ready", "Delivered"]),
        stage_assignments_json: JSON.stringify(payload.stage_assignments || {}),
        workshop_meta_json: JSON.stringify(payload.workshop_meta || {}),
        measurements_json: JSON.stringify(payload.measurements || {}), fitting_notes: payload.fitting_notes || "",
        photos_json: JSON.stringify(payload.photos || []), cutting_master: "", stitching_master: "",
        cutting_wage_total: Number(payload.cutting_wage_total || 0), stitching_wage_total: Number(payload.stitching_wage_total || 0),
        stage: "Placed", ready_approval: "", finished_photo: "", ready_note: "", ready_submitted_by: "", ready_submitted_at: "",
        order_date: payload.order_date || today, delivery_schedule: payload.delivery_schedule || "Custom Date",
        delivery_date: payload.delivery_date || today, due_time: payload.due_time || "",
        delivery_charge: Number(payload.delivery_charge || 0), discount_type: payload.discount_type || "Fixed",
        discount_value: Number(payload.discount_value || 0), subtotal_products: Number(payload.subtotal_products || 0),
        subtotal_addons: Number(payload.subtotal_addons || 0), total_amount: total, advance_paid: advance,
        balance_due: bal, payment_status: computePayStatus(total, advance), created_at: today
      };
      appendByHeaders(ordSheet, oHeaders, orderRowObj);
      if (payload.measurements && Object.keys(payload.measurements).length) {
        const mSh = ss.getSheetByName("Measurements");
        appendByHeaders(mSh, mSh.getRange(1, 1, 1, mSh.getLastColumn()).getValues()[0], { id: "M-" + Date.now(), customer_id: cust.id, garment_type: orderRowObj.garment_type, specs_json: JSON.stringify(payload.measurements), fit_notes: payload.fitting_notes || "", recorded_at: today });
      }
      if (advance > 0) {
        const paySheet = ss.getSheetByName("Payments");
        appendByHeaders(paySheet, paySheet.getRange(1, 1, 1, paySheet.getLastColumn()).getValues()[0], { id: "PAY-" + Date.now(), order_id: orderRowObj.id, amount: advance, method: payload.payment_method || "UPI", note: "Advance", paid_at: today });
      }
      invalidateCache();
      return { ok: true, order: orderRowObj };
    }

    if (action === "updateOrder") {
      const ordSheet = ss.getSheetByName("Orders"), rows = ordSheet.getDataRange().getValues(), headers = rows[0];
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.id)) {
          const oldMeas = String(rows[i][headers.indexOf("measurements_json")]);
          const newMeas = JSON.stringify(payload.measurements || {});
          const customerId = rows[i][headers.indexOf("customer_id")];
          const patch = {
            customer_name: payload.customer_name, customer_phone: String(payload.customer_phone || "").replace(/\D/g, "").slice(-10),
            customer_address: payload.customer_address || "", garment_title: payload.garment_title,
            measurements_json: newMeas, fitting_notes: payload.fitting_notes || "",
            photos_json: JSON.stringify(payload.photos || []), delivery_date: payload.delivery_date, due_time: payload.due_time || "",
            workflow_stages_json: payload.workflow_stages ? JSON.stringify(payload.workflow_stages) : undefined,
            workshop_meta_json: payload.workshop_meta ? JSON.stringify(payload.workshop_meta) : undefined
          };
          const updatedRow = rows[i].slice();
          Object.keys(patch).forEach(function(col) { const idx = headers.indexOf(col); if (idx > -1 && patch[col] !== undefined) updatedRow[idx] = patch[col]; });
          ordSheet.getRange(i + 1, 1, 1, headers.length).setValues([updatedRow]);

          const custSheet = ss.getSheetByName("Customers"), cRows = custSheet.getDataRange().getValues(), cHeaders = cRows[0];
          for (let c = 1; c < cRows.length; c++) {
            if (String(cRows[c][0]) === String(customerId)) {
              const crow = cRows[c].slice();
              const setC = function(k, v) { const ci = cHeaders.indexOf(k); if (ci > -1 && v !== undefined) crow[ci] = v; };
              setC("name", payload.customer_name); setC("phone", patch.customer_phone); setC("address", payload.customer_address); setC("style_notes", payload.customer_style_notes);
              custSheet.getRange(c + 1, 1, 1, cHeaders.length).setValues([crow]);
              break;
            }
          }
          if (oldMeas !== newMeas) {
            const mSh = ss.getSheetByName("Measurements");
            appendByHeaders(mSh, mSh.getRange(1, 1, 1, mSh.getLastColumn()).getValues()[0], { id: "M-" + Date.now(), customer_id: customerId, garment_type: rows[i][headers.indexOf("garment_type")], specs_json: newMeas, fit_notes: payload.fitting_notes || "Edited", recorded_at: today });
          }
          invalidateCache();
          return { ok: true };
        }
      }
      return { ok: false, error: "Order not found" };
    }

    if (action === "updateStage") {
      const ordSheet = ss.getSheetByName("Orders"), rows = ordSheet.getDataRange().getValues(), h = rows[0];
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          const r = rows[i].slice();
          const setV = function(col, val) { const idx = h.indexOf(col); if (idx > -1 && val !== undefined) r[idx] = val; };
          setV("stage", payload.stage);
          setV("cutting_master", payload.cutting_master);
          setV("stitching_master", payload.stitching_master);
          if (payload.stage_assignments !== undefined) setV("stage_assignments_json", JSON.stringify(payload.stage_assignments));
          ordSheet.getRange(i + 1, 1, 1, h.length).setValues([r]);
          invalidateCache();
          return { ok: true };
        }
      }
      return { ok: false, error: "Order not found" };
    }

    if (action === "submitReady") {
      const ordSheet = ss.getSheetByName("Orders"), rows = ordSheet.getDataRange().getValues(), h = rows[0];
      const canDirect = caller.access_level === "owner" || caller.access_level === "front_desk";
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          const r = rows[i].slice();
          const setV = function(col, val) { const idx = h.indexOf(col); if (idx > -1 && val !== undefined) r[idx] = val; };
          if (canDirect && payload.stage === "Ready") { setV("stage", "Ready"); setV("ready_approval", "approved"); }
          else { setV("ready_approval", "pending"); }
          setV("finished_photo", payload.finished_photo || "");
          setV("ready_note", payload.ready_note || "");
          setV("ready_submitted_by", payload.ready_submitted_by || caller.name);
          setV("ready_submitted_at", payload.ready_submitted_at || "");
          ordSheet.getRange(i + 1, 1, 1, h.length).setValues([r]);
          invalidateCache();
          return { ok: true };
        }
      }
      return { ok: false, error: "Order not found" };
    }

    if (action === "reviewReady") {
      if (caller.access_level === "employee") return { ok: false, error: "Owner or Front Desk access required" };
      const ordSheet = ss.getSheetByName("Orders"), rows = ordSheet.getDataRange().getValues(), h = rows[0];
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          const r = rows[i].slice();
          const setV = function(col, val) { const idx = h.indexOf(col); if (idx > -1 && val !== undefined) r[idx] = val; };
          setV("stage", payload.stage || "Ready");
          setV("ready_approval", payload.ready_approval || "approved");
          if (payload.ready_note !== undefined) setV("ready_note", payload.ready_note);
          ordSheet.getRange(i + 1, 1, 1, h.length).setValues([r]);
          invalidateCache();
          return { ok: true };
        }
      }
      return { ok: false, error: "Order not found" };
    }

    if (action === "saveAttendance") {
      const sh = ss.getSheetByName("Attendance");
      const rec = Object.assign({}, payload);
      // Security: non-owners can only submit hourly check-in (checked_in) or check-out (pending_review) for themselves!
      if (caller.access_level !== "owner") {
        if (caller.pay_type !== "hourly") return { ok: false, error: "Only hourly masters can check in/out" };
        rec.employee_id = caller.id;
        rec.employee_name = caller.name;
        rec.status = rec.check_out ? "pending_review" : "checked_in";
      }
      upsertRowById(sh, {
        id: rec.id || ("ATT-" + Date.now()), employee_id: rec.employee_id || "", employee_name: rec.employee_name || "",
        date: rec.date || "", check_in: rec.check_in || "", check_out: rec.check_out || "",
        lunch_mins: rec.lunch_mins !== undefined ? Number(rec.lunch_mins) : 60,
        gross_hours: Number(rec.gross_hours || 0), net_hours: Number(rec.net_hours || 0),
        hourly_rate: Number(rec.hourly_rate || 0), wage_earned: Number(rec.wage_earned || 0),
        status: rec.status || "checked_in", note: rec.note || ""
      });
      invalidateCache();
      return { ok: true };
    }

    if (action === "deleteAttendance") {
      if (caller.access_level !== "owner") return { ok: false, error: "Owner access required" };
      deleteRowById(ss.getSheetByName("Attendance"), payload.id);
      invalidateCache();
      return { ok: true };
    }

    if (action === "deliverAndPay") {
      if (caller.access_level === "employee") return { ok: false, error: "Not permitted" };
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      const amt = Number(payload.amount || 0);
      if (amt > 0) {
        const paySheet = ss.getSheetByName("Payments");
        appendByHeaders(paySheet, paySheet.getRange(1, 1, 1, paySheet.getLastColumn()).getValues()[0], { id: "PAY-" + Date.now(), order_id: payload.order_id, amount: amt, method: payload.method || "UPI", note: payload.note || "Settlement", paid_at: today });
      }
      const ordSheet = ss.getSheetByName("Orders"), rows = ordSheet.getDataRange().getValues(), h = rows[0];
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          const r = rows[i].slice();
          if (payload.stage && h.indexOf("stage") > -1) r[h.indexOf("stage")] = payload.stage;
          const total = Number(r[h.indexOf("total_amount")] || 0);
          const newPaid = Number(r[h.indexOf("advance_paid")] || 0) + amt;
          r[h.indexOf("advance_paid")] = newPaid;
          r[h.indexOf("balance_due")] = Math.max(0, total - newPaid);
          if (h.indexOf("payment_status") > -1) r[h.indexOf("payment_status")] = computePayStatus(total, newPaid);
          ordSheet.getRange(i + 1, 1, 1, h.length).setValues([r]);
          invalidateCache();
          return { ok: true };
        }
      }
      return { ok: false, error: "Order not found" };
    }

    if (action === "addAlteration") {
      const sh = ss.getSheetByName("Alterations");
      appendByHeaders(sh, sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], { id: payload.id || ("ALT-" + Date.now()), order_id: payload.order_id, trial_date: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"), notes: payload.notes, resolved: false });
      invalidateCache(); return { ok: true };
    }
    if (action === "toggleAlteration") {
      const sh = ss.getSheetByName("Alterations"), rows = sh.getDataRange().getValues(), resCol = rows[0].indexOf("resolved") + 1;
      for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === String(payload.id)) { sh.getRange(i + 1, resCol > 0 ? resCol : 5).setValue(Boolean(payload.resolved)); invalidateCache(); return { ok: true }; }
      return { ok: false, error: "Not found" };
    }
    if (action === "saveCategory") {
      const sh = ss.getSheetByName("Categories"), existing = readTable(ss, "Categories").map(function(c) { return String(c.name); });
      if (payload.name && existing.indexOf(payload.name) === -1) sh.appendRow([payload.name]);
      invalidateCache(); return { ok: true };
    }
    if (action === "saveProduct") {
      const catSh = ss.getSheetByName("Categories"), existingCats = readTable(ss, "Categories").map(function(c) { return String(c.name); });
      if (payload.category && existingCats.indexOf(payload.category) === -1) catSh.appendRow([payload.category]);
      upsertRowById(ss.getSheetByName("Products"), {
        id: payload.id || ("PRD-" + Date.now()), category: payload.category, name: payload.name,
        rate: Number(payload.rate || 0), cutting_wage: Number(payload.cutting_wage || 0), stitching_wage: Number(payload.stitching_wage || 0),
        workflow_stages_json: JSON.stringify(payload.workflow_stages || ["Placed", "Cutting", "Stitching", "Ready", "Delivered"])
      });
      invalidateCache(); return { ok: true };
    }
    if (action === "deleteProduct") { deleteRowById(ss.getSheetByName("Products"), payload.id); invalidateCache(); return { ok: true }; }
    if (action === "saveAddon") { upsertRowById(ss.getSheetByName("Addons"), { id: payload.id || ("ADN-" + Date.now()), name: payload.name, rate: Number(payload.rate || 0) }); invalidateCache(); return { ok: true }; }
    if (action === "deleteAddon") { deleteRowById(ss.getSheetByName("Addons"), payload.id); invalidateCache(); return { ok: true }; }
    if (action === "saveStaff") {
      if (caller.access_level !== "owner") return { ok: false, error: "Owner access required" };
      upsertRowById(ss.getSheetByName("Staff"), {
        id: payload.id || ("STF-" + Date.now()), name: payload.name, role: payload.role,
        access_level: normAccess(payload.role, payload.access_level), pay_type: normPayType(payload.role, payload.pay_type),
        hourly_rate: Number(payload.hourly_rate || 0), monthly_salary: Number(payload.monthly_salary || 0),
        lunch_break_mins: payload.lunch_break_mins !== undefined ? Number(payload.lunch_break_mins) : 60,
        pin: String(payload.pin), phone: payload.phone || ""
      });
      invalidateCache(); return { ok: true };
    }
    if (action === "deleteStaff") { if (caller.access_level !== "owner") return { ok: false, error: "Owner access required" }; deleteRowById(ss.getSheetByName("Staff"), payload.id); invalidateCache(); return { ok: true }; }
    if (action === "addExpense") {
      if (caller.access_level !== "owner") return { ok: false, error: "Owner access required" };
      const sh = ss.getSheetByName("Expenses");
      appendByHeaders(sh, sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], { id: payload.id || ("EXP-" + Date.now()), date: payload.date, category: payload.category, description: payload.description, amount: Number(payload.amount || 0) });
      invalidateCache(); return { ok: true };
    }
    if (action === "deleteExpense") { if (caller.access_level !== "owner") return { ok: false, error: "Owner access required" }; deleteRowById(ss.getSheetByName("Expenses"), payload.id); invalidateCache(); return { ok: true }; }

    if (action === "saveWorkerAdjustment") {
      if (caller.access_level !== "owner") return { ok: false, error: "Owner access required" };
      upsertRowById(ss.getSheetByName("Worker_Ledger"), {
        id: payload.id || ("WAD-" + Date.now()),
        employee_id: payload.employee_id || "",
        employee_name: payload.employee_name || "",
        date: payload.date || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"),
        type: payload.type === "deduct" ? "deduct" : "add",
        amount: Number(payload.amount || 0),
        note: payload.note || ""
      });
      invalidateCache(); return { ok: true };
    }
    if (action === "deleteWorkerAdjustment") {
      if (caller.access_level !== "owner") return { ok: false, error: "Owner access required" };
      deleteRowById(ss.getSheetByName("Worker_Ledger"), payload.id);
      invalidateCache(); return { ok: true };
    }
    if (action === "updateOrderWages") {
      if (caller.access_level !== "owner") return { ok: false, error: "Owner access required" };
      const ordSheet = ss.getSheetByName("Orders"), rows = ordSheet.getDataRange().getValues(), h = rows[0];
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          const r = rows[i].slice();
          if (payload.cutting_wage_total !== undefined && h.indexOf("cutting_wage_total") > -1) r[h.indexOf("cutting_wage_total")] = Number(payload.cutting_wage_total || 0);
          if (payload.stitching_wage_total !== undefined && h.indexOf("stitching_wage_total") > -1) r[h.indexOf("stitching_wage_total")] = Number(payload.stitching_wage_total || 0);
          ordSheet.getRange(i + 1, 1, 1, h.length).setValues([r]);
          invalidateCache(); return { ok: true };
        }
      }
      return { ok: false, error: "Order not found" };
    }

    return { ok: false, error: "Unknown action: " + action };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function upsertRowById(sheet, obj) {
  const rows = sheet.getDataRange().getValues(), headers = rows[0];
  const rowVals = headers.map(function(h) { return obj[h] !== undefined ? obj[h] : ""; });
  for (let i = 1; i < rows.length; i++) { if (String(rows[i][0]) === String(obj.id)) { sheet.getRange(i + 1, 1, 1, headers.length).setValues([rowVals]); return; } }
  sheet.appendRow(rowVals);
}
function appendByHeaders(sheet, headers, obj) { sheet.appendRow(headers.map(function(h) { return obj[h] !== undefined ? obj[h] : ""; })); }
function deleteRowById(sheet, id) { if (!sheet) return; const rows = sheet.getDataRange().getValues(); for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === String(id)) { sheet.deleteRow(i + 1); return; } }
function readTable(ss, name) {
  const sh = ss.getSheetByName(name); if (!sh) return [];
  const data = sh.getDataRange().getValues(); if (data.length < 2) return [];
  const headers = data[0], out = [];
  for (let i = 1; i < data.length; i++) {
    if (data[i].every(function(cell) { return cell === "" || cell === null; })) continue;
    const obj = {}; for (let j = 0; j < headers.length; j++) obj[headers[j]] = data[i][j]; out.push(obj);
  }
  return out;
}
function safeParse(str, fallback) { try { return str ? JSON.parse(str) : fallback; } catch (e) { return fallback; } }
function formatDateCell(val) { if (!val) return ""; if (val instanceof Date) return Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd"); return String(val); }
function formatTimeCell(val) { if (!val) return ""; if (val instanceof Date) return Utilities.formatDate(val, Session.getScriptTimeZone(), "HH:mm"); return String(val); }
