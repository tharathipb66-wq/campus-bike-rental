<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$email = strtolower(trim((string) (getenv('ADMIN_EMAIL') ?: ($argv[1] ?? ''))));
if ($email === '') {
    fwrite(STDOUT, "Admin email: ");
    $email = strtolower(trim((string) fgets(STDIN)));
}
$password = (string) (getenv('ADMIN_PASSWORD') ?: '');
if ($password === '') {
    fwrite(STDOUT, "Admin password (at least 12 characters): ");
    $password = trim((string) fgets(STDIN));
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 12) {
    fwrite(STDERR, "Invalid email or password. Use a password of at least 12 characters.\n");
    exit(1);
}

$statement = db()->prepare("INSERT INTO users (email, password_hash, role) VALUES (:email, :password_hash, 'admin')");
try {
    $statement->execute(['email' => $email, 'password_hash' => password_hash($password, PASSWORD_DEFAULT)]);
    fwrite(STDOUT, "Admin account created.\n");
} catch (PDOException $error) {
    if ($error->getCode() === '23000') {
        fwrite(STDERR, "That email already has an account.\n");
        exit(1);
    }
    throw $error;
}
