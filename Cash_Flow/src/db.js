import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool, types } = pg;

// Keep DATE columns (e.g. cashflow_ledger.entry_date) as plain YYYY-MM-DD strings
// instead of converting them to timezone-shifted Date objects.
types.setTypeParser(1082, value => value);

const useSsl = ["true", "1", "require"].includes(String(process.env.DB_SSL || "").toLowerCase());

const pool = new Pool({
  host: process.env.HOST,
  user: process.env.DB_USER || process.env.USER,
  port: Number(process.env.DB_PORT) || 5432,
  password: process.env.PASSWORD,
  database: process.env.DB_NAME,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  max: 5
});

pool.query("SELECT 1")
  .then(() => {
    console.log("Connected to the database");
  })
  .catch((error) => {
    console.error("Error connecting to the database:", error);
  });

export { pool };
