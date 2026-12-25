<?php
require_once __DIR__ . '/config.php';
if (($_SESSION['role'] ?? null) !== 'customer') {
    header('Location: index.php');
    exit;
}
?>
<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f4f7f5">
  <title>จักรยานของเรา — ปั่นดี</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css">
</head>
<body class="customer-page">
  <header class="customer-topbar">
    <a class="brand" href="customer.php"><span class="brand-mark"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="10" cy="27" r="6.5"/><circle cx="30" cy="27" r="6.5"/><path d="m10 27 7-13h6l7 13M14 20h12m-9-6h-4m7 0h4"/></svg></span><span><strong>ปั่นดี</strong><small>CAMPUS BIKE SYSTEM</small></span></a>
    <nav class="customer-nav"><a href="#bikes">จักรยาน</a><a href="#my-rentals">รายการของฉัน</a><button id="logout-button" class="button button-secondary">ออกจากระบบ</button><span id="customer-avatar" class="avatar">ส</span></nav>
  </header>
  <main class="customer-main">
    <section class="customer-welcome"><div><p class="eyebrow">YOUR CAMPUS, YOUR RIDE</p><h1>สวัสดี, <span id="customer-name">สมาชิก</span> 👋</h1><p>เลือกจักรยานที่พร้อมให้บริการ แล้วออกเดินทางได้เลย</p></div><div class="welcome-stats"><span class="welcome-bike-icon">⌁</span><div><strong>฿50 <small>/ ชั่วโมง</small></strong><small>ค่าปรับคืนล่าช้า ฿80 / ชั่วโมง</small></div></div></section>
    <section id="active-rental-notice" class="active-rental-notice" hidden></section>
    <section id="bikes" class="customer-section"><div class="customer-section-heading"><div><p class="eyebrow">AVAILABLE AROUND YOU</p><h2>จักรยานพร้อมให้เช่า</h2><p>เลือกสถานีรับจักรยานที่สะดวกสำหรับคุณ</p></div><span id="available-count" class="available-count"></span></div><div id="bike-grid" class="customer-bike-grid"><div class="customer-loading">กำลังโหลดจักรยาน...</div></div></section>
    <section id="my-rentals" class="customer-section customer-rentals-section"><div class="customer-section-heading"><div><p class="eyebrow">YOUR RIDES</p><h2>รายการเช่าของฉัน</h2><p>ดูเวลาคงเหลือ ค่าใช้จ่าย และคืนจักรยาน</p></div></div><div class="panel data-panel"><div class="table-wrap"><table><thead><tr><th>รายการ</th><th>จักรยาน</th><th>สถานีรับ</th><th>เริ่มเช่า</th><th>กำหนดคืน / เวลาคงเหลือ</th><th>สถานะ</th><th>ยอดชำระ</th><th>จัดการ</th></tr></thead><tbody id="customer-rental-rows"><tr><td colspan="8" class="table-empty">กำลังโหลดรายการ...</td></tr></tbody></table></div></div></section>
  </main>
  <footer class="customer-footer">© 2026 ปั่นดี · เดินทางสะดวกและเป็นมิตรกับสิ่งแวดล้อม</footer>
  <div class="modal-backdrop" id="customer-modal-backdrop" aria-hidden="true"><div class="modal" id="customer-modal" role="dialog" aria-modal="true" aria-labelledby="customer-modal-title"></div></div>
  <div class="toast-region" id="customer-toast-region" aria-live="polite"></div>
  <script src="customer.js"></script>
</body>
</html>
