import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getSchemaVersion, migrate, openDb, SCHEMA_VERSION, type Db } from "./db.js";

describe("openDb", () => {
  let db: Db | undefined;
  let tmp: string | undefined;

  afterEach(() => {
    db?.close();
    db = undefined;
    if (tmp) rmSync(tmp, { recursive: true, force: true });
    tmp = undefined;
  });

  it("migrates an in-memory database to the latest schema", () => {
    db = openDb(":memory:");
    expect(getSchemaVersion(db)).toBe(SCHEMA_VERSION);
    const table = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'notes'")
      .get();
    expect(table).toEqual({ name: "notes" });
  });

  it("is a no-op when migrations are re-run", () => {
    db = openDb(":memory:");
    expect(() => migrate(db as Db)).not.toThrow();
    expect(getSchemaVersion(db)).toBe(SCHEMA_VERSION);
  });

  it("creates missing parent directories for a file database", () => {
    tmp = mkdtempSync(join(tmpdir(), "ai-notes-"));
    db = openDb(join(tmp, "nested", "notes.db"));
    expect(getSchemaVersion(db)).toBe(SCHEMA_VERSION);
  });
});
