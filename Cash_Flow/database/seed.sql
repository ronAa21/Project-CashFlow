-- Demo data for portfolio / local development.
-- Demo accounts (passwords are bcrypt-hashed):
--   Manager:  manager@cashflow.local      / Manager123!
--   Customer: maria.santos@example.com    / Customer123!
--   Customer: james.cruz@example.com      / Customer123!
--   ana.reyes@example.com has no user account yet (use the signup page to try the manager-added-customer flow).

INSERT INTO customers (id, full_name, email, phone_number, sets, remarks, created_at) VALUES
  (1, 'Maria Santos', 'maria.santos@example.com', '0917-555-0101', 2, 'Prefers a relaxed fit on the sleeves.', NOW() - INTERVAL 10 DAY),
  (2, 'James Cruz', 'james.cruz@example.com', '0917-555-0102', 1, 'Company uniform for the front desk team.', NOW() - INTERVAL 4 DAY),
  (3, 'Ana Reyes', 'ana.reyes@example.com', '0917-555-0103', 3, 'Team uniforms for the upcoming event.', NOW() - INTERVAL 1 DAY);

INSERT INTO users (id, email, password_hash, role, customer_id) VALUES
  (1, 'manager@cashflow.local', '$2b$10$.et4YYl6g58y01GYPFWUsOHBzoNWcBN1YoBPC5hy/StLTVWQr67u6', 'manager', NULL),
  (2, 'maria.santos@example.com', '$2b$10$AsSQGAOai1hUF0wAgR.JnupIth4KSoLHOrpfV/kIegxPUn8eczkb.', 'customer', 1),
  (3, 'james.cruz@example.com', '$2b$10$AsSQGAOai1hUF0wAgR.JnupIth4KSoLHOrpfV/kIegxPUn8eczkb.', 'customer', 2);

INSERT INTO orders (id, customer_id, order_name, order_type, fabric_type, status, created_at) VALUES
  (1, 1, 'short_sleeve', 'short_sleeve', 'Cotton blend', 'sewing', NOW() - INTERVAL 5 DAY),
  (2, 1, 'pants', 'pants', 'Polyester', 'measuring', NOW() - INTERVAL 1 DAY),
  (3, 2, 'long_sleeve', 'long_sleeve', 'Linen', 'ready', NOW() - INTERVAL 2 DAY),
  (4, 3, 'short_sleeve', 'short_sleeve', 'Cotton', 'pending', NOW() - INTERVAL 1 HOUR);

INSERT INTO short_sleeve_measurements (order_id, shoulder, sleeve_length, sleeve_opening, arm_hole, length, bust, waist_line, hips, collar) VALUES
  (1, '15', '8', '6.5', '8.5', '26', '36', '30', '38', '14.5'),
  (4, '14.5', '7.5', '6', '8', '25', '34', '28', '36', '14');

INSERT INTO long_sleeve_measurements (order_id, shoulder, sleeve_length, cuff, arm_hole, length, bust, waist_line, hips, collar) VALUES
  (3, '16', '23', '9', '9', '27', '40', '33', '41', '15');

INSERT INTO pants_measurements (order_id, crotch, length, waist_line, hips, thigh, knee, bottom) VALUES
  (2, '11', '38', '31', '39', '22', '16', '14');

INSERT INTO cashflow_ledger (initial_val, entry_date, description, amount_in, amount_out) VALUES
  (5000.00, CURDATE() - INTERVAL 10 DAY, 'Starting capital', 0, 0),
  (5000.00, CURDATE() - INTERVAL 9 DAY, 'Fabric supplier - cotton blend', 0, 1200.00),
  (5000.00, CURDATE() - INTERVAL 6 DAY, 'Down payment - Maria Santos', 800.00, 0),
  (5000.00, CURDATE() - INTERVAL 3 DAY, 'Thread and notions', 0, 250.00),
  (5000.00, CURDATE() - INTERVAL 1 DAY, 'Full payment - James Cruz', 1500.00, 0);

INSERT INTO chats (customer_id, sender, message, created_at) VALUES
  (1, 'customer', 'Hi! Just checking if my short sleeve order is already in sewing.', NOW() - INTERVAL 2 DAY),
  (1, 'manager', 'Yes, it is in sewing now. We will let you know once it is ready for pickup.', NOW() - INTERVAL 2 DAY + INTERVAL 5 MINUTE),
  (2, 'customer', 'Good day! Is the long sleeve uniform ready?', NOW() - INTERVAL 1 DAY),
  (2, 'manager', 'It is ready! You can pick it up anytime during shop hours.', NOW() - INTERVAL 1 DAY + INTERVAL 10 MINUTE);

-- ===== Community posts =====
INSERT INTO posts (id, post_type, title, message, photo_path, status, pinned, notify_customers, likes, scheduled_at, published_at) VALUES
  (1, 'announcement', 'Holiday schedule: we close Dec 24 to 26', 'Walk-ins and pickups resume on Dec 27. Orders marked Ready will be held for you until then.', NULL, 'published', 1, 1, 24, NULL, NOW() - INTERVAL 2 HOUR),
  (2, 'new_design', 'Barong Tagalog collection now taking orders', 'Hand-finished piña and jusi blends, made to your measurements. Slots for January are limited.', '/images/unif.jpg', 'published', 0, 1, 58, NULL, NOW() - INTERVAL 1 DAY),
  (3, 'promo', '10% off orders placed before Jan 5', 'Applies to pants and short sleeve sets. Mention this post when you place your order.', NULL, 'published', 0, 1, 31, NULL, NOW() - INTERVAL 3 DAY),
  (4, 'tip', 'How to take your measurements at home', 'Wear fitted clothes, keep the tape snug but not tight, and ask someone to help with your back and shoulders.', NULL, 'published', 0, 0, 12, NULL, NOW() - INTERVAL 5 DAY),
  (5, 'announcement', 'New Year pickup hours', 'We are open Dec 30 and 31 from 8 AM to 3 PM for pickups. Closed on Jan 1.', NULL, 'scheduled', 0, 1, 0, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 10 DAY), '08:00:00'), NULL),
  (6, 'new_design', 'Fabric restock: linen and cotton', 'Fresh linen and cotton blends just arrived. Message us to reserve a color for your next order.', NULL, 'scheduled', 0, 1, 0, TIMESTAMP(DATE_ADD(CURDATE(), INTERVAL 13 DAY), '09:00:00'), NULL);

-- ===== Notifications (manager) =====
INSERT INTO notifications (audience, customer_id, type, title, link_tab, link_id, is_read, created_at) VALUES
  ('manager', NULL, 'message', 'Maria Santos sent you a message', 'chat', 1, 0, NOW() - INTERVAL 10 MINUTE),
  ('manager', NULL, 'due', 'Maria Santos''s short sleeve order is due in 2 days', 'customer', 1, 0, NOW() - INTERVAL 1 HOUR),
  ('manager', NULL, 'post', 'Your scheduled post went live: Holiday schedule', 'community', 1, 1, NOW() - INTERVAL 2 HOUR),
  ('manager', NULL, 'customer', 'Ana Reyes was added as a new customer', 'customer', 3, 1, NOW() - INTERVAL 1 DAY);

-- ===== Notifications (customers) =====
INSERT INTO notifications (audience, customer_id, type, title, link_tab, link_id, is_read, created_at) VALUES
  ('customer', 1, 'post', 'New post from Thread Shop: Holiday schedule, we close Dec 24 to 26', 'community', 1, 0, NOW() - INTERVAL 2 HOUR),
  ('customer', 1, 'status', 'Your short sleeve order is now in Sewing', 'progress', 1, 0, NOW() - INTERVAL 5 HOUR),
  ('customer', 1, 'support', 'Thread Support replied to your message', 'chat', NULL, 1, NOW() - INTERVAL 1 DAY),
  ('customer', 1, 'order', 'Your pants order moved to Measuring', 'progress', 2, 1, NOW() - INTERVAL 2 DAY),
  ('customer', 2, 'post', 'New post from Thread Shop: Holiday schedule, we close Dec 24 to 26', 'community', 1, 0, NOW() - INTERVAL 2 HOUR),
  ('customer', 2, 'status', 'Your long sleeve order is ready for pickup', 'progress', 3, 0, NOW() - INTERVAL 5 HOUR),
  ('customer', 3, 'post', 'New post from Thread Shop: Holiday schedule, we close Dec 24 to 26', 'community', 1, 0, NOW() - INTERVAL 2 HOUR),
  ('customer', 3, 'order', 'Your short sleeve order is pending', 'progress', 4, 0, NOW() - INTERVAL 1 HOUR);
