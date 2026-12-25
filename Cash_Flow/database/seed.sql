-- Demo data for portfolio / local development.
-- Demo accounts (passwords are bcrypt-hashed):
--   Manager:  manager@cashflow.local      / Manager123!
--   Customer: maria.santos@example.com    / Customer123!
--   Customer: james.cruz@example.com      / Customer123!
--   ana.reyes@example.com has no user account yet (use the signup page to try the manager-added-customer flow).

INSERT INTO customers (id, full_name, email, phone_number, sets, remarks, created_at) VALUES
  (1, 'Maria Santos', 'maria.santos@example.com', '0917-555-0101', 2, 'Prefers a relaxed fit on the sleeves.', LOCALTIMESTAMP - INTERVAL '10 days'),
  (2, 'James Cruz', 'james.cruz@example.com', '0917-555-0102', 1, 'Company uniform for the front desk team.', LOCALTIMESTAMP - INTERVAL '4 days'),
  (3, 'Ana Reyes', 'ana.reyes@example.com', '0917-555-0103', 3, 'Team uniforms for the upcoming event.', LOCALTIMESTAMP - INTERVAL '1 day');

INSERT INTO users (id, email, password_hash, role, customer_id) VALUES
  (1, 'manager@cashflow.local', '$2b$10$.et4YYl6g58y01GYPFWUsOHBzoNWcBN1YoBPC5hy/StLTVWQr67u6', 'manager', NULL),
  (2, 'maria.santos@example.com', '$2b$10$AsSQGAOai1hUF0wAgR.JnupIth4KSoLHOrpfV/kIegxPUn8eczkb.', 'customer', 1),
  (3, 'james.cruz@example.com', '$2b$10$AsSQGAOai1hUF0wAgR.JnupIth4KSoLHOrpfV/kIegxPUn8eczkb.', 'customer', 2);

INSERT INTO orders (id, customer_id, order_name, order_type, fabric_type, status, created_at) VALUES
  (1, 1, 'short_sleeve', 'short_sleeve', 'Cotton blend', 'sewing', LOCALTIMESTAMP - INTERVAL '5 days'),
  (2, 1, 'pants', 'pants', 'Polyester', 'measuring', LOCALTIMESTAMP - INTERVAL '1 day'),
  (3, 2, 'long_sleeve', 'long_sleeve', 'Linen', 'ready', LOCALTIMESTAMP - INTERVAL '2 days'),
  (4, 3, 'short_sleeve', 'short_sleeve', 'Cotton', 'pending', LOCALTIMESTAMP - INTERVAL '1 hour');

INSERT INTO short_sleeve_measurements (order_id, shoulder, sleeve_length, sleeve_opening, arm_hole, length, bust, waist_line, hips, collar) VALUES
  (1, '15', '8', '6.5', '8.5', '26', '36', '30', '38', '14.5'),
  (4, '14.5', '7.5', '6', '8', '25', '34', '28', '36', '14');

INSERT INTO long_sleeve_measurements (order_id, shoulder, sleeve_length, cuff, arm_hole, length, bust, waist_line, hips, collar) VALUES
  (3, '16', '23', '9', '9', '27', '40', '33', '41', '15');

INSERT INTO pants_measurements (order_id, crotch, length, waist_line, hips, thigh, knee, bottom) VALUES
  (2, '11', '38', '31', '39', '22', '16', '14');

INSERT INTO cashflow_ledger (initial_val, entry_date, description, amount_in, amount_out) VALUES
  (5000.00, CURRENT_DATE - 10, 'Starting capital', 0, 0),
  (5000.00, CURRENT_DATE - 9, 'Fabric supplier - cotton blend', 0, 1200.00),
  (5000.00, CURRENT_DATE - 6, 'Down payment - Maria Santos', 800.00, 0),
  (5000.00, CURRENT_DATE - 3, 'Thread and notions', 0, 250.00),
  (5000.00, CURRENT_DATE - 1, 'Full payment - James Cruz', 1500.00, 0);

INSERT INTO chats (customer_id, sender, message, created_at) VALUES
  (1, 'customer', 'Hi! Just checking if my short sleeve order is already in sewing.', LOCALTIMESTAMP - INTERVAL '2 days'),
  (1, 'manager', 'Yes, it is in sewing now. We will let you know once it is ready for pickup.', LOCALTIMESTAMP - INTERVAL '2 days' + INTERVAL '5 minutes'),
  (2, 'customer', 'Good day! Is the long sleeve uniform ready?', LOCALTIMESTAMP - INTERVAL '1 day'),
  (2, 'manager', 'It is ready! You can pick it up anytime during shop hours.', LOCALTIMESTAMP - INTERVAL '1 day' + INTERVAL '10 minutes');

-- ===== Community posts =====
INSERT INTO posts (id, post_type, title, message, photo_path, status, pinned, notify_customers, likes, scheduled_at, published_at) VALUES
  (1, 'announcement', 'Holiday schedule: we close Dec 24 to 26', 'Walk-ins and pickups resume on Dec 27. Orders marked Ready will be held for you until then.', NULL, 'published', TRUE, TRUE, 24, NULL, LOCALTIMESTAMP - INTERVAL '2 hours'),
  (2, 'new_design', 'Barong Tagalog collection now taking orders', 'Hand-finished piña and jusi blends, made to your measurements. Slots for January are limited.', '/images/unif.jpg', 'published', FALSE, TRUE, 58, NULL, LOCALTIMESTAMP - INTERVAL '1 day'),
  (3, 'promo', '10% off orders placed before Jan 5', 'Applies to pants and short sleeve sets. Mention this post when you place your order.', NULL, 'published', FALSE, TRUE, 31, NULL, LOCALTIMESTAMP - INTERVAL '3 days'),
  (4, 'tip', 'How to take your measurements at home', 'Wear fitted clothes, keep the tape snug but not tight, and ask someone to help with your back and shoulders.', NULL, 'published', FALSE, FALSE, 12, NULL, LOCALTIMESTAMP - INTERVAL '5 days'),
  (5, 'announcement', 'New Year pickup hours', 'We are open Dec 30 and 31 from 8 AM to 3 PM for pickups. Closed on Jan 1.', NULL, 'scheduled', FALSE, TRUE, 0, ((CURRENT_DATE + 10) + TIME '08:00:00'), NULL),
  (6, 'new_design', 'Fabric restock: linen and cotton', 'Fresh linen and cotton blends just arrived. Message us to reserve a color for your next order.', NULL, 'scheduled', FALSE, TRUE, 0, ((CURRENT_DATE + 13) + TIME '09:00:00'), NULL);

-- ===== Notifications (manager) =====
INSERT INTO notifications (audience, customer_id, type, title, link_tab, link_id, is_read, created_at) VALUES
  ('manager', NULL, 'message', 'Maria Santos sent you a message', 'chat', 1, FALSE, LOCALTIMESTAMP - INTERVAL '10 minutes'),
  ('manager', NULL, 'due', 'Maria Santos''s short sleeve order is due in 2 days', 'customer', 1, FALSE, LOCALTIMESTAMP - INTERVAL '1 hour'),
  ('manager', NULL, 'post', 'Your scheduled post went live: Holiday schedule', 'community', 1, TRUE, LOCALTIMESTAMP - INTERVAL '2 hours'),
  ('manager', NULL, 'customer', 'Ana Reyes was added as a new customer', 'customer', 3, TRUE, LOCALTIMESTAMP - INTERVAL '1 day');

-- ===== Notifications (customers) =====
INSERT INTO notifications (audience, customer_id, type, title, link_tab, link_id, is_read, created_at) VALUES
  ('customer', 1, 'post', 'New post from Thread Shop: Holiday schedule, we close Dec 24 to 26', 'community', 1, FALSE, LOCALTIMESTAMP - INTERVAL '2 hours'),
  ('customer', 1, 'status', 'Your short sleeve order is now in Sewing', 'progress', 1, FALSE, LOCALTIMESTAMP - INTERVAL '5 hours'),
  ('customer', 1, 'support', 'Thread Support replied to your message', 'chat', NULL, TRUE, LOCALTIMESTAMP - INTERVAL '1 day'),
  ('customer', 1, 'order', 'Your pants order moved to Measuring', 'progress', 2, TRUE, LOCALTIMESTAMP - INTERVAL '2 days'),
  ('customer', 2, 'post', 'New post from Thread Shop: Holiday schedule, we close Dec 24 to 26', 'community', 1, FALSE, LOCALTIMESTAMP - INTERVAL '2 hours'),
  ('customer', 2, 'status', 'Your long sleeve order is ready for pickup', 'progress', 3, FALSE, LOCALTIMESTAMP - INTERVAL '5 hours'),
  ('customer', 3, 'post', 'New post from Thread Shop: Holiday schedule, we close Dec 24 to 26', 'community', 1, FALSE, LOCALTIMESTAMP - INTERVAL '2 hours'),
  ('customer', 3, 'order', 'Your short sleeve order is pending', 'progress', 4, FALSE, LOCALTIMESTAMP - INTERVAL '1 hour');

-- Advance sequences past the explicit IDs inserted above
SELECT setval(pg_get_serial_sequence('customers', 'id'), COALESCE((SELECT MAX(id) FROM customers), 1));
SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE((SELECT MAX(id) FROM users), 1));
SELECT setval(pg_get_serial_sequence('orders', 'id'), COALESCE((SELECT MAX(id) FROM orders), 1));
SELECT setval(pg_get_serial_sequence('posts', 'id'), COALESCE((SELECT MAX(id) FROM posts), 1));
