// =========================================================================
// KALANJALI FASHION DESIGNER MANAGEMENT APP — GOOGLE APPS SCRIPT BACKEND v3
// =========================================================================
// Upgrade / Setup Steps:
//  1. Open your "Kalanjali_DB" Google Sheet -> Extensions -> Apps Script
//  2. Replace all code with this file and press Ctrl+S
//  3. Select "setupDatabase" and click Run (safely adds any new tabs/columns)
//  4. Deploy -> Manage deployments -> Pencil icon -> Version: New version -> Deploy

const PHOTO_FOLDER_NAME = "Kalanjali_Photos";
const CACHE_KEY_ALL = "kalanjali_all_data_v3";

const SHEET_SCHEMAS = {
  Staff: ["id", "name", "role", "access_level", "pin", "phone"],
  Customers: ["id", "name", "phone", "address", "style_notes", "created_at"],
  Measurements: ["id", "customer_id", "garment_type", "specs_json", "fit_notes", "recorded_at"],
  Orders: [
    "id", "customer_id", "customer_name", "customer_phone", "customer_address",
    "garment_type", "garment_title", "items_json", "measurements_json",
    "fitting_notes", "photos_json", "cutting_master", "stitching_master",
    "cutting_wage_total", "stitching_wage_total", "stage",
    "order_date", "delivery_schedule", "delivery_date", "due_time",
    "delivery_charge", "discount_type", "discount_value",
    "subtotal_products", "subtotal_addons", "total_amount",
    "advance_paid", "balance_due", "payment_status", "created_at"
  ],
  Alterations: ["id", "order_id", "trial_date", "notes", "resolved"],
  Payments: ["id", "order_id", "amount", "method", "note", "paid_at"],
  Expenses: ["id", "date", "category", "description", "amount"],
  Categories: ["name"],
  Products: ["id", "category", "name", "rate", "cutting_wage", "stitching_wage"],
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
    staffSheet.getRange(2, 1, 5, 6).setValues([
      ["STF-1", "Admin / Owner", "Owner", "owner", "1234", ""],
      ["STF-2", "Front Desk", "Front Desk", "front_desk", "2222", ""],
      ["STF-3", "Master Asha", "Cutting Master", "employee", "3333", ""],
      ["STF-4", "Master Ramesh", "Stitching Master", "employee", "4444", ""],
      ["STF-5", "Lakshmi Tailor", "Stitching Master", "employee", "5555", ""]
    ]);
  }

  const catSheet = ss.getSheetByName("Categories");
  if (catSheet.getLastRow() === 1) {
    catSheet.getRange(2, 1, 6, 1).setValues([["Blouse"], ["Kurti"], ["Salwar"], ["Lehenga"], ["Saree Services"], ["Dress"]]);
  }

  const prodSheet = ss.getSheetByName("Products");
  if (prodSheet.getLastRow() === 1) {
    const defaults = [
      ["PRD-1", "Blouse", "4 Dot Blouse", 600, 80, 180],
      ["PRD-2", "Blouse", "Lining Blouse", 750, 100, 220],
      ["PRD-3", "Blouse", "Princess Cut Blouse", 900, 120, 260],
      ["PRD-4", "Blouse", "Boat Neck / Designer Blouse", 1100, 130, 320],
      ["PRD-5", "Blouse", "Maggam / Bridal Blouse", 2500, 200, 600],
      ["PRD-6", "Kurti", "Simple Kurti", 550, 80, 170],
      ["PRD-7", "Kurti", "Anarkali Suit", 1600, 180, 450],
      ["PRD-8", "Salwar", "Salwar Kameez (Normal)", 850, 110, 260],
      ["PRD-9", "Lehenga", "Lehenga Choli (Standard)", 2500, 250, 650],
      ["PRD-10", "Saree Services", "Saree Fall & Pico Only", 150, 0, 50]
    ];
    prodSheet.getRange(2, 1, defaults.length, 6).setValues(defaults);
  }

  const addonSheet = ss.getSheetByName("Addons");
  if (addonSheet.getLastRow() === 1) {
    const defaultAddons = [
      ["ADN-1", "Pico", 50],
      ["ADN-2", "Fall", 100],
      ["ADN-3", "Fall & Pico Combo", 140],
      ["ADN-4", "Cotton Lining", 70],
      ["ADN-5", "Crepe / Silk Lining", 120],
      ["ADN-6", "Padded Cups", 150],
      ["ADN-7", "Gold Piping", 80],
      ["ADN-8", "Tassels / Latkans", 150],
      ["ADN-9", "Dori Back", 50],
      ["ADN-10", "Concealed Side Zip", 70]
    ];
    addonSheet.getRange(2, 1, defaultAddons.length, 3).setValues(defaultAddons);
  }

  let folderId = getSetting(ss, "PHOTO_FOLDER_ID");
  if (!folderId) {
    const folders = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(PHOTO_FOLDER_NAME);
    folderId = folder.getId();
    setSetting(ss, "PHOTO_FOLDER_ID", folderId);
  }

  invalidateCache();
  Logger.log("Kalanjali v3 Database & Drive ready! Folder ID: " + folderId);
}

function invalidateCache() {
  try { CacheService.getScriptCache().remove(CACHE_KEY_ALL); } catch (e) {}
}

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
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === key) { sh.getRange(i + 1, 2).setValue(value); return; }
  }
  sh.appendRow([key, value]);
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function computePayStatus(total, paid) {
  const t = Number(total || 0), p = Number(paid || 0);
  if (t <= 0 || p >= t) return "Paid";
  if (p > 0) return "Partial";
  return "Unpaid";
}

function normAccess(roleStr, accessStr) {
  if (accessStr) return String(accessStr).toLowerCase();
  const r = String(roleStr || "").toLowerCase();
  if (r.indexOf("owner") > -1 || r.indexOf("admin") > -1) return "owner";
  if (r.indexOf("front") > -1 || r.indexOf("desk") > -1) return "front_desk";
  return "employee";
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action === "track" && params.order) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const code = String(params.order).trim().toUpperCase();
    const orders = readTable(ss, "Orders");
    const found = orders.find(function(o) { return String(o.id).toUpperCase() === code; });
    if (!found) return jsonResponse({ ok: false, error: "Order not found" });

    const total = Number(found.total_amount || 0);
    const paid = Number(found.advance_paid || 0);
    const bal = Math.max(0, total - paid);
    return jsonResponse({
      ok: true,
      order: {
        id: found.id,
        customer_name: found.customer_name,
        garment_type: found.garment_type,
        garment_title: found.garment_title,
        items: safeParse(found.items_json, []),
        stage: found.stage,
        delivery_date: formatDateCell(found.delivery_date),
        due_time: found.due_time || "",
        total_amount: total,
        advance_paid: paid,
        balance_due: bal,
        payment_status: computePayStatus(total, paid)
      }
    });
  }
  return jsonResponse({ ok: true, app: "Kalanjali Fashion Designer Management API v3", status: "Online" });
}

function buildAllPayload(ss) {
  const cache = CacheService.getScriptCache();
  const cached = cache.get(CACHE_KEY_ALL);
  if (cached) { try { return JSON.parse(cached); } catch (e) {} }

  const customers = readTable(ss, "Customers").reverse();
  const measurements = readTable(ss, "Measurements").map(function(m) {
    return { id: m.id, customer_id: m.customer_id, garment_type: m.garment_type, specs: safeParse(m.specs_json, {}), fit_notes: m.fit_notes, recorded_at: formatDateCell(m.recorded_at) };
  }).reverse();

  const orders = readTable(ss, "Orders").map(function(o) {
    const total = Number(o.total_amount || 0);
    const paid = Number(o.advance_paid || 0);
    const bal = Math.max(0, total - paid);
    return {
      id: o.id, customer_id: o.customer_id, customer_name: o.customer_name,
      customer_phone: String(o.customer_phone || ""), customer_address: o.customer_address || "",
      garment_type: o.garment_type, garment_title: o.garment_title,
      items: safeParse(o.items_json, []), measurements: safeParse(o.measurements_json, {}),
      fitting_notes: o.fitting_notes || "", photos: safeParse(o.photos_json, []),
      cutting_master: o.cutting_master || "", stitching_master: o.stitching_master || o.assigned_tailor || "",
      cutting_wage_total: Number(o.cutting_wage_total || 0), stitching_wage_total: Number(o.stitching_wage_total || 0),
      stage: o.stage || "Placed", order_date: formatDateCell(o.order_date),
      delivery_schedule: o.delivery_schedule || "Custom Date", delivery_date: formatDateCell(o.delivery_date),
      due_time: o.due_time || "", delivery_charge: Number(o.delivery_charge || 0),
      discount_type: o.discount_type || "Fixed", discount_value: Number(o.discount_value || 0),
      subtotal_products: Number(o.subtotal_products || 0), subtotal_addons: Number(o.subtotal_addons || 0),
      total_amount: total, advance_paid: paid, balance_due: bal, payment_status: computePayStatus(total, paid),
      created_at: formatDateCell(o.created_at)
    };
  }).reverse();

  const alterations = readTable(ss, "Alterations").map(function(a) {
    return { id: a.id, order_id: a.order_id, trial_date: formatDateCell(a.trial_date), notes: a.notes, resolved: String(a.resolved) === "true" || a.resolved === true };
  }).reverse();

  const payments = readTable(ss, "Payments").map(function(p) {
    return { id: p.id, order_id: p.order_id, amount: Number(p.amount || 0), method: p.method, note: p.note || "", paid_at: formatDateCell(p.paid_at) };
  }).reverse();

  const expenses = readTable(ss, "Expenses").map(function(ex) {
    return { id: ex.id, date: formatDateCell(ex.date), category: ex.category, description: ex.description, amount: Number(ex.amount || 0) };
  }).reverse();

  const categories = readTable(ss, "Categories").map(function(c) { return String(c.name); }).filter(Boolean);
  const products = readTable(ss, "Products").map(function(p) {
    return { id: p.id, category: p.category, name: p.name, rate: Number(p.rate || 0), cutting_wage: Number(p.cutting_wage || 0), stitching_wage: Number(p.stitching_wage || 0) };
  });
  const addons = readTable(ss, "Addons").map(function(a) {
    return { id: a.id, name: a.name, rate: Number(a.rate || 0) };
  });

  const payload = { customers, measurements, orders, alterations, payments, expenses, categories, products, addons };
  try { const str = JSON.stringify(payload); if (str.length < 95000) cache.put(CACHE_KEY_ALL, str, 120); } catch (e) {}
  return payload;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(12000);
    const req = JSON.parse(e.postData.contents);
    const action = req.action;
    const payload = req.payload || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    const staffList = readTable(ss, "Staff").map(function(s) {
      s.access_level = normAccess(s.role, s.access_level);
      return s;
    });

    if (action === "login") {
      const found = staffList.find(function(s) { return String(s.pin).trim() === String(payload.pin).trim(); });
      if (!found) return jsonResponse({ ok: false, error: "Invalid Staff PIN" });
      return jsonResponse({ ok: true, user: found });
    }

    const caller = staffList.find(function(s) { return String(s.pin).trim() === String(req.pin).trim(); });
    if (!caller) return jsonResponse({ ok: false, error: "Unauthorized PIN" });

    if (action === "getAllData") {
      const all = buildAllPayload(ss);
      const isEmp = caller.access_level === "employee";
      const safeStaff = staffList.map(function(s) {
        return caller.access_level === "owner" ? s : { id: s.id, name: s.name, role: s.role, access_level: s.access_level, phone: s.phone };
      });
      return jsonResponse({
        ok: true,
        data: {
          customers: all.customers,
          measurements: all.measurements,
          orders: isEmp
            ? all.orders.map(function(o) { return Object.assign({}, o, { total_amount: 0, advance_paid: 0, balance_due: 0, cutting_wage_total: 0, stitching_wage_total: 0 }); })
            : all.orders,
          alterations: all.alterations,
          payments: isEmp ? [] : all.payments,
          expenses: caller.access_level === "owner" ? all.expenses : [],
          categories: all.categories,
          products: all.products,
          addons: all.addons,
          staff: safeStaff
        }
      });
    }

    if (action === "uploadPhoto") {
      const folderId = getSetting(ss, "PHOTO_FOLDER_ID");
      const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.createFolder(PHOTO_FOLDER_NAME);
      const blob = Utilities.newBlob(Utilities.base64Decode(payload.base64), payload.mimeType || "image/jpeg", payload.fileName || ("photo_" + Date.now() + ".jpg"));
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return jsonResponse({ ok: true, url: "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000" });
    }

    if (action === "createOrder") {
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      const cleanPhone = String(payload.customer_phone || "").replace(/\D/g, "").slice(-10);

      const custSheet = ss.getSheetByName("Customers");
      const cHeaders = custSheet.getRange(1, 1, 1, custSheet.getLastColumn()).getValues()[0];
      const customers = readTable(ss, "Customers");
      let cust = customers.find(function(c) { return String(c.phone).replace(/\D/g, "").slice(-10) === cleanPhone; });
      if (!cust) {
        const custId = payload.customer_id || ("K-" + (1001 + customers.length));
        cust = { id: custId, name: payload.customer_name, phone: cleanPhone, address: payload.customer_address || "", style_notes: payload.customer_style_notes || "", created_at: today };
        appendByHeaders(custSheet, cHeaders, cust);
      }

      const ordSheet = ss.getSheetByName("Orders");
      const oHeaders = ordSheet.getRange(1, 1, 1, ordSheet.getLastColumn()).getValues()[0];
      const total = Number(payload.total_amount || 0);
      const advance = Number(payload.advance_paid || 0);
      const bal = Math.max(0, total - advance);

      const orderRowObj = {
        id: payload.id || ("KAL-" + (1001 + ordSheet.getLastRow())),
        customer_id: cust.id, customer_name: payload.customer_name, customer_phone: cleanPhone,
        customer_address: payload.customer_address || "", garment_type: payload.garment_type || "Blouse",
        garment_title: payload.garment_title || payload.garment_type, items_json: JSON.stringify(payload.items || []),
        measurements_json: JSON.stringify(payload.measurements || {}), fitting_notes: payload.fitting_notes || "",
        photos_json: JSON.stringify(payload.photos || []), cutting_master: "", stitching_master: "",
        cutting_wage_total: Number(payload.cutting_wage_total || 0), stitching_wage_total: Number(payload.stitching_wage_total || 0),
        stage: "Placed", order_date: payload.order_date || today, delivery_schedule: payload.delivery_schedule || "Custom Date",
        delivery_date: payload.delivery_date || today, due_time: payload.due_time || "",
        delivery_charge: Number(payload.delivery_charge || 0), discount_type: payload.discount_type || "Fixed",
        discount_value: Number(payload.discount_value || 0), subtotal_products: Number(payload.subtotal_products || 0),
        subtotal_addons: Number(payload.subtotal_addons || 0), total_amount: total,
        advance_paid: advance, balance_due: bal, payment_status: computePayStatus(total, advance), created_at: today
      };
      appendByHeaders(ordSheet, oHeaders, orderRowObj);

      if (payload.measurements && Object.keys(payload.measurements).length) {
        ss.getSheetByName("Measurements").appendRow(["M-" + Date.now(), cust.id, orderRowObj.garment_type, JSON.stringify(payload.measurements), payload.fitting_notes || "", today]);
      }
      if (advance > 0) {
        const paySheet = ss.getSheetByName("Payments");
        const pHeaders = paySheet.getRange(1, 1, 1, paySheet.getLastColumn()).getValues()[0];
        appendByHeaders(paySheet, pHeaders, { id: "PAY-" + Date.now(), order_id: orderRowObj.id, amount: advance, method: payload.payment_method || "UPI", note: "Advance", paid_at: today });
      }
      invalidateCache();
      return jsonResponse({ ok: true, order: orderRowObj });
    }

    if (action === "updateOrder") {
      const ordSheet = ss.getSheetByName("Orders");
      const rows = ordSheet.getDataRange().getValues();
      const headers = rows[0];
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");

      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.id)) {
          const oldMeas = String(rows[i][headers.indexOf("measurements_json")]);
          const newMeas = JSON.stringify(payload.measurements || {});
          const customerId = rows[i][headers.indexOf("customer_id")];

          const patch = {
            customer_name: payload.customer_name,
            customer_phone: String(payload.customer_phone || "").replace(/\D/g, "").slice(-10),
            customer_address: payload.customer_address || "",
            garment_title: payload.garment_title,
            measurements_json: newMeas,
            fitting_notes: payload.fitting_notes || "",
            photos_json: JSON.stringify(payload.photos || []),
            delivery_date: payload.delivery_date,
            due_time: payload.due_time || ""
          };
          const updatedRow = rows[i].slice();
          Object.keys(patch).forEach(function(col) {
            const idx = headers.indexOf(col);
            if (idx > -1 && patch[col] !== undefined) updatedRow[idx] = patch[col];
          });
          ordSheet.getRange(i + 1, 1, 1, headers.length).setValues([updatedRow]);

          const custSheet = ss.getSheetByName("Customers");
          const cRows = custSheet.getDataRange().getValues();
          const cHeaders = cRows[0];
          for (let c = 1; c < cRows.length; c++) {
            if (String(cRows[c][0]) === String(customerId)) {
              const crow = cRows[c].slice();
              const setC = function(k, v) { const ci = cHeaders.indexOf(k); if (ci > -1 && v !== undefined) crow[ci] = v; };
              setC("name", payload.customer_name); setC("phone", patch.customer_phone);
              setC("address", payload.customer_address); setC("style_notes", payload.customer_style_notes);
              custSheet.getRange(c + 1, 1, 1, cHeaders.length).setValues([crow]);
              break;
            }
          }

          if (oldMeas !== newMeas) {
            ss.getSheetByName("Measurements").appendRow(["M-" + Date.now(), customerId, rows[i][headers.indexOf("garment_type")], newMeas, payload.fitting_notes || "Edited", today]);
          }
          invalidateCache();
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Order not found" });
    }

    if (action === "updateStage") {
      const ordSheet = ss.getSheetByName("Orders");
      const rows = ordSheet.getDataRange().getValues();
      const h = rows[0];
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          const r = rows[i].slice();
          if (payload.stage && h.indexOf("stage") > -1) r[h.indexOf("stage")] = payload.stage;
          if (payload.cutting_master !== undefined && h.indexOf("cutting_master") > -1) r[h.indexOf("cutting_master")] = payload.cutting_master;
          if (payload.stitching_master !== undefined && h.indexOf("stitching_master") > -1) r[h.indexOf("stitching_master")] = payload.stitching_master;
          ordSheet.getRange(i + 1, 1, 1, h.length).setValues([r]);
          invalidateCache();
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Order not found" });
    }

    if (action === "deliverAndPay") {
      if (caller.access_level === "employee") return jsonResponse({ ok: false, error: "Not permitted" });
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      const amt = Number(payload.amount || 0);
      if (amt > 0) {
        const paySheet = ss.getSheetByName("Payments");
        const pHeaders = paySheet.getRange(1, 1, 1, paySheet.getLastColumn()).getValues()[0];
        appendByHeaders(paySheet, pHeaders, { id: "PAY-" + Date.now(), order_id: payload.order_id, amount: amt, method: payload.method || "UPI", note: payload.note || "Settlement", paid_at: today });
      }
      const ordSheet = ss.getSheetByName("Orders");
      const rows = ordSheet.getDataRange().getValues();
      const h = rows[0];
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          const r = rows[i].slice();
          if (payload.stage && h.indexOf("stage") > -1) r[h.indexOf("stage")] = payload.stage;
          const total = Number(r[h.indexOf("total_amount")] || 0);
          const newPaid = Number(r[h.indexOf("advance_paid")] || 0) + amt;
          const newBal = Math.max(0, total - newPaid);
          r[h.indexOf("advance_paid")] = newPaid;
          r[h.indexOf("balance_due")] = newBal;
          if (h.indexOf("payment_status") > -1) r[h.indexOf("payment_status")] = computePayStatus(total, newPaid);
          ordSheet.getRange(i + 1, 1, 1, h.length).setValues([r]);
          invalidateCache();
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Order not found" });
    }

    if (action === "addAlteration") {
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      ss.getSheetByName("Alterations").appendRow([payload.id || ("ALT-" + Date.now()), payload.order_id, today, payload.notes, false]);
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    if (action === "toggleAlteration") {
      const sh = ss.getSheetByName("Alterations");
      const rows = sh.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.id)) { sh.getRange(i + 1, 5).setValue(Boolean(payload.resolved)); invalidateCache(); return jsonResponse({ ok: true }); }
      }
      return jsonResponse({ ok: false, error: "Not found" });
    }

    if (action === "saveCategory") {
      const sh = ss.getSheetByName("Categories");
      const existing = readTable(ss, "Categories").map(function(c) { return String(c.name); });
      if (payload.name && existing.indexOf(payload.name) === -1) sh.appendRow([payload.name]);
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    // Upsert Product (Edit existing row OR add new row!)
    if (action === "saveProduct") {
      const catSh = ss.getSheetByName("Categories");
      const existingCats = readTable(ss, "Categories").map(function(c) { return String(c.name); });
      if (payload.category && existingCats.indexOf(payload.category) === -1) catSh.appendRow([payload.category]);
      upsertRowById(ss.getSheetByName("Products"), {
        id: payload.id || ("PRD-" + Date.now()),
        category: payload.category, name: payload.name,
        rate: Number(payload.rate || 0),
        cutting_wage: Number(payload.cutting_wage || 0),
        stitching_wage: Number(payload.stitching_wage || 0)
      });
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    if (action === "deleteProduct") {
      deleteRowById(ss.getSheetByName("Products"), payload.id);
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    // Upsert Add-on (Edit existing row OR add new row!)
    if (action === "saveAddon") {
      upsertRowById(ss.getSheetByName("Addons"), {
        id: payload.id || ("ADN-" + Date.now()),
        name: payload.name, rate: Number(payload.rate || 0)
      });
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    if (action === "deleteAddon") {
      deleteRowById(ss.getSheetByName("Addons"), payload.id);
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    if (action === "saveStaff") {
      if (caller.access_level !== "owner") return jsonResponse({ ok: false, error: "Owner access required" });
      upsertRowById(ss.getSheetByName("Staff"), {
        id: payload.id || ("STF-" + Date.now()),
        name: payload.name, role: payload.role,
        access_level: normAccess(payload.role, payload.access_level),
        pin: String(payload.pin), phone: payload.phone || ""
      });
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    if (action === "deleteStaff") {
      if (caller.access_level !== "owner") return jsonResponse({ ok: false, error: "Owner access required" });
      deleteRowById(ss.getSheetByName("Staff"), payload.id);
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    if (action === "addExpense") {
      if (caller.access_level !== "owner") return jsonResponse({ ok: false, error: "Owner access required" });
      ss.getSheetByName("Expenses").appendRow([payload.id || ("EXP-" + Date.now()), payload.date, payload.category, payload.description, Number(payload.amount || 0)]);
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    if (action === "deleteExpense") {
      if (caller.access_level !== "owner") return jsonResponse({ ok: false, error: "Owner access required" });
      deleteRowById(ss.getSheetByName("Expenses"), payload.id);
      invalidateCache();
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

function upsertRowById(sheet, obj) {
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const rowVals = headers.map(function(h) { return obj[h] !== undefined ? obj[h] : ""; });
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(obj.id)) {
      sheet.getRange(i + 1, 1, 1, headers.length).setValues([rowVals]);
      return;
    }
  }
  sheet.appendRow(rowVals);
}

function appendByHeaders(sheet, headers, obj) {
  sheet.appendRow(headers.map(function(h) { return obj[h] !== undefined ? obj[h] : ""; }));
}

function deleteRowById(sheet, id) {
  if (!sheet) return;
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(id)) { sheet.deleteRow(i + 1); return; }
  }
}

function readTable(ss, name) {
  const sh = ss.getSheetByName(name);
  if (!sh) return [];
  const data = sh.getDataRange().getValues();
  if (data.length < 2) return [];
  const headers = data[0];
  const out = [];
  for (let i = 1; i < data.length; i++) {
    const obj = {};
    for (let j = 0; j < headers.length; j++) obj[headers[j]] = data[i][j];
    out.push(obj);
  }
  return out;
}

function safeParse(str, fallback) {
  try { return str ? JSON.parse(str) : fallback; } catch (e) { return fallback; }
}

function formatDateCell(val) {
  if (!val) return "";
  if (val instanceof Date) return Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd");
  return String(val);
}
