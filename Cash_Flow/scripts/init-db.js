import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");

dotenv.config({ path: path.join(rootDir, ".env") });

const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.DB_PORT || 3307);
const user = process.env.DB_USER || process.env.USER;
const password = process.env.PASSWORD;
const database = process.env.DB_NAME;

if (!user || !database) {
  console.error("Missing DB_USER/USER or DB_NAME in .env. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

const databaseName = `\`${database.replace(/`/g, "``")}\``;

async function run() {
  const admin = await mysql.createConnection({ host, port, user, password });
  await admin.query(
    `CREATE DATABASE IF NOT EXISTS ${databaseName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await admin.end();

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    multipleStatements: true,
  });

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
