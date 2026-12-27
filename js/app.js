// ============================================================
// KALANJALI FASHION DESIGNER — MAIN APPLICATION CONTROLLER v3
// Royal Red & Gold • Multi-Product Combined Billing • Production Board Master Assignment
// Preset Editable Catalog & Wages • Employees & Custom Roles • Monthly Finances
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
    const dt = new Date(Number(y), Number(m) - 1, 1);
    return dt.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  }

  function makeFreshDraft() {
    return {
      customer: null,
      phone: "",
      name: "",
      address: "",
      style_notes: "",
      schedule: "custom",
      order_date: todayStr(0),
      delivery_date: todayStr(5),
      due_time: "",
      delivery_charge: 0,
      category: "Blouse",
      product_name: "4 Dot Blouse",
      qty: 1,
      rate: 600,
      fabric_color: "#8B1E24",
      selected_addons: [],
      item_notes: "",
      addons_minimized: false,
      cart_items: [],
      measurements: {},
      fitting_notes: "",
      photos: [],
      discount_type: "Fixed",
      discount_value: 0,
      advance_paid: 0,
      payment_method: "UPI"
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
    draft: makeFreshDraft(),
    data: {
      customers: [], measurements: [], orders: [],
      alterations: [], payments: [], staff: [], expenses: [],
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
    t._timer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  function isDelayRisk(order) {
    if (!order.delivery_date) return false;
    if (!["Placed", "Cutting"].includes(order.stage)) return false;
    const due = new Date(order.delivery_date + "T23:59:59");
    return (due - new Date()) / (1000 * 60 * 60) <= 48;
  }

  function getNextStage(currentStage) {
    const idx = CFG.STAGES.indexOf(currentStage);
    if (idx === -1 || idx >= CFG.STAGES.length - 1) return null;
    return CFG.STAGES[idx + 1];
  }

  function getTrackingUrl(orderId) {
    const base = window.location.href.split("?")[0].split("#")[0];
    const dir = base.substring(0, base.lastIndexOf("/") + 1);
    let url = `${dir}track.html?order=${encodeURIComponent(orderId)}`;
    const activeApi = API.getApiUrl();
    if (activeApi && !CFG.APPS_SCRIPT_URL) {
      url += `&api=${encodeURIComponent(activeApi)}`;
    }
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
      `Namaste ${order.customer_name}!\n` +
      `Thank you for ordering at *${CFG.BOUTIQUE_NAME}*.\n\n` +
      `*Order ID:* ${order.id}\n` +
      `*Items:*\n${itemsList}\n\n` +
      `*Delivery Date:* ${order.delivery_date}${order.due_time ? " (" + order.due_time + ")" : ""}\n` +
      `*Combined Total:* ${fmtMoney(order.total_amount)}\n` +
      `*Paid:* ${fmtMoney(order.advance_paid)}\n` +
      `*Balance Due:* ${fmtMoney(order.balance_due)} (${order.payment_status || "Pending"})\n\n` +
      `Track your live order status here:\n${trackLink}`
    );
  }

  function orderReadyMessage(order) {
    const trackLink = getTrackingUrl(order.id);
    return (
      `Namaste ${order.customer_name}!\n` +
      `Your order *${order.id}* (*${order.garment_title}*) at *${CFG.BOUTIQUE_NAME}* is *READY for pickup*!\n` +
      (Number(order.balance_due) > 0
        ? `*Balance Due:* ${fmtMoney(order.balance_due)}\n`
        : `*Payment Status:* Fully Paid ✓\n`) +
      `\nTrack Link:\n${trackLink}`
    );
  }

  async function copyTrackingLink(orderId) {
    const url = getTrackingUrl(orderId);
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Tracking link copied for ${orderId}!`);
    } catch (e) {
      window.prompt("Copy Customer Tracking Link:", url);
    }
  }

  function updateSyncPill(busy = false) {
    const btn = $("sync-status-btn");
    const txt = $("sync-status-text");
    btn.classList.remove("local", "busy");
    if (busy) {
      btn.classList.add("busy");
      txt.textContent = "Syncing...";
    } else if (API.isCloudMode()) {
      txt.textContent = "Google Sheets & Drive Synced";
    } else {
      btn.classList.add("local");
      txt.textContent = "Local Preview • Connect Drive";
    }
  }

  async function syncFromCloud(silent = false) {
    if (!state.session) return;
    try {
      const fresh = await API.fetchAllData(state.session);
      if (fresh) {
        state.data = fresh;
        render();
        if (!silent) showToast(API.isCloudMode() ? "Synced with Google Sheets" : "Local data refreshed");
      }
    } catch (err) {
      if (!silent) showToast("Sync error: " + err.message);
    }
  }

  function applyRoleVisibility() {
    const level = state.session ? state.session.access_level : "employee";
    $("sidebar-user-name").textContent = state.session.name;
    $("sidebar-user-role").textContent = state.session.role || level;
    $("sidebar-quick-btn").style.display = level === "employee" ? "none" : "block";
    document.querySelectorAll(".nav-item[data-roles]").forEach((btn) => {
      const allowed = btn.getAttribute("data-roles").split(",");
      btn.style.display = allowed.includes(level) ? "flex" : "none";
    });
  }

  function setView(viewName, extra = {}) {
    state.view = viewName;
    if (extra.editingOrderId !== undefined) state.editingOrderId = extra.editingOrderId;
    document.querySelectorAll(".nav-item").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-view") === viewName);
    });
    $("sidebar").classList.remove("open");
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ============================================================
  // SMART STAGE TRANSITION HANDLER
  // -> Cutting asks for Cutting Master!
  // -> Stitching asks for Stitching Master!
  // -> Delivered opens Payment Settlement Modal if balance > 0!
  // ============================================================
  function handleStageChangeRequest(orderId, targetStage) {
    const order = (state.data.orders || []).find((o) => o.id === orderId);
    if (!order) return;

    if (targetStage === "Cutting") {
      openAssignMasterModal(orderId, "Cutting");
      return;
    }
    if (targetStage === "Stitching") {
      openAssignMasterModal(orderId, "Stitching");
      return;
    }
    if (targetStage === "Delivered" && Number(order.balance_due) > 0 && isStaffDesk()) {
      openSettleModal(orderId, "Delivered");
      return;
    }

    API.updateStageAndMasterOptimistic(state.data, { order_id: orderId, stage: targetStage }, state.session, (err) => showToast("Sync error: " + err.message));
    render();
    showToast(`${orderId} moved to ${targetStage}`);
  }

  function openAssignMasterModal(orderId, targetStage) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    const isCutting = targetStage === "Cutting";
    const allStaff = state.data.staff || [];

    // Sort matching role employees to the top (e.g., Cutting Master first for Cutting, Stitching Master first for Stitching)
    const sortedStaff = [...allStaff].sort((a, b) => {
      const key = isCutting ? "cut" : "stitch";
      const aMatch = String(a.role || "").toLowerCase().includes(key) ? 0 : (a.access_level === "employee" ? 1 : 2);
      const bMatch = String(b.role || "").toLowerCase().includes(key) ? 0 : (b.access_level === "employee" ? 1 : 2);
      return aMatch - bMatch;
    });

    const currentAssigned = isCutting ? o.cutting_master : o.stitching_master;
    const presetWage = isCutting ? o.cutting_wage_total : o.stitching_wage_total;

    $("assign-modal-title").textContent = isCutting
      ? `✂️ Assign Cutting Master — ${o.id}`
      : `🧵 Assign Stitching Master — ${o.id}`;

    $("assign-modal-body").innerHTML = `
      <div style="background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px; padding:11px 13px; margin-bottom:14px;">
        <strong>${esc(o.customer_name)}</strong> • ${esc(o.garment_title)}<br />
        <span style="font-size:12px; color:var(--muted);">
          Delivery Date: <strong>${esc(o.delivery_date)}</strong>
          ${isOwner() ? ` &nbsp;|&nbsp; Auto Preset ${isCutting ? "Cutting" : "Stitching"} Wage: <strong>${fmtMoney(presetWage)}</strong>` : ""}
        </span>
      </div>
      <form id="assign-master-form">
        <div class="field">
          <label>Select ${isCutting ? "Cutting Master" : "Stitching Master / Employee"} *</label>
          <select id="assign-emp-select" required>
            ${sortedStaff.map((s) => `
              <option value="${esc(s.name)}" ${currentAssigned === s.name ? "selected" : ""}>
                ${esc(s.name)} — (${esc(s.role)})
              </option>
            `).join("")}
          </select>
        </div>
        <div style="display:flex; gap:8px; margin-top:14px;">
          <button type="submit" class="btn btn-primary btn-full">
            ✓ Assign & Move to ${esc(targetStage)}
          </button>
        </div>
      </form>
    `;

    $("assign-modal").classList.add("open");
    $("assign-master-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const chosen = $("assign-emp-select").value;
      const updateObj = { order_id: o.id, stage: targetStage };
      if (isCutting) updateObj.cutting_master = chosen;
      else updateObj.stitching_master = chosen;

      API.updateStageAndMasterOptimistic(state.data, updateObj, state.session, (err) => showToast("Sync error: " + err.message));
      $("assign-modal").classList.remove("open");
      render();
      showToast(`${o.id} assigned to ${chosen} (${targetStage})!`);
    });
  }

  // ============================================================
  // DELIVERY & PAYMENT SETTLEMENT MODAL
  // ============================================================
  function openSettleModal(orderId, targetStage = null) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    const isDeliveryFlow = targetStage === "Delivered";
    const bal = Number(o.balance_due) || 0;

    $("settle-title").textContent = isDeliveryFlow
      ? `Deliver Order ${o.id} & Settle Combined Bill`
      : `Record Payment — ${o.id}`;

    $("settle-body").innerHTML = `
      <div style="background:var(--bg); border:1px solid var(--gold-border); border-radius:9px; padding:12px; margin-bottom:14px;">
        <div style="font-weight:700; font-size:14px; color:var(--red-dark); margin-bottom:6px;">${esc(o.customer_name)} • ${esc(o.garment_title)}</div>
        <div class="bill-row"><span>Total Combined Bill</span><strong>${fmtMoney(o.total_amount)}</strong></div>
        <div class="bill-row"><span>Already Paid</span><strong style="color:var(--success);">${fmtMoney(o.advance_paid)}</strong></div>
        <div class="bill-row" style="font-size:15px; font-weight:800; color:var(--danger); border-top:1px solid var(--border); padding-top:6px; margin-top:4px;">
          <span>Pending Balance Due</span><span>${fmtMoney(bal)}</span>
        </div>
      </div>

      ${bal > 0 ? `
        <div class="grid-2">
          <div class="field">
            <label>Amount Received Now (₹)</label>
            <input id="settle-amount" type="number" min="0" max="${bal}" value="${bal}" />
          </div>
          <div class="field">
            <label>Payment Method</label>
            <select id="settle-method">
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>Payment Note</label>
          <input id="settle-note" type="text" value="${isDeliveryFlow ? "Final Delivery Settlement" : "Balance Payment"}" />
        </div>
        <div style="display:flex; flex-direction:column; gap:8px; margin-top:12px;">
          <button id="settle-confirm-btn" class="btn btn-primary btn-full" style="padding:10px;">
            ${isDeliveryFlow ? `✅ Collect Payment & Mark Delivered` : `✅ Record Payment & Update Bill`}
          </button>
          ${isDeliveryFlow ? `
            <button id="settle-credit-btn" class="btn btn-outline btn-full">
              📝 Deliver Without Payment (Keep ${fmtMoney(bal)} Pending)
            </button>
          ` : ""}
        </div>
      ` : `
        <div style="color:var(--success); font-weight:700; margin-bottom:12px;">✓ Order is already fully paid!</div>
        ${isDeliveryFlow ? `<button id="settle-just-deliver-btn" class="btn btn-primary btn-full">Mark Delivered</button>` : ""}
      `}
    `;

    $("settle-modal").classList.add("open");

    if ($("settle-confirm-btn")) {
      $("settle-confirm-btn").addEventListener("click", () => {
        const amt = Number($("settle-amount").value) || 0;
        API.settleAndDeliverOptimistic(state.data, {
          order_id: o.id,
          stage: isDeliveryFlow ? "Delivered" : o.stage,
          payment_amount: amt,
          payment_method: $("settle-method").value,
          payment_note: $("settle-note").value.trim()
        }, state.session, (err) => showToast("Sync error: " + err.message));
        $("settle-modal").classList.remove("open");
        render();
        showToast(isDeliveryFlow ? `${o.id} Delivered & ${fmtMoney(amt)} collected!` : `${fmtMoney(amt)} recorded for ${o.id}!`);
      });
    }
    if ($("settle-credit-btn")) {
      $("settle-credit-btn").addEventListener("click", () => {
        API.updateStageAndMasterOptimistic(state.data, { order_id: o.id, stage: "Delivered" }, state.session, (err) => showToast("Sync error: " + err.message));
        $("settle-modal").classList.remove("open");
        render();
        showToast(`${o.id} marked Delivered (${fmtMoney(bal)} pending)`);
      });
    }
    if ($("settle-just-deliver-btn")) {
      $("settle-just-deliver-btn").addEventListener("click", () => {
        API.updateStageAndMasterOptimistic(state.data, { order_id: o.id, stage: "Delivered" }, state.session, (err) => showToast("Sync error: " + err.message));
        $("settle-modal").classList.remove("open");
        render();
        showToast(`${o.id} marked Delivered!`);
      });
    }
  }

  // ============================================================
  // ADD / EDIT MODALS (Category, Product, Add-on, Employee)
  // ============================================================
  function openQuickModal(type, existing = null, onSaved = null) {
    const isEdit = Boolean(existing);

    if (type === "category") {
      $("quick-modal-title").textContent = "Add Product Category";
      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="field"><label>Category Name *</label><input id="qm-cat-name" required placeholder="e.g. Half Saree, Kids Wear" /></div>
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">Save Category</button>
        </form>
      `;
      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const name = $("qm-cat-name").value.trim();
        if (!name) return;
        API.addCategoryOptimistic(state.data, name, state.session, (err) => showToast("Sync error: " + err.message));
        $("quick-modal").classList.remove("open");
        if (onSaved) onSaved(name);
        render();
        showToast(`Category "${name}" saved!`);
      });
    } else if (type === "product") {
      $("quick-modal-title").textContent = isEdit ? `Edit Preset Product — ${existing.name}` : "Add Preset Product (Fixed Rate)";
      const selCat = existing ? existing.category : state.draft.category;
      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="field">
            <label>Category *</label>
            <select id="qm-prod-cat">
              ${(state.data.categories || []).map((c) => `<option value="${esc(c)}" ${c === selCat ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
          </div>
          <div class="field"><label>Product Name *</label><input id="qm-prod-name" required value="${esc(existing ? existing.name : "")}" placeholder="e.g. 4 Dot Blouse, Maggam Blouse" /></div>
          <div class="field"><label>Customer Fixed Rate (₹) *</label><input id="qm-prod-rate" type="number" min="0" required value="${esc(existing ? existing.rate : "")}" placeholder="e.g. 600" /></div>
          ${isOwner() ? `
            <div style="background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:9px; padding:10px 12px; margin:10px 0;">
              <div style="font-size:11.5px; font-weight:700; color:var(--red-dark); margin-bottom:6px;">PRESET EMPLOYEE WAGES (Hidden on Order Form — Auto-Added in Employees & Wages)</div>
              <div class="grid-2">
                <div class="field" style="margin-bottom:0;"><label>Cutting Master Wage (₹)</label><input id="qm-prod-cut" type="number" min="0" value="${esc(existing ? existing.cutting_wage : 80)}" /></div>
                <div class="field" style="margin-bottom:0;"><label>Stitching Master Wage (₹)</label><input id="qm-prod-stitch" type="number" min="0" value="${esc(existing ? existing.stitching_wage : 200)}" /></div>
              </div>
            </div>
          ` : ""}
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">${isEdit ? "Update Product" : "Save Preset Product"}</button>
        </form>
      `;
      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const prod = API.saveProductOptimistic(state.data, {
          id: existing ? existing.id : undefined,
          category: $("qm-prod-cat").value,
          name: $("qm-prod-name").value.trim(),
          rate: Number($("qm-prod-rate").value) || 0,
          cutting_wage: $("qm-prod-cut") ? Number($("qm-prod-cut").value) || 0 : (existing ? existing.cutting_wage : 80),
          stitching_wage: $("qm-prod-stitch") ? Number($("qm-prod-stitch").value) || 0 : (existing ? existing.stitching_wage : 200)
        }, state.session, (err) => showToast("Sync error: " + err.message));
        $("quick-modal").classList.remove("open");
        if (onSaved) onSaved(prod);
        render();
        showToast(`Product "${prod.name}" (${fmtMoney(prod.rate)}) saved!`);
      });
    } else if (type === "addon") {
      $("quick-modal-title").textContent = isEdit ? `Edit Preset Add-on — ${existing.name}` : "Add Preset Add-on (Fixed Rate)";
      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="field"><label>Add-on Name *</label><input id="qm-addon-name" required value="${esc(existing ? existing.name : "")}" placeholder="e.g. Pico, Fall, Cotton Lining, Tassels" /></div>
          <div class="field"><label>Fixed Rate (₹) *</label><input id="qm-addon-rate" type="number" min="0" required value="${esc(existing ? existing.rate : "")}" placeholder="e.g. 70" /></div>
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">${isEdit ? "Update Add-on" : "Save Preset Add-on"}</button>
        </form>
      `;
      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const addon = API.saveAddonOptimistic(state.data, {
          id: existing ? existing.id : undefined,
          name: $("qm-addon-name").value.trim(),
          rate: Number($("qm-addon-rate").value) || 0
        }, state.session, (err) => showToast("Sync error: " + err.message));
        $("quick-modal").classList.remove("open");
        if (onSaved) onSaved(addon);
        render();
        showToast(`Add-on "${addon.name}" (${fmtMoney(addon.rate)}) saved!`);
      });
    } else if (type === "employee") {
      $("quick-modal-title").textContent = isEdit ? `Edit Employee — ${existing.name}` : "Add New Employee & Role";
      const existingRole = existing ? existing.role : "Cutting Master";
      const isPresetRole = CFG.DEFAULT_EMPLOYEE_ROLES.includes(existingRole);
      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="field"><label>Employee Name *</label><input id="qm-emp-name" required value="${esc(existing ? existing.name : "")}" placeholder="e.g. Master Asha" /></div>
          <div class="grid-2">
            <div class="field">
              <label>Employee Role *</label>
              <select id="qm-emp-role-sel">
                ${CFG.DEFAULT_EMPLOYEE_ROLES.map((r) => `<option value="${esc(r)}" ${existingRole === r ? "selected" : ""}>${esc(r)}</option>`).join("")}
                <option value="__custom__" ${!isPresetRole ? "selected" : ""}>+ Custom Role...</option>
              </select>
            </div>
            <div class="field">
              <label>App Access Permission</label>
              <select id="qm-emp-access">
                <option value="employee" ${(existing ? existing.access_level : "employee") === "employee" ? "selected" : ""}>Workshop Employee (No Billing)</option>
                <option value="front_desk" ${existing && existing.access_level === "front_desk" ? "selected" : ""}>Front Desk (Orders & Billing)</option>
                <option value="owner" ${existing && existing.access_level === "owner" ? "selected" : ""}>Owner (Full Access + Finances)</option>
              </select>
            </div>
          </div>
          <div class="field" id="qm-custom-role-wrap" style="display:${!isPresetRole ? "block" : "none"};">
            <label>Custom Role Title *</label>
            <input id="qm-emp-custom-role" value="${!isPresetRole ? esc(existingRole) : ""}" placeholder="e.g. Embroidery Designer, Boutique Helper" />
          </div>
          <div class="grid-2">
            <div class="field"><label>Login PIN (4-6 digits) *</label><input id="qm-emp-pin" required maxlength="6" value="${esc(existing ? existing.pin : "")}" placeholder="e.g. 5555" /></div>
            <div class="field"><label>Phone (Optional)</label><input id="qm-emp-phone" value="${esc(existing ? existing.phone : "")}" placeholder="10-digit mobile" /></div>
          </div>
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">${isEdit ? "Update Employee" : "Save Employee"}</button>
        </form>
      `;
      $("qm-emp-role-sel").addEventListener("change", (e) => {
        const val = e.target.value;
        $("qm-custom-role-wrap").style.display = val === "__custom__" ? "block" : "none";
        if (val === "Owner") $("qm-emp-access").value = "owner";
        else if (val === "Front Desk") $("qm-emp-access").value = "front_desk";
        else if (val !== "__custom__") $("qm-emp-access").value = "employee";
      });
      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const sel = $("qm-emp-role-sel").value;
        const finalRole = sel === "__custom__" ? ($("qm-emp-custom-role").value.trim() || "Staff") : sel;
        API.saveStaffOptimistic(state.data, {
          id: existing ? existing.id : undefined,
          name: $("qm-emp-name").value.trim(),
          role: finalRole,
          access_level: $("qm-emp-access").value,
          pin: $("qm-emp-pin").value.trim(),
          phone: $("qm-emp-phone").value.trim()
        }, state.session, (err) => showToast("Sync error: " + err.message));
        $("quick-modal").classList.remove("open");
        render();
        showToast("Employee saved!");
      });
    }

    $("quick-modal").classList.add("open");
  }

  // ============================================================
  // FINANCIAL CALCULATOR (MONTHLY REPORT ENGINE)
  // ============================================================
  function computeMonthlyFinances() {
    const orders = state.data.orders || [];
    const payments = state.data.payments || [];
    const expenses = state.data.expenses || [];
    const map = {};

    const touch = (ym) => {
      if (!ym || ym.length < 7) return null;
      const key = ym.slice(0, 7);
      if (!map[key]) {
        map[key] = { month: key, ordersCount: 0, billed: 0, collected: 0, pending: 0, wages: 0, expenses: 0, netProfit: 0 };
      }
      return map[key];
    };

    // Always include current month
    touch(currentMonthKey());

    orders.forEach((o) => {
      const m = touch(o.order_date || o.created_at);
      if (!m) return;
      m.ordersCount += 1;
      m.billed += Number(o.total_amount) || 0;
      m.pending += Number(o.balance_due) || 0;
      const wCut = o.cutting_master ? (Number(o.cutting_wage_total) || 0) : 0;
      const wStitch = o.stitching_master ? (Number(o.stitching_wage_total) || 0) : 0;
      m.wages += wCut + wStitch;
    });

    payments.forEach((p) => {
      const m = touch(p.paid_at);
      if (m) m.collected += Number(p.amount) || 0;
    });

    expenses.forEach((ex) => {
      const m = touch(ex.date);
      if (m) m.expenses += Number(ex.amount) || 0;
    });

    const list = Object.values(map).sort((a, b) => b.month.localeCompare(a.month));
    list.forEach((m) => {
      m.netProfit = m.collected - m.wages - m.expenses;
    });
    return list;
  }

  // ============================================================
  // VIEW ROUTER
  // ============================================================
  function render() {
    const container = $("page-body");
    if (state.view === "dashboard") return renderDashboard(container);
    if (state.view === "quick-order") return renderQuickOrder(container);
    if (state.view === "edit-order") return renderEditOrder(container);
    if (state.view === "board") return renderProductionBoard(container);
    if (state.view === "customers") return renderCustomers(container);
    if (state.view === "catalog") return renderCatalog(container);
    if (state.view === "employees") return renderEmployees(container);
    if (state.view === "finances") return renderFinances(container);
  }

  // ============================================================
  // 1. DASHBOARD
  // ============================================================
  function renderDashboard(el) {
    const orders = state.data.orders || [];
    const level = state.session.access_level;
    const today = todayStr(0);

    const visibleOrders = level === "employee"
      ? orders.filter((o) => o.cutting_master === state.session.name || o.stitching_master === state.session.name)
      : orders;

    const dueToday = visibleOrders.filter((o) => o.delivery_date === today && o.stage !== "Delivered").length;
    const inWork = visibleOrders.filter((o) => ["Cutting", "Stitching", "Trial"].includes(o.stage)).length;
    const readyCount = visibleOrders.filter((o) => o.stage === "Ready").length;
    const pendingBalance = visibleOrders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
    const delayOrders = visibleOrders.filter(isDelayRisk);

    const months = computeMonthlyFinances();
    const thisMonth = months.find((m) => m.month === currentMonthKey()) || { collected: 0, netProfit: 0, billed: 0 };

    const q = state.searchQuery.toLowerCase();
    const filtered = visibleOrders.filter((o) => {
      const stageOk = state.stageFilter === "All" || o.stage === state.stageFilter;
      const payOk = state.payFilter === "All" ||
        (state.payFilter === "Pending" && Number(o.balance_due) > 0) ||
        (state.payFilter === "Paid" && Number(o.balance_due) <= 0);
      const searchOk = !q ||
        String(o.id).toLowerCase().includes(q) ||
        String(o.customer_name).toLowerCase().includes(q) ||
        String(o.customer_phone).toLowerCase().includes(q) ||
        String(o.garment_title).toLowerCase().includes(q);
      return stageOk && payOk && searchOk;
    });

    const stageCounts = { All: visibleOrders.length };
    CFG.STAGES.forEach((st) => { stageCounts[st] = visibleOrders.filter((o) => o.stage === st).length; });

    el.innerHTML = `
      ${delayOrders.length ? `
        <div class="delay-banner">
          <span>⚠️ Urgent Alert: ${delayOrders.length} order(s) due within 48h are still in Placed/Cutting (${delayOrders.map((o) => esc(o.id)).join(", ")})</span>
          <button class="btn btn-danger btn-xs" id="dash-open-board">Open Board</button>
        </div>
      ` : ""}

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Due Today</span><span>⏰</span></div>
          <div class="kpi-value">${dueToday}</div>
          <div class="kpi-sub">Scheduled for pickup today</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">In Workshop</span><span>🧵</span></div>
          <div class="kpi-value">${inWork}</div>
          <div class="kpi-sub">Cutting, Stitching & Trial</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Ready for Pickup</span><span>👗</span></div>
          <div class="kpi-value">${readyCount}</div>
          <div class="kpi-sub">Ready to notify on WhatsApp</div>
        </div>
        ${isOwner() ? `
          <div class="kpi-card" style="cursor:pointer;" id="kpi-go-finances" title="Open Monthly Finances Report">
            <div class="kpi-top"><span class="kpi-label">${esc(formatMonthLabel(currentMonthKey()))} Earnings</span><span>💰</span></div>
            <div class="kpi-value" style="color:var(--success);">${fmtMoney(thisMonth.collected)}</div>
            <div class="kpi-sub">Net Profit: <strong>${fmtMoney(thisMonth.netProfit)}</strong> • View Finances →</div>
          </div>
        ` : ""}
        ${isStaffDesk() ? `
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Pending Balances</span><span>₹</span></div>
            <div class="kpi-value" style="color:${pendingBalance > 0 ? "var(--danger)" : "var(--success)"};">${fmtMoney(pendingBalance)}</div>
            <div class="kpi-sub">${visibleOrders.filter((o) => Number(o.balance_due) > 0).length} unpaid bill(s)</div>
          </div>
        ` : ""}
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Orders & Customer Tracking Links</h3>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            ${isStaffDesk() ? `
              <select id="dash-pay-filter" class="btn btn-outline btn-sm">
                <option value="All" ${state.payFilter === "All" ? "selected" : ""}>All Bills</option>
                <option value="Pending" ${state.payFilter === "Pending" ? "selected" : ""}>Pending Payment</option>
                <option value="Paid" ${state.payFilter === "Paid" ? "selected" : ""}>Fully Paid</option>
              </select>
              <button class="btn btn-primary btn-sm" id="dash-new-order-btn">+ New Order</button>
            ` : ""}
          </div>
        </div>

        <div class="filter-bar">
          ${["All", ...CFG.STAGES].map((st) => `
            <button class="pill-btn ${state.stageFilter === st ? "active" : ""}" data-stage-filter="${st}">
              ${st === "All" ? "All" : tLabel(st, st)} (${stageCounts[st] || 0})
            </button>
          `).join("")}
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Products & Masters</th>
                <th>Delivery Date</th>
                <th>Stage & Next Step</th>
                ${isStaffDesk() ? "<th>Bill Status</th>" : ""}
                <th>Track Link & Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((o) => {
                const nextSt = getNextStage(o.stage);
                const payStatus = o.payment_status || API.computePaymentStatus(o.total_amount, o.advance_paid);
                const itemCount = (o.items && o.items.length) || 1;
                return `
                  <tr>
                    <td>
                      <strong>${esc(o.id)}</strong>
                      ${isDelayRisk(o) ? `<span class="badge badge-risk">Urgent</span>` : ""}
                    </td>
                    <td>
                      <strong>${esc(o.customer_name)}</strong><br />
                      <span style="font-size:11.5px; color:var(--muted);">+91 ${esc(o.customer_phone)}</span>
                    </td>
                    <td>
                      <strong>${esc(o.garment_title)}</strong> ${itemCount > 1 ? `<span class="badge badge-vip">${itemCount} items</span>` : ""}<br />
                      <span style="font-size:11px; color:var(--muted);">
                        ✂️ ${esc(o.cutting_master || "Unassigned")} • 🧵 ${esc(o.stitching_master || "Unassigned")}
                      </span>
                    </td>
                    <td>
                      <strong>${esc(o.delivery_date)}</strong>
                      ${o.due_time ? `<div style="font-size:11px; color:var(--muted);">${esc(o.due_time)}</div>` : ""}
                    </td>
                    <td>
                      <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                        <span class="badge stage-${esc(o.stage)}">${esc(tLabel(o.stage, o.stage))}</span>
                        ${nextSt ? `<button class="btn btn-outline btn-xs" data-next-stage="${esc(o.id)}" data-target="${esc(nextSt)}">${esc(nextSt)} →</button>` : ""}
                      </div>
                    </td>
                    ${isStaffDesk() ? `
                      <td>
                        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                          <span class="badge pay-${esc(payStatus)}">${esc(payStatus)}</span>
                          ${Number(o.balance_due) > 0
                            ? `<strong style="color:var(--danger);">${fmtMoney(o.balance_due)}</strong>
                               <button class="btn btn-pay btn-xs" data-collect-pay="${esc(o.id)}">₹ Pay</button>`
                            : `<span style="font-size:11.5px; color:var(--success); font-weight:700;">${fmtMoney(o.total_amount)}</span>`}
                        </div>
                      </td>
                    ` : ""}
                    <td>
                      <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        <button class="btn btn-gold btn-xs" data-copy-track="${esc(o.id)}" title="Copy Customer Tracking Link">🔗 Track Link</button>
                        <button class="btn btn-outline btn-xs" data-edit-order="${esc(o.id)}" title="Edit Order & Measurements">✏️</button>
                        <button class="btn btn-outline btn-xs" data-print-slip="${esc(o.id)}" title="Print Tailor Job Slip">🖨️</button>
                        ${isStaffDesk() ? `
                          <button class="btn btn-outline btn-xs" data-print-inv="${esc(o.id)}" title="Print Customer Invoice">🧾</button>
                          <a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, o.stage === "Ready" ? orderReadyMessage(o) : orderBillMessage(o))}" title="Share Bill + Tracking Link on WhatsApp">💬</a>
                        ` : ""}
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

    el.querySelectorAll("[data-stage-filter]").forEach((b) => b.addEventListener("click", () => { state.stageFilter = b.getAttribute("data-stage-filter"); render(); }));
    if ($("dash-pay-filter")) $("dash-pay-filter").addEventListener("change", (e) => { state.payFilter = e.target.value; render(); });
    if ($("dash-new-order-btn")) $("dash-new-order-btn").addEventListener("click", () => setView("quick-order"));
    if ($("dash-open-board")) $("dash-open-board").addEventListener("click", () => setView("board"));
    if ($("kpi-go-finances")) $("kpi-go-finances").addEventListener("click", () => setView("finances"));

    el.querySelectorAll("[data-next-stage]").forEach((b) => b.addEventListener("click", () => handleStageChangeRequest(b.getAttribute("data-next-stage"), b.getAttribute("data-target"))));
    el.querySelectorAll("[data-collect-pay]").forEach((b) => b.addEventListener("click", () => openSettleModal(b.getAttribute("data-collect-pay"), null)));
    el.querySelectorAll("[data-edit-order]").forEach((b) => b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-edit-order"))));
    el.querySelectorAll("[data-copy-track]").forEach((b) => b.addEventListener("click", () => copyTrackingLink(b.getAttribute("data-copy-track"))));
    el.querySelectorAll("[data-print-slip]").forEach((b) => b.addEventListener("click", () => printJobSlip(b.getAttribute("data-print-slip"))));
    el.querySelectorAll("[data-print-inv]").forEach((b) => b.addEventListener("click", () => printCustomerInvoice(b.getAttribute("data-print-inv"))));
  }

  // ============================================================
  // 2. NEW ORDER WORKSPACE (MULTI-PRODUCT COMBINED BILL + NO MASTER/WAGES + ADD-ON MINIMIZE)
  // ============================================================
  function calcDraftBilling() {
    const d = state.draft;
    const activeAddonsSum = (d.selected_addons || []).reduce((s, a) => s + (Number(a.rate) || 0), 0);
    const activeProdSum = (Number(d.qty) || 1) * (Number(d.rate) || 0);

    let prodTotal = d.cart_items.reduce((s, it) => s + (Number(it.qty) || 1) * (Number(it.rate) || 0), 0);
    let addonsTotal = d.cart_items.reduce((s, it) => s + (Number(it.addons_total) || 0), 0);

    if (d.cart_items.length === 0) {
      prodTotal = activeProdSum;
      addonsTotal = activeAddonsSum;
    }

    const itemTotal = prodTotal + addonsTotal;
    const delivery = Number(d.delivery_charge) || 0;
    const grandTotal = itemTotal + delivery;
    const discVal = Number(d.discount_value) || 0;
    const discAmount = d.discount_type === "%" ? Math.round((grandTotal * discVal) / 100) : discVal;
    const netTotal = Math.max(0, grandTotal - discAmount);
    const advance = Number(d.advance_paid) || 0;
    const balance = Math.max(0, netTotal - advance);
    return { prodTotal, addonsTotal, itemTotal, delivery, grandTotal, discAmount, netTotal, advance, balance };
  }

  function renderQuickOrder(el) {
    const d = state.draft;
    const categories = state.data.categories || CFG.DEFAULT_CATEGORIES;
    const allProducts = state.data.products || [];
    const catProducts = allProducts.filter((p) => p.category === d.category);
    const allAddons = state.data.addons || [];
    const measFields = CFG.MEASUREMENT_TEMPLATES[d.category] || CFG.MEASUREMENT_TEMPLATES["Blouse"];
    const bill = calcDraftBilling();

    const nextOrdNum = 1001 + (state.data.orders || []).length;
    const previewOrderCode = "KAL-" + nextOrdNum;
    const sameDayCount = (state.data.orders || []).filter((o) => o.delivery_date === d.delivery_date && o.stage !== "Delivered").length;
    const pastMeas = d.customer ? (state.data.measurements || []).filter((m) => m.customer_id === d.customer.id) : [];

    el.innerHTML = `
      <div class="order-workspace">
        <!-- LEFT MAIN WORKSPACE -->
        <div>
          <!-- 1. Customer Search & Profile -->
          <div class="card">
            <div class="section-head crimson">
              <span>👤 Customer Lookup & Combined Order</span>
              <span>Order No: <strong>${esc(previewOrderCode)}</strong></span>
            </div>
            <div class="grid-3">
              <div class="field">
                <label>Mobile Number (10 digits) *</label>
                <input id="q-phone" type="tel" maxlength="14" placeholder="Type phone to recall..." value="${esc(d.phone)}" />
              </div>
              <div class="field">
                <label>Customer Name *</label>
                <input id="q-name" type="text" placeholder="Full Name" value="${esc(d.name)}" />
              </div>
              <div class="field">
                <label>Address / Area</label>
                <input id="q-address" type="text" placeholder="e.g. Hanamkonda / Mancherial" value="${esc(d.address)}" />
              </div>
            </div>
            ${d.customer ? `
              <div style="display:flex; align-items:center; justify-content:space-between; background:var(--gold-soft); border:1px solid var(--gold-border); border-radius:8px; padding:7px 12px; font-size:12.5px; color:var(--red-dark); font-weight:600;">
                <span>✓ Existing Customer Found: ${esc(d.customer.name)} (${(state.data.orders || []).filter((o) => o.customer_id === d.customer.id).length} Past Orders)</span>
                <button type="button" id="q-clear-cust" class="btn btn-outline btn-xs">Clear</button>
              </div>
            ` : ""}
          </div>

          <!-- 2. Order Schedule & Custom Delivery Date (NO Master / NO Wages here!) -->
          <div class="card">
            <div class="section-head">
              <span>📅 Order Schedule & Custom Delivery Date</span>
              <span style="font-size:11.5px; color:var(--muted);">Master assignment happens on the Production Board</span>
            </div>
            <div class="grid-4">
              <div class="field">
                <label>Delivery Schedule</label>
                <select id="q-schedule">
                  ${CFG.DELIVERY_SCHEDULES.map((s) => `<option value="${esc(s.id)}" ${d.schedule === s.id ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
                </select>
              </div>
              <div class="field">
                <label>Order Date</label>
                <input id="q-order-date" type="date" value="${esc(d.order_date)}" />
              </div>
              <div class="field">
                <label>Custom Delivery Date *</label>
                <input id="q-due-date" type="date" value="${esc(d.delivery_date)}" />
              </div>
              <div class="field">
                <label>Due Time (Optional)</label>
                <input id="q-due-time" type="time" value="${esc(d.due_time)}" />
              </div>
            </div>
            <div class="grid-3">
              <div class="field">
                <label>Express / Delivery Charge (₹)</label>
                <input id="q-deliv-charge" type="number" min="0" value="${esc(d.delivery_charge)}" />
              </div>
            </div>
            ${sameDayCount > 0 ? `
              <div class="warn-banner" style="${sameDayCount >= CFG.DAILY_CAPACITY_LIMIT ? "background:var(--danger-bg); border-color:#FECACA; color:var(--danger);" : ""}">
                📌 Shop Load on <strong>${esc(d.delivery_date)}</strong>: ${sameDayCount} active order(s) already due on this date${sameDayCount >= CFG.DAILY_CAPACITY_LIMIT ? " (Capacity Full — consider another date!)" : "."}
              </div>
            ` : ""}
          </div>

          <!-- 3. Multi-Product Builder (Preset Categories & Fixed-Rate Products) -->
          <div class="card">
            <div class="section-head">
              <span>👗 Add Products to Combined Order (Preset Fixed Rates)</span>
              <span style="font-size:12px;">${d.cart_items.length} item(s) stacked</span>
            </div>
            <div class="grid-2">
              <div class="field">
                <label>Select Category</label>
                <div class="inline-input-btn">
                  <select id="q-category">
                    ${categories.map((c) => `<option value="${esc(c)}" ${d.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
                  </select>
                  <button type="button" id="btn-add-cat" class="btn btn-primary btn-sm">+ Category</button>
                </div>
              </div>
              <div class="field">
                <label>Preset Product (Auto Fixed Rate)</label>
                <div class="inline-input-btn">
                  <select id="q-product">
                    ${catProducts.map((p) => `<option value="${esc(p.name)}" ${d.product_name === p.name ? "selected" : ""}>${esc(p.name)} — ${fmtMoney(p.rate)}</option>`).join("")}
                    ${!catProducts.length ? `<option value="${esc(d.category)}">${esc(d.category)} (Custom)</option>` : ""}
                  </select>
                  <button type="button" id="btn-add-prod" class="btn btn-primary btn-sm">+ Product</button>
                </div>
              </div>
            </div>

            <div class="grid-3">
              <div class="field">
                <label>Quantity</label>
                <input id="q-qty" type="number" min="1" value="${esc(d.qty)}" />
              </div>
              <div class="field">
                <label>Fixed Rate (₹) — editable</label>
                <input id="q-rate" type="number" min="0" value="${esc(d.rate)}" />
              </div>
              <div class="field">
                <label>Item Product Subtotal</label>
                <input type="text" readonly value="${fmtMoney((Number(d.qty) || 1) * (Number(d.rate) || 0))}" style="background:#FAF6EE; font-weight:700;" />
              </div>
            </div>

            <!-- Collapsible / Minimizable Add-ons, Color & Photos Section -->
            <div style="border:1px solid var(--gold-border); border-radius:10px; padding:10px 12px; margin-top:8px; background:#FFFDF8;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                <div style="font-size:13px; font-weight:700; color:var(--red-dark);">
                  🎨 Add-ons (Pico, Fall, Lining), Color & Cloth Photos
                  ${d.selected_addons.length ? `<span class="badge badge-vip" style="margin-left:6px;">${d.selected_addons.length} selected (${fmtMoney(d.selected_addons.reduce((s, a) => s + Number(a.rate || 0), 0))})</span>` : ""}
                </div>
                <button type="button" id="btn-toggle-addons" class="btn btn-outline btn-xs">
                  ${d.addons_minimized ? "＋ Expand Add-ons" : "− Minimize Add-ons"}
                </button>
              </div>

              ${!d.addons_minimized ? `
                <div style="margin-top:10px;">
                  <div class="grid-3" style="align-items:end;">
                    <div class="field">
                      <label>Fabric Color</label>
                      <div style="display:flex; align-items:center; gap:8px;">
                        <input id="q-color" type="color" value="${esc(d.fabric_color)}" style="width:46px; height:34px; padding:2px;" />
                        <span style="font-size:11.5px; color:var(--muted); font-family:monospace;">${esc(d.fabric_color)}</span>
                      </div>
                    </div>
                    <div class="field" style="grid-column: span 2;">
                      <label>Select Preset Add-on (Pico, Fall, Lining, etc.)</label>
                      <div class="inline-input-btn">
                        <select id="q-addon-select">
                          <option value="">-- Choose Add-on --</option>
                          ${allAddons.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMoney(a.rate)})</option>`).join("")}
                        </select>
                        <button type="button" id="btn-add-addon-preset" class="btn btn-primary btn-sm">+ New Add-on</button>
                      </div>
                    </div>
                  </div>

                  <div style="margin:4px 0 9px; display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    <span style="font-size:11.5px; color:var(--muted); font-weight:600;">Quick Tap:</span>
                    ${allAddons.slice(0, 6).map((a) => `
                      <button type="button" class="pill-btn" data-quick-addon="${esc(a.id)}">+ ${esc(a.name)} (${fmtMoney(a.rate)})</button>
                    `).join("")}
                  </div>

                  <div class="field">
                    <label>Selected Add-ons for This Product</label>
                    <div style="min-height:38px; border:1px solid var(--border); border-radius:8px; padding:6px 10px; display:flex; gap:6px; flex-wrap:wrap; align-items:center; background:#FFF;">
                      ${d.selected_addons.length ? d.selected_addons.map((a, idx) => `
                        <span class="addon-chip">${esc(a.name)} (${fmtMoney(a.rate)}) <button type="button" data-rm-addon="${idx}">×</button></span>
                      `).join("") : `<span style="font-size:12px; color:var(--muted);">No add-ons picked yet</span>`}
                    </div>
                  </div>

                  <div style="display:flex; gap:12px; align-items:flex-start; flex-wrap:wrap; margin-top:8px;">
                    <div style="flex:1; min-width:190px;">
                      <div style="font-size:11.5px; font-weight:600; color:var(--muted); margin-bottom:4px;">Cloth & Reference Photos (Google Drive)</div>
                      <div class="photo-grid">
                        ${d.photos.map((src, i) => `
                          <div class="photo-item">
                            <img class="photo-thumb" src="${src}" alt="Cloth" data-zoom="${src}" />
                            <button type="button" class="photo-del" data-del-qphoto="${i}">×</button>
                          </div>
                        `).join("")}
                        <label class="upload-box">
                          📷 Add Photo
                          <input id="q-photo-input" type="file" accept="image/*" multiple style="display:none;" />
                        </label>
                      </div>
                    </div>
                    <div style="flex:1; min-width:190px;" class="field">
                      <label>Notes for This Product</label>
                      <textarea id="q-item-notes" rows="2" placeholder="Neck design, piping, hook side...">${esc(d.item_notes)}</textarea>
                    </div>
                  </div>
                </div>
              ` : ""}
            </div>

            <!-- Add Product to Multi-Product Order CTA -->
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; gap:10px; flex-wrap:wrap;">
              <span style="font-size:12px; color:var(--muted);">Ordering 2+ blouses or another outfit? Click to add this product and keep adding more into one combined bill.</span>
              <button type="button" id="btn-push-cart" class="btn btn-gold">➕ Add Product to This Order</button>
            </div>

            ${d.cart_items.length ? `
              <div style="margin-top:12px; border-top:1.5px dashed var(--gold-border); padding-top:10px;">
                <div style="font-size:12px; font-weight:800; color:var(--red-dark); margin-bottom:6px;">COMBINED ORDER ITEMS (${d.cart_items.length})</div>
                ${d.cart_items.map((it, idx) => `
                  <div class="cart-item-row">
                    <div style="display:flex; align-items:center; gap:9px;">
                      <div class="color-swatch" style="background:${esc(it.fabric_color)};"></div>
                      <div>
                        <strong>${idx + 1}. ${esc(it.product_name)}</strong> (${esc(it.category)}) × ${it.qty} @ ${fmtMoney(it.rate)}
                        ${it.addons.length ? `<div style="font-size:11.5px; color:var(--muted);">Add-ons: ${it.addons.map((a) => `${esc(a.name)} (${fmtMoney(a.rate)})`).join(", ")}</div>` : ""}
                        ${it.notes ? `<div style="font-size:11px; color:var(--muted);">Note: ${esc(it.notes)}</div>` : ""}
                      </div>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px;">
                      <strong style="color:var(--red-dark);">${fmtMoney(it.item_total)}</strong>
                      <button type="button" class="btn btn-danger btn-xs" data-rm-cart="${idx}">✕</button>
                    </div>
                  </div>
                `).join("")}
              </div>
            ` : ""}
          </div>

          <!-- 4. Juvee Body Measurements -->
          <div class="card">
            <div class="section-head">
              <span>📏 Body Measurements — ${esc(d.category)} Measurement (Juvee Standard)</span>
              <div style="display:flex; gap:6px;">
                <button type="button" id="q-voice-btn" class="btn btn-outline btn-xs voice-btn">🎙️ Voice Note</button>
                <button type="button" id="btn-clear-meas" class="btn btn-outline btn-xs">Clear</button>
              </div>
            </div>

            <div class="grid-3">
              ${measFields.map((f) => `
                <div class="field">
                  <label>${esc(tLabel(f.key, f.label))}</label>
                  <input type="text" data-q-meas="${esc(f.key)}" value="${esc(d.measurements[f.key] || "")}" placeholder="${esc(f.placeholder || "")}" />
                </div>
              `).join("")}
            </div>

            ${d.category === "Blouse" ? `
              <div style="margin:6px 0 10px; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                <button type="button" id="btn-calc-arm" class="btn btn-outline btn-sm">🧮 Calculate Arm Round</button>
                <span style="font-size:11.5px; color:var(--muted);">Auto-estimates Arm Round from Upper/Center Chest or Armhole</span>
              </div>
            ` : ""}

            <div class="grid-2">
              <div class="field">
                <label>Measurement / Stitching Notes</label>
                <textarea id="q-fit-notes" rows="2" placeholder="Tap Voice Note or type fitting notes...">${esc(d.fitting_notes)}</textarea>
              </div>
              <div class="field">
                <label>Customer Permanent Style Preference</label>
                <textarea id="q-style-notes" rows="2" placeholder="e.g. Prefers silk lining, normal armhole">${esc(d.style_notes)}</textarea>
              </div>
            </div>

            ${pastMeas.length ? `
              <div style="margin-top:12px; border-top:1px solid var(--border); padding-top:10px;">
                <div style="font-size:12.5px; font-weight:700; color:var(--red-dark); margin-bottom:6px;">Past Measurements</div>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>Date</th><th>Type</th><th>Key Specs</th><th>Load</th></tr></thead>
                    <tbody>
                      ${pastMeas.slice(0, 5).map((m, idx) => `
                        <tr>
                          <td>${esc(m.recorded_at)}</td>
                          <td>${esc(m.garment_type)}</td>
                          <td style="font-size:11.5px;">${Object.entries(m.specs || {}).filter(([, v]) => v).slice(0, 6).map(([k, v]) => `<b>${esc(k)}</b>: ${esc(v)}`).join(", ")}</td>
                          <td><button type="button" class="btn btn-outline btn-xs" data-load-past="${idx}">Load</button></td>
                        </tr>
                      `).join("")}
                    </tbody>
                  </table>
                </div>
              </div>
            ` : ""}
          </div>
        </div>

        <!-- RIGHT STICKY COMBINED BILLING SUMMARY -->
        <aside class="sticky-billing">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
            <strong style="font-size:15.5px; color:var(--red-dark);">🧾 Combined Bill</strong>
            <span class="badge badge-vip">${d.cart_items.length || 1} Product${(d.cart_items.length || 1) > 1 ? "s" : ""}</span>
          </div>

          ${d.cart_items.length ? `
            <div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin-bottom:8px; font-size:12px;">
              ${d.cart_items.map((it, i) => `
                <div style="display:flex; justify-content:space-between; padding:2px 0;">
                  <span>${i + 1}. ${esc(it.product_name)} ×${it.qty}</span>
                  <strong>${fmtMoney(it.item_total)}</strong>
                </div>
              `).join("")}
            </div>
          ` : `
            <div style="background:var(--bg); border:1px solid var(--border); border-radius:8px; padding:7px 10px; margin-bottom:8px; font-size:12px; color:var(--muted);">
              Active Draft: <strong>${esc(d.product_name)}</strong> ×${d.qty}
            </div>
          `}

          <div class="bill-row"><span>Products Total</span><strong id="b-prod">${fmtMoney(bill.prodTotal)}</strong></div>
          <div class="bill-row"><span>Add-ons Total</span><strong id="b-addons">${fmtMoney(bill.addonsTotal)}</strong></div>
          <div class="bill-row"><span>Delivery Charge</span><strong id="b-deliv">${fmtMoney(bill.delivery)}</strong></div>
          <div class="bill-row grand"><span>Grand Total</span><span id="b-grand">${fmtMoney(bill.grandTotal)}</span></div>

          <div class="grid-2" style="margin-top:8px;">
            <div class="field">
              <label>Discount Type</label>
              <select id="q-disc-type">
                <option value="Fixed" ${d.discount_type === "Fixed" ? "selected" : ""}>Fixed (₹)</option>
                <option value="%" ${d.discount_type === "%" ? "selected" : ""}>Percent (%)</option>
              </select>
            </div>
            <div class="field">
              <label>Discount Value</label>
              <input id="q-disc-val" type="number" min="0" value="${esc(d.discount_value)}" />
            </div>
          </div>

          <div class="bill-row" style="font-weight:700;"><span>Net Payable</span><strong id="b-net">${fmtMoney(bill.netTotal)}</strong></div>

          <div class="grid-2" style="margin-top:8px;">
            <div class="field">
              <label>Advance Paid (₹)</label>
              <input id="q-advance" type="number" min="0" value="${esc(d.advance_paid)}" />
            </div>
            <div class="field">
              <label>Pay Method</label>
              <select id="q-pay-method">
                <option value="UPI" ${d.payment_method === "UPI" ? "selected" : ""}>UPI</option>
                <option value="Cash" ${d.payment_method === "Cash" ? "selected" : ""}>Cash</option>
                <option value="Card" ${d.payment_method === "Card" ? "selected" : ""}>Card</option>
              </select>
            </div>
          </div>

          <div id="b-due-box" class="bill-due-box ${bill.balance <= 0 ? "paid" : ""}">
            <span>${bill.balance <= 0 ? "Fully Paid ✓" : "Balance Due"}</span>
            <span id="b-balance">${fmtMoney(bill.balance)}</span>
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            <button type="button" id="btn-save-wa" class="btn btn-primary btn-full" style="padding:10px;">💬 Save & Share WhatsApp Bill</button>
            <button type="button" id="btn-save-new" class="btn btn-gold btn-full">➕ Save & Create New Order</button>
            <div class="grid-2">
              <button type="button" id="btn-save-only" class="btn btn-outline btn-sm">💾 Save Only</button>
              <button type="button" id="btn-reset-form" class="btn btn-danger btn-sm">Clear All</button>
            </div>
          </div>
        </aside>
      </div>
    `;

    function refreshBillingUI() {
      const b = calcDraftBilling();
      $("b-prod").textContent = fmtMoney(b.prodTotal);
      $("b-addons").textContent = fmtMoney(b.addonsTotal);
      $("b-deliv").textContent = fmtMoney(b.delivery);
      $("b-grand").textContent = fmtMoney(b.grandTotal);
      $("b-net").textContent = fmtMoney(b.netTotal);
      $("b-balance").textContent = fmtMoney(b.balance);
      const box = $("b-due-box");
      box.classList.toggle("paid", b.balance <= 0);
      box.firstElementChild.textContent = b.balance <= 0 ? "Fully Paid ✓" : "Balance Due";
    }

    // Customer Lookup
    $("q-phone").addEventListener("input", (e) => {
      d.phone = e.target.value;
      const digits = d.phone.replace(/\D/g, "").slice(-10);
      if (digits.length === 10) {
        const found = (state.data.customers || []).find((c) => String(c.phone).replace(/\D/g, "").slice(-10) === digits);
        if (found && (!d.customer || d.customer.id !== found.id)) {
          d.customer = found;
          d.name = found.name;
          d.address = found.address || "";
          d.style_notes = found.style_notes || "";
          const prev = (state.data.measurements || []).find((m) => m.customer_id === found.id && m.garment_type === d.category)
            || (state.data.measurements || []).find((m) => m.customer_id === found.id);
          if (prev && prev.specs) d.measurements = { ...prev.specs };
          render();
          showToast(`Recalled ${found.name}'s profile & measurements!`);
        }
      }
    });
    $("q-name").addEventListener("input", (e) => { d.name = e.target.value; });
    $("q-address").addEventListener("input", (e) => { d.address = e.target.value; });
    if ($("q-clear-cust")) {
      $("q-clear-cust").addEventListener("click", () => {
        d.customer = null; d.phone = ""; d.name = ""; d.address = ""; d.style_notes = ""; d.measurements = {};
        render();
      });
    }

    // Schedule & Custom Date
    $("q-schedule").addEventListener("change", (e) => {
      d.schedule = e.target.value;
      const sch = CFG.DELIVERY_SCHEDULES.find((s) => s.id === d.schedule);
      if (sch) {
        d.delivery_charge = sch.charge;
        if (sch.days !== null) d.delivery_date = todayStr(sch.days);
      }
      render();
    });
    $("q-order-date").addEventListener("change", (e) => { d.order_date = e.target.value; });
    $("q-due-date").addEventListener("change", (e) => { d.delivery_date = e.target.value; d.schedule = "custom"; render(); });
    $("q-due-time").addEventListener("change", (e) => { d.due_time = e.target.value; });
    $("q-deliv-charge").addEventListener("input", (e) => { d.delivery_charge = Number(e.target.value) || 0; refreshBillingUI(); });

    // Category & Preset Fixed-Rate Products
    $("q-category").addEventListener("change", (e) => {
      d.category = e.target.value;
      const firstProd = (state.data.products || []).find((p) => p.category === d.category);
      d.product_name = firstProd ? firstProd.name : d.category;
      d.rate = firstProd ? firstProd.rate : 0;
      render();
    });
    $("q-product").addEventListener("change", (e) => {
      d.product_name = e.target.value;
      const prod = (state.data.products || []).find((p) => p.name === d.product_name && p.category === d.category);
      if (prod) d.rate = prod.rate;
      render();
    });
    $("q-qty").addEventListener("input", (e) => { d.qty = Math.max(1, Number(e.target.value) || 1); render(); });
    $("q-rate").addEventListener("input", (e) => { d.rate = Number(e.target.value) || 0; refreshBillingUI(); });

    $("btn-add-cat").addEventListener("click", () => openQuickModal("category", null, (name) => { d.category = name; }));
    $("btn-add-prod").addEventListener("click", () => openQuickModal("product", null, (prod) => {
      d.category = prod.category; d.product_name = prod.name; d.rate = prod.rate;
    }));

    // Minimize / Expand Add-ons Toggle
    $("btn-toggle-addons").addEventListener("click", () => {
      d.addons_minimized = !d.addons_minimized;
      render();
    });

    if (!d.addons_minimized) {
      $("q-color").addEventListener("input", (e) => { d.fabric_color = e.target.value; });
      $("q-addon-select").addEventListener("change", (e) => {
        const addon = (state.data.addons || []).find((a) => a.id === e.target.value);
        if (addon) { d.selected_addons.push({ name: addon.name, rate: addon.rate }); render(); }
      });
      el.querySelectorAll("[data-quick-addon]").forEach((b) => {
        b.addEventListener("click", () => {
          const addon = (state.data.addons || []).find((a) => a.id === b.getAttribute("data-quick-addon"));
          if (addon) { d.selected_addons.push({ name: addon.name, rate: addon.rate }); render(); }
        });
      });
      el.querySelectorAll("[data-rm-addon]").forEach((b) => {
        b.addEventListener("click", () => { d.selected_addons.splice(Number(b.getAttribute("data-rm-addon")), 1); render(); });
      });
      $("btn-add-addon-preset").addEventListener("click", () => openQuickModal("addon", null, (addon) => {
        d.selected_addons.push({ name: addon.name, rate: addon.rate });
      }));
      $("q-item-notes").addEventListener("input", (e) => { d.item_notes = e.target.value; });

      $("q-photo-input").addEventListener("change", async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        showToast("Compressing & uploading photo(s)...");
        for (const file of files) {
          try {
            const url = await API.uploadPhoto(file, previewOrderCode, state.session);
            d.photos.push(url);
          } catch (err) { showToast("Upload error: " + err.message); }
        }
        render();
      });
      el.querySelectorAll("[data-del-qphoto]").forEach((b) => {
        b.addEventListener("click", () => { d.photos.splice(Number(b.getAttribute("data-del-qphoto")), 1); render(); });
      });
      bindLightbox(el);
    }

    // Add Product to Multi-Product Cart
    $("btn-push-cart").addEventListener("click", () => {
      const addonsTotal = d.selected_addons.reduce((s, a) => s + (Number(a.rate) || 0), 0);
      const lineProd = (Number(d.qty) || 1) * (Number(d.rate) || 0);
      d.cart_items.push({
        item_no: `${previewOrderCode}-${d.cart_items.length + 1}`,
        category: d.category,
        product_name: d.product_name,
        qty: Number(d.qty) || 1,
        rate: Number(d.rate) || 0,
        fabric_color: d.fabric_color,
        addons: [...d.selected_addons],
        addons_total: addonsTotal,
        item_total: lineProd + addonsTotal,
        notes: d.item_notes
      });
      d.selected_addons = [];
      d.item_notes = "";
      d.qty = 1;
      render();
      showToast("Product added to combined order! Add another or Save.");
    });
    el.querySelectorAll("[data-rm-cart]").forEach((b) => {
      b.addEventListener("click", () => { d.cart_items.splice(Number(b.getAttribute("data-rm-cart")), 1); render(); });
    });

    // Measurements
    el.querySelectorAll("[data-q-meas]").forEach((inp) => {
      inp.addEventListener("input", () => { d.measurements[inp.getAttribute("data-q-meas")] = inp.value; });
    });
    $("q-fit-notes").addEventListener("input", (e) => { d.fitting_notes = e.target.value; });
    $("q-style-notes").addEventListener("input", (e) => { d.style_notes = e.target.value; });
    setupVoiceButton($("q-voice-btn"), $("q-fit-notes"), (val) => { d.fitting_notes = val; });

    $("btn-clear-meas").addEventListener("click", () => { d.measurements = {}; render(); });
    if ($("btn-calc-arm")) {
      $("btn-calc-arm").addEventListener("click", () => {
        const chest = parseFloat(d.measurements.center_chest || d.measurements.upper_chest);
        const armhole = parseFloat(d.measurements.armhole);
        let est = 0;
        if (armhole > 0) est = +(armhole * 2 + 1).toFixed(1);
        else if (chest > 0) est = +(chest * 0.44).toFixed(1);
        if (est > 0) {
          d.measurements.arm_round = String(est);
          render();
          showToast(`Calculated Arm Round: ${est} in`);
        } else {
          showToast("Enter Upper/Center Chest or Armhole first.");
        }
      });
    }
    el.querySelectorAll("[data-load-past]").forEach((b) => {
      b.addEventListener("click", () => {
        const m = pastMeas[Number(b.getAttribute("data-load-past"))];
        if (m && m.specs) { d.measurements = { ...m.specs }; render(); showToast("Past measurements loaded!"); }
      });
    });

    // Billing Inputs
    $("q-disc-type").addEventListener("change", (e) => { d.discount_type = e.target.value; refreshBillingUI(); });
    $("q-disc-val").addEventListener("input", (e) => { d.discount_value = Number(e.target.value) || 0; refreshBillingUI(); });
    $("q-advance").addEventListener("input", (e) => { d.advance_paid = Number(e.target.value) || 0; refreshBillingUI(); });
    $("q-pay-method").addEventListener("change", (e) => { d.payment_method = e.target.value; });

    function submitDraft(mode) {
      const cleanPhone = String(d.phone || "").replace(/\D/g, "").slice(-10);
      if (cleanPhone.length < 10 || !d.name.trim()) {
        showToast("Please enter a valid 10-digit phone number and customer name.");
        return;
      }

      const items = d.cart_items.length ? [...d.cart_items] : [{
        item_no: `${previewOrderCode}-1`,
        category: d.category,
        product_name: d.product_name,
        qty: Number(d.qty) || 1,
        rate: Number(d.rate) || 0,
        fabric_color: d.fabric_color,
        addons: [...d.selected_addons],
        addons_total: d.selected_addons.reduce((s, a) => s + (Number(a.rate) || 0), 0),
        item_total: (Number(d.qty) || 1) * (Number(d.rate) || 0) + d.selected_addons.reduce((s, a) => s + (Number(a.rate) || 0), 0),
        notes: d.item_notes
      }];

      const b = calcDraftBilling();
      const garmentSummary = items.length === 1
        ? `${items[0].product_name}${items[0].qty > 1 ? " ×" + items[0].qty : ""}`
        : `${items[0].product_name} + ${items.length - 1} more`;

      const saved = API.createOrderOptimistic(state.data, {
        customer_phone: cleanPhone,
        customer_name: d.name.trim(),
        customer_address: d.address.trim(),
        customer_style_notes: d.style_notes.trim(),
        garment_type: items[0].category || d.category,
        garment_title: garmentSummary,
        items,
        measurements: { ...d.measurements },
        fitting_notes: d.fitting_notes.trim(),
        photos: [...d.photos],
        order_date: d.order_date,
        delivery_schedule: (CFG.DELIVERY_SCHEDULES.find((s) => s.id === d.schedule) || {}).label || "Custom Date",
        delivery_date: d.delivery_date,
        due_time: d.due_time,
        delivery_charge: b.delivery,
        discount_type: d.discount_type,
        discount_value: Number(d.discount_value) || 0,
        subtotal_products: b.prodTotal,
        subtotal_addons: b.addonsTotal,
        total_amount: b.netTotal,
        advance_paid: b.advance,
        payment_method: d.payment_method
      }, state.session, (err) => showToast("Cloud sync warning: " + err.message));

      state.draft = makeFreshDraft();
      showToast(`Combined Order ${saved.id} saved!`);

      if (mode === "wa") {
        window.open(buildWhatsAppLink(saved.customer_phone, orderBillMessage(saved)), "_blank");
        setView("dashboard");
      } else if (mode === "new") {
        render();
      } else {
        setView("dashboard");
      }
    }

    $("btn-save-wa").addEventListener("click", () => submitDraft("wa"));
    $("btn-save-new").addEventListener("click", () => submitDraft("new"));
    $("btn-save-only").addEventListener("click", () => submitDraft("only"));
    $("btn-reset-form").addEventListener("click", () => { state.draft = makeFreshDraft(); render(); });
  }

  // ============================================================
  // 3. EDIT CUSTOMER ENTRY & ORDER DETAILS
  // ============================================================
  function openOrderEditor(orderId) {
    const order = (state.data.orders || []).find((o) => o.id === orderId);
    if (!order) return;
    state.editingOrderId = orderId;
    state.editTab = "edit";
    state.editPhotos = [...(order.photos || [])];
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
    const stageIdx = CFG.STAGES.indexOf(o.stage);
    const payStatus = o.payment_status || API.computePaymentStatus(o.total_amount, o.advance_paid);
    const trackUrl = getTrackingUrl(o.id);

    el.innerHTML = `
      <div class="card-header">
        <div>
          <button class="btn btn-outline btn-xs" id="back-dash-btn" style="margin-bottom:6px;">← Dashboard</button>
          <h2 style="font-size:20px; font-weight:800; color:var(--red-dark);">Edit Order ${esc(o.id)} — ${esc(o.customer_name)}</h2>
          <div style="font-size:12.5px; color:var(--muted); margin-top:3px;">
            <span class="badge stage-${esc(o.stage)}">${esc(o.stage)}</span>
            ${isStaffDesk() ? `<span class="badge pay-${esc(payStatus)}" style="margin-left:5px;">Bill: ${esc(payStatus)}</span>` : ""}
            ${custOrders.length >= 2 ? `<span class="badge badge-vip" style="margin-left:5px;">★ VIP (${custOrders.length} Orders)</span>` : ""}
          </div>
        </div>
        <div style="display:flex; gap:7px; flex-wrap:wrap;">
          <button class="btn btn-gold btn-sm" id="edit-copy-track">🔗 Share Track Link</button>
          <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${trackUrl}">👁️ Preview Tracker</a>
          <button class="btn btn-outline btn-sm" id="edit-print-slip">🖨️ Tailor Slip</button>
          ${isStaffDesk() ? `<button class="btn btn-outline btn-sm" id="edit-print-inv">🧾 Invoice</button>` : ""}
          <button class="btn btn-primary btn-sm" id="edit-save-btn">✓ Save Changes</button>
        </div>
      </div>

      <!-- Stage Stepper + Assigned Masters Display -->
      <div class="stage-stepper">
        <div class="step-list">
          ${CFG.STAGES.map((st, idx) => `
            <button type="button" class="step-pill ${idx < stageIdx ? "done" : idx === stageIdx ? "current" : ""}" data-set-stage="${esc(st)}">
              ${idx < stageIdx ? "✓ " : ""}${esc(tLabel(st, st))}
            </button>
          `).join("")}
        </div>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; font-size:12px;">
          <span>✂️ Cutting: <strong>${esc(o.cutting_master || "Not Assigned")}</strong> <button class="btn btn-outline btn-xs" id="reassign-cut-btn">Assign</button></span>
          <span>🧵 Stitching: <strong>${esc(o.stitching_master || "Not Assigned")}</strong> <button class="btn btn-outline btn-xs" id="reassign-stitch-btn">Assign</button></span>
        </div>
      </div>

      <div class="order-workspace">
        <div>
          <div class="card">
            <div class="section-head crimson"><span>👤 Customer & Delivery Details</span></div>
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

            ${(o.items && o.items.length) ? `
              <div style="margin-top:10px; border-top:1px solid var(--border); padding-top:10px;">
                <div style="font-size:12px; font-weight:700; color:var(--red-dark); margin-bottom:6px;">PRODUCTS IN THIS COMBINED ORDER</div>
                ${o.items.map((it, i) => `
                  <div class="cart-item-row">
                    <div style="display:flex; align-items:center; gap:8px;">
                      <div class="color-swatch" style="background:${esc(it.fabric_color || "#8B1E24")};"></div>
                      <div>
                        <strong>${i + 1}. ${esc(it.product_name)}</strong> × ${it.qty || 1}
                        ${(it.addons && it.addons.length) ? `<div style="font-size:11.5px; color:var(--muted);">Add-ons: ${it.addons.map((a) => `${esc(a.name)} (${fmtMoney(a.rate)})`).join(", ")}</div>` : ""}
                      </div>
                    </div>
                    ${isStaffDesk() ? `<strong>${fmtMoney(it.item_total)}</strong>` : ""}
                  </div>
                `).join("")}
              </div>
            ` : ""}
          </div>

          <div class="card">
            <div class="section-head">
              <span>📏 Measurements (${esc(o.garment_type)})</span>
              <div style="display:flex; gap:6px;">
                <button type="button" class="pill-btn ${state.editTab === "edit" ? "active" : ""}" id="tab-edit-meas">Edit Current</button>
                <button type="button" class="pill-btn ${state.editTab === "history" ? "active" : ""}" id="tab-hist-meas">Past History (${history.length})</button>
              </div>
            </div>

            ${state.editTab === "edit" ? `
              <div class="grid-3">
                ${fields.map((f) => {
                  const origVal = (o.measurements && o.measurements[f.key]) || "";
                  return `
                    <div class="field">
                      <label><span>${esc(tLabel(f.key, f.label))}</span><span id="diff-${esc(f.key)}" style="font-size:10px; color:var(--amber);"></span></label>
                      <input type="text" data-edit-meas="${esc(f.key)}" data-orig="${esc(origVal)}" value="${esc(origVal)}" />
                    </div>
                  `;
                }).join("")}
              </div>
              <div class="field">
                <label>Stitching & Fit Notes <button type="button" id="edit-voice-btn" class="btn btn-outline btn-xs voice-btn">🎙️ Voice</button></label>
                <textarea id="edit-fit-notes" rows="2">${esc(o.fitting_notes || "")}</textarea>
              </div>
            ` : `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Date</th><th>Garment</th><th>Specs</th><th>Notes</th></tr></thead>
                  <tbody>
                    ${history.length ? history.map((h) => `
                      <tr>
                        <td>${esc(h.recorded_at)}</td>
                        <td>${esc(h.garment_type)}</td>
                        <td style="font-size:11.5px;">${Object.entries(h.specs || {}).filter(([, v]) => v).map(([k, v]) => `<b>${esc(k)}</b>: ${esc(v)}`).join(", ")}</td>
                        <td style="font-size:11.5px;">${esc(h.fit_notes)}</td>
                      </tr>
                    `).join("") : `<tr><td colspan="4" style="color:var(--muted);">No measurement history yet.</td></tr>`}
                  </tbody>
                </table>
              </div>
            `}
          </div>

          <div class="card">
            <div class="section-head"><span>✂️ Trial & Alteration Log</span></div>
            <div style="display:flex; gap:8px; margin-bottom:10px;">
              <input id="new-alt-input" type="text" placeholder="e.g. Trial 1: Loosen right arm round..." style="flex:1; padding:8px 10px; border:1px solid var(--border); border-radius:7px;" />
              <button type="button" id="add-alt-btn" class="btn btn-primary btn-sm">+ Add</button>
            </div>
            ${alterations.length ? alterations.map((a) => `
              <div style="display:flex; justify-content:space-between; align-items:center; padding:7px 10px; border:1px solid var(--border); border-radius:8px; margin-bottom:6px; background:${a.resolved ? "#EBF9F1" : "#FFF"};">
                <label style="display:flex; align-items:center; gap:8px; text-decoration:${a.resolved ? "line-through" : "none"};">
                  <input type="checkbox" data-toggle-alt="${esc(a.id)}" ${a.resolved ? "checked" : ""} />
                  <span>${esc(a.notes)}</span>
                </label>
                <span style="font-size:11px; color:var(--muted);">${esc(a.trial_date)}</span>
              </div>
            `).join("") : `<p style="font-size:12px; color:var(--muted);">No trial notes yet.</p>`}
          </div>
        </div>

        <div>
          <div class="card">
            <div class="section-head crimson"><span>📷 Photos & Live Track QR</span></div>
            <div style="display:flex; gap:10px; align-items:center; margin-bottom:10px;">
              <img class="qr-preview" src="${qrImgUrl(trackUrl)}" alt="QR" />
              <div style="font-size:12px; color:var(--muted);">Customers can scan this QR or click the shared tracking link to follow their order live.</div>
            </div>
            <div class="photo-grid">
              ${state.editPhotos.map((src, i) => `
                <div class="photo-item">
                  <img class="photo-thumb" src="${src}" alt="Photo" data-zoom="${src}" />
                  <button type="button" class="photo-del" data-del-ephoto="${i}">×</button>
                </div>
              `).join("")}
              <label class="upload-box">
                + Add Photo
                <input id="edit-photo-input" type="file" accept="image/*" multiple style="display:none;" />
              </label>
            </div>
          </div>

          ${isStaffDesk() ? `
            <div class="sticky-billing">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <strong style="font-size:15px; color:var(--red-dark);">💳 Billing & Payments</strong>
                <span class="badge pay-${esc(payStatus)}">${esc(payStatus)}</span>
              </div>
              <div class="bill-row"><span>Combined Total</span><strong>${fmtMoney(o.total_amount)}</strong></div>
              <div class="bill-row"><span>Total Paid</span><strong style="color:var(--success);">${fmtMoney(o.advance_paid)}</strong></div>
              <div class="bill-due-box ${Number(o.balance_due) <= 0 ? "paid" : ""}">
                <span>${Number(o.balance_due) <= 0 ? "Fully Paid ✓" : "Balance Due"}</span>
                <span>${fmtMoney(o.balance_due)}</span>
              </div>

              ${Number(o.balance_due) > 0 ? `
                <button type="button" id="edit-collect-btn" class="btn btn-pay btn-full" style="margin-bottom:8px; padding:10px;">
                  ₹ Collect Balance (${fmtMoney(o.balance_due)}) / Mark Paid
                </button>
              ` : ""}

              ${payments.length ? `
                <div style="margin:10px 0; font-size:12px; border-top:1px solid var(--border); padding-top:8px;">
                  <div style="font-weight:700; color:var(--muted); margin-bottom:5px;">PAYMENT HISTORY</div>
                  ${payments.map((p) => `
                    <div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px dashed var(--border);">
                      <span>${esc(p.paid_at)} • ${esc(p.method)}</span>
                      <strong>${fmtMoney(p.amount)}</strong>
                    </div>
                  `).join("")}
                </div>
              ` : ""}

              <a class="btn btn-wa btn-full" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, o.stage === "Ready" ? orderReadyMessage(o) : orderBillMessage(o))}">
                💬 Send WhatsApp Bill + Track Link
              </a>
            </div>
          ` : ""}
        </div>
      </div>
    `;

    $("back-dash-btn").addEventListener("click", () => setView("dashboard"));
    $("edit-copy-track").addEventListener("click", () => copyTrackingLink(o.id));
    $("edit-print-slip").addEventListener("click", () => printJobSlip(o.id));
    if ($("edit-print-inv")) $("edit-print-inv").addEventListener("click", () => printCustomerInvoice(o.id));
    $("tab-edit-meas").addEventListener("click", () => { state.editTab = "edit"; render(); });
    $("tab-hist-meas").addEventListener("click", () => { state.editTab = "history"; render(); });
    $("reassign-cut-btn").addEventListener("click", () => openAssignMasterModal(o.id, "Cutting"));
    $("reassign-stitch-btn").addEventListener("click", () => openAssignMasterModal(o.id, "Stitching"));

    el.querySelectorAll("[data-edit-meas]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const key = inp.getAttribute("data-edit-meas");
        const orig = inp.getAttribute("data-orig");
        const diff = $("diff-" + key);
        if (inp.value.trim() !== orig) {
          inp.classList.add("edited");
          if (diff) diff.textContent = orig ? `(was ${orig})` : "(new)";
        } else {
          inp.classList.remove("edited");
          if (diff) diff.textContent = "";
        }
      });
    });

    if ($("edit-voice-btn")) setupVoiceButton($("edit-voice-btn"), $("edit-fit-notes"));
    el.querySelectorAll("[data-set-stage]").forEach((btn) => btn.addEventListener("click", () => handleStageChangeRequest(o.id, btn.getAttribute("data-set-stage"))));

    $("edit-save-btn").addEventListener("click", () => {
      const measurements = { ...(o.measurements || {}) };
      el.querySelectorAll("[data-edit-meas]").forEach((inp) => { measurements[inp.getAttribute("data-edit-meas")] = inp.value.trim(); });
      API.updateOrderOptimistic(state.data, {
        id: o.id,
        customer_name: $("edit-name").value.trim(),
        customer_phone: $("edit-phone").value.trim(),
        customer_address: $("edit-address").value.trim(),
        customer_style_notes: $("edit-style-notes").value.trim(),
        garment_title: $("edit-title").value.trim(),
        delivery_date: $("edit-delivery").value,
        due_time: $("edit-due-time").value,
        measurements,
        fitting_notes: $("edit-fit-notes") ? $("edit-fit-notes").value.trim() : o.fitting_notes,
        photos: state.editPhotos
      }, state.session, (err) => showToast("Sync error: " + err.message));
      render();
      showToast("Order updated!");
    });

    $("add-alt-btn").addEventListener("click", () => {
      const val = $("new-alt-input").value.trim();
      if (!val) return;
      API.addAlterationOptimistic(state.data, o.id, val, state.session, (err) => showToast("Sync error: " + err.message));
      render();
      showToast("Trial alteration note added");
    });
    el.querySelectorAll("[data-toggle-alt]").forEach((chk) => chk.addEventListener("change", () => {
      API.toggleAlterationOptimistic(state.data, chk.getAttribute("data-toggle-alt"), chk.checked, state.session, (err) => showToast("Sync error: " + err.message));
      render();
    }));

    $("edit-photo-input").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      showToast("Uploading photo(s)...");
      for (const file of files) {
        const url = await API.uploadPhoto(file, o.id, state.session);
        state.editPhotos.push(url);
      }
      render();
    });
    el.querySelectorAll("[data-del-ephoto]").forEach((b) => b.addEventListener("click", () => { state.editPhotos.splice(Number(b.getAttribute("data-del-ephoto")), 1); render(); }));
    bindLightbox(el);

    if ($("edit-collect-btn")) $("edit-collect-btn").addEventListener("click", () => openSettleModal(o.id, null));
  }

  // ============================================================
  // 4. PRODUCTION BOARD (MASTER ASSIGNMENT ON CUTTING & STITCHING!)
  // ============================================================
  function renderProductionBoard(el) {
    const stages = ["Placed", "Cutting", "Stitching", "Trial", "Ready"];
    const employees = (state.data.staff || []).filter((s) => s.access_level === "employee" || String(s.role).toLowerCase().includes("master"));
    let orders = (state.data.orders || []).filter((o) => o.stage !== "Delivered");

    if (state.session.access_level === "employee") {
      orders = orders.filter((o) => o.cutting_master === state.session.name || o.stitching_master === state.session.name || (!o.cutting_master && o.stage === "Placed"));
    } else if (state.boardEmpFilter !== "All") {
      orders = orders.filter((o) => o.cutting_master === state.boardEmpFilter || o.stitching_master === state.boardEmpFilter);
    }

    el.innerHTML = `
      <div class="card-header">
        <div>
          <h2 style="font-size:19px; font-weight:800; color:var(--red-dark);">Workshop Production Board</h2>
          <p style="font-size:12.5px; color:var(--muted);">Transferring to <strong>Cutting</strong> prompts for Cutting Master; transferring to <strong>Stitching</strong> prompts for Stitching Master; transferring to <strong>Delivered</strong> settles the bill.</p>
        </div>
        ${isStaffDesk() ? `
          <select id="board-emp-filter" class="btn btn-outline btn-sm">
            <option value="All">All Employees</option>
            ${employees.map((e) => `<option value="${esc(e.name)}" ${state.boardEmpFilter === e.name ? "selected" : ""}>${esc(e.name)} (${esc(e.role)})</option>`).join("")}
          </select>
        ` : ""}
      </div>

      <div class="kanban-grid">
        ${stages.map((st, idx) => {
          const items = orders.filter((o) => o.stage === st);
          const nextSt = CFG.STAGES[idx + 1];
          return `
            <div class="kanban-col">
              <div class="kanban-col-head">
                <span>${esc(tLabel(st, st))}</span>
                <span class="badge stage-${esc(st)}">${items.length}</span>
              </div>
              ${items.map((o) => `
                <div class="kanban-card">
                  <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                    <strong style="font-size:11.5px; color:var(--muted);">${esc(o.id)}</strong>
                    ${isDelayRisk(o) ? `<span class="badge badge-risk">Urgent</span>` : ""}
                  </div>
                  <h4>${esc(o.garment_title)}</h4>
                  <div class="kanban-meta">
                    👤 ${esc(o.customer_name)}<br />
                    ✂️ Cut: <strong>${esc(o.cutting_master || "Unassigned")}</strong><br />
                    🧵 Stitch: <strong>${esc(o.stitching_master || "Unassigned")}</strong><br />
                    📅 Due: <strong>${esc(o.delivery_date)}</strong>
                  </div>
                  <div style="display:flex; gap:5px;">
                    <button class="btn btn-outline btn-xs" data-open-order="${esc(o.id)}">Details</button>
                    <button class="btn btn-primary btn-xs" style="flex:1;" data-advance="${esc(o.id)}" data-next="${esc(nextSt)}">${esc(tLabel(nextSt, nextSt))} →</button>
                  </div>
                </div>
              `).join("") || `<p style="font-size:12px; color:var(--muted); text-align:center; padding:18px 0;">Empty</p>`}
            </div>
          `;
        }).join("")}
      </div>
    `;

    if ($("board-emp-filter")) $("board-emp-filter").addEventListener("change", (e) => { state.boardEmpFilter = e.target.value; render(); });
    el.querySelectorAll("[data-open-order]").forEach((b) => b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-open-order"))));
    el.querySelectorAll("[data-advance]").forEach((b) => b.addEventListener("click", () => handleStageChangeRequest(b.getAttribute("data-advance"), b.getAttribute("data-next"))));
  }

  // ============================================================
  // 5. PRESET PRODUCTS & ADD-ONS (FULLY EDITABLE!)
  // ============================================================
  function renderCatalog(el) {
    const products = state.data.products || [];
    const addons = state.data.addons || [];

    el.innerHTML = `
      <div class="grid-2" style="align-items:start;">
        <!-- Preset Products -->
        <div class="card">
          <div class="card-header">
            <h3>🏷️ Preset Products & Fixed Rates (${products.length})</h3>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-outline btn-sm" id="cat-add-category">+ Category</button>
              <button class="btn btn-primary btn-sm" id="cat-add-product">+ Add Product</button>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Product</th>
                  <th>Rate</th>
                  ${isOwner() ? "<th>Preset Wages (Cut/Stitch)</th>" : ""}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${products.map((p) => `
                  <tr>
                    <td><span class="badge stage-Placed">${esc(p.category)}</span></td>
                    <td><strong>${esc(p.name)}</strong></td>
                    <td><strong style="color:var(--red-dark);">${fmtMoney(p.rate)}</strong></td>
                    ${isOwner() ? `<td style="font-size:12px; color:var(--muted);">${fmtMoney(p.cutting_wage)} / ${fmtMoney(p.stitching_wage)}</td>` : ""}
                    <td>
                      <div style="display:flex; gap:5px;">
                        <button class="btn btn-outline btn-xs" data-edit-prod="${esc(p.id)}" title="Edit Product & Rate">✏️ Edit</button>
                        <button class="btn btn-danger btn-xs" data-del-prod="${esc(p.id)}">✕</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Preset Add-ons -->
        <div class="card">
          <div class="card-header">
            <h3>✨ Preset Add-ons (Pico, Fall, Lining) (${addons.length})</h3>
            <button class="btn btn-primary btn-sm" id="cat-add-addon">+ Add Add-on</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Add-on Name</th><th>Fixed Rate</th><th>Actions</th></tr></thead>
              <tbody>
                ${addons.map((a) => `
                  <tr>
                    <td><strong>${esc(a.name)}</strong></td>
                    <td><strong style="color:var(--red-dark);">${fmtMoney(a.rate)}</strong></td>
                    <td>
                      <div style="display:flex; gap:5px;">
                        <button class="btn btn-outline btn-xs" data-edit-addon="${esc(a.id)}" title="Edit Add-on">✏️ Edit</button>
                        <button class="btn btn-danger btn-xs" data-del-addon="${esc(a.id)}">✕</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $("cat-add-category").addEventListener("click", () => openQuickModal("category"));
    $("cat-add-product").addEventListener("click", () => openQuickModal("product"));
    $("cat-add-addon").addEventListener("click", () => openQuickModal("addon"));

    el.querySelectorAll("[data-edit-prod]").forEach((b) => {
      b.addEventListener("click", () => {
        const prod = products.find((p) => p.id === b.getAttribute("data-edit-prod"));
        if (prod) openQuickModal("product", prod);
      });
    });
    el.querySelectorAll("[data-del-prod]").forEach((b) => {
      b.addEventListener("click", () => {
        API.deleteProductOptimistic(state.data, b.getAttribute("data-del-prod"), state.session, (err) => showToast("Sync error: " + err.message));
        render();
        showToast("Product removed");
      });
    });
    el.querySelectorAll("[data-edit-addon]").forEach((b) => {
      b.addEventListener("click", () => {
        const addon = addons.find((a) => a.id === b.getAttribute("data-edit-addon"));
        if (addon) openQuickModal("addon", addon);
      });
    });
    el.querySelectorAll("[data-del-addon]").forEach((b) => {
      b.addEventListener("click", () => {
        API.deleteAddonOptimistic(state.data, b.getAttribute("data-del-addon"), state.session, (err) => showToast("Sync error: " + err.message));
        render();
        showToast("Add-on removed");
      });
    });
  }

  // ============================================================
  // 6. CUSTOMERS DIRECTORY
  // ============================================================
  function renderCustomers(el) {
    const q = state.searchQuery.toLowerCase();
    const customers = (state.data.customers || []).filter((c) =>
      !q || c.name.toLowerCase().includes(q) || String(c.phone).includes(q) || String(c.address || "").toLowerCase().includes(q)
    );
    const orders = state.data.orders || [];

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Customers Directory (${customers.length})</h3>
          <button class="btn btn-primary btn-sm" id="cust-new-order-btn">+ New Order</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Customer & Phone</th><th>Address</th><th>Orders</th><th>Pending</th><th>Action</th></tr></thead>
            <tbody>
              ${customers.map((c) => {
                const cOrders = orders.filter((o) => o.customer_id === c.id);
                const pending = cOrders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
                return `
                  <tr>
                    <td><strong>${esc(c.id)}</strong></td>
                    <td>
                      <strong>${esc(c.name)}</strong> ${cOrders.length >= 2 ? `<span class="badge badge-vip">VIP</span>` : ""}<br />
                      <span style="font-size:11.5px; color:var(--muted);">+91 ${esc(c.phone)}</span>
                    </td>
                    <td style="font-size:12px;">${esc(c.address || "-")}</td>
                    <td><strong>${cOrders.length}</strong></td>
                    <td><strong style="color:${pending > 0 ? "var(--danger)" : "var(--success)"};">${fmtMoney(pending)}</strong></td>
                    <td><button class="btn btn-outline btn-xs" data-quick-for="${esc(c.id)}">+ Draft Order</button></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $("cust-new-order-btn").addEventListener("click", () => setView("quick-order"));
    el.querySelectorAll("[data-quick-for]").forEach((b) => {
      b.addEventListener("click", () => {
        const cust = customers.find((c) => c.id === b.getAttribute("data-quick-for"));
        state.draft = makeFreshDraft();
        if (cust) {
          state.draft.customer = cust;
          state.draft.phone = cust.phone;
          state.draft.name = cust.name;
          state.draft.address = cust.address || "";
          state.draft.style_notes = cust.style_notes || "";
          const prev = (state.data.measurements || []).find((m) => m.customer_id === cust.id);
          if (prev && prev.specs) state.draft.measurements = { ...prev.specs };
        }
        setView("quick-order");
      });
    });
  }

  // ============================================================
  // 7. EMPLOYEES & WAGES (CUSTOM ROLES + AUTO PRESET PRODUCT WAGES)
  // ============================================================
  function renderEmployees(el) {
    const staff = state.data.staff || [];
    const orders = state.data.orders || [];
    const products = state.data.products || [];

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3>🧑‍🤝‍🧑 Employees, Custom Roles & Auto Preset Wages</h3>
            <p style="font-size:12px; color:var(--muted);">Wages are auto-calculated from each product's preset Cutting & Stitching rates when orders are assigned on the Production Board.</p>
          </div>
          ${isOwner() ? `<button class="btn btn-primary btn-sm" id="btn-add-emp">+ Add Employee & Role</button>` : ""}
        </div>

        <div class="kpi-grid">
          ${staff.map((s) => {
            const cutJobs = orders.filter((o) => o.cutting_master === s.name);
            const stitchJobs = orders.filter((o) => o.stitching_master === s.name);
            const cutWage = cutJobs.reduce((sum, o) => sum + (Number(o.cutting_wage_total) || 0), 0);
            const stitchWage = stitchJobs.reduce((sum, o) => sum + (Number(o.stitching_wage_total) || 0), 0);
            const totalEarned = cutWage + stitchWage;
            return `
              <div class="kpi-card">
                <div class="kpi-top">
                  <span class="kpi-label">${esc(s.name)}</span>
                  <span class="badge badge-vip">${esc(s.role)}</span>
                </div>
                <div class="kpi-value">${isOwner() ? fmtMoney(totalEarned) : `${cutJobs.length + stitchJobs.length} Jobs`}</div>
                <div class="kpi-sub">
                  ✂️ Cut: ${cutJobs.length} ${isOwner() ? `(${fmtMoney(cutWage)})` : ""} •
                  🧵 Stitch: ${stitchJobs.length} ${isOwner() ? `(${fmtMoney(stitchWage)})` : ""}
                </div>
                ${isOwner() ? `
                  <div style="display:flex; gap:6px; margin-top:10px;">
                    <button class="btn btn-outline btn-xs" data-edit-emp="${esc(s.id)}">✏️ Edit Role/PIN</button>
                    ${s.id !== state.session.id ? `<button class="btn btn-danger btn-xs" data-del-emp="${esc(s.id)}">Remove</button>` : ""}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </div>

      ${isOwner() ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h3>⚙️ Preset Wage Chart per Product (Hidden from Customer Order Form)</h3>
              <p style="font-size:12px; color:var(--muted);">Edit the preset Cutting Master & Stitching Master wage for each product below.</p>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Category</th><th>Product</th><th>Customer Rate</th><th>Cutting Master Wage</th><th>Stitching Master Wage</th><th>Edit</th></tr></thead>
              <tbody>
                ${products.map((p) => `
                  <tr>
                    <td><span class="badge stage-Placed">${esc(p.category)}</span></td>
                    <td><strong>${esc(p.name)}</strong></td>
                    <td>${fmtMoney(p.rate)}</td>
                    <td><strong>${fmtMoney(p.cutting_wage)}</strong></td>
                    <td><strong>${fmtMoney(p.stitching_wage)}</strong></td>
                    <td><button class="btn btn-outline btn-xs" data-edit-wage-prod="${esc(p.id)}">✏️ Edit Wages</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}
    `;

    if ($("btn-add-emp")) $("btn-add-emp").addEventListener("click", () => openQuickModal("employee"));
    el.querySelectorAll("[data-edit-emp]").forEach((b) => {
      b.addEventListener("click", () => {
        const emp = staff.find((x) => x.id === b.getAttribute("data-edit-emp"));
        if (emp) openQuickModal("employee", emp);
      });
    });
    el.querySelectorAll("[data-del-emp]").forEach((b) => {
      b.addEventListener("click", () => {
        API.deleteStaffOptimistic(state.data, b.getAttribute("data-del-emp"), state.session, (err) => showToast("Sync error: " + err.message));
        render();
        showToast("Employee removed");
      });
    });
    el.querySelectorAll("[data-edit-wage-prod]").forEach((b) => {
      b.addEventListener("click", () => {
        const prod = products.find((p) => p.id === b.getAttribute("data-edit-wage-prod"));
        if (prod) openQuickModal("product", prod);
      });
    });
  }

  // ============================================================
  // 8. DEDICATED FINANCES TAB (MONTHLY REPORT + THIS MONTH'S EARNINGS + EXPENSES)
  // ============================================================
  function renderFinances(el) {
    const orders = state.data.orders || [];
    const payments = state.data.payments || [];
    const expenses = state.data.expenses || [];
    const monthly = computeMonthlyFinances();
    const selMonth = monthly.find((m) => m.month === state.financeMonth) || monthly[0] || {
      month: currentMonthKey(), ordersCount: 0, billed: 0, collected: 0, pending: 0, wages: 0, expenses: 0, netProfit: 0
    };
    const maxCollected = Math.max(1, ...monthly.map((m) => m.collected));
    const unpaid = orders.filter((o) => Number(o.balance_due) > 0);

    el.innerHTML = `
      <!-- Royal Hero Banner: This Month's Earnings -->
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
          <div class="finance-hero-stat"><span>EMPLOYEE WAGES</span><strong>${fmtMoney(selMonth.wages)}</strong></div>
          <div class="finance-hero-stat"><span>SHOP EXPENSES</span><strong>${fmtMoney(selMonth.expenses)}</strong></div>
        </div>
      </div>

      <!-- Monthly Financial Breakdown Table & Visual Chart -->
      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <div class="card-header">
            <h3>📅 Month-by-Month Finances Report</h3>
            <button class="btn btn-outline btn-xs" id="export-fin-csv">⬇️ Export CSV</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Month</th><th>Orders</th><th>Billed</th><th>Collected</th><th>Wages</th><th>Expenses</th><th>Net Profit</th></tr>
              </thead>
              <tbody>
                ${monthly.map((m) => `
                  <tr style="${m.month === selMonth.month ? "background:var(--gold-soft);" : ""}">
                    <td><strong>${esc(formatMonthLabel(m.month))}</strong></td>
                    <td>${m.ordersCount}</td>
                    <td>${fmtMoney(m.billed)}</td>
                    <td style="color:var(--success); font-weight:700;">${fmtMoney(m.collected)}</td>
                    <td>${fmtMoney(m.wages)}</td>
                    <td>${fmtMoney(m.expenses)}</td>
                    <td style="font-weight:800; color:${m.netProfit >= 0 ? "var(--red-dark)" : "var(--danger)"};">${fmtMoney(m.netProfit)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>📊 Monthly Collections Chart</h3></div>
          <div class="month-bars">
            ${monthly.slice(0, 8).map((m) => `
              <div class="month-bar-row">
                <strong>${esc(formatMonthLabel(m.month))}</strong>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, Math.round((m.collected / maxCollected) * 100))}%;"></div></div>
                <strong style="text-align:right; color:var(--red-dark);">${fmtMoney(m.collected)}</strong>
              </div>
            `).join("")}
          </div>

          <!-- Log Shop Expense -->
          <div style="margin-top:18px; border-top:1px solid var(--border); padding-top:12px;">
            <h4 style="font-size:13.5px; color:var(--red-dark); margin-bottom:8px;">➕ Log Shop Expense (Lining, Rent, Electricity)</h4>
            <form id="add-expense-form" class="grid-2">
              <div class="field"><label>Date</label><input id="exp-date" type="date" value="${todayStr(0)}" required /></div>
              <div class="field">
                <label>Category</label>
                <select id="exp-cat">
                  <option value="Materials">Materials & Lining</option>
                  <option value="Shop Rent">Shop Rent</option>
                  <option value="Utilities">Electricity & Bills</option>
                  <option value="Equipment">Machine Repair</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div class="field"><label>Description *</label><input id="exp-desc" required placeholder="e.g. Threads & Zari rolls" /></div>
              <div class="field"><label>Amount (₹) *</label><input id="exp-amt" type="number" min="1" required placeholder="500" /></div>
              <div style="grid-column: span 2;"><button type="submit" class="btn btn-primary btn-full btn-sm">+ Record Expense</button></div>
            </form>
          </div>
        </div>
      </div>

      <!-- Pending Customer Balances -->
      <div class="card">
        <div class="card-header">
          <h3>💳 Pending Customer Bills (${unpaid.length}) — Settle Any Order (Including Delivered)</h3>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Order</th><th>Customer</th><th>Stage</th><th>Total</th><th>Paid</th><th>Balance Due</th><th>Actions</th></tr></thead>
            <tbody>
              ${unpaid.map((o) => `
                <tr>
                  <td><strong>${esc(o.id)}</strong></td>
                  <td>${esc(o.customer_name)}<br /><span style="font-size:11.5px; color:var(--muted);">+91 ${esc(o.customer_phone)}</span></td>
                  <td><span class="badge stage-${esc(o.stage)}">${esc(o.stage)}</span></td>
                  <td>${fmtMoney(o.total_amount)}</td>
                  <td>${fmtMoney(o.advance_paid)}</td>
                  <td><strong style="color:var(--danger);">${fmtMoney(o.balance_due)}</strong></td>
                  <td>
                    <div style="display:flex; gap:6px;">
                      <button class="btn btn-pay btn-xs" data-pay-bill="${esc(o.id)}">₹ Mark Paid / Collect</button>
                      <a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, orderReadyMessage(o))}">💬</a>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="7" style="text-align:center; color:var(--success); font-weight:700; padding:16px;">✓ All customer bills are settled!</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Recent Expenses & Payment Ledger -->
      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <h3 style="margin-bottom:10px;">Recent Payment Collections</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Order</th><th>Method</th><th>Amount</th></tr></thead>
              <tbody>
                ${payments.slice(0, 15).map((p) => `
                  <tr><td>${esc(p.paid_at)}</td><td><strong>${esc(p.order_id)}</strong></td><td>${esc(p.method)}</td><td style="color:var(--success); font-weight:700;">${fmtMoney(p.amount)}</td></tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <h3 style="margin-bottom:10px;">Recent Shop Expenses</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Item</th><th>Amount</th><th></th></tr></thead>
              <tbody>
                ${expenses.map((ex) => `
                  <tr>
                    <td>${esc(ex.date)}</td>
                    <td><strong>${esc(ex.category)}</strong><div style="font-size:11.5px; color:var(--muted);">${esc(ex.description)}</div></td>
                    <td style="color:var(--danger); font-weight:700;">${fmtMoney(ex.amount)}</td>
                    <td><button class="btn btn-danger btn-xs" data-del-exp="${esc(ex.id)}">✕</button></td>
                  </tr>
                `).join("") || `<tr><td colspan="4" style="color:var(--muted);">No expenses logged yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $("fin-month-select").addEventListener("change", (e) => { state.financeMonth = e.target.value; render(); });
    $("add-expense-form").addEventListener("submit", (e) => {
      e.preventDefault();
      API.addExpenseOptimistic(state.data, {
        date: $("exp-date").value,
        category: $("exp-cat").value,
        description: $("exp-desc").value.trim(),
        amount: Number($("exp-amt").value) || 0
      }, state.session, (err) => showToast("Sync error: " + err.message));
      render();
      showToast("Shop expense recorded!");
    });
    el.querySelectorAll("[data-del-exp]").forEach((b) => b.addEventListener("click", () => {
      API.deleteExpenseOptimistic(state.data, b.getAttribute("data-del-exp"), state.session, (err) => showToast("Sync error: " + err.message));
      render();
    }));
    el.querySelectorAll("[data-pay-bill]").forEach((b) => b.addEventListener("click", () => openSettleModal(b.getAttribute("data-pay-bill"), null)));
    $("export-fin-csv").addEventListener("click", () => {
      const headers = ["Month", "Orders", "Total Billed", "Collected", "Employee Wages", "Expenses", "Net Profit"];
      const rows = monthly.map((m) => [m.month, m.ordersCount, m.billed, m.collected, m.wages, m.expenses, m.netProfit]);
      const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      a.download = `Kalanjali_Monthly_Finances_${todayStr(0)}.csv`;
      a.click();
    });
  }

  // ============================================================
  // UTILITIES: VOICE, LIGHTBOX, TAILOR JOB SLIP & CUSTOMER INVOICE
  // ============================================================
  function setupVoiceButton(btn, targetInput, onTranscript) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    btn.addEventListener("click", () => {
      if (!SpeechRec) return showToast("Voice notes require Chrome or Edge.");
      const rec = new SpeechRec();
      rec.lang = "en-IN";
      btn.classList.add("listening");
      btn.textContent = "🎙️ Listening...";
      rec.start();
      rec.onresult = (event) => {
        const text = event.results[0][0].transcript;
        targetInput.value = (targetInput.value ? targetInput.value + ", " : "") + text;
        if (onTranscript) onTranscript(targetInput.value);
        showToast("Voice note captured!");
      };
      rec.onerror = () => showToast("Voice capture failed.");
      rec.onend = () => { btn.classList.remove("listening"); btn.textContent = "🎙️ Voice Note"; };
    });
  }

  function bindLightbox(root) {
    root.querySelectorAll("[data-zoom]").forEach((img) => {
      img.addEventListener("click", () => {
        $("lightbox-img").src = img.getAttribute("data-zoom");
        $("lightbox-modal").classList.add("open");
      });
    });
  }

  function printJobSlip(orderId) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    const alts = (state.data.alterations || []).filter((a) => a.order_id === o.id);
    const fields = CFG.MEASUREMENT_TEMPLATES[o.garment_type] || CFG.MEASUREMENT_TEMPLATES["Blouse"];
    const trackUrl = getTrackingUrl(o.id);

    $("print-slip-area").innerHTML = `
      <div class="slip-box">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #8B1E24; padding-bottom:10px; margin-bottom:10px;">
          <div>
            <h2 style="margin:0; color:#8B1E24;">${esc(CFG.BOUTIQUE_NAME)} — TAILOR JOB SLIP</h2>
            <div>Order: <strong>${esc(o.id)}</strong> &nbsp;|&nbsp; Cut: <strong>${esc(o.cutting_master || "-")}</strong> &nbsp;|&nbsp; Stitch: <strong>${esc(o.stitching_master || "-")}</strong> &nbsp;|&nbsp; Due: <strong>${esc(o.delivery_date)}</strong></div>
          </div>
          <img src="${qrImgUrl(trackUrl)}" style="width:74px; height:74px;" alt="QR" />
        </div>
        <div style="margin-bottom:8px;"><strong>Customer:</strong> ${esc(o.customer_name)} &nbsp;|&nbsp; <strong>Order Items:</strong> ${esc(o.garment_title)}</div>
        ${(o.items && o.items.length) ? `
          <div style="margin-bottom:8px; font-size:12.5px;">
            ${o.items.map((it, i) => `<div>${i + 1}. <strong>${esc(it.product_name)}</strong> ×${it.qty}${it.addons.length ? " — Add-ons: " + it.addons.map((a) => esc(a.name)).join(", ") : ""} ${it.notes ? "(" + esc(it.notes) + ")" : ""}</div>`).join("")}
          </div>
        ` : ""}
        <div class="slip-grid">
          ${fields.map((f) => `<div class="slip-cell"><strong>${esc(tLabel(f.key, f.label))}:</strong> ${esc((o.measurements && o.measurements[f.key]) || "-")}</div>`).join("")}
        </div>
        <div style="margin-top:8px;"><strong>Stitching Notes:</strong> ${esc(o.fitting_notes || "-")}</div>
        ${alts.length ? `<div style="margin-top:6px;"><strong>Trial Alterations:</strong> ${alts.map((a) => esc(a.notes)).join(" | ")}</div>` : ""}
      </div>
    `;
    window.print();
  }

  function printCustomerInvoice(orderId) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    const trackUrl = getTrackingUrl(o.id);
    const items = (o.items && o.items.length) ? o.items : [{ product_name: o.garment_title, qty: 1, rate: o.total_amount, addons: [], item_total: o.total_amount }];

    $("print-slip-area").innerHTML = `
      <div class="slip-box">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #8B1E24; padding-bottom:10px; margin-bottom:12px;">
          <div>
            <h2 style="margin:0; color:#8B1E24;">${esc(CFG.BOUTIQUE_NAME)}</h2>
            <div style="font-size:12px; color:#555;">${esc(CFG.BOUTIQUE_SUBTITLE)} ${CFG.BOUTIQUE_ADDRESS ? "• " + esc(CFG.BOUTIQUE_ADDRESS) : ""}</div>
            <div style="margin-top:4px;">Invoice / Order: <strong>${esc(o.id)}</strong> &nbsp;|&nbsp; Date: ${esc(o.order_date || o.created_at)}</div>
          </div>
          <div style="text-align:center;">
            <img src="${qrImgUrl(trackUrl)}" style="width:74px; height:74px;" alt="QR" />
            <div style="font-size:10px;">Scan to Track</div>
          </div>
        </div>
        <div style="margin-bottom:10px;">
          <strong>Customer:</strong> ${esc(o.customer_name)} (+91 ${esc(o.customer_phone)}) &nbsp;|&nbsp;
          <strong>Delivery Date:</strong> ${esc(o.delivery_date)}
        </div>
        <table style="width:100%; border-collapse:collapse; margin-bottom:12px;">
          <thead>
            <tr style="background:#FAF6EE;"><th style="border:1px solid #999; padding:6px;">Item & Add-ons</th><th style="border:1px solid #999; padding:6px;">Qty</th><th style="border:1px solid #999; padding:6px;">Amount</th></tr>
          </thead>
          <tbody>
            ${items.map((it) => `
              <tr>
                <td style="border:1px solid #999; padding:6px;">
                  <strong>${esc(it.product_name)}</strong>
                  ${(it.addons && it.addons.length) ? `<div style="font-size:11px;">Add-ons: ${it.addons.map((a) => `${esc(a.name)} (${fmtMoney(a.rate)})`).join(", ")}</div>` : ""}
                </td>
                <td style="border:1px solid #999; padding:6px; text-align:center;">${it.qty || 1}</td>
                <td style="border:1px solid #999; padding:6px; text-align:right;"><strong>${fmtMoney(it.item_total)}</strong></td>
              </tr>
            `).join("")}
          </tbody>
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

  // ============================================================
  // INIT & FUN SCISSOR CURSOR TOGGLE
  // ============================================================
  function init() {
    $("header-boutique-name").textContent = CFG.BOUTIQUE_NAME;
    $("header-date").textContent = new Date().toLocaleDateString("en-IN", {
      weekday: "long", year: "numeric", month: "short", day: "numeric"
    });

    // Fun Scissor Mouse Cursor Toggle + Cute Click Snip
    let scissorOn = localStorage.getItem("kalanjali_scissor_cursor") !== "off";
    const applyScissor = () => {
      document.body.classList.toggle("scissor-cursor", scissorOn);
      $("cursor-toggle-btn").textContent = scissorOn ? "✂️ Scissor: ON" : "🖱️ Scissor: OFF";
    };
    applyScissor();
    $("cursor-toggle-btn").addEventListener("click", () => {
      scissorOn = !scissorOn;
      localStorage.setItem("kalanjali_scissor_cursor", scissorOn ? "on" : "off");
      applyScissor();
      showToast(scissorOn ? "Golden Tailor Scissor cursor ON ✂️" : "Standard cursor restored");
    });
    document.addEventListener("click", (e) => {
      if (!scissorOn) return;
      if (!e.target.closest("button, a, .pill-btn")) return;
      const spark = document.createElement("span");
      spark.className = "snip-spark";
      spark.textContent = "✂️";
      spark.style.left = e.clientX + "px";
      spark.style.top = e.clientY + "px";
      document.body.appendChild(spark);
      setTimeout(() => spark.remove(), 520);
    });

    API.onSyncChange(({ busy }) => updateSyncPill(busy));

    const savedLang = localStorage.getItem("kalanjali_lang") || "en";
    $("lang-select").value = savedLang;
    $("lang-select").addEventListener("change", (e) => {
      localStorage.setItem("kalanjali_lang", e.target.value);
      render();
    });

    function enterApp(user) {
      state.session = user;
      sessionStorage.setItem("kalanjali_session", JSON.stringify(user));
      $("login-screen").style.display = "none";
      $("app-shell").style.display = "flex";
      applyRoleVisibility();

      const cached = API.getCachedData();
      if (cached) { state.data = cached; render(); }
      syncFromCloud(true);
      clearInterval(state.refreshTimer);
      if (API.isCloudMode()) state.refreshTimer = setInterval(() => syncFromCloud(true), CFG.AUTO_REFRESH_MS);
    }

    $("login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      $("login-error").textContent = "";
      try {
        const user = await API.login($("pin-input").value.trim());
        enterApp(user);
      } catch (err) {
        $("login-error").textContent = err.message;
      }
    });

    const cachedSession = sessionStorage.getItem("kalanjali_session");
    if (cachedSession) {
      try { enterApp(JSON.parse(cachedSession)); } catch (e) {}
    }

    document.querySelectorAll(".nav-item").forEach((btn) => btn.addEventListener("click", () => setView(btn.getAttribute("data-view"))));
    $("sidebar-quick-btn").addEventListener("click", () => setView("quick-order"));
    $("menu-toggle").addEventListener("click", () => $("sidebar").classList.toggle("open"));
    $("logout-btn").addEventListener("click", () => {
      sessionStorage.removeItem("kalanjali_session");
      state.session = null;
      clearInterval(state.refreshTimer);
      $("app-shell").style.display = "none";
      $("login-screen").style.display = "flex";
      $("pin-input").value = "";
    });

    $("global-search").addEventListener("input", (e) => {
      state.searchQuery = e.target.value.trim();
      if (!["dashboard", "customers"].includes(state.view)) setView("dashboard");
      else render();
    });
    $("refresh-btn").addEventListener("click", () => syncFromCloud(false));

    // Modals Close
    $("close-assign-btn").addEventListener("click", () => $("assign-modal").classList.remove("open"));
    $("close-settle-btn").addEventListener("click", () => $("settle-modal").classList.remove("open"));
    $("close-quick-modal-btn").addEventListener("click", () => $("quick-modal").classList.remove("open"));
    $("close-settings-btn").addEventListener("click", () => $("settings-modal").classList.remove("open"));
    $("close-lightbox-btn").addEventListener("click", () => $("lightbox-modal").classList.remove("open"));

    $("sync-status-btn").addEventListener("click", () => {
      $("settings-api-url").value = API.getApiUrl();
      $("settings-feedback").textContent = "";
      $("settings-modal").classList.add("open");
    });
    $("test-connect-btn").addEventListener("click", async () => {
      const url = $("settings-api-url").value.trim();
      $("settings-feedback").textContent = "Testing connection...";
      try {
        const res = await API.testConnection(url);
        $("settings-feedback").style.color = "var(--success)";
        $("settings-feedback").textContent = "✓ Connected: " + (res.app || "API OK");
      } catch (err) {
        $("settings-feedback").style.color = "var(--danger)";
        $("settings-feedback").textContent = "✕ Error: " + err.message;
      }
    });
    $("save-settings-btn").addEventListener("click", async () => {
      API.setApiUrl($("settings-api-url").value.trim());
      $("settings-modal").classList.remove("open");
      updateSyncPill(false);
      await syncFromCloud(false);
    });
    $("reset-demo-btn").addEventListener("click", () => {
      state.data = API.resetDemoData();
      $("settings-modal").classList.remove("open");
      render();
      showToast("Demo data restored!");
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
