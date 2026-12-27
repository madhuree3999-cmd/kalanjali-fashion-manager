// ============================================================
// KALANJALI FASHION DESIGNER — MAIN APPLICATION CONTROLLER v2
// ============================================================

(function() {
  const CFG = window.KALANJALI_CONFIG;
  const API = window.KalanjaliAPI;

  function todayStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().split("T")[0];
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
      fabric_color: "#DC2626",
      selected_addons: [],
      item_notes: "",
      cart_items: [],
      measurements: {},
      fitting_notes: "",
      photos: [],
      discount_type: "Fixed",
      discount_value: 0,
      advance_paid: 0,
      payment_method: "UPI",
      assigned_tailor: "Master Ramesh",
      wage_rate: 300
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
    boardTailorFilter: "All",
    draft: makeFreshDraft(),
    data: {
      customers: [], measurements: [], orders: [],
      alterations: [], payments: [], staff: [],
      categories: [...CFG.DEFAULT_CATEGORIES],
      products: JSON.parse(JSON.stringify(CFG.DEFAULT_PRODUCTS)),
      addons: JSON.parse(JSON.stringify(CFG.DEFAULT_ADDONS))
    },
    refreshTimer: null
  };

  const $ = (id) => document.getElementById(id);
  const esc = (str) => String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtMoney = (n) => `${CFG.CURRENCY}${Number(n || 0).toLocaleString("en-IN")}`;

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
    // If user configured API URL via Settings modal instead of config.js, append it so customer phones work instantly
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
    return (
      `Namaste ${order.customer_name}!\n` +
      `Thank you for ordering at *${CFG.BOUTIQUE_NAME}*.\n\n` +
      `*Order ID:* ${order.id}\n` +
      `*Garment:* ${order.garment_title}\n` +
      `*Delivery Date:* ${order.delivery_date}${order.due_time ? " (" + order.due_time + ")" : ""}\n` +
      `*Total Bill:* ${fmtMoney(order.total_amount)}\n` +
      `*Paid:* ${fmtMoney(order.advance_paid)}\n` +
      `*Balance Due:* ${fmtMoney(order.balance_due)} (${order.payment_status || "Pending"})\n\n` +
      `Track your live order status here:\n${trackLink}`
    );
  }

  function orderReadyMessage(order) {
    const trackLink = getTrackingUrl(order.id);
    return (
      `Namaste ${order.customer_name}!\n` +
      `Your outfit *${order.garment_title}* (Order *${order.id}*) at *${CFG.BOUTIQUE_NAME}* is *READY for pickup*!\n` +
      (Number(order.balance_due) > 0
        ? `*Balance Due:* ${fmtMoney(order.balance_due)}\n`
        : `*Payment Status:* Fully Paid ✓\n`) +
      `\nOrder Tracking Link:\n${trackLink}`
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
      txt.textContent = "Google Sheets & Drive Connected";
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
    const role = state.session ? state.session.role : "tailor";
    $("sidebar-user-name").textContent = state.session.name;
    $("sidebar-user-role").textContent = role.replace("_", " ");
    $("sidebar-quick-btn").style.display = role === "tailor" ? "none" : "flex";
    document.querySelectorAll(".nav-item[data-roles]").forEach((btn) => {
      const allowed = btn.getAttribute("data-roles").split(",");
      btn.style.display = allowed.includes(role) ? "flex" : "none";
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

  function handleStageChangeRequest(orderId, targetStage) {
    const order = (state.data.orders || []).find((o) => o.id === orderId);
    if (!order) return;
    // If moving to Delivered and there is a pending balance, open Settlement Modal!
    if (targetStage === "Delivered" && Number(order.balance_due) > 0 && state.session.role !== "tailor") {
      openSettleModal(orderId, "Delivered");
      return;
    }
    API.updateStageOptimistic(state.data, orderId, targetStage, state.session, (err) => showToast("Cloud sync failed: " + err.message));
    render();
    showToast(`${orderId} → ${targetStage}`);
  }

  // ============================================================
  // DELIVERY & PAYMENT SETTLEMENT MODAL
  // ============================================================
  function openSettleModal(orderId, targetStage = null) {
    const o = (state.data.orders || []).find((x) => x.id === orderId);
    if (!o) return;
    const isDeliveryFlow = targetStage === "Delivered";
    $("settle-title").textContent = isDeliveryFlow
      ? `Deliver Order ${o.id} & Settle Bill`
      : `Record Payment for Order ${o.id}`;

    const bal = Number(o.balance_due) || 0;
    $("settle-body").innerHTML = `
      <div style="background:var(--bg); border:1px solid var(--border); border-radius:9px; padding:12px; margin-bottom:14px;">
        <div style="font-weight:700; font-size:14px; margin-bottom:6px;">${esc(o.customer_name)} • ${esc(o.garment_title)}</div>
        <div class="bill-row"><span>Total Order Bill</span><strong>${fmtMoney(o.total_amount)}</strong></div>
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
          <label>Payment Note (Optional)</label>
          <input id="settle-note" type="text" placeholder="e.g. Final delivery payment via GPay" value="${isDeliveryFlow ? "Final Delivery Payment" : "Balance Settlement"}" />
        </div>

        <div style="display:flex; flex-direction:column; gap:8px; margin-top:14px;">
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
        <div style="color:var(--success); font-weight:700; margin-bottom:12px;">✓ This order is already fully paid!</div>
        ${isDeliveryFlow ? `<button id="settle-just-deliver-btn" class="btn btn-primary btn-full">Mark Delivered</button>` : ""}
      `}
    `;

    $("settle-modal").classList.add("open");

    const confirmBtn = $("settle-confirm-btn");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => {
        const amt = Number($("settle-amount").value) || 0;
        const method = $("settle-method").value;
        const note = $("settle-note").value.trim();
        API.settleAndDeliverOptimistic(state.data, {
          order_id: o.id,
          stage: isDeliveryFlow ? "Delivered" : o.stage,
          payment_amount: amt,
          payment_method: method,
          payment_note: note
        }, state.session, (err) => showToast("Cloud sync error: " + err.message));
        $("settle-modal").classList.remove("open");
        render();
        showToast(isDeliveryFlow
          ? `${o.id} marked Delivered & ${fmtMoney(amt)} recorded!`
          : `Payment of ${fmtMoney(amt)} recorded for ${o.id}!`);
      });
    }

    const creditBtn = $("settle-credit-btn");
    if (creditBtn) {
      creditBtn.addEventListener("click", () => {
        API.updateStageOptimistic(state.data, o.id, "Delivered", state.session, (err) => showToast("Sync error: " + err.message));
        $("settle-modal").classList.remove("open");
        render();
        showToast(`${o.id} delivered (Balance ${fmtMoney(bal)} remains pending)`);
      });
    }

    const justDeliver = $("settle-just-deliver-btn");
    if (justDeliver) {
      justDeliver.addEventListener("click", () => {
        API.updateStageOptimistic(state.data, o.id, "Delivered", state.session, (err) => showToast("Sync error: " + err.message));
        $("settle-modal").classList.remove("open");
        render();
        showToast(`${o.id} marked Delivered!`);
      });
    }
  }

  // ============================================================
  // QUICK ADD MODALS (Category / Product / Add-on)
  // ============================================================
  function openQuickAddModal(type, onSaved) {
    const titleMap = { category: "Add Product Category", product: "Add Preset Product (Fixed Rate)", addon: "Add Preset Add-on (Fixed Rate)" };
    $("quick-modal-title").textContent = titleMap[type];

    if (type === "category") {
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
        showToast(`Category "${name}" added!`);
      });
    } else if (type === "product") {
      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="field">
            <label>Category *</label>
            <select id="qm-prod-cat">
              ${(state.data.categories || []).map((c) => `<option value="${esc(c)}" ${c === state.draft.category ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
          </div>
          <div class="field"><label>Product Name *</label><input id="qm-prod-name" required placeholder="e.g. 4 Dot Blouse, Maggam Blouse" /></div>
          <div class="field"><label>Fixed Rate (₹) *</label><input id="qm-prod-rate" type="number" min="0" required placeholder="e.g. 600" /></div>
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">Save Preset Product</button>
        </form>
      `;
      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const prod = API.saveProductOptimistic(state.data, {
          category: $("qm-prod-cat").value,
          name: $("qm-prod-name").value.trim(),
          rate: Number($("qm-prod-rate").value) || 0
        }, state.session, (err) => showToast("Sync error: " + err.message));
        $("quick-modal").classList.remove("open");
        if (onSaved) onSaved(prod);
        render();
        showToast(`Product "${prod.name}" (${fmtMoney(prod.rate)}) saved!`);
      });
    } else if (type === "addon") {
      $("quick-modal-body").innerHTML = `
        <form id="qm-form">
          <div class="field"><label>Add-on Name *</label><input id="qm-addon-name" required placeholder="e.g. Pico, Fall, Cotton Lining, Tassels" /></div>
          <div class="field"><label>Fixed Rate (₹) *</label><input id="qm-addon-rate" type="number" min="0" required placeholder="e.g. 70" /></div>
          <button type="submit" class="btn btn-primary btn-full" style="margin-top:8px;">Save Preset Add-on</button>
        </form>
      `;
      $("qm-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const addon = API.saveAddonOptimistic(state.data, {
          name: $("qm-addon-name").value.trim(),
          rate: Number($("qm-addon-rate").value) || 0
        }, state.session, (err) => showToast("Sync error: " + err.message));
        $("quick-modal").classList.remove("open");
        if (onSaved) onSaved(addon);
        render();
        showToast(`Add-on "${addon.name}" (${fmtMoney(addon.rate)}) saved!`);
      });
    }

    $("quick-modal").classList.add("open");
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
    if (state.view === "tailors") return renderTailors(container);
    if (state.view === "payments") return renderPayments(container);
  }

  // ============================================================
  // 1. DASHBOARD
  // ============================================================
  function renderDashboard(el) {
    const orders = state.data.orders || [];
    const role = state.session.role;
    const today = todayStr(0);

    const visibleOrders = role === "tailor"
      ? orders.filter((o) => o.assigned_tailor === state.session.name)
      : orders;

    const dueToday = visibleOrders.filter((o) => o.delivery_date === today && o.stage !== "Delivered").length;
    const inWork = visibleOrders.filter((o) => ["Cutting", "Stitching", "Trial"].includes(o.stage)).length;
    const readyCount = visibleOrders.filter((o) => o.stage === "Ready").length;
    const pendingBalance = visibleOrders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
    const deliveredUnpaid = visibleOrders.filter((o) => o.stage === "Delivered" && Number(o.balance_due) > 0).length;
    const delayOrders = visibleOrders.filter(isDelayRisk);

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
          <span>⚠️ Delay Risk: ${delayOrders.length} urgent order(s) due within 48h are still in Placed/Cutting (${delayOrders.map((o) => esc(o.id)).join(", ")})</span>
          <button class="btn btn-danger btn-xs" id="dash-open-board">View Board</button>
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
          <div class="kpi-sub">Ready for WhatsApp pickup alert</div>
        </div>
        ${role !== "tailor" ? `
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Pending Balance</span><span>₹</span></div>
            <div class="kpi-value" style="color:${pendingBalance > 0 ? "var(--danger)" : "var(--success)"};">${fmtMoney(pendingBalance)}</div>
            <div class="kpi-sub">${deliveredUnpaid ? `${deliveredUnpaid} delivered order(s) still unpaid` : "All delivered bills settled"}</div>
          </div>
        ` : ""}
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Orders & Practical Quick Actions</h3>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            ${role !== "tailor" ? `
              <select id="dash-pay-filter" class="btn btn-outline btn-sm">
                <option value="All" ${state.payFilter === "All" ? "selected" : ""}>All Bills</option>
                <option value="Pending" ${state.payFilter === "Pending" ? "selected" : ""}>Pending Payment Only</option>
                <option value="Paid" ${state.payFilter === "Paid" ? "selected" : ""}>Fully Paid Only</option>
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
                <th>Garment(s)</th>
                <th>Delivery Date</th>
                <th>Stage & Next Step</th>
                ${role !== "tailor" ? "<th>Payment Status</th>" : ""}
                <th>Quick Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((o) => {
                const nextSt = getNextStage(o.stage);
                const payStatus = o.payment_status || API.computePaymentStatus(o.total_amount, o.advance_paid);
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
                      <strong>${esc(o.garment_title)}</strong><br />
                      <span style="font-size:11.5px; color:var(--muted);">✂️ ${esc(o.assigned_tailor || "Unassigned")}</span>
                    </td>
                    <td>
                      <strong>${esc(o.delivery_date)}</strong>
                      ${o.due_time ? `<div style="font-size:11px; color:var(--muted);">${esc(o.due_time)}</div>` : ""}
                    </td>
                    <td>
                      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span class="badge stage-${esc(o.stage)}">${esc(tLabel(o.stage, o.stage))}</span>
                        ${nextSt ? `<button class="btn btn-outline btn-xs" data-next-stage="${esc(o.id)}" data-target="${esc(nextSt)}" title="Move to ${esc(nextSt)}">${esc(nextSt)} →</button>` : ""}
                      </div>
                    </td>
                    ${role !== "tailor" ? `
                      <td>
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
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
                        <button class="btn btn-outline btn-xs" data-edit-order="${esc(o.id)}" title="Edit Customer & Measurements">✏️</button>
                        <button class="btn btn-outline btn-xs" data-copy-track="${esc(o.id)}" title="Copy Customer Tracking Link">🔗 Track</button>
                        <button class="btn btn-outline btn-xs" data-print-order="${esc(o.id)}" title="Print Tailor Job Slip">🖨️</button>
                        ${role !== "tailor" ? `
                          <a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, o.stage === "Ready" ? orderReadyMessage(o) : orderBillMessage(o))}" title="Send WhatsApp Bill + Tracking Link">💬</a>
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

    el.querySelectorAll("[data-stage-filter]").forEach((b) => {
      b.addEventListener("click", () => { state.stageFilter = b.getAttribute("data-stage-filter"); render(); });
    });
    if ($("dash-pay-filter")) {
      $("dash-pay-filter").addEventListener("change", (e) => { state.payFilter = e.target.value; render(); });
    }
    if ($("dash-new-order-btn")) $("dash-new-order-btn").addEventListener("click", () => setView("quick-order"));
    if ($("dash-open-board")) $("dash-open-board").addEventListener("click", () => setView("board"));

    el.querySelectorAll("[data-next-stage]").forEach((b) => {
      b.addEventListener("click", () => handleStageChangeRequest(b.getAttribute("data-next-stage"), b.getAttribute("data-target")));
    });
    el.querySelectorAll("[data-collect-pay]").forEach((b) => {
      b.addEventListener("click", () => openSettleModal(b.getAttribute("data-collect-pay"), null));
    });
    el.querySelectorAll("[data-edit-order]").forEach((b) => {
      b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-edit-order")));
    });
    el.querySelectorAll("[data-copy-track]").forEach((b) => {
      b.addEventListener("click", () => copyTrackingLink(b.getAttribute("data-copy-track")));
    });
    el.querySelectorAll("[data-print-order]").forEach((b) => {
      b.addEventListener("click", () => printJobSlip(b.getAttribute("data-print-order")));
    });
  }

  // ============================================================
  // 2. JUVEE-STYLE QUICK ORDER WORKSPACE (WITH STICKY BILLING)
  // ============================================================
  function calcDraftBilling() {
    const d = state.draft;
    const activeAddonsSum = (d.selected_addons || []).reduce((s, a) => s + (Number(a.rate) || 0), 0);
    const activeProdSum = (Number(d.qty) || 1) * (Number(d.rate) || 0);

    let prodTotal = d.cart_items.reduce((s, it) => s + (Number(it.qty) || 1) * (Number(it.rate) || 0), 0);
    let addonsTotal = d.cart_items.reduce((s, it) => s + (Number(it.addons_total) || 0), 0);

    // If cart is empty, live-preview the currently selected product & add-ons so single-item orders need zero extra clicks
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
    const tailors = (state.data.staff || []).filter((s) => s.role === "tailor");
    const measFields = CFG.MEASUREMENT_TEMPLATES[d.category] || CFG.MEASUREMENT_TEMPLATES["Blouse"];
    const bill = calcDraftBilling();

    const nextOrdNum = 1001 + (state.data.orders || []).length;
    const previewOrderCode = "KAL-" + nextOrdNum;
    const sameDayCount = (state.data.orders || []).filter((o) => o.delivery_date === d.delivery_date && o.stage !== "Delivered").length;

    const pastMeas = d.customer
      ? (state.data.measurements || []).filter((m) => m.customer_id === d.customer.id)
      : [];

    el.innerHTML = `
      <div class="order-workspace">
        <!-- LEFT MAIN WORKSPACE -->
        <div>
          <!-- 1. Customer Search & Profile -->
          <div class="card">
            <div class="section-head teal">
              <span>👤 Customer Lookup & Order Header</span>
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
              <div style="display:flex; align-items:center; justify-content:space-between; background:var(--teal-soft); border:1px solid var(--teal-border); border-radius:8px; padding:7px 12px; font-size:12.5px; color:var(--teal-dark); font-weight:600;">
                <span>✓ Existing Customer Found: ${esc(d.customer.name)} (${(state.data.orders || []).filter((o) => o.customer_id === d.customer.id).length} Past Orders)</span>
                <button type="button" id="q-clear-cust" class="btn btn-outline btn-xs">Clear</button>
              </div>
            ` : ""}
          </div>

          <!-- 2. Order Schedule (Custom Delivery Date!) -->
          <div class="card">
            <div class="section-head">
              <span>📅 Order Schedule & Custom Delivery Date</span>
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
              <div class="field">
                <label>Assign Master Tailor</label>
                <select id="q-tailor">
                  ${tailors.map((t) => `<option value="${esc(t.name)}" ${d.assigned_tailor === t.name ? "selected" : ""}>${esc(t.name)}</option>`).join("")}
                  <option value="Unassigned" ${d.assigned_tailor === "Unassigned" ? "selected" : ""}>Unassigned</option>
                </select>
              </div>
              <div class="field">
                <label>Tailor Piece Wage (₹)</label>
                <input id="q-wage" type="number" min="0" value="${esc(d.wage_rate)}" />
              </div>
            </div>
            ${sameDayCount > 0 ? `
              <div class="warn-banner" style="${sameDayCount >= CFG.DAILY_CAPACITY_LIMIT ? "background:var(--danger-bg); border-color:#FECACA; color:var(--danger);" : ""}">
                📌 Shop Load on <strong>${esc(d.delivery_date)}</strong>: ${sameDayCount} active order(s) already due on this date${sameDayCount >= CFG.DAILY_CAPACITY_LIMIT ? " (Capacity Full — consider another custom date!)" : "."}
              </div>
            ` : ""}
          </div>

          <!-- 3. Product Details (Preset Categories & Fixed-Rate Products) -->
          <div class="card">
            <div class="section-head">
              <span>👗 Product Details (Fixed-Rate Presets)</span>
              <span style="font-size:12px;">Select a preset product to auto-fill rate</span>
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
                <label>Product Name (Fixed Rate)</label>
                <div class="inline-input-btn">
                  <select id="q-product">
                    ${catProducts.map((p) => `<option value="${esc(p.name)}" data-rate="${p.rate}" ${d.product_name === p.name ? "selected" : ""}>${esc(p.name)} — ${fmtMoney(p.rate)}</option>`).join("")}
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
                <label>Product Subtotal</label>
                <input type="text" readonly value="${fmtMoney((Number(d.qty) || 1) * (Number(d.rate) || 0))}" style="background:#F8FAFC; font-weight:700;" />
              </div>
            </div>
          </div>

          <!-- 4. Color & Add-ons (Pico, Fall, Lining + Custom Fixed-Rate Add-ons) -->
          <div class="card">
            <div class="section-head">
              <span>🎨 Color, Add-ons (Pico / Fall / Lining) & Fabric Photos</span>
              <span style="font-size:12px;">Item: ${esc(previewOrderCode)}-${d.cart_items.length + 1}</span>
            </div>

            <div class="grid-3" style="align-items:end;">
              <div class="field">
                <label>Fabric Color</label>
                <div style="display:flex; align-items:center; gap:8px;">
                  <input id="q-color" type="color" value="${esc(d.fabric_color)}" style="width:48px; height:36px; padding:2px; cursor:pointer;" />
                  <span style="font-size:12px; color:var(--muted); font-family:monospace;">${esc(d.fabric_color)}</span>
                </div>
              </div>
              <div class="field" style="grid-column: span 2;">
                <label>Add Preset Add-on (Pico, Fall, Lining, etc.)</label>
                <div class="inline-input-btn">
                  <select id="q-addon-select">
                    <option value="">-- Select Add-on to Add --</option>
                    ${allAddons.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${fmtMoney(a.rate)})</option>`).join("")}
                  </select>
                  <button type="button" id="btn-add-addon-preset" class="btn btn-primary btn-sm">+ New Add-on</button>
                </div>
              </div>
            </div>

            <!-- Quick 1-Tap Common Add-ons -->
            <div style="margin:6px 0 10px; display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              <span style="font-size:11.5px; color:var(--muted); font-weight:600;">Quick Tap:</span>
              ${allAddons.slice(0, 6).map((a) => `
                <button type="button" class="pill-btn" data-quick-addon="${esc(a.id)}">+ ${esc(a.name)} (${fmtMoney(a.rate)})</button>
              `).join("")}
            </div>

            <!-- Selected Add-ons Box -->
            <div class="field">
              <label>Selected Add-ons for This Item</label>
              <div style="min-height:42px; border:1px solid var(--border); border-radius:8px; padding:7px 10px; display:flex; gap:7px; flex-wrap:wrap; align-items:center; background:#FAFCFB;">
                ${d.selected_addons.length ? d.selected_addons.map((a, idx) => `
                  <span class="addon-chip">${esc(a.name)} (${fmtMoney(a.rate)}) <button type="button" data-rm-addon="${idx}">×</button></span>
                `).join("") : `<span style="font-size:12px; color:var(--muted);">No add-ons selected yet (e.g. tap Pico, Fall, or Cotton Lining above)</span>`}
              </div>
            </div>

            <div style="display:flex; gap:14px; align-items:flex-start; flex-wrap:wrap; margin-top:10px;">
              <div>
                <div style="font-size:11.5px; font-weight:600; color:var(--muted); margin-bottom:4px;">Item QR Code</div>
                <img class="qr-preview" src="${qrImgUrl(getTrackingUrl(previewOrderCode))}" alt="QR" />
              </div>
              <div style="flex:1; min-width:200px;">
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
              <div style="flex:1; min-width:200px;" class="field">
                <label>Item Notes (Optional)</label>
                <textarea id="q-item-notes" rows="2" placeholder="Neck design, piping, hook side...">${esc(d.item_notes)}</textarea>
              </div>
            </div>

            <div style="display:flex; justify-content:flex-end; margin-top:10px;">
              <button type="button" id="btn-push-cart" class="btn btn-outline">➕ Add This Item to Multi-Item Order</button>
            </div>

            ${d.cart_items.length ? `
              <div style="margin-top:12px; border-top:1px solid var(--border); padding-top:10px;">
                <div style="font-size:12px; font-weight:700; color:var(--teal-dark); margin-bottom:6px;">ITEMS ADDED TO THIS ORDER (${d.cart_items.length})</div>
                ${d.cart_items.map((it, idx) => `
                  <div class="cart-item-row">
                    <div style="display:flex; align-items:center; gap:9px;">
                      <div class="color-swatch" style="background:${esc(it.fabric_color)};"></div>
                      <div>
                        <strong>${esc(it.product_name)}</strong> × ${it.qty} (${fmtMoney(it.rate)})
                        ${it.addons.length ? `<div style="font-size:11.5px; color:var(--muted);">Add-ons: ${it.addons.map((a) => `${esc(a.name)} (${fmtMoney(a.rate)})`).join(", ")}</div>` : ""}
                      </div>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px;">
                      <strong>${fmtMoney(it.item_total)}</strong>
                      <button type="button" class="btn btn-danger btn-xs" data-rm-cart="${idx}">✕</button>
                    </div>
                  </div>
                `).join("")}
              </div>
            ` : ""}
          </div>

          <!-- 5. Body Measurements (Exact Juvee Blouse Measurement Layout!) -->
          <div class="card">
            <div class="section-head">
              <span>📏 Body Measurements — ${esc(d.category)} Measurement</span>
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
                <span style="font-size:11.5px; color:var(--muted);">Auto-estimates Arm Round from Upper/Center Chest & Armhole</span>
              </div>
            ` : ""}

            <div class="grid-2">
              <div class="field">
                <label>Measurement / Stitching Notes</label>
                <textarea id="q-fit-notes" rows="2" placeholder="Speak with Voice Note or type fitting notes...">${esc(d.fitting_notes)}</textarea>
              </div>
              <div class="field">
                <label>Customer Permanent Style Preference</label>
                <textarea id="q-style-notes" rows="2" placeholder="e.g. Prefers comfort armhole, cotton lining">${esc(d.style_notes)}</textarea>
              </div>
            </div>

            ${pastMeas.length ? `
              <div style="margin-top:12px; border-top:1px solid var(--border); padding-top:10px;">
                <div style="font-size:12.5px; font-weight:700; color:var(--teal-dark); margin-bottom:6px;">Past ${esc(d.category)} / Customer Measurements</div>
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

        <!-- RIGHT STICKY BILLING SUMMARY PANEL -->
        <aside class="sticky-billing">
          <div style="font-size:15px; font-weight:800; color:var(--teal-dark); margin-bottom:10px;">🧾 Billing Summary</div>

          <div class="bill-row"><span>Product Total</span><strong id="b-prod">${fmtMoney(bill.prodTotal)}</strong></div>
          <div class="bill-row"><span>Add-ons</span><strong id="b-addons">${fmtMoney(bill.addonsTotal)}</strong></div>
          <div class="bill-row"><span>Item Total</span><strong id="b-item">${fmtMoney(bill.itemTotal)}</strong></div>
          <div class="bill-row"><span>Delivery</span><strong id="b-deliv">${fmtMoney(bill.delivery)}</strong></div>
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
            <button type="button" id="btn-save-wa" class="btn btn-primary btn-full" style="padding:10px;">💬 Save & WhatsApp Bill + Track</button>
            <button type="button" id="btn-save-new" class="btn btn-outline btn-full">➕ Save & Create New Order</button>
            <div class="grid-2">
              <button type="button" id="btn-save-only" class="btn btn-outline btn-sm">💾 Save Only</button>
              <button type="button" id="btn-reset-form" class="btn btn-danger btn-sm">Clear All</button>
            </div>
          </div>
        </aside>
      </div>
    `;

    // Sync live billing display without re-rendering full DOM while typing
    function refreshBillingUI() {
      const b = calcDraftBilling();
      $("b-prod").textContent = fmtMoney(b.prodTotal);
      $("b-addons").textContent = fmtMoney(b.addonsTotal);
      $("b-item").textContent = fmtMoney(b.itemTotal);
      $("b-deliv").textContent = fmtMoney(b.delivery);
      $("b-grand").textContent = fmtMoney(b.grandTotal);
      $("b-net").textContent = fmtMoney(b.netTotal);
      $("b-balance").textContent = fmtMoney(b.balance);
      const box = $("b-due-box");
      box.classList.toggle("paid", b.balance <= 0);
      box.firstElementChild.textContent = b.balance <= 0 ? "Fully Paid ✓" : "Balance Due";
    }

    // Customer lookup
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
    $("q-due-date").addEventListener("change", (e) => {
      d.delivery_date = e.target.value;
      d.schedule = "custom";
      render();
    });
    $("q-due-time").addEventListener("change", (e) => { d.due_time = e.target.value; });
    $("q-deliv-charge").addEventListener("input", (e) => { d.delivery_charge = Number(e.target.value) || 0; refreshBillingUI(); });
    $("q-tailor").addEventListener("change", (e) => { d.assigned_tailor = e.target.value; });
    $("q-wage").addEventListener("input", (e) => { d.wage_rate = Number(e.target.value) || 0; });

    // Category & Preset Fixed-Rate Products
    $("q-category").addEventListener("change", (e) => {
      d.category = e.target.value;
      const firstProd = (state.data.products || []).find((p) => p.category === d.category);
      if (firstProd) {
        d.product_name = firstProd.name;
        d.rate = firstProd.rate;
      } else {
        d.product_name = d.category;
        d.rate = 0;
      }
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

    $("btn-add-cat").addEventListener("click", () => openQuickAddModal("category", (name) => { d.category = name; }));
    $("btn-add-prod").addEventListener("click", () => openQuickAddModal("product", (prod) => {
      d.category = prod.category; d.product_name = prod.name; d.rate = prod.rate;
    }));

    // Color & Add-ons
    $("q-color").addEventListener("input", (e) => { d.fabric_color = e.target.value; });
    $("q-addon-select").addEventListener("change", (e) => {
      const id = e.target.value;
      if (!id) return;
      const addon = (state.data.addons || []).find((a) => a.id === id);
      if (addon) {
        d.selected_addons.push({ name: addon.name, rate: addon.rate });
        render();
      }
    });
    el.querySelectorAll("[data-quick-addon]").forEach((b) => {
      b.addEventListener("click", () => {
        const addon = (state.data.addons || []).find((a) => a.id === b.getAttribute("data-quick-addon"));
        if (addon) {
          d.selected_addons.push({ name: addon.name, rate: addon.rate });
          render();
        }
      });
    });
    el.querySelectorAll("[data-rm-addon]").forEach((b) => {
      b.addEventListener("click", () => {
        d.selected_addons.splice(Number(b.getAttribute("data-rm-addon")), 1);
        render();
      });
    });
    $("btn-add-addon-preset").addEventListener("click", () => openQuickAddModal("addon", (addon) => {
      d.selected_addons.push({ name: addon.name, rate: addon.rate });
    }));
    $("q-item-notes").addEventListener("input", (e) => { d.item_notes = e.target.value; });

    // Multi-item cart push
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
      showToast("Item added to order! You can add another item or save.");
    });
    el.querySelectorAll("[data-rm-cart]").forEach((b) => {
      b.addEventListener("click", () => { d.cart_items.splice(Number(b.getAttribute("data-rm-cart")), 1); render(); });
    });

    // Photos
    $("q-photo-input").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      showToast("Compressing & uploading photo(s)...");
      for (const file of files) {
        try {
          const url = await API.uploadPhoto(file, previewOrderCode, state.session);
          d.photos.push(url);
        } catch (err) {
          showToast("Upload failed: " + err.message);
        }
      }
      render();
    });
    el.querySelectorAll("[data-del-qphoto]").forEach((b) => {
      b.addEventListener("click", () => { d.photos.splice(Number(b.getAttribute("data-del-qphoto")), 1); render(); });
    });
    bindLightbox(el);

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
          showToast("Enter Upper/Center Chest or Armhole first to calculate Arm Round.");
        }
      });
    }
    el.querySelectorAll("[data-load-past]").forEach((b) => {
      b.addEventListener("click", () => {
        const m = pastMeas[Number(b.getAttribute("data-load-past"))];
        if (m && m.specs) {
          d.measurements = { ...m.specs };
          render();
          showToast("Past measurements loaded!");
        }
      });
    });

    // Billing Inputs
    $("q-disc-type").addEventListener("change", (e) => { d.discount_type = e.target.value; refreshBillingUI(); });
    $("q-disc-val").addEventListener("input", (e) => { d.discount_value = Number(e.target.value) || 0; refreshBillingUI(); });
    $("q-advance").addEventListener("input", (e) => { d.advance_paid = Number(e.target.value) || 0; refreshBillingUI(); });
    $("q-pay-method").addEventListener("change", (e) => { d.payment_method = e.target.value; });

    // Save Handlers (Instant Optimistic Save!)
    function submitDraft(mode) {
      const cleanPhone = String(d.phone || "").replace(/\D/g, "").slice(-10);
      if (cleanPhone.length < 10 || !d.name.trim()) {
        showToast("Please enter a valid 10-digit customer phone & name.");
        return;
      }

      // Build final items array (if cart empty, automatically package current product & add-ons!)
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
        garment_type: d.category,
        garment_title: garmentSummary,
        items,
        measurements: { ...d.measurements },
        fitting_notes: d.fitting_notes.trim(),
        photos: [...d.photos],
        assigned_tailor: d.assigned_tailor,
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
        payment_method: d.payment_method,
        wage_rate: Number(d.wage_rate) || 0
      }, state.session, (err) => showToast("Cloud sync warning: " + err.message));

      state.draft = makeFreshDraft();
      showToast(`Order ${saved.id} saved instantly!`);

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

    const role = state.session.role;
    const customer = (state.data.customers || []).find((c) => c.id === o.customer_id) || {};
    const custOrders = (state.data.orders || []).filter((x) => x.customer_id === o.customer_id);
    const history = (state.data.measurements || []).filter((m) => m.customer_id === o.customer_id);
    const alterations = (state.data.alterations || []).filter((a) => a.order_id === o.id);
    const payments = (state.data.payments || []).filter((p) => p.order_id === o.id);
    const tailors = (state.data.staff || []).filter((s) => s.role === "tailor");
    const fields = CFG.MEASUREMENT_TEMPLATES[o.garment_type] || CFG.MEASUREMENT_TEMPLATES["Blouse"];
    const stageIdx = CFG.STAGES.indexOf(o.stage);
    const payStatus = o.payment_status || API.computePaymentStatus(o.total_amount, o.advance_paid);
    const trackUrl = getTrackingUrl(o.id);

    el.innerHTML = `
      <div class="card-header">
        <div>
          <button class="btn btn-outline btn-xs" id="back-dash-btn" style="margin-bottom:6px;">← Dashboard</button>
          <h2 style="font-size:20px; font-weight:800;">Edit Order ${esc(o.id)} — ${esc(o.customer_name)}</h2>
          <div style="font-size:12.5px; color:var(--muted); margin-top:2px;">
            <span class="badge stage-${esc(o.stage)}">${esc(o.stage)}</span>
            ${role !== "tailor" ? `<span class="badge pay-${esc(payStatus)}" style="margin-left:5px;">Bill: ${esc(payStatus)}</span>` : ""}
            ${custOrders.length >= 2 ? `<span class="badge badge-vip" style="margin-left:5px;">★ VIP (${custOrders.length} Orders)</span>` : ""}
          </div>
        </div>
        <div style="display:flex; gap:7px; flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" id="edit-copy-track">🔗 Copy Track Link</button>
          <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${trackUrl}">👁️ Preview Tracker</a>
          <button class="btn btn-outline btn-sm" id="edit-print-btn">🖨️ Print Slip</button>
          <button class="btn btn-primary btn-sm" id="edit-save-btn">✓ Save Changes</button>
        </div>
      </div>

      <!-- Stage Stepper -->
      <div class="stage-stepper">
        <div class="step-list">
          ${CFG.STAGES.map((st, idx) => `
            <button type="button" class="step-pill ${idx < stageIdx ? "done" : idx === stageIdx ? "current" : ""}" data-set-stage="${esc(st)}">
              ${idx < stageIdx ? "✓ " : ""}${esc(tLabel(st, st))}
            </button>
          `).join("")}
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:12px; font-weight:600; color:var(--muted);">Tailor:</span>
          <select id="edit-tailor" style="padding:6px 10px; border:1px solid var(--border); border-radius:7px; font-size:12.5px;">
            ${tailors.map((t) => `<option value="${esc(t.name)}" ${o.assigned_tailor === t.name ? "selected" : ""}>${esc(t.name)}</option>`).join("")}
            <option value="Unassigned" ${o.assigned_tailor === "Unassigned" ? "selected" : ""}>Unassigned</option>
          </select>
        </div>
      </div>

      <div class="order-workspace">
        <div>
          <!-- Customer & Order Profile -->
          <div class="card">
            <div class="section-head teal"><span>👤 Customer & Delivery Details</span></div>
            <div class="grid-3">
              <div class="field"><label>Customer Name</label><input id="edit-name" value="${esc(o.customer_name)}" ${role === "tailor" ? "disabled" : ""} /></div>
              <div class="field"><label>Phone</label><input id="edit-phone" value="${esc(o.customer_phone)}" ${role === "tailor" ? "disabled" : ""} /></div>
              <div class="field"><label>Address</label><input id="edit-address" value="${esc(customer.address || o.customer_address || "")}" ${role === "tailor" ? "disabled" : ""} /></div>
            </div>
            <div class="grid-3">
              <div class="field"><label>Garment Title</label><input id="edit-title" value="${esc(o.garment_title)}" /></div>
              <div class="field"><label>Custom Delivery Date</label><input id="edit-delivery" type="date" value="${esc(o.delivery_date)}" /></div>
              <div class="field"><label>Due Time</label><input id="edit-due-time" type="time" value="${esc(o.due_time || "")}" /></div>
            </div>
            <div class="field">
              <label>Customer Style Preference</label>
              <input id="edit-style-notes" value="${esc(customer.style_notes || "")}" />
            </div>

            ${(o.items && o.items.length) ? `
              <div style="margin-top:10px; border-top:1px solid var(--border); padding-top:10px;">
                <div style="font-size:12px; font-weight:700; color:var(--teal-dark); margin-bottom:6px;">ORDER ITEMS & ADD-ONS</div>
                ${o.items.map((it) => `
                  <div class="cart-item-row">
                    <div style="display:flex; align-items:center; gap:8px;">
                      <div class="color-swatch" style="background:${esc(it.fabric_color || "#0F766E")};"></div>
                      <div>
                        <strong>${esc(it.product_name)}</strong> × ${it.qty || 1}
                        ${(it.addons && it.addons.length) ? `<div style="font-size:11.5px; color:var(--muted);">Add-ons: ${it.addons.map((a) => `${esc(a.name)} (${fmtMoney(a.rate)})`).join(", ")}</div>` : ""}
                      </div>
                    </div>
                    ${role !== "tailor" ? `<strong>${fmtMoney(it.item_total)}</strong>` : ""}
                  </div>
                `).join("")}
              </div>
            ` : ""}
          </div>

          <!-- Juvee Measurements Editor -->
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

          <!-- Alterations -->
          <div class="card">
            <div class="section-head"><span>✂️ Trial & Alteration Log</span></div>
            <div style="display:flex; gap:8px; margin-bottom:10px;">
              <input id="new-alt-input" type="text" placeholder="e.g. Trial 1: Loosen right arm round..." style="flex:1; padding:8px 10px; border:1px solid var(--border); border-radius:7px;" />
              <button type="button" id="add-alt-btn" class="btn btn-primary btn-sm">+ Add</button>
            </div>
            ${alterations.length ? alterations.map((a) => `
              <div style="display:flex; justify-content:space-between; align-items:center; padding:7px 10px; border:1px solid var(--border); border-radius:8px; margin-bottom:6px; background:${a.resolved ? "#F0FDF4" : "#FFF"};">
                <label style="display:flex; align-items:center; gap:8px; cursor:pointer; text-decoration:${a.resolved ? "line-through" : "none"};">
                  <input type="checkbox" data-toggle-alt="${esc(a.id)}" ${a.resolved ? "checked" : ""} />
                  <span>${esc(a.notes)}</span>
                </label>
                <span style="font-size:11px; color:var(--muted);">${esc(a.trial_date)}</span>
              </div>
            `).join("") : `<p style="font-size:12px; color:var(--muted);">No trial notes yet.</p>`}
          </div>
        </div>

        <!-- RIGHT SIDEBAR: PHOTOS & PAYMENT LEDGER -->
        <div>
          <div class="card">
            <div class="section-head teal"><span>📷 Order Photos & QR</span></div>
            <div style="display:flex; gap:10px; align-items:center; margin-bottom:10px;">
              <img class="qr-preview" src="${qrImgUrl(trackUrl)}" alt="Track QR" />
              <div style="font-size:12px; color:var(--muted);">
                Customers can scan this QR or open the tracking link to check live order progress.
              </div>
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

          ${role !== "tailor" ? `
            <div class="sticky-billing">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <strong style="font-size:15px;">💳 Billing & Payments</strong>
                <span class="badge pay-${esc(payStatus)}">${esc(payStatus)}</span>
              </div>
              <div class="bill-row"><span>Total Bill</span><strong>${fmtMoney(o.total_amount)}</strong></div>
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
    $("edit-print-btn").addEventListener("click", () => printJobSlip(o.id));
    $("tab-edit-meas").addEventListener("click", () => { state.editTab = "edit"; render(); });
    $("tab-hist-meas").addEventListener("click", () => { state.editTab = "history"; render(); });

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

    el.querySelectorAll("[data-set-stage]").forEach((btn) => {
      btn.addEventListener("click", () => handleStageChangeRequest(o.id, btn.getAttribute("data-set-stage")));
    });

    $("edit-save-btn").addEventListener("click", () => {
      const measurements = { ...(o.measurements || {}) };
      el.querySelectorAll("[data-edit-meas]").forEach((inp) => {
        measurements[inp.getAttribute("data-edit-meas")] = inp.value.trim();
      });
      API.updateOrderOptimistic(state.data, {
        id: o.id,
        customer_name: $("edit-name").value.trim(),
        customer_phone: $("edit-phone").value.trim(),
        customer_address: $("edit-address").value.trim(),
        customer_style_notes: $("edit-style-notes").value.trim(),
        garment_title: $("edit-title").value.trim(),
        delivery_date: $("edit-delivery").value,
        due_time: $("edit-due-time").value,
        assigned_tailor: $("edit-tailor").value,
        measurements,
        fitting_notes: $("edit-fit-notes") ? $("edit-fit-notes").value.trim() : o.fitting_notes,
        photos: state.editPhotos
      }, state.session, (err) => showToast("Sync error: " + err.message));
      render();
      showToast("Order updated instantly!");
    });

    $("add-alt-btn").addEventListener("click", () => {
      const val = $("new-alt-input").value.trim();
      if (!val) return;
      API.addAlterationOptimistic(state.data, o.id, val, state.session, (err) => showToast("Sync error: " + err.message));
      render();
      showToast("Trial alteration note added");
    });
    el.querySelectorAll("[data-toggle-alt]").forEach((chk) => {
      chk.addEventListener("change", () => {
        API.toggleAlterationOptimistic(state.data, chk.getAttribute("data-toggle-alt"), chk.checked, state.session, (err) => showToast("Sync error: " + err.message));
        render();
      });
    });

    $("edit-photo-input").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      showToast("Compressing & uploading photo(s)...");
      for (const file of files) {
        const url = await API.uploadPhoto(file, o.id, state.session);
        state.editPhotos.push(url);
      }
      render();
    });
    el.querySelectorAll("[data-del-ephoto]").forEach((b) => {
      b.addEventListener("click", () => { state.editPhotos.splice(Number(b.getAttribute("data-del-ephoto")), 1); render(); });
    });
    bindLightbox(el);

    if ($("edit-collect-btn")) {
      $("edit-collect-btn").addEventListener("click", () => openSettleModal(o.id, null));
    }
  }

  // ============================================================
  // 4. PRODUCTION BOARD (KANBAN)
  // ============================================================
  function renderProductionBoard(el) {
    const stages = ["Placed", "Cutting", "Stitching", "Trial", "Ready"];
    const tailors = (state.data.staff || []).filter((s) => s.role === "tailor");
    let orders = (state.data.orders || []).filter((o) => o.stage !== "Delivered");

    if (state.session.role === "tailor") {
      orders = orders.filter((o) => o.assigned_tailor === state.session.name);
    } else if (state.boardTailorFilter !== "All") {
      orders = orders.filter((o) => o.assigned_tailor === state.boardTailorFilter);
    }

    el.innerHTML = `
      <div class="card-header">
        <div>
          <h2 style="font-size:19px; font-weight:800;">Workshop Production Board</h2>
          <p style="font-size:12.5px; color:var(--muted);">Instant 1-click stage progression. Moving Ready → Delivered triggers payment settlement automatically.</p>
        </div>
        ${state.session.role !== "tailor" ? `
          <select id="board-tailor-filter" class="btn btn-outline btn-sm">
            <option value="All">All Tailors</option>
            ${tailors.map((t) => `<option value="${esc(t.name)}" ${state.boardTailorFilter === t.name ? "selected" : ""}>${esc(t.name)}</option>`).join("")}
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
                    ✂️ ${esc(o.assigned_tailor || "Unassigned")}<br />
                    📅 Due: <strong>${esc(o.delivery_date)}</strong>
                    ${state.session.role !== "tailor" && Number(o.balance_due) > 0 ? `<br />₹ Due: <strong style="color:var(--danger);">${fmtMoney(o.balance_due)}</strong>` : ""}
                  </div>
                  <div style="display:flex; gap:5px;">
                    <button class="btn btn-outline btn-xs" data-open-order="${esc(o.id)}">Edit</button>
                    <button class="btn btn-primary btn-xs" style="flex:1;" data-advance="${esc(o.id)}" data-next="${esc(nextSt)}">${esc(tLabel(nextSt, nextSt))} →</button>
                  </div>
                </div>
              `).join("") || `<p style="font-size:12px; color:var(--muted); text-align:center; padding:18px 0;">Empty</p>`}
            </div>
          `;
        }).join("")}
      </div>
    `;

    if ($("board-tailor-filter")) {
      $("board-tailor-filter").addEventListener("change", (e) => { state.boardTailorFilter = e.target.value; render(); });
    }
    el.querySelectorAll("[data-open-order]").forEach((b) => b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-open-order"))));
    el.querySelectorAll("[data-advance]").forEach((b) => {
      b.addEventListener("click", () => handleStageChangeRequest(b.getAttribute("data-advance"), b.getAttribute("data-next")));
    });
  }

  // ============================================================
  // 5. PRESET PRODUCTS & ADD-ONS CATALOG MANAGER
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
              <thead><tr><th>Category</th><th>Product Name</th><th>Fixed Rate</th><th></th></tr></thead>
              <tbody>
                ${products.map((p) => `
                  <tr>
                    <td><span class="badge stage-Placed">${esc(p.category)}</span></td>
                    <td><strong>${esc(p.name)}</strong></td>
                    <td><strong>${fmtMoney(p.rate)}</strong></td>
                    <td><button class="btn btn-danger btn-xs" data-del-prod="${esc(p.id)}">✕</button></td>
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
              <thead><tr><th>Add-on Name</th><th>Fixed Rate</th><th></th></tr></thead>
              <tbody>
                ${addons.map((a) => `
                  <tr>
                    <td><strong>${esc(a.name)}</strong></td>
                    <td><strong>${fmtMoney(a.rate)}</strong></td>
                    <td><button class="btn btn-danger btn-xs" data-del-addon="${esc(a.id)}">✕</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $("cat-add-category").addEventListener("click", () => openQuickAddModal("category"));
    $("cat-add-product").addEventListener("click", () => openQuickAddModal("product"));
    $("cat-add-addon").addEventListener("click", () => openQuickAddModal("addon"));
    el.querySelectorAll("[data-del-prod]").forEach((b) => {
      b.addEventListener("click", () => {
        API.deleteProductOptimistic(state.data, b.getAttribute("data-del-prod"), state.session, (err) => showToast("Sync error: " + err.message));
        render();
        showToast("Product removed");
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
  // 7. TAILORS & WAGES
  // ============================================================
  function renderTailors(el) {
    const role = state.session.role;
    const tailors = (state.data.staff || []).filter((s) => s.role === "tailor");
    const orders = state.data.orders || [];

    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>✂️ Tailors Workload & Piece-Rate Wages</h3></div>
        <div class="kpi-grid">
          ${tailors.map((t) => {
            const assigned = orders.filter((o) => o.assigned_tailor === t.name);
            const active = assigned.filter((o) => !["Ready", "Delivered"].includes(o.stage)).length;
            const done = assigned.filter((o) => ["Ready", "Delivered"].includes(o.stage)).length;
            const wages = assigned.reduce((s, o) => s + (Number(o.wage_rate) || 0), 0);
            return `
              <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">${esc(t.name)}</span><span class="badge stage-Stitching">${active} Active</span></div>
                <div class="kpi-value">${role === "owner" ? fmtMoney(wages) : `${assigned.length} Jobs`}</div>
                <div class="kpi-sub">Done: ${done} • Total Assigned: ${assigned.length}</div>
              </div>
            `;
          }).join("")}
        </div>

        ${role === "owner" ? `
          <div style="border-top:1px solid var(--border); padding-top:14px;">
            <h4 style="margin-bottom:8px;">Add New Tailor / Staff PIN</h4>
            <form id="add-staff-form" class="grid-4">
              <div class="field"><label>Name *</label><input id="stf-name" required placeholder="Master Raju" /></div>
              <div class="field"><label>Role</label><select id="stf-role"><option value="tailor">Tailor</option><option value="front_desk">Front Desk</option><option value="owner">Owner</option></select></div>
              <div class="field"><label>Login PIN *</label><input id="stf-pin" required maxlength="6" placeholder="6666" /></div>
              <div class="field" style="display:flex; align-items:end;"><button type="submit" class="btn btn-primary btn-full">+ Add Staff</button></div>
            </form>
          </div>
        ` : ""}
      </div>
    `;

    if ($("add-staff-form")) {
      $("add-staff-form").addEventListener("submit", (e) => {
        e.preventDefault();
        API.addStaffOptimistic(state.data, {
          name: $("stf-name").value.trim(),
          role: $("stf-role").value,
          pin: $("stf-pin").value.trim()
        }, state.session, (err) => showToast("Sync error: " + err.message));
        render();
        showToast("Staff added!");
      });
    }
  }

  // ============================================================
  // 8. BILLING, PENDING SETTLEMENTS & REPORTS (OWNER)
  // ============================================================
  function renderPayments(el) {
    const orders = state.data.orders || [];
    const payments = state.data.payments || [];
    const totalRev = orders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
    const totalCollected = orders.reduce((s, o) => s + (Number(o.advance_paid) || 0), 0);
    const totalPending = orders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
    const unpaid = orders.filter((o) => Number(o.balance_due) > 0);

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total Billed</div><div class="kpi-value">${fmtMoney(totalRev)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Collected</div><div class="kpi-value" style="color:var(--success);">${fmtMoney(totalCollected)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Balance (Udhaar)</div><div class="kpi-value" style="color:var(--danger);">${fmtMoney(totalPending)}</div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Pending Customer Bills (${unpaid.length}) — Settle Any Order (Including Delivered)</h3>
          <button class="btn btn-outline btn-sm" id="export-csv-btn">⬇️ Export CSV</button>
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
              `).join("") || `<tr><td colspan="7" style="color:var(--success); font-weight:600; text-align:center; padding:18px;">✓ All orders are fully paid!</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:10px;">Recent Payment Ledger</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Order ID</th><th>Method</th><th>Note</th><th>Amount</th></tr></thead>
            <tbody>
              ${payments.map((p) => `
                <tr>
                  <td>${esc(p.paid_at)}</td>
                  <td><strong>${esc(p.order_id)}</strong></td>
                  <td>${esc(p.method)}</td>
                  <td style="font-size:12px; color:var(--muted);">${esc(p.note || "-")}</td>
                  <td><strong style="color:var(--success);">${fmtMoney(p.amount)}</strong></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    el.querySelectorAll("[data-pay-bill]").forEach((b) => {
      b.addEventListener("click", () => openSettleModal(b.getAttribute("data-pay-bill"), null));
    });
    $("export-csv-btn").addEventListener("click", () => {
      const headers = ["Order ID", "Customer", "Phone", "Garment", "Tailor", "Stage", "Payment Status", "Delivery Date", "Total", "Paid", "Balance"];
      const rows = orders.map((o) => [
        o.id, o.customer_name, o.customer_phone, o.garment_title, o.assigned_tailor,
        o.stage, o.payment_status, o.delivery_date, o.total_amount, o.advance_paid, o.balance_due
      ]);
      const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      a.download = `Kalanjali_Orders_${todayStr(0)}.csv`;
      a.click();
    });
  }

  // ============================================================
  // UTILITIES: VOICE, LIGHTBOX, PRINT JOB SLIP WITH QR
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
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:10px;">
          <div>
            <h2 style="margin:0;">${esc(CFG.BOUTIQUE_NAME)} — TAILOR JOB SLIP</h2>
            <div>Order: <strong>${esc(o.id)}</strong> &nbsp;|&nbsp; Tailor: <strong>${esc(o.assigned_tailor || "-")}</strong> &nbsp;|&nbsp; Due: <strong>${esc(o.delivery_date)}</strong></div>
          </div>
          <img src="${qrImgUrl(trackUrl)}" style="width:74px; height:74px;" alt="QR" />
        </div>
        <div style="margin-bottom:8px;">
          <strong>Customer:</strong> ${esc(o.customer_name)} &nbsp;|&nbsp;
          <strong>Garment:</strong> ${esc(o.garment_title)}
        </div>
        ${(o.items && o.items.length) ? `
          <div style="margin-bottom:8px; font-size:12.5px;">
            <strong>Items & Add-ons:</strong> ${o.items.map((it) => `${esc(it.product_name)} ×${it.qty}${it.addons.length ? " [" + it.addons.map((a) => esc(a.name)).join(", ") + "]" : ""}`).join(" | ")}
          </div>
        ` : ""}
        <div class="slip-grid">
          ${fields.map((f) => `
            <div class="slip-cell"><strong>${esc(tLabel(f.key, f.label))}:</strong> ${esc((o.measurements && o.measurements[f.key]) || "-")}</div>
          `).join("")}
        </div>
        <div style="margin-top:8px;"><strong>Stitching Notes:</strong> ${esc(o.fitting_notes || "-")}</div>
        ${alts.length ? `<div style="margin-top:6px;"><strong>Trial Alterations:</strong> ${alts.map((a) => esc(a.notes)).join(" | ")}</div>` : ""}
      </div>
    `;
    window.print();
  }

  // ============================================================
  // INIT
  // ============================================================
  function init() {
    $("header-boutique-name").textContent = CFG.BOUTIQUE_NAME;
    $("header-date").textContent = new Date().toLocaleDateString("en-IN", {
      weekday: "long", year: "numeric", month: "short", day: "numeric"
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

      // Instant Stale-While-Revalidate render (< 20 ms!)
      const cached = API.getCachedData();
      if (cached) {
        state.data = cached;
        render();
      }
      syncFromCloud(true);
      clearInterval(state.refreshTimer);
      if (API.isCloudMode()) {
        state.refreshTimer = setInterval(() => syncFromCloud(true), CFG.AUTO_REFRESH_MS);
      }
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

    // Nav & Global Listeners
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
      showToast("Local demo data reset!");
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
