import express from "express";
import { pool } from "../db.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import multer from "multer";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { isMailConfigured, sendPasswordResetEmail } from "../mailer.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, "../../uploads");

fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
      const prefix = req.params.orderId
        ? `order_${req.params.orderId}`
        : `post_${req.params.postId}`;
      cb(null, `${prefix}_${Date.now()}${ext}`);
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error("Only PNG, JPG or WEBP images are allowed"));
  }
});

const router = express.Router();

// Manager onlu middleware
function managerOnly(req, res, next) {
  if(req.user.role === "manager") {
    next();
  } else {
    return res.status(403).json({ error: "Unauthorized" });
  }
}

function check(req, res, next) {
  const headers = req.headers.authorization;

  if(!headers) {
    return res.status(500).json({ error: "No token" });
  }

  const token = headers.split(" ")[1];

  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    req.user = user;
    console.log(user);
    next();
  } catch (error) {
    return res.status(401).json({ error: "Unauthorized" });
  }
}

// ===== Notifications + Community helpers =====
const POST_TYPES = ["announcement", "new_design", "promo", "tip"];

async function createNotification({ audience, customerId = null, type, title, linkTab = null, linkId = null }) {
  await pool.query(
    "INSERT INTO notifications (audience, customer_id, type, title, link_tab, link_id) VALUES ($1, $2, $3, $4, $5, $6)",
    [audience, customerId, type, title, linkTab, linkId]
  );
}

async function notifyCustomersAboutPost(post) {
  if (!post.notify_customers) return;
  const { rows: customers } = await pool.query("SELECT id FROM customers");
  for (const customer of customers) {
    await createNotification({
      audience: "customer",
      customerId: customer.id,
      type: "post",
      title: `New post from Thread Shop: ${post.title}`,
      linkTab: "community",
      linkId: post.id
    });
  }
}

// Publishes any scheduled posts whose time has come and notifies manager / customers
async function publishDuePosts() {
  const { rows: duePosts } = await pool.query(
    "SELECT * FROM posts WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= LOCALTIMESTAMP"
  );

  for (const post of duePosts) {
    await pool.query(
      "UPDATE posts SET status = 'published', published_at = LOCALTIMESTAMP, updated_at = LOCALTIMESTAMP WHERE id = $1",
      [post.id]
    );

    await createNotification({
      audience: "manager",
      type: "post",
      title: `Your scheduled post went live: ${post.title}`,
      linkTab: "community",
      linkId: post.id
    });

    await notifyCustomersAboutPost(post);
  }
}

function formatPostForResponse(post, liked = false) {
  return { ...post, liked: Boolean(liked) };
}

function toDbDateTime(value) {
  if (!value) return null;
  const normalized = String(value).replace("T", " ").trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(normalized)) return `${normalized}:00`;
  return normalized;
}

function statusNotificationTitle(orderName, status) {
  const name = (orderName || "order").replace(/_/g, " ");
  if (status === "ready") return `Your ${name} order is ready for pickup`;
  if (status === "released") return `Your ${name} order has been released`;
  if (status === "pending") return `Your ${name} order is pending`;
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : "Updated";
  return `Your ${name} order is now in ${label}`;
}

// ===== Email validation + password reset helpers =====
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESET_TOKEN_TTL_MINUTES = 30;
const RESET_RESEND_COOLDOWN_SECONDS = 45;

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isValidEmail(email) {
  if (typeof email !== "string" || email.length === 0 || email.length > 254) return false;
  if (!EMAIL_PATTERN.test(email)) return false;

  const [local, domain] = email.split("@");
  if (!local || !domain) return false;
  if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return false;

  return true;
}

function isStrongResetPassword(password) {
  return typeof password === "string" &&
    password.length >= 8 &&
    /\d/.test(password) &&
    /[A-Z]/.test(password);
}

function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

let passwordResetTableReady = null;

function ensurePasswordResetTable() {
  if (!passwordResetTableReady) {
    passwordResetTableReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS password_resets (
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
        )
      `);
      await pool.query("CREATE INDEX IF NOT EXISTS idx_password_resets_token ON password_resets (token_hash)");
      await pool.query("CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets (user_id)");
    })().catch((error) => {
      passwordResetTableReady = null;
      throw error;
    });
  }
  return passwordResetTableReady;
}

async function findResetRecord(token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return null;

  const { rows } = await pool.query(
    `SELECT pr.id, pr.user_id, pr.email,
            (pr.used_at IS NOT NULL) AS used,
            (pr.expires_at <= LOCALTIMESTAMP) AS expired
     FROM password_resets pr
     WHERE pr.token_hash = $1
     ORDER BY pr.id DESC
     LIMIT 1`,
    [hashResetToken(token)]
  );

  return rows[0] || null;
}

// for sign up
router.post("/signup", async (req, res) => {
  try {
    const { password } = req.body;
    const email = normalizeEmail(req.body.email);

    if (!isValidEmail(email)) {
      return res.status(400).json({
        message: "Please enter a valid email address."
      });
    }

    const isStrongPassword = typeof password === "string" &&
      password.length >= 8 &&
      /[a-z]/.test(password) &&
      /[A-Z]/.test(password) &&
      /\d/.test(password) &&
      /[^A-Za-z0-9]/.test(password);

    if (!isStrongPassword) {
      return res.status(400).json({
        message: "Password is too weak. Use at least 8 characters with uppercase, lowercase, number, and symbol."
      });
    }

    // check if email exits
    const { rows: customers } = await pool.query(
      'SELECT * FROM customers WHERE email = $1', [email]
    );

    if(customers.length === 0) {
      return res.status(403).json({
        message: "Email not registered by manager"
      });
    };

    const customerId = customers[0].id;

    const { rows: users } = await pool.query(
      "SELECT id FROM users WHERE email = $1", [email]
    );

    if(users.length > 0) {
      return res.status(403).json({
        message: "User already exists"
      });
    }

    const hashed = await bcrypt.hash(password, 10);

    await pool.query(
      'INSERT INTO users (email, password_hash, customer_id) VALUES ($1, $2, $3)', [email, hashed, customerId]
    );

    res.status(201).json({
      message: "signed up",
      user: email
    });

  } catch (error) {
    console.error("Insert error", error);
    res.status(500).json({ error: "failed" });
  }
});

// for login
router.post("/login", async (req, res) => {
  const { password } = req.body;
  const email = normalizeEmail(req.body.email);

  if (!isValidEmail(email)) {
    return res.status(400).json({ message: "Please enter a valid email address." });
  }

  const { rows } = await pool.query(
    "SELECT id, password_hash, role, customer_id FROM users WHERE email = $1", [email]
  );

  if (rows.length === 0) {
    return res.status(404).json({ message: "User not found" });
  }

  const user = rows[0]; 

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);

  if (isPasswordValid) {
    const token = jwt.sign({
       userId: user.id, 
       role: user.role, 
       customerId: user.customer_id || null },
       process.env.JWT_SECRET, 
       { expiresIn: "24h" });
    return res.json({ 
      message: "Login successful",
      token,
      user: {
        id: user.id,
        email: email,
        role: user.role,
        customerId: user.customer_id
      }
     });
  } else {
    return res.status(401).json({ message: "Invalid credentials" });
  }
});

// ===== Forgot password =====
router.post("/forgot-password", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);

    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const { rows: users } = await pool.query(
      "SELECT id, email FROM users WHERE email = $1",
      [email]
    );

    if (users.length === 0) {
      return res.status(404).json({ message: "No account found with that email address." });
    }

    const user = users[0];

    await ensurePasswordResetTable();

    // Throttle repeated requests for the same account
    const { rows: recent } = await pool.query(
      "SELECT EXTRACT(EPOCH FROM (LOCALTIMESTAMP - created_at)) AS elapsed FROM password_resets WHERE user_id = $1 ORDER BY id DESC LIMIT 1",
      [user.id]
    );

    if (recent.length > 0 && Number(recent[0].elapsed) < RESET_RESEND_COOLDOWN_SECONDS) {
      const retryAfter = RESET_RESEND_COOLDOWN_SECONDS - Number(recent[0].elapsed);
      return res.status(429).json({
        message: `Please wait ${retryAfter}s before requesting another link.`,
        retryAfter
      });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashResetToken(token);

    // Only the most recent link stays valid
    await pool.query(
      "UPDATE password_resets SET used_at = LOCALTIMESTAMP WHERE user_id = $1 AND used_at IS NULL",
      [user.id]
    );

    await pool.query(
      "INSERT INTO password_resets (user_id, email, token_hash, expires_at) VALUES ($1, $2, $3, LOCALTIMESTAMP + ($4::int * INTERVAL '1 minute'))",
      [user.id, email, tokenHash, RESET_TOKEN_TTL_MINUTES]
    );

    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
    const resetUrl = `${baseUrl}/reset-password.html?token=${token}`;

    try {
      await sendPasswordResetEmail({
        to: email,
        resetUrl,
        expiresInMinutes: RESET_TOKEN_TTL_MINUTES
      });
    } catch (mailError) {
      console.error("Failed to send reset email:", mailError.message);
      return res.status(502).json({
        message: "We couldn't send the reset email right now. Please try again."
      });
    }

    const payload = {
      message: "Password reset link sent",
      email,
      expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
      resendInSeconds: RESET_RESEND_COOLDOWN_SECONDS
    };

    // Without SMTP configured, the link is logged to the server console; expose it
    // in the response too so the flow can still be tested locally.
    if (!isMailConfigured()) {
      payload.devResetUrl = resetUrl;
    }

    return res.json(payload);
  } catch (error) {
    console.error("Forgot password error:", error);
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

// Validate a reset link before showing the new-password form
router.get("/reset-password/:token", async (req, res) => {
  try {
    await ensurePasswordResetTable();

    const record = await findResetRecord(req.params.token);

    if (!record) {
      return res.status(400).json({ valid: false, message: "This reset link is invalid. Please request a new one." });
    }

    if (record.used) {
      return res.status(400).json({ valid: false, message: "This reset link has already been used. Please request a new one." });
    }

    if (record.expired) {
      return res.status(400).json({ valid: false, message: "This reset link has expired. Please request a new one." });
    }

    return res.json({ valid: true, email: record.email });
  } catch (error) {
    console.error("Validate reset token error:", error);
    return res.status(500).json({ valid: false, message: "Something went wrong. Please try again." });
  }
});

// Set a new password with a valid reset token
router.post("/reset-password", async (req, res) => {
  try {
    const { token, password, confirmPassword } = req.body || {};

    if (!isStrongResetPassword(password)) {
      return res.status(400).json({
        message: "Password must be at least 8 characters and include one number and one uppercase letter."
      });
    }

    if (confirmPassword !== undefined && confirmPassword !== password) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    await ensurePasswordResetTable();

    const record = await findResetRecord(token);

    if (!record) {
      return res.status(400).json({ message: "This reset link is invalid. Please request a new one." });
    }

    if (record.used) {
      return res.status(400).json({ message: "This reset link has already been used. Please request a new one." });
    }

    if (record.expired) {
      return res.status(400).json({ message: "This reset link has expired. Please request a new one." });
    }

    const { rows: users } = await pool.query(
      "SELECT password_hash FROM users WHERE id = $1",
      [record.user_id]
    );

    if (users.length === 0) {
      return res.status(400).json({ message: "This account no longer exists." });
    }

    if (await bcrypt.compare(password, users[0].password_hash)) {
      return res.status(400).json({ message: "Choose a password you haven't used before." });
    }

    const hashed = await bcrypt.hash(password, 10);

    await pool.query(
      "UPDATE users SET password_hash = $1 WHERE id = $2",
      [hashed, record.user_id]
    );

    // Invalidate this link and any other outstanding links for the account
    await pool.query(
      "UPDATE password_resets SET used_at = LOCALTIMESTAMP WHERE user_id = $1 AND used_at IS NULL",
      [record.user_id]
    );

    return res.json({ message: "Password reset successfully" });
  } catch (error) {
    console.error("Reset password error:", error);
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

// display orders (For Customer view)
router.get("/vieworders", check, async (req, res) => {
  try {
    const customerId = req.user.customerId;

    const { rows } = await pool.query(`
      SELECT 
        o.id AS order_id,
        o.order_name,
        o.order_type,
        o.fabric_type,
        o.status,
        o.photo_path,
        o.created_at,
        c.full_name,
        c.phone_number,
        c.sets,
        c.remarks
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      WHERE o.customer_id = $1
    `, [customerId]);

    res.json(rows)
  } catch (error) {
      console.error("Retrieve error", error);
      res.status(500).json({ error: "failed" });
  }
});

// display measurements
router.get("/orders/:orderId/measurements", check, async (req, res) => {
  const { orderId } = req.params;

  const { rows: order } = await pool.query(
    "SELECT order_name FROM orders WHERE id = $1", [orderId]
  )

  if(!order.length) {
    return res.status(404).json({ message: "Order not found" });
  }

  const rawName = order[0].order_name || "";
  const normalizedOrderName = rawName.toLowerCase().trim().replace(/ /g, "_");
  
  console.log("Database says:", rawName); // Useful for debugging
  console.log("Switching on:", normalizedOrderName);

  let measurements;

  switch(normalizedOrderName) {
    case "short_sleeve": {
      const { rows } = await pool.query(
        'SELECT * FROM short_sleeve_measurements WHERE order_id = $1', [orderId]
      );
      measurements = rows;
      break;
    }

    case "long_sleeve": {
      const { rows } = await pool.query(
        'SELECT * FROM long_sleeve_measurements WHERE order_id = $1', [orderId]
      );
      measurements = rows;
      break;
    }

    case "pants": {
      const { rows } = await pool.query(
        'SELECT * FROM pants_measurements WHERE order_id = $1', [orderId]
      );
      measurements = rows;
      break;
    }

    default:
      return res.status(400).json({ error: "Invalid order type" });
  }

  res.json(measurements[0] || {});
})

// updates status
router.put("/updateorders/:id/status", check, managerOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const { rows: existingOrders } = await pool.query(
      "SELECT order_name, customer_id FROM orders WHERE id = $1", [id]
    );

    await pool.query(
      "UPDATE orders SET status = $1 WHERE id = $2", [status, id]
    );

    if (existingOrders.length > 0) {
      await createNotification({
        audience: "customer",
        customerId: existingOrders[0].customer_id,
        type: "status",
        title: statusNotificationTitle(existingOrders[0].order_name, status),
        linkTab: "progress",
        linkId: Number(id)
      });
    }

    res.json({ 
      message: "Status updated successfully", 
      orderId: id, 
      newStatus: status 
    });
  } catch (error) {
    console.error(error); 
    return res.status(400).json({ error: error});
  }
});

// upload garment photo for an order
router.post("/orders/:orderId/photo", check, managerOnly, (req, res) => {
  upload.single("photo")(req, res, async (uploadError) => {
    if (uploadError) {
      const message = uploadError.code === "LIMIT_FILE_SIZE"
        ? "Image must be 5 MB or smaller"
        : uploadError.message;
      return res.status(400).json({ message });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const { orderId } = req.params;
      const { rows } = await pool.query("SELECT photo_path FROM orders WHERE id = $1", [orderId]);

      if (rows.length === 0) {
        fs.unlink(req.file.path, () => {});
        return res.status(404).json({ message: "Order not found" });
      }

      const photoPath = `/uploads/${req.file.filename}`;
      await pool.query("UPDATE orders SET photo_path = $1 WHERE id = $2", [photoPath, orderId]);

      const oldPhoto = rows[0].photo_path;
      if (oldPhoto && oldPhoto.startsWith("/uploads/")) {
        fs.unlink(path.join(uploadsDir, path.basename(oldPhoto)), () => {});
      }

      res.json({ message: "Photo uploaded", photo_path: photoPath });
    } catch (error) {
      console.error("Upload error", error);
      res.status(500).json({ message: "Failed to upload photo" });
    }
  });
});

// view orders (For Manager view)
router.get("/viewallorders", check, managerOnly, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT 
        o.id AS order_id,
        o.order_name,
        o.order_type,
        o.fabric_type,
        o.status,
        o.photo_path,
        o.created_at,
        c.id AS customer_id,
        c.full_name,
        c.email,
        c.phone_number,
        c.sets,
        c.remarks,
        (SELECT ch.message FROM chats ch WHERE ch.customer_id = c.id ORDER BY ch.created_at DESC, ch.id DESC LIMIT 1) AS last_message,
        (SELECT ch.sender FROM chats ch WHERE ch.customer_id = c.id ORDER BY ch.created_at DESC, ch.id DESC LIMIT 1) AS last_message_sender,
        (SELECT ch.created_at FROM chats ch WHERE ch.customer_id = c.id ORDER BY ch.created_at DESC, ch.id DESC LIMIT 1) AS last_message_at
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
    `);

    res.json(rows)
  } catch (error) {
      console.error("Retrieve error", error);
      res.status(500).json({ error: "failed" });
  }
})

// add customers
router.post("/addcustomers", check, managerOnly, async (req, res) => {
  const { customer, orders } = req.body;

  const customerEmail = normalizeEmail(customer?.email);

  if (!isValidEmail(customerEmail)) {
    return res.status(400).json({ message: "Please enter a valid email address." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const customerResult = await client.query(
      'INSERT INTO customers (full_name, email, phone_number, sets, remarks) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [customer.name, customerEmail, customer.phone, customer.set, customer.remarks]
    );

    const customerId = customerResult.rows[0].id;

    for (const order of orders) {
      const orderResult = await client.query(
        'INSERT INTO orders (customer_id, order_name, order_type, fabric_type) VALUES ($1, $2, $3, $4) RETURNING id',
        [customerId, order.name, order.type, order.fabric]
      );

      const orderId = orderResult.rows[0].id;

      if (order.name === "short_sleeve") {
        await client.query(
          'INSERT INTO short_sleeve_measurements (order_id, shoulder, sleeve_length, sleeve_opening, arm_hole, length, bust, waist_line, hips, collar) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
          [
            orderId,
            order.measurement.shoulder,
            order.measurement.sleeveLength,
            order.measurement.sleeveOpening,
            order.measurement.armHole,
            order.measurement.length,
            order.measurement.bust,
            order.measurement.waistline,
            order.measurement.hips,
            order.measurement.collar
          ]
        );
      }

      if (order.name === "long_sleeve") {
        await client.query(
          'INSERT INTO long_sleeve_measurements (order_id, shoulder, sleeve_length, cuff, arm_hole, length, bust, waist_line, hips, collar) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
          [
            orderId,
            order.measurement.shoulder,
            order.measurement.sleeveLength,
            order.measurement.cuff,
            order.measurement.armHole,
            order.measurement.length,
            order.measurement.bust,
            order.measurement.waistline,
            order.measurement.hips,
            order.measurement.collar
          ]
        );
      }

      if (order.name === "pants") {
        await client.query(
          'INSERT INTO pants_measurements (order_id, crotch, length, waist_line, hips, thigh, knee, bottom) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
          [
            orderId,
            order.measurement.crotch,
            order.measurement.ptslength,
            order.measurement.ptsWaistline,
            order.measurement.ptsHips,
            order.measurement.thigh,
            order.measurement.knee,
            order.measurement.bottom
          ]
        );
      }
    }

    await client.query("COMMIT");

    await createNotification({
      audience: "manager",
      type: "customer",
      title: `${customer.name} was added as a new customer`,
      linkTab: "customer"
    });

    res.status(201).json({ message: "success" });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Insert error", error);
    res.status(500).json({
      error: error.message,
      detail: error.detail
    });
  } finally {
    client.release();
  }
  
});

// save cashflow
router.post("/savecashflow", check, managerOnly, async (req, res) => {
  try {
    const { initial, date, description, input, output } = req.body;

    const { rows } = await pool.query(
      'INSERT INTO cashflow_ledger (initial_val, entry_date, description, amount_in, amount_out) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [initial, date, description, input, output]
    );

    res.json({
      message: "success",
      id: rows[0].id
    });

  } catch (error) {
    console.error("Insert error", error);
    res.status(500).json({ error: error.message });
  }
});

// get the cashflow data
router.get("/viewcashflow", check, managerOnly, async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM cashflow_ledger"
    );

    res.json(rows);
  } catch (error) {
    console.error("Retrieve error", error);
    res.status(401).json({ error: error });
  }
});

// for clearing cashflow data
router.delete("/clear/cashflow", check, managerOnly, async (req, res) => {
  try {
    await pool.query(
      "TRUNCATE TABLE cashflow_ledger RESTART IDENTITY"
    );

    res.json({
      message: "deleted",
    });

    console.log("Deleted")
  } catch (error) {
    console.error("Delete error", error);
    res.status(500).json({ error: error.message });
  }
})

router.post("/manager/send", check, managerOnly, async (req, res) => {
  try {
    const { customerId, message } = req.body;
    const manager = "manager";

    const { rows } = await pool.query(
      'INSERT INTO chats (customer_id, sender, message) VALUES ($1, $2, $3) RETURNING id', [customerId, manager, message]
    );

    await createNotification({
      audience: "customer",
      customerId: Number(customerId),
      type: "message",
      title: "Thread Shop sent you a message",
      linkTab: "chat",
      linkId: Number(customerId)
    });

    res.json({
      message: "sent",
      id: rows[0].id
    });

  } catch (error) {
    console.error("Insert error", error);
    res.status(500).json({ error: error.message });
  };
});

// for sending chats (Customer)
router.post("/customer/send", check, async (req, res) => {
  try {
    const { message } = req.body;
    const myId = req.user.customerId;
    const customer = "customer";

    const { rows } = await pool.query(
      'INSERT INTO chats (customer_id, sender, message) VALUES ($1, $2, $3) RETURNING id', [myId, customer, message]
    );

    const { rows: customerRows } = await pool.query(
      "SELECT full_name FROM customers WHERE id = $1", [myId]
    );
    const customerName = customerRows.length > 0 ? customerRows[0].full_name : "A customer";

    await createNotification({
      audience: "manager",
      type: "message",
      title: `${customerName} sent you a message`,
      linkTab: "chat",
      linkId: myId
    });

    res.json({
      message: "sent",
      id: rows[0].id
    });
  } catch (error) {
    console.error("Not sent: ", error);
    res.status(500).json({ error: error.message });
  }
})

// load chats (For manager)
router.get("/loadchats/:id", check, async (req, res) => {
  try {
    const id = req.params.id;

    const { rows } = await pool.query(
      "SELECT * FROM chats WHERE customer_id = $1 ORDER BY created_at ASC", [id]
    );

    res.json(rows)
  } catch (error) {
    console.error("Retrieve error", error);
    res.status(401).json({ error: error });
  }
});

// load user specific chats (For customers)
router.get("/customer/loadchats", check, async (req, res) => {
  try {
    const customerId = req.user.customerId;

    const { rows } = await pool.query(
      "SELECT * FROM chats WHERE customer_id = $1 ORDER BY created_at ASC", [customerId]
    );

    res.json(rows);
  } catch (error) {
    console.error("Retrieve error", error);
    res.status(401).json({ error: error });
  }
});

// for customer chats
router.get("/current-user", check, async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT email FROM users WHERE id = $1", [req.user.userId]
    );

    res.json({
      id: req.user.customerId,
      email: rows[0]?.email || null
    });
  } catch (error) {
    console.error("Retrieve error", error);
    res.status(500).json({ error: "failed" });
  }
});

// for changing password
router.put("/changepass", check, async (req, res) => {
  try {
    const customerId = req.user.customerId
    const { changePass } = req.body;

    const hashed = await bcrypt.hash(changePass, 10);

    await pool.query(
      "UPDATE users SET password_hash = $1 WHERE customer_id = $2", [hashed, customerId]
    );

    res.json({
      message: "Password changed successfully"
    });

    console.log("Password changed successfully");
  } catch (error) {
    console.error("Insert error", error);
    res.status(500).json({ error: error.message });
  }
});

// ===== Community posts =====
router.get("/posts", check, async (req, res) => {
  try {
    await publishDuePosts();

    if (req.user.role === "manager") {
      const { rows } = await pool.query("SELECT * FROM posts ORDER BY created_at DESC");
      return res.json(rows.map(post => formatPostForResponse(post)));
    }

    const customerId = req.user.customerId || 0;
    const { rows } = await pool.query(
      `SELECT p.*, EXISTS(
         SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.customer_id = $1
       ) AS liked
       FROM posts p
       WHERE p.status = 'published'
       ORDER BY p.pinned DESC, p.published_at DESC`,
      [customerId]
    );

    res.json(rows.map(post => formatPostForResponse(post, post.liked)));
  } catch (error) {
    console.error("Retrieve posts error", error);
    res.status(500).json({ message: "Failed to load posts" });
  }
});

router.post("/posts", check, managerOnly, async (req, res) => {
  try {
    const { post_type, title, message, status, pinned, notify_customers, scheduled_at } = req.body;

    const cleanTitle = String(title || "").trim();
    const cleanMessage = String(message || "").trim();
    const cleanType = POST_TYPES.includes(post_type) ? post_type : "announcement";
    const cleanStatus = ["draft", "scheduled", "published"].includes(status) ? status : "draft";
    const scheduledAt = toDbDateTime(scheduled_at);

    if (!cleanTitle) return res.status(400).json({ message: "Title is required" });
    if (!cleanMessage) return res.status(400).json({ message: "Message is required" });
    if (cleanStatus === "scheduled" && !scheduledAt) {
      return res.status(400).json({ message: "Please choose a date and time to schedule this post" });
    }

    const publishedAt = cleanStatus === "published" ? new Date() : null;

    const { rows } = await pool.query(
      `INSERT INTO posts (post_type, title, message, status, pinned, notify_customers, scheduled_at, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        cleanType,
        cleanTitle,
        cleanMessage,
        cleanStatus,
        Boolean(pinned),
        Boolean(notify_customers),
        cleanStatus === "scheduled" ? scheduledAt : null,
        publishedAt
      ]
    );
    const created = rows[0];

    if (cleanStatus === "published") {
      await notifyCustomersAboutPost(created);
    }

    res.status(201).json({ message: "success", post: formatPostForResponse(created) });
  } catch (error) {
    console.error("Create post error", error);
    res.status(500).json({ message: "Failed to save post" });
  }
});

router.put("/posts/:id", check, managerOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { post_type, title, message, status, pinned, notify_customers, scheduled_at } = req.body;

    const { rows: existingRows } = await pool.query("SELECT * FROM posts WHERE id = $1", [id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ message: "Post not found" });
    }
    const existing = existingRows[0];

    const cleanTitle = String(title || "").trim();
    const cleanMessage = String(message || "").trim();
    const cleanType = POST_TYPES.includes(post_type) ? post_type : existing.post_type;
    const cleanStatus = ["draft", "scheduled", "published"].includes(status) ? status : existing.status;
    const scheduledAt = toDbDateTime(scheduled_at);

    if (!cleanTitle) return res.status(400).json({ message: "Title is required" });
    if (!cleanMessage) return res.status(400).json({ message: "Message is required" });
    if (cleanStatus === "scheduled" && !scheduledAt) {
      return res.status(400).json({ message: "Please choose a date and time to schedule this post" });
    }

    const becamePublished = cleanStatus === "published" && existing.status !== "published";
    const publishedAt = becamePublished ? new Date() : existing.published_at;

    const { rows } = await pool.query(
      `UPDATE posts SET post_type = $1, title = $2, message = $3, status = $4, pinned = $5, notify_customers = $6,
         scheduled_at = $7, published_at = $8, updated_at = LOCALTIMESTAMP WHERE id = $9
       RETURNING *`,
      [
        cleanType,
        cleanTitle,
        cleanMessage,
        cleanStatus,
        Boolean(pinned),
        Boolean(notify_customers),
        cleanStatus === "scheduled" ? scheduledAt : null,
        publishedAt,
        id
      ]
    );
    const updated = rows[0];

    if (becamePublished) {
      await notifyCustomersAboutPost(updated);
    }

    res.json({ message: "success", post: formatPostForResponse(updated) });
  } catch (error) {
    console.error("Update post error", error);
    res.status(500).json({ message: "Failed to update post" });
  }
});

router.delete("/posts/:id", check, managerOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await pool.query("SELECT photo_path FROM posts WHERE id = $1", [id]);

    if (rows.length === 0) {
      return res.status(404).json({ message: "Post not found" });
    }

    await pool.query("DELETE FROM posts WHERE id = $1", [id]);

    const photoPath = rows[0].photo_path;
    if (photoPath && photoPath.startsWith("/uploads/")) {
      fs.unlink(path.join(uploadsDir, path.basename(photoPath)), () => {});
    }

    res.json({ message: "deleted" });
  } catch (error) {
    console.error("Delete post error", error);
    res.status(500).json({ message: "Failed to delete post" });
  }
});

router.post("/posts/:postId/photo", check, managerOnly, (req, res) => {
  upload.single("photo")(req, res, async (uploadError) => {
    if (uploadError) {
      const message = uploadError.code === "LIMIT_FILE_SIZE"
        ? "Image must be 5 MB or smaller"
        : uploadError.message;
      return res.status(400).json({ message });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const { postId } = req.params;
      const { rows } = await pool.query("SELECT photo_path FROM posts WHERE id = $1", [postId]);

      if (rows.length === 0) {
        fs.unlink(req.file.path, () => {});
        return res.status(404).json({ message: "Post not found" });
      }

      const photoPath = `/uploads/${req.file.filename}`;
      await pool.query("UPDATE posts SET photo_path = $1 WHERE id = $2", [photoPath, postId]);

      const oldPhoto = rows[0].photo_path;
      if (oldPhoto && oldPhoto.startsWith("/uploads/")) {
        fs.unlink(path.join(uploadsDir, path.basename(oldPhoto)), () => {});
      }

      res.json({ message: "Photo uploaded", photo_path: photoPath });
    } catch (error) {
      console.error("Post photo upload error", error);
      res.status(500).json({ message: "Failed to upload photo" });
    }
  });
});

router.post("/posts/:id/like", check, async (req, res) => {
  try {
    const { id } = req.params;
    const customerId = req.user.customerId;

    if (!customerId) {
      return res.status(403).json({ message: "Only customers can like posts" });
    }

    const { rows: existing } = await pool.query(
      "SELECT id FROM post_likes WHERE post_id = $1 AND customer_id = $2", [id, customerId]
    );

    let liked;

    if (existing.length > 0) {
      await pool.query("DELETE FROM post_likes WHERE id = $1", [existing[0].id]);
      await pool.query("UPDATE posts SET likes = GREATEST(likes - 1, 0) WHERE id = $1", [id]);
      liked = false;
    } else {
      await pool.query("INSERT INTO post_likes (post_id, customer_id) VALUES ($1, $2)", [id, customerId]);
      await pool.query("UPDATE posts SET likes = likes + 1 WHERE id = $1", [id]);
      liked = true;
    }

    const { rows } = await pool.query("SELECT likes FROM posts WHERE id = $1", [id]);
    res.json({ liked, likes: rows[0] ? rows[0].likes : 0 });
  } catch (error) {
    console.error("Like post error", error);
    res.status(500).json({ message: "Failed to update like" });
  }
});

// ===== Notifications =====
function notificationScope(user, startIndex = 1) {
  if (user.role === "manager") {
    return { where: "audience = 'manager'", params: [] };
  }
  return { where: `audience = 'customer' AND customer_id = $${startIndex}`, params: [user.customerId || 0] };
}

router.get("/notifications", check, async (req, res) => {
  try {
    await publishDuePosts();

    const scope = notificationScope(req.user);
    const { rows } = await pool.query(
      `SELECT * FROM notifications WHERE ${scope.where} ORDER BY created_at DESC LIMIT 50`,
      scope.params
    );

    res.json(rows);
  } catch (error) {
    console.error("Retrieve notifications error", error);
    res.status(500).json({ message: "Failed to load notifications" });
  }
});

router.put("/notifications/read-all", check, async (req, res) => {
  try {
    const scope = notificationScope(req.user);
    await pool.query(`UPDATE notifications SET is_read = TRUE WHERE ${scope.where}`, scope.params);
    res.json({ message: "success" });
  } catch (error) {
    console.error("Read all notifications error", error);
    res.status(500).json({ message: "Failed to update notifications" });
  }
});

router.put("/notifications/:id/read", check, async (req, res) => {
  try {
    const scope = notificationScope(req.user, 2);
    await pool.query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND ${scope.where}`,
      [req.params.id, ...scope.params]
    );
    res.json({ message: "success" });
  } catch (error) {
    console.error("Read notification error", error);
    res.status(500).json({ message: "Failed to update notification" });
  }
});

export default router;