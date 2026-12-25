import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

export type Db = Database.Database;

/** `<repo root>/data/notes.db`, independent of the process's working directory. */
export const DEFAULT_DB_PATH = fileURLToPath(new URL("../../data/notes.db", import.meta.url));

/**
 * Ordered schema migrations. Never edit or reorder an existing entry:
 * append a new one. The applied count is stored in `PRAGMA user_version`.
 */
const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE notes (
    id         TEXT PRIMARY KEY,
    title      TEXT NOT NULL,
    content    TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX notes_updated_at ON notes (updated_at);
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export function getSchemaVersion(db: Db): number {
  const version: unknown = db.pragma("user_version", { simple: true });
  if (typeof version !== "number") {
    throw new Error("Unexpected PRAGMA user_version result");
  }
  return version;
}

/** Applies pending migrations, each in its own transaction. Safe to call repeatedly. */
export function migrate(db: Db): void {
  const current = getSchemaVersion(db);
  for (let i = current; i < MIGRATIONS.length; i++) {
    const sql = MIGRATIONS[i];
    if (sql === undefined) break;
    db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
}

/**
 * Opens the notes database and brings its schema up to date.
 * Path precedence: argument, then `NOTES_DB_PATH`, then `DEFAULT_DB_PATH`.
 * Pass `":memory:"` for an in-memory database (tests).
 */
export function openDb(path: string = process.env.NOTES_DB_PATH ?? DEFAULT_DB_PATH): Db {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}
