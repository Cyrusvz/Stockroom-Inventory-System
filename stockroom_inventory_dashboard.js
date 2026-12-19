async function initAuth() {
  const res = await fetch('/api/me');
  if (!res.ok) {
    window.location.href = '/login.html';
    return;
  }
  const user = await res.json();

  // Staff cannot see Settings and Reports
  if (user.role !== 'admin') {
    document.querySelectorAll('[data-page="Settings"], [data-page="Reports"]')
      .forEach(btn => btn.style.display = 'none');
  }
}

const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/login.html';
  });
}

initAuth();

const $ = (id) => document.getElementById(id);
const state = {
  page: "Dashboard",
  items: [],
  locations: [],
  orders: [],
  settings: { businessName: "Stockroom", currency: "USD", defaultReorder: "10", categories: "Packaging,Electronics,Supplies" },
  itemFilter: "all",
  itemQuery: ""
};

const statusOf = (item) => item.qty === 0 ? "out" : item.qty <= item.reorder ? "low" : "in";
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));
const categories = () => state.settings.categories.split(",").map((value) => value.trim()).filter(Boolean);
const money = (value) => new Intl.NumberFormat(undefined, {
  style: "currency", currency: state.settings.currency || "USD"
}).format(Number(value) || 0);
const dateTime = (value) => value ? new Date(`${value.replace(" ", "T")}Z`).toLocaleString() : "—";

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  if (response.status === 401) {
    window.location.href = "/login.html";
    throw new Error("Not logged in");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: "Request failed." }));
    throw new Error(body.error || "Request failed.");
  }
  return response.status === 204 ? null : response.json();
}

function toast(message) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timeout);
  toast.timeout = setTimeout(() => element.classList.remove("show"), 2800);
}

function itemLocations(item) {
  return item.locationBalances || [];
}

function locationsLabel(item) {
  const balances = item ? itemLocations(item).filter((balance) => balance.quantity > 0) : [];
  if (!balances.length) return escapeHtml(item.location || "Unassigned");
  return balances.map((balance) =>
    `${escapeHtml(balance.location)} <span class="sku">(${Number(balance.quantity).toLocaleString()})</span>`
  ).join("<br>");
}

async function refreshData() {
  const results = await Promise.allSettled([
    apiRequest("/api/items"),
    apiRequest("/api/locations"),
    apiRequest("/api/orders"),
    apiRequest("/api/settings")
  ]);
  const messages = ["items", "locations", "orders", "settings"];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") state[messages[index]] = result.value;
    else console.error(`Unable to load ${messages[index]}:`, result.reason);
  });
  if (results.some((result) => result.status === "rejected")) toast("Some workspace data could not be refreshed.");
  renderPage();
}

function setPage(page) {
  state.page = page;
  document.querySelectorAll(".nav button").forEach((button) => {
    button.classList.toggle("active", button.dataset.page === page);
  });
  renderPage();
}

function renderPage() {
  const titles = {
    Dashboard: ["Inventory overview", "Stock levels and recent activity"],
    Items: ["Items", "Manage products, stock levels, and reorder points"],
    Orders: ["Orders & stock movements", "Receive, issue, or transfer inventory with a complete transaction history"],
    Locations: ["Locations", "Manage storage locations and view stock assigned to each"],
    Reports: ["Reports", "Inventory valuation, stock health, and movement summaries"],
    Settings: ["Settings", "Configure your business defaults and item categories"]
  };
  const [title, subtitle] = titles[state.page] || titles.Dashboard;
  $("pageTitle").textContent = title;
  $("pageSubtitle").textContent = subtitle;
  document.querySelector(".brand-name").textContent = state.settings.businessName || "Stockroom";
  document.title = `${state.settings.businessName || "Stockroom"} — ${title}`;
  renderActions();
  const renderers = {
    Dashboard: renderDashboard,
    Items: renderItems,
    Orders: renderOrders,
    Locations: renderLocations,
    Reports: renderReports,
    Settings: renderSettings
  };
  $("mainContent").innerHTML = renderers[state.page]();
}

function renderActions() {
  const actions = {
    Dashboard: `<button class="btn" data-action="export-items">Export inventory</button><button class="btn btn-primary" data-action="add-item">＋ Add item</button>`,
    Items: `<input class="search" id="itemSearch" type="search" value="${escapeHtml(state.itemQuery)}" placeholder="Search name, SKU, category" aria-label="Search inventory"><button class="btn" data-action="export-items">Export CSV</button><button class="btn btn-primary" data-action="add-item">＋ Add item</button>`,
    Orders: `<button class="btn btn-primary" data-action="new-order">＋ New stock movement</button>`,
    Locations: `<button class="btn btn-primary" data-action="add-location">＋ Add location</button>`,
    Reports: `<button class="btn" data-action="export-report">Export report</button>`,
    Settings: ""
  };
  $("pageActions").innerHTML = actions[state.page] || "";
}

function metric(label, value, note = "") {
  return `<div class="metric"><div class="metric-label">${escapeHtml(label)}</div><div class="metric-value">${value}</div>${note ? `<div class="metric-note">${note}</div>` : ""}</div>`;
}

function renderDashboard() {
  const low = state.items.filter((item) => statusOf(item) === "low");
  const out = state.items.filter((item) => statusOf(item) === "out");
  const units = state.items.reduce((sum, item) => sum + item.qty, 0);
  const stockValue = state.items.reduce((sum, item) => sum + item.qty * item.unit_cost, 0);
  const movements = state.orders.slice(0, 5);
  return `
    <section class="metrics">
      ${metric("Total SKUs", state.items.length.toLocaleString())}
      ${metric("Units on hand", units.toLocaleString())}
      ${metric("Low stock", `<span class="amber">${low.length}</span>`, "At or below reorder point")}
      ${metric("Out of stock", `<span class="red">${out.length}</span>`)}
      ${metric("Stock value", money(stockValue))}
    </section>
    <section class="dashboard-grid">
      <div class="panel">
        <div class="panel-head"><div><div class="panel-title">Needs attention</div><div class="panel-description">Items at or below their reorder point</div></div><button class="link-btn" data-action="go-items">View all items →</button></div>
        ${renderItemTable([...out, ...low].slice(0, 7), false)}
      </div>
      <div class="panel activity">
        <div class="panel-head"><div><div class="panel-title">Recent stock movements</div><div class="panel-description">Latest completed transactions</div></div></div>
        ${movements.length ? `<div class="activity-list">${movements.map((order) => `
          <div class="activity-item"><span class="movement-icon ${escapeHtml(order.type)}">${order.type === "receive" ? "↓" : order.type === "issue" ? "↑" : "↔"}</span><div><div class="activity-main">${escapeHtml(typeLabel(order.type))} ${Number(order.quantity).toLocaleString()} × ${escapeHtml(order.item_name)}</div><div class="activity-meta">${escapeHtml(order.order_number)} · ${dateTime(order.created_at)}</div></div></div>
        `).join("")}</div><button class="btn full-width" data-action="go-orders">View all movements</button>` : `<div class="empty">No stock movements yet.</div>`}
      </div>
    </section>`;
}

function renderItems() {
  const query = state.itemQuery.toLowerCase();
  const filtered = state.items.filter((item) => {
    const matchesText = [item.name, item.sku, item.category, item.location, item.locationsSummary].some((value) => String(value).toLowerCase().includes(query));
    return matchesText && (state.itemFilter === "all" || statusOf(item) === state.itemFilter);
  });
  const tabs = [["all", "All"], ["low", "Low stock"], ["out", "Out of stock"]];
  return `<div class="panel">
    <div class="panel-head"><div><div class="panel-title">Inventory catalog</div><div class="panel-description">${filtered.length} of ${state.items.length} items</div></div>
      <div class="filters">${tabs.map(([key, label]) => `<button class="filter ${state.itemFilter === key ? "active" : ""}" data-filter="${key}">${label}</button>`).join("")}</div>
    </div>
    ${renderItemTable(filtered, true)}
  </div>`;
}

function renderItemTable(items, showActions) {
  return `<div class="table-wrap"><table>
    <thead><tr><th>Item / SKU</th><th>Category</th><th>Location & stock</th><th>On hand</th><th>Reorder at</th><th>Unit cost</th><th>Status</th>${showActions ? "<th>Actions</th>" : ""}</tr></thead>
    <tbody>${items.length ? items.map((item) => {
      const status = statusOf(item);
      const label = status === "in" ? "In stock" : status === "low" ? "Low stock" : "Out";
      return `<tr>
        <td><div class="item-name">${escapeHtml(item.name)}</div><div class="sku">${escapeHtml(item.sku)}</div></td>
        <td>${escapeHtml(item.category)}</td>
        <td>${locationsLabel(item)}</td>
        <td><div class="qty">${item.qty.toLocaleString()}</div><div class="bar ${status === "low" ? "low" : status === "out" ? "empty-bar" : ""}"><span style="width:${Math.min(100, item.qty / Math.max(item.reorder * 2, 1) * 100)}%"></span></div></td>
        <td>${item.reorder.toLocaleString()}</td><td>${money(item.unit_cost)}</td>
        <td><span class="status ${status}">${label}</span></td>
        ${showActions ? `<td><div class="actions-cell"><button class="action-btn" data-action="edit-item" data-id="${escapeHtml(item.id)}">Edit</button><button class="action-btn delete" data-action="delete-item" data-id="${escapeHtml(item.id)}">Delete</button></div></td>` : ""}
      </tr>`;
    }).join("") : `<tr><td class="empty" colspan="${showActions ? 8 : 7}">No inventory items match this view.</td></tr>`}</tbody>
  </table></div>`;
}

function typeLabel(type) {
  return ({ receive: "Received", issue: "Issued", transfer: "Transferred" })[type] || type;
}

function renderOrders() {
  return `<div class="panel">
    <div class="panel-head"><div><div class="panel-title">Stock movement history</div><div class="panel-description">Every completed receipt, issue, and transfer is recorded here.</div></div></div>
    <div class="table-wrap"><table class="wide-table">
      <thead><tr><th>Reference</th><th>Type</th><th>Item / SKU</th><th>Quantity</th><th>From</th><th>To</th><th>Note / order ref.</th><th>Date</th></tr></thead>
      <tbody>${state.orders.length ? state.orders.map((order) => `<tr>
        <td><strong>${escapeHtml(order.order_number)}</strong></td>
        <td><span class="type-badge ${escapeHtml(order.type)}">${escapeHtml(typeLabel(order.type))}</span></td>
        <td>${escapeHtml(order.item_name)}<div class="sku">${escapeHtml(order.sku)}</div></td>
        <td>${Number(order.quantity).toLocaleString()}</td>
        <td>${escapeHtml(order.source_location || "—")}</td><td>${escapeHtml(order.destination_location || "—")}</td>
        <td>${escapeHtml(order.reference || "—")}</td><td>${dateTime(order.created_at)}</td>
      </tr>`).join("") : `<tr><td class="empty" colspan="8">No stock movements recorded yet. Use “New stock movement” to receive, issue, or transfer stock.</td></tr>`}</tbody>
    </table></div>
  </div>`;
}

function renderLocations() {
  return `<div class="location-grid">${state.locations.map((location) => `
    <article class="panel location-card">
      <div class="location-symbol">⌖</div><div class="location-card-main">
        <div class="location-card-title">${escapeHtml(location.name)}</div><div class="location-card-description">${escapeHtml(location.description || "No description")}</div>
      </div><div class="location-stats"><div><strong>${Number(location.item_count).toLocaleString()}</strong><span>SKUs</span></div><div><strong>${Number(location.units).toLocaleString()}</strong><span>units</span></div></div>
      <div class="location-actions"><button class="action-btn" data-action="edit-location" data-id="${escapeHtml(location.id)}">Edit</button><button class="action-btn delete" data-action="delete-location" data-id="${escapeHtml(location.id)}">Delete</button></div>
    </article>
  `).join("")}${state.locations.length ? "" : `<div class="panel empty">No locations configured. Add your first warehouse, aisle, or storage area.</div>`}</div>`;
}

function renderReports() {
  const skuCount = state.items.length;
  const units = state.items.reduce((sum, item) => sum + item.qty, 0);
  const value = state.items.reduce((sum, item) => sum + item.qty * item.unit_cost, 0);
  const lowItems = state.items.filter((item) => statusOf(item) !== "in");
  const grouped = new Map();
  state.items.forEach((item) => {
    const row = grouped.get(item.category) || { category: item.category, skus: 0, units: 0, value: 0 };
    row.skus += 1;
    row.units += item.qty;
    row.value += item.qty * item.unit_cost;
    grouped.set(item.category, row);
  });
  const categoryRows = [...grouped.values()];
  const maxValue = Math.max(1, ...categoryRows.map((row) => row.value));
  return `<section class="metrics report-metrics">
      ${metric("Total SKUs", skuCount.toLocaleString())}
      ${metric("Units on hand", units.toLocaleString())}
      ${metric("Inventory value", money(value))}
      ${metric("Transactions", state.orders.length.toLocaleString())}
    </section>
    <section class="reports-grid">
      <div class="panel">
        <div class="panel-head"><div><div class="panel-title">Value by category</div><div class="panel-description">Estimated value based on unit cost × on-hand quantity</div></div></div>
        <div class="report-list">${categoryRows.length ? categoryRows.map((row) => `<div class="report-row"><div class="report-row-head"><strong>${escapeHtml(row.category)}</strong><span>${money(row.value)} · ${row.units.toLocaleString()} units · ${row.skus} SKUs</span></div><div class="report-bar"><span style="width:${Math.round(row.value / maxValue * 100)}%"></span></div></div>`).join("") : `<div class="empty">Add inventory to see category reporting.</div>`}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><div><div class="panel-title">Stock by location</div><div class="panel-description">Current assigned quantities</div></div></div>
        <div class="report-list">${state.locations.map((location) => `<div class="report-row compact"><div><strong>${escapeHtml(location.name)}</strong><span>${Number(location.item_count)} SKUs</span></div><strong>${Number(location.units).toLocaleString()} units</strong></div>`).join("") || `<div class="empty">No locations configured.</div>`}</div>
      </div>
    </section>
    <div class="panel report-low">
      <div class="panel-head"><div><div class="panel-title">Reorder and out-of-stock list</div><div class="panel-description">${lowItems.length} items need review</div></div><button class="link-btn" data-action="go-items">Manage items →</button></div>
      ${renderItemTable(lowItems, false)}
    </div>`;
}

function renderSettings() {
  return `<form class="panel settings-form" id="settingsForm">
    <div class="panel-head"><div><div class="panel-title">Workspace settings</div><div class="panel-description">These defaults are stored in the application database.</div></div></div>
    <div class="settings-body">
      <div class="field"><label for="businessName">Business / workspace name</label><input id="businessName" name="businessName" maxlength="80" required value="${escapeHtml(state.settings.businessName)}"></div>
      <div class="settings-columns">
        <div class="field"><label for="currency">Currency</label><select id="currency" name="currency">
          ${[["USD", "US Dollar (USD)"], ["PHP", "Philippine Peso (PHP)"], ["EUR", "Euro (EUR)"], ["GBP", "British Pound (GBP)"], ["CAD", "Canadian Dollar (CAD)"], ["AUD", "Australian Dollar (AUD)"]].map(([value, label]) => `<option value="${value}" ${state.settings.currency === value ? "selected" : ""}>${label}</option>`).join("")}
        </select><small>Used for inventory value reports.</small></div>
        <div class="field"><label for="defaultReorder">Default reorder point</label><input id="defaultReorder" name="defaultReorder" type="number" min="0" step="1" required value="${escapeHtml(state.settings.defaultReorder)}"><small>Suggested when creating new items.</small></div>
      </div>
      <div class="field"><label for="categories">Item categories</label><textarea id="categories" name="categories" rows="4" required>${escapeHtml(categories().join(", "))}</textarea><small>Separate categories with commas. Existing item categories are preserved.</small></div>
      <div class="settings-footer"><button class="btn btn-primary" type="submit">Save settings</button></div>
    </div>
  </form>`;
}

function showModal(content) {
  $("modalContent").innerHTML = content;
  $("modalBackdrop").classList.add("show");
  $("modalBackdrop").setAttribute("aria-hidden", "false");
  const first = $("modalContent").querySelector("input,select,textarea");
  if (first) first.focus();
}

function closeModal() {
  $("modalBackdrop").classList.remove("show");
  $("modalBackdrop").setAttribute("aria-hidden", "true");
  $("modalContent").innerHTML = "";
}

function openItemForm(item = null) {
  const categoryOptions = [...new Set([...categories(), ...(item ? [item.category] : [])])];
  const locationOptions = [...new Set([...state.locations.map((location) => location.name), "Main Warehouse", ...(item ? [item.location] : [])])];
  showModal(`<form id="itemForm">
    <h2>${item ? "Edit inventory item" : "Add inventory item"}</h2>
    <div class="form-grid">
      <div class="field full"><label for="itemName">Item name</label><input id="itemName" required maxlength="120" value="${escapeHtml(item?.name || "")}" placeholder="e.g. Thermal Label Roll"></div>
      <div class="field"><label for="itemSku">SKU</label><input id="itemSku" required maxlength="60" value="${escapeHtml(item?.sku || "")}" placeholder="e.g. LAB-042"></div>
      <div class="field"><label for="itemCategory">Category</label><select id="itemCategory" required>${categoryOptions.map((category) => `<option ${item?.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}</select></div>
      ${item ? `<div class="field full stock-note"><span class="field-label">Stock locations</span><span>${locationsLabel(item)} · Adjust quantities from Orders & stock movements.</span></div>` : `<div class="field"><label for="itemLocation">Initial location</label><select id="itemLocation" required>${locationOptions.map((location) => `<option>${escapeHtml(location)}</option>`).join("")}</select></div>
      <div class="field"><label for="itemQty">Initial quantity</label><input id="itemQty" type="number" min="0" step="1" value="0" required></div>`}
      <div class="field"><label for="itemReorder">Reorder at</label><input id="itemReorder" type="number" min="0" step="1" value="${escapeHtml(item?.reorder ?? state.settings.defaultReorder)}" required></div>
      <div class="field"><label for="itemCost">Unit cost (${escapeHtml(state.settings.currency)})</label><input id="itemCost" type="number" min="0" step="0.01" value="${escapeHtml(item?.unit_cost ?? "0")}" required></div>
    </div>
    <div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Cancel</button><button class="btn btn-primary" type="submit">${item ? "Save changes" : "Add item"}</button></div>
  </form>`);
  $("itemForm").dataset.id = item?.id || "";
}

function openLocationForm(location = null) {
  showModal(`<form id="locationForm">
    <h2>${location ? "Edit location" : "Add location"}</h2>
    <div class="form-grid">
      <div class="field full"><label for="locationName">Location name</label><input id="locationName" required maxlength="80" value="${escapeHtml(location?.name || "")}" placeholder="e.g. Main Warehouse"></div>
      <div class="field full"><label for="locationDescription">Description</label><textarea id="locationDescription" maxlength="240" rows="3" placeholder="Optional details about this storage area">${escapeHtml(location?.description || "")}</textarea></div>
    </div>
    <div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Cancel</button><button class="btn btn-primary" type="submit">${location ? "Save changes" : "Add location"}</button></div>
  </form>`);
  $("locationForm").dataset.id = location?.id || "";
}

function openOrderForm() {
  const itemOptions = state.items.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)} · ${escapeHtml(item.sku)} (${item.qty} on hand)</option>`).join("");
  const locationOptions = state.locations.map((location) => `<option value="${escapeHtml(location.name)}">${escapeHtml(location.name)}</option>`).join("");
  showModal(`<form id="orderForm">
    <h2>New stock movement</h2>
    <div class="form-grid">
      <div class="field full"><label for="orderType">Movement type</label><select id="orderType"><option value="receive">Receive stock</option><option value="issue">Issue / fulfill stock</option><option value="transfer">Transfer between locations</option></select></div>
      <div class="field full"><label for="orderItem">Inventory item</label><select id="orderItem" required>${itemOptions || "<option value=''>Add an item first</option>"}</select></div>
      <div class="field"><label for="orderQuantity">Quantity</label><input id="orderQuantity" type="number" min="1" step="1" required></div>
      <div class="field"><label for="orderReference">Reference (optional)</label><input id="orderReference" maxlength="100" placeholder="PO, sales order, or note"></div>
      <div class="field" id="sourceField"><label for="sourceLocation">From location</label><select id="sourceLocation">${locationOptions}</select></div>
      <div class="field" id="destinationField"><label for="destinationLocation">To location</label><select id="destinationLocation">${locationOptions}</select></div>
      <div class="field full" id="orderHint"></div>
    </div>
    <div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Cancel</button><button class="btn btn-primary" type="submit" ${state.items.length ? "" : "disabled"}>Complete movement</button></div>
  </form>`);
  updateOrderForm();
}

function updateOrderForm() {
  const type = $("orderType").value;
  const item = state.items.find((candidate) => candidate.id === $("orderItem").value) || state.items[0];
  const source = $("sourceLocation");
  const destination = $("destinationLocation");
  const balances = item ? itemLocations(item).filter((balance) => balance.quantity > 0) : [];
  const sourceOptions = balances.map((balance) => `<option value="${escapeHtml(balance.location)}">${escapeHtml(balance.location)} (${balance.quantity} available)</option>`).join("");
  if (type !== "receive") source.innerHTML = sourceOptions || `<option value="">No stock available</option>`;
  source.disabled = type === "receive" || !balances.length;
  $("sourceField").classList.toggle("hidden", type === "receive");
  $("destinationField").classList.toggle("hidden", type === "issue");
  $("orderHint").textContent = type === "issue" && item ? `Total available: ${item.qty.toLocaleString()} units. The selected location must have enough stock.` : "";
  if (type === "receive" && item) {
    const options = [...new Set([item.location, ...state.locations.map((location) => location.name)])];
    destination.innerHTML = options.map((location) => `<option value="${escapeHtml(location)}">${escapeHtml(location)}${location === item.location ? " (item's current location)" : ""}</option>`).join("");
  }
}

function csvDownload(filename, rows) {
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportItems() {
  csvDownload("stockroom-inventory.csv", [
    ["Name", "SKU", "Category", "Locations", "On hand", "Reorder at", "Unit cost", "Stock value", "Status"],
    ...state.items.map((item) => [
      item.name, item.sku, item.category,
      itemLocations(item).map((balance) => `${balance.location}: ${balance.quantity}`).join("; "),
      item.qty, item.reorder, item.unit_cost, item.qty * item.unit_cost, statusOf(item)
    ])
  ]);
}

function exportReport() {
  csvDownload("stockroom-report.csv", [
    ["Name", "SKU", "Category", "Location", "Quantity", "Reorder at", "Unit cost", "Stock value", "Status"],
    ...state.items.map((item) => [
      item.name, item.sku, item.category,
      itemLocations(item).map((balance) => `${balance.location}: ${balance.quantity}`).join("; "),
      item.qty, item.reorder, item.unit_cost, item.qty * item.unit_cost, statusOf(item)
    ])
  ]);
}

async function handleMainAction(event) {
  const button = event.target.closest("[data-action]");
  if (button) {
    const action = button.dataset.action;
    const id = button.dataset.id;
    if (action === "add-item") openItemForm();
    else if (action === "edit-item") openItemForm(state.items.find((item) => item.id === id));
    else if (action === "delete-item") {
      const item = state.items.find((candidate) => candidate.id === id);
      if (item && confirm(`Delete "${item.name}" from the catalog? Its movement history will remain.`)) {
        try {
          await apiRequest(`/api/items/${encodeURIComponent(id)}`, { method: "DELETE" });
          toast("Item deleted.");
          await refreshData();
        } catch (error) { toast(error.message); }
      }
    } else if (action === "add-location") openLocationForm();
    else if (action === "edit-location") openLocationForm(state.locations.find((location) => location.id === id));
    else if (action === "delete-location") {
      const location = state.locations.find((candidate) => candidate.id === id);
      if (location && confirm(`Delete location "${location.name}"?`)) {
        try {
          await apiRequest(`/api/locations/${encodeURIComponent(id)}`, { method: "DELETE" });
          toast("Location deleted.");
          await refreshData();
        } catch (error) { toast(error.message); }
      }
    } else if (action === "new-order") openOrderForm();
    else if (action === "go-items") setPage("Items");
    else if (action === "go-orders") setPage("Orders");
    else if (action === "export-items") exportItems();
    else if (action === "export-report") exportReport();
    else if (action === "close-modal") closeModal();
  }
  const filterButton = event.target.closest("[data-filter]");
  if (filterButton) {
    state.itemFilter = filterButton.dataset.filter;
    renderPage();
  }
}

async function submitItemForm(form) {
  const existing = state.items.find((item) => item.id === form.dataset.id);
  const data = {
    name: $("itemName").value.trim(),
    sku: $("itemSku").value.trim(),
    category: $("itemCategory").value,
    location: existing ? existing.location : $("itemLocation").value,
    qty: existing ? existing.qty : Number($("itemQty").value),
    reorder: Number($("itemReorder").value),
    unitCost: Number($("itemCost").value)
  };
  try {
    if (existing) {
      await apiRequest(`/api/items/${encodeURIComponent(existing.id)}`, { method: "PUT", body: JSON.stringify(data) });
      toast("Item updated.");
    } else {
      await apiRequest("/api/items", { method: "POST", body: JSON.stringify(data) });
      toast("Item added.");
    }
    closeModal();
    await refreshData();
  } catch (error) { toast(error.message); }
}

async function submitLocationForm(form) {
  const id = form.dataset.id;
  const data = { name: $("locationName").value.trim(), description: $("locationDescription").value.trim() };
  try {
    await apiRequest(id ? `/api/locations/${encodeURIComponent(id)}` : "/api/locations", {
      method: id ? "PUT" : "POST", body: JSON.stringify(data)
    });
    closeModal();
    toast(id ? "Location updated." : "Location added.");
    await refreshData();
  } catch (error) { toast(error.message); }
}

async function submitOrderForm() {
  const type = $("orderType").value;
  const item = state.items.find((candidate) => candidate.id === $("orderItem").value);
  const data = {
    type,
    itemId: $("orderItem").value,
    quantity: Number($("orderQuantity").value),
    sourceLocation: type === "receive" ? "" : $("sourceLocation").value,
    destinationLocation: type === "issue" ? "" : $("destinationLocation").value,
    reference: $("orderReference").value.trim()
  };
  try {
    await apiRequest("/api/orders", { method: "POST", body: JSON.stringify(data) });
    closeModal();
    toast(`${typeLabel(type)} ${data.quantity} units${item ? ` of ${item.name}` : ""}.`);
    await refreshData();
  } catch (error) { toast(error.message); }
}

async function submitSettingsForm() {
  const data = {
    businessName: $("businessName").value.trim(),
    currency: $("currency").value,
    defaultReorder: $("defaultReorder").value,
    categories: $("categories").value.split(",").map((category) => category.trim()).filter(Boolean)
  };
  try {
    state.settings = await apiRequest("/api/settings", { method: "PUT", body: JSON.stringify(data) });
    toast("Settings saved.");
    renderPage();
  } catch (error) { toast(error.message); }
}

document.querySelectorAll(".nav button[data-page]").forEach((button) => {
  button.addEventListener("click", () => setPage(button.dataset.page));
});
$("pageActions").addEventListener("click", handleMainAction);
$("mainContent").addEventListener("click", handleMainAction);
$("pageActions").addEventListener("input", (event) => {
  if (event.target.id === "itemSearch") {
    state.itemQuery = event.target.value;
    const position = event.target.selectionStart;
    renderPage();
    $("itemSearch").focus();
    $("itemSearch").setSelectionRange(position, position);
  }
});
$("modalContent").addEventListener("submit", (event) => {
  event.preventDefault();
  if (event.target.id === "itemForm") submitItemForm(event.target);
  else if (event.target.id === "locationForm") submitLocationForm(event.target);
  else if (event.target.id === "orderForm") submitOrderForm();
});
$("modalContent").addEventListener("click", (event) => {
  if (event.target.closest('[data-action="close-modal"]')) closeModal();
});
$("modalContent").addEventListener("change", (event) => {
  if (event.target.id === "orderType" || event.target.id === "orderItem") updateOrderForm();
});
$("modalBackdrop").addEventListener("click", (event) => {
  if (event.target === $("modalBackdrop")) closeModal();
});
$("mainContent").addEventListener("submit", (event) => {
  if (event.target.id === "settingsForm") {
    event.preventDefault();
    submitSettingsForm();
  }
});

refreshData().catch((error) => {
  console.error("Unable to initialize the application:", error);
  $("mainContent").innerHTML = `<div class="panel empty">Unable to load the inventory application. Check the server and refresh the page.</div>`;
  toast("Unable to connect to the application server.");
});
