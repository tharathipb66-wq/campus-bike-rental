<?php
declare(strict_types=1);

function db(): PDO
{
    static $connection = null;
    if ($connection instanceof PDO) {
        return $connection;
    }

    $host = getenv('DB_HOST') ?: '127.0.0.1';
    $port = getenv('DB_PORT') ?: '3306';
    $name = getenv('DB_NAME') ?: 'campus_bike';
    $user = getenv('DB_USER') ?: 'root';
    $password = getenv('DB_PASSWORD') ?: '';
    $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];
    $sslCa = getenv('DB_SSL_CA');
    if ($sslCa) {
        $options[PDO::MYSQL_ATTR_SSL_CA] = $sslCa;
        $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = true;
    }
    $connection = new PDO($dsn, $user, $password, $options);
    return $connection;
}

final class DatabaseSessionHandler implements SessionHandlerInterface
{
    public function open(string $path, string $name): bool
    {
        return true;
    }

    public function close(): bool
    {
        return true;
    }

    public function read(string $id): string|false
    {
        $statement = db()->prepare(
            'SELECT session_data FROM app_sessions WHERE session_id = ? AND expires_at > UTC_TIMESTAMP()'
        );
        $statement->execute([$id]);
        $data = $statement->fetchColumn();
        return $data === false ? '' : (string) $data;
    }

    public function write(string $id, string $data): bool
    {
        $expiresAt = gmdate('Y-m-d H:i:s', time() + (int) ini_get('session.gc_maxlifetime'));
        $statement = db()->prepare(
            'INSERT INTO app_sessions (session_id, session_data, expires_at) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE session_data = VALUES(session_data), expires_at = VALUES(expires_at)'
        );
        return $statement->execute([$id, $data, $expiresAt]);
    }

    public function destroy(string $id): bool
    {
        $statement = db()->prepare('DELETE FROM app_sessions WHERE session_id = ?');
        return $statement->execute([$id]);
    }

    public function gc(int $maxLifetime): int|false
    {
        $statement = db()->prepare('DELETE FROM app_sessions WHERE expires_at <= UTC_TIMESTAMP()');
        $statement->execute();
        return $statement->rowCount();
    }
}

if (session_status() !== PHP_SESSION_ACTIVE) {
    $forwardedProto = strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));
    $isHttps = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || $forwardedProto === 'https';
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_set_save_handler(new DatabaseSessionHandler(), true);
    session_start();
}
