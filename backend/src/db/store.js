import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "../../data");
const SEED_PATH = path.join(DATA_DIR, "seed-db.json");

function getRuntimeDbPath() {
  return process.env.KARMIKA_DB_PATH
    ? path.resolve(process.env.KARMIKA_DB_PATH)
    : path.join(DATA_DIR, "runtime-db.json");
}

function cloneSeed() {
  const raw = fs.readFileSync(SEED_PATH, "utf8");
  return JSON.parse(raw);
}

/**
 * Ensures runtime JSON store exists and returns parsed state.
 */
export function loadDb() {
  const dbPath = getRuntimeDbPath();
  if (!fs.existsSync(dbPath)) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const seed = cloneSeed();
    fs.writeFileSync(dbPath, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
  return JSON.parse(fs.readFileSync(dbPath, "utf8"));
}

/**
 * Persists state atomically (write temp file then rename) in UTF-8 without BOM.
 */
export function saveDb(db) {
  const dbPath = getRuntimeDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const payload = JSON.stringify(db, null, 2);
  const tmpPath = `${dbPath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmpPath, payload, "utf8");
    fs.renameSync(tmpPath, dbPath);
  } catch {
    // Fallback for transient Windows file-indexer locks on rename
    fs.writeFileSync(dbPath, payload, "utf8");
    if (fs.existsSync(tmpPath)) {
      try { fs.unlinkSync(tmpPath); } catch {}
    }
  }
  return db;
}

/**
 * Executes a synchronous mutation against the DB and saves immediately.
 */
export function withDb(mutator) {
  const db = loadDb();
  const result = mutator(db);
  saveDb(db);
  return result;
}

/**
 * Resets runtime DB back to the curated AP & TS hackathon seed dataset.
 */
export function resetDb() {
  const seed = cloneSeed();
  saveDb(seed);
  return seed;
}
