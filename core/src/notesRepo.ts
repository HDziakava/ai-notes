import type { CreateNoteInput, Note } from "./types.js";

/**
 * The single entry point for note data access.
 * The SQLite-backed implementation lands with the data-layer task.
 */
export interface NotesRepo {
  list(): Note[];
  get(id: string): Note | undefined;
  create(input: CreateNoteInput): Note;
}
