import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");

dotenv.config({ path: path.join(rootDir, ".env") });

const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.DB_PORT || 5432);
const user = process.env.DB_USER || process.env.USER;
const password = process.env.PASSWORD;
const database = process.env.DB_NAME;
const ssl = ["true", "1", "require"].includes(String(process.env.DB_SSL || "").toLowerCase())
  ? { rejectUnauthorized: false }
  : false;

if (!user || !database) {
  console.error("Missing DB_USER/USER or DB_NAME in .env. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

const databaseName = `"${database.replace(/"/g, '""')}"`;

async function ensureDatabase() {
  if (database === "postgres") return;

  // Managed providers (e.g. Aiven) usually don't allow creating databases.
  // Try the local flow first; if the admin connection is refused, assume the
  // database already exists and continue with the target database.
  const admin = new pg.Client({ host, port, user, password, database: "postgres", ssl });
  try {
    await admin.connect();
  } catch (error) {
    console.log(`Skipping database creation (${error.message}).`);
    return;
  }

  try {
    const existing = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE ${databaseName} WITH ENCODING 'UTF8'`);
    }
  } finally {
    await admin.end();
  }
}

async function run() {
  await ensureDatabase();

  const connection = new pg.Client({ host, port, user, password, database, ssl });
  await connection.connect();

  try {
    const schema = await fs.readFile(path.join(rootDir, "database", "schema.sql"), "utf8");
    await connection.query(schema);
    console.log("Schema created.");

    const seed = await fs.readFile(path.join(rootDir, "database", "seed.sql"), "utf8");
    await connection.query(seed);
    console.log("Demo data inserted.");
    console.log(`Database "${database}" is ready.`);
  } finally {
    await connection.end();
  }
}

run().catch((error) => {
  console.error("Database setup failed:", error.message);
  process.exit(1);
});
