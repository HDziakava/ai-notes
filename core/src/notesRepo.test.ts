import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { openDb, type Db } from "./db.js";
import { createNotesRepo, type NotesRepo } from "./notesRepo.js";

/** Clock that advances one second per call, so ordering is deterministic. */
function fakeClock(start = Date.UTC(2026, 0, 1)) {
  let t = start;
  return () => {
    const d = new Date(t);
    t += 1000;
    return d;
  };
}

describe("notesRepo", () => {
  let db: Db;
  let repo: NotesRepo;

  beforeEach(() => {
    db = openDb(":memory:");
    let n = 0;
    repo = createNotesRepo(db, { now: fakeClock(), newId: () => `note-${++n}` });
  });

  afterEach(() => {
    db.close();
  });

  describe("create / get", () => {
    it("creates a note and reads it back", () => {
      const created = repo.create({ title: "Groceries", content: "milk, eggs" });

      expect(created).toEqual({
        id: "note-1",
        title: "Groceries",
        content: "milk, eggs",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      });
      expect(repo.get("note-1")).toEqual(created);
    });

    it("returns undefined for an unknown id", () => {
      expect(repo.get("missing")).toBeUndefined();
    });

    it("rejects invalid input", () => {
      expect(() => repo.create({ title: "", content: "x" })).toThrow(ZodError);
      expect(() => repo.create({ title: "a".repeat(201), content: "x" })).toThrow(ZodError);
      expect(() => repo.get("")).toThrow(ZodError);
    });

    it("uses random UUIDs by default", () => {
      const defaultRepo = createNotesRepo(db);
      const note = defaultRepo.create({ title: "t", content: "" });
      expect(note.id).toMatch(/^[0-9a-f-]{36}$/);
    });
  });

  describe("list", () => {
    it("returns an empty array when there are no notes", () => {
      expect(repo.list()).toEqual([]);
    });

    it("orders by most recently updated first", () => {
      repo.create({ title: "first", content: "" });
      repo.create({ title: "second", content: "" });
      repo.update("note-1", { content: "edited" });

      expect(repo.list().map((n) => n.title)).toEqual(["first", "second"]);
    });
  });

  describe("update", () => {
    it("changes only the given fields and bumps updatedAt", () => {
      const created = repo.create({ title: "Old", content: "body" });
      const updated = repo.update(created.id, { title: "New" });

      expect(updated).toEqual({
        ...created,
        title: "New",
        updatedAt: "2026-01-01T00:00:01.000Z",
      });
      expect(repo.get(created.id)).toEqual(updated);
    });

    it("can set content to an empty string", () => {
      const created = repo.create({ title: "t", content: "body" });
      expect(repo.update(created.id, { content: "" })?.content).toBe("");
    });

    it("returns undefined for an unknown id", () => {
      expect(repo.update("missing", { title: "x" })).toBeUndefined();
    });

    it("rejects an empty update", () => {
      const created = repo.create({ title: "t", content: "" });
      expect(() => repo.update(created.id, {})).toThrow(ZodError);
      expect(() => repo.update(created.id, { title: "" })).toThrow(ZodError);
    });
  });

  describe("delete", () => {
    it("deletes once and reports whether anything was removed", () => {
      const created = repo.create({ title: "t", content: "" });

      expect(repo.delete(created.id)).toBe(true);
      expect(repo.get(created.id)).toBeUndefined();
      expect(repo.delete(created.id)).toBe(false);
    });
  });

  describe("search", () => {
    beforeEach(() => {
      repo.create({ title: "Shopping list", content: "milk and bread" });
      repo.create({ title: "Meeting", content: "Discuss MILK budget" });
      repo.create({ title: "Discount", content: "50% off, code a_b\\c" });
    });

    it("matches title or content, case-insensitively, newest first", () => {
      expect(repo.search("milk").map((n) => n.title)).toEqual(["Meeting", "Shopping list"]);
      expect(repo.search("SHOPPING").map((n) => n.title)).toEqual(["Shopping list"]);
    });

    it("trims the query", () => {
      expect(repo.search("  meeting  ").map((n) => n.title)).toEqual(["Meeting"]);
    });

    it("treats LIKE wildcards and backslashes literally", () => {
      expect(repo.search("50%").map((n) => n.title)).toEqual(["Discount"]);
      expect(repo.search("%")).toHaveLength(1);
      expect(repo.search("_")).toHaveLength(1);
      expect(repo.search("a_b\\c")).toHaveLength(1);
      expect(repo.search("a%c")).toEqual([]);
    });

    it("returns an empty array when nothing matches", () => {
      expect(repo.search("nothing-here")).toEqual([]);
    });

    it("rejects an empty or blank query", () => {
      expect(() => repo.search("")).toThrow(ZodError);
      expect(() => repo.search("   ")).toThrow(ZodError);
    });
  });
});
