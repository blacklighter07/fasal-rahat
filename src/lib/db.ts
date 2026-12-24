import { mkdirSync } from "node:fs";
import { createClient, type Client } from "@libsql/client";

const TABLES = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('patwari','tehsildar','sdo')),
  halka TEXT,
  pass_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  stage TEXT NOT NULL,
  halka TEXT NOT NULL,
  village TEXT NOT NULL,
  farmer_name TEXT NOT NULL,
  father_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  bank_account TEXT NOT NULL,
  ifsc TEXT NOT NULL,
  khasra TEXT NOT NULL,
  holding_ha REAL NOT NULL,
  claimed_crop TEXT NOT NULL,
  claimed_ha REAL NOT NULL,
  cause TEXT NOT NULL,
  loss_date TEXT NOT NULL,
  description TEXT NOT NULL,
  source TEXT NOT NULL,
  received_on TEXT NOT NULL,
  survey TEXT,
  publication TEXT,
  sanctioned INTEGER,
  payment_ref TEXT,
  decided_on TEXT,
  returned INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS applications_stage ON applications (stage, halka);
CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id TEXT NOT NULL REFERENCES applications (id),
  at TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  from_stage TEXT,
  to_stage TEXT NOT NULL,
  note TEXT NOT NULL,
  ai TEXT
);
CREATE INDEX IF NOT EXISTS history_application ON history (application_id, id);
CREATE TRIGGER IF NOT EXISTS history_no_update BEFORE UPDATE ON history
BEGIN SELECT RAISE(ABORT, 'history is append-only'); END;
CREATE TRIGGER IF NOT EXISTS history_no_delete BEFORE DELETE ON history
BEGIN SELECT RAISE(ABORT, 'history is append-only'); END;
CREATE TABLE IF NOT EXISTS photos (
  application_id TEXT PRIMARY KEY REFERENCES applications (id),
  bytes BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  user_id TEXT NOT NULL,
  application_id TEXT,
  task TEXT NOT NULL,
  ok INTEGER NOT NULL,
  ms INTEGER NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0
);
`;

// TURSO_* नाम Vercel का Turso इंटीग्रेशन खुद भरता है।
const { DATABASE_URL, DATABASE_AUTH_TOKEN, TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = process.env;

export function openDb(url = DATABASE_URL || TURSO_DATABASE_URL, authToken = DATABASE_AUTH_TOKEN || TURSO_AUTH_TOKEN): Client {
  if (!url) {
    mkdirSync("data", { recursive: true });
    url = "file:data/fasal-rahat.db";
  }
  return createClient({ url, authToken });
}

export const createTables = (db: Client) => db.executeMultiple(TABLES);

/** केवल डेमो डेटा दोबारा भरने के लिए। टेबल हटाने से इतिहास वाले ट्रिगर भी हटते और फिर बनते हैं। */
export async function dropTables(db: Client) {
  await db.executeMultiple(["photos", "ai_calls", "history", "applications", "users"].map((t) => `DROP TABLE IF EXISTS ${t};`).join("\n"));
}
