-- Cash Flow / Project-S database schema (MySQL 8+)
-- Run through `npm run db:init` or import manually into the database named in .env (DB_NAME).

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS short_sleeve_measurements;
DROP TABLE IF EXISTS long_sleeve_measurements;
DROP TABLE IF EXISTS pants_measurements;
DROP TABLE IF EXISTS chats;
DROP TABLE IF EXISTS cashflow_ledger;
DROP TABLE IF EXISTS post_likes;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS posts;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS password_resets;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS customers;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  phone_number VARCHAR(30),
  sets INT NOT NULL DEFAULT 1,
  remarks TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE = InnoDB;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('manager', 'customer') NOT NULL DEFAULT 'customer',
  customer_id INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE password_resets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  email VARCHAR(255) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_password_resets_token (token_hash),
  INDEX idx_password_resets_user (user_id),
  CONSTRAINT fk_password_resets_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  order_name VARCHAR(100) NOT NULL,
  order_type VARCHAR(100) NOT NULL,
  fabric_type VARCHAR(100),
  status ENUM('pending', 'measuring', 'sewing', 'ready', 'released') NOT NULL DEFAULT 'pending',
  photo_path VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE short_sleeve_measurements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  shoulder VARCHAR(50),
  sleeve_length VARCHAR(50),
  sleeve_opening VARCHAR(50),
  arm_hole VARCHAR(50),
  length VARCHAR(50),
  bust VARCHAR(50),
  waist_line VARCHAR(50),
  hips VARCHAR(50),
  collar VARCHAR(50),
  CONSTRAINT fk_short_sleeve_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE long_sleeve_measurements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  shoulder VARCHAR(50),
  sleeve_length VARCHAR(50),
  cuff VARCHAR(50),
  arm_hole VARCHAR(50),
  length VARCHAR(50),
  bust VARCHAR(50),
  waist_line VARCHAR(50),
  hips VARCHAR(50),
  collar VARCHAR(50),
  CONSTRAINT fk_long_sleeve_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE pants_measurements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  crotch VARCHAR(50),
  length VARCHAR(50),
  waist_line VARCHAR(50),
  hips VARCHAR(50),
  thigh VARCHAR(50),
  knee VARCHAR(50),
  bottom VARCHAR(50),
  CONSTRAINT fk_pants_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE cashflow_ledger (
  id INT AUTO_INCREMENT PRIMARY KEY,
  initial_val DECIMAL(12, 2) NOT NULL DEFAULT 0,
  entry_date DATE NOT NULL,
  description VARCHAR(255),
  amount_in DECIMAL(12, 2) NOT NULL DEFAULT 0,
  amount_out DECIMAL(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE = InnoDB;

CREATE TABLE chats (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  sender ENUM('manager', 'customer') NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chats_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE posts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  post_type ENUM('announcement', 'new_design', 'promo', 'tip') NOT NULL DEFAULT 'announcement',
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  photo_path VARCHAR(255),
  status ENUM('draft', 'scheduled', 'published') NOT NULL DEFAULT 'draft',
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  notify_customers TINYINT(1) NOT NULL DEFAULT 0,
  likes INT NOT NULL DEFAULT 0,
  scheduled_at DATETIME NULL,
  published_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE = InnoDB;

CREATE TABLE post_likes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  post_id INT NOT NULL,
  customer_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_post_customer (post_id, customer_id),
  CONSTRAINT fk_post_likes_post
    FOREIGN KEY (post_id) REFERENCES posts (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_post_likes_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  audience ENUM('manager', 'customer') NOT NULL,
  customer_id INT NULL,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(500) NOT NULL,
  link_tab VARCHAR(30),
  link_id INT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;
