<?php
require_once __DIR__ . '/config.php';
if (($_SESSION['role'] ?? null) !== 'admin') {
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
  <title>ปั่นดี — ระบบจัดการจักรยาน</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <div class="app-shell">
    <aside class="sidebar" id="sidebar">
      <a class="brand" href="#" data-page="dashboard" aria-label="ปั่นดี หน้าภาพรวม">
        <span class="brand-mark"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="10" cy="27" r="6.5"/><circle cx="30" cy="27" r="6.5"/><path d="m10 27 7-13h6l7 13M14 20h12m-9-6h-4m7 0h4"/></svg></span>
        <span><strong>ปั่นดี</strong><small>CAMPUS BIKE SYSTEM</small></span>
      </a>
      <div class="workspace-tag"><span class="live-dot"></span> ระบบจัดการภายใน <span class="chevron">⌄</span></div>
      <p class="nav-heading">เมนูหลัก</p>
      <nav class="main-nav" aria-label="เมนูหลัก">
        <button class="nav-link active" data-page="dashboard"><span class="nav-icon">◫</span> ภาพรวม</button>
        <button class="nav-link" data-page="rentals"><span class="nav-icon">↗</span> รายการเช่า <span class="nav-count" id="active-rental-count">0</span></button>
        <button class="nav-link" data-page="bikes"><span class="nav-icon">⌁</span> จักรยาน</button>
        <button class="nav-link" data-page="customers"><span class="nav-icon">♙</span> ลูกค้า</button>
        <button class="nav-link" data-page="stations"><span class="nav-icon">⌖</span> สถานี</button>
      </nav>
      <div class="sidebar-bottom">
        <div class="help-card"><span class="help-icon">✦</span><strong>พร้อมให้บริการ</strong><p>ลูกค้าสมัครบัญชีและจัดการการเช่าได้ด้วยตนเอง</p><button class="customer-portal-cta" data-action="customer-register">ไปหน้าสมัครลูกค้า <span>→</span></button><span class="help-status"><i></i> ทำงานปกติ</span></div>
        <button class="profile-button"><span class="avatar admin-avatar">ผ</span><span class="profile-copy"><strong>ผู้ดูแลระบบ</strong><small>ผู้จัดการระบบ</small></span><span class="more">···</span></button>
      </div>
    </aside>
    <main class="main-area">
      <header class="topbar">
        <button class="mobile-menu" id="mobile-menu" aria-label="เปิดเมนู">☰</button>
        <div class="breadcrumbs"><span>ระบบจัดการ</span><b>/</b><strong id="breadcrumb-current">ภาพรวม</strong></div>
        <div class="topbar-actions">
          <span class="today-label" id="today-label"></span>
          <button class="icon-button" id="storage-info" aria-label="ข้อมูลการบันทึก" title="ข้อมูลบันทึกในฐานข้อมูลส่วนกลาง">◷</button>
          <button class="admin-logout" data-action="logout">ออกจากระบบ</button>
          <span class="avatar top-avatar">ผ</span>
        </div>
      </header>
      <div class="page-wrap">
        <section class="page-section active" id="page-dashboard"></section>
        <section class="page-section" id="page-rentals"></section>
        <section class="page-section" id="page-bikes"></section>
        <section class="page-section" id="page-customers"></section>
        <section class="page-section" id="page-stations"></section>
      </div>
    </main>
  </div>
  <div class="modal-backdrop" id="modal-backdrop" aria-hidden="true"><div class="modal" id="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"></div></div>
  <div class="toast-region" id="toast-region" aria-live="polite"></div>
  <script src="app.js"></script>
</body>
</html>
