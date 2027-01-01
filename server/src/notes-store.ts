import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface Note {
  id: number;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export type NoteSummary = Pick<Note, 'id' | 'title' | 'updatedAt'>;

export type NoteInput = Pick<Note, 'title' | 'body'>;

/** Opens the database, creating the file, its directory and the table if needed. */
export function openDatabase(path: string): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  // AUTOINCREMENT keeps the id of a deleted note from being used again.
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    ) STRICT
  `);
  return db;
}

export function listNotes(db: DatabaseSync): NoteSummary[] {
  return db
    .prepare('SELECT id, title, updatedAt FROM notes ORDER BY updatedAt DESC, id DESC')
    .all() as unknown as NoteSummary[];
}

export function getNote(db: DatabaseSync, id: number): Note | undefined {
  return db
    .prepare('SELECT id, title, body, createdAt, updatedAt FROM notes WHERE id = ?')
    .get(id) as Note | undefined;
}

export function createNote(db: DatabaseSync, { title, body }: NoteInput): Note {
  const now = new Date().toISOString();
  return db
    .prepare(
      `INSERT INTO notes (title, body, createdAt, updatedAt) VALUES (?, ?, ?, ?)
       RETURNING id, title, body, createdAt, updatedAt`,
    )
    .get(title, body, now, now) as unknown as Note;
}

/** Returns undefined if the note doesn't exist. */
export function updateNote(
  db: DatabaseSync,
  id: number,
  { title, body }: NoteInput,
): Note | undefined {
  return db
    .prepare(
      `UPDATE notes SET title = ?, body = ?, updatedAt = ? WHERE id = ?
       RETURNING id, title, body, createdAt, updatedAt`,
    )
    .get(title, body, new Date().toISOString(), id) as Note | undefined;
}

/** Returns false if the note doesn't exist. */
export function deleteNote(db: DatabaseSync, id: number): boolean {
  return db.prepare('DELETE FROM notes WHERE id = ?').run(id).changes > 0;
}
