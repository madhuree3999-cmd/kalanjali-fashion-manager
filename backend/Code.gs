// =========================================================================
// KALANJALI FASHION DESIGNER MANAGEMENT APP — GOOGLE APPS SCRIPT BACKEND
// =========================================================================
// STEP 1: Create a blank Google Sheet named "Kalanjali_DB"
// STEP 2: Open Extensions -> Apps Script, delete existing code, paste this file
// STEP 3: Select "setupDatabase" in the top toolbar and click Run (Approve permissions)
// STEP 4: Click Deploy -> New deployment -> Web app
//         Execute as: Me | Who has access: Anyone -> Deploy -> Copy Web App URL!

const PHOTO_FOLDER_NAME = "Kalanjali_Photos";

const SHEET_SCHEMAS = {
  Staff: ["id", "name", "role", "pin", "phone"],
  Customers: ["id", "name", "phone", "style_notes", "created_at"],
  Measurements: ["id", "customer_id", "garment_type", "specs_json", "fit_notes", "recorded_at"],
  Orders: [
    "id", "customer_id", "customer_name", "customer_phone", "garment_type",
    "garment_title", "measurements_json", "fall_pico", "style_tags_json",
    "fitting_notes", "photos_json", "assigned_tailor", "stage",
    "delivery_date", "total_amount", "advance_paid", "balance_due",
    "wage_rate", "created_at"
  ],
  Alterations: ["id", "order_id", "trial_date", "notes", "resolved"],
  Payments: ["id", "order_id", "amount", "method", "paid_at"],
  Settings: ["key", "value"]
};

// RUN THIS FUNCTION ONCE FROM THE APPS SCRIPT EDITOR TO AUTO-CREATE ALL TABS & DRIVE FOLDER
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  Object.keys(SHEET_SCHEMAS).forEach(function(name) {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
    }
    if (sh.getLastRow() === 0) {
      const headers = SHEET_SCHEMAS[name];
      sh.appendRow(headers);
      const range = sh.getRange(1, 1, 1, headers.length);
      range.setBackground("#0E3B2C").setFontColor("#FFFFFF").setFontWeight("bold");
      sh.setFrozenRows(1);
    }
  });

  // Seed default Staff PINs if Staff sheet only has header
  const staffSheet = ss.getSheetByName("Staff");
  if (staffSheet.getLastRow() === 1) {
    staffSheet.appendRow(["STF-1", "Admin / Owner", "owner", "1234", ""]);
    staffSheet.appendRow(["STF-2", "Front Desk", "front_desk", "2222", ""]);
    staffSheet.appendRow(["STF-3", "Master Ramesh", "tailor", "3333", ""]);
    staffSheet.appendRow(["STF-4", "Master Suresh", "tailor", "4444", ""]);
  }

  // Create or find Kalanjali_Photos folder in Google Drive
  let folderId = getSetting(ss, "PHOTO_FOLDER_ID");
  if (!folderId) {
    const folders = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(PHOTO_FOLDER_NAME);
    folderId = folder.getId();
    setSetting(ss, "PHOTO_FOLDER_ID", folderId);
  }

  Logger.log("Kalanjali Database & Drive Folder ready! Photo Folder ID: " + folderId);
}

function getSetting(ss, key) {
  const sh = ss.getSheetByName("Settings");
  if (!sh) return "";
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === key) return String(data[i][1]);
  }
  return "";
}

function setSetting(ss, key, value) {
  const sh = ss.getSheetByName("Settings");
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === key) {
      sh.getRange(i + 1, 2).setValue(value);
      return;
    }
  }
  sh.appendRow([key, value]);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({
    ok: true,
    app: "Kalanjali Fashion Designer Management API",
    status: "Connected to Google Sheets & Drive"
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const req = JSON.parse(e.postData.contents);
    const action = req.action;
    const payload = req.payload || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === "login") {
      const staff = readTable(ss, "Staff");
      const found = staff.find(function(s) { return String(s.pin).trim() === String(payload.pin).trim(); });
      if (!found) return jsonResponse({ ok: false, error: "Invalid Staff PIN" });
      return jsonResponse({ ok: true, user: found });
    }

    // Verify PIN for all protected actions
    const staffList = readTable(ss, "Staff");
    const caller = staffList.find(function(s) { return String(s.pin).trim() === String(req.pin).trim(); });
    if (!caller) return jsonResponse({ ok: false, error: "Unauthorized PIN" });

    if (action === "getAllData") {
      const customers = readTable(ss, "Customers").reverse();
      const measurements = readTable(ss, "Measurements").map(function(m) {
        return {
          id: m.id,
          customer_id: m.customer_id,
          garment_type: m.garment_type,
          specs: safeParse(m.specs_json, {}),
          fit_notes: m.fit_notes,
          recorded_at: formatDateCell(m.recorded_at)
        };
      }).reverse();

      const orders = readTable(ss, "Orders").map(function(o) {
        const isTailor = caller.role === "tailor";
        return {
          id: o.id,
          customer_id: o.customer_id,
          customer_name: o.customer_name,
          customer_phone: String(o.customer_phone),
          garment_type: o.garment_type,
          garment_title: o.garment_title,
          measurements: safeParse(o.measurements_json, {}),
          fall_pico: String(o.fall_pico) === "true" || o.fall_pico === true,
          style_tags: safeParse(o.style_tags_json, []),
          fitting_notes: o.fitting_notes,
          photos: safeParse(o.photos_json, []),
          assigned_tailor: o.assigned_tailor,
          stage: o.stage,
          delivery_date: formatDateCell(o.delivery_date),
          total_amount: isTailor ? 0 : Number(o.total_amount || 0),
          advance_paid: isTailor ? 0 : Number(o.advance_paid || 0),
          balance_due: isTailor ? 0 : Number(o.balance_due || 0),
          wage_rate: caller.role === "owner" ? Number(o.wage_rate || 0) : 0,
          created_at: formatDateCell(o.created_at)
        };
      }).reverse();

      const alterations = readTable(ss, "Alterations").map(function(a) {
        return {
          id: a.id,
          order_id: a.order_id,
          trial_date: formatDateCell(a.trial_date),
          notes: a.notes,
          resolved: String(a.resolved) === "true" || a.resolved === true
        };
      }).reverse();

      const payments = caller.role === "tailor" ? [] : readTable(ss, "Payments").map(function(p) {
        return {
          id: p.id,
          order_id: p.order_id,
          amount: Number(p.amount || 0),
          method: p.method,
          paid_at: formatDateCell(p.paid_at)
        };
      }).reverse();

      const safeStaff = staffList.map(function(s) {
        return { id: s.id, name: s.name, role: s.role, phone: s.phone };
      });

      return jsonResponse({
        ok: true,
        data: { customers, measurements, orders, alterations, payments, staff: safeStaff }
      });
    }

    if (action === "uploadPhoto") {
      const folderId = getSetting(ss, "PHOTO_FOLDER_ID");
      const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.createFolder(PHOTO_FOLDER_NAME);
      const bytes = Utilities.base64Decode(payload.base64);
      const blob = Utilities.newBlob(bytes, payload.mimeType || "image/jpeg", payload.fileName || ("photo_" + Date.now() + ".jpg"));
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      const previewUrl = "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000";
      return jsonResponse({ ok: true, url: previewUrl, fileId: file.getId() });
    }

    if (action === "createOrder") {
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      const cleanPhone = String(payload.customer_phone || "").replace(/\D/g, "").slice(-10);

      // Find or create customer
      const custSheet = ss.getSheetByName("Customers");
      const customers = readTable(ss, "Customers");
      let cust = customers.find(function(c) { return String(c.phone).replace(/\D/g, "").slice(-10) === cleanPhone; });
      if (!cust) {
        const custId = "K-" + (1001 + customers.length);
        cust = { id: custId, name: payload.customer_name, phone: cleanPhone, style_notes: payload.customer_style_notes || "", created_at: today };
        custSheet.appendRow([cust.id, cust.name, cust.phone, cust.style_notes, cust.created_at]);
      }

      // Generate Order Code
      const ordSheet = ss.getSheetByName("Orders");
      const orders = readTable(ss, "Orders");
      const orderId = "KAL-" + (1001 + orders.length);
      const total = Number(payload.total_amount || 0);
      const advance = Number(payload.advance_paid || 0);
      const balance = Math.max(0, total - advance);

      ordSheet.appendRow([
        orderId, cust.id, payload.customer_name, cleanPhone,
        payload.garment_type, payload.garment_title || payload.garment_type,
        JSON.stringify(payload.measurements || {}),
        Boolean(payload.fall_pico),
        JSON.stringify(payload.style_tags || []),
        payload.fitting_notes || "",
        JSON.stringify(payload.photos || []),
        payload.assigned_tailor || "Unassigned",
        "Placed",
        payload.delivery_date || today,
        total, advance, balance, Number(payload.wage_rate || 0), today
      ]);

      // Save Measurement snapshot
      ss.getSheetByName("Measurements").appendRow([
        "M-" + Date.now(), cust.id, payload.garment_type,
        JSON.stringify(payload.measurements || {}), payload.fitting_notes || "", today
      ]);

      // Save Advance Payment if > 0
      if (advance > 0) {
        ss.getSheetByName("Payments").appendRow([
          "PAY-" + Date.now(), orderId, advance, payload.payment_method || "UPI", today
        ]);
      }

      return jsonResponse({
        ok: true,
        order: {
          id: orderId, customer_id: cust.id, customer_name: payload.customer_name,
          customer_phone: cleanPhone, garment_title: payload.garment_title || payload.garment_type,
          delivery_date: payload.delivery_date || today, total_amount: total,
          advance_paid: advance, balance_due: balance
        }
      });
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

          const updates = {
            customer_name: payload.customer_name,
            customer_phone: String(payload.customer_phone || "").replace(/\D/g, "").slice(-10),
            garment_title: payload.garment_title,
            measurements_json: newMeas,
            fall_pico: Boolean(payload.fall_pico),
            fitting_notes: payload.fitting_notes || "",
            photos_json: JSON.stringify(payload.photos || []),
            assigned_tailor: payload.assigned_tailor,
            delivery_date: payload.delivery_date
          };

          Object.keys(updates).forEach(function(col) {
            const cIdx = headers.indexOf(col);
            if (cIdx > -1 && updates[col] !== undefined) {
              ordSheet.getRange(i + 1, cIdx + 1).setValue(updates[col]);
            }
          });

          // Update customer profile row
          const custSheet = ss.getSheetByName("Customers");
          const cRows = custSheet.getDataRange().getValues();
          for (let c = 1; c < cRows.length; c++) {
            if (String(cRows[c][0]) === String(customerId)) {
              if (payload.customer_name) custSheet.getRange(c + 1, 2).setValue(payload.customer_name);
              if (payload.customer_phone) custSheet.getRange(c + 1, 3).setValue(updates.customer_phone);
              if (payload.customer_style_notes !== undefined) custSheet.getRange(c + 1, 4).setValue(payload.customer_style_notes);
              break;
            }
          }

          // Append measurement history if modified
          if (oldMeas !== newMeas) {
            ss.getSheetByName("Measurements").appendRow([
              "M-" + Date.now(), customerId, rows[i][headers.indexOf("garment_type")],
              newMeas, payload.fitting_notes || "Updated in order editor", today
            ]);
          }
          return jsonResponse({ ok: true, order: payload });
        }
      }
      return jsonResponse({ ok: false, error: "Order not found" });
    }

    if (action === "updateStage") {
      const ordSheet = ss.getSheetByName("Orders");
      const rows = ordSheet.getDataRange().getValues();
      const stageCol = rows[0].indexOf("stage") + 1;
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          ordSheet.getRange(i + 1, stageCol).setValue(payload.stage);
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Order not found" });
    }

    if (action === "addAlteration") {
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      const id = "ALT-" + Date.now();
      ss.getSheetByName("Alterations").appendRow([id, payload.order_id, today, payload.notes, false]);
      return jsonResponse({ ok: true, alteration: { id, order_id: payload.order_id, trial_date: today, notes: payload.notes, resolved: false } });
    }

    if (action === "toggleAlteration") {
      const sh = ss.getSheetByName("Alterations");
      const rows = sh.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.id)) {
          sh.getRange(i + 1, 5).setValue(Boolean(payload.resolved));
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Alteration not found" });
    }

    if (action === "recordPayment") {
      if (caller.role === "tailor") return jsonResponse({ ok: false, error: "Not permitted" });
      const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      const amt = Number(payload.amount || 0);
      ss.getSheetByName("Payments").appendRow(["PAY-" + Date.now(), payload.order_id, amt, payload.method || "UPI", today]);

      const ordSheet = ss.getSheetByName("Orders");
      const rows = ordSheet.getDataRange().getValues();
      const h = rows[0];
      const totCol = h.indexOf("total_amount");
      const advCol = h.indexOf("advance_paid");
      const balCol = h.indexOf("balance_due");

      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === String(payload.order_id)) {
          const newPaid = Number(rows[i][advCol] || 0) + amt;
          const newBal = Math.max(0, Number(rows[i][totCol] || 0) - newPaid);
          ordSheet.getRange(i + 1, advCol + 1).setValue(newPaid);
          ordSheet.getRange(i + 1, balCol + 1).setValue(newBal);
          return jsonResponse({ ok: true, advance_paid: newPaid, balance_due: newBal });
        }
      }
      return jsonResponse({ ok: false, error: "Order not found" });
    }

    if (action === "addStaff") {
      if (caller.role !== "owner") return jsonResponse({ ok: false, error: "Owner access required" });
      const id = "STF-" + Date.now();
      ss.getSheetByName("Staff").appendRow([id, payload.name, payload.role || "tailor", String(payload.pin), payload.phone || ""]);
      return jsonResponse({ ok: true, staff: { id, name: payload.name, role: payload.role } });
    }

    return jsonResponse({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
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
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = data[i][j];
    }
    out.push(obj);
  }
  return out;
}

function safeParse(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch (e) {
    return fallback;
  }
}

function formatDateCell(val) {
  if (!val) return "";
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(val);
}
