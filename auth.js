(() => {
  "use strict";
  const message = document.getElementById("auth-message");
  const tabs = [...document.querySelectorAll("[data-auth-mode]")];
  const submitButtons = [...document.querySelectorAll(".auth-submit")];
  let csrfToken = "";
  submitButtons.forEach((button) => { button.disabled = true; });

  async function request(action, options = {}) {
    const response = await fetch(`api.php?action=${action}`, {
      credentials: "same-origin",
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "ไม่สามารถเชื่อมต่อระบบได้");
    return payload;
  }
  function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }
  function setMode(mode) {
    const register = mode === "register";
    document.getElementById("login-form").hidden = register;
    document.getElementById("register-form").hidden = !register;
    tabs.forEach((tab) => {
      const active = tab.dataset.authMode === mode;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    document.getElementById("auth-title").textContent = register ? "สร้างบัญชีสมาชิก" : "ยินดีต้อนรับกลับมา";
    document.getElementById("auth-subtitle").textContent = register
      ? "สมัครสมาชิกเพื่อเริ่มจองจักรยานในมหาวิทยาลัย"
      : "เข้าสู่ระบบเพื่อจองจักรยานและดูรายการเช่าของคุณ";
    showMessage("");
  }
  async function submit(form, action) {
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    button.classList.add("is-loading");
    showMessage("");
    try {
      const response = await request(action, {
        method: "POST",
        headers: { "X-CSRF-Token": csrfToken },
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      if (response.role !== "customer" && response.role !== "admin") throw new Error("ระบบไม่สามารถยืนยันบทบาทบัญชีได้");
      window.location.assign("index.php");
    } catch (error) {
      showMessage(error.message, true);
    } finally {
      button.disabled = false;
      button.classList.remove("is-loading");
    }
  }
  tabs.forEach((tab) => tab.addEventListener("click", () => setMode(tab.dataset.authMode)));
  if (new URLSearchParams(window.location.search).get("mode") === "register") setMode("register");
  document.getElementById("login-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submit(event.currentTarget, "login");
  });
  document.getElementById("register-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submit(event.currentTarget, "register");
  });

  request("csrf").then((result) => {
    csrfToken = result.csrfToken;
    submitButtons.forEach((button) => { button.disabled = false; });
    return request("me").then(() => window.location.replace("index.php")).catch(() => {});
  }).catch(() => showMessage("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาเปิดเว็บผ่าน Apache และตรวจสอบการตั้งค่าฐานข้อมูล", true));
})();
