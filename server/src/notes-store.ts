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
  // SQLite's own LIKE ignores case only for English letters.
  db.function('matchesWords', { deterministic: true }, (title, body, words) => {
    const texts = [toSearchable(String(title)), toSearchable(String(body))];
    const searched = JSON.parse(String(words)) as string[];
    return searched.every((word) => texts.some((text) => text.includes(word))) ? 1 : 0;
  });
  return db;
}

/** Lists the notes that contain every word of the query, or all notes if it is blank. */
export function listNotes(db: DatabaseSync, query = ''): NoteSummary[] {
  const words = query
    .split(/\s+/)
    .filter((word) => word !== '')
    .map(toSearchable);
  // Without words there is nothing to compare, so the note texts aren't read.
  const where = words.length > 0 ? 'WHERE matchesWords(title, body, ?)' : '';
  return db
    .prepare(`SELECT id, title, updatedAt FROM notes ${where} ORDER BY updatedAt DESC, id DESC`)
    .all(...(words.length > 0 ? [JSON.stringify(words)] : [])) as unknown as NoteSummary[];
}

/** Makes texts that differ only in case, or in how accented letters are stored, equal. */
function toSearchable(text: string): string {
  // Upper case, because a Greek sigma is lowercased differently at the end of a word.
  // It can split an accented letter in two, so the text is normalized again.
  return text.normalize('NFC').toUpperCase().normalize('NFC');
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
