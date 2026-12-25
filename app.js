(() => {
  "use strict";

  const RATE_PER_HOUR = 50;
  const LATE_RATE_PER_HOUR = 80;
  const STORAGE_KEY = "pandee-campus-bike-v1";
  const defaultData = {
    stations: [
      { id: "ST01", name: "ประตูมหาวิทยาลัย", location: "ทางเข้าหลัก · ประตู 1" },
      { id: "ST02", name: "อาคารเรียนรวม", location: "ลานด้านหน้าอาคารเรียนรวม" },
      { id: "ST03", name: "หอสมุดกลาง", location: "ด้านข้างหอสมุดกลาง" }
    ],
    customers: [
      { id: "CUS001", name: "กานต์พิชชา สุขใจ", phone: "081-234-5678", email: "kanpitcha@university.ac.th", joinedAt: "2025-02-10" },
      { id: "CUS002", name: "ณัฐวุฒิ ใจดี", phone: "089-345-6789", email: "nattawut@university.ac.th", joinedAt: "2025-02-12" },
      { id: "CUS003", name: "พิมพ์ชนก แสงทอง", phone: "086-456-7890", email: "pimchanok@university.ac.th", joinedAt: "2025-02-15" },
      { id: "CUS004", name: "ธนกฤต วัฒนชัย", phone: "092-567-8901", email: "thanakrit@university.ac.th", joinedAt: "2025-02-18" }
    ],
    bikes: [
      { id: "BK-001", model: "City Bike", type: "จักรยานทั่วไป", status: "available", stationId: "ST01" },
      { id: "BK-002", model: "City Bike", type: "จักรยานทั่วไป", status: "rented", stationId: "ST02" },
      { id: "BK-003", model: "Mountain X2", type: "จักรยานเสือภูเขา", status: "available", stationId: "ST02" },
      { id: "BK-004", model: "City Bike", type: "จักรยานทั่วไป", status: "available", stationId: "ST03" },
      { id: "BK-005", model: "Urban Lite", type: "จักรยานซิตี้", status: "maintenance", stationId: "ST01" },
      { id: "BK-006", model: "Mountain X2", type: "จักรยานเสือภูเขา", status: "available", stationId: "ST03" },
      { id: "BK-007", model: "City Bike", type: "จักรยานทั่วไป", status: "available", stationId: "ST01" },
      { id: "BK-008", model: "Urban Lite", type: "จักรยานซิตี้", status: "available", stationId: "ST02" }
    ],
    rentals: [
      { id: "RNT-0001", customerId: "CUS002", bikeId: "BK-002", pickupStationId: "ST02", startedAt: new Date(Date.now() - 30 * 60000).toISOString(), dueAt: new Date(Date.now() + 90 * 60000).toISOString(), status: "active" }
    ],
    payments: [],
    counters: { bike: 9, customer: 5, rental: 2, station: 4 }
  };

  function loadData() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return structuredCopy(defaultData);
      const parsed = JSON.parse(saved);
      if (!parsed || !Array.isArray(parsed.bikes) || !Array.isArray(parsed.rentals) || !Array.isArray(parsed.customers) || !Array.isArray(parsed.stations)) {
        throw new Error("รูปแบบข้อมูลที่บันทึกไม่ถูกต้อง");
      }
      return parsed;
    } catch (error) {
      console.error("โหลดข้อมูลในเบราว์เซอร์ไม่สำเร็จ", error);
      return structuredCopy(defaultData);
    }
  }
  function structuredCopy(value) { return JSON.parse(JSON.stringify(value)); }

  let db = loadData();
  let hasLocalState = false;
  try { hasLocalState = localStorage.getItem(STORAGE_KEY) !== null; } catch (error) { console.error("ตรวจสอบข้อมูลในเบราว์เซอร์ไม่สำเร็จ", error); }
  let csrfToken = "";
  let serverReady = false;
  let serverVersion = 0;
  let serverSaveQueue = Promise.resolve();
  let currentPage = "dashboard";
  const pages = { dashboard: "ภาพรวม", rentals: "รายการเช่า", bikes: "จักรยาน", customers: "ลูกค้า", stations: "สถานี" };
  const databaseActions = new Set([
    "new-rental", "return-rental", "new-bike", "edit-bike", "delete-bike",
    "new-customer", "edit-customer", "delete-customer", "new-station",
    "edit-station", "delete-station"
  ]);
  const byId = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const money = (amount) => `฿${Number(amount || 0).toLocaleString("th-TH")}`;
  const dateTime = (value) => value ? new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "—";
  const dateOnly = (value) => value ? new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit" }).format(new Date(`${value}T00:00:00`)) : "—";
  const stationName = (id) => db.stations.find((station) => station.id === id)?.name || "ไม่ระบุสถานี";
  const customer = (id) => db.customers.find((person) => person.id === id);
  const bike = (id) => db.bikes.find((item) => item.id === id);
  const initials = (name) => String(name || "?").trim().slice(0, 1);
  const statusLabel = (status) => ({ available: "พร้อมให้เช่า", rented: "กำลังเช่า", maintenance: "ซ่อมบำรุง", active: "กำลังเช่า", returned: "คืนแล้ว", paid: "ชำระแล้ว" })[status] || status;
  const statusClass = (status) => `status-${status}`;
  function persist() {
    if (!serverReady) {
      toast("ฐานข้อมูลยังไม่พร้อม การเปลี่ยนแปลงยังไม่ถูกบันทึก กรุณารอสักครู่แล้วลองใหม่", true);
      return Promise.resolve(false);
    }
    const snapshot = structuredCopy(db);
    serverSaveQueue = serverSaveQueue.then(async () => {
      const response = await fetch("api.php?action=state", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ state: snapshot, expectedVersion: serverVersion })
      });
      const result = await response.json();
      if (response.status === 401) {
        window.location.replace("index.php");
        throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
      }
      if (response.status === 409) {
        const latestResponse = await fetch("api.php?action=state", { credentials: "same-origin" });
        const latest = await latestResponse.json();
        if (latestResponse.ok) {
          db = latest.state;
          serverVersion = Number(latest.version);
          render();
        }
        throw new Error(`${result.error || "ข้อมูลเปลี่ยนจากอีกหน้าต่าง"} โหลดข้อมูลล่าสุดแล้ว กรุณาทำรายการอีกครั้ง`);
      }
      if (!response.ok) throw new Error(result.error || "บันทึกข้อมูลส่วนกลางไม่สำเร็จ");
      serverVersion = Number(result.version);
      return true;
    }).catch((error) => {
      console.error("บันทึกข้อมูลไปยังเซิร์ฟเวอร์ไม่สำเร็จ", error);
      toast(error.message || "บันทึกข้อมูลส่วนกลางไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อ", true);
      return false;
    });
    return serverSaveQueue;
  }
  function persistAndNotify(message) {
    persist().then((saved) => { if (saved) toast(message); });
  }
  function mergeUnmigratedState(remote) {
    const linkedIds = new Set(remote.linkedCustomerIds || []);
    for (const linkedId of linkedIds) {
      const remoteCustomer = remote.state.customers.find((person) => person.id === linkedId);
      if (!remoteCustomer) continue;
      const index = db.customers.findIndex((person) => person.id === linkedId);
      if (index < 0) db.customers.push(remoteCustomer);
      else db.customers[index] = remoteCustomer;
    }
    for (const rental of remote.state.rentals) {
      if (!db.rentals.some((item) => item.id === rental.id)) db.rentals.push(rental);
      if (rental.status === "active") {
        const rentedBike = db.bikes.find((item) => item.id === rental.bikeId);
        if (rentedBike) Object.assign(rentedBike, { status: "rented", stationId: rental.pickupStationId });
      }
    }
    for (const payment of remote.state.payments) {
      if (!db.payments.some((item) => item.id === payment.id)) db.payments.push(payment);
    }
    const nextNumber = (rows, key) => rows.reduce((max, row) => {
      const match = String(row[key] || "").match(/(\d+)$/);
      return Math.max(max, match ? Number(match[1]) + 1 : 1);
    }, 1);
    db.counters.customer = Math.max(db.counters.customer || 1, nextNumber(db.customers, "id"));
    db.counters.rental = Math.max(db.counters.rental || 1, nextNumber(db.rentals, "id"));
    db.counters.bike = Math.max(db.counters.bike || 1, nextNumber(db.bikes, "id"));
    db.counters.station = Math.max(db.counters.station || 1, nextNumber(db.stations, "id"));
  }
  async function syncServerState() {
    try {
      const csrfResponse = await fetch("api.php?action=csrf", { credentials: "same-origin" });
      const csrf = await csrfResponse.json();
      if (!csrfResponse.ok) throw new Error(csrf.error || "ไม่สามารถเริ่มเซสชันได้");
      csrfToken = csrf.csrfToken;
      const response = await fetch("api.php?action=state", { credentials: "same-origin" });
      const remote = await response.json();
      if (response.status === 401) {
        window.location.replace("index.php");
        return;
      }
      if (!response.ok) throw new Error(remote.error || "โหลดข้อมูลส่วนกลางไม่สำเร็จ");
      serverVersion = Number(remote.version);
      if (Number(remote.version) === 0 && hasLocalState) {
        mergeUnmigratedState(remote);
        const saveResponse = await fetch("api.php?action=state", {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
          body: JSON.stringify({ state: db, expectedVersion: serverVersion })
        });
        const saveResult = await saveResponse.json();
        if (!saveResponse.ok) throw new Error(saveResult.error || "ย้ายข้อมูลเดิมไปฐานข้อมูลไม่สำเร็จ");
        serverVersion = Number(saveResult.version);
      } else {
        db = remote.state;
      }
      serverReady = true;
      try { localStorage.removeItem(STORAGE_KEY); hasLocalState = false; }
      catch (error) { console.error("ลบสำเนาข้อมูลเดิมในเบราว์เซอร์ไม่สำเร็จ", error); }
      render();
    } catch (error) {
      console.error("เชื่อมต่อฐานข้อมูลส่วนกลางไม่สำเร็จ", error);
      toast("เชื่อมต่อฐานข้อมูลไม่ได้ กรุณาตรวจสอบ PHP, MySQL และการตั้งค่าเซิร์ฟเวอร์", true);
    }
  }
  async function logoutAdmin(destination = "index.php") {
    try {
      await serverSaveQueue;
      const response = await fetch("api.php?action=logout", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: "{}"
      });
      if (!response.ok) throw new Error("ออกจากระบบไม่สำเร็จ กรุณาลองใหม่");
      window.location.assign(destination);
    } catch (error) { toast(error.message, true); }
  }
  function toast(message, error = false) {
    const element = document.createElement("div");
    element.className = `toast${error ? " error" : ""}`;
    element.textContent = message;
    byId("toast-region").append(element);
    window.setTimeout(() => element.remove(), 3400);
  }
  function activeRentals() { return db.rentals.filter((rental) => rental.status === "active"); }
  function rentalDurationHours(start, end) { return Math.max(1, Math.ceil((new Date(end) - new Date(start)) / 3600000)); }
  function render() {
    byId("today-label").textContent = new Intl.DateTimeFormat("th-TH", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date());
    byId("active-rental-count").textContent = activeRentals().length;
    renderDashboard();
    renderRentals();
    renderBikes();
    renderCustomers();
    renderStations();
  }
  function pageHeading(eyebrow, title, subtitle, action = "") {
    return `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="subtitle">${subtitle}</p></div>${action}</div>`;
  }
  function renderDashboard() {
    const available = db.bikes.filter((item) => item.status === "available").length;
    const rented = db.bikes.filter((item) => item.status === "rented").length;
    const maintenance = db.bikes.filter((item) => item.status === "maintenance").length;
    const recent = [...db.rentals].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt)).slice(0, 5);
    const paidTotal = db.payments.reduce((total, payment) => total + payment.amount, 0);
    const paidThisMonth = db.payments.filter((payment) => {
      const date = new Date(payment.paidAt);
      const now = new Date();
      return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    }).reduce((total, payment) => total + payment.amount, 0);
    const chartDays = [];
    for (let offset = 6; offset >= 0; offset--) {
      const date = new Date(); date.setDate(date.getDate() - offset);
      const count = db.rentals.filter((rental) => { const start = new Date(rental.startedAt); return start.toDateString() === date.toDateString(); }).length;
      chartDays.push({ label: new Intl.DateTimeFormat("th-TH", { weekday: "short" }).format(date), count });
    }
    const max = Math.max(3, ...chartDays.map((day) => day.count));
    const chart = chartDays.map((day) => `<div class="chart-column"><div class="chart-bar-track"><div class="chart-bar" style="height:${Math.max(6, day.count / max * 90)}%"></div></div><span class="chart-label">${escapeHtml(day.label)}</span></div>`).join("");
    const recentRows = recent.length ? recent.map((rental) => {
      const person = customer(rental.customerId);
      return `<tr><td><div class="person-cell"><span class="mini-avatar">${escapeHtml(initials(person?.name))}</span><span><strong>${escapeHtml(person?.name || "ไม่พบข้อมูล")}</strong><small>${escapeHtml(rental.id)}</small></span></div></td><td><span class="bike-code">${escapeHtml(rental.bikeId)}</span></td><td>${escapeHtml(dateTime(rental.startedAt))}</td><td><span class="status-pill ${statusClass(rental.status)}">${statusLabel(rental.status)}</span></td></tr>`;
    }).join("") : `<tr><td colspan="4" class="table-empty">ยังไม่มีรายการเช่า ลองสร้างรายการเช่าใหม่ได้เลย</td></tr>`;
    byId("page-dashboard").innerHTML = `
      ${pageHeading("CAMPUS MOBILITY", "สวัสดี, ผู้ดูแลระบบ 👋", "ภาพรวมการให้บริการจักรยานภายในมหาวิทยาลัย", `<button class="button button-primary" data-action="new-rental"><span>＋</span> สร้างรายการเช่า</button>`)}
      <div class="stats-grid">
        <article class="stat-card"><div class="stat-top">จักรยานพร้อมให้เช่า <span class="stat-icon">⌁</span></div><div class="stat-value">${available}</div><div class="stat-foot">จากจักรยานทั้งหมด ${db.bikes.length} คัน</div></article>
        <article class="stat-card"><div class="stat-top">กำลังถูกเช่า <span class="stat-icon amber">↗</span></div><div class="stat-value">${rented}</div><div class="stat-foot">${rented ? "มีรายการที่รอรับคืน" : "ไม่มีรายการเช่าค้างอยู่"}</div></article>
        <article class="stat-card"><div class="stat-top">ลูกค้าทั้งหมด <span class="stat-icon blue">♙</span></div><div class="stat-value">${db.customers.length}</div><div class="stat-foot">สมาชิกในระบบ</div></article>
        <article class="stat-card"><div class="stat-top">รายรับสะสม <span class="stat-icon">฿</span></div><div class="stat-value">${money(paidTotal)}</div><div class="stat-foot">เดือนนี้ <strong>${money(paidThisMonth)}</strong></div></article>
      </div>
      <div class="dashboard-grid">
        <section class="panel"><div class="panel-head"><div><h2>รายการเช่าล่าสุด</h2><p>ติดตามการเช่าและสถานะจักรยาน</p></div><button class="text-button" data-page="rentals">ดูทั้งหมด →</button></div><div class="table-wrap"><table><thead><tr><th>ลูกค้า</th><th>จักรยาน</th><th>เวลาเริ่ม</th><th>สถานะ</th></tr></thead><tbody>${recentRows}</tbody></table></div></section>
        <section class="panel activity-panel"><div class="panel-head"><div><h2>กิจกรรมการเช่า</h2><p>จำนวนรายการใน 7 วันที่ผ่านมา</p></div><span class="stat-icon">⌁</span></div><div class="chart-summary"><span class="chart-total">${db.rentals.length}<small> รายการทั้งหมด</small></span><span class="chart-note">7 วันล่าสุด</span></div><div class="chart">${chart}</div><div class="legend"><i></i> รายการเช่า</div></section>
      </div>
      <section class="panel fleet-panel"><div class="panel-head"><div><h2>สถานะจักรยานในระบบ</h2><p>ภาพรวมการจัดสรรจักรยานทั้งหมด</p></div><button class="text-button" data-page="bikes">จัดการจักรยาน →</button></div><div class="fleet-status"><div class="fleet-bar"><span style="background:#4b9d6c;width:${db.bikes.length ? available / db.bikes.length * 100 : 0}%"></span><span style="background:#e8ac4b;width:${db.bikes.length ? rented / db.bikes.length * 100 : 0}%"></span><span style="background:#db766c;width:${db.bikes.length ? maintenance / db.bikes.length * 100 : 0}%"></span></div></div><div class="fleet-legend"><span><i class="g"></i>พร้อมให้เช่า ${available} คัน</span><span><i class="y"></i>กำลังเช่า ${rented} คัน</span><span><i class="r"></i>ซ่อมบำรุง ${maintenance} คัน</span></div></section>`;
  }
  function renderRentals() {
    const filter = byId("rental-filter")?.value || "all";
    const query = (byId("rental-search")?.value || "").trim().toLowerCase();
    const rows = [...db.rentals].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt)).filter((rental) => {
      const person = customer(rental.customerId);
      return (filter === "all" || rental.status === filter) && (!query || `${rental.id} ${rental.bikeId} ${person?.name || ""} ${person?.phone || ""}`.toLowerCase().includes(query));
    }).map((rental) => {
      const person = customer(rental.customerId);
      const payment = db.payments.find((item) => item.rentalId === rental.id);
      return `<tr><td><span class="bike-code">${escapeHtml(rental.id)}</span></td><td><div class="person-cell"><span class="mini-avatar">${escapeHtml(initials(person?.name))}</span><span><strong>${escapeHtml(person?.name || "ไม่พบข้อมูล")}</strong><small>${escapeHtml(person?.phone || "")}</small></span></div></td><td><span class="bike-code">${escapeHtml(rental.bikeId)}</span></td><td>${escapeHtml(stationName(rental.pickupStationId))}</td><td>${escapeHtml(dateTime(rental.startedAt))}</td><td>${rental.status === "active" ? "—" : escapeHtml(dateTime(rental.returnedAt))}</td><td><span class="status-pill ${statusClass(rental.status)}">${statusLabel(rental.status)}</span></td><td>${payment ? money(payment.amount) : "—"}</td><td>${rental.status === "active" ? `<button class="action-button" data-action="return-rental" data-id="${escapeHtml(rental.id)}">รับคืน / ชำระ</button>` : `<button class="action-button" data-action="rental-detail" data-id="${escapeHtml(rental.id)}">รายละเอียด</button>`}</td></tr>`;
    }).join("");
    const page = byId("page-rentals");
    const existingFilter = page.querySelector("#rental-filter")?.value || "all";
    const existingQuery = page.querySelector("#rental-search")?.value || "";
    page.innerHTML = `${pageHeading("RENTAL MANAGEMENT", "รายการเช่า", "จัดการการเช่า รับคืนจักรยาน และบันทึกการชำระเงิน", `<button class="button button-primary" data-action="new-rental"><span>＋</span> สร้างรายการเช่า</button>`)}
      <div class="toolbar"><div class="search-box"><span>⌕</span><input id="rental-search" class="field" placeholder="ค้นหาชื่อลูกค้า รหัสเช่า หรือจักรยาน" value="${escapeHtml(existingQuery)}"></div><select id="rental-filter" class="select-field"><option value="all">ทุกสถานะ</option><option value="active">กำลังเช่า</option><option value="returned">คืนแล้ว</option></select></div>
      <section class="panel data-panel"><div class="table-wrap"><table><thead><tr><th>รหัสเช่า</th><th>ลูกค้า</th><th>จักรยาน</th><th>สถานีรับ</th><th>เวลาเริ่ม</th><th>เวลาคืน</th><th>สถานะ</th><th>ยอดชำระ</th><th>จัดการ</th></tr></thead><tbody>${rows || `<tr><td colspan="9" class="table-empty">ไม่พบรายการเช่าที่ตรงกับการค้นหา</td></tr>`}</tbody></table></div></section><div class="page-footer"><span>แสดง ${rows ? [...db.rentals].filter((rental) => (filter === "all" || rental.status === filter) && (!query || `${rental.id} ${rental.bikeId} ${customer(rental.customerId)?.name || ""} ${customer(rental.customerId)?.phone || ""}`.toLowerCase().includes(query))).length : 0} จาก ${db.rentals.length} รายการ</span><span>ค่าเช่า ${money(RATE_PER_HOUR)}/ชั่วโมง · ค่าปรับล่าช้า ${money(LATE_RATE_PER_HOUR)}/ชั่วโมง</span></div>`;
    page.querySelector("#rental-filter").value = existingFilter;
    page.querySelector("#rental-search").addEventListener("input", () => renderRentals());
    page.querySelector("#rental-filter").addEventListener("change", () => renderRentals());
  }
  function renderBikes() {
    const page = byId("page-bikes");
    const status = page.querySelector("#bike-filter")?.value || "all";
    const query = (page.querySelector("#bike-search")?.value || "").trim().toLowerCase();
    const rows = db.bikes.filter((item) => (status === "all" || item.status === status) && (!query || `${item.id} ${item.model} ${item.type} ${stationName(item.stationId)}`.toLowerCase().includes(query))).map((item) => `<tr><td><span class="bike-code">${escapeHtml(item.id)}</span></td><td>${escapeHtml(item.model)}</td><td>${escapeHtml(item.type)}</td><td>${escapeHtml(stationName(item.stationId))}</td><td><span class="status-pill ${statusClass(item.status)}">${statusLabel(item.status)}</span></td><td><div class="row-actions"><button class="action-button" data-action="edit-bike" data-id="${escapeHtml(item.id)}">แก้ไข</button><button class="action-button danger" data-action="delete-bike" data-id="${escapeHtml(item.id)}">ลบ</button></div></td></tr>`).join("");
    const existingFilter = page.querySelector("#bike-filter")?.value || "all";
    const existingQuery = page.querySelector("#bike-search")?.value || "";
    page.innerHTML = `${pageHeading("FLEET MANAGEMENT", "จักรยาน", "จัดการข้อมูลจักรยาน สถานะ และตำแหน่งประจำสถานี", `<button class="button button-primary" data-action="new-bike"><span>＋</span> เพิ่มจักรยาน</button>`)}
      <div class="toolbar"><div class="search-box"><span>⌕</span><input id="bike-search" class="field" placeholder="ค้นหารหัส รุ่น หรือสถานี" value="${escapeHtml(existingQuery)}"></div><select id="bike-filter" class="select-field"><option value="all">ทุกสถานะ</option><option value="available">พร้อมให้เช่า</option><option value="rented">กำลังเช่า</option><option value="maintenance">ซ่อมบำรุง</option></select></div>
      <section class="panel data-panel"><div class="table-wrap"><table><thead><tr><th>รหัสจักรยาน</th><th>รุ่น</th><th>ประเภท</th><th>สถานีปัจจุบัน</th><th>สถานะ</th><th>จัดการ</th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="table-empty">ไม่พบจักรยานที่ตรงกับการค้นหา</td></tr>`}</tbody></table></div></section><div class="page-footer"><span>จักรยานทั้งหมด ${db.bikes.length} คัน</span><span>${db.bikes.filter((item) => item.status === "available").length} คันพร้อมให้บริการ</span></div>`;
    page.querySelector("#bike-filter").value = existingFilter;
    page.querySelector("#bike-search").addEventListener("input", renderBikes);
    page.querySelector("#bike-filter").addEventListener("change", renderBikes);
  }
  function renderCustomers() {
    const page = byId("page-customers");
    const query = (page.querySelector("#customer-search")?.value || "").trim().toLowerCase();
    const existingQuery = page.querySelector("#customer-search")?.value || "";
    const rows = db.customers.filter((person) => `${person.id} ${person.name} ${person.phone} ${person.email}`.toLowerCase().includes(query)).map((person) => {
      const rentals = db.rentals.filter((rental) => rental.customerId === person.id);
      const active = rentals.some((rental) => rental.status === "active");
      const accountStatus = person.accountStatus || "unregistered";
      const accountLabel = accountStatus === "active" ? "บัญชีใช้งานได้" : accountStatus === "disabled" ? "บัญชีปิดใช้งาน" : "ยังไม่สมัครบัญชี";
      const deleteAction = accountStatus === "active" || accountStatus === "disabled"
        ? `<button class="action-button danger" disabled title="บัญชีที่สมัครแล้วไม่สามารถลบจากรายการสมาชิกได้">บัญชีผูกอยู่</button>`
        : `<button class="action-button danger" data-action="delete-customer" data-id="${escapeHtml(person.id)}">ลบ</button>`;
      return `<tr><td><div class="person-cell"><span class="mini-avatar">${escapeHtml(initials(person.name))}</span><span><strong>${escapeHtml(person.name)}</strong><small>${escapeHtml(person.id)}</small></span></div></td><td>${escapeHtml(person.phone)}</td><td>${escapeHtml(person.email || "—")}</td><td>${escapeHtml(dateOnly(person.joinedAt))}</td><td>${rentals.length}</td><td><span class="status-pill ${active ? "status-active" : "status-available"}">${active ? "กำลังเช่า" : "ไม่มีรายการค้าง"}</span></td><td><span class="account-pill account-${accountStatus}">${accountLabel}</span></td><td><div class="row-actions"><button class="action-button" data-action="customer-history" data-id="${escapeHtml(person.id)}">ประวัติ</button><button class="action-button" data-action="edit-customer" data-id="${escapeHtml(person.id)}">แก้ไข</button>${deleteAction}</div></td></tr>`;
    }).join("");
    page.innerHTML = `${pageHeading("CUSTOMER DIRECTORY", "ลูกค้า", "ข้อมูลสมาชิก ประวัติการใช้บริการ และสถานะบัญชีลูกค้า", `<button class="button button-primary" data-action="new-customer"><span>＋</span> เพิ่มลูกค้า</button>`)}
      <div class="toolbar"><div class="search-box"><span>⌕</span><input id="customer-search" class="field" placeholder="ค้นหาชื่อ รหัส เบอร์โทร หรืออีเมล" value="${escapeHtml(existingQuery)}"></div></div>
      <section class="panel data-panel"><div class="table-wrap"><table class="customers-table"><thead><tr><th>ชื่อลูกค้า</th><th>เบอร์โทรศัพท์</th><th>อีเมล</th><th>วันที่สมัคร</th><th>รายการเช่า</th><th>สถานะเช่า</th><th>บัญชีลูกค้า</th><th>จัดการ</th></tr></thead><tbody>${rows || `<tr><td colspan="8" class="table-empty">ไม่พบลูกค้าที่ตรงกับการค้นหา</td></tr>`}</tbody></table></div></section><div class="page-footer"><span>สมาชิกทั้งหมด ${db.customers.length} คน</span><span>ลูกค้าสมัครบัญชีได้จากหน้าเข้าสู่ระบบ · หนึ่งคนมีรายการเช่าที่กำลังดำเนินการได้ครั้งละ 1 รายการ</span></div>`;
    page.querySelector("#customer-search").addEventListener("input", renderCustomers);
  }
  function renderStations() {
    const page = byId("page-stations");
    const cards = db.stations.map((station) => {
      const bikes = db.bikes.filter((item) => item.stationId === station.id);
      const ready = bikes.filter((item) => item.status === "available").length;
      return `<article class="station-card"><div class="station-top"><span class="station-pin">⌖</span><div class="row-actions"><button class="action-button" data-action="edit-station" data-id="${escapeHtml(station.id)}">แก้ไข</button><button class="action-button danger" data-action="delete-station" data-id="${escapeHtml(station.id)}">ลบ</button></div></div><h3>${escapeHtml(station.name)}</h3><p>${escapeHtml(station.location)}</p><div class="station-metrics"><span>จักรยานประจำสถานี<strong>${bikes.length} คัน</strong></span><span>พร้อมให้เช่า<strong>${ready} คัน</strong></span></div></article>`;
    }).join("");
    page.innerHTML = `${pageHeading("CAMPUS LOCATIONS", "สถานีจักรยาน", "จัดการจุดรับ-คืนจักรยานภายในมหาวิทยาลัย", `<button class="button button-primary" data-action="new-station"><span>＋</span> เพิ่มสถานี</button>`)}<div class="station-grid">${cards || `<div class="panel table-empty">ยังไม่มีสถานีในระบบ</div>`}</div><div class="page-footer"><span>สถานีทั้งหมด ${db.stations.length} แห่ง</span><span>คืนจักรยานได้ทุกสถานี</span></div>`;
  }
  function navigate(page) {
    if (!pages[page]) return;
    currentPage = page;
    document.querySelectorAll(".page-section").forEach((section) => section.classList.toggle("active", section.id === `page-${page}`));
    document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.page === page));
    byId("breadcrumb-current").textContent = pages[page];
    byId("sidebar").classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function selectOptions(items, selected, label, valueKey = "id", nameKey = "name") {
    return `<option value="">${label}</option>${items.map((item) => `<option value="${escapeHtml(item[valueKey])}" ${item[valueKey] === selected ? "selected" : ""}>${escapeHtml(item[nameKey])}</option>`).join("")}`;
  }
  function openModal(title, subtitle, body, onSubmit, submitLabel = "บันทึกข้อมูล") {
    const modal = byId("modal");
    modal.innerHTML = `<div class="modal-header"><div><h2 id="modal-title">${title}</h2><p>${subtitle}</p></div><button class="modal-close" type="button" aria-label="ปิด">×</button></div><form id="modal-form">${body}<div class="modal-actions"><button class="button button-secondary" type="button" data-dismiss>ยกเลิก</button><button class="button button-primary" type="submit">${submitLabel}</button></div></form>`;
    byId("modal-backdrop").classList.add("open");
    byId("modal-backdrop").setAttribute("aria-hidden", "false");
    modal.querySelector(".modal-close").addEventListener("click", closeModal);
    modal.querySelector("[data-dismiss]").addEventListener("click", closeModal);
    modal.querySelector("form").addEventListener("submit", (event) => { event.preventDefault(); onSubmit(new FormData(event.currentTarget)); });
    modal.querySelector("input, select")?.focus();
  }
  function closeModal() { byId("modal-backdrop").classList.remove("open"); byId("modal-backdrop").setAttribute("aria-hidden", "true"); }
  function field(label, name, value = "", options = {}) {
    const required = options.required === false ? "" : "required";
    const hint = options.hint ? `<small class="form-hint">${options.hint}</small>` : "";
    if (options.options) return `<div class="form-field ${options.full ? "full" : ""}"><label for="f-${name}">${label}</label><select class="select-field" id="f-${name}" name="${name}" ${required}>${options.options}</select>${hint}</div>`;
    return `<div class="form-field ${options.full ? "full" : ""}"><label for="f-${name}">${label}</label><input class="field" id="f-${name}" name="${name}" type="${options.type || "text"}" value="${escapeHtml(value)}" ${required} ${options.min !== undefined ? `min="${options.min}"` : ""} ${options.step ? `step="${options.step}"` : ""} ${options.placeholder ? `placeholder="${options.placeholder}"` : ""}>${hint}</div>`;
  }
  function newRental() {
    const availableBikes = db.bikes.filter((item) => item.status === "available");
    const freeCustomers = db.customers.filter((person) => !activeRentals().some((rental) => rental.customerId === person.id));
    if (!availableBikes.length) return toast("ไม่มีจักรยานที่พร้อมให้เช่าในขณะนี้", true);
    if (!freeCustomers.length) return toast("ลูกค้าทุกคนมีรายการเช่าที่กำลังดำเนินการอยู่แล้ว", true);
    const bikeOptions = availableBikes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.id)} · ${escapeHtml(item.model)} (${escapeHtml(stationName(item.stationId))})</option>`).join("");
    const body = `<div class="form-grid">${field("ลูกค้า", "customerId", "", { options: selectOptions(freeCustomers, "", "เลือกลูกค้า", "id", "name") })}${field("จักรยาน", "bikeId", "", { options: `<option value="">เลือกจักรยานที่พร้อมให้เช่า</option>${bikeOptions}` })}${field("สถานีรับจักรยาน", "pickupStationId", "", { options: selectOptions(db.stations, "", "เลือกสถานี") })}${field("ระยะเวลาเช่า (ชั่วโมง)", "hours", "1", { type: "number", min: 1, step: 1, hint: `ค่าเช่า ${money(RATE_PER_HOUR)} ต่อชั่วโมง` })}<div class="form-field full"><div class="summary-box"><div class="summary-line"><span>ค่าเช่าต่อชั่วโมง</span><strong>${money(RATE_PER_HOUR)}</strong></div><div class="summary-line"><span>ค่าปรับคืนล่าช้า</span><strong>${money(LATE_RATE_PER_HOUR)} / ชั่วโมง</strong></div></div></div></div>`;
    openModal("สร้างรายการเช่าใหม่", "ตรวจสอบข้อมูลลูกค้าและจักรยานก่อนเริ่มรายการ", body, (form) => {
      const personId = form.get("customerId"); const bikeId = form.get("bikeId"); const stationId = form.get("pickupStationId"); const hours = Number(form.get("hours"));
      if (!customer(personId) || !bike(bikeId) || !db.stations.some((item) => item.id === stationId)) return toast("กรุณาเลือกข้อมูลลูกค้า จักรยาน และสถานีให้ครบ", true);
      if (bike(bikeId).status !== "available") return toast("จักรยานคันนี้ไม่พร้อมให้เช่าแล้ว กรุณาเลือกคันอื่น", true);
      if (activeRentals().some((rental) => rental.customerId === personId)) return toast("ลูกค้ารายนี้มีรายการเช่าที่ยังไม่คืนอยู่แล้ว", true);
      if (!Number.isInteger(hours) || hours < 1) return toast("ระยะเวลาเช่าต้องเป็นจำนวนเต็มอย่างน้อย 1 ชั่วโมง", true);
      const now = new Date();
      const id = `RNT-${String(db.counters.rental++).padStart(4, "0")}`;
      db.rentals.push({ id, customerId: personId, bikeId, pickupStationId: stationId, startedAt: now.toISOString(), dueAt: new Date(now.getTime() + hours * 3600000).toISOString(), status: "active" });
      bike(bikeId).status = "rented"; bike(bikeId).stationId = stationId;
      closeModal(); render(); persistAndNotify(`เริ่มรายการเช่า ${id} แล้ว`);
    }, "เริ่มรายการเช่า");
  }
  function returnRental(id) {
    const rental = db.rentals.find((item) => item.id === id && item.status === "active");
    if (!rental) return toast("ไม่พบรายการเช่าที่กำลังดำเนินการ", true);
    const now = new Date();
    const returnHours = rentalDurationHours(rental.startedAt, now);
    const lateHours = Math.max(0, Math.ceil((now - new Date(rental.dueAt)) / 3600000));
    const fee = returnHours * RATE_PER_HOUR;
    const lateFee = lateHours * LATE_RATE_PER_HOUR;
    const total = fee + lateFee;
    const body = `<div class="summary-box"><div class="summary-line"><span>ลูกค้า</span><strong>${escapeHtml(customer(rental.customerId)?.name || "ไม่พบข้อมูล")}</strong></div><div class="summary-line"><span>จักรยาน</span><strong>${escapeHtml(rental.bikeId)}</strong></div><div class="summary-line"><span>เวลาเริ่มเช่า</span><strong>${escapeHtml(dateTime(rental.startedAt))}</strong></div><div class="summary-line"><span>กำหนดคืน</span><strong>${escapeHtml(dateTime(rental.dueAt))}</strong></div><div class="summary-line"><span>ค่าเช่า (${returnHours} ชม. × ${money(RATE_PER_HOUR)})</span><strong>${money(fee)}</strong></div><div class="summary-line"><span>ค่าปรับล่าช้า (${lateHours} ชม. × ${money(LATE_RATE_PER_HOUR)})</span><strong>${money(lateFee)}</strong></div><div class="summary-line"><span>ยอดชำระรวม</span><strong>${money(total)}</strong></div></div><div class="form-grid" style="margin-top:13px">${field("สถานีคืนจักรยาน", "returnStationId", "", { options: selectOptions(db.stations, "", "เลือกสถานีที่รับคืน") })}${field("วิธีชำระเงิน", "method", "", { options: `<option value="">เลือกวิธีชำระ</option><option value="เงินสด">เงินสด</option><option value="โอนเงิน">โอนเงิน</option><option value="บัตร">บัตร</option>` })}</div>`;
    openModal("รับคืนจักรยานและชำระเงิน", "ตรวจสอบยอดค่าเช่าที่ระบบคำนวณให้ก่อนยืนยัน", body, (form) => {
      const stationId = form.get("returnStationId"); const method = form.get("method");
      if (!db.stations.some((item) => item.id === stationId) || !method) return toast("กรุณาเลือกสถานีคืนและวิธีชำระเงิน", true);
      if (db.payments.some((payment) => payment.rentalId === id)) return toast("รายการนี้มีการชำระเงินแล้ว", true);
      const confirmedAt = new Date();
      const confirmedRentalFee = rentalDurationHours(rental.startedAt, confirmedAt) * RATE_PER_HOUR;
      const confirmedLateFee = Math.max(0, Math.ceil((confirmedAt - new Date(rental.dueAt)) / 3600000)) * LATE_RATE_PER_HOUR;
      if (confirmedRentalFee + confirmedLateFee !== total) {
        toast("ยอดชำระเปลี่ยนแปลง กรุณาตรวจสอบยอดล่าสุดและยืนยันอีกครั้ง");
        return returnRental(id);
      }
      rental.returnedAt = confirmedAt.toISOString(); rental.returnStationId = stationId; rental.status = "returned";
      const returnedBike = bike(rental.bikeId);
      if (returnedBike) { returnedBike.status = "available"; returnedBike.stationId = stationId; }
      db.payments.push({ id: `PAY-${String(db.payments.length + 1).padStart(4, "0")}`, rentalId: rental.id, amount: total, rentalFee: fee, lateFee, method, paidAt: new Date().toISOString() });
      closeModal(); render(); persistAndNotify(`รับคืนจักรยานและบันทึกชำระ ${money(total)} เรียบร้อย`);
    }, `ยืนยันรับคืน · ${money(total)}`);
  }
  function editBike(id = "") {
    const item = id ? bike(id) : null;
    const stationOpts = selectOptions(db.stations, item?.stationId || "", "เลือกสถานี");
    const statusOpts = `<option value="available" ${item?.status === "available" ? "selected" : ""}>พร้อมให้เช่า</option><option value="maintenance" ${item?.status === "maintenance" ? "selected" : ""}>ซ่อมบำรุง</option>${item?.status === "rented" ? `<option value="rented" selected>กำลังเช่า</option>` : ""}`;
    const body = `<div class="form-grid">${field("รหัสจักรยาน", "id", item?.id || "", { hint: item ? "ไม่สามารถเปลี่ยนรหัสได้" : "สร้างรหัสอัตโนมัติหลังบันทึก", required: !!item })}${field("รุ่นจักรยาน", "model", item?.model || "", { placeholder: "เช่น City Bike" })}${field("ประเภท", "type", item?.type || "", { placeholder: "เช่น จักรยานทั่วไป" })}${field("สถานะ", "status", item?.status || "available", { options: statusOpts })}${field("สถานีปัจจุบัน", "stationId", "", { options: stationOpts })}</div>`;
    openModal(item ? "แก้ไขข้อมูลจักรยาน" : "เพิ่มจักรยานใหม่", item ? `แก้ไขข้อมูล ${item.id}` : "กรอกข้อมูลจักรยานที่ต้องการเพิ่มเข้าระบบ", (body), (form) => {
      const model = String(form.get("model") || "").trim(); const type = String(form.get("type") || "").trim(); const status = form.get("status"); const stationId = form.get("stationId");
      if (!model || !type || !db.stations.some((station) => station.id === stationId)) return toast("กรุณากรอกรุ่น ประเภท และสถานีให้ครบ", true);
      if (item && item.status === "rented" && status !== "rented") return toast("จักรยานที่กำลังเช่าต้องรับคืนก่อนจึงเปลี่ยนสถานะได้", true);
      if (item) Object.assign(item, { model, type, status, stationId });
      else db.bikes.push({ id: `BK-${String(db.counters.bike++).padStart(3, "0")}`, model, type, status, stationId });
      closeModal(); render(); persistAndNotify(item ? "บันทึกข้อมูลจักรยานแล้ว" : "เพิ่มจักรยานใหม่แล้ว");
    });
  }
  function editCustomer(id = "") {
    const person = id ? customer(id) : null;
    const linkedAccount = person?.accountStatus === "active" || person?.accountStatus === "disabled";
    const body = `<div class="form-grid">${person ? field("รหัสลูกค้า", "id", person.id, { required: true }) : ""}${field("ชื่อ-นามสกุล", "name", person?.name || "", { full: true })}${field("เบอร์โทรศัพท์", "phone", person?.phone || "", { type: "tel" })}${field("อีเมล", "email", person?.email || "", { type: "email", required: linkedAccount, hint: linkedAccount ? "อีเมลนี้ใช้เข้าสู่ระบบของลูกค้าด้วย" : "" })}</div>`;
    openModal(person ? "แก้ไขข้อมูลลูกค้า" : "เพิ่มลูกค้าใหม่", person ? `แก้ไขข้อมูล ${person.id}` : "ลงทะเบียนสมาชิกใหม่ในระบบ", body, (form) => {
      const name = String(form.get("name") || "").trim(); const phone = String(form.get("phone") || "").trim(); const email = String(form.get("email") || "").trim();
      if (!name || !phone) return toast("กรุณาระบุชื่อและเบอร์โทรศัพท์", true);
      if (person) Object.assign(person, { name, phone, email });
      else db.customers.push({ id: `CUS${String(db.counters.customer++).padStart(3, "0")}`, name, phone, email, joinedAt: new Date().toISOString().slice(0, 10) });
      closeModal(); render(); persistAndNotify(person ? "บันทึกข้อมูลลูกค้าแล้ว" : "เพิ่มลูกค้าใหม่แล้ว");
    });
  }
  function editStation(id = "") {
    const station = id ? db.stations.find((item) => item.id === id) : null;
    const body = `<div class="form-grid">${station ? field("รหัสสถานี", "id", station.id, { required: true }) : ""}${field("ชื่อสถานี", "name", station?.name || "", { full: true })}${field("ตำแหน่ง / คำอธิบาย", "location", station?.location || "", { full: true })}</div>`;
    openModal(station ? "แก้ไขข้อมูลสถานี" : "เพิ่มสถานีใหม่", station ? `แก้ไขข้อมูล ${station.id}` : "เพิ่มจุดรับ-คืนจักรยานใหม่", body, (form) => {
      const name = String(form.get("name") || "").trim(); const location = String(form.get("location") || "").trim();
      if (!name || !location) return toast("กรุณากรอกชื่อและตำแหน่งสถานี", true);
      if (station) Object.assign(station, { name, location });
      else db.stations.push({ id: `ST${String(db.counters.station++).padStart(2, "0")}`, name, location });
      closeModal(); render(); persistAndNotify(station ? "บันทึกข้อมูลสถานีแล้ว" : "เพิ่มสถานีใหม่แล้ว");
    });
  }
  function showRentalDetail(id) {
    const rental = db.rentals.find((item) => item.id === id);
    if (!rental) return;
    const payment = db.payments.find((item) => item.rentalId === id);
    const body = `<div class="summary-box"><div class="summary-line"><span>รหัสรายการเช่า</span><strong>${escapeHtml(rental.id)}</strong></div><div class="summary-line"><span>ลูกค้า</span><strong>${escapeHtml(customer(rental.customerId)?.name || "ไม่พบข้อมูล")}</strong></div><div class="summary-line"><span>จักรยาน</span><strong>${escapeHtml(rental.bikeId)}</strong></div><div class="summary-line"><span>สถานีรับ</span><strong>${escapeHtml(stationName(rental.pickupStationId))}</strong></div><div class="summary-line"><span>เวลาเริ่ม</span><strong>${escapeHtml(dateTime(rental.startedAt))}</strong></div><div class="summary-line"><span>กำหนดคืน</span><strong>${escapeHtml(dateTime(rental.dueAt))}</strong></div>${rental.returnedAt ? `<div class="summary-line"><span>สถานีคืน</span><strong>${escapeHtml(stationName(rental.returnStationId))}</strong></div><div class="summary-line"><span>เวลาคืน</span><strong>${escapeHtml(dateTime(rental.returnedAt))}</strong></div>` : ""}${payment ? `<div class="summary-line"><span>ยอดชำระ · ${escapeHtml(payment.method)}</span><strong>${money(payment.amount)}</strong></div><div class="summary-line"><span>ค่าเช่า / ค่าปรับ</span><strong>${money(payment.rentalFee)} / ${money(payment.lateFee)}</strong></div>` : `<div class="summary-line"><span>สถานะ</span><strong>รอคืนและชำระเงิน</strong></div>`}</div>`;
    openModal("รายละเอียดรายการเช่า", rental.id, body, () => closeModal(), "ปิด");
  }
  function showCustomerHistory(id) {
    const person = customer(id);
    if (!person) return;
    const history = db.rentals.filter((rental) => rental.customerId === id);
    const body = `<div class="summary-box"><div class="summary-line"><span>ลูกค้า</span><strong>${escapeHtml(person.name)}</strong></div><div class="summary-line"><span>เบอร์โทร</span><strong>${escapeHtml(person.phone)}</strong></div><div class="summary-line"><span>จำนวนรายการเช่า</span><strong>${history.length} รายการ</strong></div></div><div class="table-wrap" style="margin-top:12px"><table style="min-width:420px"><thead><tr><th>รายการ</th><th>จักรยาน</th><th>วันที่</th><th>สถานะ</th></tr></thead><tbody>${history.length ? history.map((rental) => `<tr><td>${escapeHtml(rental.id)}</td><td>${escapeHtml(rental.bikeId)}</td><td>${escapeHtml(dateOnly(rental.startedAt.slice(0,10)))}</td><td>${statusLabel(rental.status)}</td></tr>`).join("") : `<tr><td colspan="4" class="table-empty">ยังไม่มีประวัติการเช่า</td></tr>`}</tbody></table></div>`;
    openModal("ประวัติการใช้บริการ", person.name, body, () => closeModal(), "ปิด");
  }
  document.addEventListener("click", (event) => {
    const pageLink = event.target.closest("[data-page]");
    if (pageLink) { event.preventDefault(); navigate(pageLink.dataset.page); return; }
    const action = event.target.closest("[data-action]");
    if (!action) return;
    if (!serverReady && databaseActions.has(action.dataset.action)) {
      return toast("กำลังเชื่อมต่อฐานข้อมูล กรุณารอสักครู่แล้วลองอีกครั้ง", true);
    }
    const id = action.dataset.id;
    switch (action.dataset.action) {
      case "new-rental": newRental(); break;
      case "logout": logoutAdmin(); break;
      case "customer-register": logoutAdmin("index.php?mode=register"); break;
      case "return-rental": returnRental(id); break;
      case "rental-detail": showRentalDetail(id); break;
      case "new-bike": editBike(); break;
      case "edit-bike": editBike(id); break;
      case "delete-bike": {
        const item = bike(id);
        if (!item) break;
        if (item.status === "rented") return toast("ไม่สามารถลบจักรยานที่กำลังถูกเช่าได้", true);
        if (db.rentals.some((rental) => rental.bikeId === id)) return toast("ไม่สามารถลบจักรยานที่มีประวัติการเช่าได้", true);
        if (window.confirm(`ต้องการลบจักรยาน ${id} ใช่หรือไม่?`)) { db.bikes = db.bikes.filter((entry) => entry.id !== id); render(); persistAndNotify("ลบจักรยานแล้ว"); }
        break;
      }
      case "new-customer": editCustomer(); break;
      case "edit-customer": editCustomer(id); break;
      case "delete-customer": {
        const person = customer(id);
        if (person?.accountStatus === "active" || person?.accountStatus === "disabled") return toast("บัญชีนี้ผูกกับข้อมูลลูกค้าอยู่ จึงลบจากรายการไม่ได้", true);
        if (activeRentals().some((rental) => rental.customerId === id)) return toast("ไม่สามารถลบลูกค้าที่มีรายการเช่าค้างอยู่ได้", true);
        if (db.rentals.some((rental) => rental.customerId === id)) return toast("ไม่สามารถลบลูกค้าที่มีประวัติการเช่าได้", true);
        if (window.confirm("ต้องการลบข้อมูลลูกค้ารายนี้ใช่หรือไม่?")) { db.customers = db.customers.filter((item) => item.id !== id); render(); persistAndNotify("ลบข้อมูลลูกค้าแล้ว"); }
        break;
      }
      case "customer-history": showCustomerHistory(id); break;
      case "new-station": editStation(); break;
      case "edit-station": editStation(id); break;
      case "delete-station": {
        if (db.bikes.some((item) => item.stationId === id) || db.rentals.some((rental) => rental.pickupStationId === id || rental.returnStationId === id)) return toast("สถานีนี้มีจักรยานหรือประวัติรายการเชื่อมโยงอยู่ ไม่สามารถลบได้", true);
        if (db.stations.length < 2) return toast("ต้องมีสถานีอย่างน้อย 1 แห่งในระบบ", true);
        if (window.confirm("ต้องการลบสถานีนี้ใช่หรือไม่?")) { db.stations = db.stations.filter((station) => station.id !== id); render(); persistAndNotify("ลบสถานีแล้ว"); }
        break;
      }
    }
  });
  byId("mobile-menu").addEventListener("click", () => byId("sidebar").classList.toggle("open"));
  byId("modal-backdrop").addEventListener("click", (event) => { if (event.target === byId("modal-backdrop")) closeModal(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeModal(); });
  byId("storage-info").addEventListener("click", () => toast("ข้อมูลหลักจัดเก็บในฐานข้อมูล MySQL ส่วนกลาง"));
  render();
  syncServerState();
})();
