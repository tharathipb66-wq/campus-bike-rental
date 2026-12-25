<?php
require_once __DIR__ . '/config.php';

if (($_SESSION['role'] ?? null) === 'admin') {
    require __DIR__ . '/admin-view.php';
    exit;
}

if (($_SESSION['role'] ?? null) === 'customer') {
    header('Location: customer.php');
    exit;
}

readfile(__DIR__ . '/index.html');
