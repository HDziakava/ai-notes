import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  openDatabase,
  updateNote,
} from './notes-store.ts';

const T1 = '2027-01-01T10:00:00.000Z';
const T2 = '2027-01-01T10:00:00.001Z';
const T3 = '2027-01-01T10:00:00.002Z';

let db: DatabaseSync;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(T1) });
  db = openDatabase(':memory:');
});

afterEach(() => {
  db.close();
  vi.useRealTimers();
});

test('a created note can be read back and is listed', () => {
  const note = createNote(db, { title: 'Kickoff', body: 'Agenda' });

  expect(note).toEqual({
    id: note.id,
    title: 'Kickoff',
    body: 'Agenda',
    createdAt: T1,
    updatedAt: T1,
  });
  expect(getNote(db, note.id)).toEqual(note);
  expect(listNotes(db)).toEqual([{ id: note.id, title: 'Kickoff', updatedAt: T1 }]);
});

test('an empty database lists no notes', () => {
  expect(listNotes(db)).toEqual([]);
});

test('notes are listed by last update, newest first', () => {
  const first = createNote(db, { title: 'first', body: '' });
  vi.setSystemTime(T2);
  const second = createNote(db, { title: 'second', body: '' });
  expect(listNotes(db).map((note) => note.id)).toEqual([second.id, first.id]);

  vi.setSystemTime(T3);
  updateNote(db, first.id, { title: 'first', body: 'changed' });
  expect(listNotes(db).map((note) => note.id)).toEqual([first.id, second.id]);
});

test('notes updated at the same time are listed with the highest id first', () => {
  const first = createNote(db, { title: 'first', body: '' });
  const second = createNote(db, { title: 'second', body: '' });

  expect(listNotes(db).map((note) => note.id)).toEqual([second.id, first.id]);
});

test('updating changes the text and updatedAt of that note only', () => {
  const note = createNote(db, { title: 'old', body: 'old body' });
  const other = createNote(db, { title: 'other', body: 'other body' });
  vi.setSystemTime(T2);

  const updated = updateNote(db, note.id, { title: 'new', body: 'new body' });

  expect(updated).toEqual({
    id: note.id,
    title: 'new',
    body: 'new body',
    createdAt: T1,
    updatedAt: T2,
  });
  expect(getNote(db, note.id)).toEqual(updated);
  expect(getNote(db, other.id)).toEqual(other);
});

test('a deleted note is gone and its id is not used again', () => {
  const kept = createNote(db, { title: 'kept', body: '' });
  const deleted = createNote(db, { title: 'deleted', body: '' });

  expect(deleteNote(db, deleted.id)).toBe(true);

  expect(getNote(db, deleted.id)).toBeUndefined();
  expect(updateNote(db, deleted.id, { title: 'back', body: '' })).toBeUndefined();
  expect(deleteNote(db, deleted.id)).toBe(false);
  expect(listNotes(db).map((note) => note.id)).toEqual([kept.id]);
  expect(createNote(db, { title: 'next', body: '' }).id).toBeGreaterThan(deleted.id);
});

test.each([
  ['quotes', `It's "quoted" \`text\``],
  ['SQL', `'); DROP TABLE notes; --`],
  ['HTML', '<script>alert("hi")</script> &amp;'],
  ['surrounding whitespace', '  \n\ttext\r\n  '],
  ['non-Latin text and emoji', 'Прывітанне 日本語 👋'],
  ['a null character', 'before\0after'],
])('text containing %s is stored unchanged', (_name, text) => {
  const created = createNote(db, { title: text, body: text });
  expect(created).toMatchObject({ title: text, body: text });
  expect(getNote(db, created.id)).toEqual(created);

  const other = createNote(db, { title: 'plain', body: 'plain' });
  expect(updateNote(db, other.id, { title: text, body: text })).toMatchObject({
    title: text,
    body: text,
  });
  expect(getNote(db, other.id)).toMatchObject({ title: text, body: text });
  expect(listNotes(db)).toHaveLength(2);
});

test('notes and used ids survive reopening the database file', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ai-notes-'));
  // The data directory doesn't exist on first start.
  const path = join(directory, 'data', 'notes.db');
  let fileDb: DatabaseSync | undefined;

  try {
    fileDb = openDatabase(path);
    const kept = createNote(fileDb, { title: 'kept', body: 'body' });
    const deleted = createNote(fileDb, { title: 'deleted', body: '' });
    deleteNote(fileDb, deleted.id);
    fileDb.close();

    fileDb = openDatabase(path);
    expect(getNote(fileDb, kept.id)).toEqual(kept);
    expect(listNotes(fileDb)).toHaveLength(1);
    expect(createNote(fileDb, { title: 'next', body: '' }).id).toBeGreaterThan(deleted.id);
  } finally {
    if (fileDb?.isOpen) fileDb.close();
    rmSync(directory, { recursive: true });
  }
});
