<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

final class StateConflictException extends RuntimeException
{
}

function respond(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function requestBody(): array
{
    $body = json_decode((string) file_get_contents('php://input'), true);
    return is_array($body) ? $body : [];
}

function requireCsrf(): void
{
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $known = $_SESSION['csrf_token'] ?? '';
    if (!is_string($sent) || !is_string($known) || $known === '' || !hash_equals($known, $sent)) {
        respond(['error' => 'เซสชันหมดอายุ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง'], 419);
    }
}

function requireRole(string $role): int
{
    if (($_SESSION['role'] ?? null) !== $role || !isset($_SESSION['user_id'])) {
        respond(['error' => 'กรุณาเข้าสู่ระบบอีกครั้ง'], 401);
    }
    $userId = (int) $_SESSION['user_id'];
    $statement = db()->prepare('SELECT role FROM users WHERE id = ? AND is_active = 1');
    $statement->execute([$userId]);
    if ($statement->fetchColumn() !== $role) {
        respond(['error' => 'บัญชีนี้ไม่มีสิทธิ์ใช้งานส่วนนี้ กรุณาเข้าสู่ระบบอีกครั้ง'], 401);
    }
    return $userId;
}

function isoDate(?string $value): ?string
{
    if ($value === null || $value === '') {
        return null;
    }
    $date = new DateTimeImmutable($value, new DateTimeZone('UTC'));
    return $date->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
}

function utcIso(?string $value): ?string
{
    if ($value === null || $value === '') {
        return null;
    }
    return (new DateTimeImmutable($value, new DateTimeZone('UTC')))
        ->setTimezone(new DateTimeZone('UTC'))
        ->format('Y-m-d\TH:i:s\Z');
}

function currentCustomer(int $userId): array
{
    $statement = db()->prepare(
        'SELECT c.id, c.name, c.phone, c.email FROM customers c
         JOIN users u ON u.id = c.user_id
         WHERE u.id = :user_id AND u.is_active = 1'
    );
    $statement->execute(['user_id' => $userId]);
    $customer = $statement->fetch();
    if (!$customer) {
        respond(['error' => 'ไม่พบข้อมูลสมาชิกที่เชื่อมกับบัญชีนี้'], 403);
    }
    return $customer;
}

function lockStateVersion(PDO $pdo): int
{
    $version = $pdo->query(
        "SELECT setting_value FROM app_settings WHERE setting_key = 'state_version' FOR UPDATE"
    )->fetchColumn();
    if ($version === false) {
        throw new RuntimeException('ไม่พบ state_version ใน app_settings');
    }
    return (int) $version;
}

function incrementStateVersion(PDO $pdo): int
{
    $pdo->exec("UPDATE app_settings SET setting_value = setting_value + 1 WHERE setting_key = 'state_version'");
    return (int) $pdo->query(
        "SELECT setting_value FROM app_settings WHERE setting_key = 'state_version'"
    )->fetchColumn();
}

function rentalCharges(string $startedAt, string $dueAt, ?DateTimeImmutable $now = null): array
{
    $utc = new DateTimeZone('UTC');
    $now ??= new DateTimeImmutable('now', $utc);
    $started = new DateTimeImmutable($startedAt, $utc);
    $due = new DateTimeImmutable($dueAt, $utc);
    $rentalHours = max(1, (int) ceil(($now->getTimestamp() - $started->getTimestamp()) / 3600));
    $lateHours = max(0, (int) ceil(($now->getTimestamp() - $due->getTimestamp()) / 3600));
    $rentalFee = $rentalHours * 50;
    $lateFee = $lateHours * 80;
    return [
        'rentalHours' => $rentalHours,
        'lateHours' => $lateHours,
        'rentalFee' => $rentalFee,
        'lateFee' => $lateFee,
        'amount' => $rentalFee + $lateFee,
    ];
}

function appState(): array
{
    $pdo = db();
    $stations = $pdo->query('SELECT id, name, location FROM stations ORDER BY id')->fetchAll();
    $customers = $pdo->query(
        "SELECT c.id, c.name, c.phone, c.email,
                DATE_FORMAT(c.joined_at, '%Y-%m-%d') AS joinedAt,
                CASE
                    WHEN c.user_id IS NULL THEN 'unregistered'
                    WHEN u.is_active = 1 AND u.role = 'customer' THEN 'active'
                    ELSE 'disabled'
                END AS accountStatus
         FROM customers c LEFT JOIN users u ON u.id = c.user_id ORDER BY c.id"
    )->fetchAll();
    $bikes = $pdo->query('SELECT id, model, type, status, station_id AS stationId FROM bikes ORDER BY id')->fetchAll();
    $rentals = $pdo->query(
        "SELECT rental_code AS id, customer_id AS customerId, bike_id AS bikeId,
                pickup_station_id AS pickupStationId, return_station_id AS returnStationId,
                started_at, due_at, returned_at, status FROM rentals ORDER BY id"
    )->fetchAll();
    foreach ($rentals as &$rental) {
        $rental['startedAt'] = utcIso($rental['started_at']);
        $rental['dueAt'] = utcIso($rental['due_at']);
        $rental['returnedAt'] = utcIso($rental['returned_at']);
        unset($rental['started_at'], $rental['due_at'], $rental['returned_at']);
    }
    unset($rental);
    $payments = $pdo->query(
        "SELECT p.payment_code AS id, r.rental_code AS rentalId, p.amount,
                p.rental_fee AS rentalFee, p.late_fee AS lateFee, p.method, p.paid_at
         FROM payments p JOIN rentals r ON r.id = p.rental_id ORDER BY p.id"
    )->fetchAll();
    foreach ($payments as &$payment) {
        $payment['amount'] = (float) $payment['amount'];
        $payment['rentalFee'] = (float) $payment['rentalFee'];
        $payment['lateFee'] = (float) $payment['lateFee'];
        $payment['paidAt'] = utcIso($payment['paid_at']);
        unset($payment['paid_at']);
    }
    unset($payment);
    $version = (int) $pdo->query("SELECT setting_value FROM app_settings WHERE setting_key = 'state_version'")->fetchColumn();
    $linkedCustomerIds = $pdo->query('SELECT id FROM customers WHERE user_id IS NOT NULL')->fetchAll(PDO::FETCH_COLUMN);
    $maxNumber = static function (array $rows, string $prefix): int {
        $max = 0;
        foreach ($rows as $row) {
            if (preg_match('/(\d+)$/', (string) $row['id'], $match)) {
                $max = max($max, (int) $match[1]);
            }
        }
        return $max + 1;
    };
    return [
        'state' => [
            'stations' => $stations,
            'customers' => $customers,
            'bikes' => $bikes,
            'rentals' => $rentals,
            'payments' => $payments,
            'counters' => [
                'station' => $maxNumber($stations, 'ST'),
                'customer' => $maxNumber($customers, 'CUS'),
                'bike' => $maxNumber($bikes, 'BK'),
                'rental' => $maxNumber($rentals, 'RNT'),
            ],
        ],
        'version' => $version,
        'linkedCustomerIds' => $linkedCustomerIds,
    ];
}

function validateRows(array $state, string $key): array
{
    if (!isset($state[$key]) || !is_array($state[$key])) {
        respond(['error' => 'ข้อมูลระบบไม่ครบ กรุณาโหลดหน้าใหม่'], 422);
    }
    return $state[$key];
}

function saveAppState(array $state, int $expectedVersion): int
{
    $stations = validateRows($state, 'stations');
    $customers = validateRows($state, 'customers');
    $bikes = validateRows($state, 'bikes');
    $rentals = validateRows($state, 'rentals');
    $payments = validateRows($state, 'payments');
    $pdo = db();

    $pdo->beginTransaction();
    try {
        $currentVersion = lockStateVersion($pdo);
        if ($currentVersion !== $expectedVersion) {
            throw new StateConflictException('มีการเปลี่ยนแปลงข้อมูลจากอีกหน้าต่างหนึ่ง กรุณาตรวจสอบข้อมูลล่าสุดแล้วลองใหม่');
        }
        $links = $pdo->query(
            'SELECT id, user_id, name, phone, email, DATE_FORMAT(joined_at, "%Y-%m-%d") AS joinedAt
             FROM customers WHERE user_id IS NOT NULL'
        )->fetchAll();
        $accountByCustomer = [];
        foreach ($links as $link) {
            $accountByCustomer[$link['id']] = (int) $link['user_id'];
            $customerExists = false;
            foreach ($customers as $customerRow) {
                if (($customerRow['id'] ?? null) === $link['id']) {
                    $customerExists = true;
                    break;
                }
            }
            if (!$customerExists) {
                $customers[] = [
                    'id' => $link['id'], 'name' => $link['name'], 'phone' => $link['phone'],
                    'email' => $link['email'], 'joinedAt' => $link['joinedAt'],
                ];
            }
        }

        $activeRentals = $pdo->query(
            "SELECT rental_code AS id, customer_id AS customerId, bike_id AS bikeId,
                    pickup_station_id AS pickupStationId, return_station_id AS returnStationId,
                    started_at AS startedAt, due_at AS dueAt, returned_at AS returnedAt, status
             FROM rentals WHERE status = 'active'"
        )->fetchAll();
        foreach ($activeRentals as $activeRental) {
            $rentalExists = false;
            foreach ($rentals as $rentalRow) {
                if (($rentalRow['id'] ?? null) === $activeRental['id']) {
                    $rentalExists = true;
                    break;
                }
            }
            if (!$rentalExists) {
                $activeRental['startedAt'] = utcIso($activeRental['startedAt']);
                $activeRental['dueAt'] = utcIso($activeRental['dueAt']);
                $activeRental['returnedAt'] = utcIso($activeRental['returnedAt']);
                $rentals[] = $activeRental;
                foreach ($bikes as &$bikeRow) {
                    if (($bikeRow['id'] ?? null) === $activeRental['bikeId']) {
                        $bikeRow['status'] = 'rented';
                        $bikeRow['stationId'] = $activeRental['pickupStationId'];
                        break;
                    }
                }
                unset($bikeRow);
            }
        }

        $pdo->exec('DELETE FROM payments');
        $pdo->exec('DELETE FROM rentals');
        $pdo->exec('DELETE FROM bikes');
        $pdo->exec('DELETE FROM stations');
        $pdo->exec('DELETE FROM customers');

        $insertStation = $pdo->prepare('INSERT INTO stations (id, name, location) VALUES (?, ?, ?)');
        foreach ($stations as $item) {
            $insertStation->execute([(string) $item['id'], trim((string) $item['name']), trim((string) $item['location'])]);
        }
        $updateAccountEmail = $pdo->prepare('UPDATE users SET email = ? WHERE id = ? AND role = \'customer\'');
        $insertCustomer = $pdo->prepare(
            'INSERT INTO customers (id, user_id, name, phone, email, joined_at) VALUES (?, ?, ?, ?, ?, ?)'
        );
        foreach ($customers as $item) {
            $customerId = (string) $item['id'];
            $userId = $accountByCustomer[$customerId] ?? null;
            if ($userId !== null) {
                $email = strtolower(trim((string) ($item['email'] ?? '')));
                if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                    throw new InvalidArgumentException('บัญชีลูกค้าที่สมัครแล้วต้องมีอีเมลที่ถูกต้อง');
                }
                $updateAccountEmail->execute([$email, $userId]);
            }
            $joinedAt = substr((string) ($item['joinedAt'] ?? gmdate('Y-m-d')), 0, 10);
            $insertCustomer->execute([
                $customerId, $userId, trim((string) $item['name']), trim((string) $item['phone']),
                trim((string) ($item['email'] ?? '')), $joinedAt,
            ]);
        }
        $insertBike = $pdo->prepare('INSERT INTO bikes (id, model, type, status, station_id) VALUES (?, ?, ?, ?, ?)');
        foreach ($bikes as $item) {
            if (!in_array($item['status'] ?? '', ['available', 'rented', 'maintenance'], true)) {
                throw new InvalidArgumentException('สถานะจักรยานไม่ถูกต้อง');
            }
            $insertBike->execute([$item['id'], $item['model'], $item['type'], $item['status'], $item['stationId']]);
        }
        $insertRental = $pdo->prepare(
            'INSERT INTO rentals (rental_code, customer_id, bike_id, pickup_station_id, return_station_id,
                started_at, due_at, returned_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $rentalIds = [];
        foreach ($rentals as $item) {
            if (!in_array($item['status'] ?? '', ['active', 'returned'], true)) {
                throw new InvalidArgumentException('สถานะรายการเช่าไม่ถูกต้อง');
            }
            $insertRental->execute([
                $item['id'], $item['customerId'], $item['bikeId'], $item['pickupStationId'],
                $item['returnStationId'] ?? null, isoDate($item['startedAt']), isoDate($item['dueAt']),
                isoDate($item['returnedAt'] ?? null), $item['status'],
            ]);
            $rentalIds[$item['id']] = (int) $pdo->lastInsertId();
        }
        $insertPayment = $pdo->prepare(
            'INSERT INTO payments (payment_code, rental_id, amount, rental_fee, late_fee, method, paid_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        foreach ($payments as $item) {
            if (!isset($rentalIds[$item['rentalId']])) {
                throw new InvalidArgumentException('ไม่พบรายการเช่าของการชำระเงิน');
            }
            $insertPayment->execute([
                $item['id'], $rentalIds[$item['rentalId']], $item['amount'], $item['rentalFee'],
                $item['lateFee'], $item['method'], isoDate($item['paidAt']),
            ]);
        }
        $newVersion = incrementStateVersion($pdo);
        $pdo->commit();
        return $newVersion;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($action === 'csrf' && $method === 'GET') {
        $_SESSION['csrf_token'] ??= bin2hex(random_bytes(32));
        respond(['csrfToken' => $_SESSION['csrf_token']]);
    }

    if ($action === 'login' && $method === 'POST') {
        requireCsrf();
        $body = requestBody();
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $password = (string) ($body['password'] ?? '');
        $clientIp = substr((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 0, 45);
        $attemptQuery = db()->prepare(
            'SELECT attempts, locked_until, UNIX_TIMESTAMP(last_attempt_at) AS last_attempt
             FROM login_attempts WHERE email = ? AND client_ip = ?'
        );
        $attemptQuery->execute([$email, $clientIp]);
        $attemptState = $attemptQuery->fetch();
        if ($attemptState && $attemptState['locked_until'] && strtotime($attemptState['locked_until'] . ' UTC') > time()) {
            respond(['error' => 'เข้าสู่ระบบไม่สำเร็จหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่'], 429);
        }
        $statement = db()->prepare('SELECT id, email, password_hash, role FROM users WHERE email = ? AND is_active = 1');
        $statement->execute([$email]);
        $user = $statement->fetch();
        if (!$user || !password_verify($password, $user['password_hash'])) {
            $recentAttempts = $attemptState && (int) $attemptState['last_attempt'] >= time() - 900
                ? (int) $attemptState['attempts'] : 0;
            $attempts = $recentAttempts + 1;
            $lockedUntil = $attempts >= 5 ? gmdate('Y-m-d H:i:s', time() + 900) : null;
            $recordAttempt = db()->prepare(
                'INSERT INTO login_attempts (email, client_ip, attempts, locked_until) VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE attempts = VALUES(attempts), locked_until = VALUES(locked_until)'
            );
            $recordAttempt->execute([$email, $clientIp, $attempts, $lockedUntil]);
            respond(['error' => 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'], 401);
        }
        $clearAttempts = db()->prepare('DELETE FROM login_attempts WHERE email = ? AND client_ip = ?');
        $clearAttempts->execute([$email, $clientIp]);
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['role'] = $user['role'];
        respond(['role' => $user['role']]);
    }

    if ($action === 'register' && $method === 'POST') {
        requireCsrf();
        $body = requestBody();
        $name = trim((string) ($body['name'] ?? ''));
        $phone = trim((string) ($body['phone'] ?? ''));
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $password = (string) ($body['password'] ?? '');
        if ($name === '' || $phone === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 10) {
            respond(['error' => 'กรุณากรอกข้อมูลให้ครบ และตั้งรหัสผ่านอย่างน้อย 10 ตัวอักษร'], 422);
        }
        $pdo = db();
        $pdo->beginTransaction();
        try {
            lockStateVersion($pdo);
            $existingCustomer = $pdo->prepare(
                'SELECT id FROM customers WHERE LOWER(email) = ? AND user_id IS NULL LIMIT 1 FOR UPDATE'
            );
            $existingCustomer->execute([$email]);
            $customerId = $existingCustomer->fetchColumn();
            $user = $pdo->prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'customer')");
            $user->execute([$email, password_hash($password, PASSWORD_DEFAULT)]);
            $userId = (int) $pdo->lastInsertId();
            if ($customerId !== false) {
                $customer = $pdo->prepare(
                    'UPDATE customers SET user_id = ?, name = ?, phone = ?, email = ? WHERE id = ?'
                );
                $customer->execute([$userId, $name, $phone, $email, $customerId]);
            } else {
                $next = (int) $pdo->query(
                    "SELECT COALESCE(MAX(CAST(SUBSTRING(id, 4) AS UNSIGNED)), 0) + 1 FROM customers WHERE id LIKE 'CUS%'"
                )->fetchColumn();
                $customerId = 'CUS' . str_pad((string) $next, 3, '0', STR_PAD_LEFT);
                $customer = $pdo->prepare(
                    'INSERT INTO customers (id, user_id, name, phone, email, joined_at) VALUES (?, ?, ?, ?, ?, UTC_DATE())'
                );
                $customer->execute([$customerId, $userId, $name, $phone, $email]);
            }
            incrementStateVersion($pdo);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ($error instanceof PDOException && $error->getCode() === '23000') {
                respond(['error' => 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบ'], 409);
            }
            throw $error;
        }
        session_regenerate_id(true);
        $_SESSION['user_id'] = $userId;
        $_SESSION['role'] = 'customer';
        respond(['role' => 'customer']);
    }

    if ($action === 'logout' && $method === 'POST') {
        requireCsrf();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
        respond(['ok' => true]);
    }

    if ($action === 'me' && $method === 'GET') {
        $userId = (int) ($_SESSION['user_id'] ?? 0);
        if (!$userId || !isset($_SESSION['role'])) {
            respond(['error' => 'กรุณาเข้าสู่ระบบ'], 401);
        }
        $statement = db()->prepare('SELECT id, email, role FROM users WHERE id = ? AND is_active = 1');
        $statement->execute([$userId]);
        $user = $statement->fetch();
        if (!$user) {
            respond(['error' => 'บัญชีนี้ถูกปิดใช้งาน'], 401);
        }
        $user['customer'] = $user['role'] === 'customer' ? currentCustomer($userId) : null;
        respond(['user' => $user]);
    }

    if ($action === 'bikes' && $method === 'GET') {
        $bikes = db()->query(
            'SELECT b.id, b.model, b.type, b.status, b.station_id AS stationId,
                    s.name AS stationName, s.location AS stationLocation
             FROM bikes b JOIN stations s ON s.id = b.station_id ORDER BY b.id'
        )->fetchAll();
        $stations = db()->query('SELECT id, name, location FROM stations ORDER BY name')->fetchAll();
        respond(['bikes' => $bikes, 'stations' => $stations, 'hourlyRate' => 50, 'lateHourlyRate' => 80]);
    }

    if ($action === 'rentals' && $method === 'GET') {
        $person = currentCustomer(requireRole('customer'));
        $statement = db()->prepare(
            "SELECT r.rental_code AS id, r.bike_id AS bikeId, r.pickup_station_id AS pickupStationId,
                    r.return_station_id AS returnStationId, r.started_at, r.due_at, r.returned_at, r.status,
                    p.amount, p.rental_fee AS rentalFee, p.late_fee AS lateFee, p.method, p.paid_at
             FROM rentals r LEFT JOIN payments p ON p.rental_id = r.id
             WHERE r.customer_id = ? ORDER BY r.id DESC"
        );
        $statement->execute([$person['id']]);
        $rentals = $statement->fetchAll();
        foreach ($rentals as &$rental) {
            $rental['startedAt'] = utcIso($rental['started_at']);
            $rental['dueAt'] = utcIso($rental['due_at']);
            $rental['returnedAt'] = utcIso($rental['returned_at']);
            $rental['amount'] = $rental['amount'] === null ? null : (float) $rental['amount'];
            $rental['rentalFee'] = $rental['rentalFee'] === null ? null : (float) $rental['rentalFee'];
            $rental['lateFee'] = $rental['lateFee'] === null ? null : (float) $rental['lateFee'];
            if ($rental['status'] === 'active') {
                $charges = rentalCharges($rental['started_at'], $rental['due_at']);
                $rental['estimatedAmount'] = $charges['amount'];
                $rental['estimatedRentalFee'] = $charges['rentalFee'];
                $rental['estimatedLateFee'] = $charges['lateFee'];
            }
            unset($rental['started_at'], $rental['due_at'], $rental['returned_at'], $rental['paid_at']);
        }
        unset($rental);
        respond(['rentals' => $rentals]);
    }

    if ($action === 'rent' && $method === 'POST') {
        requireCsrf();
        $person = currentCustomer(requireRole('customer'));
        $body = requestBody();
        $bikeId = trim((string) ($body['bikeId'] ?? ''));
        $stationId = trim((string) ($body['stationId'] ?? ''));
        $hours = filter_var($body['hours'] ?? null, FILTER_VALIDATE_INT);
        if ($bikeId === '' || $stationId === '' || $hours === false || $hours < 1) {
            respond(['error' => 'กรุณาเลือกจักรยาน สถานี และระยะเวลาเช่าให้ถูกต้อง'], 422);
        }
        $pdo = db();
        $pdo->beginTransaction();
        try {
            lockStateVersion($pdo);
            $lockCustomer = $pdo->prepare('SELECT id FROM customers WHERE id = ? FOR UPDATE');
            $lockCustomer->execute([$person['id']]);
            $activeRental = $pdo->prepare("SELECT id FROM rentals WHERE customer_id = ? AND status = 'active' LIMIT 1");
            $activeRental->execute([$person['id']]);
            if ($activeRental->fetch()) {
                $pdo->rollBack();
                respond(['error' => 'คุณมีรายการเช่าที่ยังไม่คืนอยู่แล้ว กรุณาคืนจักรยานก่อน'], 409);
            }
            $availableBike = $pdo->prepare("SELECT id FROM bikes WHERE id = ? AND status = 'available' FOR UPDATE");
            $availableBike->execute([$bikeId]);
            if (!$availableBike->fetch()) {
                $pdo->rollBack();
                respond(['error' => 'จักรยานคันนี้ไม่พร้อมให้เช่าแล้ว กรุณาเลือกคันอื่น'], 409);
            }
            $station = $pdo->prepare('SELECT id FROM stations WHERE id = ?');
            $station->execute([$stationId]);
            if (!$station->fetch()) {
                $pdo->rollBack();
                respond(['error' => 'ไม่พบสถานีที่เลือก'], 422);
            }
            $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
            $startedAt = $now->format('Y-m-d H:i:s');
            $dueAt = $now->modify("+{$hours} hours")->format('Y-m-d H:i:s');
            $insert = $pdo->prepare(
                "INSERT INTO rentals (customer_id, bike_id, pickup_station_id, started_at, due_at, status)
                 VALUES (?, ?, ?, ?, ?, 'active')"
            );
            $insert->execute([$person['id'], $bikeId, $stationId, $startedAt, $dueAt]);
            $rentalNumber = (int) $pdo->lastInsertId();
            $rentalCode = 'RNT-W' . str_pad((string) $rentalNumber, 4, '0', STR_PAD_LEFT);
            $updateRental = $pdo->prepare('UPDATE rentals SET rental_code = ? WHERE id = ?');
            $updateRental->execute([$rentalCode, $rentalNumber]);
            $updateBike = $pdo->prepare("UPDATE bikes SET status = 'rented', station_id = ? WHERE id = ?");
            $updateBike->execute([$stationId, $bikeId]);
            incrementStateVersion($pdo);
            $pdo->commit();
            respond(['ok' => true, 'rentalId' => $rentalCode]);
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }
    }

    if ($action === 'return' && $method === 'POST') {
        requireCsrf();
        $person = currentCustomer(requireRole('customer'));
        $body = requestBody();
        $rentalCode = trim((string) ($body['rentalId'] ?? ''));
        $stationId = trim((string) ($body['stationId'] ?? ''));
        $paymentMethod = (string) ($body['paymentMethod'] ?? '');
        $quotedAmount = filter_var($body['quotedAmount'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $paymentMethods = [
            'cash' => 'จำลอง - เงินสด',
            'transfer' => 'จำลอง - โอนเงิน',
            'card' => 'จำลอง - บัตร',
        ];
        if ($rentalCode === '' || $stationId === '' || !isset($paymentMethods[$paymentMethod]) || $quotedAmount === false) {
            respond(['error' => 'ข้อมูลการคืนรถหรือการชำระเงินไม่ถูกต้อง'], 422);
        }

        $pdo = db();
        $pdo->beginTransaction();
        try {
            lockStateVersion($pdo);
            $rentalQuery = $pdo->prepare(
                "SELECT id, bike_id, started_at, due_at FROM rentals
                 WHERE rental_code = ? AND customer_id = ? AND status = 'active' FOR UPDATE"
            );
            $rentalQuery->execute([$rentalCode, $person['id']]);
            $rental = $rentalQuery->fetch();
            if (!$rental) {
                $pdo->rollBack();
                respond(['error' => 'ไม่พบรายการเช่าที่ยังดำเนินการอยู่'], 409);
            }

            $stationQuery = $pdo->prepare('SELECT id FROM stations WHERE id = ?');
            $stationQuery->execute([$stationId]);
            if (!$stationQuery->fetch()) {
                $pdo->rollBack();
                respond(['error' => 'ไม่พบสถานีคืนที่เลือก'], 422);
            }

            $returnedAt = new DateTimeImmutable('now', new DateTimeZone('UTC'));
            $charges = rentalCharges($rental['started_at'], $rental['due_at'], $returnedAt);
            if ($quotedAmount !== $charges['amount']) {
                $pdo->rollBack();
                respond([
                    'error' => 'ยอดประมาณการเปลี่ยนแล้ว กรุณาตรวจสอบยอดใหม่และยืนยันอีกครั้ง',
                    'amount' => $charges['amount'],
                    'rentalFee' => $charges['rentalFee'],
                    'lateFee' => $charges['lateFee'],
                ], 409);
            }

            $updateRental = $pdo->prepare(
                "UPDATE rentals SET return_station_id = ?, returned_at = ?, status = 'returned'
                 WHERE id = ? AND customer_id = ? AND status = 'active'"
            );
            $updateRental->execute([
                $stationId, $returnedAt->format('Y-m-d H:i:s'), $rental['id'], $person['id'],
            ]);
            if ($updateRental->rowCount() !== 1) {
                $pdo->rollBack();
                respond(['error' => 'รายการเช่านี้ถูกดำเนินการไปแล้ว กรุณาโหลดข้อมูลใหม่'], 409);
            }

            $updateBike = $pdo->prepare(
                "UPDATE bikes SET status = 'available', station_id = ? WHERE id = ? AND status = 'rented'"
            );
            $updateBike->execute([$stationId, $rental['bike_id']]);
            if ($updateBike->rowCount() !== 1) {
                throw new RuntimeException('สถานะจักรยานไม่ตรงกับรายการเช่า');
            }

            $paymentCode = 'PAY-C' . str_pad((string) $rental['id'], 10, '0', STR_PAD_LEFT);
            $payment = $pdo->prepare(
                'INSERT INTO payments (payment_code, rental_id, amount, rental_fee, late_fee, method, paid_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            $payment->execute([
                $paymentCode, $rental['id'], $charges['amount'], $charges['rentalFee'],
                $charges['lateFee'], $paymentMethods[$paymentMethod], $returnedAt->format('Y-m-d H:i:s'),
            ]);
            $newVersion = incrementStateVersion($pdo);
            $pdo->commit();
            respond([
                'ok' => true,
                'rentalId' => $rentalCode,
                'paymentId' => $paymentCode,
                'amount' => $charges['amount'],
                'rentalFee' => $charges['rentalFee'],
                'lateFee' => $charges['lateFee'],
                'version' => $newVersion,
            ]);
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }
    }

    if ($action === 'state' && $method === 'GET') {
        requireRole('admin');
        $pdo = db();
        $pdo->beginTransaction();
        try {
            lockStateVersion($pdo);
            $state = appState();
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }
        respond($state);
    }

    if ($action === 'state' && $method === 'PUT') {
        requireRole('admin');
        requireCsrf();
        $body = requestBody();
        $expectedVersion = filter_var($body['expectedVersion'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
        if (!isset($body['state']) || !is_array($body['state']) || $expectedVersion === false) {
            respond(['error' => 'รูปแบบข้อมูลไม่ถูกต้อง'], 422);
        }
        $newVersion = saveAppState($body['state'], $expectedVersion);
        respond(['ok' => true, 'version' => $newVersion]);
    }

    respond(['error' => 'ไม่พบ API ที่ร้องขอ'], 404);
} catch (StateConflictException $error) {
    respond(['error' => $error->getMessage()], 409);
} catch (InvalidArgumentException $error) {
    respond(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('Pandee API error: ' . $error->getMessage());
    respond(['error' => 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง'], 500);
}
