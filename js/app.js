// ============================================================
// KALANJALI FASHION DESIGNER — MAIN APPLICATION CONTROLLER v6
// - Only Hourly Masters see Check-In / Check-Out (100% Non-Blocking Review Slots!)
// - 3 Employee Pay Structures: Hourly, Piece-Rate, Monthly Salary (Pro-Rata Tick-Box Attendance!)
// - Custom Per-Product Production Boards (Auto-Skips Unselected Stages!)
// - Photo-Verified Ready Approval + Dynamic Customer Tracking + Monthly Finances
// ============================================================

(function() {
  const CFG = window.KALANJALI_CONFIG;
  const API = window.KalanjaliAPI;

  function todayStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().split("T")[0];
  }

  function currentMonthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  function formatMonthLabel(ym) {
    if (!ym || !ym.includes("-")) return ym || "-";
    const [y, m] = ym.split("-");
    return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  }

  function makeEmptyWorkshopMeta(receiverName = "") {
    return {
      ord_rece_by: receiverName || "",
      saree_in_take: false, saree_colour: "",
      masur_blouse: false, masur_colour: "",
      piping_self: false, other: "",
      front_open: false, back_open: false, side_zip: false, cup_size: false, dori: false, model: "",
      short: false, elbow: false, middle: false, three_four: false, full: false,
      frills_34: false, small_puff: false, bahubali_puff: false, whatsapp: false, photo: false,
      front_neck_note: "", back_neck_note: "", hands_note: ""
    };
  }

  function makeFreshDraft(receiverName = "") {
    return {
      customer: null, phone: "", name: "", address: "", style_notes: "",
      schedule: "custom", order_date: todayStr(0), delivery_date: todayStr(5), due_time: "", delivery_charge: 0,
      category: "Blouse", product_name: "4 Dot Blouse", qty: 1, rate: 600, fabric_color: "#8B1E24",
      selected_addons: [], item_notes: "", addons_minimized: false, ws_opts_open: false, cart_items: [],
      measurements: {}, workshop_meta: makeEmptyWorkshopMeta(receiverName),
      fitting_notes: "", photos: [],
      discount_type: "Fixed", discount_value: 0, advance_paid: 0, payment_method: "UPI"
    };
  }

  const state = {
    session: null,
    view: "dashboard",
    stageFilter: "All",
    payFilter: "All",
    searchQuery: "",
    editingOrderId: null,
    editTab: "edit",
    editPhotos: [],
    boardEmpFilter: "All",
    financeMonth: currentMonthKey(),
    selectedEmpId: null,
    empProfileMonth: currentMonthKey(),
    draft: makeFreshDraft(),
    data: {
      workflow_stages: JSON.parse(JSON.stringify(CFG.DEFAULT_WORKFLOW_STAGES)),
      customers: [], measurements: [], orders: [],
      alterations: [], payments: [], staff: [], expenses: [], attendance: [], worker_adjustments: [],
      categories: [...CFG.DEFAULT_CATEGORIES],
      products: JSON.parse(JSON.stringify(CFG.DEFAULT_PRODUCTS)),
      addons: JSON.parse(JSON.stringify(CFG.DEFAULT_ADDONS))
    },
    refreshTimer: null
  };

  const $ = (id) => document.getElementById(id);
  const esc = (str) => String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtMoney = (n) => `${CFG.CURRENCY}${Number(n || 0).toLocaleString("en-IN")}`;
  const isOwner = () => state.session && state.session.access_level === "owner";
  const isStaffDesk = () => state.session && ["owner", "front_desk"].includes(state.session.access_level);

  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 3400);
  }

  function getMasterStages() {
    return (state.data.workflow_stages && state.data.workflow_stages.length)
      ? state.data.workflow_stages
      : CFG.DEFAULT_WORKFLOW_STAGES;
  }

  function getOrderWorkflow(order) {
    return API.normalizeWorkflowStages(
      (order && Array.isArray(order.workflow_stages) && order.workflow_stages.length)
        ? order.workflow_stages
        : ["Placed", "Cutting", "Stitching", "Ready", "Delivered"],
      getMasterStages()
    );
  }

  function getNextStageForOrder(order) {
    const wf = getOrderWorkflow(order);
    const idx = wf.indexOf(order.stage);
    if (idx === -1) return wf[1] || "Ready";
    if (idx >= wf.length - 1) return null;
    return wf[idx + 1];
  }

  function stageBadgeClass(st) {
    if (["Placed", "Cutting", "Stitching", "Ready", "Delivered"].includes(st)) return "stage-" + st;
    return "stage-Custom";
  }

  function isDelayRisk(order) {
    if (!order.delivery_date || ["Ready", "Delivered"].includes(order.stage)) return false;
    const wf = getOrderWorkflow(order);
    const idx = wf.indexOf(order.stage);
    if (idx > 1) return false;
    const due = new Date(order.delivery_date + "T23:59:59");
    return (due - new Date()) / (1000 * 60 * 60) <= 48;
  }

  function getTrackingUrl(orderId) {
    const base = window.location.href.split("?")[0].split("#")[0];
    const dir = base.substring(0, base.lastIndexOf("/") + 1);
    let url = `${dir}track.html?order=${encodeURIComponent(orderId)}`;
    const activeApi = API.getApiUrl();
    if (activeApi && !CFG.APPS_SCRIPT_URL) url += `&api=${encodeURIComponent(activeApi)}`;
    return url;
  }

  function qrImgUrl(text) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(text)}`;
  }

  function buildWhatsAppLink(phone, message) {
    const digits = String(phone || "").replace(/\D/g, "").slice(-10);
    if (!digits) return "#";
    return `https://wa.me/${CFG.WHATSAPP_COUNTRY_CODE}${digits}?text=${encodeURIComponent(message)}`;
  }

  function orderBillMessage(order) {
    const trackLink = getTrackingUrl(order.id);
    const itemsList = (order.items && order.items.length)
      ? order.items.map((it, idx) => `${idx + 1}. ${it.product_name} ×${it.qty || 1} — ${fmtMoney(it.item_total)}`).join("\n")
      : `1. ${order.garment_title} — ${fmtMoney(order.total_amount)}`;
    return (
      `Namaste ${order.customer_name}!\nThank you for ordering at *${CFG.BOUTIQUE_NAME}*.\n\n` +
      `*Order ID:* ${order.id}\n*Items:*\n${itemsList}\n\n` +
      `*Delivery Date:* ${order.delivery_date}${order.due_time ? " (" + order.due_time + ")" : ""}\n` +
      `*Combined Total:* ${fmtMoney(order.total_amount)}\n*Paid:* ${fmtMoney(order.advance_paid)}\n` +
      `*Balance Due:* ${fmtMoney(order.balance_due)} (${order.payment_status || "Pending"})\n\n` +
      `Track your live order status here:\n${trackLink}`
    );
  }

  function orderReadyMessage(order) {
    const trackLink = getTrackingUrl(order.id);
    return (
      `Namaste ${order.customer_name}!\nYour order *${order.id}* (*${order.garment_title}*) at *${CFG.BOUTIQUE_NAME}* is *READY for Delivery / Pickup*!\n` +
      (Number(order.balance_due) > 0 ? `*Balance Due:* ${fmtMoney(order.balance_due)}\n` : `*Payment Status:* Fully Paid ✓\n`) +
      `\nLive Tracking Link:\n${trackLink}`
    );
  }

  async function copyTrackingLink(orderId) {
    const url = getTrackingUrl(orderId);
    try { await navigator.clipboard.writeText(url); showToast(`Tracking link copied for ${orderId}!`); }
    catch (e) { window.prompt("Copy Customer Tracking Link:", url); }
  }

  function updateLoginModeBadge() {
    const badge = $("login-mode-badge");
    if (badge) badge.textContent = API.isCloudMode() ? "🟢 Cloud Mode (Google Sheets)" : "🟡 Local Mode (Device Storage)";
  }

  function updateSyncPill(busy = false) {
    updateLoginModeBadge();
    const btn = $("sync-status-btn"), txt = $("sync-status-text");
    if (!btn || !txt) return;
    const queued = API.getQueuedCount();
    btn.classList.remove("local", "busy", "queued");
    if (busy) { btn.classList.add("busy"); txt.textContent = "Syncing..."; }
    else if (queued > 0) { btn.classList.add("queued"); txt.textContent = `Pending Sync (${queued})`; }
    else if (API.isCloudMode()) { txt.textContent = "Google Sheets & Drive Synced"; }
    else { btn.classList.add("local"); txt.textContent = "Local Mode • Connect Drive"; }
  }

  function anyModalOpen() { return Boolean(document.querySelector(".modal-backdrop.open")); }

  async function syncFromCloud(silent = false) {
    if (!state.session) return;
    if (silent && (["quick-order", "edit-order"].includes(state.view) || anyModalOpen())) {
      await API.flushRetryQueue(state.session);
      return;
    }
    try {
      const fresh = await API.fetchAllData(state.session);
      if (fresh) {
        state.data = fresh;
        const me = (fresh.staff || []).find((s) => s.id === state.session.id || s.name === state.session.name);
        if (me) {
          state.session = { ...me, pin: state.session.pin };
          sessionStorage.setItem("kalanjali_session", JSON.stringify(state.session));
        }
        render();
        if (!silent) showToast(API.isCloudMode() ? "Synced with Google Sheets" : "Local data refreshed");
      }
    } catch (err) {
      if (!silent) showToast("Sync error: " + err.message);
    }
  }

  function updateNavBadges() {
    const pendingReady = (state.data.orders || []).filter((o) => o.ready_approval === "pending").length;
    const pendingAtt = (state.data.attendance || []).filter((a) => a.status === "pending_review").length;
    const totalOwnerApprovals = (isStaffDesk() ? pendingReady : 0) + (isOwner() ? pendingAtt : 0);
    const setB = (id, count) => { const el = $(id); if (el) { el.textContent = count; el.style.display = count > 0 ? "inline-block" : "none"; } };
    setB("badge-dash-approvals", totalOwnerApprovals);
    setB("badge-board-ready", isStaffDesk() ? pendingReady : 0);
    setB("badge-emp-att", isOwner() ? pendingAtt : 0);
  }

  function applyRoleVisibility() {
    const level = state.session ? state.session.access_level : "employee";
    $("sidebar-user-name").textContent = state.session.name;
    $("sidebar-user-role").textContent = state.session.role || level;
    $("sidebar-quick-btn").style.display = level === "employee" ? "none" : "block";
    document.querySelectorAll(".nav-item[data-roles]").forEach((btn) => {
      btn.style.display = btn.getAttribute("data-roles").split(",").includes(level) ? "flex" : "none";
    });
  }

  function setView(viewName, extra = {}) {
    state.view = viewName;
    if (extra.editingOrderId !== undefined) state.editingOrderId = extra.editingOrderId;
    if (extra.selectedEmpId !== undefined) state.selectedEmpId = extra.selectedEmpId;
    document.querySelectorAll(".nav-item").forEach((el) => {
      const target = viewName === "employee-profile" ? "employees" : viewName;
      el.classList.toggle("active", el.getAttribute("data-view") === target);
    });
    $("sidebar").classList.remove("open");
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ============================================================
  // HOURLY MASTER CHECK-IN / CHECK-OUT BAR (ONLY FOR HOURLY MASTERS — 100% NON-BLOCKING!)
  // Tailors (piece-rate), Front Desk, Receptionists & Helpers (monthly) DO NOT see this!
  // ============================================================
  function renderHourlyMasterAttendanceBar() {
    const bar = $("emp-attendance-bar");
    if (!bar || !state.session || isOwner() || state.session.pay_type !== "hourly") {
      if (bar) bar.style.display = "none";
      return;
    }

    const today = todayStr(0);
    const myRecords = (state.data.attendance || []).filter((a) => a.employee_id === state.session.id || a.employee_name === state.session.name);
    // Find any active open shift (checked_in without check_out) — prefer today, or an open shift if still open
    const openShift = myRecords.find((a) => a.status === "checked_in" && !a.check_out);
    const todaySlots = myRecords.filter((a) => a.date === today);
    const pendingReviewCount = myRecords.filter((a) => a.status === "pending_review").length;
    const ownerPhone = CFG.BOUTIQUE_PHONE || ((state.data.staff || []).find((s) => s.access_level === "owner") || {}).phone || "";

    let statusHtml = "";
    let actionHtml = "";

    if (openShift) {
      statusHtml = `<span>🟢 <strong>Working Now — Checked In at ${esc(API.formatTime12(openShift.check_in))}</strong> (${esc(openShift.date)}) • You can Check Out anytime (no wait for Owner approval)</span>`;
      actionHtml = `<button type="button" id="btn-master-checkout" class="btn btn-primary btn-sm">🔴 Check Out & Send Slot for Review</button>`;
      if (ownerPhone) {
        actionHtml += ` <a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${buildWhatsAppLink(ownerPhone, `Namaste! ${state.session.name} (${state.session.role}) checked in at ${API.formatTime12(openShift.check_in)} on ${openShift.date}.`)}">💬 Msg Owner</a>`;
      }
    } else {
      const lastToday = todaySlots[0];
      if (lastToday && lastToday.check_out) {
        statusHtml = `<span>✅ <strong>Today's Shift Logged (${esc(API.formatTime12(lastToday.check_in))} – ${esc(API.formatTime12(lastToday.check_out))})</strong> • Net: <strong>${lastToday.net_hours} hrs</strong> (${lastToday.status === "completed" ? "Approved ✓" : "Sent for Owner Review"})</span>`;
        actionHtml = `<button type="button" id="btn-master-checkin" class="btn btn-outline btn-sm">🟢 Start Another Shift</button>`;
        if (ownerPhone && lastToday.status === "pending_review") {
          actionHtml += ` <a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${buildWhatsAppLink(ownerPhone, `Namaste! ${state.session.name} finished shift ${API.formatTime12(lastToday.check_in)} - ${API.formatTime12(lastToday.check_out)} (Net ${lastToday.net_hours} hrs) on ${lastToday.date}. Ready for your review in Kalanjali App.`)}">💬 Msg Owner</a>`;
        }
      } else {
        statusHtml = `<span>🕒 <strong>Daily Master Shift (${today})</strong> • Hourly Rate: <strong>${fmtMoney(state.session.hourly_rate)}/hr</strong> (${state.session.lunch_break_mins || 60}m lunch auto-deducted)</span>`;
        actionHtml = `<button type="button" id="btn-master-checkin" class="btn btn-success btn-sm">🟢 Check In Now</button>`;
      }
    }

    bar.style.display = "flex";
    bar.innerHTML = `
      <div class="emp-att-left">
        ${statusHtml}
        ${pendingReviewCount > 0 ? `<span class="badge badge-pending">${pendingReviewCount} slot(s) in Owner review queue</span>` : ""}
      </div>
      <div class="emp-att-right">
        ${actionHtml}
        <button type="button" id="btn-emp-my-history" class="btn btn-outline btn-xs">📅 My Hours & Report</button>
      </div>
    `;

    if ($("btn-master-checkin")) {
      $("btn-master-checkin").addEventListener("click", () => {
        const now = API.nowTimeHHMM();
        API.hourlyCheckInOptimistic(state.data, { employee: state.session, date: today, check_in: now }, state.session, (err) => showToast("Sync queued: " + err.message));
        render();
        showToast(`Checked In at ${API.formatTime12(now)}! You can Check Out freely anytime.`);
      });
    }
    if ($("btn-master-checkout")) {
      $("btn-master-checkout").addEventListener("click", () => {
        const now = API.nowTimeHHMM();
        const updated = API.hourlyCheckOutOptimistic(state.data, { attendance_id: openShift.id, check_out: now }, state.session, (err) => showToast("Sync queued: " + err.message));
        render();
        showToast(`Checked Out at ${API.formatTime12(now)} (${updated.net_hours} net hrs)! Slot sent to Owner for review.`);
      });
    }
    if ($("btn-emp-my-history")) {
      $("btn-emp-my-history").addEventListener("click", () => setView("employee-profile", { selectedEmpId: state.session.id }));
    }
  }

  // ============================================================
  // SMART STAGE TRANSITION (RESPECTS CUSTOM PER-PRODUCT WORKFLOWS!)
  // ============================================================
  function handleStageChangeRequest(orderId, targetStage) {
    const order = (state.data.orders || []).find((o) => o.id === orderId);
    if (!order) return;

    if (targetStage === "Ready") { openReadyPhotoModal(orderId); return; }
    if (targetStage === "Delivered") {
      if (Number(order.balance_due) > 0 && isStaffDesk()) { openSettleModal(orderId, "Delivered"); return; }
      API.updateStageAndMasterOptimistic(state.data, { order_id: orderId, stage: "Delivered" }, state.session, (err) => showToast("Sync queued: " + err.message));
      render();
      showToast(`${orderId} marked Delivered!`);
      return;
    }
    if (targetStage === "Placed") {
      API.updateStageAndMasterOptimistic(state.data, { order_id: orderId, stage: "Placed" }, state.session, (err) => showToast("Sync queued: " + err.message));
      render();
      return;
    }
    // Any workshop stage (Cutting, Maggam / Work, Stitching, Ironing & Finishing, or custom board) -> assign worker/master!
    openAssignStageWorkerModal(orderId, targetStage);
  }

  function openAssignStageWorkerModal(orderId, targetStage) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    const stageMeta = getMasterStages().find((s) => s.id === targetStage) || { id: targetStage, label: targetStage, role_hint: targetStage };
    const hint = String(stageMeta.role_hint || targetStage).toLowerCase();
    const allStaff = state.data.staff || [];

    const sortedStaff = [...allStaff].sort((a, b) => {
      const aMatch = String(a.role || "").toLowerCase().includes(hint.split(" ")[0]) ? 0 : (a.access_level === "employee" ? 1 : 2);
      const bMatch = String(b.role || "").toLowerCase().includes(hint.split(" ")[0]) ? 0 : (b.access_level === "employee" ? 1 : 2);
      return aMatch - bMatch;
    });

    const currentAssigned = (o.stage_assignments && o.stage_assignments[targetStage])
      || (targetStage === "Cutting" ? o.cutting_master : (targetStage === "Stitching" ? o.stitching_master : ""));

    $("assign-modal-title").textContent = `Assign Employee — ${targetStage} (${o.id})`;
    $("assign-modal-body").innerHTML = `
      <div style="background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px; padding:11px 13px; margin-bottom:14px;">
        <strong>${esc(o.customer_name)}</strong> • ${esc(o.garment_title)}<br />
        <span style="font-size:12px; color:var(--muted);">Workflow Route: <strong>${getOrderWorkflow(o).filter((x) => x !== "Delivered").join(" → ")}</strong></span>
      </div>
      <form id="assign-master-form">
        <div class="field">
          <label>Select Employee / Master for "${esc(targetStage)}" *</label>
          <select id="assign-emp-select" required>
            ${sortedStaff.map((s) => `
              <option value="${esc(s.name)}" ${currentAssigned === s.name ? "selected" : ""}>
                ${esc(s.name)} — (${esc(s.role)} • ${s.pay_type === "hourly" ? "Hourly" : s.pay_type === "monthly" ? "Monthly" : "Piece-Rate"})
              </option>
            `).join("")}
          </select>
        </div>
        <button type="submit" class="btn btn-primary btn-full" style="margin-top:12px;">✓ Assign & Move to ${esc(targetStage)}</button>
      </form>
    `;
    $("assign-modal").classList.add("open");
    $("assign-master-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const chosen = $("assign-emp-select").value;
      API.updateStageAndMasterOptimistic(state.data, { order_id: o.id, stage: targetStage, assigned_employee: chosen }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("assign-modal").classList.remove("open");
      render();
      showToast(`${o.id} → ${targetStage} (${chosen})`);
    });
  }

  // FINISHED OUTFIT PHOTO MODAL (CAMERA / FILES + OWNER/DESK APPROVAL GATE)
  function openReadyPhotoModal(orderId) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    let uploadedPhotoUrl = o.finished_photo || "";
    const canDirectApprove = isStaffDesk();

    $("assign-modal-title").textContent = canDirectApprove ? `📸 Mark Order ${o.id} Ready for Delivery` : `📸 Submit Finished Outfit Photo — ${o.id}`;

    function renderModalBody() {
      $("assign-modal-body").innerHTML = `
        <div style="background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px; padding:10px 12px; margin-bottom:12px; font-size:12.5px;">
          <strong>${esc(o.customer_name)}</strong> • ${esc(o.garment_title)}<br />
          <span style="color:var(--muted);">
            ${canDirectApprove
              ? "Add a finished outfit photo and mark Ready — the customer tracking link will immediately update to Ready for Delivery."
              : "Upload a photo of the finished outfit (Camera or Files). It will go to Owner / Front Desk for acceptance before updating the customer tracking link."}
          </span>
        </div>
        <div class="field">
          <label>Finished Garment Photo ${canDirectApprove ? "(Recommended)" : "* (Required)"}</label>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <label class="btn btn-primary btn-sm" style="cursor:pointer;">📷 Take Photo (Camera)<input id="ready-cam-input" type="file" accept="image/*" capture="environment" style="display:none;" /></label>
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">📁 Choose from Files<input id="ready-file-input" type="file" accept="image/*" style="display:none;" /></label>
          </div>
          <div id="ready-upload-status" style="font-size:12px; color:var(--muted); margin-bottom:8px;"></div>
          ${uploadedPhotoUrl
            ? `<div style="position:relative; display:inline-block;"><img src="${uploadedPhotoUrl}" alt="Finished" style="max-width:100%; max-height:220px; border-radius:10px; border:1.5px solid var(--gold);" /><button type="button" id="rm-ready-photo" class="photo-del">×</button></div>`
            : `<div style="border:1.5px dashed var(--gold-border); border-radius:10px; padding:18px; text-align:center; color:var(--muted); font-size:12px;">No finished photo uploaded yet</div>`}
        </div>
        <div class="field" style="margin-top:10px;">
          <label>Finishing Note (Optional)</label>
          <input id="ready-note-input" type="text" value="${esc(o.ready_note || "")}" placeholder="e.g. Pressed, tassels attached, checked" />
        </div>
        <div style="margin-top:14px;">
          ${canDirectApprove
            ? `<button type="button" id="btn-submit-ready-direct" class="btn btn-success btn-full" style="padding:10px;">✅ Approve & Mark Ready for Delivery</button>`
            : `<button type="button" id="btn-submit-ready-approval" class="btn btn-primary btn-full" style="padding:10px;" ${!uploadedPhotoUrl ? "disabled style='opacity:0.55; padding:10px;'" : ""}>📤 Upload & Send to Owner / Desk for Ready Approval</button>`}
        </div>
      `;

      const handleFilePick = async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        $("ready-upload-status").textContent = "⏳ Compressing & uploading photo to Google Drive...";
        try {
          uploadedPhotoUrl = await API.uploadPhoto(file, `${o.id}_READY`, state.session);
          renderModalBody();
          showToast("Finished photo uploaded!");
        } catch (err) {
          $("ready-upload-status").style.color = "var(--danger)";
          $("ready-upload-status").textContent = "Upload failed: " + err.message;
        }
      };
      $("ready-cam-input").addEventListener("change", handleFilePick);
      $("ready-file-input").addEventListener("change", handleFilePick);
      if ($("rm-ready-photo")) $("rm-ready-photo").addEventListener("click", () => { uploadedPhotoUrl = ""; renderModalBody(); });

      if ($("btn-submit-ready-approval")) {
        $("btn-submit-ready-approval").addEventListener("click", () => {
          if (!uploadedPhotoUrl) return showToast("Please attach a finished photo first.");
          API.submitForReadyOptimistic(state.data, { order_id: o.id, finished_photo: uploadedPhotoUrl, ready_note: $("ready-note-input").value.trim(), submitted_by: state.session.name, direct_approve: false }, state.session, (err) => showToast("Sync queued: " + err.message));
          $("assign-modal").classList.remove("open");
          render();
          showToast(`Submitted ${o.id} with photo for Owner / Desk acceptance!`);
        });
      }
      if ($("btn-submit-ready-direct")) {
        $("btn-submit-ready-direct").addEventListener("click", () => {
          API.submitForReadyOptimistic(state.data, { order_id: o.id, finished_photo: uploadedPhotoUrl, ready_note: $("ready-note-input").value.trim(), submitted_by: state.session.name, direct_approve: true }, state.session, (err) => showToast("Sync queued: " + err.message));
          $("assign-modal").classList.remove("open");
          render();
          showToast(`${o.id} marked READY! Tracking link updated.`);
        });
      }
    }
    renderModalBody();
    $("assign-modal").classList.add("open");
  }

  function openReviewReadyModal(orderId) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    $("assign-modal-title").textContent = `✅ Review Finished Outfit — ${o.id}`;
    $("assign-modal-body").innerHTML = `
      <div style="margin-bottom:10px; font-size:13px;">
        <strong>${esc(o.customer_name)}</strong> • ${esc(o.garment_title)}<br />
        <span style="font-size:12px; color:var(--muted);">Submitted by <strong>${esc(o.ready_submitted_by || o.stitching_master || "Tailor")}</strong> ${o.ready_submitted_at ? "at " + esc(o.ready_submitted_at) : ""}</span>
      </div>
      ${o.finished_photo ? `<div style="text-align:center; margin-bottom:12px;"><img src="${o.finished_photo}" alt="Finished" data-zoom="${o.finished_photo}" style="max-width:100%; max-height:300px; border-radius:10px; border:2px solid var(--gold); cursor:pointer;" /><div style="font-size:11px; color:var(--muted); margin-top:4px;">Click photo to zoom</div></div>` : `<div class="warn-banner" style="margin-bottom:12px;">No photo attached.</div>`}
      ${o.ready_note ? `<div style="background:var(--bg); padding:8px 10px; border-radius:8px; font-size:12.5px; margin-bottom:12px;"><strong>Tailor Note:</strong> ${esc(o.ready_note)}</div>` : ""}
      <div class="field"><label>Owner / Desk Feedback (Optional)</label><input id="review-feedback-input" type="text" placeholder="e.g. Approved / Needs piping tweak" /></div>
      <div style="display:flex; gap:8px; margin-top:14px; flex-wrap:wrap;">
        <button type="button" id="btn-accept-ready" class="btn btn-success" style="flex:1; padding:10px;">✅ Accept & Mark Ready for Delivery</button>
        <button type="button" id="btn-reject-ready" class="btn btn-danger">↩️ Send Back</button>
      </div>
    `;
    bindLightbox($("assign-modal-body"));
    $("assign-modal").classList.add("open");
    $("btn-accept-ready").addEventListener("click", () => {
      API.reviewReadyOptimistic(state.data, { order_id: o.id, decision: "approve", note: $("review-feedback-input").value.trim() }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("assign-modal").classList.remove("open");
      render();
      showToast(`Accepted! ${o.id} is READY for Delivery.`);
    });
    $("btn-reject-ready").addEventListener("click", () => {
      API.reviewReadyOptimistic(state.data, { order_id: o.id, decision: "reject", note: $("review-feedback-input").value.trim() || "Rework needed" }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("assign-modal").classList.remove("open");
      render();
      showToast(`${o.id} sent back for rework.`);
    });
  }

  // Owner Review Slot Modal (Hourly Master Shifts — Review Anytime, Even Days Later!)
  function openHourlySlotReviewModal(attId = null, presetEmp = null) {
    const rec = attId ? (state.data.attendance || []).find((a) => a.id === attId) : null;
    const isManual = !rec;
    const hourlyStaff = (state.data.staff || []).filter((s) => s.pay_type === "hourly");
    const emp = presetEmp || (rec ? (state.data.staff || []).find((s) => s.id === rec.employee_id || s.name === rec.employee_name) : hourlyStaff[0]);

    $("assign-modal-title").textContent = isManual ? `🕒 Log Hourly Master Shift` : `🕒 Review Master Shift Slot — ${rec.employee_name}`;
    const defEmpId = emp ? emp.id : "";
    const defRate = rec ? rec.hourly_rate : (emp ? emp.hourly_rate : CFG.DEFAULT_CUTTING_HOURLY_RATE);
    const defLunch = rec ? rec.lunch_mins : (emp ? emp.lunch_break_mins : CFG.DEFAULT_LUNCH_BREAK_MINS);

    $("assign-modal-body").innerHTML = `
      <form id="att-approve-form">
        ${isManual ? `
          <div class="field">
            <label>Hourly Master *</label>
            <select id="att-emp-sel" required>
              ${(hourlyStaff.length ? hourlyStaff : state.data.staff).map((s) => `<option value="${esc(s.id)}" ${s.id === defEmpId ? "selected" : ""}>${esc(s.name)} (${esc(s.role)})</option>`).join("")}
            </select>
          </div>
        ` : `<div style="background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px; padding:10px 12px; margin-bottom:12px;"><strong>${esc(rec.employee_name)}</strong> • Date: <strong>${esc(rec.date)}</strong></div>`}
        <div class="grid-3">
          <div class="field"><label>Date</label><input id="att-date" type="date" value="${esc(rec ? rec.date : todayStr(0))}" required /></div>
          <div class="field"><label>Check-In *</label><input id="att-in" type="time" value="${esc(rec ? rec.check_in : "10:00")}" required /></div>
          <div class="field"><label>Check-Out *</label><input id="att-out" type="time" value="${esc(rec && rec.check_out ? rec.check_out : "18:00")}" required /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Lunch Break Deduction (mins)</label><input id="att-lunch" type="number" min="0" step="15" value="${esc(defLunch)}" /></div>
          <div class="field"><label>Hourly Rate (₹/hr)</label><input id="att-rate" type="number" min="0" value="${esc(defRate)}" /></div>
        </div>
        <div id="att-calc-preview" class="warn-banner" style="margin-bottom:10px;"></div>
        <div class="field"><label>Note (Optional)</label><input id="att-note" type="text" value="${esc(rec ? rec.note : "")}" placeholder="e.g. Verified shift" /></div>
        <div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap;">
          <button type="submit" class="btn btn-success" style="flex:1; padding:10px;">✅ Accept & Mark Attendance</button>
          ${!isManual ? `<button type="button" id="att-reject-btn" class="btn btn-danger">✕ Reject Slot</button>` : ""}
        </div>
      </form>
    `;

    const updateCalcPreview = () => {
      const res = API.calculateShiftHours($("att-in").value, $("att-out").value, Number($("att-lunch").value) || 0, Number($("att-rate").value) || 0);
      $("att-calc-preview").innerHTML = `⏱️ Gross: <strong>${res.gross_hours} hrs</strong> − Lunch: <strong>${res.lunch_mins}m</strong> = Net: <strong>${res.net_hours} hrs</strong> • Earned: <strong>${fmtMoney(res.wage_earned)}</strong>`;
    };
    updateCalcPreview();
    ["att-in", "att-out", "att-lunch", "att-rate"].forEach((id) => $(id).addEventListener("input", updateCalcPreview));
    if ($("att-emp-sel")) {
      $("att-emp-sel").addEventListener("change", (e) => {
        const sel = (state.data.staff || []).find((s) => s.id === e.target.value);
        if (sel) { $("att-rate").value = sel.hourly_rate || 0; $("att-lunch").value = sel.lunch_break_mins !== undefined ? sel.lunch_break_mins : 60; updateCalcPreview(); }
      });
    }

    $("att-approve-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const selEmp = isManual ? (state.data.staff || []).find((s) => s.id === $("att-emp-sel").value) : emp;
      API.saveAttendanceOptimistic(state.data, {
        id: rec ? rec.id : undefined,
        employee_id: rec ? rec.employee_id : (selEmp ? selEmp.id : ""),
        employee_name: rec ? rec.employee_name : (selEmp ? selEmp.name : ""),
        date: $("att-date").value, check_in: $("att-in").value, check_out: $("att-out").value,
        lunch_mins: Number($("att-lunch").value) || 0, hourly_rate: Number($("att-rate").value) || 0,
        status: "completed", note: $("att-note").value.trim()
      }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("assign-modal").classList.remove("open");
      render();
      showToast("Hourly shift slot approved & credited!");
    });

    if ($("att-reject-btn")) {
      $("att-reject-btn").addEventListener("click", () => {
        API.saveAttendanceOptimistic(state.data, { id: rec.id, status: "rejected" }, state.session, (err) => showToast("Sync queued: " + err.message));
        $("assign-modal").classList.remove("open");
        render();
        showToast("Shift slot rejected.");
      });
    }
    $("assign-modal").classList.add("open");
  }

  // Delivery & Payment Settlement Modal
  function openSettleModal(orderId, targetStage = null) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    const isDeliveryFlow = targetStage === "Delivered", bal = Number(o.balance_due) || 0;
    $("settle-title").textContent = isDeliveryFlow ? `Deliver Order ${o.id} & Settle Combined Bill` : `Record Payment — ${o.id}`;
    $("settle-body").innerHTML = `
      <div style="background:var(--bg); border:1px solid var(--gold-border); border-radius:9px; padding:12px; margin-bottom:14px;">
        <div style="font-weight:700; font-size:14px; color:var(--red-dark); margin-bottom:6px;">${esc(o.customer_name)} • ${esc(o.garment_title)}</div>
        <div class="bill-row"><span>Total Combined Bill</span><strong>${fmtMoney(o.total_amount)}</strong></div>
        <div class="bill-row"><span>Already Paid</span><strong style="color:var(--success);">${fmtMoney(o.advance_paid)}</strong></div>
        <div class="bill-row" style="font-size:15px; font-weight:800; color:var(--danger); border-top:1px solid var(--border); padding-top:6px; margin-top:4px;"><span>Pending Balance Due</span><span>${fmtMoney(bal)}</span></div>
      </div>
      ${bal > 0 ? `
        <div class="grid-2">
          <div class="field"><label>Amount Received Now (₹)</label><input id="settle-amount" type="number" min="0" max="${bal}" value="${bal}" /></div>
          <div class="field"><label>Payment Method</label><select id="settle-method"><option value="UPI">UPI</option><option value="Cash">Cash</option><option value="Card">Card</option></select></div>
        </div>
        <div class="field"><label>Payment Note</label><input id="settle-note" type="text" value="${isDeliveryFlow ? "Final Delivery Settlement" : "Balance Payment"}" /></div>
        <div style="display:flex; flex-direction:column; gap:8px; margin-top:12px;">
          <button id="settle-confirm-btn" class="btn btn-primary btn-full" style="padding:10px;">${isDeliveryFlow ? "✅ Collect Payment & Mark Delivered" : "✅ Record Payment & Update Bill"}</button>
          ${isDeliveryFlow ? `<button id="settle-credit-btn" class="btn btn-outline btn-full">📝 Deliver Without Payment (Keep ${fmtMoney(bal)} Pending)</button>` : ""}
        </div>
      ` : `<div style="color:var(--success); font-weight:700; margin-bottom:12px;">✓ Order is already fully paid!</div>${isDeliveryFlow ? `<button id="settle-just-deliver-btn" class="btn btn-primary btn-full">Mark Delivered</button>` : ""}`}
    `;
    $("settle-modal").classList.add("open");
    if ($("settle-confirm-btn")) $("settle-confirm-btn").addEventListener("click", () => {
      const amt = Number($("settle-amount").value) || 0;
      API.settleAndDeliverOptimistic(state.data, { order_id: o.id, stage: isDeliveryFlow ? "Delivered" : o.stage, payment_amount: amt, payment_method: $("settle-method").value, payment_note: $("settle-note").value.trim() }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("settle-modal").classList.remove("open"); render();
      showToast(isDeliveryFlow ? `${o.id} Delivered & ${fmtMoney(amt)} collected!` : `${fmtMoney(amt)} recorded!`);
    });
    if ($("settle-credit-btn")) $("settle-credit-btn").addEventListener("click", () => {
      API.updateStageAndMasterOptimistic(state.data, { order_id: o.id, stage: "Delivered" }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("settle-modal").classList.remove("open"); render(); showToast(`${o.id} delivered (${fmtMoney(bal)} pending)`);
    });
    if ($("settle-just-deliver-btn")) $("settle-just-deliver-btn").addEventListener("click", () => {
      API.updateStageAndMasterOptimistic(state.data, { order_id: o.id, stage: "Delivered" }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("settle-modal").classList.remove("open"); render(); showToast(`${o.id} marked Delivered!`);
    });
  }

  // ============================================================
  // ADD / EDIT MODALS (Category, Product + Custom Workflow Boards, Add-on, Employee + 3 Pay Structures!)
  // ============================================================
  function openQuickModal(type, existing = null, onSaved = null) {
    const isEdit = Boolean(existing);

    if (type === "category") {
      $("quick-modal-title").textContent = "Add Product Category";
      $("quick-modal-body").innerHTML = `<form id="qm-form"><div class="field"><label>Category Name *</label><input id="qm-cat-name" required placeholder="e.g. Half Saree, Kids Wear" /></div><button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">Save Category</button></form>`;
      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const name = $("qm-cat-name").value.trim(); if (!name) return;
        API.addCategoryOptimistic(state.data, name, state.session, (err) => showToast("Sync queued: " + err.message));
        $("quick-modal").classList.remove("open"); if (onSaved) onSaved(name); render(); showToast(`Category "${name}" saved!`);
      });
    } else if (type === "product") {
      $("quick-modal-title").textContent = isEdit ? `Edit Preset Product — ${existing.name}` : "Add Preset Product & Workflow Boards";
      const selCat = existing ? existing.category : state.draft.category;
      const masterStages = getMasterStages();
      const chosenWf = existing && Array.isArray(existing.workflow_stages) && existing.workflow_stages.length
        ? existing.workflow_stages
        : ["Placed", "Cutting", "Stitching", "Ready", "Delivered"];

      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="grid-2">
            <div class="field">
              <label>Category *</label>
              <select id="qm-prod-cat">${(state.data.categories || []).map((c) => `<option value="${esc(c)}" ${c === selCat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
            </div>
            <div class="field"><label>Customer Fixed Rate (₹) *</label><input id="qm-prod-rate" type="number" min="0" required value="${esc(existing ? existing.rate : "")}" placeholder="e.g. 600" /></div>
          </div>
          <div class="field"><label>Product / Design Name *</label><input id="qm-prod-name" required value="${esc(existing ? existing.name : "")}" placeholder="e.g. 4 Dot Blouse, Maggam Bridal Blouse" /></div>

          <!-- CUSTOM PRODUCTION BOARDS SELECTION FOR THIS PRODUCT -->
          <div style="background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px; padding:10px 12px; margin:10px 0;">
            <div style="font-size:11.5px; font-weight:800; color:var(--red-dark); margin-bottom:4px;">🧵 PRODUCTION BOARDS FOR THIS DESIGN (Unchecked boards are skipped automatically!)</div>
            <div class="wf-check-grid">
              ${masterStages.map((st) => {
                const checked = st.locked || chosenWf.includes(st.id);
                return `
                  <label class="wf-check-pill ${st.locked ? "locked" : ""}">
                    <input type="checkbox" data-wf-chk="${esc(st.id)}" ${checked ? "checked" : ""} ${st.locked ? "disabled" : ""} />
                    <span>${esc(st.label)}</span>
                  </label>
                `;
              }).join("")}
            </div>
          </div>

          ${isOwner() ? `
            <div style="background:var(--bg); border:1px solid var(--border); border-radius:9px; padding:10px 12px; margin:10px 0;">
              <div style="font-size:11.5px; font-weight:700; color:var(--muted); margin-bottom:6px;">PRESET PIECE-RATE WAGES (For Piece-Rate Tailors)</div>
              <div class="grid-2">
                <div class="field" style="margin-bottom:0;"><label>Cutting Piece Wage (₹)</label><input id="qm-prod-cut" type="number" min="0" value="${esc(existing ? existing.cutting_wage : 80)}" /></div>
                <div class="field" style="margin-bottom:0;"><label>Stitching Piece Wage (₹)</label><input id="qm-prod-stitch" type="number" min="0" value="${esc(existing ? existing.stitching_wage : 200)}" /></div>
              </div>
            </div>
          ` : ""}
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">${isEdit ? "Update Product & Workflow" : "Save Preset Product"}</button>
        </form>
      `;

      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const selectedStages = [];
        $("qm-form").querySelectorAll("[data-wf-chk]").forEach((chk) => { if (chk.checked) selectedStages.push(chk.getAttribute("data-wf-chk")); });
        const prod = API.saveProductOptimistic(state.data, {
          id: existing ? existing.id : undefined, category: $("qm-prod-cat").value,
          name: $("qm-prod-name").value.trim(), rate: Number($("qm-prod-rate").value) || 0,
          cutting_wage: $("qm-prod-cut") ? Number($("qm-prod-cut").value) || 0 : (existing ? existing.cutting_wage : 80),
          stitching_wage: $("qm-prod-stitch") ? Number($("qm-prod-stitch").value) || 0 : (existing ? existing.stitching_wage : 200),
          workflow_stages: selectedStages
        }, state.session, (err) => showToast("Sync queued: " + err.message));
        $("quick-modal").classList.remove("open");
        if (onSaved) onSaved(prod);
        render();
        showToast(`Product "${prod.name}" & custom boards saved!`);
      });
    } else if (type === "addon") {
      $("quick-modal-title").textContent = isEdit ? `Edit Preset Add-on — ${existing.name}` : "Add Preset Add-on (Fixed Rate)";
      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="field"><label>Add-on Name *</label><input id="qm-addon-name" required value="${esc(existing ? existing.name : "")}" placeholder="e.g. Pico, Fall, Cotton Lining" /></div>
          <div class="field"><label>Fixed Rate (₹) *</label><input id="qm-addon-rate" type="number" min="0" required value="${esc(existing ? existing.rate : "")}" placeholder="e.g. 70" /></div>
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">${isEdit ? "Update Add-on" : "Save Preset Add-on"}</button>
        </form>
      `;
      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const addon = API.saveAddonOptimistic(state.data, { id: existing ? existing.id : undefined, name: $("qm-addon-name").value.trim(), rate: Number($("qm-addon-rate").value) || 0 }, state.session, (err) => showToast("Sync queued: " + err.message));
        $("quick-modal").classList.remove("open"); if (onSaved) onSaved(addon); render(); showToast(`Add-on "${addon.name}" saved!`);
      });
    } else if (type === "employee") {
      $("quick-modal-title").textContent = isEdit ? `Edit Employee — ${existing.name}` : "Add New Employee & Pay Structure";
      const existingRole = existing ? existing.role : "Front Desk";
      const isPresetRole = CFG.DEFAULT_EMPLOYEE_ROLES.includes(existingRole);
      const curPayType = existing ? existing.pay_type : API.inferPayType(existingRole);

      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="field"><label>Employee Name *</label><input id="qm-emp-name" required value="${esc(existing ? existing.name : "")}" placeholder="e.g. Saritha, Master Ramesh, Lakshmi" /></div>
          <div class="grid-2">
            <div class="field">
              <label>Employee Role *</label>
              <select id="qm-emp-role-sel">
                ${CFG.DEFAULT_EMPLOYEE_ROLES.map((r) => `<option value="${esc(r)}" ${existingRole === r ? "selected" : ""}>${esc(r)}</option>`).join("")}
                <option value="__custom__" ${!isPresetRole ? "selected" : ""}>+ Custom Role...</option>
              </select>
            </div>
            <div class="field">
              <label>App Access Level</label>
              <select id="qm-emp-access">
                <option value="employee" ${(existing ? existing.access_level : "employee") === "employee" ? "selected" : ""}>Workshop Employee</option>
                <option value="front_desk" ${existing && existing.access_level === "front_desk" ? "selected" : ""}>Front Desk (Orders & Ready Approval)</option>
                <option value="owner" ${existing && existing.access_level === "owner" ? "selected" : ""}>Owner (Full Access + Finances)</option>
              </select>
            </div>
          </div>
          <div class="field" id="qm-custom-role-wrap" style="display:${!isPresetRole ? "block" : "none"};">
            <label>Custom Role Title *</label>
            <input id="qm-emp-custom-role" value="${!isPresetRole ? esc(existingRole) : ""}" placeholder="e.g. Boutique Assistant" />
          </div>

          <!-- 3-OPTION PAY STRUCTURE (HOURLY / MONTHLY SALARY / PIECE-RATE) -->
          <div style="background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px; padding:11px 12px; margin:8px 0 10px;">
            <div style="font-size:11.5px; font-weight:800; color:var(--red-dark); margin-bottom:7px;">WAGE / PAY STRUCTURE</div>
            <div class="field">
              <label>Pay Type *</label>
              <select id="qm-emp-paytype">
                <option value="monthly" ${curPayType === "monthly" ? "selected" : ""}>Monthly Salary Package (Front Desk / Receptionist / Helper — Daily Tick Attendance)</option>
                <option value="hourly" ${curPayType === "hourly" ? "selected" : ""}>Hourly Basis (Cutting Masters — Self Check-In & Check-Out)</option>
                <option value="piece_rate" ${curPayType === "piece_rate" ? "selected" : ""}>Piece-Rate (Tailors / Karigars — Paid Per Garment)</option>
              </select>
            </div>
            <div id="qm-pay-hourly-box" class="grid-2" style="display:${curPayType === "hourly" ? "grid" : "none"}; margin-top:6px;">
              <div class="field" style="margin-bottom:0;"><label>Hourly Rate (₹/hr)</label><input id="qm-emp-hrate" type="number" min="0" value="${esc(existing ? existing.hourly_rate : CFG.DEFAULT_CUTTING_HOURLY_RATE)}" /></div>
              <div class="field" style="margin-bottom:0;"><label>Lunch Break Deduction (mins)</label><input id="qm-emp-lunch" type="number" min="0" step="15" value="${esc(existing ? existing.lunch_break_mins : CFG.DEFAULT_LUNCH_BREAK_MINS)}" /></div>
            </div>
            <div id="qm-pay-monthly-box" style="display:${curPayType === "monthly" ? "block" : "none"}; margin-top:6px;">
              <div class="field" style="margin-bottom:0;"><label>Monthly Salary Package (₹ / Month) *</label><input id="qm-emp-msalary" type="number" min="0" value="${esc(existing ? existing.monthly_salary : CFG.DEFAULT_MONTHLY_SALARY)}" placeholder="e.g. 12000" /></div>
              <div style="font-size:11px; color:var(--muted); margin-top:4px;">Pro-rata formula: (Monthly Package ÷ Days in Month) × Present Days ticked by Owner.</div>
            </div>
            <div id="qm-pay-piece-box" style="display:${curPayType === "piece_rate" ? "block" : "none"}; font-size:11.5px; color:var(--muted); margin-top:4px;">
              Paid automatically using each product's preset Piece-Rate Wage when assigned on the Production Board. No Check-In/Out shown.
            </div>
          </div>

          <div class="grid-2">
            <div class="field"><label>Login PIN (4-6 digits) *</label><input id="qm-emp-pin" required maxlength="6" value="${esc(existing ? existing.pin : "")}" placeholder="Enter PIN" /></div>
            <div class="field"><label>Phone (Optional)</label><input id="qm-emp-phone" value="${esc(existing ? existing.phone : "")}" placeholder="10-digit mobile" /></div>
          </div>
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">${isEdit ? "Update Employee" : "Save Employee"}</button>
        </form>
      `;

      const syncPayBoxes = () => {
        const pt = $("qm-emp-paytype").value;
        $("qm-pay-hourly-box").style.display = pt === "hourly" ? "grid" : "none";
        $("qm-pay-monthly-box").style.display = pt === "monthly" ? "block" : "none";
        $("qm-pay-piece-box").style.display = pt === "piece_rate" ? "block" : "none";
      };
      $("qm-emp-paytype").addEventListener("change", syncPayBoxes);

      $("qm-emp-role-sel").addEventListener("change", (e) => {
        const val = e.target.value;
        $("qm-custom-role-wrap").style.display = val === "__custom__" ? "block" : "none";
        if (val === "Owner") { $("qm-emp-access").value = "owner"; $("qm-emp-paytype").value = "piece_rate"; }
        else if (val === "Front Desk" || val === "Receptionist") { $("qm-emp-access").value = "front_desk"; $("qm-emp-paytype").value = "monthly"; }
        else if (val === "Helper") { $("qm-emp-access").value = "employee"; $("qm-emp-paytype").value = "monthly"; }
        else if (val === "Cutting Master") { $("qm-emp-access").value = "employee"; $("qm-emp-paytype").value = "hourly"; }
        else if (val !== "__custom__") { $("qm-emp-access").value = "employee"; $("qm-emp-paytype").value = "piece_rate"; }
        syncPayBoxes();
      });

      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const sel = $("qm-emp-role-sel").value;
        const finalRole = sel === "__custom__" ? ($("qm-emp-custom-role").value.trim() || "Staff") : sel;
        API.saveStaffOptimistic(state.data, {
          id: existing ? existing.id : undefined, name: $("qm-emp-name").value.trim(), role: finalRole,
          access_level: $("qm-emp-access").value, pay_type: $("qm-emp-paytype").value,
          hourly_rate: Number($("qm-emp-hrate").value) || 0,
          monthly_salary: Number($("qm-emp-msalary").value) || 0,
          lunch_break_mins: Number($("qm-emp-lunch").value) || 0,
          pin: $("qm-emp-pin").value.trim(), phone: $("qm-emp-phone").value.trim()
        }, state.session, (err) => showToast("Sync queued: " + err.message));
        $("quick-modal").classList.remove("open");
        render();
        showToast("Employee & pay structure saved!");
      });
    }

    $("quick-modal").classList.add("open");
  }

  // ============================================================
  // EMPLOYEE STATS & MONTHLY FINANCES (HOURLY + MONTHLY PRO-RATA + PIECE-RATE!)
  // ============================================================
  function didEmpCut(o, empName) {
    if (!o || !empName) return false;
    if (o.cutting_master === empName) return true;
    return Object.entries(o.stage_assignments || {}).some(([st, who]) => who === empName && API.isCutStage(st));
  }

  function didEmpStitch(o, empName) {
    if (!o || !empName) return false;
    if (o.stitching_master === empName) return true;
    return Object.entries(o.stage_assignments || {}).some(([st, who]) => who === empName && API.isStitchStage(st));
  }

  function getOrderPieceWageForEmp(o, empName) {
    const wages = API.resolveOrderWages(o, state.data.products || []);
    let total = 0;
    if (didEmpCut(o, empName)) total += wages.cutting;
    if (didEmpStitch(o, empName)) total += wages.stitching;
    return total;
  }

  function getEmployeeStats(emp, monthKey = null) {
    const orders = state.data.orders || [];
    const products = state.data.products || [];
    const targetMonth = monthKey || currentMonthKey();
    const totalDaysInMonth = API.daysInMonth(targetMonth);
    const today = todayStr(0);

    const empAtt = (state.data.attendance || []).filter(
      (a) => (a.employee_id === emp.id || a.employee_name === emp.name) && (!monthKey || String(a.date || "").startsWith(monthKey))
    );

    const empAdjustments = (state.data.worker_adjustments || []).filter(
      (w) => (w.employee_id === emp.id || w.employee_name === emp.name) && (!monthKey || String(w.date || "").startsWith(monthKey))
    );
    const manualAdded = empAdjustments.filter((w) => w.type !== "deduct").reduce((s, w) => s + (Number(w.amount) || 0), 0);
    const manualDeducted = empAdjustments.filter((w) => w.type === "deduct").reduce((s, w) => s + (Number(w.amount) || 0), 0);
    const netManual = manualAdded - manualDeducted;

    const matchMonth = (o) => !monthKey || String(o.order_date || o.created_at || "").startsWith(monthKey);
    const assignedOrders = orders.filter((o) => {
      if (!matchMonth(o)) return false;
      if (o.cutting_master === emp.name || o.stitching_master === emp.name) return true;
      return o.stage_assignments && Object.values(o.stage_assignments).includes(emp.name);
    });

    // Fuzzy matching catches 'Stiching', 'Stitching', 'Cutting', etc.!
    const cutJobs = orders.filter((o) => matchMonth(o) && didEmpCut(o, emp.name));
    const stitchJobs = orders.filter((o) => matchMonth(o) && didEmpStitch(o, emp.name));
    const cutPieceWage = cutJobs.reduce((s, o) => s + API.resolveOrderWages(o, products).cutting, 0);
    const stitchPieceWage = stitchJobs.reduce((s, o) => s + API.resolveOrderWages(o, products).stitching, 0);

    // 1. MONTHLY SALARY PRO-RATA CALCULATION
    if (emp.pay_type === "monthly") {
      const presentDates = new Set(empAtt.filter((a) => a.status === "present" || a.status === "completed").map((a) => a.date));
      const daysPresent = presentDates.size;
      let daysElapsed = totalDaysInMonth;
      if (targetMonth === currentMonthKey()) daysElapsed = Math.min(totalDaysInMonth, Number(today.split("-")[2]));
      else if (targetMonth > currentMonthKey()) daysElapsed = 0;
      const daysAbsentSoFar = Math.max(0, daysElapsed - daysPresent);
      const dailyRate = totalDaysInMonth > 0 ? (Number(emp.monthly_salary || 0) / totalDaysInMonth) : 0;
      const baseEarned = Math.round(dailyRate * daysPresent);

      return {
        payType: "monthly", attendance: empAtt, presentDates, adjustments: empAdjustments,
        manualAdded, manualDeducted, netManual, baseEarned,
        totalDaysInMonth, daysElapsed, daysPresent, daysAbsent: daysAbsentSoFar,
        dailyRate: +dailyRate.toFixed(2), totalHours: 0, pendingSlots: 0,
        cutJobs, stitchJobs, assignedOrders, cutPieceWage, stitchPieceWage,
        totalEarned: baseEarned + netManual
      };
    }

    // 2. HOURLY BASIS (CUTTING MASTERS)
    if (emp.pay_type === "hourly") {
      const completedAtt = empAtt.filter((a) => a.status === "completed");
      const pendingSlots = empAtt.filter((a) => a.status === "pending_review").length;
      const presentDates = new Set(completedAtt.map((a) => a.date));
      const daysPresent = presentDates.size;
      let daysElapsed = totalDaysInMonth;
      if (targetMonth === currentMonthKey()) daysElapsed = Math.min(totalDaysInMonth, Number(today.split("-")[2]));
      else if (targetMonth > currentMonthKey()) daysElapsed = 0;
      const totalHours = +completedAtt.reduce((s, a) => s + (Number(a.net_hours) || 0), 0).toFixed(2);
      const baseEarned = completedAtt.reduce((s, a) => s + (Number(a.wage_earned) || 0), 0);

      return {
        payType: "hourly", attendance: empAtt, presentDates, adjustments: empAdjustments,
        manualAdded, manualDeducted, netManual, baseEarned,
        totalDaysInMonth, daysElapsed, daysPresent, daysAbsent: Math.max(0, daysElapsed - daysPresent),
        dailyRate: 0, totalHours, pendingSlots,
        cutJobs, stitchJobs, assignedOrders, cutPieceWage, stitchPieceWage,
        totalEarned: baseEarned + netManual
      };
    }

    // 3. PIECE-RATE (TAILORS / KARIGARS)
    const baseEarned = cutPieceWage + stitchPieceWage;
    return {
      payType: "piece_rate", attendance: empAtt, presentDates: new Set(), adjustments: empAdjustments,
      manualAdded, manualDeducted, netManual, baseEarned,
      totalDaysInMonth, daysElapsed: 0, daysPresent: 0, daysAbsent: 0,
      dailyRate: 0, totalHours: 0, pendingSlots: 0,
      cutJobs, stitchJobs, assignedOrders, cutPieceWage, stitchPieceWage,
      totalEarned: baseEarned + netManual
    };
  }

  function computeMonthlyFinances() {
    const orders = state.data.orders || [], payments = state.data.payments || [], expenses = state.data.expenses || [];
    const attendance = state.data.attendance || [], staff = state.data.staff || [], adjustments = state.data.worker_adjustments || [];
    const map = {};
    const touch = (ym) => {
      if (!ym || ym.length < 7) return null;
      const key = ym.slice(0, 7);
      if (!map[key]) map[key] = { month: key, ordersCount: 0, billed: 0, collected: 0, pending: 0, wages: 0, expenses: 0, netProfit: 0 };
      return map[key];
    };
    touch(currentMonthKey());

    orders.forEach((o) => {
      const m = touch(o.order_date || o.created_at);
      if (!m) return;
      m.ordersCount += 1; m.billed += Number(o.total_amount) || 0; m.pending += Number(o.balance_due) || 0;
    });
    attendance.forEach((a) => touch(a.date));
    adjustments.forEach((w) => touch(w.date));
    payments.forEach((p) => { const m = touch(p.paid_at); if (m) m.collected += Number(p.amount) || 0; });
    expenses.forEach((ex) => { const m = touch(ex.date); if (m) m.expenses += Number(ex.amount) || 0; });

    // Compute exact total payroll per month across ALL staff (Hourly + Monthly Pro-Rata + Piece-Rate + Manual Money Additions)
    Object.values(map).forEach((m) => {
      let monthPayroll = 0;
      staff.forEach((emp) => {
        if (emp.access_level === "owner") return;
        const st = getEmployeeStats(emp, m.month);
        // Count base wages + manual money added as payroll cost (advances are cash prepayments of earned wages)
        monthPayroll += (st.baseEarned + st.manualAdded);
      });
      m.wages = Math.round(monthPayroll);
      m.netProfit = m.collected - m.wages - m.expenses;
    });

    return Object.values(map).sort((a, b) => b.month.localeCompare(a.month));
  }

  // ============================================================
  // VIEW ROUTER
  // ============================================================
  function render() {
    updateNavBadges();
    renderHourlyMasterAttendanceBar();
    const container = $("page-body");
    container.classList.remove("view-animate");
    void container.offsetWidth;
    container.classList.add("view-animate");
    if (state.view === "dashboard") return renderDashboard(container);
    if (state.view === "quick-order") return renderQuickOrder(container);
    if (state.view === "edit-order") return renderEditOrder(container);
    if (state.view === "board") return renderProductionBoard(container);
    if (state.view === "customers") return renderCustomers(container);
    if (state.view === "catalog") return renderCatalog(container);
    if (state.view === "employees") return renderEmployees(container);
    if (state.view === "employee-profile") return renderEmployeeProfile(container);
    if (state.view === "finances") return renderFinances(container);
  }

  // ============================================================
  // PENDING APPROVALS INBOX (READY OUTFITS + HOURLY SHIFT REVIEW SLOTS)
  // ============================================================
  function buildApprovalsInboxHtml() {
    if (!isStaffDesk()) return "";
    const pendingReady = (state.data.orders || []).filter((o) => o.ready_approval === "pending");
    const pendingSlots = isOwner() ? (state.data.attendance || []).filter((a) => a.status === "pending_review") : [];
    if (!pendingReady.length && !pendingSlots.length) return "";

    return `
      <div class="approval-panel">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <strong style="font-size:14.5px; color:var(--red-dark);">🔔 Pending Reviews & Approvals (${pendingReady.length + pendingSlots.length})</strong>
          ${pendingSlots.length > 1 && isOwner() ? `<button class="btn btn-success btn-xs" id="btn-approve-all-slots">✅ Accept All ${pendingSlots.length} Master Shift Slots</button>` : `<span style="font-size:12px; color:var(--muted);">Review finished photos & hourly master check-in/out slots whenever free</span>`}
        </div>

        ${pendingReady.map((o) => `
          <div class="approval-item">
            <div style="display:flex; align-items:center; gap:11px;">
              ${o.finished_photo ? `<img src="${o.finished_photo}" alt="Finished" data-zoom="${o.finished_photo}" style="width:54px; height:54px; border-radius:8px; object-fit:cover; border:1.5px solid var(--gold); cursor:pointer;" />` : `<div style="width:54px; height:54px; border-radius:8px; background:var(--gold-soft); display:flex; align-items:center; justify-content:center; font-size:22px;">👗</div>`}
              <div>
                <span class="badge badge-pending">Finished Outfit Ready Request</span>
                <div style="font-weight:700; margin-top:2px;">${esc(o.id)} — ${esc(o.customer_name)} (${esc(o.garment_title)})</div>
                <div style="font-size:11.5px; color:var(--muted);">Submitted by <strong>${esc(o.ready_submitted_by || o.stitching_master || "Tailor")}</strong> ${o.ready_note ? "• " + esc(o.ready_note) : ""}</div>
              </div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" data-review-ready="${esc(o.id)}">👁️ View Photo</button>
              <button class="btn btn-success btn-sm" data-quick-approve-ready="${esc(o.id)}">✅ Accept Ready</button>
            </div>
          </div>
        `).join("")}

        ${pendingSlots.map((a) => `
          <div class="approval-item">
            <div>
              <span class="badge badge-hourly">🕒 Hourly Master Shift Slot for Review</span>
              <div style="font-weight:700; margin-top:2px;">${esc(a.employee_name)} • ${esc(a.date)}</div>
              <div style="font-size:12px; color:var(--muted);">
                ${esc(API.formatTime12(a.check_in))} → ${esc(API.formatTime12(a.check_out))} •
                Gross: ${a.gross_hours}h − Lunch: ${a.lunch_mins}m = <strong>Net ${a.net_hours} hrs</strong> (${fmtMoney(a.wage_earned)})
              </div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" data-review-att="${esc(a.id)}">✏️ Review / Edit</button>
              <button class="btn btn-success btn-sm" data-quick-approve-att="${esc(a.id)}">✅ Accept Slot</button>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function bindApprovalEvents(root) {
    bindLightbox(root);
    root.querySelectorAll("[data-review-ready]").forEach((b) => b.addEventListener("click", () => openReviewReadyModal(b.getAttribute("data-review-ready"))));
    root.querySelectorAll("[data-quick-approve-ready]").forEach((b) => b.addEventListener("click", () => {
      const id = b.getAttribute("data-quick-approve-ready");
      API.reviewReadyOptimistic(state.data, { order_id: id, decision: "approve", note: "" }, state.session, (err) => showToast("Sync queued: " + err.message));
      render(); showToast(`${id} approved as READY for Delivery!`);
    }));
    root.querySelectorAll("[data-review-att]").forEach((b) => b.addEventListener("click", () => openHourlySlotReviewModal(b.getAttribute("data-review-att"))));
    root.querySelectorAll("[data-quick-approve-att]").forEach((b) => b.addEventListener("click", () => {
      const rec = (state.data.attendance || []).find((a) => a.id === b.getAttribute("data-quick-approve-att"));
      if (!rec) return;
      API.saveAttendanceOptimistic(state.data, { id: rec.id, status: "completed" }, state.session, (err) => showToast("Sync queued: " + err.message));
      render(); showToast(`${rec.employee_name}'s shift (${rec.net_hours} hrs) approved!`);
    }));
    const allBtn = root.querySelector("#btn-approve-all-slots");
    if (allBtn) {
      allBtn.addEventListener("click", () => {
        const slots = (state.data.attendance || []).filter((a) => a.status === "pending_review");
        slots.forEach((rec) => API.saveAttendanceOptimistic(state.data, { id: rec.id, status: "completed" }, state.session));
        render(); showToast(`Approved all ${slots.length} pending master shift slots!`);
      });
    }
  }

  // 1. DASHBOARD
  function renderDashboard(el) {
    const orders = state.data.orders || [], level = state.session.access_level, today = todayStr(0);
    const visibleOrders = level === "employee"
      ? orders.filter((o) => o.cutting_master === state.session.name || o.stitching_master === state.session.name || (o.stage_assignments && Object.values(o.stage_assignments).includes(state.session.name)))
      : orders;

    const dueToday = visibleOrders.filter((o) => o.delivery_date === today && o.stage !== "Delivered").length;
    const inWork = visibleOrders.filter((o) => !["Placed", "Ready", "Delivered"].includes(o.stage)).length;
    const readyCount = visibleOrders.filter((o) => o.stage === "Ready").length;
    const pendingBalance = visibleOrders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
    const delayOrders = visibleOrders.filter(isDelayRisk);

    const months = computeMonthlyFinances();
    const thisMonth = months.find((m) => m.month === currentMonthKey()) || { collected: 0, netProfit: 0 };
    const masterStages = getMasterStages();

    const q = state.searchQuery.toLowerCase();
    const filtered = visibleOrders.filter((o) => {
      const stageOk = state.stageFilter === "All" || o.stage === state.stageFilter;
      const payOk = state.payFilter === "All" || (state.payFilter === "Pending" && Number(o.balance_due) > 0) || (state.payFilter === "Paid" && Number(o.balance_due) <= 0);
      const searchOk = !q || String(o.id).toLowerCase().includes(q) || String(o.customer_name).toLowerCase().includes(q) || String(o.customer_phone).toLowerCase().includes(q) || String(o.garment_title).toLowerCase().includes(q);
      return stageOk && payOk && searchOk;
    });

    const stageCounts = { All: visibleOrders.length };
    masterStages.forEach((st) => { stageCounts[st.id] = visibleOrders.filter((o) => o.stage === st.id).length; });

    el.innerHTML = `
      ${buildApprovalsInboxHtml()}
      ${delayOrders.length ? `<div class="delay-banner"><span>⚠️ Urgent Alert: ${delayOrders.length} order(s) due within 48h (${delayOrders.map((o) => esc(o.id)).join(", ")})</span><button class="btn btn-danger btn-xs" id="dash-open-board">Open Board</button></div>` : ""}

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Due Today</span><span>⏰</span></div><div class="kpi-value">${dueToday}</div><div class="kpi-sub">Scheduled today</div></div>
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">In Workshop</span><span>🧵</span></div><div class="kpi-value">${inWork}</div><div class="kpi-sub">Active production boards</div></div>
        <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Ready for Delivery</span><span>👗</span></div><div class="kpi-value">${readyCount}</div><div class="kpi-sub">Approved & ready</div></div>
        ${isOwner() ? `<div class="kpi-card clickable" id="kpi-go-finances"><div class="kpi-top"><span class="kpi-label">${esc(formatMonthLabel(currentMonthKey()))} Earnings</span><span>💰</span></div><div class="kpi-value" style="color:var(--success);">${fmtMoney(thisMonth.collected)}</div><div class="kpi-sub">Net Profit: <strong>${fmtMoney(thisMonth.netProfit)}</strong> →</div></div>` : ""}
        ${isStaffDesk() ? `<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Pending Balances</span><span>₹</span></div><div class="kpi-value" style="color:${pendingBalance > 0 ? "var(--danger)" : "var(--success)"};">${fmtMoney(pendingBalance)}</div><div class="kpi-sub">${visibleOrders.filter((o) => Number(o.balance_due) > 0).length} unpaid bill(s)</div></div>` : ""}
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Orders & Customer Tracking Links</h3>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            ${isStaffDesk() ? `
              <select id="dash-pay-filter" class="btn btn-outline btn-sm"><option value="All" ${state.payFilter === "All" ? "selected" : ""}>All Bills</option><option value="Pending" ${state.payFilter === "Pending" ? "selected" : ""}>Pending Payment</option><option value="Paid" ${state.payFilter === "Paid" ? "selected" : ""}>Fully Paid</option></select>
              <button class="btn btn-primary btn-sm" id="dash-new-order-btn">+ New Order</button>
            ` : ""}
          </div>
        </div>

        <div class="filter-bar">
          <button class="pill-btn ${state.stageFilter === "All" ? "active" : ""}" data-stage-filter="All">All (${stageCounts.All})</button>
          ${masterStages.map((st) => `<button class="pill-btn ${state.stageFilter === st.id ? "active" : ""}" data-stage-filter="${esc(st.id)}">${esc(tLabel(st.id, st.label))} (${stageCounts[st.id] || 0})</button>`).join("")}
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Order ID</th><th>Customer</th><th>Products & Workflow</th><th>Delivery Date</th><th>Stage & Next Step</th>${isStaffDesk() ? "<th>Bill Status</th>" : ""}<th>Track Link & Actions</th></tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((o) => {
                const nextSt = getNextStageForOrder(o);
                const payStatus = o.payment_status || API.computePaymentStatus(o.total_amount, o.advance_paid);
                const itemCount = (o.items && o.items.length) || 1;
                const awaitingReady = o.ready_approval === "pending" && o.stage !== "Ready" && o.stage !== "Delivered";
                const wfRoute = getOrderWorkflow(o).filter((x) => x !== "Delivered").join(" → ");
                return `
                  <tr>
                    <td><strong>${esc(o.id)}</strong>${isDelayRisk(o) ? `<span class="badge badge-risk">Urgent</span>` : ""}</td>
                    <td><strong>${esc(o.customer_name)}</strong><br /><span style="font-size:11.5px; color:var(--muted);">+91 ${esc(o.customer_phone)}</span></td>
                    <td>
                      <strong>${esc(o.garment_title)}</strong> ${itemCount > 1 ? `<span class="badge badge-vip">${itemCount} items</span>` : ""}
                      <div style="font-size:10.5px; color:var(--muted); margin-top:2px;">Route: ${esc(wfRoute)}</div>
                    </td>
                    <td><strong>${esc(o.delivery_date)}</strong>${o.due_time ? `<div style="font-size:11px; color:var(--muted);">${esc(o.due_time)}</div>` : ""}</td>
                    <td>
                      <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                        <span class="badge ${stageBadgeClass(o.stage)}">${esc(tLabel(o.stage, o.stage))}</span>
                        ${awaitingReady
                          ? (isStaffDesk() ? `<button class="btn btn-success btn-xs" data-review-ready="${esc(o.id)}">📸 Review Ready</button>` : `<span class="badge badge-pending">⏳ Waiting Approval</span>`)
                          : (nextSt ? `<button class="btn btn-outline btn-xs" data-next-stage="${esc(o.id)}" data-target="${esc(nextSt)}">${esc(nextSt)} →</button>` : "")}
                      </div>
                    </td>
                    ${isStaffDesk() ? `
                      <td>
                        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                          <span class="badge pay-${esc(payStatus)}">${esc(payStatus)}</span>
                          ${Number(o.balance_due) > 0 ? `<strong style="color:var(--danger);">${fmtMoney(o.balance_due)}</strong> <button class="btn btn-pay btn-xs" data-collect-pay="${esc(o.id)}">₹ Pay</button>` : `<span style="font-size:11.5px; color:var(--success); font-weight:700;">${fmtMoney(o.total_amount)}</span>`}
                        </div>
                      </td>
                    ` : ""}
                    <td>
                      <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        <button class="btn btn-gold btn-xs" data-copy-track="${esc(o.id)}">🔗 Track</button>
                        <button class="btn btn-outline btn-xs" data-edit-order="${esc(o.id)}" title="Edit">✏️</button>
                        <button class="btn btn-outline btn-xs" data-pdf-slip="${esc(o.id)}" title="Download WORK SHOP Master PDF">📄 PDF</button><button class="btn btn-outline btn-xs" data-print-slip="${esc(o.id)}" title="Print Master Slip">🖨️</button>
                        ${isStaffDesk() ? `<button class="btn btn-outline btn-xs" data-print-inv="${esc(o.id)}" title="Invoice">🧾</button><a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, o.stage === "Ready" ? orderReadyMessage(o) : orderBillMessage(o))}">💬</a>` : ""}
                      </div>
                    </td>
                  </tr>
                `;
              }).join("") : `<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--muted);">No matching orders found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    bindApprovalEvents(el);
    el.querySelectorAll("[data-stage-filter]").forEach((b) => b.addEventListener("click", () => { state.stageFilter = b.getAttribute("data-stage-filter"); render(); }));
    if ($("dash-pay-filter")) $("dash-pay-filter").addEventListener("change", (e) => { state.payFilter = e.target.value; render(); });
    if ($("dash-new-order-btn")) $("dash-new-order-btn").addEventListener("click", () => setView("quick-order"));
    if ($("dash-open-board")) $("dash-open-board").addEventListener("click", () => setView("board"));
    if ($("kpi-go-finances")) $("kpi-go-finances").addEventListener("click", () => setView("finances"));
    el.querySelectorAll("[data-next-stage]").forEach((b) => b.addEventListener("click", () => handleStageChangeRequest(b.getAttribute("data-next-stage"), b.getAttribute("data-target"))));
    el.querySelectorAll("[data-collect-pay]").forEach((b) => b.addEventListener("click", () => openSettleModal(b.getAttribute("data-collect-pay"), null)));
    el.querySelectorAll("[data-edit-order]").forEach((b) => b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-edit-order"))));
    el.querySelectorAll("[data-copy-track]").forEach((b) => b.addEventListener("click", () => copyTrackingLink(b.getAttribute("data-copy-track"))));
    el.querySelectorAll("[data-pdf-slip]").forEach((b) => b.addEventListener("click", () => downloadOrderMasterPDF(b.getAttribute("data-pdf-slip"))));
    el.querySelectorAll("[data-print-slip]").forEach((b) => b.addEventListener("click", () => printJobSlip(b.getAttribute("data-print-slip"))));
    el.querySelectorAll("[data-print-inv]").forEach((b) => b.addEventListener("click", () => printCustomerInvoice(b.getAttribute("data-print-inv"))));
  }

  // 2. NEW ORDER WORKSPACE (Shows Auto-Assigned Product Workflow Route!)
  function calcDraftBilling() {
    const d = state.draft;
    const activeAddonsSum = (d.selected_addons || []).reduce((s, a) => s + (Number(a.rate) || 0), 0);
    const activeProdSum = (Number(d.qty) || 1) * (Number(d.rate) || 0);
    let prodTotal = d.cart_items.reduce((s, it) => s + (Number(it.qty) || 1) * (Number(it.rate) || 0), 0);
    let addonsTotal = d.cart_items.reduce((s, it) => s + (Number(it.addons_total) || 0), 0);
    if (d.cart_items.length === 0) { prodTotal = activeProdSum; addonsTotal = activeAddonsSum; }
    const itemTotal = prodTotal + addonsTotal, delivery = Number(d.delivery_charge) || 0, grandTotal = itemTotal + delivery;
    const discVal = Number(d.discount_value) || 0;
    const discAmount = d.discount_type === "%" ? Math.round((grandTotal * discVal) / 100) : discVal;
    const netTotal = Math.max(0, grandTotal - discAmount), advance = Number(d.advance_paid) || 0, balance = Math.max(0, netTotal - advance);
    return { prodTotal, addonsTotal, itemTotal, delivery, grandTotal, discAmount, netTotal, advance, balance };
  }

  function renderQuickOrder(el) {
    const d = state.draft;
    if (!d.workshop_meta) d.workshop_meta = makeEmptyWorkshopMeta(state.session ? state.session.name : "");
    if (!d.workshop_meta.ord_rece_by && state.session) d.workshop_meta.ord_rece_by = state.session.name;
    const wm = d.workshop_meta;

    const categories = state.data.categories || CFG.DEFAULT_CATEGORIES;
    const allProducts = state.data.products || [];
    const catProducts = allProducts.filter((p) => p.category === d.category);
    const activeProdObj = allProducts.find((p) => p.name === d.product_name && p.category === d.category) || catProducts[0];
    const activeWf = (activeProdObj && activeProdObj.workflow_stages) ? activeProdObj.workflow_stages : ["Placed", "Cutting", "Stitching", "Ready", "Delivered"];
    const allAddons = state.data.addons || [];
    const measFields = CFG.MEASUREMENT_TEMPLATES[d.category] || CFG.MEASUREMENT_TEMPLATES["Blouse"];
    const bill = calcDraftBilling();
    const previewOrderCode = "KAL-" + (1001 + (state.data.orders || []).length);
    const sameDayCount = (state.data.orders || []).filter((o) => o.delivery_date === d.delivery_date && o.stage !== "Delivered").length;
    const pastMeas = d.customer ? (state.data.measurements || []).filter((m) => m.customer_id === d.customer.id) : [];

    const wsCheckItems = [
      { key: "saree_in_take", label: "Saree in Take: Yes" },
      { key: "front_open", label: "Front Open" },
      { key: "short", label: "Short Sleeve" },
      { key: "frills_34", label: "3-4 Frills" },
      { key: "masur_blouse", label: "Masur Blouse: Yes" },
      { key: "back_open", label: "Back Open" },
      { key: "elbow", label: "Elbow Sleeve" },
      { key: "small_puff", label: "Small Puff" },
      { key: "piping_self", label: "Piping Self" },
      { key: "side_zip", label: "Side Zip" },
      { key: "middle", label: "Middle Sleeve" },
      { key: "bahubali_puff", label: "Bahubali Puff" },
      { key: "dori", label: "Dori" },
      { key: "cup_size", label: "Cup Size (Padded)" },
      { key: "three_four", label: "3/4 Sleeve" },
      { key: "whatsapp", label: "Whatsap Ref" },
      { key: "full", label: "Full Sleeve" },
      { key: "photo", label: "Photo Ref" }
    ];
    const checkedWsCount = wsCheckItems.filter((x) => wm[x.key]).length;

    el.innerHTML = `
      <!-- Clear 4-Step Quick Navigation Bar -->
      <div class="order-step-nav">
        <a href="#sec-step1" class="step-tag"><span class="step-num">1</span> Customer & Delivery</a>
        <span style="color:var(--gold);">→</span>
        <a href="#sec-step2" class="step-tag"><span class="step-num">2</span> Products & Add-ons</a>
        <span style="color:var(--gold);">→</span>
        <a href="#sec-step3" class="step-tag"><span class="step-num">3</span> Workshop Specs & Measurements</a>
        <span style="color:var(--gold);">→</span>
        <span class="step-tag" style="background:var(--gold-soft);"><span class="step-num">4</span> Bill & Master PDF</span>
        <span style="margin-left:auto; font-size:12px; color:var(--muted);">Drafting Order: <strong style="color:var(--red-dark);">${esc(previewOrderCode)}</strong></span>
      </div>

      <div class="order-workspace">
        <div>
          <!-- STEP 1: CUSTOMER & DELIVERY SCHEDULE (Unified for High Clarity!) -->
          <div id="sec-step1" class="card">
            <div class="section-head crimson">
              <span>① Customer Details & Delivery Date</span>
              <span style="font-size:12px;">Order No: <strong>${esc(previewOrderCode)}</strong></span>
            </div>
            <div class="grid-3">
              <div class="field"><label>Mobile Number (10 digits) *</label><input id="q-phone" type="tel" maxlength="14" placeholder="Type phone to auto-recall..." value="${esc(d.phone)}" /></div>
              <div class="field"><label>Customer Name *</label><input id="q-name" type="text" placeholder="Full Name" value="${esc(d.name)}" /></div>
              <div class="field"><label>Address / Area</label><input id="q-address" type="text" placeholder="e.g. Hanamkonda / Mancherial" value="${esc(d.address)}" /></div>
            </div>
            ${d.customer ? `<div style="display:flex; align-items:center; justify-content:space-between; background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:8px; padding:7px 12px; font-size:12.5px; color:var(--red-dark); font-weight:600; margin-bottom:10px;"><span>✓ Existing Customer Recalled: ${esc(d.customer.name)} (${(state.data.orders || []).filter((o) => o.customer_id === d.customer.id).length} Past Orders)</span><button type="button" id="q-clear-cust" class="btn btn-outline btn-xs">Clear</button></div>` : ""}

            <div style="border-top:1px dashed var(--gold-border); margin-top:8px; padding-top:10px;">
              <div class="grid-4">
                <div class="field"><label>Order Date</label><input id="q-order-date" type="date" value="${esc(d.order_date)}" /></div>
                <div class="field"><label>Custom Delivery Date *</label><input id="q-due-date" type="date" value="${esc(d.delivery_date)}" /></div>
                <div class="field"><label>Due Time (Optional)</label><input id="q-due-time" type="time" value="${esc(d.due_time)}" /></div>
                <div class="field"><label>Order Received By (Slip)</label><input id="q-ws-receby" type="text" value="${esc(wm.ord_rece_by)}" placeholder="e.g. Madhuri / Saritha" /></div>
              </div>
              <div class="grid-2">
                <div class="field" style="margin-bottom:0;"><label>Delivery Schedule Preset</label><select id="q-schedule">${CFG.DELIVERY_SCHEDULES.map((s) => `<option value="${esc(s.id)}" ${d.schedule === s.id ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select></div>
                <div class="field" style="margin-bottom:0;"><label>Express / Delivery Charge (₹)</label><input id="q-deliv-charge" type="number" min="0" value="${esc(d.delivery_charge)}" /></div>
              </div>
              ${sameDayCount > 0 ? `<div class="warn-banner" style="${sameDayCount >= CFG.DAILY_CAPACITY_LIMIT ? "background:var(--danger-bg); border-color:#FECACA; color:var(--danger);" : ""}">📌 Shop Load on <strong>${esc(d.delivery_date)}</strong>: ${sameDayCount} active order(s) already due on this date.</div>` : ""}
            </div>
          </div>

          <!-- STEP 2: PRODUCTS & EDITABLE ADD-ONS -->
          <div id="sec-step2" class="card">
            <div class="section-head">
              <span>② Products, Fixed Rates & Editable Add-ons</span>
              <span class="badge badge-vip">${d.cart_items.length} item(s) stacked</span>
            </div>

            <div class="grid-2">
              <div class="field"><label>Category</label><div class="inline-input-btn"><select id="q-category">${categories.map((c) => `<option value="${esc(c)}" ${d.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select><button type="button" id="btn-add-cat" class="btn btn-outline btn-sm">+ Cat</button></div></div>
              <div class="field"><label>Preset Product (Auto Rate & Boards)</label><div class="inline-input-btn"><select id="q-product">${catProducts.map((p) => `<option value="${esc(p.name)}" ${d.product_name === p.name ? "selected" : ""}>${esc(p.name)} — ${fmtMoney(p.rate)}</option>`).join("")}${!catProducts.length ? `<option value="${esc(d.category)}">${esc(d.category)} (Custom)</option>` : ""}</select><button type="button" id="btn-add-prod" class="btn btn-outline btn-sm">+ Prod</button></div></div>
            </div>
            <div class="route-mini">🧵 Workflow Route for <strong>${esc(d.product_name)}</strong>: ${activeWf.filter((x) => x !== "Delivered").join(" → ")}</div>

            <div class="grid-3">
              <div class="field"><label>Quantity</label><input id="q-qty" type="number" min="1" value="${esc(d.qty)}" /></div>
              <div class="field"><label>Rate (₹) — editable</label><input id="q-rate" type="number" min="0" value="${esc(d.rate)}" /></div>
              <div class="field"><label>Item Subtotal</label><input type="text" readonly value="${fmtMoney((Number(d.qty) || 1) * (Number(d.rate) || 0))}" style="background:#FAF6EE; font-weight:700;" /></div>
            </div>

            <!-- Minimizable Add-ons, Inline Price/Note Editor & Photos -->
            <div style="border:1px solid var(--gold-border); border-radius:10px; padding:10px 12px; margin-top:8px; background:#FFFDF8;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                <div style="font-size:13px; font-weight:700; color:var(--red-dark);">🎨 Add-ons (Pico, Fall, Lining), Color & Photos ${d.selected_addons.length ? `<span class="badge badge-vip" style="margin-left:6px;">${d.selected_addons.length} (${fmtMoney(d.selected_addons.reduce((s, a) => s + Number(a.rate || 0), 0))})</span>` : ""}</div>
                <button type="button" id="btn-toggle-addons" class="btn btn-outline btn-xs">${d.addons_minimized ? "＋ Expand Add-ons" : "− Minimize Add-ons"}</button>
              </div>
              ${!d.addons_minimized ? `
                <div style="margin-top:10px;">
                  <div class="grid-3" style="align-items:end;">
                    <div class="field"><label>Fabric Color</label><div style="display:flex; align-items:center; gap:8px;"><input id="q-color" type="color" value="${esc(d.fabric_color)}" style="width:46px; height:34px; padding:2px;" /><span style="font-size:11.5px; color:var(--muted); font-family:monospace;">${esc(d.fabric_color)}</span></div></div>
                    <div class="field" style="grid-column: span 2;"><label>Select Preset Add-on</label><div class="inline-input-btn"><select id="q-addon-select"><option value="">-- Choose Add-on --</option>${allAddons.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMoney(a.rate)})</option>`).join("")}</select><button type="button" id="btn-add-addon-preset" class="btn btn-primary btn-sm">+ New Preset</button></div></div>
                  </div>
                  <div style="margin:4px 0 9px; display:flex; gap:6px; flex-wrap:wrap; align-items:center;"><span style="font-size:11.5px; color:var(--muted); font-weight:600;">Quick Tap:</span>${allAddons.slice(0, 6).map((a) => `<button type="button" class="pill-btn" data-quick-addon="${esc(a.id)}">+ ${esc(a.name)} (${fmtMoney(a.rate)})</button>`).join("")}</div>
                  <div class="field">
                    <label>
                      <span>Selected Add-ons (Edit Price ₹ or Add Master Note Directly)</span>
                      <span style="font-size:11px; color:var(--gold-dark);">${d.selected_addons.length} active</span>
                    </label>
                    <div class="addon-edit-list">
                      ${d.selected_addons.length ? d.selected_addons.map((a, idx) => `
                        <div class="addon-edit-row">
                          <div class="addon-edit-name">✦ ${esc(a.name)}</div>
                          <div class="addon-price-wrap"><span>₹</span><input type="number" min="0" data-edit-addon-rate="${idx}" value="${esc(a.rate)}" /></div>
                          <input type="text" class="addon-note-input" data-edit-addon-note="${idx}" value="${esc(a.note || "")}" placeholder="Master note (e.g. wide gold piping)..." />
                          <button type="button" class="btn btn-danger btn-xs" data-rm-addon="${idx}">×</button>
                        </div>
                      `).join("") : `<div style="border:1px solid var(--border); border-radius:8px; padding:8px 10px; font-size:12px; color:var(--muted); background:#FFF;">No add-ons picked yet — tap a preset above or enter a custom one-time add-on below.</div>`}
                    </div>
                    <div class="custom-addon-bar">
                      <input id="q-oneoff-name" type="text" placeholder="Custom one-time add-on..." />
                      <input id="q-oneoff-rate" type="number" min="0" placeholder="₹ Price" />
                      <input id="q-oneoff-note" type="text" placeholder="Note for master (optional)..." />
                      <button type="button" id="btn-add-oneoff-addon" class="btn btn-gold btn-xs">+ Add</button>
                    </div>
                  </div>
                  <div style="display:flex; gap:12px; align-items:flex-start; flex-wrap:wrap; margin-top:8px;">
                    <div style="flex:1; min-width:190px;"><div style="font-size:11.5px; font-weight:600; color:var(--muted); margin-bottom:4px;">Cloth & Reference Photos</div><div class="photo-grid">${d.photos.map((src, i) => `<div class="photo-item"><img class="photo-thumb" src="${src}" alt="Cloth" data-zoom="${src}" /><button type="button" class="photo-del" data-del-qphoto="${i}">×</button></div>`).join("")}<label class="upload-box">📷 Add Photo<input id="q-photo-input" type="file" accept="image/*" multiple style="display:none;" /></label></div></div>
                    <div style="flex:1; min-width:190px;" class="field"><label>Notes for This Product</label><textarea id="q-item-notes" rows="2">${esc(d.item_notes)}</textarea></div>
                  </div>
                </div>
              ` : ""}
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; gap:10px; flex-wrap:wrap;">
              <span style="font-size:12px; color:var(--muted);">Need multiple items in one combined bill? Add this item and keep stacking.</span>
              <button type="button" id="btn-push-cart" class="btn btn-gold">➕ Add Product to Order</button>
            </div>

            ${d.cart_items.length ? `
              <div style="margin-top:12px; border-top:1.5px dashed var(--gold-border); padding-top:10px;">
                <div style="font-size:12px; font-weight:800; color:var(--red-dark); margin-bottom:6px;">COMBINED ORDER ITEMS (${d.cart_items.length})</div>
                ${d.cart_items.map((it, idx) => `<div class="cart-item-row"><div style="display:flex; align-items:center; gap:9px;"><div class="color-swatch" style="background:${esc(it.fabric_color)};"></div><div><strong>${idx + 1}. ${esc(it.product_name)}</strong> × ${it.qty} @ ${fmtMoney(it.rate)}${it.addons.length ? `<div style="font-size:11.5px; color:var(--muted);">Add-ons: ${it.addons.map((a) => `${esc(a.name)} (${fmtMoney(a.rate)})${a.note ? " — <em>" + esc(a.note) + "</em>" : ""}`).join(", ")}</div>` : ""}</div></div><div style="display:flex; align-items:center; gap:8px;"><strong style="color:var(--red-dark);">${fmtMoney(it.item_total)}</strong><button type="button" class="btn btn-danger btn-xs" data-rm-cart="${idx}">✕</button></div></div>`).join("")}
              </div>
            ` : ""}
          </div>

          <!-- STEP 3: WORK SHOP SLIP OPTIONS & JUVEE BODY MEASUREMENTS -->
          <div id="sec-step3" class="card">
            <div class="section-head">
              <span>③ Workshop Slip Details & Body Measurements (${esc(d.category)})</span>
              <div style="display:flex; gap:6px;">
                <button type="button" id="q-voice-btn" class="btn btn-outline btn-xs voice-btn">🎙️ Voice Note</button>
                <button type="button" id="btn-clear-meas" class="btn btn-outline btn-xs">Clear</button>
              </div>
            </div>

            <!-- Collapsible Physical WORK SHOP Checklist (Auto-Fills Master PDF!) -->
            <div style="border:1px solid var(--gold-border); border-radius:10px; padding:10px 12px; margin-bottom:13px; background:#FFFDF8;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                <div style="font-size:13px; font-weight:700; color:var(--red-dark);">
                  📋 WORK SHOP Slip Checkboxes & Neck/Hands Design Notes
                  ${checkedWsCount ? `<span class="badge badge-vip" style="margin-left:6px;">${checkedWsCount} ticked</span>` : ""}
                </div>
                <button type="button" id="btn-toggle-ws-opts" class="btn btn-outline btn-xs">${d.ws_opts_open ? "− Hide Slip Options" : "＋ Open Slip Checkboxes"}</button>
              </div>
              ${d.ws_opts_open ? `
                <div class="ws-check-grid">
                  ${wsCheckItems.map((item) => `
                    <label class="ws-chk-item">
                      <input type="checkbox" data-ws-chk="${esc(item.key)}" ${wm[item.key] ? "checked" : ""} />
                      <span>${esc(item.label)}</span>
                    </label>
                  `).join("")}
                </div>
                <div class="grid-4">
                  <div class="field"><label>Saree Colour</label><input id="q-ws-scol" value="${esc(wm.saree_colour)}" placeholder="e.g. Maroon Gold" /></div>
                  <div class="field"><label>Masur Blouse Colour</label><input id="q-ws-mcol" value="${esc(wm.masur_colour)}" placeholder="e.g. Red Silk" /></div>
                  <div class="field"><label>Model Name</label><input id="q-ws-model" value="${esc(wm.model)}" placeholder="e.g. Anarkali / Boat" /></div>
                  <div class="field"><label>Other Details</label><input id="q-ws-other" value="${esc(wm.other)}" placeholder="Extra detail..." /></div>
                </div>
                <div class="grid-3">
                  <div class="field" style="margin-bottom:0;"><label>FRONT NECK Sketch/Note</label><textarea id="q-ws-fneck" rows="2" placeholder="e.g. Round 6.5, piping">${esc(wm.front_neck_note)}</textarea></div>
                  <div class="field" style="margin-bottom:0;"><label>BACK NECK Sketch/Note</label><textarea id="q-ws-bneck" rows="2" placeholder="e.g. Deep U + Dori, Body 12.5">${esc(wm.back_neck_note)}</textarea></div>
                  <div class="field" style="margin-bottom:0;"><label>HANDS / SLEEVE Note</label><textarea id="q-ws-hands" rows="2" placeholder="e.g. Elbow, 3-4 Frills">${esc(wm.hands_note)}</textarea></div>
                </div>
              ` : `<div style="font-size:11.5px; color:var(--muted); margin-top:4px;">Expand to tick Saree in Take, Front/Back Open, Zip, Puff, Frills, and Front/Back Neck & Hands notes for the Master PDF.</div>`}
            </div>

            <!-- Juvee Body Measurements Grid -->
            <div class="grid-3">${measFields.map((f) => `<div class="field"><label>${esc(tLabel(f.key, f.label))}</label><input type="text" data-q-meas="${esc(f.key)}" value="${esc(d.measurements[f.key] || "")}" placeholder="${esc(f.placeholder || "")}" /></div>`).join("")}</div>
            ${d.category === "Blouse" ? `<div style="margin:6px 0 10px;"><button type="button" id="btn-calc-arm" class="btn btn-outline btn-sm">🧮 Calculate Arm Round</button></div>` : ""}
            <div class="grid-2"><div class="field"><label>Master / Stitching Notes</label><textarea id="q-fit-notes" rows="2">${esc(d.fitting_notes)}</textarea></div><div class="field"><label>Customer Permanent Style Preference</label><textarea id="q-style-notes" rows="2">${esc(d.style_notes)}</textarea></div></div>
            ${pastMeas.length ? `<div style="margin-top:12px; border-top:1px solid var(--border); padding-top:10px;"><div style="font-size:12.5px; font-weight:700; color:var(--red-dark); margin-bottom:6px;">Past Measurements (1-Click Recall)</div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Key Specs</th><th>Load</th></tr></thead><tbody>${pastMeas.slice(0, 5).map((m, idx) => `<tr><td>${esc(m.recorded_at)}</td><td>${esc(m.garment_type)}</td><td style="font-size:11.5px;">${Object.entries(m.specs || {}).filter(([, v]) => v).slice(0, 6).map(([k, v]) => `<b>${esc(k)}</b>: ${esc(v)}`).join(", ")}</td><td><button type="button" class="btn btn-outline btn-xs" data-load-past="${idx}">Load</button></td></tr>`).join("")}</tbody></table></div></div>` : ""}
          </div>
        </div>

        <!-- STEP 4: STICKY COMBINED BILL, MASTER PDF & INSTANT ACTIONS -->
        <aside class="sticky-billing">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;"><strong style="font-size:15.5px; color:var(--red-dark);">🧾 ④ Combined Bill</strong><span class="badge badge-vip">${d.cart_items.length || 1} Product${(d.cart_items.length || 1) > 1 ? "s" : ""}</span></div>
          ${d.cart_items.length ? `<div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin-bottom:8px; font-size:12px;">${d.cart_items.map((it, i) => `<div style="display:flex; justify-content:space-between; padding:2px 0;"><span>${i + 1}. ${esc(it.product_name)} ×${it.qty}</span><strong>${fmtMoney(it.item_total)}</strong></div>`).join("")}</div>` : `<div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:7px 10px; margin-bottom:8px; font-size:12px; color:var(--muted);">Active Draft: <strong>${esc(d.product_name)}</strong> ×${d.qty}</div>`}
          <div class="bill-row"><span>Products Total</span><strong id="b-prod">${fmtMoney(bill.prodTotal)}</strong></div>
          <div class="bill-row"><span>Add-ons Total</span><strong id="b-addons">${fmtMoney(bill.addonsTotal)}</strong></div>
          <div class="bill-row"><span>Delivery Charge</span><strong id="b-deliv">${fmtMoney(bill.delivery)}</strong></div>
          <div class="bill-row grand"><span>Grand Total</span><span id="b-grand">${fmtMoney(bill.grandTotal)}</span></div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Discount Type</label><select id="q-disc-type"><option value="Fixed" ${d.discount_type === "Fixed" ? "selected" : ""}>Fixed (₹)</option><option value="%" ${d.discount_type === "%" ? "selected" : ""}>Percent (%)</option></select></div>
            <div class="field"><label>Discount Value</label><input id="q-disc-val" type="number" min="0" value="${esc(d.discount_value)}" /></div>
          </div>
          <div class="bill-row" style="font-weight:700;"><span>Net Payable</span><strong id="b-net">${fmtMoney(bill.netTotal)}</strong></div>
          <div class="grid-2" style="margin-top:8px;">
            <div class="field"><label>Advance Paid (₹)</label><input id="q-advance" type="number" min="0" value="${esc(d.advance_paid)}" /></div>
            <div class="field"><label>Pay Method</label><select id="q-pay-method"><option value="UPI" ${d.payment_method === "UPI" ? "selected" : ""}>UPI</option><option value="Cash" ${d.payment_method === "Cash" ? "selected" : ""}>Cash</option><option value="Card" ${d.payment_method === "Card" ? "selected" : ""}>Card</option></select></div>
          </div>
          <div id="b-due-box" class="bill-due-box ${bill.balance <= 0 ? "paid" : ""}"><span>${bill.balance <= 0 ? "Fully Paid ✓" : "Balance Due"}</span><span id="b-balance">${fmtMoney(bill.balance)}</span></div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <button type="button" id="btn-save-wa" class="btn btn-primary btn-full" style="padding:10.5px;">💬 Save & WhatsApp Bill + Track</button>
            <button type="button" id="btn-save-pdf" class="btn btn-gold btn-full" style="padding:10px;">📄 Save & Download Master PDF</button>
            <button type="button" id="btn-save-print" class="btn btn-outline btn-full">🖨️ Save & Print Master Slip</button>
            <button type="button" id="btn-save-new" class="btn btn-outline btn-full">➕ Save & Create New Order</button>
            <div class="grid-2">
              <button type="button" id="btn-save-only" class="btn btn-outline btn-sm">💾 Save Only</button>
              <button type="button" id="btn-draft-pdf" class="btn btn-outline btn-sm" title="Download Workshop PDF preview before saving">👁️ Draft PDF</button>
            </div>
            <button type="button" id="btn-reset-form" class="btn btn-danger btn-xs btn-full">Clear Form</button>
          </div>
        </aside>
      </div>
    `;

    function refreshBillingUI() {
      const b = calcDraftBilling();
      $("b-prod").textContent = fmtMoney(b.prodTotal); $("b-addons").textContent = fmtMoney(b.addonsTotal);
      $("b-deliv").textContent = fmtMoney(b.delivery); $("b-grand").textContent = fmtMoney(b.grandTotal);
      $("b-net").textContent = fmtMoney(b.netTotal); $("b-balance").textContent = fmtMoney(b.balance);
      const box = $("b-due-box"); box.classList.toggle("paid", b.balance <= 0); box.firstElementChild.textContent = b.balance <= 0 ? "Fully Paid ✓" : "Balance Due";
    }

    $("q-phone").addEventListener("input", (e) => {
      d.phone = e.target.value;
      const digits = d.phone.replace(/\D/g, "").slice(-10);
      if (digits.length === 10) {
        const found = (state.data.customers || []).find((c) => String(c.phone).replace(/\D/g, "").slice(-10) === digits);
        if (found && (!d.customer || d.customer.id !== found.id)) {
          d.customer = found; d.name = found.name; d.address = found.address || ""; d.style_notes = found.style_notes || "";
          const prev = (state.data.measurements || []).find((m) => m.customer_id === found.id && m.garment_type === d.category) || (state.data.measurements || []).find((m) => m.customer_id === found.id);
          if (prev && prev.specs) d.measurements = { ...prev.specs };
          render(); showToast(`Recalled ${found.name}'s profile & measurements!`);
        }
      }
    });
    $("q-name").addEventListener("input", (e) => { d.name = e.target.value; });
    $("q-address").addEventListener("input", (e) => { d.address = e.target.value; });
    $("q-ws-receby").addEventListener("input", (e) => { wm.ord_rece_by = e.target.value; });
    if ($("q-clear-cust")) $("q-clear-cust").addEventListener("click", () => { d.customer = null; d.phone = ""; d.name = ""; d.address = ""; d.style_notes = ""; d.measurements = {}; render(); });
    $("q-schedule").addEventListener("change", (e) => { d.schedule = e.target.value; const sch = CFG.DELIVERY_SCHEDULES.find((s) => s.id === d.schedule); if (sch) { d.delivery_charge = sch.charge; if (sch.days !== null) d.delivery_date = todayStr(sch.days); } render(); });
    $("q-order-date").addEventListener("change", (e) => { d.order_date = e.target.value; });
    $("q-due-date").addEventListener("change", (e) => { d.delivery_date = e.target.value; d.schedule = "custom"; render(); });
    $("q-due-time").addEventListener("change", (e) => { d.due_time = e.target.value; });
    $("q-deliv-charge").addEventListener("input", (e) => { d.delivery_charge = Number(e.target.value) || 0; refreshBillingUI(); });
    $("q-category").addEventListener("change", (e) => { d.category = e.target.value; const fp = (state.data.products || []).find((p) => p.category === d.category); d.product_name = fp ? fp.name : d.category; d.rate = fp ? fp.rate : 0; render(); });
    $("q-product").addEventListener("change", (e) => { d.product_name = e.target.value; const prod = (state.data.products || []).find((p) => p.name === d.product_name && p.category === d.category); if (prod) d.rate = prod.rate; render(); });
    $("q-qty").addEventListener("input", (e) => { d.qty = Math.max(1, Number(e.target.value) || 1); render(); });
    $("q-rate").addEventListener("input", (e) => { d.rate = Number(e.target.value) || 0; refreshBillingUI(); });
    $("btn-add-cat").addEventListener("click", () => openQuickModal("category", null, (name) => { d.category = name; }));
    $("btn-add-prod").addEventListener("click", () => openQuickModal("product", null, (prod) => { d.category = prod.category; d.product_name = prod.name; d.rate = prod.rate; }));
    $("btn-toggle-addons").addEventListener("click", () => { d.addons_minimized = !d.addons_minimized; render(); });
    $("btn-toggle-ws-opts").addEventListener("click", () => { d.ws_opts_open = !d.ws_opts_open; render(); });

    if (d.ws_opts_open) {
      el.querySelectorAll("[data-ws-chk]").forEach((chk) => chk.addEventListener("change", () => { wm[chk.getAttribute("data-ws-chk")] = chk.checked; }));
      $("q-ws-scol").addEventListener("input", (e) => { wm.saree_colour = e.target.value; });
      $("q-ws-mcol").addEventListener("input", (e) => { wm.masur_colour = e.target.value; });
      $("q-ws-model").addEventListener("input", (e) => { wm.model = e.target.value; });
      $("q-ws-other").addEventListener("input", (e) => { wm.other = e.target.value; });
      $("q-ws-fneck").addEventListener("input", (e) => { wm.front_neck_note = e.target.value; });
      $("q-ws-bneck").addEventListener("input", (e) => { wm.back_neck_note = e.target.value; });
      $("q-ws-hands").addEventListener("input", (e) => { wm.hands_note = e.target.value; });
    }

    if (!d.addons_minimized) {
      $("q-color").addEventListener("input", (e) => { d.fabric_color = e.target.value; });
      $("q-addon-select").addEventListener("change", (e) => { const addon = (state.data.addons || []).find((a) => a.id === e.target.value); if (addon) { d.selected_addons.push({ name: addon.name, rate: Number(addon.rate) || 0, note: "" }); render(); } });
      el.querySelectorAll("[data-quick-addon]").forEach((b) => b.addEventListener("click", () => { const addon = (state.data.addons || []).find((a) => a.id === b.getAttribute("data-quick-addon")); if (addon) { d.selected_addons.push({ name: addon.name, rate: Number(addon.rate) || 0, note: "" }); render(); } }));
      el.querySelectorAll("[data-edit-addon-rate]").forEach((inp) => inp.addEventListener("input", () => { const idx = Number(inp.getAttribute("data-edit-addon-rate")); if (d.selected_addons[idx]) { d.selected_addons[idx].rate = Number(inp.value) || 0; refreshBillingUI(); } }));
      el.querySelectorAll("[data-edit-addon-note]").forEach((inp) => inp.addEventListener("input", () => { const idx = Number(inp.getAttribute("data-edit-addon-note")); if (d.selected_addons[idx]) d.selected_addons[idx].note = inp.value; }));
      $("btn-add-oneoff-addon").addEventListener("click", () => {
        const nm = $("q-oneoff-name").value.trim(); if (!nm) return showToast("Enter a custom add-on name first.");
        d.selected_addons.push({ name: nm, rate: Number($("q-oneoff-rate").value) || 0, note: $("q-oneoff-note").value.trim() });
        render(); showToast(`Added "${nm}" to this order!`);
      });
      el.querySelectorAll("[data-rm-addon]").forEach((b) => b.addEventListener("click", () => { d.selected_addons.splice(Number(b.getAttribute("data-rm-addon")), 1); render(); }));
      $("btn-add-addon-preset").addEventListener("click", () => openQuickModal("addon", null, (addon) => { d.selected_addons.push({ name: addon.name, rate: Number(addon.rate) || 0, note: "" }); }));
      $("q-item-notes").addEventListener("input", (e) => { d.item_notes = e.target.value; });
      $("q-photo-input").addEventListener("change", async (e) => {
        const files = Array.from(e.target.files || []); if (!files.length) return;
        showToast("Compressing & uploading photo(s)...");
        for (const file of files) { try { d.photos.push(await API.uploadPhoto(file, previewOrderCode, state.session)); } catch (err) { showToast("Upload error: " + err.message); } }
        render();
      });
      el.querySelectorAll("[data-del-qphoto]").forEach((b) => b.addEventListener("click", () => { d.photos.splice(Number(b.getAttribute("data-del-qphoto")), 1); render(); }));
      bindLightbox(el);
    }

    $("btn-push-cart").addEventListener("click", () => {
      const addonsTotal = d.selected_addons.reduce((s, a) => s + (Number(a.rate) || 0), 0), lineProd = (Number(d.qty) || 1) * (Number(d.rate) || 0);
      d.cart_items.push({ item_no: `${previewOrderCode}-${d.cart_items.length + 1}`, category: d.category, product_name: d.product_name, qty: Number(d.qty) || 1, rate: Number(d.rate) || 0, fabric_color: d.fabric_color, addons: [...d.selected_addons], addons_total: addonsTotal, item_total: lineProd + addonsTotal, notes: d.item_notes });
      d.selected_addons = []; d.item_notes = ""; d.qty = 1; render(); showToast("Product added to combined order!");
    });
    el.querySelectorAll("[data-rm-cart]").forEach((b) => b.addEventListener("click", () => { d.cart_items.splice(Number(b.getAttribute("data-rm-cart")), 1); render(); }));
    el.querySelectorAll("[data-q-meas]").forEach((inp) => inp.addEventListener("input", () => { d.measurements[inp.getAttribute("data-q-meas")] = inp.value; }));
    $("q-fit-notes").addEventListener("input", (e) => { d.fitting_notes = e.target.value; });
    $("q-style-notes").addEventListener("input", (e) => { d.style_notes = e.target.value; });
    setupVoiceButton($("q-voice-btn"), $("q-fit-notes"), (val) => { d.fitting_notes = val; });
    $("btn-clear-meas").addEventListener("click", () => { d.measurements = {}; render(); });
    if ($("btn-calc-arm")) $("btn-calc-arm").addEventListener("click", () => {
      const chest = parseFloat(d.measurements.center_chest || d.measurements.upper_chest), armhole = parseFloat(d.measurements.armhole);
      const est = armhole > 0 ? +(armhole * 2 + 1).toFixed(1) : (chest > 0 ? +(chest * 0.44).toFixed(1) : 0);
      if (est > 0) { d.measurements.arm_round = String(est); render(); showToast(`Calculated Arm Round: ${est} in`); } else showToast("Enter Upper/Center Chest or Armhole first.");
    });
    el.querySelectorAll("[data-load-past]").forEach((b) => b.addEventListener("click", () => { const m = pastMeas[Number(b.getAttribute("data-load-past"))]; if (m && m.specs) { d.measurements = { ...m.specs }; render(); showToast("Past measurements loaded!"); } }));
    $("q-disc-type").addEventListener("change", (e) => { d.discount_type = e.target.value; refreshBillingUI(); });
    $("q-disc-val").addEventListener("input", (e) => { d.discount_value = Number(e.target.value) || 0; refreshBillingUI(); });
    $("q-advance").addEventListener("input", (e) => { d.advance_paid = Number(e.target.value) || 0; refreshBillingUI(); });
    $("q-pay-method").addEventListener("change", (e) => { d.payment_method = e.target.value; });

    function buildDraftOrderObject() {
      const items = d.cart_items.length ? [...d.cart_items] : [{ item_no: `${previewOrderCode}-1`, category: d.category, product_name: d.product_name, qty: Number(d.qty) || 1, rate: Number(d.rate) || 0, fabric_color: d.fabric_color, addons: [...d.selected_addons], addons_total: d.selected_addons.reduce((s, a) => s + (Number(a.rate) || 0), 0), item_total: (Number(d.qty) || 1) * (Number(d.rate) || 0) + d.selected_addons.reduce((s, a) => s + (Number(a.rate) || 0), 0), notes: d.item_notes }];
      return {
        id: previewOrderCode, customer_name: d.name.trim() || "Walk-In Customer", customer_phone: d.phone,
        garment_type: items[0].category || d.category,
        garment_title: items.length === 1 ? `${items[0].product_name}${items[0].qty > 1 ? " ×" + items[0].qty : ""}` : `${items[0].product_name} + ${items.length - 1} more`,
        items, workflow_stages: activeWf, order_date: d.order_date, delivery_date: d.delivery_date, due_time: d.due_time,
        measurements: { ...d.measurements }, workshop_meta: { ...wm }, fitting_notes: d.fitting_notes.trim()
      };
    }

    function submitDraft(mode) {
      const cleanPhone = String(d.phone || "").replace(/\D/g, "").slice(-10);
      if (cleanPhone.length < 10 || !d.name.trim()) return showToast("Enter a valid 10-digit phone number and customer name.");
      const draftObj = buildDraftOrderObject();
      const b = calcDraftBilling();
      const saved = API.createOrderOptimistic(state.data, {
        customer_phone: cleanPhone, customer_name: d.name.trim(), customer_address: d.address.trim(), customer_style_notes: d.style_notes.trim(),
        garment_type: draftObj.garment_type, garment_title: draftObj.garment_title, items: draftObj.items,
        measurements: draftObj.measurements, workshop_meta: draftObj.workshop_meta,
        fitting_notes: d.fitting_notes.trim(), photos: [...d.photos], order_date: d.order_date,
        delivery_schedule: (CFG.DELIVERY_SCHEDULES.find((s) => s.id === d.schedule) || {}).label || "Custom Date",
        delivery_date: d.delivery_date, due_time: d.due_time, delivery_charge: b.delivery, discount_type: d.discount_type,
        discount_value: Number(d.discount_value) || 0, subtotal_products: b.prodTotal, subtotal_addons: b.addonsTotal,
        total_amount: b.netTotal, advance_paid: b.advance, payment_method: d.payment_method
      }, state.session, (err) => showToast("Sync queued: " + err.message));
      state.draft = makeFreshDraft();
      showToast(`Order ${saved.id} saved!`);
      if (mode === "wa") { window.open(buildWhatsAppLink(saved.customer_phone, orderBillMessage(saved)), "_blank"); setView("dashboard"); }
      else if (mode === "pdf") { setView("dashboard"); setTimeout(() => downloadMasterWorkshopPDF(saved), 150); }
      else if (mode === "print") { setView("dashboard"); setTimeout(() => printJobSlip(saved.id), 180); }
      else if (mode === "new") render();
      else setView("dashboard");
    }

    $("btn-save-wa").addEventListener("click", () => submitDraft("wa"));
    $("btn-save-pdf").addEventListener("click", () => submitDraft("pdf"));
    $("btn-save-print").addEventListener("click", () => submitDraft("print"));
    $("btn-save-new").addEventListener("click", () => submitDraft("new"));
    $("btn-save-only").addEventListener("click", () => submitDraft("only"));
    $("btn-draft-pdf").addEventListener("click", () => downloadMasterWorkshopPDF(buildDraftOrderObject()));
    $("btn-reset-form").addEventListener("click", () => { state.draft = makeFreshDraft(); render(); });
  }

  // 3. EDIT ORDER (Shows & Lets You Customize This Order's Exact Workflow Boards!)
  function openOrderEditor(orderId) {
    const order = (state.data.orders || []).find((o) => o.id === orderId);
    if (!order) return;
    state.editingOrderId = orderId; state.editTab = "edit"; state.editPhotos = [...(order.photos || [])];
    setView("edit-order", { editingOrderId: orderId });
  }

  function renderEditOrder(el) {
    const o = (state.data.orders || []).find((x) => x.id === state.editingOrderId);
    if (!o) return setView("dashboard");
    const customer = (state.data.customers || []).find((c) => c.id === o.customer_id) || {};
    const custOrders = (state.data.orders || []).filter((x) => x.customer_id === o.customer_id);
    const history = (state.data.measurements || []).filter((m) => m.customer_id === o.customer_id);
    const alterations = (state.data.alterations || []).filter((a) => a.order_id === o.id);
    const payments = (state.data.payments || []).filter((p) => p.order_id === o.id);
    const fields = CFG.MEASUREMENT_TEMPLATES[o.garment_type] || CFG.MEASUREMENT_TEMPLATES["Blouse"];
    const orderWf = getOrderWorkflow(o);
    const stageIdx = orderWf.indexOf(o.stage);
    const payStatus = o.payment_status || API.computePaymentStatus(o.total_amount, o.advance_paid);
    const trackUrl = getTrackingUrl(o.id);
    const masterStages = getMasterStages();

    el.innerHTML = `
      <div class="card-header">
        <div>
          <button class="btn btn-outline btn-xs" id="back-dash-btn" style="margin-bottom:6px;">← Dashboard</button>
          <h2 style="font-size:20px; font-weight:800; color:var(--red-dark);">Edit Order ${esc(o.id)} — ${esc(o.customer_name)}</h2>
          <div style="font-size:12.5px; color:var(--muted); margin-top:3px;">
            <span class="badge ${stageBadgeClass(o.stage)}">${esc(o.stage)}</span>
            ${o.ready_approval === "pending" ? `<span class="badge badge-pending" style="margin-left:5px;">⏳ Waiting Ready Approval</span>` : ""}
            ${isStaffDesk() ? `<span class="badge pay-${esc(payStatus)}" style="margin-left:5px;">Bill: ${esc(payStatus)}</span>` : ""}
            ${custOrders.length >= 2 ? `<span class="badge badge-vip" style="margin-left:5px;">★ VIP (${custOrders.length} Orders)</span>` : ""}
          </div>
        </div>
        <div style="display:flex; gap:7px; flex-wrap:wrap;">
          ${o.ready_approval === "pending" && isStaffDesk() ? `<button class="btn btn-success btn-sm" id="edit-review-ready-btn">📸 Review & Accept Ready</button>` : ""}
          <button class="btn btn-gold btn-sm" id="edit-copy-track">🔗 Share Track Link</button>
          <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${trackUrl}">👁️ Preview Tracker</a>
          <button class="btn btn-gold btn-sm" id="edit-pdf-slip">📄 Master PDF</button><button class="btn btn-outline btn-sm" id="edit-print-slip">🖨️ Print Slip</button>
          ${isStaffDesk() ? `<button class="btn btn-outline btn-sm" id="edit-print-inv">🧾 Invoice</button>` : ""}
          <button class="btn btn-primary btn-sm" id="edit-save-btn">✓ Save Changes</button>
        </div>
      </div>

      <!-- Custom Workflow Stage Stepper (Only Shows Active Stages for This Order!) -->
      <div class="stage-stepper">
        <div class="step-list">
          ${orderWf.map((st, idx) => `<button type="button" class="step-pill ${idx < stageIdx ? "done" : idx === stageIdx ? "current" : ""}" data-set-stage="${esc(st)}">${idx < stageIdx ? "✓ " : ""}${esc(tLabel(st, st))}</button>`).join("")}
        </div>
        <div style="font-size:11.5px; color:var(--muted);">
          ${Object.entries(o.stage_assignments || {}).map(([st, empName]) => `<span style="margin-right:8px;"><strong>${esc(st)}:</strong> ${esc(empName)}</span>`).join("") || "Assign masters as you move stages"}
        </div>
      </div>

      <div class="order-workspace">
        <div>
          <div class="card">
            <div class="section-head crimson"><span>👤 Customer, Delivery & Order Workflow Boards</span></div>
            <div class="grid-3">
              <div class="field"><label>Customer Name</label><input id="edit-name" value="${esc(o.customer_name)}" ${!isStaffDesk() ? "disabled" : ""} /></div>
              <div class="field"><label>Phone</label><input id="edit-phone" value="${esc(o.customer_phone)}" ${!isStaffDesk() ? "disabled" : ""} /></div>
              <div class="field"><label>Address</label><input id="edit-address" value="${esc(customer.address || o.customer_address || "")}" ${!isStaffDesk() ? "disabled" : ""} /></div>
            </div>
            <div class="grid-3">
              <div class="field"><label>Order Summary Title</label><input id="edit-title" value="${esc(o.garment_title)}" /></div>
              <div class="field"><label>Custom Delivery Date</label><input id="edit-delivery" type="date" value="${esc(o.delivery_date)}" /></div>
              <div class="field"><label>Due Time</label><input id="edit-due-time" type="time" value="${esc(o.due_time || "")}" /></div>
            </div>
            <div class="field"><label>Customer Style Preference</label><input id="edit-style-notes" value="${esc(customer.style_notes || "")}" /></div>

            ${isStaffDesk() ? `
              <div style="margin-top:8px; padding:9px 11px; background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px;">
                <div style="font-size:11px; font-weight:700; color:var(--red-dark); margin-bottom:4px;">CUSTOMIZE PRODUCTION BOARDS FOR THIS ORDER</div>
                <div class="wf-check-grid">
                  ${masterStages.map((st) => `<label class="wf-check-pill ${st.locked ? "locked" : ""}"><input type="checkbox" data-edit-wf="${esc(st.id)}" ${(st.locked || orderWf.includes(st.id)) ? "checked" : ""} ${st.locked ? "disabled" : ""} /><span>${esc(st.label)}</span></label>`).join("")}
                </div>
              </div>
            ` : ""}

            ${(o.items && o.items.length) ? `<div style="margin-top:10px; border-top:1px solid var(--border); padding-top:10px;"><div style="font-size:12px; font-weight:700; color:var(--red-dark); margin-bottom:6px;">PRODUCTS IN THIS ORDER</div>${o.items.map((it, i) => `<div class="cart-item-row"><div style="display:flex; align-items:center; gap:8px;"><div class="color-swatch" style="background:${esc(it.fabric_color || "#8B1E24")};"></div><div><strong>${i + 1}. ${esc(it.product_name)}</strong> × ${it.qty || 1}${(it.addons && it.addons.length) ? `<div style="font-size:11.5px; color:var(--muted);">Add-ons: ${it.addons.map((a) => `${esc(a.name)} (${fmtMoney(a.rate)})${a.note ? " — <em>" + esc(a.note) + "</em>" : ""}`).join(", ")}</div>` : ""}</div></div>${isStaffDesk() ? `<strong>${fmtMoney(it.item_total)}</strong>` : ""}</div>`).join("")}</div>` : ""}
          </div>

          <div class="card">
            <div class="section-head"><span>📏 Measurements (${esc(o.garment_type)})</span><div style="display:flex; gap:6px;"><button type="button" class="pill-btn ${state.editTab === "edit" ? "active" : ""}" id="tab-edit-meas">Edit Current</button><button type="button" class="pill-btn ${state.editTab === "history" ? "active" : ""}" id="tab-hist-meas">Past History (${history.length})</button></div></div>
            ${state.editTab === "edit" ? `
              <div class="grid-3">${fields.map((f) => { const origVal = (o.measurements && o.measurements[f.key]) || ""; return `<div class="field"><label><span>${esc(tLabel(f.key, f.label))}</span><span id="diff-${esc(f.key)}" style="font-size:10px; color:var(--amber);"></span></label><input type="text" data-edit-meas="${esc(f.key)}" data-orig="${esc(origVal)}" value="${esc(origVal)}" /></div>`; }).join("")}</div>
              <div class="field"><label>Stitching & Fit Notes <button type="button" id="edit-voice-btn" class="btn btn-outline btn-xs voice-btn">🎙️ Voice</button></label><textarea id="edit-fit-notes" rows="2">${esc(o.fitting_notes || "")}</textarea></div>
            ` : `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Garment</th><th>Specs</th><th>Notes</th></tr></thead><tbody>${history.length ? history.map((h) => `<tr><td>${esc(h.recorded_at)}</td><td>${esc(h.garment_type)}</td><td style="font-size:11.5px;">${Object.entries(h.specs || {}).filter(([, v]) => v).map(([k, v]) => `<b>${esc(k)}</b>: ${esc(v)}`).join(", ")}</td><td style="font-size:11.5px;">${esc(h.fit_notes)}</td></tr>`).join("") : `<tr><td colspan="4" style="color:var(--muted);">No measurement history yet.</td></tr>`}</tbody></table></div>`}
          </div>

          <div class="card">
            <div class="section-head"><span>✂️ Alteration & Adjustment Notes</span></div>
            <div style="display:flex; gap:8px; margin-bottom:10px;"><input id="new-alt-input" type="text" placeholder="e.g. Loosen right arm round..." style="flex:1; padding:8px 10px; border:1px solid var(--border); border-radius:7px;" /><button type="button" id="add-alt-btn" class="btn btn-primary btn-sm">+ Add</button></div>
            ${alterations.length ? alterations.map((a) => `<div style="display:flex; justify-content:space-between; align-items:center; padding:7px 10px; border:1px solid var(--border); border-radius:8px; margin-bottom:6px; background:${a.resolved ? "#EBF9F1" : "#FFF"};"><label style="display:flex; align-items:center; gap:8px; text-decoration:${a.resolved ? "line-through" : "none"};"><input type="checkbox" data-toggle-alt="${esc(a.id)}" ${a.resolved ? "checked" : ""} /><span>${esc(a.notes)}</span></label><span style="font-size:11px; color:var(--muted);">${esc(a.trial_date)}</span></div>`).join("") : `<p style="font-size:12px; color:var(--muted);">No notes yet.</p>`}
          </div>
        </div>

        <div>
          ${o.finished_photo ? `<div class="card"><div class="section-head"><span>📸 Finished Garment Photo</span><span class="badge ${o.ready_approval === "approved" ? "pay-Paid" : "badge-pending"}">${o.ready_approval === "approved" ? "Approved ✓" : "Pending Review"}</span></div><img src="${o.finished_photo}" alt="Finished" data-zoom="${o.finished_photo}" style="width:100%; max-height:220px; object-fit:cover; border-radius:9px; border:1.5px solid var(--gold); cursor:pointer;" />${o.ready_note ? `<div style="font-size:12px; color:var(--muted); margin-top:6px;">${esc(o.ready_note)}</div>` : ""}</div>` : ""}
          <div class="card">
            <div class="section-head crimson"><span>📷 Cloth Photos & Live Track QR</span></div>
            <div style="display:flex; gap:10px; align-items:center; margin-bottom:10px;"><img class="qr-preview" src="${qrImgUrl(trackUrl)}" alt="QR" /><div style="font-size:12px; color:var(--muted);">Customers can scan this QR or open the shared tracking link.</div></div>
            <div class="photo-grid">${state.editPhotos.map((src, i) => `<div class="photo-item"><img class="photo-thumb" src="${src}" alt="Photo" data-zoom="${src}" /><button type="button" class="photo-del" data-del-ephoto="${i}">×</button></div>`).join("")}<label class="upload-box">+ Add Photo<input id="edit-photo-input" type="file" accept="image/*" multiple style="display:none;" /></label></div>
          </div>
          ${isStaffDesk() ? `
            <div class="sticky-billing">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;"><strong style="font-size:15px; color:var(--red-dark);">💳 Billing & Payments</strong><span class="badge pay-${esc(payStatus)}">${esc(payStatus)}</span></div>
              <div class="bill-row"><span>Combined Total</span><strong>${fmtMoney(o.total_amount)}</strong></div>
              <div class="bill-row"><span>Total Paid</span><strong style="color:var(--success);">${fmtMoney(o.advance_paid)}</strong></div>
              <div class="bill-due-box ${Number(o.balance_due) <= 0 ? "paid" : ""}"><span>${Number(o.balance_due) <= 0 ? "Fully Paid ✓" : "Balance Due"}</span><span>${fmtMoney(o.balance_due)}</span></div>
              ${Number(o.balance_due) > 0 ? `<button type="button" id="edit-collect-btn" class="btn btn-pay btn-full" style="margin-bottom:8px; padding:10px;">₹ Collect Balance (${fmtMoney(o.balance_due)}) / Mark Paid</button>` : ""}
              ${payments.length ? `<div style="margin:10px 0; font-size:12px; border-top:1px solid var(--border); padding-top:8px;"><div style="font-weight:700; color:var(--muted); margin-bottom:5px;">PAYMENT HISTORY</div>${payments.map((p) => `<div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px dashed var(--border);"><span>${esc(p.paid_at)} • ${esc(p.method)}</span><strong>${fmtMoney(p.amount)}</strong></div>`).join("")}</div>` : ""}
              <a class="btn btn-wa btn-full" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, o.stage === "Ready" ? orderReadyMessage(o) : orderBillMessage(o))}">💬 Send WhatsApp Bill + Track Link</a>
            </div>
          ` : ""}
        </div>
      </div>
    `;

    $("back-dash-btn").addEventListener("click", () => setView("dashboard"));
    if ($("edit-review-ready-btn")) $("edit-review-ready-btn").addEventListener("click", () => openReviewReadyModal(o.id));
    $("edit-copy-track").addEventListener("click", () => copyTrackingLink(o.id));
    $("edit-pdf-slip").addEventListener("click", () => downloadOrderMasterPDF(o.id));
    $("edit-print-slip").addEventListener("click", () => printJobSlip(o.id));
    if ($("edit-print-inv")) $("edit-print-inv").addEventListener("click", () => printCustomerInvoice(o.id));
    $("tab-edit-meas").addEventListener("click", () => { state.editTab = "edit"; render(); });
    $("tab-hist-meas").addEventListener("click", () => { state.editTab = "history"; render(); });
    el.querySelectorAll("[data-edit-meas]").forEach((inp) => inp.addEventListener("input", () => { const k = inp.getAttribute("data-edit-meas"), orig = inp.getAttribute("data-orig"), diff = $("diff-" + k); if (inp.value.trim() !== orig) { inp.classList.add("edited"); if (diff) diff.textContent = orig ? `(was ${orig})` : "(new)"; } else { inp.classList.remove("edited"); if (diff) diff.textContent = ""; } }));
    if ($("edit-voice-btn")) setupVoiceButton($("edit-voice-btn"), $("edit-fit-notes"));
    el.querySelectorAll("[data-set-stage]").forEach((btn) => btn.addEventListener("click", () => handleStageChangeRequest(o.id, btn.getAttribute("data-set-stage"))));

    $("edit-save-btn").addEventListener("click", () => {
      const measurements = { ...(o.measurements || {}) };
      el.querySelectorAll("[data-edit-meas]").forEach((inp) => { measurements[inp.getAttribute("data-edit-meas")] = inp.value.trim(); });
      const wfChks = el.querySelectorAll("[data-edit-wf]");
      let newWf = o.workflow_stages;
      if (wfChks.length) { newWf = []; wfChks.forEach((chk) => { if (chk.checked) newWf.push(chk.getAttribute("data-edit-wf")); }); }
      API.updateOrderOptimistic(state.data, {
        id: o.id, customer_name: $("edit-name").value.trim(), customer_phone: $("edit-phone").value.trim(),
        customer_address: $("edit-address").value.trim(), customer_style_notes: $("edit-style-notes").value.trim(),
        garment_title: $("edit-title").value.trim(), delivery_date: $("edit-delivery").value, due_time: $("edit-due-time").value,
        workflow_stages: newWf, measurements, fitting_notes: $("edit-fit-notes") ? $("edit-fit-notes").value.trim() : o.fitting_notes, photos: state.editPhotos
      }, state.session, (err) => showToast("Sync queued: " + err.message));
      render(); showToast("Order & workflow updated!");
    });

    $("add-alt-btn").addEventListener("click", () => { const val = $("new-alt-input").value.trim(); if (!val) return; API.addAlterationOptimistic(state.data, o.id, val, state.session); render(); showToast("Note added"); });
    el.querySelectorAll("[data-toggle-alt]").forEach((chk) => chk.addEventListener("change", () => { API.toggleAlterationOptimistic(state.data, chk.getAttribute("data-toggle-alt"), chk.checked, state.session); render(); }));
    $("edit-photo-input").addEventListener("change", async (e) => { const files = Array.from(e.target.files || []); if (!files.length) return; showToast("Uploading..."); for (const file of files) state.editPhotos.push(await API.uploadPhoto(file, o.id, state.session)); render(); });
    el.querySelectorAll("[data-del-ephoto]").forEach((b) => b.addEventListener("click", () => { state.editPhotos.splice(Number(b.getAttribute("data-del-ephoto")), 1); render(); }));
    bindLightbox(el);
    if ($("edit-collect-btn")) $("edit-collect-btn").addEventListener("click", () => openSettleModal(o.id, null));
  }

  // 4. DYNAMIC CUSTOM PRODUCTION BOARD (Renders All Active Boards & Auto-Skips Unselected Stages Per Product!)
  function renderProductionBoard(el) {
    const boardStages = getMasterStages().filter((s) => s.id !== "Delivered");
    const employees = (state.data.staff || []).filter((s) => s.access_level !== "owner");
    let orders = (state.data.orders || []).filter((o) => o.stage !== "Delivered");

    if (state.session.access_level === "employee") {
      orders = orders.filter((o) => o.cutting_master === state.session.name || o.stitching_master === state.session.name || (o.stage_assignments && Object.values(o.stage_assignments).includes(state.session.name)) || (o.stage === "Placed" && !o.cutting_master));
    } else if (state.boardEmpFilter !== "All") {
      orders = orders.filter((o) => o.cutting_master === state.boardEmpFilter || o.stitching_master === state.boardEmpFilter || (o.stage_assignments && Object.values(o.stage_assignments).includes(state.boardEmpFilter)));
    }

    el.innerHTML = `
      ${buildApprovalsInboxHtml()}

      <div class="card-header">
        <div>
          <h2 style="font-size:19px; font-weight:800; color:var(--red-dark);">Workshop Production Board</h2>
          <p style="font-size:12.5px; color:var(--muted);">Orders follow ONLY their product's assigned boards (customize boards in <strong>Products & Add-ons</strong>). Unassigned boards are skipped automatically.</p>
        </div>
        ${isStaffDesk() ? `
          <div style="display:flex; gap:7px; flex-wrap:wrap;">
            <select id="board-emp-filter" class="btn btn-outline btn-sm">
              <option value="All">All Employees</option>
              ${employees.map((e) => `<option value="${esc(e.name)}" ${state.boardEmpFilter === e.name ? "selected" : ""}>${esc(e.name)} (${esc(e.role)})</option>`).join("")}
            </select>
            <button class="btn btn-outline btn-sm" id="board-customize-btn">⚙️ Customize Boards</button>
          </div>
        ` : ""}
      </div>

      <div class="kanban-scroll">
        <div class="kanban-grid">
          ${boardStages.map((stObj) => {
            const st = stObj.id;
            const items = orders.filter((o) => o.stage === st);
            return `
              <div class="kanban-col">
                <div class="kanban-col-head">
                  <span>${esc(tLabel(st, stObj.label))}</span>
                  <span class="badge ${stageBadgeClass(st)}">${items.length}</span>
                </div>
                ${items.map((o) => {
                  const nextSt = getNextStageForOrder(o);
                  const wf = getOrderWorkflow(o).filter((x) => x !== "Delivered");
                  const awaiting = o.ready_approval === "pending" && st !== "Ready";
                  const rejected = o.ready_approval === "rejected" && st !== "Ready";
                  const stageWorker = (o.stage_assignments && o.stage_assignments[st]) || (st === "Cutting" ? o.cutting_master : (st === "Stitching" ? o.stitching_master : ""));
                  return `
                    <div class="kanban-card ${awaiting ? "awaiting" : ""}">
                      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                        <strong style="font-size:11.5px; color:var(--muted);">${esc(o.id)}</strong>
                        ${isDelayRisk(o) ? `<span class="badge badge-risk">Urgent</span>` : ""}
                      </div>
                      <h4>${esc(o.garment_title)}</h4>
                      <div class="route-mini">${wf.map((s) => s === st ? `<u>${esc(s)}</u>` : esc(s)).join(" → ")}</div>
                      ${awaiting ? `<div style="margin:5px 0;"><span class="badge badge-pending">⏳ Waiting Owner/Desk Approval</span></div>` : ""}
                      ${rejected ? `<div style="margin:5px 0; font-size:11px; color:var(--danger); font-weight:600;">↩️ ${esc(o.ready_note || "Rework requested")}</div>` : ""}
                      ${o.finished_photo && (st === "Ready" || nextSt === "Ready") ? `<img src="${o.finished_photo}" alt="Finished" data-zoom="${o.finished_photo}" style="width:100%; height:86px; object-fit:cover; border-radius:7px; margin:5px 0; border:1px solid var(--gold-border); cursor:pointer;" />` : ""}
                      <div class="kanban-meta">
                        👤 ${esc(o.customer_name)}<br />
                        ${stageWorker ? `👷 Assigned: <strong>${esc(stageWorker)}</strong><br />` : ""}
                        📅 Due: <strong>${esc(o.delivery_date)}</strong>
                      </div>
                      <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        <button class="btn btn-outline btn-xs" data-open-order="${esc(o.id)}">Details</button>
                        ${awaiting
                          ? (isStaffDesk() ? `<button class="btn btn-success btn-xs" style="flex:1;" data-review-ready="${esc(o.id)}">✅ Review & Accept</button>` : `<button class="btn btn-outline btn-xs" style="flex:1;" disabled>Pending Review...</button>`)
                          : (nextSt ? `<button class="btn btn-primary btn-xs" style="flex:1;" data-advance="${esc(o.id)}" data-next="${esc(nextSt)}">${nextSt === "Ready" ? "📸 Ready →" : esc(tLabel(nextSt, nextSt)) + " →"}</button>` : "")}
                      </div>
                    </div>
                  `;
                }).join("") || `<p style="font-size:12px; color:var(--muted); text-align:center; padding:18px 0;">Empty</p>`}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;

    bindApprovalEvents(el);
    if ($("board-emp-filter")) $("board-emp-filter").addEventListener("change", (e) => { state.boardEmpFilter = e.target.value; render(); });
    if ($("board-customize-btn")) $("board-customize-btn").addEventListener("click", () => setView("catalog"));
    el.querySelectorAll("[data-open-order]").forEach((b) => b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-open-order"))));
    el.querySelectorAll("[data-advance]").forEach((b) => b.addEventListener("click", () => handleStageChangeRequest(b.getAttribute("data-advance"), b.getAttribute("data-next"))));
  }

  // 5. PRODUCTS, ADD-ONS & CUSTOM PRODUCTION BOARDS MANAGER
  function renderCatalog(el) {
    const products = state.data.products || [];
    const addons = state.data.addons || [];
    const masterStages = getMasterStages();

    el.innerHTML = `
      <!-- NEW: CUSTOMIZE PRODUCTION BOARDS (WORKFLOW STAGES) -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3>⚙️ Customize Production Boards (Workflow Stages)</h3>
            <p style="font-size:12px; color:var(--muted);">Create custom production boards (e.g., <em>Maggam / Work, Embroidery, Ironing & Finishing</em>). Then click <strong>✏️ Edit</strong> on any product below to choose which boards that design uses.</p>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          ${masterStages.map((st) => `
            <span class="addon-chip" style="${st.locked ? "background:#F4EFEA; border-color:var(--border);" : ""}">
              ${st.locked ? "🔒 " : "🧵 "}<strong>${esc(st.label)}</strong>
              ${!st.locked ? `<button type="button" data-del-wf-stage="${esc(st.id)}" title="Remove custom board">×</button>` : ""}
            </span>
          `).join("")}
        </div>
        <form id="add-wf-stage-form" class="grid-3" style="align-items:end; max-width:740px;">
          <div class="field" style="margin-bottom:0;"><label>New Production Board Name *</label><input id="wf-new-label" required placeholder="e.g. Hand Embroidery, Dyeing, Piping" /></div>
          <div class="field" style="margin-bottom:0;"><label>Preferred Employee Role Hint</label><input id="wf-new-hint" placeholder="e.g. Karigar, Tailor, Helper" /></div>
          <button type="submit" class="btn btn-primary btn-sm" style="height:36px;">+ Add Production Board</button>
        </form>
      </div>

      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <div class="card-header">
            <h3>🏷️ Preset Products & Assigned Boards (${products.length})</h3>
            <div style="display:flex; gap:6px;"><button class="btn btn-outline btn-sm" id="cat-add-category">+ Category</button><button class="btn btn-primary btn-sm" id="cat-add-product">+ Add Product</button></div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Product & Custom Boards</th><th>Rate</th>${isOwner() ? "<th>Piece Wage</th>" : ""}<th>Actions</th></tr></thead>
              <tbody>
                ${products.map((p) => {
                  const wf = (p.workflow_stages || ["Placed", "Cutting", "Stitching", "Ready", "Delivered"]).filter((x) => x !== "Delivered");
                  return `
                    <tr>
                      <td>
                        <span class="badge stage-Placed" style="margin-right:4px;">${esc(p.category)}</span><strong>${esc(p.name)}</strong>
                        <div style="font-size:11px; color:var(--gold-dark); margin-top:3px;">🧵 ${wf.join(" → ")}</div>
                      </td>
                      <td><strong style="color:var(--red-dark);">${fmtMoney(p.rate)}</strong></td>
                      ${isOwner() ? `<td style="font-size:11.5px; color:var(--muted);">${fmtMoney(p.cutting_wage)} / ${fmtMoney(p.stitching_wage)}</td>` : ""}
                      <td><div style="display:flex; gap:5px;"><button class="btn btn-outline btn-xs" data-edit-prod="${esc(p.id)}">✏️ Edit</button><button class="btn btn-danger btn-xs" data-del-prod="${esc(p.id)}">✕</button></div></td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>✨ Preset Add-ons (Pico, Fall, Lining) (${addons.length})</h3>
            <button class="btn btn-primary btn-sm" id="cat-add-addon">+ Add Add-on</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Add-on Name</th><th>Fixed Rate</th><th>Actions</th></tr></thead>
              <tbody>
                ${addons.map((a) => `<tr><td><strong>${esc(a.name)}</strong></td><td><strong style="color:var(--red-dark);">${fmtMoney(a.rate)}</strong></td><td><div style="display:flex; gap:5px;"><button class="btn btn-outline btn-xs" data-edit-addon="${esc(a.id)}">✏️ Edit</button><button class="btn btn-danger btn-xs" data-del-addon="${esc(a.id)}">✕</button></div></td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $("add-wf-stage-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const added = API.addWorkflowStageOptimistic(state.data, { label: $("wf-new-label").value.trim(), role_hint: $("wf-new-hint").value.trim() }, state.session);
      if (added) { render(); showToast(`Board "${added.label}" added! Assign it to any product below.`); }
      else showToast("That board name already exists.");
    });
    el.querySelectorAll("[data-del-wf-stage]").forEach((b) => b.addEventListener("click", () => {
      API.deleteWorkflowStageOptimistic(state.data, b.getAttribute("data-del-wf-stage"), state.session);
      render(); showToast("Custom production board removed.");
    }));
    $("cat-add-category").addEventListener("click", () => openQuickModal("category"));
    $("cat-add-product").addEventListener("click", () => openQuickModal("product"));
    $("cat-add-addon").addEventListener("click", () => openQuickModal("addon"));
    el.querySelectorAll("[data-edit-prod]").forEach((b) => b.addEventListener("click", () => { const prod = products.find((p) => p.id === b.getAttribute("data-edit-prod")); if (prod) openQuickModal("product", prod); }));
    el.querySelectorAll("[data-del-prod]").forEach((b) => b.addEventListener("click", () => { API.deleteProductOptimistic(state.data, b.getAttribute("data-del-prod"), state.session); render(); showToast("Product removed"); }));
    el.querySelectorAll("[data-edit-addon]").forEach((b) => b.addEventListener("click", () => { const addon = addons.find((a) => a.id === b.getAttribute("data-edit-addon")); if (addon) openQuickModal("addon", addon); }));
    el.querySelectorAll("[data-del-addon]").forEach((b) => b.addEventListener("click", () => { API.deleteAddonOptimistic(state.data, b.getAttribute("data-del-addon"), state.session); render(); showToast("Add-on removed"); }));
  }

  // 6. CUSTOMERS
  function renderCustomers(el) {
    const q = state.searchQuery.toLowerCase();
    const customers = (state.data.customers || []).filter((c) => !q || c.name.toLowerCase().includes(q) || String(c.phone).includes(q) || String(c.address || "").toLowerCase().includes(q));
    const orders = state.data.orders || [];
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Customers Directory (${customers.length})</h3><button class="btn btn-primary btn-sm" id="cust-new-order-btn">+ New Order</button></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Customer & Phone</th><th>Address</th><th>Orders</th><th>Pending</th><th>Action</th></tr></thead>
            <tbody>
              ${customers.map((c) => {
                const cOrders = orders.filter((o) => o.customer_id === c.id);
                const pending = cOrders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
                return `<tr><td><strong>${esc(c.id)}</strong></td><td><strong>${esc(c.name)}</strong> ${cOrders.length >= 2 ? `<span class="badge badge-vip">VIP</span>` : ""}<br /><span style="font-size:11.5px; color:var(--muted);">+91 ${esc(c.phone)}</span></td><td style="font-size:12px;">${esc(c.address || "-")}</td><td><strong>${cOrders.length}</strong></td><td><strong style="color:${pending > 0 ? "var(--danger)" : "var(--success)"};">${fmtMoney(pending)}</strong></td><td><button class="btn btn-outline btn-xs" data-quick-for="${esc(c.id)}">+ Draft Order</button></td></tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    $("cust-new-order-btn").addEventListener("click", () => setView("quick-order"));
    el.querySelectorAll("[data-quick-for]").forEach((b) => b.addEventListener("click", () => {
      const cust = customers.find((c) => c.id === b.getAttribute("data-quick-for"));
      state.draft = makeFreshDraft();
      if (cust) { state.draft.customer = cust; state.draft.phone = cust.phone; state.draft.name = cust.name; state.draft.address = cust.address || ""; state.draft.style_notes = cust.style_notes || ""; const prev = (state.data.measurements || []).find((m) => m.customer_id === cust.id); if (prev && prev.specs) state.draft.measurements = { ...prev.specs }; }
      setView("quick-order");
    }));
  }

  // 7. EMPLOYEES & WAGES (3 PAY TYPES: HOURLY / MONTHLY SALARY / PIECE-RATE)
  function renderEmployees(el) {
    const staff = state.data.staff || [], products = state.data.products || [], curMonth = currentMonthKey();

    el.innerHTML = `
      ${buildApprovalsInboxHtml()}

      <div class="card">
        <div class="card-header">
          <div>
            <h3>🧑‍🤝‍🧑 Employees, Attendance & Wages (${esc(formatMonthLabel(curMonth))})</h3>
            <p style="font-size:12px; color:var(--muted);">Click any employee card: <strong>Monthly Staff</strong> opens Owner Tick-Box Attendance & Pro-Rata Report; <strong>Hourly Masters</strong> opens Check-In/Out Review Slots & Hours; <strong>Tailors</strong> opens Piece-Rate Work History.</p>
          </div>
          ${isOwner() ? `
            <div style="display:flex; gap:7px; flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" id="btn-manual-att">+ Log Master Shift</button>
              <button class="btn btn-primary btn-sm" id="btn-add-emp">+ Add Employee & Pay</button>
            </div>
          ` : ""}
        </div>

        <div class="kpi-grid">
          ${staff.map((s) => {
            const st = getEmployeeStats(s, curMonth);
            const ptBadge = s.pay_type === "hourly"
              ? `<span class="badge badge-hourly">⏱️ Hourly (${fmtMoney(s.hourly_rate)}/hr)</span>`
              : s.pay_type === "monthly"
                ? `<span class="badge badge-monthly">📅 Monthly (${fmtMoney(s.monthly_salary)}/mo)</span>`
                : `<span class="badge stage-Placed">🧵 Piece-Rate</span>`;

            const subSummary = s.pay_type === "monthly"
              ? `✅ Present: <strong>${st.daysPresent}</strong> / ${st.totalDaysInMonth} days • ❌ Absent: ${st.daysAbsent}<br />Daily Rate: ${fmtMoney(Math.round(st.dailyRate))}/day`
              : s.pay_type === "hourly"
                ? `📅 ${st.daysPresent} day(s) • <strong>${st.totalHours} net hrs</strong>${st.pendingSlots ? ` • <span style="color:var(--amber);">${st.pendingSlots} pending review</span>` : ""}`
                : `✂️ Cut: ${st.cutJobs.length} • 🧵 Stitch: ${st.stitchJobs.length}${st.netManual ? ` • 💰 Adj: ${st.netManual >= 0 ? "+" : "−"}${fmtMoney(Math.abs(st.netManual))}` : ""}`;

            return `
              <div class="kpi-card clickable" data-open-emp="${esc(s.id)}">
                <div class="kpi-top">
                  <span class="kpi-label" style="color:var(--red-dark); font-size:13.5px;">${esc(s.name)}</span>
                  <span class="badge badge-vip">${esc(s.role)}</span>
                </div>
                <div style="margin:4px 0 6px;">${ptBadge}</div>
                <div class="kpi-value">${isOwner() ? fmtMoney(st.totalEarned) : (s.pay_type === "hourly" ? `${st.totalHours} hrs` : s.pay_type === "monthly" ? `${st.daysPresent} days` : `${st.assignedOrders.length} Jobs`)}</div>
                <div class="kpi-sub">${subSummary}</div>
                <div style="display:flex; gap:5px; margin-top:10px; flex-wrap:wrap;" onclick="event.stopPropagation()">
                  <button class="btn btn-gold btn-xs" data-view-profile="${esc(s.id)}">${s.pay_type === "monthly" ? "☑️ Tick Attendance" : "📋 Profile & Report"}</button>
                  ${isOwner() ? `<button class="btn btn-outline btn-xs" data-edit-emp="${esc(s.id)}">✏️ Edit</button>` : ""}
                  ${isOwner() && s.id !== state.session.id ? `<button class="btn btn-danger btn-xs" data-del-emp="${esc(s.id)}">Remove</button>` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      ${isOwner() ? `
        <div class="card">
          <div class="card-header"><div><h3>⚙️ Preset Piece-Rate Wage Chart (For Piece-Rate Tailors)</h3></div></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Category</th><th>Product</th><th>Customer Rate</th><th>Cutting Piece Wage</th><th>Stitching Piece Wage</th><th>Edit</th></tr></thead>
              <tbody>
                ${products.map((p) => `<tr><td><span class="badge stage-Placed">${esc(p.category)}</span></td><td><strong>${esc(p.name)}</strong></td><td>${fmtMoney(p.rate)}</td><td><strong>${fmtMoney(p.cutting_wage)}</strong></td><td><strong>${fmtMoney(p.stitching_wage)}</strong></td><td><button class="btn btn-outline btn-xs" data-edit-wage-prod="${esc(p.id)}">✏️ Edit</button></td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}
    `;

    bindApprovalEvents(el);
    if ($("btn-add-emp")) $("btn-add-emp").addEventListener("click", () => openQuickModal("employee"));
    if ($("btn-manual-att")) $("btn-manual-att").addEventListener("click", () => openHourlySlotReviewModal(null, null));
    el.querySelectorAll("[data-open-emp], [data-view-profile]").forEach((btn) => btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-open-emp") || btn.getAttribute("data-view-profile");
      state.empProfileMonth = currentMonthKey();
      setView("employee-profile", { selectedEmpId: id });
    }));
    el.querySelectorAll("[data-edit-emp]").forEach((b) => b.addEventListener("click", () => { const emp = staff.find((x) => x.id === b.getAttribute("data-edit-emp")); if (emp) openQuickModal("employee", emp); }));
    el.querySelectorAll("[data-del-emp]").forEach((b) => b.addEventListener("click", () => { API.deleteStaffOptimistic(state.data, b.getAttribute("data-del-emp"), state.session); render(); showToast("Employee removed"); }));
    el.querySelectorAll("[data-edit-wage-prod]").forEach((b) => b.addEventListener("click", () => { const prod = products.find((p) => p.id === b.getAttribute("data-edit-wage-prod")); if (prod) openQuickModal("product", prod); }));
  }

  // 7B. EMPLOYEE PROFILE (MONTHLY TICK-BOX CALENDAR FOR DESKERS/HELPERS + HOURLY REVIEW SLOTS FOR MASTERS + WORK HISTORY)
  function openEditWorkerAdjustmentModal(emp, existing = null) {
    const isEdit = Boolean(existing);
    $("quick-modal-title").textContent = isEdit ? `Edit Money Entry — ${emp.name}` : `Add Manual Money / Advance — ${emp.name}`;
    $("quick-modal-body").innerHTML = `
      <form id="qm-adj-form">
        <div class="grid-2">
          <div class="field">
            <label>Entry Type *</label>
            <select id="wad-type">
              <option value="add" ${(!existing || existing.type !== "deduct") ? "selected" : ""}>➕ Add Money / Extra Wage / Bonus</option>
              <option value="deduct" ${existing && existing.type === "deduct" ? "selected" : ""}>➖ Deduct / Cash Advance Paid</option>
            </select>
          </div>
          <div class="field"><label>Date *</label><input id="wad-date" type="date" required value="${esc(existing ? existing.date : todayStr(0))}" /></div>
        </div>
        <div class="field"><label>Amount (₹) *</label><input id="wad-amt" type="number" min="1" required value="${esc(existing ? existing.amount : "")}" placeholder="e.g. 500" /></div>
        <div class="field"><label>Reason / Work Note *</label><input id="wad-note" type="text" required value="${esc(existing ? existing.note : "")}" placeholder="e.g. Maggam work KAL-1008, Extra stitching, Cash advance" /></div>
        <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">${isEdit ? "Update Entry" : "Save Money Entry"}</button>
      </form>
    `;
    $("quick-modal").classList.add("open");
    $("qm-adj-form").addEventListener("submit", (e) => {
      e.preventDefault();
      API.saveWorkerAdjustmentOptimistic(state.data, {
        id: existing ? existing.id : undefined,
        employee_id: emp.id, employee_name: emp.name,
        date: $("wad-date").value, type: $("wad-type").value,
        amount: Number($("wad-amt").value) || 0, note: $("wad-note").value.trim()
      }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("quick-modal").classList.remove("open");
      render();
      showToast(isEdit ? "Money entry updated!" : "Money entry added to worker ledger!");
    });
  }

  function openEditOrderWageModal(order, emp) {
    const resolved = API.resolveOrderWages(order, state.data.products || []);
    $("quick-modal-title").textContent = `Edit Piece Wage — ${order.id}`;
    $("quick-modal-body").innerHTML = `
      <div style="background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px; padding:9px 11px; margin-bottom:12px; font-size:12.5px;">
        <strong>${esc(order.garment_title)}</strong> • Customer: ${esc(order.customer_name)}<br />
        <span style="color:var(--muted);">Assigned Employee: <strong>${esc(emp.name)}</strong></span>
      </div>
      <form id="qm-ordwage-form">
        <div class="grid-2">
          <div class="field"><label>Cutting Piece Wage (₹)</label><input id="ow-cut" type="number" min="0" value="${esc(resolved.cutting)}" /></div>
          <div class="field"><label>Stitching Piece Wage (₹)</label><input id="ow-stitch" type="number" min="0" value="${esc(resolved.stitching)}" /></div>
        </div>
        <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">Update Order Piece Wage</button>
      </form>
    `;
    $("quick-modal").classList.add("open");
    $("qm-ordwage-form").addEventListener("submit", (e) => {
      e.preventDefault();
      API.updateOrderPieceWageOptimistic(state.data, {
        order_id: order.id, cutting_wage_total: Number($("ow-cut").value) || 0, stitching_wage_total: Number($("ow-stitch").value) || 0
      }, state.session, (err) => showToast("Sync queued: " + err.message));
      $("quick-modal").classList.remove("open");
      render();
      showToast(`Updated piece wage for ${order.id}!`);
    });
  }

  function renderEmployeeProfile(el) {
    const emp = (state.data.staff || []).find((s) => s.id === state.selectedEmpId);
    if (!emp) return setView("employees");

    const monthSet = new Set([currentMonthKey()]);
    (state.data.attendance || []).forEach((a) => { if (a.date && a.date.length >= 7) monthSet.add(a.date.slice(0, 7)); });
    (state.data.orders || []).forEach((o) => { const d = o.order_date || o.created_at; if (d && d.length >= 7) monthSet.add(d.slice(0, 7)); });
    (state.data.worker_adjustments || []).forEach((w) => { if (w.date && w.date.length >= 7) monthSet.add(w.date.slice(0, 7)); });
    const monthOptions = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

    const stats = getEmployeeStats(emp, state.empProfileMonth);
    const today = todayStr(0);

    const [yr, mo] = state.empProfileMonth.split("-").map(Number);
    const monthDays = [];
    for (let day = 1; day <= stats.totalDaysInMonth; day++) {
      const dateStr = `${yr}-${String(mo).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const wd = new Date(yr, mo - 1, day).toLocaleDateString("en-IN", { weekday: "short" });
      monthDays.push({ day, wd, dateStr, isPresent: stats.presentDates.has(dateStr), isToday: dateStr === today, isFuture: dateStr > today });
    }

    el.innerHTML = `
      <div class="card-header">
        <div>
          <button class="btn btn-outline btn-xs" id="back-emp-btn" style="margin-bottom:6px;">← All Employees</button>
          <h2 style="font-size:21px; font-weight:800; color:var(--red-dark);">${esc(emp.name)} — Monthly Report & Wages</h2>
          <div style="font-size:12.5px; color:var(--muted); margin-top:3px;">
            <span class="badge badge-vip">${esc(emp.role)}</span>
            ${emp.pay_type === "monthly" ? `<span class="badge badge-monthly" style="margin-left:5px;">Monthly Package: ${fmtMoney(emp.monthly_salary)}/mo</span>` : ""}
            ${emp.pay_type === "hourly" ? `<span class="badge badge-hourly" style="margin-left:5px;">Hourly: ${fmtMoney(emp.hourly_rate)}/hr • ${emp.lunch_break_mins}m lunch</span>` : ""}
            ${emp.pay_type === "piece_rate" ? `<span class="badge stage-Placed" style="margin-left:5px;">Piece-Rate</span>` : ""}
          </div>
        </div>
        <div style="display:flex; gap:7px; align-items:center; flex-wrap:wrap;">
          <select id="emp-month-select" class="btn btn-outline btn-sm">${monthOptions.map((m) => `<option value="${esc(m)}" ${m === state.empProfileMonth ? "selected" : ""}>${esc(formatMonthLabel(m))}</option>`).join("")}</select>
          ${isOwner() ? `<button class="btn btn-gold btn-sm" id="emp-add-money-btn">💰 + Add / Deduct Money</button>` : ""}
          ${isOwner() && emp.pay_type === "hourly" ? `<button class="btn btn-outline btn-sm" id="emp-log-shift-btn">+ Log Shift</button>` : ""}
          ${isOwner() ? `<button class="btn btn-outline btn-sm" id="emp-edit-profile-btn">✏️ Edit Pay/Role</button>` : ""}
          <button class="btn btn-primary btn-sm" id="emp-print-report-btn">🖨️ Print Monthly Report</button>
        </div>
      </div>

      <!-- MONTHLY SUMMARY CARDS -->
      <div class="kpi-grid">
        ${emp.pay_type === "monthly" ? `
          <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Days Present</span><span>✅</span></div><div class="kpi-value" style="color:var(--success);">${stats.daysPresent} / ${stats.totalDaysInMonth}</div><div class="kpi-sub">Absent so far: <strong>${stats.daysAbsent}</strong> day(s)</div></div>
          <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Pro-Rata Base Pay</span><span>📅</span></div><div class="kpi-value">${fmtMoney(stats.baseEarned)}</div><div class="kpi-sub">${stats.daysPresent} days × ${fmtMoney(Math.round(stats.dailyRate))}/day</div></div>
        ` : emp.pay_type === "hourly" ? `
          <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Days Present / Hours</span><span>⏱️</span></div><div class="kpi-value">${stats.totalHours} hrs</div><div class="kpi-sub">Present: ${stats.daysPresent}d • Absent: ${stats.daysAbsent}d</div></div>
          <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Base Hourly Wage</span><span>✂️</span></div><div class="kpi-value">${fmtMoney(stats.baseEarned)}</div><div class="kpi-sub">Rate: ${fmtMoney(emp.hourly_rate)}/hr</div></div>
        ` : `
          <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Garments Completed</span><span>🧵</span></div><div class="kpi-value">${stats.assignedOrders.length}</div><div class="kpi-sub">Stitching: <strong>${stats.stitchJobs.length}</strong> • Cutting: <strong>${stats.cutJobs.length}</strong></div></div>
          <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Auto Piece-Rate Wage</span><span>✂️</span></div><div class="kpi-value">${fmtMoney(stats.baseEarned)}</div><div class="kpi-sub">From preset wage chart</div></div>
        `}
        ${isOwner() || state.session.id === emp.id ? `
          <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Manual Money / Advances</span><span>🧾</span></div><div class="kpi-value" style="color:${stats.netManual >= 0 ? "var(--info)" : "var(--danger)"};">${stats.netManual >= 0 ? "+" : "−"}${fmtMoney(Math.abs(stats.netManual))}</div><div class="kpi-sub">Added: +${fmtMoney(stats.manualAdded)} • Deducted: −${fmtMoney(stats.manualDeducted)}</div></div>
          <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Net Monthly Payable</span><span>💰</span></div><div class="kpi-value" style="color:var(--success);">${fmtMoney(stats.totalEarned)}</div><div class="kpi-sub">Base + Manual − Advances</div></div>
        ` : ""}
      </div>

      <!-- NEW: EDITABLE MANUAL MONEY ADD / ADVANCE LEDGER (ALL WORKERS!) -->
      ${isOwner() || stats.adjustments.length ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>💰 Manual Money Additions, Bonuses & Advances (${esc(formatMonthLabel(state.empProfileMonth))})</h3>
              <p style="font-size:12px; color:var(--muted);">Add extra piece money (e.g., Maggam work, overtime, bonus) or record cash advances — fully editable anytime.</p>
            </div>
          </div>
          ${isOwner() ? `
            <form id="inline-money-form" class="grid-4" style="align-items:end; background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:10px; padding:10px 12px; margin-bottom:12px;">
              <div class="field" style="margin-bottom:0;">
                <label>Type</label>
                <select id="im-type">
                  <option value="add">➕ Add Money / Credit</option>
                  <option value="deduct">➖ Advance / Deduct</option>
                </select>
              </div>
              <div class="field" style="margin-bottom:0;"><label>Amount (₹) *</label><input id="im-amt" type="number" min="1" required placeholder="e.g. 500" /></div>
              <div class="field" style="margin-bottom:0;"><label>Note / Work Reason *</label><input id="im-note" type="text" required placeholder="e.g. Maggam blouse, Advance" /></div>
              <div style="display:flex; gap:6px;">
                <input id="im-date" type="date" value="${todayStr(0)}" style="width:128px; padding:7.5px 8px; border:1px solid var(--border); border-radius:8px; font-size:12px;" />
                <button type="submit" class="btn btn-primary btn-sm" style="flex:1;">+ Save</button>
              </div>
            </form>
          ` : ""}
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Type</th><th>Note / Reason</th><th>Amount</th>${isOwner() ? "<th>Actions</th>" : ""}</tr></thead>
              <tbody>
                ${stats.adjustments.length ? stats.adjustments.map((w) => `
                  <tr>
                    <td><strong>${esc(w.date)}</strong></td>
                    <td><span class="badge ${w.type === "deduct" ? "adj-badge-deduct" : "adj-badge-add"}">${w.type === "deduct" ? "− Advance / Deduct" : "+ Added Money"}</span></td>
                    <td>${esc(w.note || "-")}</td>
                    <td><strong style="color:${w.type === "deduct" ? "var(--danger)" : "var(--success)"};">${w.type === "deduct" ? "−" : "+"}${fmtMoney(w.amount)}</strong></td>
                    ${isOwner() ? `<td><div style="display:flex; gap:5px;"><button class="btn btn-outline btn-xs" data-edit-wad="${esc(w.id)}">✏️ Edit</button><button class="btn btn-danger btn-xs" data-del-wad="${esc(w.id)}">✕</button></div></td>` : ""}
                  </tr>
                `).join("") : `<tr><td colspan="5" style="text-align:center; padding:14px; color:var(--muted);">No manual money entries or advances recorded in ${esc(formatMonthLabel(state.empProfileMonth))}.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}

      <!-- MONTHLY SALARIED EMPLOYEES: OWNER DAILY TICK-BOX ATTENDANCE GRID -->
      ${emp.pay_type === "monthly" ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>☑️ Daily Attendance Tick-Box — ${esc(formatMonthLabel(state.empProfileMonth))}</h3>
              <p style="font-size:12px; color:var(--muted);">Tick = <strong>Present</strong> • Untick = <strong>Absent</strong>. Monthly salary (${fmtMoney(emp.monthly_salary)}) updates pro-rata automatically.</p>
            </div>
            ${isOwner() ? `<div style="display:flex; gap:6px; flex-wrap:wrap;"><button class="btn btn-success btn-xs" id="btn-tick-today">✓ Mark Today Present</button><button class="btn btn-outline btn-xs" id="btn-tick-elapsed">✓ Tick All Past Days</button></div>` : ""}
          </div>
          <div class="tick-cal-grid">
            ${monthDays.map((d) => `
              <label class="tick-day-card ${d.isPresent ? "present" : ""} ${d.isToday ? "today" : ""} ${d.isFuture ? "future" : ""}">
                <div><div style="font-weight:800; font-size:13px;">${d.day} ${esc(formatMonthLabel(state.empProfileMonth).split(" ")[0])}</div><div style="font-size:11px; opacity:0.8;">${esc(d.wd)} • ${d.isPresent ? "Present" : (d.isFuture ? "Upcoming" : "Absent")}</div></div>
                <input type="checkbox" data-tick-date="${esc(d.dateStr)}" ${d.isPresent ? "checked" : ""} ${!isOwner() ? "disabled" : ""} />
              </label>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <!-- HOURLY MASTERS: CHECK-IN / CHECK-OUT SLOTS -->
      ${emp.pay_type === "hourly" ? `
        <div class="card">
          <div class="card-header">
            <h3>🕒 Daily Check-In / Check-Out Slots — ${esc(formatMonthLabel(state.empProfileMonth))}</h3>
            <span style="font-size:12px; color:var(--muted);">Gross − ${emp.lunch_break_mins}m lunch = Net hrs</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Check-In</th><th>Check-Out</th><th>Gross</th><th>Lunch</th><th>Net Hours</th><th>Status</th>${isOwner() ? "<th>Wage</th><th>Actions</th>" : ""}</tr></thead>
              <tbody>
                ${stats.attendance.length ? stats.attendance.map((a) => {
                  const stBadge = a.status === "completed" ? `<span class="badge pay-Paid">Approved ✓</span>` : a.status === "checked_in" ? `<span class="badge badge-hourly">Working Now</span>` : a.status === "rejected" ? `<span class="badge pay-Unpaid">Rejected</span>` : `<span class="badge badge-pending">Slot For Review</span>`;
                  return `<tr><td><strong>${esc(a.date)}</strong></td><td>${esc(API.formatTime12(a.check_in))}</td><td>${a.check_out ? esc(API.formatTime12(a.check_out)) : "-"}</td><td>${a.gross_hours ? `${a.gross_hours}h` : "-"}</td><td>${a.check_out ? `${a.lunch_mins}m` : "-"}</td><td><strong style="color:var(--red-dark);">${a.net_hours ? `${a.net_hours} hrs` : "-"}</strong></td><td>${stBadge}</td>${isOwner() ? `<td><strong>${fmtMoney(a.wage_earned)}</strong></td><td><div style="display:flex; gap:5px;">${a.status === "pending_review" ? `<button class="btn btn-success btn-xs" data-quick-accept-slot="${esc(a.id)}">✓ Accept</button>` : ""}<button class="btn btn-outline btn-xs" data-edit-att="${esc(a.id)}">✏️</button><button class="btn btn-danger btn-xs" data-del-att="${esc(a.id)}">✕</button></div></td>` : ""}</tr>`;
                }).join("") : `<tr><td colspan="9" style="text-align:center; padding:18px; color:var(--muted);">No shifts logged in ${esc(formatMonthLabel(state.empProfileMonth))}.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}

      <!-- PREVIOUS WORKINGS / ASSIGNED ORDERS (WITH FIXED FUZZY PIECE WAGE + INLINE EDIT!) -->
      <div class="card">
        <div class="card-header"><h3>👗 Previous Workings & Assigned Orders (${stats.assignedOrders.length} in ${esc(formatMonthLabel(state.empProfileMonth))})</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Order ID</th><th>Customer</th><th>Garment(s)</th><th>Assigned Stages</th><th>Current Stage</th><th>Delivery</th><th>Finished Photo</th>${isOwner() && emp.pay_type === "piece_rate" ? "<th>Piece Wage</th>" : ""}</tr></thead>
            <tbody>
              ${stats.assignedOrders.length ? stats.assignedOrders.map((o) => {
                const stList = [];
                Object.entries(o.stage_assignments || {}).forEach(([k, v]) => { if (v === emp.name && !stList.includes(k)) stList.push(k); });
                if (o.cutting_master === emp.name && !stList.some(API.isCutStage)) stList.push("Cutting");
                if (o.stitching_master === emp.name && !stList.some(API.isStitchStage)) stList.push("Stitching");
                const pieceW = getOrderPieceWageForEmp(o, emp.name);
                return `
                  <tr>
                    <td><button class="btn btn-outline btn-xs" data-open-ord="${esc(o.id)}"><strong>${esc(o.id)}</strong></button></td>
                    <td>${esc(o.customer_name)}</td>
                    <td><strong>${esc(o.garment_title)}</strong></td>
                    <td>${stList.map((s) => `<span class="badge ${stageBadgeClass(s)}" style="margin-right:3px;">${esc(s)}</span>`).join("")}</td>
                    <td><span class="badge ${stageBadgeClass(o.stage)}">${esc(o.stage)}</span></td>
                    <td>${esc(o.delivery_date)}</td>
                    <td>${o.finished_photo ? `<img src="${o.finished_photo}" data-zoom="${o.finished_photo}" style="width:40px; height:40px; object-fit:cover; border-radius:6px; border:1px solid var(--gold); cursor:pointer;" />` : "-"}</td>
                    ${isOwner() && emp.pay_type === "piece_rate" ? `<td><div style="display:flex; align-items:center; gap:6px;"><strong style="color:var(--success);">${fmtMoney(pieceW)}</strong><button class="btn btn-outline btn-xs" data-edit-ord-wage="${esc(o.id)}" title="Edit Piece Wage for This Order">✏️</button></div></td>` : ""}
                  </tr>
                `;
              }).join("") : `<tr><td colspan="8" style="text-align:center; padding:18px; color:var(--muted);">No workshop orders assigned in ${esc(formatMonthLabel(state.empProfileMonth))}.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    bindLightbox(el);
    $("back-emp-btn").addEventListener("click", () => setView("employees"));
    $("emp-month-select").addEventListener("change", (e) => { state.empProfileMonth = e.target.value; render(); });
    if ($("emp-add-money-btn")) $("emp-add-money-btn").addEventListener("click", () => openEditWorkerAdjustmentModal(emp, null));
    if ($("emp-log-shift-btn")) $("emp-log-shift-btn").addEventListener("click", () => openHourlySlotReviewModal(null, emp));
    if ($("emp-edit-profile-btn")) $("emp-edit-profile-btn").addEventListener("click", () => openQuickModal("employee", emp));
    $("emp-print-report-btn").addEventListener("click", () => printEmployeeMonthlyReport(emp, state.empProfileMonth, stats));

    if ($("inline-money-form")) {
      $("inline-money-form").addEventListener("submit", (e) => {
        e.preventDefault();
        API.saveWorkerAdjustmentOptimistic(state.data, {
          employee_id: emp.id, employee_name: emp.name,
          date: $("im-date").value || todayStr(0), type: $("im-type").value,
          amount: Number($("im-amt").value) || 0, note: $("im-note").value.trim()
        }, state.session, (err) => showToast("Sync queued: " + err.message));
        render();
        showToast("Money entry saved!");
      });
    }
    el.querySelectorAll("[data-edit-wad]").forEach((b) => b.addEventListener("click", () => {
      const wad = (state.data.worker_adjustments || []).find((x) => x.id === b.getAttribute("data-edit-wad"));
      if (wad) openEditWorkerAdjustmentModal(emp, wad);
    }));
    el.querySelectorAll("[data-del-wad]").forEach((b) => b.addEventListener("click", () => {
      API.deleteWorkerAdjustmentOptimistic(state.data, b.getAttribute("data-del-wad"), state.session);
      render(); showToast("Entry removed");
    }));
    el.querySelectorAll("[data-edit-ord-wage]").forEach((b) => b.addEventListener("click", () => {
      const ord = (state.data.orders || []).find((x) => x.id === b.getAttribute("data-edit-ord-wage"));
      if (ord) openEditOrderWageModal(ord, emp);
    }));

    el.querySelectorAll("[data-tick-date]").forEach((chk) => chk.addEventListener("change", () => {
      API.toggleMonthlyDayAttendanceOptimistic(state.data, { employee: emp, date: chk.getAttribute("data-tick-date"), isPresent: chk.checked }, state.session);
      render(); showToast(`${emp.name} marked ${chk.checked ? "Present ✓" : "Absent"}`);
    }));
    if ($("btn-tick-today")) $("btn-tick-today").addEventListener("click", () => { API.toggleMonthlyDayAttendanceOptimistic(state.data, { employee: emp, date: todayStr(0), isPresent: true }, state.session); render(); showToast(`${emp.name} marked Present today!`); });
    if ($("btn-tick-elapsed")) $("btn-tick-elapsed").addEventListener("click", () => {
      monthDays.filter((d) => !d.isFuture && !d.isPresent).forEach((d) => API.toggleMonthlyDayAttendanceOptimistic(state.data, { employee: emp, date: d.dateStr, isPresent: true }, state.session));
      render(); showToast(`Marked all past days Present!`);
    });
    el.querySelectorAll("[data-quick-accept-slot]").forEach((b) => b.addEventListener("click", () => { API.saveAttendanceOptimistic(state.data, { id: b.getAttribute("data-quick-accept-slot"), status: "completed" }, state.session); render(); showToast("Shift approved!"); }));
    el.querySelectorAll("[data-edit-att]").forEach((b) => b.addEventListener("click", () => openHourlySlotReviewModal(b.getAttribute("data-edit-att"))));
    el.querySelectorAll("[data-del-att]").forEach((b) => b.addEventListener("click", () => { API.deleteAttendanceOptimistic(state.data, b.getAttribute("data-del-att"), state.session); render(); showToast("Shift removed"); }));
    el.querySelectorAll("[data-open-ord]").forEach((b) => b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-open-ord"))));
  }

  // 8. FINANCES
  function renderFinances(el) {
    const orders = state.data.orders || [], payments = state.data.payments || [], expenses = state.data.expenses || [];
    const monthly = computeMonthlyFinances();
    const selMonth = monthly.find((m) => m.month === state.financeMonth) || monthly[0] || { month: currentMonthKey(), ordersCount: 0, billed: 0, collected: 0, pending: 0, wages: 0, expenses: 0, netProfit: 0 };
    const maxCollected = Math.max(1, ...monthly.map((m) => m.collected));
    const unpaid = orders.filter((o) => Number(o.balance_due) > 0);

    el.innerHTML = `
      <div class="finance-hero">
        <div>
          <div class="label">Monthly Net Earnings • ${esc(formatMonthLabel(selMonth.month))}</div>
          <div class="big">${fmtMoney(selMonth.netProfit)}</div>
          <div style="margin-top:8px; display:flex; align-items:center; gap:8px;">
            <span style="font-size:12px; color:#F7D87C;">View Month:</span>
            <select id="fin-month-select" style="padding:5px 10px; border-radius:7px; border:1px solid var(--gold); background:#661217; color:#FFF; font-weight:600;">
              ${monthly.map((m) => `<option value="${esc(m.month)}" ${m.month === selMonth.month ? "selected" : ""}>${esc(formatMonthLabel(m.month))}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="finance-hero-stats">
          <div class="finance-hero-stat"><span>COLLECTED</span><strong>${fmtMoney(selMonth.collected)}</strong></div>
          <div class="finance-hero-stat"><span>TOTAL BILLED</span><strong>${fmtMoney(selMonth.billed)}</strong></div>
          <div class="finance-hero-stat"><span>PAYROLL (ALL STAFF)</span><strong>${fmtMoney(selMonth.wages)}</strong></div>
          <div class="finance-hero-stat"><span>SHOP EXPENSES</span><strong>${fmtMoney(selMonth.expenses)}</strong></div>
        </div>
      </div>

      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <div class="card-header"><h3>📅 Month-by-Month Finances Report</h3><button class="btn btn-outline btn-xs" id="export-fin-csv">⬇️ Export CSV</button></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Month</th><th>Orders</th><th>Billed</th><th>Collected</th><th>Payroll</th><th>Expenses</th><th>Net Profit</th></tr></thead>
              <tbody>
                ${monthly.map((m) => `<tr style="${m.month === selMonth.month ? "background:var(--gold-soft);" : ""}"><td><strong>${esc(formatMonthLabel(m.month))}</strong></td><td>${m.ordersCount}</td><td>${fmtMoney(m.billed)}</td><td style="color:var(--success); font-weight:700;">${fmtMoney(m.collected)}</td><td>${fmtMoney(m.wages)}</td><td>${fmtMoney(m.expenses)}</td><td style="font-weight:800; color:${m.netProfit >= 0 ? "var(--red-dark)" : "var(--danger)"};">${fmtMoney(m.netProfit)}</td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>📊 Monthly Collections Chart</h3></div>
          <div class="month-bars">${monthly.slice(0, 8).map((m) => `<div class="month-bar-row"><strong>${esc(formatMonthLabel(m.month))}</strong><div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, Math.round((m.collected / maxCollected) * 100))}%;"></div></div><strong style="text-align:right; color:var(--red-dark);">${fmtMoney(m.collected)}</strong></div>`).join("")}</div>
          <div style="margin-top:18px; border-top:1px solid var(--border); padding-top:12px;">
            <h4 style="font-size:13.5px; color:var(--red-dark); margin-bottom:8px;">➕ Log Shop Expense</h4>
            <form id="add-expense-form" class="grid-2">
              <div class="field"><label>Date</label><input id="exp-date" type="date" value="${todayStr(0)}" required /></div>
              <div class="field"><label>Category</label><select id="exp-cat"><option value="Materials">Materials & Lining</option><option value="Shop Rent">Shop Rent</option><option value="Utilities">Electricity & Bills</option><option value="Equipment">Machine Repair</option><option value="Other">Other</option></select></div>
              <div class="field"><label>Description *</label><input id="exp-desc" required placeholder="e.g. Threads & Zari rolls" /></div>
              <div class="field"><label>Amount (₹) *</label><input id="exp-amt" type="number" min="1" required placeholder="500" /></div>
              <div style="grid-column: span 2;"><button type="submit" class="btn btn-primary btn-full btn-sm">+ Record Expense</button></div>
            </form>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>💳 Pending Customer Bills (${unpaid.length})</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Order</th><th>Customer</th><th>Stage</th><th>Total</th><th>Paid</th><th>Balance Due</th><th>Actions</th></tr></thead>
            <tbody>${unpaid.map((o) => `<tr><td><strong>${esc(o.id)}</strong></td><td>${esc(o.customer_name)}<br /><span style="font-size:11.5px; color:var(--muted);">+91 ${esc(o.customer_phone)}</span></td><td><span class="badge ${stageBadgeClass(o.stage)}">${esc(o.stage)}</span></td><td>${fmtMoney(o.total_amount)}</td><td>${fmtMoney(o.advance_paid)}</td><td><strong style="color:var(--danger);">${fmtMoney(o.balance_due)}</strong></td><td><div style="display:flex; gap:6px;"><button class="btn btn-pay btn-xs" data-pay-bill="${esc(o.id)}">₹ Mark Paid</button><a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, orderReadyMessage(o))}">💬</a></div></td></tr>`).join("") || `<tr><td colspan="7" style="text-align:center; color:var(--success); font-weight:700; padding:16px;">✓ All bills settled!</td></tr>`}</tbody>
          </table>
        </div>
      </div>

      <div class="grid-2" style="align-items:start;">
        <div class="card"><h3 style="margin-bottom:10px;">Recent Payment Collections</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Order</th><th>Method</th><th>Amount</th></tr></thead><tbody>${payments.slice(0, 15).map((p) => `<tr><td>${esc(p.paid_at)}</td><td><strong>${esc(p.order_id)}</strong></td><td>${esc(p.method)}</td><td style="color:var(--success); font-weight:700;">${fmtMoney(p.amount)}</td></tr>`).join("")}</tbody></table></div></div>
        <div class="card"><h3 style="margin-bottom:10px;">Recent Shop Expenses</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Item</th><th>Amount</th><th></th></tr></thead><tbody>${expenses.map((ex) => `<tr><td>${esc(ex.date)}</td><td><strong>${esc(ex.category)}</strong><div style="font-size:11.5px; color:var(--muted);">${esc(ex.description)}</div></td><td style="color:var(--danger); font-weight:700;">${fmtMoney(ex.amount)}</td><td><button class="btn btn-danger btn-xs" data-del-exp="${esc(ex.id)}">✕</button></td></tr>`).join("") || `<tr><td colspan="4" style="color:var(--muted);">No expenses logged yet.</td></tr>`}</tbody></table></div></div>
      </div>
    `;

    $("fin-month-select").addEventListener("change", (e) => { state.financeMonth = e.target.value; render(); });
    $("add-expense-form").addEventListener("submit", (e) => { e.preventDefault(); API.addExpenseOptimistic(state.data, { date: $("exp-date").value, category: $("exp-cat").value, description: $("exp-desc").value.trim(), amount: Number($("exp-amt").value) || 0 }, state.session); render(); showToast("Expense recorded!"); });
    el.querySelectorAll("[data-del-exp]").forEach((b) => b.addEventListener("click", () => { API.deleteExpenseOptimistic(state.data, b.getAttribute("data-del-exp"), state.session); render(); }));
    el.querySelectorAll("[data-pay-bill]").forEach((b) => b.addEventListener("click", () => openSettleModal(b.getAttribute("data-pay-bill"), null)));
    $("export-fin-csv").addEventListener("click", () => {
      const headers = ["Month", "Orders", "Total Billed", "Collected", "Payroll", "Expenses", "Net Profit"];
      const rows = monthly.map((m) => [m.month, m.ordersCount, m.billed, m.collected, m.wages, m.expenses, m.netProfit]);
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([[headers, ...rows].map((r) => r.join(",")).join("\n")], { type: "text/csv;charset=utf-8;" })); a.download = `Kalanjali_Finances_${todayStr(0)}.csv`; a.click();
    });
  }

  // UTILITIES
  function setupVoiceButton(btn, targetInput, onTranscript) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    btn.addEventListener("click", () => {
      if (!SpeechRec) return showToast("Voice notes require Chrome or Edge.");
      const rec = new SpeechRec(); rec.lang = "en-IN"; btn.classList.add("listening"); btn.textContent = "🎙️ Listening..."; rec.start();
      rec.onresult = (event) => { const text = event.results[0][0].transcript; targetInput.value = (targetInput.value ? targetInput.value + ", " : "") + text; if (onTranscript) onTranscript(targetInput.value); showToast("Voice note captured!"); };
      rec.onerror = () => showToast("Voice capture failed.");
      rec.onend = () => { btn.classList.remove("listening"); btn.textContent = "🎙️ Voice Note"; };
    });
  }

  function bindLightbox(root) {
    root.querySelectorAll("[data-zoom]").forEach((img) => img.addEventListener("click", () => { $("lightbox-img").src = img.getAttribute("data-zoom"); $("lightbox-modal").classList.add("open"); }));
  }

  function extractWorkshopData(o) {
    const m = o.measurements || {};
    const wm = o.workshop_meta || {};
    const items = (o.items && o.items.length) ? o.items : [{ product_name: o.garment_title || o.garment_type, category: o.garment_type, qty: 1, addons: [], notes: "" }];
    const addonsSummary = items.flatMap((it) => (it.addons || []).map((a) => a.name + (a.note ? " (" + a.note + ")" : ""))).join(", ");
    const itemNotes = items.map((it) => it.notes).filter(Boolean).join("; ");

    // Detect assigned names across standard & fuzzy custom boards
    let masName = o.cutting_master || "";
    let stitchBy = o.stitching_master || "";
    let maggamWor = "";
    Object.entries(o.stage_assignments || {}).forEach(([st, who]) => {
      if (!who) return;
      if (!masName && API.isCutStage(st)) masName = who;
      if (!stitchBy && API.isStitchStage(st)) stitchBy = who;
      if (!maggamWor && API.isMaggamStage(st)) maggamWor = who;
    });

    // Auto-check boxes if matching add-on was selected even if user left checkbox unticked!
    const allText = (addonsSummary + " " + (o.garment_title || "") + " " + (o.fitting_notes || "")).toLowerCase();
    const chk = (key, regex) => Boolean(wm[key] || (regex && regex.test(allText)));

    return {
      orderNo: String(o.id || "").replace(" (DRAFT)", ""),
      ordReceBy: wm.ord_rece_by || (state.session ? state.session.name : ""),
      masName, stitchBy, maggamWor,
      customerName: o.customer_name || "",
      deliveryDate: o.delivery_date || "",
      sareeInTake: chk("saree_in_take", /fall|pico|saree/i),
      sareeColour: wm.saree_colour || "",
      masurBlouse: chk("masur_blouse", null),
      masurColour: wm.masur_colour || "",
      pipingSelf: chk("piping_self", /piping/i),
      other: wm.other || addonsSummary || itemNotes || "",
      frontOpen: chk("front_open", /front\s*(open|hook)/i),
      backOpen: chk("back_open", /back\s*(open|hook)/i),
      sideZip: chk("side_zip", /zip/i),
      cupSize: chk("cup_size", /pad|cup/i),
      dori: chk("dori", /dori|tassel|latkan/i),
      model: wm.model || o.garment_title || "",
      short: chk("short", /short\s*sleeve/i),
      elbow: chk("elbow", /elbow/i),
      middle: chk("middle", /middle/i),
      threeFour: chk("three_four", /3\/4|three\s*fourth/i),
      full: chk("full", /full\s*sleeve/i),
      frills34: chk("frills_34", /frill/i),
      smallPuff: chk("small_puff", /small\s*puff/i),
      bahubaliPuff: chk("bahubali_puff", /bahubali/i),
      whatsapp: chk("whatsapp", null),
      photo: Boolean(wm.photo || (o.photos && o.photos.length > 0)),
      measRows: [
        [
          { l: "Blouse Length:", v: m.height || "" },
          { l: "Chest :", v: m.center_chest || "" },
          { l: "Cuts :", v: m.slit_open || "" }
        ],
        [
          { l: "Shoulder :", v: m.full_shoulder || "" },
          { l: "Waist :", v: m.waist || m.skirt_waist || "" },
          { l: "Hip :", v: m.hip || "" }
        ],
        [
          { l: "Back Deep :", v: m.back_neck_height || "" },
          { l: "Sleev Length :", v: m.sleeve_length || "" },
          { l: "Chudi Length :", v: m.chudi_length || m.skirt_length || "" }
        ],
        [
          { l: "Front Deep :", v: m.front_neck_height || "" },
          { l: "Sleev Loose :", v: m.sleeve_round || "" },
          { l: "Chudi Loose :", v: m.chudi_loose || "" }
        ],
        [
          { l: "Dot Point :", v: m.bust_point_center || "" },
          { l: "Mid Sleev Loose :", v: m.mid_sleeve_loose || "" },
          { l: "Bottom Length:", v: m.bottom_length || "" }
        ],
        [
          { l: "Upper Chest :", v: m.upper_chest || "" },
          { l: "Armhole :", v: m.armhole || m.arm_round || "" },
          { l: "Bottom Loose :", v: m.mohri || "" }
        ]
      ],
      frontNeckNote: wm.front_neck_note || (m.front_neck_height ? `Depth: ${m.front_neck_height}"` : ""),
      backNeckNote: wm.back_neck_note || (o.fitting_notes || ""),
      handsNote: wm.hands_note || itemNotes || "",
      itemsText: items.map((it, i) => `${i + 1}. ${it.product_name} x${it.qty || 1}${it.addons && it.addons.length ? " [" + it.addons.map((a) => a.name + (a.note ? ":" + a.note : "")).join(", ") + "]" : ""}`).join("  |  ")
    };
  }

  // REAL VECTOR PDF GENERATOR — Exact Match to Kalanjali's Physical WORK SHOP Sheet (image_7053b3.jpg)!
  function downloadMasterWorkshopPDF(o) {
    if (!o) return;
    const jspdfLib = window.jspdf && window.jspdf.jsPDF;
    if (!jspdfLib) {
      showToast("Opening Print-to-PDF view (select 'Save as PDF')...");
      printOrderSlipObject(o, []);
      return;
    }

    const w = extractWorkshopData(o);
    const doc = new jspdfLib({ orientation: "portrait", unit: "mm", format: "a5" }); // Crisp A5 workshop sheet (148 x 210 mm)
    const PW = 148, PH = 210, M = 8;

    // Outer Rounded Border Frame
    doc.setDrawColor(40, 40, 40);
    doc.setLineWidth(0.6);
    doc.roundedRect(M, M, PW - M * 2, PH - M * 2, 4, 4);

    // Header: No [ID] | WORK SHOP | Due Date
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(30, 30, 30);
    doc.text("No", M + 4, M + 9);
    doc.setFontSize(12);
    doc.setTextColor(185, 28, 28);
    doc.text(w.orderNo, M + 11, M + 9);

    doc.setFontSize(14);
    doc.setTextColor(25, 25, 25);
    doc.text("WORK SHOP", PW / 2, M + 9, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(90, 90, 90);
    doc.text(`Due: ${w.deliveryDate || "-"}`, PW - M - 4, M + 8.5, { align: "right" });

    // Helper for dotted underlined field
    const drawDottedLine = (x1, x2, y) => {
      doc.setDrawColor(100, 100, 100);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([0.7, 1.1], 0);
      doc.line(x1, y, x2, y);
      doc.setLineDashPattern([], 0);
    };
    const drawCheckBox = (x, y, checked) => {
      doc.setDrawColor(35, 35, 35);
      doc.setLineWidth(0.4);
      doc.rect(x, y - 3.6, 4.4, 4.2);
      if (checked) {
        doc.setDrawColor(126, 22, 30);
        doc.setLineWidth(0.65);
        doc.line(x + 0.8, y - 1.5, x + 1.9, y - 0.3);
        doc.line(x + 1.9, y - 0.3, x + 3.8, y - 3.0);
      }
    };

    // Row 1 & 2: Ord Rece By / Mas Name / Stitch By / Maggam Wor
    let y = M + 17;
    doc.setTextColor(25, 25, 25);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    doc.text("Ord Rece By :", M + 4, y);
    drawDottedLine(M + 26, M + 68, y + 0.8);
    doc.setFont("helvetica", "bold");
    doc.text(String(w.ordReceBy || "").slice(0, 22), M + 27, y - 0.3);

    doc.setFont("helvetica", "normal");
    doc.text("Mas Name :", M + 70, y);
    drawDottedLine(M + 90, PW - M - 4, y + 0.8);
    doc.setFont("helvetica", "bold");
    doc.text(String(w.masName || "").slice(0, 22), M + 91, y - 0.3);

    y += 7.5;
    doc.setFont("helvetica", "normal");
    doc.text("Stitch By :", M + 4, y);
    drawDottedLine(M + 21, M + 68, y + 0.8);
    doc.setFont("helvetica", "bold");
    doc.text(String(w.stitchBy || "").slice(0, 24), M + 22, y - 0.3);

    doc.setFont("helvetica", "normal");
    doc.text("Maggam Wor :", M + 70, y);
    drawDottedLine(M + 94, PW - M - 4, y + 0.8);
    doc.setFont("helvetica", "bold");
    doc.text(String(w.maggamWor || "").slice(0, 20), M + 95, y - 0.3);

    // 4-Column Checklist Grid (Exact Match to image_7053b3.jpg!)
    y += 8.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.6);
    const col1 = M + 4, col2 = M + 44, col3 = M + 75, col4 = M + 101;
    const stepY = 7.4;

    // Line 1
    doc.text("Saree in Take : Yes", col1, y); drawCheckBox(col1 + 31, y, w.sareeInTake);
    doc.text("Front Open", col2, y); drawCheckBox(col2 + 21, y, w.frontOpen);
    doc.text("Short", col3, y); drawCheckBox(col3 + 16, y, w.short);
    doc.text("3-4 Frills", col4, y); drawCheckBox(PW - M - 8.5, y, w.frills34);

    // Line 2
    y += stepY;
    doc.text("Colour", col1, y); drawDottedLine(col1 + 11, col1 + 36, y + 0.7);
    doc.setFont("helvetica", "bold"); doc.text(String(w.sareeColour).slice(0, 14), col1 + 12, y - 0.2); doc.setFont("helvetica", "normal");
    doc.text("Back Open", col2, y); drawCheckBox(col2 + 21, y, w.backOpen);
    doc.text("Elbow", col3, y); drawCheckBox(col3 + 16, y, w.elbow);
    doc.text("Small Puff", col4, y); drawCheckBox(PW - M - 8.5, y, w.smallPuff);

    // Line 3
    y += stepY;
    doc.text("Masur Blouse : Yes", col1, y); drawCheckBox(col1 + 31, y, w.masurBlouse);
    doc.text("Side Zip", col2, y); drawCheckBox(col2 + 21, y, w.sideZip);
    doc.text("Middle", col3, y); drawCheckBox(col3 + 16, y, w.middle);
    doc.text("Bahubali Puff", col4, y); drawCheckBox(PW - M - 8.5, y, w.bahubaliPuff);

    // Line 4
    y += stepY;
    doc.text("Colour", col1, y); drawDottedLine(col1 + 11, col1 + 36, y + 0.7);
    doc.setFont("helvetica", "bold"); doc.text(String(w.masurColour).slice(0, 14), col1 + 12, y - 0.2); doc.setFont("helvetica", "normal");
    doc.text("Cup Size", col2, y); drawCheckBox(col2 + 21, y, w.cupSize);
    doc.text("3/4", col3, y); drawCheckBox(col3 + 16, y, w.threeFour);
    doc.text("Whatsap", col4, y); drawCheckBox(PW - M - 8.5, y, w.whatsapp);

    // Line 5
    y += stepY;
    doc.text("Piping Self", col1, y); drawCheckBox(col1 + 31, y, w.pipingSelf);
    doc.text("Dori", col2, y); drawCheckBox(col2 + 21, y, w.dori);
    doc.text("Full", col3, y); drawCheckBox(col3 + 16, y, w.full);
    doc.text("Photo", col4, y); drawCheckBox(PW - M - 8.5, y, w.photo);

    // Line 6: Other & Model
    y += stepY;
    doc.text("Other", col1, y); drawDottedLine(col1 + 10, col2 + 6, y + 0.7);
    doc.setFont("helvetica", "bold"); doc.text(String(w.other).slice(0, 24), col1 + 11, y - 0.2); doc.setFont("helvetica", "normal");
    doc.text("Model :", col2 + 12, y); drawDottedLine(col2 + 24, PW - M - 4, y + 0.7);
    doc.setFont("helvetica", "bold"); doc.text(String(w.model).slice(0, 32), col2 + 25, y - 0.2); doc.setFont("helvetica", "normal");

    // 6x3 Body Measurements Table (Exact Lines & Labels from image_7053b3.jpg!)
    y += 5;
    const tblX = M, tblW = PW - M * 2, cellW = tblW / 3, rowH = 9.2;
    doc.setDrawColor(45, 45, 45);
    doc.setLineWidth(0.35);

    w.measRows.forEach((row, rIdx) => {
      const ry = y + rIdx * rowH;
      doc.line(tblX, ry, tblX + tblW, ry);
      row.forEach((cell, cIdx) => {
        const cx = tblX + cIdx * cellW + 3;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.2);
        doc.setTextColor(40, 40, 40);
        doc.text(cell.l, cx, ry + 6.2);
        if (cell.v) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(9.5);
          doc.setTextColor(15, 15, 15);
          doc.text(String(cell.v).slice(0, 12), cx + 23.5, ry + 6.2);
        }
      });
    });
    const measEndY = y + w.measRows.length * rowH;
    doc.line(tblX, measEndY, tblX + tblW, measEndY);

    // Bottom 3 Large Drawing / Note Boxes: FRONT NECK | BACK NECK | HANDS
    const footerStripH = 12;
    const sketchEndY = PH - M - footerStripH;
    doc.setLineWidth(0.4);
    doc.line(tblX + cellW, measEndY, tblX + cellW, sketchEndY);
    doc.line(tblX + cellW * 2, measEndY, tblX + cellW * 2, sketchEndY);

    const sketchCols = [
      { title: "FRONT NECK", text: w.frontNeckNote },
      { title: "BACK NECK", text: w.backNeckNote },
      { title: "HANDS", text: w.handsNote }
    ];
    sketchCols.forEach((sc, idx) => {
      const cx = tblX + idx * cellW;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(35, 35, 35);
      doc.text(sc.title, cx + cellW / 2, measEndY + 5.5, { align: "center" });
      if (sc.text) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.2);
        doc.setTextColor(25, 25, 25);
        const lines = doc.splitTextToSize(String(sc.text), cellW - 6);
        doc.text(lines.slice(0, 8), cx + 3, measEndY + 11.5);
      }
    });

    // Bottom Summary Strip (Customer & Items — NO customer pricing!)
    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.25);
    doc.line(tblX, sketchEndY, tblX + tblW, sketchEndY);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(126, 22, 30);
    doc.text(`${CFG.BOUTIQUE_NAME}  |  Customer: ${w.customerName}`, tblX + 3, sketchEndY + 4.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(60, 60, 60);
    const itemSummaryLines = doc.splitTextToSize(w.itemsText, tblW - 6);
    doc.text(itemSummaryLines.slice(0, 2), tblX + 3, sketchEndY + 8.5);

    doc.save(`${w.orderNo}_Workshop_Master_Slip.pdf`);
    showToast(`Downloaded ${w.orderNo}_Workshop_Master_Slip.pdf!`);
  }

  function downloadOrderMasterPDF(orderId) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    downloadMasterWorkshopPDF(o);
  }

  function printOrderSlipObject(o, alts = []) {
    const w = extractWorkshopData(o);
    const box = (val) => `<span class="ws-box-sq">${val ? "✓" : ""}</span>`;

    $("print-slip-area").innerHTML = `
      <div class="ws-print-sheet">
        <div class="ws-print-top">
          <div class="ws-print-no">No ${esc(w.orderNo)}</div>
          <div class="ws-print-title">WORK SHOP</div>
          <div style="font-size:12px; font-weight:700;">Due: ${esc(w.deliveryDate || "-")}</div>
        </div>

        <div class="ws-print-line-row">
          <div>Ord Rece By : <span class="ws-dotted">${esc(w.ordReceBy)}</span></div>
          <div>Mas Name : <span class="ws-dotted">${esc(w.masName)}</span></div>
        </div>
        <div class="ws-print-line-row">
          <div>Stitch By : <span class="ws-dotted">${esc(w.stitchBy)}</span></div>
          <div>Maggam Wor : <span class="ws-dotted">${esc(w.maggamWor)}</span></div>
        </div>

        <table class="ws-print-opt-table">
          <tbody>
            <tr>
              <td>Saree in Take : Yes ${box(w.sareeInTake)}</td>
              <td>Front Open ${box(w.frontOpen)}</td>
              <td>Short ${box(w.short)}</td>
              <td>3-4 Frills ${box(w.frills34)}</td>
            </tr>
            <tr>
              <td>Colour <span class="ws-dotted" style="min-width:95px;">${esc(w.sareeColour)}</span></td>
              <td>Back Open ${box(w.backOpen)}</td>
              <td>Elbow ${box(w.elbow)}</td>
              <td>Small Puff ${box(w.smallPuff)}</td>
            </tr>
            <tr>
              <td>Masur Blouse : Yes ${box(w.masurBlouse)}</td>
              <td>Side Zip ${box(w.sideZip)}</td>
              <td>Middle ${box(w.middle)}</td>
              <td>Bahubali Puff ${box(w.bahubaliPuff)}</td>
            </tr>
            <tr>
              <td>Colour <span class="ws-dotted" style="min-width:95px;">${esc(w.masurColour)}</span></td>
              <td>Cup Size ${box(w.cupSize)}</td>
              <td>3/4 ${box(w.threeFour)}</td>
              <td>Whatsap ${box(w.whatsapp)}</td>
            </tr>
            <tr>
              <td>Piping Self ${box(w.pipingSelf)}</td>
              <td>Dori ${box(w.dori)}</td>
              <td>Full ${box(w.full)}</td>
              <td>Photo ${box(w.photo)}</td>
            </tr>
            <tr>
              <td colspan="2">Other <span class="ws-dotted" style="min-width:190px;">${esc(w.other)}</span></td>
              <td colspan="2">Model : <span class="ws-dotted" style="min-width:190px;">${esc(w.model)}</span></td>
            </tr>
          </tbody>
        </table>

        <table class="ws-print-meas-table">
          <tbody>
            ${w.measRows.map((row) => `
              <tr>
                ${row.map((cell) => `<td>${esc(cell.l)} <strong>${esc(cell.v)}</strong></td>`).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>

        <div class="ws-print-sketch-grid">
          <div class="ws-print-sketch-col"><div class="ws-print-sketch-head">FRONT NECK</div><div>${esc(w.frontNeckNote)}</div></div>
          <div class="ws-print-sketch-col"><div class="ws-print-sketch-head">BACK NECK</div><div>${esc(w.backNeckNote)}</div></div>
          <div class="ws-print-sketch-col"><div class="ws-print-sketch-head">HANDS</div><div>${esc(w.handsNote)}</div></div>
        </div>

        <div style="margin-top:8px; padding-top:6px; border-top:1px dashed #888; font-size:11.5px; color:#333;">
          <strong>${esc(CFG.BOUTIQUE_NAME)}</strong> • Customer: <strong>${esc(w.customerName)}</strong> • Items: ${esc(w.itemsText)}
          ${alts.length ? `<br /><strong>Adjustments:</strong> ${alts.map((a) => esc(a.notes)).join(" | ")}` : ""}
        </div>
      </div>
    `;
    window.print();
  }

  function printJobSlip(orderId) {
    const o = (state.data.orders || []).find((x) => x.id === orderId); if (!o) return;
    const alts = (state.data.alterations || []).filter((a) => a.order_id === o.id);
    printOrderSlipObject(o, alts);
  }

  function printCustomerInvoice(orderId) {
    const o = (state.data.orders || []).find((x) => x.id === orderId); if (!o) return;
    const trackUrl = getTrackingUrl(o.id);
    const items = (o.items && o.items.length) ? o.items : [{ product_name: o.garment_title, qty: 1, rate: o.total_amount, addons: [], item_total: o.total_amount }];
    $("print-slip-area").innerHTML = `
      <div class="slip-box">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #8B1E24; padding-bottom:10px; margin-bottom:12px;">
          <div>
            <h2 style="margin:0; color:#8B1E24;">${esc(CFG.BOUTIQUE_NAME)}</h2>
            <div style="font-size:12px; color:#555;">${esc(CFG.BOUTIQUE_SUBTITLE)} ${CFG.BOUTIQUE_ADDRESS ? "• " + esc(CFG.BOUTIQUE_ADDRESS) : ""}</div>
            <div style="margin-top:4px;">Invoice: <strong>${esc(o.id)}</strong> &nbsp;|&nbsp; Date: ${esc(o.order_date || o.created_at)}</div>
          </div>
          <div style="text-align:center;"><img src="${qrImgUrl(trackUrl)}" style="width:74px; height:74px;" alt="QR" /><div style="font-size:10px;">Scan to Track</div></div>
        </div>
        <div style="margin-bottom:10px;"><strong>Customer:</strong> ${esc(o.customer_name)} (+91 ${esc(o.customer_phone)}) &nbsp;|&nbsp; <strong>Delivery Date:</strong> ${esc(o.delivery_date)}</div>
        <table style="width:100%; border-collapse:collapse; margin-bottom:12px;">
          <thead><tr style="background:#FAF6EE;"><th style="border:1px solid #999; padding:6px;">Item & Add-ons</th><th style="border:1px solid #999; padding:6px;">Qty</th><th style="border:1px solid #999; padding:6px;">Amount</th></tr></thead>
          <tbody>${items.map((it) => `<tr><td style="border:1px solid #999; padding:6px;"><strong>${esc(it.product_name)}</strong>${(it.addons && it.addons.length) ? `<div style="font-size:11px;">Add-ons: ${it.addons.map((a) => `${esc(a.name)} (${fmtMoney(a.rate)})`).join(", ")}</div>` : ""}</td><td style="border:1px solid #999; padding:6px; text-align:center;">${it.qty || 1}</td><td style="border:1px solid #999; padding:6px; text-align:right;"><strong>${fmtMoney(it.item_total)}</strong></td></tr>`).join("")}</tbody>
        </table>
        <div style="text-align:right; font-size:14px; line-height:1.7;">
          <div>Combined Total: <strong>${fmtMoney(o.total_amount)}</strong></div>
          <div>Paid: <strong>${fmtMoney(o.advance_paid)}</strong></div>
          <div style="font-size:16px; color:#8B1E24;">Balance Due: <strong>${fmtMoney(o.balance_due)} (${esc(o.payment_status)})</strong></div>
        </div>
      </div>
    `;
    window.print();
  }

  function printEmployeeMonthlyReport(emp, monthKey, stats) {
    $("print-slip-area").innerHTML = `
      <div class="slip-box">
        <h2 style="margin:0 0 6px; color:#8B1E24;">${esc(CFG.BOUTIQUE_NAME)} — MONTHLY ATTENDANCE & PAY REPORT</h2>
        <div style="margin-bottom:12px; font-size:13px;">
          <strong>Employee:</strong> ${esc(emp.name)} (${esc(emp.role)}) &nbsp;|&nbsp;
          <strong>Month:</strong> ${esc(formatMonthLabel(monthKey))} &nbsp;|&nbsp;
          <strong>Pay Type:</strong> ${emp.pay_type === "hourly" ? `Hourly (${fmtMoney(emp.hourly_rate)}/hr)` : emp.pay_type === "monthly" ? `Monthly Package (${fmtMoney(emp.monthly_salary)}/mo)` : "Piece-Rate"}
        </div>
        <div style="display:flex; gap:18px; flex-wrap:wrap; margin-bottom:12px; padding:10px; background:#FAF6EE; border:1px solid #C89D28;">
          <div>Days Present: <strong>${stats.daysPresent}</strong></div>
          <div>Days Absent: <strong>${stats.daysAbsent}</strong></div>
          ${emp.pay_type === "hourly" ? `<div>Net Hours: <strong>${stats.totalHours} hrs</strong></div>` : ""}
          ${emp.pay_type === "monthly" ? `<div>Daily Rate: <strong>${fmtMoney(Math.round(stats.dailyRate))}/day</strong></div>` : ""}
          <div>Base Pay: <strong>${fmtMoney(stats.baseEarned)}</strong></div><div>Manual / Advances: <strong>${stats.netManual >= 0 ? "+" : "−"}${fmtMoney(Math.abs(stats.netManual))}</strong></div><div>Net Payable: <strong>${fmtMoney(stats.totalEarned)}</strong></div>
        </div>
        ${emp.pay_type === "hourly" ? `
          <table style="width:100%; border-collapse:collapse; font-size:12.5px;">
            <thead><tr style="background:#FAF6EE;"><th style="border:1px solid #999; padding:5px;">Date</th><th style="border:1px solid #999; padding:5px;">In</th><th style="border:1px solid #999; padding:5px;">Out</th><th style="border:1px solid #999; padding:5px;">Gross</th><th style="border:1px solid #999; padding:5px;">Lunch</th><th style="border:1px solid #999; padding:5px;">Net Hrs</th><th style="border:1px solid #999; padding:5px;">Wage</th></tr></thead>
            <tbody>${stats.attendance.filter((a) => a.status === "completed").map((a) => `<tr><td style="border:1px solid #999; padding:5px;">${esc(a.date)}</td><td style="border:1px solid #999; padding:5px;">${esc(API.formatTime12(a.check_in))}</td><td style="border:1px solid #999; padding:5px;">${esc(API.formatTime12(a.check_out))}</td><td style="border:1px solid #999; padding:5px;">${a.gross_hours}h</td><td style="border:1px solid #999; padding:5px;">${a.lunch_mins}m</td><td style="border:1px solid #999; padding:5px;"><strong>${a.net_hours}h</strong></td><td style="border:1px solid #999; padding:5px;"><strong>${fmtMoney(a.wage_earned)}</strong></td></tr>`).join("") || `<tr><td colspan="7" style="border:1px solid #999; padding:8px; text-align:center;">No approved shifts</td></tr>`}</tbody>
          </table>
        ` : emp.pay_type === "monthly" ? `
          <div style="font-size:13px;"><strong>Present Dates (${stats.daysPresent}):</strong> ${Array.from(stats.presentDates).sort().join(", ") || "None"}</div>
        ` : `
          <div style="font-size:13px;"><strong>Orders Handled:</strong> ${stats.assignedOrders.map((o) => `${o.id} (${o.garment_title})`).join(", ") || "None"}</div>
        `}
      </div>
    `;
    window.print();
  }

  // ============================================================
  // INIT
  // ============================================================
  function init() {
    if (window.location.search === "?") {
      try { window.history.replaceState({}, "", window.location.pathname); } catch (e) {}
    }
    $("header-boutique-name").textContent = CFG.BOUTIQUE_NAME;
    $("header-date").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "short", day: "numeric" });
    updateLoginModeBadge();

    window.addEventListener("online", () => {
      if (state.session) API.flushRetryQueue(state.session).then((cnt) => { if (cnt > 0) { showToast(`Reconnected! Synced ${cnt} queued update(s).`); syncFromCloud(true); } });
    });

    let scissorOn = localStorage.getItem("kalanjali_scissor_cursor") !== "off";
    const applyScissor = () => { document.body.classList.toggle("scissor-cursor", scissorOn); $("cursor-toggle-btn").textContent = scissorOn ? "✂️ Scissor: ON" : "🖱️ Scissor: OFF"; };
    applyScissor();
    $("cursor-toggle-btn").addEventListener("click", () => { scissorOn = !scissorOn; localStorage.setItem("kalanjali_scissor_cursor", scissorOn ? "on" : "off"); applyScissor(); showToast(scissorOn ? "Golden Tailor Scissor cursor ON ✂️" : "Standard cursor restored"); });
    document.addEventListener("click", (e) => {
      if (!scissorOn || !e.target.closest("button, a, .pill-btn")) return;
      const spark = document.createElement("span"); spark.className = "snip-spark"; spark.textContent = "✦✂";
      spark.style.left = e.clientX + "px"; spark.style.top = e.clientY + "px";
      document.body.appendChild(spark); setTimeout(() => spark.remove(), 520);
    });

    API.onSyncChange(({ busy }) => updateSyncPill(busy));
    const savedLang = localStorage.getItem("kalanjali_lang") || "en";
    $("lang-select").value = savedLang;
    $("lang-select").addEventListener("change", (e) => { localStorage.setItem("kalanjali_lang", e.target.value); render(); });

    function openSettingsModal() { $("settings-api-url").value = API.getApiUrl(); $("settings-feedback").textContent = ""; $("settings-modal").classList.add("open"); }

    function enterApp(user) {
      state.session = user;
      sessionStorage.setItem("kalanjali_session", JSON.stringify(user));
      $("login-screen").style.display = "none";
      $("app-shell").style.display = "flex";
      applyRoleVisibility();
      updateSyncPill(false);
      const cached = API.getCachedData();
      if (cached) { state.data = cached; render(); }
      syncFromCloud(true);
      clearInterval(state.refreshTimer);
      if (API.isCloudMode()) state.refreshTimer = setInterval(() => syncFromCloud(true), CFG.AUTO_REFRESH_MS);
    }

    $("login-form").addEventListener("submit", async (e) => {
      e.preventDefault(); $("login-error").textContent = "";
      const btn = $("login-submit-btn"); btn.disabled = true; btn.textContent = "Verifying...";
      try { enterApp(await API.login($("pin-input").value.trim())); }
      catch (err) { $("login-error").textContent = err.message; }
      finally { btn.disabled = false; btn.textContent = "Unlock Studio"; }
    });

    const cachedSession = sessionStorage.getItem("kalanjali_session");
    if (cachedSession) { try { enterApp(JSON.parse(cachedSession)); } catch (e) {} }

    document.querySelectorAll(".nav-item").forEach((btn) => btn.addEventListener("click", () => setView(btn.getAttribute("data-view"))));
    $("sidebar-quick-btn").addEventListener("click", () => setView("quick-order"));
    $("menu-toggle").addEventListener("click", () => $("sidebar").classList.toggle("open"));
    $("logout-btn").addEventListener("click", () => {
      sessionStorage.removeItem("kalanjali_session"); state.session = null; clearInterval(state.refreshTimer);
      $("app-shell").style.display = "none"; $("login-screen").style.display = "flex"; $("pin-input").value = ""; updateLoginModeBadge();
    });
    $("global-search").addEventListener("input", (e) => { state.searchQuery = e.target.value.trim(); if (!["dashboard", "customers"].includes(state.view)) setView("dashboard"); else render(); });
    $("refresh-btn").addEventListener("click", () => syncFromCloud(false));
    $("login-settings-btn").addEventListener("click", openSettingsModal);
    $("sync-status-btn").addEventListener("click", openSettingsModal);
    $("close-assign-btn").addEventListener("click", () => $("assign-modal").classList.remove("open"));
    $("close-settle-btn").addEventListener("click", () => $("settle-modal").classList.remove("open"));
    $("close-quick-modal-btn").addEventListener("click", () => $("quick-modal").classList.remove("open"));
    $("close-settings-btn").addEventListener("click", () => $("settings-modal").classList.remove("open"));
    $("close-lightbox-btn").addEventListener("click", () => $("lightbox-modal").classList.remove("open"));

    $("test-connect-btn").addEventListener("click", async () => {
      const url = API.sanitizeApiUrl($("settings-api-url").value); $("settings-api-url").value = url;
      $("settings-feedback").style.color = "var(--muted)"; $("settings-feedback").textContent = "Testing connection...";
      try { const res = await API.testConnection(url); $("settings-feedback").style.color = "var(--success)"; $("settings-feedback").textContent = "✓ Connected! " + (res.app || "API Ready"); }
      catch (err) { $("settings-feedback").style.color = "var(--danger)"; $("settings-feedback").textContent = "✕ " + err.message; }
    });
    $("save-settings-btn").addEventListener("click", async () => {
      const clean = API.setApiUrl($("settings-api-url").value); $("settings-api-url").value = clean;
      $("settings-modal").classList.remove("open"); updateSyncPill(false); $("login-error").textContent = "";
      if (state.session) await syncFromCloud(false); else showToast(clean ? "Cloud URL saved!" : "Switched to Local Mode.");
    });
    $("download-backup-btn").addEventListener("click", () => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" }));
      a.download = `Kalanjali_Full_Backup_${todayStr(0)}.json`; a.click(); showToast("Full backup downloaded!");
    });
    $("use-local-btn").addEventListener("click", () => {
      API.setApiUrl(""); $("settings-api-url").value = ""; $("settings-modal").classList.remove("open"); updateSyncPill(false);
      if (state.session) { state.data = API.getCachedData(); render(); } showToast("Switched to Local Mode.");
    });
    $("reset-demo-btn").addEventListener("click", () => { state.data = API.resetDemoData(); $("settings-modal").classList.remove("open"); if (state.session) render(); showToast("Demo data reset!"); });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
