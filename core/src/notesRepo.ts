import { randomUUID } from "node:crypto";
import type { Db } from "./db.js";
import {
  CreateNoteInputSchema,
  NoteIdSchema,
  SearchQuerySchema,
  UpdateNoteInputSchema,
  type CreateNoteInput,
  type Note,
  type UpdateNoteInput,
} from "./types.js";

/**
 * The single entry point for note data access.
 * Every method validates its input with the zod schemas from `types.ts`
 * and throws a `ZodError` on invalid input.
 */
export interface NotesRepo {
  /** All notes, most recently updated first. */
  list(): Note[];
  get(id: string): Note | undefined;
  create(input: CreateNoteInput): Note;
  /** Partial update. Returns `undefined` if the note does not exist. */
  update(id: string, input: UpdateNoteInput): Note | undefined;
  /** Returns `true` if a note was deleted. */
  delete(id: string): boolean;
  /** Case-insensitive substring match on title and content, most recently updated first. */
  search(query: string): Note[];
}

export interface NotesRepoOptions {
  now?: () => Date;
  newId?: () => string;
}

const SELECT_NOTE = `
  SELECT id, title, content, created_at AS createdAt, updated_at AS updatedAt
  FROM notes`;
const ORDER_BY_RECENT = `ORDER BY updated_at DESC, rowid DESC`;

/** Escapes LIKE wildcards so the query matches literally (used with `ESCAPE '\'`). */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function createNotesRepo(db: Db, options: NotesRepoOptions = {}): NotesRepo {
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? randomUUID;

  const listStmt = db.prepare<[], Note>(`${SELECT_NOTE} ${ORDER_BY_RECENT}`);
  const getStmt = db.prepare<[string], Note>(`${SELECT_NOTE} WHERE id = ?`);
  const insertStmt = db.prepare<[Note]>(
    `INSERT INTO notes (id, title, content, created_at, updated_at)
     VALUES (@id, @title, @content, @createdAt, @updatedAt)`,
  );
  const updateStmt = db.prepare<
    [{ id: string; title: string | null; content: string | null; updatedAt: string }]
  >(
    `UPDATE notes
     SET title = COALESCE(@title, title),
         content = COALESCE(@content, content),
         updated_at = @updatedAt
     WHERE id = @id`,
  );
  const deleteStmt = db.prepare<[string]>(`DELETE FROM notes WHERE id = ?`);
  const searchStmt = db.prepare<[{ pattern: string }], Note>(
    `${SELECT_NOTE}
     WHERE title LIKE @pattern ESCAPE '\\' OR content LIKE @pattern ESCAPE '\\'
     ${ORDER_BY_RECENT}`,
  );

  return {
    list() {
      return listStmt.all();
    },

    get(id) {
      return getStmt.get(NoteIdSchema.parse(id));
    },

    create(input) {
      const { title, content } = CreateNoteInputSchema.parse(input);
      const timestamp = now().toISOString();
      const note: Note = { id: newId(), title, content, createdAt: timestamp, updatedAt: timestamp };
      insertStmt.run(note);
      return note;
    },

    update(id, input) {
      const noteId = NoteIdSchema.parse(id);
      const { title, content } = UpdateNoteInputSchema.parse(input);
      const result = updateStmt.run({
        id: noteId,
        title: title ?? null,
        content: content ?? null,
        updatedAt: now().toISOString(),
      });
      return result.changes === 0 ? undefined : getStmt.get(noteId);
    },

    delete(id) {
      return deleteStmt.run(NoteIdSchema.parse(id)).changes > 0;
    },

    search(query) {
      const q = SearchQuerySchema.parse(query);
      return searchStmt.all({ pattern: `%${escapeLike(q)}%` });
    },
  };
}
