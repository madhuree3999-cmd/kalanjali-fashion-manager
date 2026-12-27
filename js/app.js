// ============================================================
// KALANJALI FASHION DESIGNER MANAGEMENT APP - MAIN CONTROLLER
// ============================================================

(function() {
  const CFG = window.KALANJALI_CONFIG;
  const API = window.KalanjaliAPI;

  const state = {
    session: null,
    view: "dashboard",
    stageFilter: "All",
    searchQuery: "",
    editingOrderId: null,
    editTab: "edit", // 'edit' | 'history'
    editPhotos: [],
    quickPhotos: [],
    quickGarment: "Saree Blouse",
    quickTags: ["Boat Neck", "Back Hook", "Gold Piping"],
    quickMatchedCustomer: null,
    boardTailorFilter: "All",
    data: { customers: [], measurements: [], orders: [], alterations: [], payments: [], staff: [] },
    refreshTimer: null
  };

  // Helpers
  const $ = (id) => document.getElementById(id);
  const esc = (str) => String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtMoney = (n) => `${CFG.CURRENCY}${Number(n || 0).toLocaleString("en-IN")}`;
  const todayStr = () => new Date().toISOString().split("T")[0];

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
    const diffHours = (due - new Date()) / (1000 * 60 * 60);
    return diffHours <= 48;
  }

  function buildWhatsAppLink(phone, message) {
    const digits = String(phone || "").replace(/\D/g, "").slice(-10);
    if (!digits) return "#";
    return `https://wa.me/${CFG.WHATSAPP_COUNTRY_CODE}${digits}?text=${encodeURIComponent(message)}`;
  }

  function orderBillMessage(order) {
    return (
      `Namaste ${order.customer_name}!\n` +
      `Thank you for ordering with *${CFG.BOUTIQUE_NAME}*.\n\n` +
      `*Order ID:* ${order.id}\n` +
      `*Garment:* ${order.garment_title}\n` +
      `*Delivery Date:* ${order.delivery_date}\n` +
      `*Total Amount:* ${fmtMoney(order.total_amount)}\n` +
      `*Advance Paid:* ${fmtMoney(order.advance_paid)}\n` +
      `*Balance Due:* ${fmtMoney(order.balance_due)}\n\n` +
      `We will notify you as soon as your outfit is ready!`
    );
  }

  function orderReadyMessage(order) {
    return (
      `Namaste ${order.customer_name}!\n` +
      `Your outfit *${order.garment_title}* (Order *${order.id}*) at *${CFG.BOUTIQUE_NAME}* is *READY for pickup*!\n` +
      (Number(order.balance_due) > 0 ? `*Balance Due:* ${fmtMoney(order.balance_due)}\n` : `*Payment Status:* Fully Paid\n`) +
      `Looking forward to seeing you soon!`
    );
  }

  function updateSyncPill() {
    const btn = $("sync-status-btn");
    const txt = $("sync-status-text");
    if (API.isCloudMode()) {
      btn.classList.remove("local");
      txt.textContent = "Synced with Google Sheets & Drive";
    } else {
      btn.classList.add("local");
      txt.textContent = "Local Preview • Click to Connect Drive";
    }
  }

  async function refreshData(silent = false) {
    if (!state.session) return;
    try {
      state.data = await API.getAllData(state.session);
      render();
      if (!silent) showToast(API.isCloudMode() ? "Synced with Google Sheets" : "Local data refreshed");
    } catch (err) {
      showToast("Sync error: " + err.message);
    }
  }

  function applyRoleVisibility() {
    const role = state.session ? state.session.role : "tailor";
    $("sidebar-user-name").textContent = state.session.name;
    $("sidebar-user-role").textContent = role.replace("_", " ");
    $("sidebar-quick-btn").style.display = role === "tailor" ? "none" : "block";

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

  // ============================================================
  // RENDERERS
  // ============================================================
  function render() {
    updateSyncPill();
    const container = $("page-body");
    if (state.view === "dashboard") return renderDashboard(container);
    if (state.view === "quick-order") return renderQuickOrder(container);
    if (state.view === "edit-order") return renderEditOrder(container);
    if (state.view === "board") return renderProductionBoard(container);
    if (state.view === "customers") return renderCustomers(container);
    if (state.view === "tailors") return renderTailors(container);
    if (state.view === "payments") return renderPayments(container);
  }

  // 1. DASHBOARD
  function renderDashboard(el) {
    const orders = state.data.orders || [];
    const role = state.session.role;
    const today = todayStr();

    const visibleOrders = role === "tailor"
      ? orders.filter((o) => o.assigned_tailor === state.session.name)
      : orders;

    const dueToday = visibleOrders.filter((o) => o.delivery_date === today && o.stage !== "Delivered").length;
    const inStitching = visibleOrders.filter((o) => o.stage === "Stitching").length;
    const readyCount = visibleOrders.filter((o) => o.stage === "Ready").length;
    const pendingBalance = visibleOrders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
    const delayOrders = visibleOrders.filter(isDelayRisk);

    const q = state.searchQuery.toLowerCase();
    const filtered = visibleOrders.filter((o) => {
      const stageOk = state.stageFilter === "All" || o.stage === state.stageFilter;
      const searchOk = !q ||
        String(o.id).toLowerCase().includes(q) ||
        String(o.customer_name).toLowerCase().includes(q) ||
        String(o.customer_phone).toLowerCase().includes(q) ||
        String(o.garment_title).toLowerCase().includes(q);
      return stageOk && searchOk;
    });

    const stageCounts = { All: visibleOrders.length };
    CFG.STAGES.forEach((st) => { stageCounts[st] = visibleOrders.filter((o) => o.stage === st).length; });

    el.innerHTML = `
      ${delayOrders.length ? `
        <div class="delay-banner">
          <span>⚠️ Delay Risk Alert: ${delayOrders.length} order(s) due within 48 hours are still in Placed or Cutting (${delayOrders.map((o) => esc(o.id)).join(", ")})</span>
          <button class="btn btn-sm btn-danger" id="view-risk-board-btn">Open Board</button>
        </div>
      ` : ""}

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Due Today</span><span class="kpi-icon">⏰</span></div>
          <div class="kpi-value">${dueToday}</div>
          <div class="kpi-sub">Active orders scheduled today</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">In Stitching</span><span class="kpi-icon">🧵</span></div>
          <div class="kpi-value">${inStitching}</div>
          <div class="kpi-sub">Currently on tailoring machines</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span class="kpi-label">Ready for Pickup</span><span class="kpi-icon">👗</span></div>
          <div class="kpi-value">${readyCount}</div>
          <div class="kpi-sub">Ready for WhatsApp pickup alert</div>
        </div>
        ${role !== "tailor" ? `
          <div class="kpi-card">
            <div class="kpi-top"><span class="kpi-label">Pending Balance</span><span class="kpi-icon">₹</span></div>
            <div class="kpi-value">${fmtMoney(pendingBalance)}</div>
            <div class="kpi-sub">Across ${visibleOrders.filter((o) => Number(o.balance_due) > 0).length} unpaid orders</div>
          </div>
        ` : ""}
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Active Orders</h3>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${role !== "tailor" ? `<button class="btn btn-primary btn-sm" id="dash-add-order-btn">+ Add Order</button>` : ""}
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
                <th>Garment</th>
                <th>Tailor</th>
                <th>Delivery Date</th>
                <th>Stage</th>
                ${role !== "tailor" ? "<th>Balance</th>" : ""}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((o) => `
                <tr>
                  <td>
                    <strong>${esc(o.id)}</strong>
                    ${isDelayRisk(o) ? `<span class="badge badge-risk">Urgent</span>` : ""}
                  </td>
                  <td>
                    <strong>${esc(o.customer_name)}</strong><br />
                    <span style="font-size:12px; color:var(--muted);">+91 ${esc(o.customer_phone)}</span>
                  </td>
                  <td>${esc(o.garment_title)}</td>
                  <td>${esc(o.assigned_tailor || "-")}</td>
                  <td>${esc(o.delivery_date)}</td>
                  <td><span class="badge stage-${esc(o.stage)}">${esc(tLabel(o.stage, o.stage))}</span></td>
                  ${role !== "tailor" ? `<td><strong>${fmtMoney(o.balance_due)}</strong></td>` : ""}
                  <td>
                    <div style="display:flex; gap:6px;">
                      <button class="btn btn-outline btn-icon" data-edit-order="${esc(o.id)}" title="Edit Order & Measurements">✏️</button>
                      <button class="btn btn-outline btn-icon" data-print-order="${esc(o.id)}" title="Print Tailor Job Slip">🖨️</button>
                      ${role !== "tailor" ? `
                        <a class="btn btn-wa btn-icon" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, o.stage === "Ready" ? orderReadyMessage(o) : orderBillMessage(o))}" title="Send WhatsApp Message">💬</a>
                      ` : ""}
                    </div>
                  </td>
                </tr>
              `).join("") : `<tr><td colspan="8" style="text-align:center; padding:26px; color:var(--muted);">No matching orders found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    el.querySelectorAll("[data-stage-filter]").forEach((b) => {
      b.addEventListener("click", () => {
        state.stageFilter = b.getAttribute("data-stage-filter");
        render();
      });
    });
    el.querySelectorAll("[data-edit-order]").forEach((b) => {
      b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-edit-order")));
    });
    el.querySelectorAll("[data-print-order]").forEach((b) => {
      b.addEventListener("click", () => printJobSlip(b.getAttribute("data-print-order")));
    });
    const addBtn = $("dash-add-order-btn");
    if (addBtn) addBtn.addEventListener("click", () => setView("quick-order"));
    const riskBtn = $("view-risk-board-btn");
    if (riskBtn) riskBtn.addEventListener("click", () => setView("board"));
  }

  // 2. QUICK CUSTOMER ENTRY & NEW ORDER
  function renderQuickOrder(el) {
    const fields = CFG.GARMENT_TEMPLATES[state.quickGarment] || CFG.GARMENT_TEMPLATES["Saree Blouse"];
    const tailors = (state.data.staff || []).filter((s) => s.role === "tailor");
    const defaultDue = new Date(Date.now() + 5 * 86400000).toISOString().split("T")[0];

    // Recall latest measurements for matched customer & garment
    let recalledSpecs = {};
    if (state.quickMatchedCustomer) {
      const prevMeas = (state.data.measurements || []).find(
        (m) => m.customer_id === state.quickMatchedCustomer.id && m.garment_type === state.quickGarment
      );
      if (prevMeas && prevMeas.specs) recalledSpecs = prevMeas.specs;
    }

    el.innerHTML = `
      <div class="card-header">
        <div>
          <h2 style="font-size:22px; color:var(--emerald-dark);">Quick Customer Entry & New Order</h2>
          <p style="font-size:13px; color:var(--muted);">Type a 10-digit phone number to auto-recall repeat customers and measurements in 3 seconds.</p>
        </div>
      </div>

      <div class="lookup-bar">
        <div class="field" style="flex:1; min-width:210px;">
          <label>Customer Mobile Number (10 digits) *</label>
          <input id="q-phone" type="tel" maxlength="14" placeholder="e.g. 9845012345" value="${esc(state.quickMatchedCustomer ? state.quickMatchedCustomer.phone : "")}" />
        </div>
        <div class="field" style="flex:1; min-width:200px;">
          <label>Customer Full Name *</label>
          <input id="q-name" type="text" placeholder="Customer Name" value="${esc(state.quickMatchedCustomer ? state.quickMatchedCustomer.name : "")}" />
        </div>
        <div id="q-lookup-badge" class="lookup-status" style="display:${state.quickMatchedCustomer ? "block" : "none"};">
          ${state.quickMatchedCustomer ? `✓ Existing Customer: ${esc(state.quickMatchedCustomer.name)} (${(state.data.orders || []).filter((o) => o.customer_id === state.quickMatchedCustomer.id).length} Past Orders)` : ""}
        </div>
      </div>

      <form id="quick-order-form" class="two-col">
        <!-- Left Column: Garment & Measurements -->
        <div class="card">
          <h3 style="margin-bottom:12px;">Garment & Measurements</h3>
          <div class="filter-bar" style="margin-bottom:14px;">
            ${Object.keys(CFG.GARMENT_TEMPLATES).map((g) => `
              <button type="button" class="pill-btn ${state.quickGarment === g ? "active" : ""}" data-q-garment="${esc(g)}">${esc(g)}</button>
            `).join("")}
          </div>

          <div class="field" style="margin-bottom:14px;">
            <label>Garment Description / Title *</label>
            <input id="q-title" type="text" required placeholder="e.g. Saree Blouse (Bridal, Zardozi)" value="${esc(state.quickGarment)}" />
          </div>

          <div class="meas-grid">
            ${fields.map((f) => `
              <div class="field">
                <label>${esc(tLabel(f.key, f.label))} (in)</label>
                <input type="text" data-meas-key="${esc(f.key)}" value="${esc(recalledSpecs[f.key] || "")}" placeholder="0.0" />
              </div>
            `).join("")}
          </div>

          <div class="toggle-row">
            <label class="switch-label">
              <input id="q-fall-pico" type="checkbox" ${state.quickGarment === "Saree Blouse" ? "checked" : ""} />
              Include Fall & Pico
            </label>
            <button type="button" id="q-voice-btn" class="btn btn-outline btn-sm voice-btn">🎙️ Voice Note</button>
          </div>

          <div class="field" style="margin-bottom:12px;">
            <label>Fitting & Stitching Instructions</label>
            <textarea id="q-notes" rows="2" placeholder="Tap Voice Note or type details (e.g. boat neck, front darts, concealed zip)..."></textarea>
          </div>

          <div class="field">
            <label>Customer Permanent Style Preference</label>
            <input id="q-style-pref" type="text" placeholder="e.g. Prefers comfort fit, silk lining" value="${esc(state.quickMatchedCustomer ? state.quickMatchedCustomer.style_notes : "")}" />
          </div>
        </div>

        <!-- Right Column: Design Tags, Photos & Billing -->
        <div>
          <div class="card">
            <h3 style="margin-bottom:10px;">Style Tags & Design Details</h3>
            <div class="chip-group" id="q-tags-box">
              ${CFG.STYLE_TAGS.map((tag) => `
                <button type="button" class="tag-chip ${state.quickTags.includes(tag) ? "selected" : ""}" data-tag="${esc(tag)}">${esc(tag)}</button>
              `).join("")}
            </div>
            <div style="display:flex; gap:8px; margin-bottom:18px;">
              <input id="q-custom-tag" type="text" placeholder="Add custom style tag..." style="flex:1; padding:7px 10px; border:1px solid var(--border); border-radius:8px; font-size:13px;" />
              <button type="button" id="q-add-tag-btn" class="btn btn-outline btn-sm">+ Add Tag</button>
            </div>

            <h3 style="margin-bottom:10px;">Fabric & Reference Photos (Google Drive)</h3>
            <div class="photo-grid" id="q-photo-grid">
              ${state.quickPhotos.map((src, i) => `
                <div class="photo-item">
                  <img class="photo-thumb" src="${src}" alt="Cloth photo" data-zoom="${src}" />
                  <button type="button" class="photo-del" data-del-qphoto="${i}">×</button>
                </div>
              `).join("")}
              <label class="upload-box">
                📷 Upload / Camera
                <input id="q-photo-input" type="file" accept="image/*" multiple style="display:none;" />
              </label>
            </div>
            <p style="font-size:11.5px; color:var(--muted); margin-top:8px;">Photos are automatically compressed to ~120 KB before saving to Google Drive.</p>
          </div>

          <div class="card billing-box">
            <h3 style="margin-bottom:12px;">Billing, Tailor & Delivery</h3>
            <div class="form-row">
              <div class="field">
                <label>Total Amount (₹) *</label>
                <input id="q-total" type="number" min="0" step="10" required placeholder="4500" />
              </div>
              <div class="field">
                <label>Advance Paid (₹)</label>
                <input id="q-advance" type="number" min="0" step="10" value="0" />
              </div>
              <div class="field">
                <label>Balance Due</label>
                <div class="balance-big" id="q-balance-display">₹0</div>
              </div>
            </div>

            <div class="form-row">
              <div class="field">
                <label>Payment Method</label>
                <select id="q-pay-method">
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </select>
              </div>
              <div class="field">
                <label>Delivery Date *</label>
                <input id="q-delivery" type="date" required value="${defaultDue}" />
              </div>
            </div>

            <div class="form-row">
              <div class="field">
                <label>Assign Tailor</label>
                <select id="q-tailor">
                  ${tailors.map((t) => `<option value="${esc(t.name)}">${esc(t.name)}</option>`).join("")}
                  <option value="Unassigned">Unassigned</option>
                </select>
              </div>
              <div class="field">
                <label>Tailor Wage Rate (₹)</label>
                <input id="q-wage" type="number" min="0" step="10" placeholder="e.g. 600" value="500" />
              </div>
            </div>

            <div style="display:flex; gap:10px; margin-top:14px; flex-wrap:wrap;">
              <button type="submit" data-wa="1" class="btn btn-primary" style="flex:1; padding:12px;">💬 Save Order & Send WhatsApp Bill</button>
              <button type="button" id="q-save-only-btn" class="btn btn-outline">Save Only</button>
            </div>
          </div>
        </div>
      </form>
    `;

    // Phone live lookup
    $("q-phone").addEventListener("input", (e) => {
      const digits = e.target.value.replace(/\D/g, "").slice(-10);
      if (digits.length === 10) {
        const found = (state.data.customers || []).find((c) => String(c.phone).replace(/\D/g, "").slice(-10) === digits);
        if (found) {
          state.quickMatchedCustomer = found;
          $("q-name").value = found.name;
          $("q-style-pref").value = found.style_notes || "";
          const pastCount = (state.data.orders || []).filter((o) => o.customer_id === found.id).length;
          const badge = $("q-lookup-badge");
          badge.textContent = `✓ Existing Customer: ${found.name} (${pastCount} Past Orders) — Measurements Auto-Filled!`;
          badge.style.display = "block";
          // Auto-fill latest measurements for current garment
          const prevMeas = (state.data.measurements || []).find(
            (m) => m.customer_id === found.id && m.garment_type === state.quickGarment
          );
          if (prevMeas && prevMeas.specs) {
            el.querySelectorAll("[data-meas-key]").forEach((inp) => {
              const k = inp.getAttribute("data-meas-key");
              if (prevMeas.specs[k]) inp.value = prevMeas.specs[k];
            });
          }
          showToast(`Recalled ${found.name}'s profile & measurements`);
        } else {
          state.quickMatchedCustomer = null;
          $("q-lookup-badge").style.display = "none";
        }
      }
    });

    // Garment switch
    el.querySelectorAll("[data-q-garment]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.quickGarment = btn.getAttribute("data-q-garment");
        render();
      });
    });

    // Style tags
    el.querySelectorAll("[data-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tag = btn.getAttribute("data-tag");
        if (state.quickTags.includes(tag)) {
          state.quickTags = state.quickTags.filter((t) => t !== tag);
          btn.classList.remove("selected");
        } else {
          state.quickTags.push(tag);
          btn.classList.add("selected");
        }
      });
    });

    $("q-add-tag-btn").addEventListener("click", () => {
      const inp = $("q-custom-tag");
      const val = inp.value.trim();
      if (!val) return;
      if (!CFG.STYLE_TAGS.includes(val)) CFG.STYLE_TAGS.push(val);
      if (!state.quickTags.includes(val)) state.quickTags.push(val);
      inp.value = "";
      render();
    });

    // Auto-calculate balance
    const recalc = () => {
      const tot = Number($("q-total").value) || 0;
      const adv = Number($("q-advance").value) || 0;
      $("q-balance-display").textContent = fmtMoney(Math.max(0, tot - adv));
    };
    $("q-total").addEventListener("input", recalc);
    $("q-advance").addEventListener("input", recalc);

    // Voice Note (Web Speech API)
    setupVoiceButton($("q-voice-btn"), $("q-notes"));

    // Photo Upload
    $("q-photo-input").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      showToast("Compressing & uploading photo(s)...");
      for (const file of files) {
        try {
          const url = await API.uploadPhoto(file, "NEW", state.session);
          state.quickPhotos.push(url);
        } catch (err) {
          showToast("Photo error: " + err.message);
        }
      }
      render();
    });

    el.querySelectorAll("[data-del-qphoto]").forEach((b) => {
      b.addEventListener("click", () => {
        state.quickPhotos.splice(Number(b.getAttribute("data-del-qphoto")), 1);
        render();
      });
    });
    bindLightbox(el);

    async function handleQuickSubmit(openWhatsApp) {
      const phone = $("q-phone").value.replace(/\D/g, "").slice(-10);
      const name = $("q-name").value.trim();
      if (phone.length < 10 || !name) {
        showToast("Please enter a valid 10-digit phone number and customer name.");
        return;
      }
      const measurements = {};
      el.querySelectorAll("[data-meas-key]").forEach((inp) => {
        measurements[inp.getAttribute("data-meas-key")] = inp.value.trim();
      });

      const payload = {
        customer_phone: phone,
        customer_name: name,
        customer_style_notes: $("q-style-pref").value.trim(),
        garment_type: state.quickGarment,
        garment_title: $("q-title").value.trim() || state.quickGarment,
        measurements,
        fall_pico: $("q-fall-pico").checked,
        style_tags: state.quickTags,
        fitting_notes: $("q-notes").value.trim(),
        photos: state.quickPhotos,
        total_amount: Number($("q-total").value) || 0,
        advance_paid: Number($("q-advance").value) || 0,
        payment_method: $("q-pay-method").value,
        delivery_date: $("q-delivery").value,
        assigned_tailor: $("q-tailor").value,
        wage_rate: Number($("q-wage").value) || 0
      };

      try {
        showToast("Saving order...");
        const saved = await API.createOrder(payload, state.session);
        state.quickPhotos = [];
        state.quickMatchedCustomer = null;
        await refreshData(true);
        showToast(`Order ${saved.id} saved successfully!`);
        if (openWhatsApp) {
          window.open(buildWhatsAppLink(saved.customer_phone, orderBillMessage(saved)), "_blank");
        }
        setView("dashboard");
      } catch (err) {
        showToast("Save failed: " + err.message);
      }
    }

    $("quick-order-form").addEventListener("submit", (e) => {
      e.preventDefault();
      handleQuickSubmit(true);
    });
    $("q-save-only-btn").addEventListener("click", () => handleQuickSubmit(false));
  }

  // 3. EDIT CUSTOMER ENTRY & ORDER DETAILS
  function openOrderEditor(orderId) {
    const order = (state.data.orders || []).find((o) => o.id === orderId);
    if (!order) return;
    state.editingOrderId = orderId;
    state.editTab = "edit";
    state.editPhotos = [...(order.photos || [])];
    setView("edit-order", { editingOrderId: orderId });
  }

  function renderEditOrder(el) {
    const order = (state.data.orders || []).find((o) => o.id === state.editingOrderId);
    if (!order) return setView("dashboard");

    const role = state.session.role;
    const customer = (state.data.customers || []).find((c) => c.id === order.customer_id) || {};
    const custOrders = (state.data.orders || []).filter((o) => o.customer_id === order.customer_id);
    const isVIP = custOrders.length >= 2;
    const history = (state.data.measurements || []).filter((m) => m.customer_id === order.customer_id);
    const alterations = (state.data.alterations || []).filter((a) => a.order_id === order.id);
    const payments = (state.data.payments || []).filter((p) => p.order_id === order.id);
    const tailors = (state.data.staff || []).filter((s) => s.role === "tailor");
    const fields = CFG.GARMENT_TEMPLATES[order.garment_type] || CFG.GARMENT_TEMPLATES["Saree Blouse"];
    const stageIdx = CFG.STAGES.indexOf(order.stage);

    el.innerHTML = `
      <div class="card-header">
        <div>
          <button class="btn btn-outline btn-sm" id="back-to-dash" style="margin-bottom:8px;">← Back</button>
          <h2 style="font-size:22px; color:var(--emerald-dark);">Edit Customer Entry & Order Details</h2>
          <p style="font-size:13px; color:var(--muted);">
            <strong>${esc(order.customer_name)}</strong> • Order <strong>${esc(order.id)}</strong>
            ${isVIP ? `<span class="badge badge-vip" style="margin-left:6px;">★ VIP Client (${custOrders.length} Orders)</span>` : ""}
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-outline" id="edit-print-btn">🖨️ Print Job Slip</button>
          <button class="btn btn-primary" id="edit-save-btn">✓ Save Changes</button>
        </div>
      </div>

      <!-- Stage Progress Bar -->
      <div class="stage-stepper">
        <div class="step-list">
          ${CFG.STAGES.map((st, idx) => `
            <button type="button" class="step-pill ${idx < stageIdx ? "done" : idx === stageIdx ? "current" : ""}" data-set-stage="${esc(st)}">
              ${idx < stageIdx ? "✓ " : ""}${esc(tLabel(st, st))}
            </button>
          `).join("")}
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <label style="font-size:12px; font-weight:600; color:var(--muted);">Assigned Tailor:</label>
          <select id="edit-tailor" style="padding:7px 10px; border:1px solid var(--border); border-radius:8px; font-size:13px;">
            ${tailors.map((t) => `<option value="${esc(t.name)}" ${order.assigned_tailor === t.name ? "selected" : ""}>${esc(t.name)}</option>`).join("")}
            <option value="Unassigned" ${order.assigned_tailor === "Unassigned" ? "selected" : ""}>Unassigned</option>
          </select>
        </div>
      </div>

      <div class="two-col">
        <!-- Left Column -->
        <div class="card">
          <h3 style="margin-bottom:12px;">👤 Customer Profile</h3>
          <div class="form-row">
            <div class="field">
              <label>Customer Name</label>
              <input id="edit-name" type="text" value="${esc(order.customer_name)}" ${role === "tailor" ? "disabled" : ""} />
            </div>
            <div class="field">
              <label>Phone Number</label>
              <input id="edit-phone" type="tel" value="${esc(order.customer_phone)}" ${role === "tailor" ? "disabled" : ""} />
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label>Garment Title</label>
              <input id="edit-title" type="text" value="${esc(order.garment_title)}" />
            </div>
            <div class="field">
              <label>Delivery Date</label>
              <input id="edit-delivery" type="date" value="${esc(order.delivery_date)}" />
            </div>
          </div>
          <div class="field" style="margin-bottom:18px;">
            <label>Customer Permanent Style Notes</label>
            <input id="edit-style-notes" type="text" value="${esc(customer.style_notes || "")}" />
          </div>

          <div class="card-header" style="margin-bottom:10px;">
            <h3>📏 Edit Measurements (${esc(order.garment_type)})</h3>
            <div style="display:flex; gap:6px;">
              <button type="button" class="pill-btn ${state.editTab === "edit" ? "active" : ""}" id="tab-edit-meas">Current</button>
              <button type="button" class="pill-btn ${state.editTab === "history" ? "active" : ""}" id="tab-hist-meas">Compare History (${history.length})</button>
            </div>
          </div>

          ${state.editTab === "edit" ? `
            <div class="meas-grid">
              ${fields.map((f) => {
                const origVal = (order.measurements && order.measurements[f.key]) || "";
                return `
                  <div class="field">
                    <label>
                      <span>${esc(tLabel(f.key, f.label))}</span>
                      <span class="edit-chip" id="diff-${esc(f.key)}" style="display:none;"></span>
                    </label>
                    <input type="text" data-edit-meas="${esc(f.key)}" data-orig="${esc(origVal)}" value="${esc(origVal)}" />
                  </div>
                `;
              }).join("")}
            </div>
            <div class="toggle-row">
              <label class="switch-label">
                <input id="edit-fall-pico" type="checkbox" ${order.fall_pico ? "checked" : ""} />
                Fall & Pico Included
              </label>
              <button type="button" id="edit-voice-btn" class="btn btn-outline btn-sm voice-btn">🎙️ Voice Note</button>
            </div>
            <div class="field" style="margin-bottom:18px;">
              <label>Stitching & Fit Notes</label>
              <textarea id="edit-fit-notes" rows="2">${esc(order.fitting_notes || "")}</textarea>
            </div>
          ` : `
            <div class="table-wrap" style="margin-bottom:18px;">
              <table>
                <thead><tr><th>Date</th><th>Garment</th><th>Measurements</th><th>Notes</th></tr></thead>
                <tbody>
                  ${history.length ? history.map((h) => `
                    <tr>
                      <td>${esc(h.recorded_at)}</td>
                      <td>${esc(h.garment_type)}</td>
                      <td style="font-size:12px;">${Object.entries(h.specs || {}).filter(([, v]) => v).map(([k, v]) => `<b>${esc(k)}</b>: ${esc(v)}`).join(", ")}</td>
                      <td style="font-size:12px;">${esc(h.fit_notes)}</td>
                    </tr>
                  `).join("") : `<tr><td colspan="4" style="color:var(--muted);">No previous history saved yet.</td></tr>`}
                </tbody>
              </table>
            </div>
          `}

          <h3 style="margin-bottom:10px;">✂️ Alteration & Trial Notes</h3>
          <div style="display:flex; gap:8px; margin-bottom:12px;">
            <input id="new-alt-input" type="text" placeholder="e.g. Trial 1: Loosen right armhole slightly..." style="flex:1; padding:9px 12px; border:1px solid var(--border); border-radius:9px; font-size:13px;" />
            <button type="button" id="add-alt-btn" class="btn btn-outline">+ Add Note</button>
          </div>
          <div>
            ${alterations.length ? alterations.map((a) => `
              <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 10px; border:1px solid var(--border); border-radius:9px; margin-bottom:7px; background:${a.resolved ? "#F3F8F5" : "#FFF"};">
                <label style="display:flex; align-items:center; gap:8px; font-size:13px; cursor:pointer; text-decoration:${a.resolved ? "line-through" : "none"};">
                  <input type="checkbox" data-toggle-alt="${esc(a.id)}" ${a.resolved ? "checked" : ""} />
                  <span>${esc(a.notes)}</span>
                </label>
                <span style="font-size:11px; color:var(--muted);">${esc(a.trial_date)}</span>
              </div>
            `).join("") : `<p style="font-size:12.5px; color:var(--muted);">No trial alterations logged yet.</p>`}
          </div>
        </div>

        <!-- Right Column: Photos & Payment Ledger -->
        <div>
          <div class="card">
            <h3 style="margin-bottom:12px;">📷 Order Photos (Google Drive)</h3>
            <div class="photo-grid">
              ${state.editPhotos.map((src, i) => `
                <div class="photo-item">
                  <img class="photo-thumb" src="${src}" alt="Order photo" data-zoom="${src}" />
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
            <div class="card billing-box">
              <h3 style="margin-bottom:12px;">₹ Payment Ledger</h3>
              <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:14px;">
                <span>Total Amount</span><strong>${fmtMoney(order.total_amount)}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:14px;">
                <span>Total Paid</span><strong>${fmtMoney(order.advance_paid)}</strong>
              </div>
              <div style="display:flex; justify-content:space-between; padding-top:8px; border-top:1px solid var(--gold-border); margin-bottom:14px;">
                <span style="font-weight:700;">Balance Due</span>
                <span class="balance-big">${fmtMoney(order.balance_due)}</span>
              </div>

              <div style="display:flex; gap:8px; margin-bottom:12px;">
                <input id="pay-amt-input" type="number" min="1" placeholder="Amount ₹" style="flex:1; padding:8px 10px; border:1px solid var(--border); border-radius:8px;" />
                <select id="pay-method-input" style="padding:8px 10px; border:1px solid var(--border); border-radius:8px;">
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </select>
                <button type="button" id="record-pay-btn" class="btn btn-primary btn-sm">+ Record</button>
              </div>

              ${payments.length ? `
                <div style="margin-bottom:14px; font-size:12.5px;">
                  ${payments.map((p) => `
                    <div style="display:flex; justify-content:space-between; padding:5px 0; border-bottom:1px dashed var(--gold-border);">
                      <span>${esc(p.paid_at)} • ${esc(p.method)}</span>
                      <strong>${fmtMoney(p.amount)}</strong>
                    </div>
                  `).join("")}
                </div>
              ` : ""}

              <a class="btn btn-wa" style="width:100%;" target="_blank" rel="noopener" href="${buildWhatsAppLink(order.customer_phone, orderReadyMessage(order))}">
                💬 Send Ready Alert on WhatsApp
              </a>
            </div>
          ` : ""}
        </div>
      </div>
    `;

    $("back-to-dash").addEventListener("click", () => setView("dashboard"));
    $("edit-print-btn").addEventListener("click", () => printJobSlip(order.id));
    $("tab-edit-meas").addEventListener("click", () => { state.editTab = "edit"; render(); });
    $("tab-hist-meas").addEventListener("click", () => { state.editTab = "history"; render(); });

    // Live diff highlight when editing measurements
    el.querySelectorAll("[data-edit-meas]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const key = inp.getAttribute("data-edit-meas");
        const orig = inp.getAttribute("data-orig");
        const chip = $("diff-" + key);
        if (inp.value.trim() !== orig) {
          inp.classList.add("edited");
          if (chip) {
            chip.textContent = orig ? `Edited from ${orig}` : "Added";
            chip.style.display = "inline-block";
          }
        } else {
          inp.classList.remove("edited");
          if (chip) chip.style.display = "none";
        }
      });
    });

    if ($("edit-voice-btn")) setupVoiceButton($("edit-voice-btn"), $("edit-fit-notes"));

    // Stage click
    el.querySelectorAll("[data-set-stage]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const st = btn.getAttribute("data-set-stage");
        await API.updateStage(order.id, st, state.session);
        await refreshData(true);
        showToast(`Order ${order.id} moved to ${st}`);
      });
    });

    // Save changes
    $("edit-save-btn").addEventListener("click", async () => {
      const measurements = { ...(order.measurements || {}) };
      el.querySelectorAll("[data-edit-meas]").forEach((inp) => {
        measurements[inp.getAttribute("data-edit-meas")] = inp.value.trim();
      });
      try {
        await API.updateOrder({
          id: order.id,
          customer_name: $("edit-name").value.trim(),
          customer_phone: $("edit-phone").value.trim(),
          customer_style_notes: $("edit-style-notes").value.trim(),
          garment_title: $("edit-title").value.trim(),
          delivery_date: $("edit-delivery").value,
          assigned_tailor: $("edit-tailor").value,
          measurements,
          fall_pico: $("edit-fall-pico") ? $("edit-fall-pico").checked : order.fall_pico,
          fitting_notes: $("edit-fit-notes") ? $("edit-fit-notes").value.trim() : order.fitting_notes,
          photos: state.editPhotos
        }, state.session);
        await refreshData(true);
        showToast("Changes saved & measurement history updated!");
      } catch (err) {
        showToast("Update error: " + err.message);
      }
    });

    // Alterations
    $("add-alt-btn").addEventListener("click", async () => {
      const val = $("new-alt-input").value.trim();
      if (!val) return;
      await API.addAlteration(order.id, val, state.session);
      await refreshData(true);
      showToast("Trial alteration note added");
    });
    el.querySelectorAll("[data-toggle-alt]").forEach((chk) => {
      chk.addEventListener("change", async () => {
        await API.toggleAlteration(chk.getAttribute("data-toggle-alt"), chk.checked, state.session);
        await refreshData(true);
      });
    });

    // Photos
    $("edit-photo-input").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      showToast("Uploading photo(s)...");
      for (const file of files) {
        const url = await API.uploadPhoto(file, order.id, state.session);
        state.editPhotos.push(url);
      }
      render();
    });
    el.querySelectorAll("[data-del-ephoto]").forEach((b) => {
      b.addEventListener("click", () => {
        state.editPhotos.splice(Number(b.getAttribute("data-del-ephoto")), 1);
        render();
      });
    });
    bindLightbox(el);

    // Record Payment
    if ($("record-pay-btn")) {
      $("record-pay-btn").addEventListener("click", async () => {
        const amt = Number($("pay-amt-input").value);
        if (!amt || amt <= 0) return showToast("Enter a valid payment amount");
        await API.recordPayment(order.id, amt, $("pay-method-input").value, state.session);
        await refreshData(true);
        showToast(`Recorded ${fmtMoney(amt)} payment!`);
      });
    }
  }

  // 4. PRODUCTION BOARD (KANBAN)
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
          <h2 style="font-size:21px; color:var(--emerald-dark);">Live Workshop Production Board</h2>
          <p style="font-size:13px; color:var(--muted);">Tap Next Stage to move garments forward across all connected devices.</p>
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
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                    <strong style="font-size:12px; color:var(--muted);">${esc(o.id)}</strong>
                    ${isDelayRisk(o) ? `<span class="badge badge-risk">Due Soon</span>` : ""}
                  </div>
                  <h4>${esc(o.garment_title)}</h4>
                  <div class="kanban-meta">
                    👤 ${esc(o.customer_name)}<br />
                    ✂️ ${esc(o.assigned_tailor || "Unassigned")}<br />
                    📅 Due: <strong>${esc(o.delivery_date)}</strong>
                  </div>
                  <div style="display:flex; gap:6px;">
                    <button class="btn btn-outline btn-sm" data-open-order="${esc(o.id)}">Details</button>
                    <button class="btn btn-primary btn-sm" style="flex:1;" data-advance="${esc(o.id)}" data-next="${esc(nextSt)}">${esc(tLabel(nextSt, nextSt))} →</button>
                  </div>
                </div>
              `).join("") || `<p style="font-size:12px; color:var(--muted); text-align:center; padding:18px 0;">No items</p>`}
            </div>
          `;
        }).join("")}
      </div>
    `;

    const tf = $("board-tailor-filter");
    if (tf) tf.addEventListener("change", () => { state.boardTailorFilter = tf.value; render(); });
    el.querySelectorAll("[data-open-order]").forEach((b) => {
      b.addEventListener("click", () => openOrderEditor(b.getAttribute("data-open-order")));
    });
    el.querySelectorAll("[data-advance]").forEach((b) => {
      b.addEventListener("click", async () => {
        const id = b.getAttribute("data-advance");
        const next = b.getAttribute("data-next");
        await API.updateStage(id, next, state.session);
        await refreshData(true);
        showToast(`${id} moved to ${next}`);
      });
    });
  }

  // 5. CUSTOMERS DIRECTORY
  function renderCustomers(el) {
    const q = state.searchQuery.toLowerCase();
    const customers = (state.data.customers || []).filter((c) =>
      !q || c.name.toLowerCase().includes(q) || String(c.phone).includes(q) || c.id.toLowerCase().includes(q)
    );
    const orders = state.data.orders || [];

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Customer Directory (${customers.length})</h3>
          <button class="btn btn-primary btn-sm" id="cust-new-order-btn">+ New Order</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer ID</th>
                <th>Name & Phone</th>
                <th>Style Notes</th>
                <th>Orders</th>
                <th>Pending Balance</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${customers.map((c) => {
                const cOrders = orders.filter((o) => o.customer_id === c.id);
                const pending = cOrders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
                return `
                  <tr>
                    <td><strong>${esc(c.id)}</strong></td>
                    <td>
                      <strong>${esc(c.name)}</strong> ${cOrders.length >= 2 ? `<span class="badge badge-vip">VIP</span>` : ""}<br />
                      <span style="font-size:12px; color:var(--muted);">+91 ${esc(c.phone)}</span>
                    </td>
                    <td style="font-size:12.5px; max-width:260px;">${esc(c.style_notes || "-")}</td>
                    <td><strong>${cOrders.length}</strong></td>
                    <td><strong>${fmtMoney(pending)}</strong></td>
                    <td>
                      <button class="btn btn-outline btn-sm" data-quick-for="${esc(c.id)}">+ Quick Order</button>
                    </td>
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
        state.quickMatchedCustomer = cust || null;
        setView("quick-order");
      });
    });
  }

  // 6. TAILORS & PIECE-RATE WAGES
  function renderTailors(el) {
    const role = state.session.role;
    const tailors = (state.data.staff || []).filter((s) => s.role === "tailor");
    const orders = state.data.orders || [];

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Tailors & Workshop Workload</h3>
        </div>
        <div class="kpi-grid">
          ${tailors.map((t) => {
            const assigned = orders.filter((o) => o.assigned_tailor === t.name);
            const active = assigned.filter((o) => !["Ready", "Delivered"].includes(o.stage)).length;
            const completed = assigned.filter((o) => ["Ready", "Delivered"].includes(o.stage)).length;
            const totalWages = assigned.reduce((s, o) => s + (Number(o.wage_rate) || 0), 0);
            return `
              <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">✂️ ${esc(t.name)}</span><span class="badge stage-Stitching">${active} Active</span></div>
                <div class="kpi-value">${role === "owner" ? fmtMoney(totalWages) : `${assigned.length} Jobs`}</div>
                <div class="kpi-sub">Completed: ${completed} • Total Assigned: ${assigned.length}</div>
              </div>
            `;
          }).join("")}
        </div>

        ${role === "owner" ? `
          <div style="border-top:1px solid var(--border); padding-top:16px; margin-top:8px;">
            <h4 style="margin-bottom:10px; color:var(--emerald-dark);">Add New Tailor / Staff Login</h4>
            <form id="add-staff-form" class="form-row">
              <div class="field"><label>Name</label><input id="stf-name" required placeholder="e.g. Master Raju" /></div>
              <div class="field"><label>Role</label><select id="stf-role"><option value="tailor">Tailor</option><option value="front_desk">Front Desk</option><option value="owner">Owner</option></select></div>
              <div class="field"><label>Login PIN</label><input id="stf-pin" required maxlength="6" placeholder="e.g. 6666" /></div>
              <div class="field"><label>Phone</label><input id="stf-phone" placeholder="Mobile" /></div>
              <div class="field" style="display:flex; align-items:end;"><button type="submit" class="btn btn-primary" style="width:100%;">+ Add Staff</button></div>
            </form>
          </div>
        ` : ""}
      </div>
    `;

    const sf = $("add-staff-form");
    if (sf) {
      sf.addEventListener("submit", async (e) => {
        e.preventDefault();
        await API.addStaff({
          name: $("stf-name").value.trim(),
          role: $("stf-role").value,
          pin: $("stf-pin").value.trim(),
          phone: $("stf-phone").value.trim()
        }, state.session);
        await refreshData(true);
        showToast("Staff member added!");
      });
    }
  }

  // 7. PAYMENTS & REPORTS (OWNER ONLY)
  function renderPayments(el) {
    const orders = state.data.orders || [];
    const payments = state.data.payments || [];
    const totalRev = orders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
    const totalCollected = orders.reduce((s, o) => s + (Number(o.advance_paid) || 0), 0);
    const totalPending = orders.reduce((s, o) => s + (Number(o.balance_due) || 0), 0);
    const unpaid = orders.filter((o) => Number(o.balance_due) > 0);

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total Order Value</div><div class="kpi-value">${fmtMoney(totalRev)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Collected</div><div class="kpi-value" style="color:var(--success);">${fmtMoney(totalCollected)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Balances (Udhaar)</div><div class="kpi-value" style="color:var(--danger);">${fmtMoney(totalPending)}</div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Pending Customer Balances (${unpaid.length})</h3>
          <button class="btn btn-outline btn-sm" id="export-csv-btn">⬇️ Export Orders CSV</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Paid</th><th>Balance Due</th><th>Remind</th></tr></thead>
            <tbody>
              ${unpaid.map((o) => `
                <tr>
                  <td><strong>${esc(o.id)}</strong></td>
                  <td>${esc(o.customer_name)} (+91 ${esc(o.customer_phone)})</td>
                  <td>${fmtMoney(o.total_amount)}</td>
                  <td>${fmtMoney(o.advance_paid)}</td>
                  <td><strong style="color:var(--danger);">${fmtMoney(o.balance_due)}</strong></td>
                  <td>
                    <a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="${buildWhatsAppLink(o.customer_phone, orderReadyMessage(o))}">💬 WhatsApp</a>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" style="color:var(--muted);">All orders are fully paid!</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-bottom:12px;">Recent Payment Ledger</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Order ID</th><th>Method</th><th>Amount</th></tr></thead>
            <tbody>
              ${payments.map((p) => `
                <tr><td>${esc(p.paid_at)}</td><td><strong>${esc(p.order_id)}</strong></td><td>${esc(p.method)}</td><td><strong>${fmtMoney(p.amount)}</strong></td></tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $("export-csv-btn").addEventListener("click", () => {
      const headers = ["Order ID", "Customer", "Phone", "Garment", "Tailor", "Stage", "Delivery Date", "Total", "Paid", "Balance"];
      const rows = orders.map((o) => [
        o.id, o.customer_name, o.customer_phone, o.garment_title, o.assigned_tailor,
        o.stage, o.delivery_date, o.total_amount, o.advance_paid, o.balance_due
      ]);
      const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `Kalanjali_Orders_${todayStr()}.csv`;
      a.click();
    });
  }

  // ============================================================
  // UTILITIES: VOICE NOTE, LIGHTBOX, PRINT JOB SLIP
  // ============================================================
  function setupVoiceButton(btn, targetInput) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    btn.addEventListener("click", () => {
      if (!SpeechRec) {
        showToast("Voice dictation requires Chrome or Edge browser.");
        return;
      }
      const rec = new SpeechRec();
      rec.lang = "en-IN";
      rec.interimResults = false;
      btn.classList.add("listening");
      btn.textContent = "🎙️ Listening...";
      rec.start();
      rec.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        targetInput.value = (targetInput.value ? targetInput.value + ", " : "") + transcript;
        showToast("Voice note added!");
      };
      rec.onerror = () => showToast("Could not capture voice. Please try again.");
      rec.onend = () => {
        btn.classList.remove("listening");
        btn.textContent = "🎙️ Voice Note";
      };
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
    const fields = CFG.GARMENT_TEMPLATES[o.garment_type] || [];
    $("print-slip-area").innerHTML = `
      <div class="slip-box">
        <div style="display:flex; justify-content:space-between; border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:12px;">
          <div>
            <h2 style="margin:0;">${esc(CFG.BOUTIQUE_NAME)} — TAILOR JOB SLIP</h2>
            <div>Order ID: <strong>${esc(o.id)}</strong> &nbsp;|&nbsp; Tailor: <strong>${esc(o.assigned_tailor || "-")}</strong></div>
          </div>
          <div style="text-align:right;">
            <div><strong>Delivery Date:</strong> ${esc(o.delivery_date)}</div>
            <div><strong>Stage:</strong> ${esc(o.stage)}</div>
          </div>
        </div>
        <div style="margin-bottom:10px;">
          <strong>Customer:</strong> ${esc(o.customer_name)} &nbsp;|&nbsp;
          <strong>Garment:</strong> ${esc(o.garment_title)} &nbsp;|&nbsp;
          <strong>Fall & Pico:</strong> ${o.fall_pico ? "YES" : "NO"}
        </div>
        <div class="slip-grid">
          ${fields.map((f) => `
            <div class="slip-cell"><strong>${esc(tLabel(f.key, f.label))}:</strong> ${esc((o.measurements && o.measurements[f.key]) || "-")}</div>
          `).join("")}
        </div>
        <div style="margin-top:10px;"><strong>Style Tags:</strong> ${(o.style_tags || []).map(esc).join(", ") || "-"}</div>
        <div style="margin-top:8px;"><strong>Stitching Notes:</strong> ${esc(o.fitting_notes || "-")}</div>
        ${alts.length ? `<div style="margin-top:8px;"><strong>Trial Alterations:</strong> ${alts.map((a) => esc(a.notes)).join(" | ")}</div>` : ""}
      </div>
    `;
    window.print();
  }

  // ============================================================
  // INIT & GLOBAL EVENTS
  // ============================================================
  function init() {
    $("header-boutique-name").textContent = CFG.BOUTIQUE_NAME;
    $("header-date").textContent = new Date().toLocaleDateString("en-IN", {
      weekday: "long", year: "numeric", month: "short", day: "numeric"
    });

    const savedLang = localStorage.getItem("kalanjali_lang") || "en";
    $("lang-select").value = savedLang;
    $("lang-select").addEventListener("change", (e) => {
      localStorage.setItem("kalanjali_lang", e.target.value);
      render();
    });

    // Login Handler
    $("login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      $("login-error").textContent = "";
      try {
        const pin = $("pin-input").value.trim();
        const user = await API.login(pin);
        state.session = user;
        sessionStorage.setItem("kalanjali_session", JSON.stringify(user));
        $("login-screen").style.display = "none";
        $("app-shell").style.display = "flex";
        applyRoleVisibility();
        await refreshData(true);
        startAutoRefresh();
      } catch (err) {
        $("login-error").textContent = err.message;
      }
    });

    // Restore session on reload
    const cachedSession = sessionStorage.getItem("kalanjali_session");
    if (cachedSession) {
      try {
        state.session = JSON.parse(cachedSession);
        $("login-screen").style.display = "none";
        $("app-shell").style.display = "flex";
        applyRoleVisibility();
        refreshData(true);
        startAutoRefresh();
      } catch (e) {}
    }

    // Navigation
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => setView(btn.getAttribute("data-view")));
    });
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

    // Global Search
    $("global-search").addEventListener("input", (e) => {
      state.searchQuery = e.target.value.trim();
      if (!["dashboard", "customers"].includes(state.view)) setView("dashboard");
      else render();
    });

    // Manual Sync
    $("refresh-btn").addEventListener("click", () => refreshData(false));

    // Settings Modal
    $("sync-status-btn").addEventListener("click", () => {
      $("settings-api-url").value = API.getApiUrl();
      $("settings-feedback").textContent = "";
      $("settings-modal").classList.add("open");
    });
    $("close-settings-btn").addEventListener("click", () => $("settings-modal").classList.remove("open"));
    $("close-lightbox-btn").addEventListener("click", () => $("lightbox-modal").classList.remove("open"));

    $("test-connect-btn").addEventListener("click", async () => {
      const url = $("settings-api-url").value.trim();
      $("settings-feedback").textContent = "Testing connection...";
      try {
        const res = await API.testConnection(url);
        $("settings-feedback").style.color = "#1D7A4F";
        $("settings-feedback").textContent = "✓ Connected successfully: " + (res.app || "API Ready");
      } catch (err) {
        $("settings-feedback").style.color = "#B9382C";
        $("settings-feedback").textContent = "✕ Connection failed: " + err.message;
      }
    });

    $("save-settings-btn").addEventListener("click", async () => {
      API.setApiUrl($("settings-api-url").value.trim());
      $("settings-modal").classList.remove("open");
      updateSyncPill();
      await refreshData(false);
    });

    $("reset-demo-btn").addEventListener("click", async () => {
      API.resetDemoData();
      $("settings-modal").classList.remove("open");
      await refreshData(false);
      showToast("Demo data restored");
    });
  }

  function startAutoRefresh() {
    clearInterval(state.refreshTimer);
    if (API.isCloudMode()) {
      state.refreshTimer = setInterval(() => refreshData(true), CFG.AUTO_REFRESH_MS);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
