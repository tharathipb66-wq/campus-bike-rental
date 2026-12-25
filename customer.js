(() => {
  "use strict";
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const money = (amount) => `฿${Number(amount || 0).toLocaleString("th-TH")}`;
  const stationName = (id) => app.stations.find((station) => station.id === id)?.name || "—";
  const dateTime = (value) => value ? new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "—";
  const app = { csrfToken: "", user: null, bikes: [], stations: [], rentals: [], hourlyRate: 50 };
  const byId = (id) => document.getElementById(id);

  async function api(action, options = {}) {
    const response = await fetch(`api.php?action=${action}`, {
      credentials: "same-origin",
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const payload = await response.json();
    if (response.status === 401) {
      window.location.replace("index.php");
      throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
    }
    if (!response.ok) {
      const error = new Error(payload.error || "เกิดข้อผิดพลาด กรุณาลองใหม่");
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  }
  function toast(message, error = false) {
    const element = document.createElement("div");
    element.className = `toast${error ? " error" : ""}`;
    element.textContent = message;
    byId("customer-toast-region").append(element);
    window.setTimeout(() => element.remove(), 3500);
  }
  function renderBikes() {
    const available = app.bikes.filter((item) => item.status === "available");
    const activeRental = app.rentals.find((item) => item.status === "active");
    const hasActive = Boolean(activeRental);
    byId("available-count").textContent = `${available.length} คัน`;
    byId("active-rental-notice").hidden = !hasActive;
    byId("active-rental-notice").innerHTML = hasActive
      ? `<span>◷</span><div><strong>คุณมีรายการเช่าที่ยังไม่คืน · ${escapeHtml(activeRental.id)}</strong><p><span class="rental-countdown notice-countdown" data-countdown-due="${escapeHtml(activeRental.dueAt)}"></span></p><p>เมื่อพร้อมคืน ใช้ปุ่มคืนรถและชำระแบบจำลองในรายการด้านล่าง (ไม่ตัดเงินจริง)</p></div>`
      : "";
    byId("bike-grid").innerHTML = app.bikes.map((item) => {
      const canRent = item.status === "available" && !hasActive;
      return `<article class="customer-bike-card ${item.status !== "available" ? "bike-unavailable" : ""}">
        <div class="customer-bike-art"><span class="bike-art-tag">${item.status === "available" ? "● พร้อมให้เช่า" : item.status === "rented" ? "กำลังถูกเช่า" : "ซ่อมบำรุง"}</span><svg viewBox="0 0 220 130" aria-hidden="true"><circle cx="57" cy="84" r="28"/><circle cx="163" cy="84" r="28"/><path d="m57 84 33-53 39 53H57l29-40h48m-5-13h20"/></svg><span class="bike-art-code">${escapeHtml(item.id)}</span></div>
        <div class="customer-bike-info"><div><h3>${escapeHtml(item.model)}</h3><p>${escapeHtml(item.type)}</p></div><span class="bike-type-icon">⌁</span></div>
        <div class="customer-bike-station"><span>⌖</span><div><strong>${escapeHtml(item.stationName)}</strong><small>${escapeHtml(item.stationLocation)}</small></div></div>
        <div class="customer-bike-footer"><span><strong>${money(app.hourlyRate)}</strong> / ชั่วโมง</span><button class="button ${canRent ? "button-primary" : "button-secondary"}" data-rent-bike="${escapeHtml(item.id)}" ${canRent ? "" : "disabled"}>${canRent ? "เช่าคันนี้ →" : "ยังไม่พร้อม"}</button></div>
      </article>`;
    }).join("") || `<div class="customer-empty">ยังไม่มีจักรยานในระบบ</div>`;
  }
  function renderRentals() {
    const rows = app.rentals.map((rental) => {
      const active = rental.status === "active";
      return `<tr class="${active ? "customer-rental-active" : ""}">
      <td><span class="bike-code">${escapeHtml(rental.id)}</span></td>
      <td><span class="bike-code">${escapeHtml(rental.bikeId)}</span></td>
      <td>${escapeHtml(stationName(rental.pickupStationId))}</td>
      <td>${escapeHtml(dateTime(rental.startedAt))}</td>
      <td><div class="rental-due-cell"><span>${escapeHtml(dateTime(rental.dueAt))}</span>${active ? `<span class="rental-countdown" data-countdown-due="${escapeHtml(rental.dueAt)}"></span>` : ""}</div></td>
      <td><span class="status-pill status-${rental.status}">${active ? "กำลังเช่า" : "คืนแล้ว"}</span></td>
      <td>${active ? `<span class="estimated-amount">ประมาณ ${money(rental.estimatedAmount)}</span>` : money(rental.amount)}</td>
      <td>${active ? `<button class="button button-primary return-rental-button" data-return-rental="${escapeHtml(rental.id)}">คืนรถ / ชำระ</button>` : `<span class="payment-recorded">ชำระแล้ว · จำลอง</span>`}</td>
    </tr>`;
    }).join("");
    byId("customer-rental-rows").innerHTML = rows || `<tr><td colspan="8" class="table-empty">คุณยังไม่มีประวัติการเช่า</td></tr>`;
    renderCountdowns();
  }
  function renderCountdowns() {
    document.querySelectorAll("[data-countdown-due]").forEach((element) => {
      const remaining = new Date(element.dataset.countdownDue).getTime() - Date.now();
      const totalSeconds = Math.floor(Math.abs(remaining) / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      const time = `${days ? `${days} วัน ` : ""}${String(hours + days * 24).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
      element.textContent = remaining >= 0 ? `เหลือ ${time}` : `เกินกำหนด ${time}`;
      element.classList.toggle("is-late", remaining < 0);
      element.classList.toggle("is-soon", remaining >= 0 && remaining <= 30 * 60 * 1000);
    });
  }
  function openReturnModal(rentalId) {
    const rental = app.rentals.find((item) => item.id === rentalId && item.status === "active");
    if (!rental) return toast("ไม่พบรายการเช่าที่ยังดำเนินการอยู่ กรุณาโหลดข้อมูลใหม่", true);
    const stationOptions = app.stations.map((station) => `<option value="${escapeHtml(station.id)}" ${station.id === rental.pickupStationId ? "selected" : ""}>${escapeHtml(station.name)}</option>`).join("");
    const amount = Number(rental.estimatedAmount || 0);
    const modal = byId("customer-modal");
    modal.innerHTML = `<div class="modal-header"><div><h2 id="customer-modal-title">คืนจักรยานและชำระเงิน</h2><p>${escapeHtml(rental.id)} · ${escapeHtml(rental.bikeId)}</p></div><button class="modal-close" type="button" aria-label="ปิด">×</button></div>
      <form id="return-form"><div class="form-grid">
        <div class="form-field full"><label for="return-station">สถานีคืนจักรยาน</label><select class="select-field" id="return-station" name="stationId" required>${stationOptions}</select></div>
        <div class="form-field full"><label for="return-payment-method">วิธีชำระ (จำลอง)</label><select class="select-field" id="return-payment-method" name="paymentMethod" required><option value="cash">เงินสด</option><option value="transfer">โอนเงิน</option><option value="card">บัตร</option></select></div>
      </div><div class="summary-box"><div class="summary-line"><span>ค่าเช่าประมาณ</span><strong>${money(rental.estimatedRentalFee)}</strong></div><div class="summary-line"><span>ค่าปรับประมาณ</span><strong>${money(rental.estimatedLateFee)}</strong></div><div class="summary-line total"><span>ยอดรวมประมาณ</span><strong>${money(amount)}</strong></div></div>
      <p class="customer-modal-note simulation-notice">โหมดสาธิต: การยืนยันจะบันทึกการคืนรถและรายการชำระในระบบ แต่ไม่มีการตัดเงินจริง</p>
      <div class="modal-actions"><button class="button button-secondary" type="button" data-customer-dismiss>ยกเลิก</button><button class="button button-primary" type="submit">ยืนยันคืนและชำระ · ${money(amount)}</button></div></form>`;
    byId("customer-modal-backdrop").classList.add("open");
    byId("customer-modal-backdrop").setAttribute("aria-hidden", "false");
    const close = () => { byId("customer-modal-backdrop").classList.remove("open"); byId("customer-modal-backdrop").setAttribute("aria-hidden", "true"); };
    modal.querySelector(".modal-close").addEventListener("click", close);
    modal.querySelector("[data-customer-dismiss]").addEventListener("click", close);
    modal.querySelector("#return-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = event.currentTarget.querySelector("button[type=submit]");
      button.disabled = true;
      const form = new FormData(event.currentTarget);
      try {
        const result = await api("return", {
          method: "POST",
          headers: { "X-CSRF-Token": app.csrfToken },
          body: JSON.stringify({
            rentalId: rental.id,
            stationId: form.get("stationId"),
            paymentMethod: form.get("paymentMethod"),
            quotedAmount: amount
          })
        });
        close();
        await refreshData();
        toast(`คืนจักรยานและบันทึกยอด ${money(result.amount)} แล้ว (จำลอง)`);
      } catch (error) {
        if (error.status === 409 && Number.isInteger(error.payload?.amount)) {
          close();
          try {
            await refreshData();
            toast("ยอดประมาณการเปลี่ยนแล้ว กรุณาตรวจสอบและยืนยันใหม่", true);
            openReturnModal(rental.id);
          } catch (refreshError) {
            toast(refreshError.message, true);
          }
          return;
        }
        toast(error.message, true);
        button.disabled = false;
      }
    });
  }
  function openRentModal(bikeId) {
    const item = app.bikes.find((candidate) => candidate.id === bikeId && candidate.status === "available");
    if (!item || app.rentals.some((rental) => rental.status === "active")) return toast("จักรยานไม่พร้อมให้เช่า หรือมีรายการเช่าที่ยังไม่คืน", true);
    const options = app.stations.map((station) => `<option value="${escapeHtml(station.id)}" ${station.id === item.stationId ? "selected" : ""}>${escapeHtml(station.name)}</option>`).join("");
    const modal = byId("customer-modal");
    modal.innerHTML = `<div class="modal-header"><div><h2 id="customer-modal-title">ยืนยันการเช่าจักรยาน</h2><p>${escapeHtml(item.id)} · ${escapeHtml(item.model)}</p></div><button class="modal-close" type="button" aria-label="ปิด">×</button></div>
      <form id="rent-form"><div class="form-grid">
        <div class="form-field full"><label for="rent-station">สถานีรับจักรยาน</label><select class="select-field" id="rent-station" name="stationId" required>${options}</select></div>
        <div class="form-field full"><label for="rent-hours">ระยะเวลาเช่า (ชั่วโมง)</label><input class="field" id="rent-hours" name="hours" type="number" min="1" step="1" value="1" required></div>
      </div><div class="summary-box"><div class="summary-line"><span>ค่าเช่า</span><strong id="rent-estimate">${money(app.hourlyRate)}</strong></div><div class="summary-line"><span>ค่าปรับคืนล่าช้า</span><strong>฿80 / ชั่วโมง</strong></div></div>
      <p class="customer-modal-note">เมื่อยืนยัน ระบบจะเริ่มคิดค่าเช่าทันที และสามารถคืนจักรยานได้ทุกสถานี</p>
      <div class="modal-actions"><button class="button button-secondary" type="button" data-customer-dismiss>ยกเลิก</button><button class="button button-primary" type="submit">ยืนยันการเช่า</button></div></form>`;
    byId("customer-modal-backdrop").classList.add("open");
    byId("customer-modal-backdrop").setAttribute("aria-hidden", "false");
    const close = () => { byId("customer-modal-backdrop").classList.remove("open"); byId("customer-modal-backdrop").setAttribute("aria-hidden", "true"); };
    modal.querySelector(".modal-close").addEventListener("click", close);
    modal.querySelector("[data-customer-dismiss]").addEventListener("click", close);
    modal.querySelector("#rent-hours").addEventListener("input", (event) => {
      const hours = Math.max(0, Number(event.currentTarget.value) || 0);
      byId("rent-estimate").textContent = money(hours * app.hourlyRate);
    });
    modal.querySelector("#rent-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = event.currentTarget.querySelector("button[type=submit]");
      button.disabled = true;
      try {
        const form = new FormData(event.currentTarget);
        const result = await api("rent", {
          method: "POST",
          headers: { "X-CSRF-Token": app.csrfToken },
          body: JSON.stringify({ bikeId, stationId: form.get("stationId"), hours: Number(form.get("hours")) })
        });
        close();
        await refreshData();
        toast(`เริ่มรายการเช่า ${result.rentalId} แล้ว`);
      } catch (error) {
        toast(error.message, true);
        button.disabled = false;
      }
    });
  }
  async function refreshData() {
    const [bikeData, rentalData] = await Promise.all([api("bikes"), api("rentals")]);
    app.bikes = bikeData.bikes;
    app.stations = bikeData.stations;
    app.hourlyRate = Number(bikeData.hourlyRate || 50);
    app.rentals = rentalData.rentals;
    renderBikes();
    renderRentals();
  }
  document.addEventListener("click", (event) => {
    const rentButton = event.target.closest("[data-rent-bike]");
    if (rentButton) openRentModal(rentButton.dataset.rentBike);
    const returnButton = event.target.closest("[data-return-rental]");
    if (returnButton) openReturnModal(returnButton.dataset.returnRental);
  });
  byId("customer-modal-backdrop").addEventListener("click", (event) => {
    if (event.target === byId("customer-modal-backdrop")) {
      byId("customer-modal-backdrop").classList.remove("open");
      byId("customer-modal-backdrop").setAttribute("aria-hidden", "true");
    }
  });
  byId("logout-button").addEventListener("click", async () => {
    try {
      await api("logout", { method: "POST", headers: { "X-CSRF-Token": app.csrfToken }, body: "{}" });
      window.location.assign("index.php");
    } catch (error) {
      toast(error.message, true);
    }
  });

  window.setInterval(renderCountdowns, 1000);
  (async () => {
    try {
      const csrf = await api("csrf");
      app.csrfToken = csrf.csrfToken;
      const identity = await api("me");
      app.user = identity.user;
      byId("customer-name").textContent = identity.user.customer.name;
      byId("customer-avatar").textContent = identity.user.customer.name.slice(0, 1);
      await refreshData();
    } catch (error) {
      toast(error.message, true);
    }
  })();
})();
