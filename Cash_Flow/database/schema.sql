-- Cash Flow / Project-S database schema (PostgreSQL 14+)
-- Run through `npm run db:init` or import manually into the database named in .env (DB_NAME).

DROP TABLE IF EXISTS short_sleeve_measurements CASCADE;
DROP TABLE IF EXISTS long_sleeve_measurements CASCADE;
DROP TABLE IF EXISTS pants_measurements CASCADE;
DROP TABLE IF EXISTS chats CASCADE;
DROP TABLE IF EXISTS cashflow_ledger CASCADE;
DROP TABLE IF EXISTS post_likes CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS posts CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS password_resets CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS customers CASCADE;

CREATE TABLE customers (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  phone_number VARCHAR(30),
  sets INT NOT NULL DEFAULT 1,
  remarks TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('manager', 'customer')),
  customer_id INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
);

CREATE TABLE password_resets (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL,
  email VARCHAR(255) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_password_resets_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
);

CREATE INDEX idx_password_resets_token ON password_resets (token_hash);
CREATE INDEX idx_password_resets_user ON password_resets (user_id);

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL,
  order_name VARCHAR(100) NOT NULL,
  order_type VARCHAR(100) NOT NULL,
  fabric_type VARCHAR(100),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'measuring', 'sewing', 'ready', 'released')),
  photo_path VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
);

CREATE TABLE short_sleeve_measurements (
  id SERIAL PRIMARY KEY,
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
);

CREATE TABLE long_sleeve_measurements (
  id SERIAL PRIMARY KEY,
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
);

CREATE TABLE pants_measurements (
  id SERIAL PRIMARY KEY,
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
);

CREATE TABLE cashflow_ledger (
  id SERIAL PRIMARY KEY,
  initial_val DECIMAL(12, 2) NOT NULL DEFAULT 0,
  entry_date DATE NOT NULL,
  description VARCHAR(255),
  amount_in DECIMAL(12, 2) NOT NULL DEFAULT 0,
  amount_out DECIMAL(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE chats (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL,
  sender VARCHAR(20) NOT NULL CHECK (sender IN ('manager', 'customer')),
  message TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_chats_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
);

CREATE TABLE posts (
  id SERIAL PRIMARY KEY,
  post_type VARCHAR(30) NOT NULL DEFAULT 'announcement' CHECK (post_type IN ('announcement', 'new_design', 'promo', 'tip')),
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  photo_path VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'published')),
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  notify_customers BOOLEAN NOT NULL DEFAULT FALSE,
  likes INT NOT NULL DEFAULT 0,
  scheduled_at TIMESTAMP NULL,
  published_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE post_likes (
  id SERIAL PRIMARY KEY,
  post_id INT NOT NULL,
  customer_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_post_customer UNIQUE (post_id, customer_id),
  CONSTRAINT fk_post_likes_post
    FOREIGN KEY (post_id) REFERENCES posts (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_post_likes_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
);

CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  audience VARCHAR(20) NOT NULL CHECK (audience IN ('manager', 'customer')),
  customer_id INT NULL,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(500) NOT NULL,
  link_tab VARCHAR(30),
  link_id INT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE CASCADE
);
