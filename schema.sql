CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'customer') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  email VARCHAR(190) NOT NULL DEFAULT '',
  joined_at DATE NOT NULL,
  CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stations (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  location VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bikes (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  model VARCHAR(120) NOT NULL,
  type VARCHAR(120) NOT NULL,
  status ENUM('available', 'rented', 'maintenance') NOT NULL DEFAULT 'available',
  station_id VARCHAR(24) NOT NULL,
  CONSTRAINT fk_bikes_station FOREIGN KEY (station_id) REFERENCES stations(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rentals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rental_code VARCHAR(24) NULL UNIQUE,
  customer_id VARCHAR(24) NOT NULL,
  bike_id VARCHAR(24) NOT NULL,
  pickup_station_id VARCHAR(24) NOT NULL,
  return_station_id VARCHAR(24) NULL,
  started_at DATETIME NOT NULL,
  due_at DATETIME NOT NULL,
  returned_at DATETIME NULL,
  status ENUM('active', 'returned') NOT NULL DEFAULT 'active',
  CONSTRAINT fk_rentals_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_rentals_bike FOREIGN KEY (bike_id) REFERENCES bikes(id),
  CONSTRAINT fk_rentals_pickup FOREIGN KEY (pickup_station_id) REFERENCES stations(id),
  CONSTRAINT fk_rentals_return FOREIGN KEY (return_station_id) REFERENCES stations(id),
  INDEX idx_rentals_customer_status (customer_id, status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_code VARCHAR(24) NOT NULL UNIQUE,
  rental_id BIGINT UNSIGNED NOT NULL UNIQUE,
  amount DECIMAL(10,2) NOT NULL,
  rental_fee DECIMAL(10,2) NOT NULL,
  late_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  method VARCHAR(40) NOT NULL,
  paid_at DATETIME NOT NULL,
  CONSTRAINT fk_payments_rental FOREIGN KEY (rental_id) REFERENCES rentals(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
  setting_value BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_attempts (
  email VARCHAR(190) NOT NULL,
  client_ip VARCHAR(45) NOT NULL,
  attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_attempt_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (email, client_ip)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_sessions (
  session_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  session_data MEDIUMBLOB NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX idx_sessions_expiry (expires_at)
) ENGINE=InnoDB;

INSERT IGNORE INTO app_settings (setting_key, setting_value) VALUES ('state_version', 0);

INSERT IGNORE INTO stations (id, name, location) VALUES
  ('ST01', 'ประตูมหาวิทยาลัย', 'ทางเข้าหลัก · ประตู 1'),
  ('ST02', 'อาคารเรียนรวม', 'ลานด้านหน้าอาคารเรียนรวม'),
  ('ST03', 'หอสมุดกลาง', 'ด้านข้างหอสมุดกลาง');

INSERT IGNORE INTO bikes (id, model, type, status, station_id) VALUES
  ('BK-001', 'City Bike', 'จักรยานทั่วไป', 'available', 'ST01'),
  ('BK-002', 'City Bike', 'จักรยานทั่วไป', 'rented', 'ST02'),
  ('BK-003', 'Mountain X2', 'จักรยานเสือภูเขา', 'available', 'ST02'),
  ('BK-004', 'City Bike', 'จักรยานทั่วไป', 'available', 'ST03'),
  ('BK-005', 'Urban Lite', 'จักรยานซิตี้', 'maintenance', 'ST01'),
  ('BK-006', 'Mountain X2', 'จักรยานเสือภูเขา', 'available', 'ST03'),
  ('BK-007', 'City Bike', 'จักรยานทั่วไป', 'available', 'ST01'),
  ('BK-008', 'Urban Lite', 'จักรยานซิตี้', 'available', 'ST02');

INSERT IGNORE INTO customers (id, name, phone, email, joined_at) VALUES
  ('CUS001', 'กานต์พิชชา สุขใจ', '081-234-5678', 'kanpitcha@university.ac.th', '2025-02-10'),
  ('CUS002', 'ณัฐวุฒิ ใจดี', '089-345-6789', 'nattawut@university.ac.th', '2025-02-12'),
  ('CUS003', 'พิมพ์ชนก แสงทอง', '086-456-7890', 'pimchanok@university.ac.th', '2025-02-15'),
  ('CUS004', 'ธนกฤต วัฒนชัย', '092-567-8901', 'thanakrit@university.ac.th', '2025-02-18');

INSERT IGNORE INTO rentals
  (rental_code, customer_id, bike_id, pickup_station_id, started_at, due_at, status)
VALUES
  ('RNT-0001', 'CUS002', 'BK-002', 'ST02', UTC_TIMESTAMP() - INTERVAL 30 MINUTE,
   UTC_TIMESTAMP() + INTERVAL 90 MINUTE, 'active');
