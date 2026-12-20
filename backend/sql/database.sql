-- ============================================================
-- Database: toko_kue_maman
-- Aplikasi Kasir & Penitipan Barang Toko Kue Maman
-- ============================================================

CREATE DATABASE IF NOT EXISTS toko_kue_maman
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE toko_kue_maman;

-- 1. Users / Karyawan
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin', 'kasir') NOT NULL DEFAULT 'kasir',
  shift_default ENUM('Shift 1 (Pagi)', 'Shift 2 (Sore)') NOT NULL DEFAULT 'Shift 1 (Pagi)',
  phone VARCHAR(30) DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 2. Shifts (Buka / Tutup Shift Kasir)
CREATE TABLE IF NOT EXISTS shifts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  shift_name ENUM('Shift 1 (Pagi)', 'Shift 2 (Sore)') NOT NULL,
  opened_at DATETIME NOT NULL,
  closed_at DATETIME DEFAULT NULL,
  opening_cash DECIMAL(15, 2) NOT NULL DEFAULT 0,
  closing_cash DECIMAL(15, 2) DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  status ENUM('open', 'closed') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_shifts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
);

-- 3. Consignors (Penitip Kue)
CREATE TABLE IF NOT EXISTS consignors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  address TEXT DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 4. Products (Produk Buatan Sendiri & Kue Titipan)
CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  category ENUM('Kue Basah', 'Kue Kering', 'Minuman / Es Cup', 'Lainnya') NOT NULL DEFAULT 'Kue Basah',
  product_type ENUM('titipan', 'buatan_sendiri') NOT NULL DEFAULT 'titipan',
  consignor_id INT DEFAULT NULL,
  cost_price DECIMAL(15, 2) NOT NULL DEFAULT 0 COMMENT 'Harga setor ke penitip / HPP modal',
  sell_price DECIMAL(15, 2) NOT NULL DEFAULT 0 COMMENT 'Harga jual ke pembeli',
  stock INT NOT NULL DEFAULT 0,
  unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
  image_url VARCHAR(255) DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_consignor FOREIGN KEY (consignor_id) REFERENCES consignors(id) ON DELETE SET NULL
);

-- 5. Consignments (Header Setoran Penitipan Kue)
CREATE TABLE IF NOT EXISTS consignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  consignment_code VARCHAR(50) NOT NULL UNIQUE,
  consignor_id INT NOT NULL,
  consignment_date DATE NOT NULL,
  shift_name ENUM('Shift 1 (Pagi)', 'Shift 2 (Sore)') NOT NULL DEFAULT 'Shift 1 (Pagi)',
  status ENUM('active', 'settled') NOT NULL DEFAULT 'active',
  payment_status ENUM('unpaid', 'paid') NOT NULL DEFAULT 'unpaid',
  paid_at DATETIME DEFAULT NULL,
  total_titip_qty INT NOT NULL DEFAULT 0,
  total_sold_qty INT NOT NULL DEFAULT 0,
  total_returned_qty INT NOT NULL DEFAULT 0,
  total_payout DECIMAL(15, 2) NOT NULL DEFAULT 0 COMMENT 'Total hak penitip',
  total_store_profit DECIMAL(15, 2) NOT NULL DEFAULT 0 COMMENT 'Total keuntungan toko',
  notes TEXT DEFAULT NULL,
  created_by INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_consignments_consignor FOREIGN KEY (consignor_id) REFERENCES consignors(id) ON DELETE RESTRICT,
  CONSTRAINT fk_consignments_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- 6. Consignment Items (Detail Kue yang Dititipkan - bisa 5+ macam per penitip)
CREATE TABLE IF NOT EXISTS consignment_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  consignment_id INT NOT NULL,
  product_id INT NOT NULL,
  qty_in INT NOT NULL DEFAULT 0,
  qty_sold INT NOT NULL DEFAULT 0,
  qty_returned INT NOT NULL DEFAULT 0,
  cost_price DECIMAL(15, 2) NOT NULL DEFAULT 0,
  sell_price DECIMAL(15, 2) NOT NULL DEFAULT 0,
  subtotal_payout DECIMAL(15, 2) NOT NULL DEFAULT 0,
  subtotal_profit DECIMAL(15, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_citems_consignment FOREIGN KEY (consignment_id) REFERENCES consignments(id) ON DELETE CASCADE,
  CONSTRAINT fk_citems_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
);

-- 7. Transactions (Header Transaksi Kasir)
CREATE TABLE IF NOT EXISTS transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(50) NOT NULL UNIQUE,
  transaction_date DATETIME NOT NULL,
  shift_id INT DEFAULT NULL,
  shift_name ENUM('Shift 1 (Pagi)', 'Shift 2 (Sore)') NOT NULL DEFAULT 'Shift 1 (Pagi)',
  cashier_id INT DEFAULT NULL,
  cashier_name VARCHAR(100) NOT NULL,
  payment_method ENUM('Tunai', 'QRIS', 'Transfer') NOT NULL DEFAULT 'Tunai',
  subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0,
  discount DECIMAL(15, 2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
  paid_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
  change_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
  notes TEXT DEFAULT NULL,
  status ENUM('completed', 'cancelled') NOT NULL DEFAULT 'completed',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tx_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE SET NULL,
  CONSTRAINT fk_tx_cashier FOREIGN KEY (cashier_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 8. Transaction Items (Detail Item Transaksi)
CREATE TABLE IF NOT EXISTS transaction_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT NOT NULL,
  product_id INT NOT NULL,
  product_name VARCHAR(150) NOT NULL,
  product_type ENUM('titipan', 'buatan_sendiri') NOT NULL,
  consignor_id INT DEFAULT NULL,
  consignor_name VARCHAR(120) DEFAULT NULL,
  consignment_item_id INT DEFAULT NULL,
  qty INT NOT NULL DEFAULT 1,
  cost_price DECIMAL(15, 2) NOT NULL DEFAULT 0,
  sell_price DECIMAL(15, 2) NOT NULL DEFAULT 0,
  subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0,
  profit DECIMAL(15, 2) NOT NULL DEFAULT 0,
  CONSTRAINT fk_txitems_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
  CONSTRAINT fk_txitems_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
);

-- 9. Store Settings (Pengaturan Toko & Struk Thermal)
CREATE TABLE IF NOT EXISTS store_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  store_name VARCHAR(120) NOT NULL DEFAULT 'Toko Kue Maman',
  store_address TEXT DEFAULT NULL,
  store_phone VARCHAR(30) DEFAULT NULL,
  receipt_footer VARCHAR(255) DEFAULT 'Terima kasih sudah berbelanja!',
  printer_paper_width ENUM('58mm', '80mm') NOT NULL DEFAULT '58mm',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ============================================================
-- SAMPLE DATA
-- ============================================================

-- Users: 1 Owner/Admin + 2 Karyawan Shift (Password: admin123 / kasir123)
INSERT INTO users (name, username, password, role, shift_default, phone, is_active) VALUES
('Cecep Maman (Owner)', 'admin', '$2a$10$u9RFI8k2m8cXcTqvQRs7ZegW0Xb3QBP.Jltvcwc9OshV6sEgxA2va', 'admin', 'Shift 1 (Pagi)', '081343830100', 1),
('Siti Rahma (Kasir Pagi)', 'kasir1', '$2a$10$.SIm0n7tTOWGciuxt/1StewR5m4bNQkwY3xAw7Po/SCXu1HUQsoMu', 'kasir', 'Shift 1 (Pagi)', '081234567801', 1),
('Budi Santoso (Kasir Sore)', 'kasir2', '$2a$10$.SIm0n7tTOWGciuxt/1StewR5m4bNQkwY3xAw7Po/SCXu1HUQsoMu', 'kasir', 'Shift 2 (Sore)', '081234567802', 1);

-- Store Settings
INSERT INTO store_settings (store_name, store_address, store_phone, receipt_footer, printer_paper_width) VALUES
('Toko Kue Maman', 'Jl. Raya Pasar Kue No. 12, Bandung', '0813-4383-0100', 'Terima kasih telah berbelanja! Kue segar setiap hari.', '58mm');

-- Consignors (Penitip)
INSERT INTO consignors (name, phone, address, notes, is_active) VALUES
('Ibu Ani (Kue Basah)', '081222333441', 'Jl. Melati No. 5', 'Titip pagi jam 06.00 (5 macam kue)', 1),
('Bu Dewi (Kue Kering)', '081222333442', 'Jl. Kenanga No. 18', 'Titip kue kering toples & kemasan', 1),
('Pak Hendra (Gorengan & Kue)', '081222333443', 'Jl. Mawar No. 9', 'Titip risoles, pastel, dan lemper', 1);

-- Products: Buatan Sendiri (Es Cup) + Kue Basah & Kering Titipan
INSERT INTO products (code, name, category, product_type, consignor_id, cost_price, sell_price, stock, unit, is_active) VALUES
-- Produk Buatan Sendiri (Es Cup)
('ESC-001', 'Es Cup Cokelat Susu', 'Minuman / Es Cup', 'buatan_sendiri', NULL, 2500, 5000, 50, 'cup', 1),
('ESC-002', 'Es Cup Mangga Segar', 'Minuman / Es Cup', 'buatan_sendiri', NULL, 2500, 5000, 45, 'cup', 1),
('ESC-003', 'Es Cup Teh Tarik', 'Minuman / Es Cup', 'buatan_sendiri', NULL, 2000, 4000, 40, 'cup', 1),
('ESC-004', 'Es Cup Cappucino Cincau', 'Minuman / Es Cup', 'buatan_sendiri', NULL, 3000, 6000, 35, 'cup', 1),

-- Titipan Ibu Ani (5 macam kue basah)
('KBA-001', 'Kue Lumpur Kentang', 'Kue Basah', 'titipan', 1, 2000, 3000, 20, 'pcs', 1),
('KBA-002', 'Klepon Gula Merah', 'Kue Basah', 'titipan', 1, 2000, 3000, 25, 'pack', 1),
('KBA-003', 'Dadar Gulung Kelapa', 'Kue Basah', 'titipan', 1, 1800, 2500, 20, 'pcs', 1),
('KBA-004', 'Kue Lapis Tepung Beras', 'Kue Basah', 'titipan', 1, 2000, 3000, 15, 'pcs', 1),
('KBA-005', 'Onde-Onde Wijien', 'Kue Basah', 'titipan', 1, 1500, 2500, 20, 'pcs', 1),

-- Titipan Bu Dewi (Kue Kering)
('KKR-001', 'Nastar Wisman Mini', 'Kue Kering', 'titipan', 2, 12000, 16000, 10, 'box', 1),
('KKR-002', 'Kastengel Keju Edam', 'Kue Kering', 'titipan', 2, 14000, 18500, 8, 'box', 1),
('KKR-003', 'Putri Salju Pandan', 'Kue Kering', 'titipan', 2, 11000, 15000, 12, 'box', 1),

-- Titipan Pak Hendra
('KBA-006', 'Risoles Mayo Smoked Beef', 'Kue Basah', 'titipan', 3, 2500, 3500, 25, 'pcs', 1),
('KBA-007', 'Pastel Ayam Telur', 'Kue Basah', 'titipan', 3, 2500, 3500, 20, 'pcs', 1),
('KBA-008', 'Lemper Ayam Bakar', 'Kue Basah', 'titipan', 3, 2500, 3500, 20, 'pcs', 1);

-- Sample Consignment Hari Ini (Ibu Ani titip 5 macam kue)
INSERT INTO consignments (consignment_code, consignor_id, consignment_date, shift_name, status, payment_status, total_titip_qty, total_sold_qty, total_returned_qty, total_payout, total_store_profit, notes, created_by) VALUES
('TTP-20261220-001', 1, CURDATE(), 'Shift 1 (Pagi)', 'active', 'unpaid', 100, 12, 0, 23200, 11800, 'Titipan pagi 5 macam kue basah Ibu Ani', 2);

INSERT INTO consignment_items (consignment_id, product_id, qty_in, qty_sold, qty_returned, cost_price, sell_price, subtotal_payout, subtotal_profit) VALUES
(1, 5, 20, 4, 0, 2000, 3000, 8000, 4000),
(1, 6, 25, 3, 0, 2000, 3000, 6000, 3000),
(1, 7, 20, 2, 0, 1800, 2500, 3600, 1400),
(1, 8, 15, 1, 0, 2000, 3000, 2000, 1000),
(1, 9, 20, 2, 0, 1500, 2500, 3000, 2000);

-- Sample Shift
INSERT INTO shifts (user_id, shift_name, opened_at, opening_cash, status, notes) VALUES
(2, 'Shift 1 (Pagi)', NOW(), 200000, 'open', 'Modal awal laci kasir pagi');

-- Sample Transaction
INSERT INTO transactions (invoice_number, transaction_date, shift_id, shift_name, cashier_id, cashier_name, payment_method, subtotal, discount, total_amount, paid_amount, change_amount, status) VALUES
('INV-20261220-0001', NOW(), 1, 'Shift 1 (Pagi)', 2, 'Siti Rahma (Kasir Pagi)', 'Tunai', 22000, 0, 22000, 50000, 28000, 'completed');

INSERT INTO transaction_items (transaction_id, product_id, product_name, product_type, consignor_id, consignor_name, consignment_item_id, qty, cost_price, sell_price, subtotal, profit) VALUES
(1, 1, 'Es Cup Cokelat Susu', 'buatan_sendiri', NULL, NULL, NULL, 2, 2500, 5000, 10000, 5000),
(1, 5, 'Kue Lumpur Kentang', 'titipan', 1, 'Ibu Ani (Kue Basah)', 1, 4, 2000, 3000, 12000, 4000);
