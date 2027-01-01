import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { ApiError } from './api-error.ts';
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  updateNote,
  type NoteInput,
} from './notes-store.ts';

const MAX_TITLE_LENGTH = 200;
const MAX_BODY_LENGTH = 50_000;
const MAX_QUERY_LENGTH = 200;

export function createNotesRouter(db: DatabaseSync) {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(listNotes(db, parseQuery(req.query.q)));
  });

  router.get('/:id', (req, res) => {
    const note = getNote(db, parseId(req.params.id));
    if (!note) throw noteNotFound();
    res.json(note);
  });

  router.post('/', (req, res) => {
    res.status(201).json(createNote(db, parseNoteInput(req.body)));
  });

  router.put('/:id', (req, res) => {
    const note = updateNote(db, parseId(req.params.id), parseNoteInput(req.body));
    if (!note) throw noteNotFound();
    res.json(note);
  });

  router.delete('/:id', (req, res) => {
    if (!deleteNote(db, parseId(req.params.id))) throw noteNotFound();
    res.status(204).end();
  });

  return router;
}

function noteNotFound() {
  return new ApiError(404, 'This note no longer exists.');
}

function parseId(value: string): number {
  const id = Number(value);
  // Larger numbers lose precision, so they could match a different note.
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) {
    throw new ApiError(400, 'The note id is not valid');
  }
  return id;
}

function parseQuery(value: unknown): string {
  if (value === undefined) return '';
  // A repeated parameter is parsed as an array.
  if (typeof value !== 'string') throw new ApiError(400, 'Only one search query is allowed');
  const query = value.trim();
  if (query.length > MAX_QUERY_LENGTH) {
    throw new ApiError(400, 'Search is limited to 200 characters');
  }
  return query;
}

function parseNoteInput(value: unknown): NoteInput {
  // The value is undefined when the request has no JSON body.
  const { title, body } = (value ?? {}) as { title?: unknown; body?: unknown };
  if (typeof title !== 'string') throw new ApiError(400, 'Title is required and must be text');
  if (typeof body !== 'string') throw new ApiError(400, 'Body is required and must be text');
  if (title.trim() === '' && body.trim() === '') {
    throw new ApiError(400, 'Title and body cannot both be blank');
  }
  if (title.length > MAX_TITLE_LENGTH) {
    throw new ApiError(400, 'Title is limited to 200 characters');
  }
  if (body.length > MAX_BODY_LENGTH) {
    throw new ApiError(400, 'Body is limited to 50,000 characters');
  }
  return { title, body };
}
