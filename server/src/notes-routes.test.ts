import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openDatabase, type Note } from './notes-store.ts';
import { startTestServer } from './test-server.ts';

const T1 = '2027-01-01T10:00:00.000Z';
const T2 = '2027-01-01T10:00:00.001Z';
const T3 = '2027-01-01T10:00:00.002Z';

let db: DatabaseSync;
let server: Awaited<ReturnType<typeof startTestServer>>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(T1) });
  db = openDatabase(':memory:');
  server = await startTestServer(db);
});

afterEach(async () => {
  await server.close();
  if (db.isOpen) db.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Sends a request. A string body is sent as is, and anything else as JSON. */
async function send(method: string, path: string, body?: unknown) {
  const response = await fetch(`${server.url}/api/notes${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    json: text === '' ? undefined : (JSON.parse(text) as unknown),
  };
}

async function create(title: string, body = ''): Promise<Note> {
  const response = await send('POST', '', { title, body });
  expect(response.status).toBe(201);
  return response.json as Note;
}

async function listedIds() {
  return ((await send('GET', '')).json as Note[]).map((note) => note.id);
}

test('a created note can be fetched and is listed without its body', async () => {
  expect(await send('GET', '')).toMatchObject({ status: 200, json: [] });

  const note = await create('Kickoff', 'Agenda');

  expect(note).toEqual({
    id: note.id,
    title: 'Kickoff',
    body: 'Agenda',
    createdAt: T1,
    updatedAt: T1,
  });
  expect(await send('GET', `/${note.id}`)).toMatchObject({ status: 200, json: note });
  const list = await send('GET', '');
  expect(list.status).toBe(200);
  expect(list.json).toEqual([{ id: note.id, title: 'Kickoff', updatedAt: T1 }]);
});

function search(query: string) {
  return send('GET', `?q=${encodeURIComponent(query)}`);
}

test('search returns the matching notes, newest first and without their bodies', async () => {
  const first = await create('Kickoff', 'Agenda');
  vi.setSystemTime(T2);
  await create('Lunch', 'Agenda');
  vi.setSystemTime(T3);
  const last = await create('Agenda', 'for the KICKOFF');

  expect(await search('agenda kick')).toEqual({
    status: 200,
    json: [
      { id: last.id, title: 'Agenda', updatedAt: T3 },
      { id: first.id, title: 'Kickoff', updatedAt: T1 },
    ],
  });
  expect(await search('missing')).toEqual({ status: 200, json: [] });
});

test.each(['', '?q', '?q=', '?q=%20%09%0A'])(
  'a missing or blank query returns all notes: "%s"',
  async (path) => {
    const first = await create('first');
    vi.setSystemTime(T2);
    const second = await create('second');

    expect(await send('GET', path)).toEqual({
      status: 200,
      json: [
        { id: second.id, title: 'second', updatedAt: T2 },
        { id: first.id, title: 'first', updatedAt: T1 },
      ],
    });
  },
);

test.each([
  ['Latin', 'a'],
  ['non-Latin', '語'],
  ['emoji', '👋'],
])('a query is limited to 200 characters in %s text', async (_name, character) => {
  const query = character.repeat(200 / character.length);
  const note = await create('', query);

  // Whitespace at both ends doesn't count.
  expect(await search(`  ${query}\n`)).toMatchObject({ status: 200, json: [{ id: note.id }] });
  expect(await search(`${query}a`)).toEqual({
    status: 400,
    json: { error: 'Search is limited to 200 characters' },
  });
});

test('a repeated query returns 400', async () => {
  expect(await send('GET', '?q=one&q=two')).toEqual({
    status: 400,
    json: { error: 'Only one search query is allowed' },
  });
});

test('updating changes the text and updatedAt, and moves the note to the top', async () => {
  const note = await create('old', 'old body');
  vi.setSystemTime(T2);
  const newer = await create('newer');
  expect(await listedIds()).toEqual([newer.id, note.id]);
  vi.setSystemTime(T3);

  const updated = await send('PUT', `/${note.id}`, { title: 'new', body: 'new body' });

  expect(updated.status).toBe(200);
  expect(updated.json).toEqual({
    id: note.id,
    title: 'new',
    body: 'new body',
    createdAt: T1,
    updatedAt: T3,
  });
  expect((await send('GET', `/${note.id}`)).json).toEqual(updated.json);
  expect(await listedIds()).toEqual([note.id, newer.id]);
});

test('a deleted note returns 404 and its id is not used again', async () => {
  const note = await create('deleted');

  expect(await send('DELETE', `/${note.id}`)).toMatchObject({ status: 204, json: undefined });

  const notFound = { status: 404, json: { error: 'This note no longer exists.' } };
  expect(await send('GET', `/${note.id}`)).toMatchObject(notFound);
  expect(await send('PUT', `/${note.id}`, { title: 'back', body: '' })).toMatchObject(notFound);
  expect(await send('DELETE', `/${note.id}`)).toMatchObject(notFound);
  expect(await listedIds()).toEqual([]);
  expect((await create('next')).id).toBeGreaterThan(note.id);
});

const TITLE_REQUIRED = 'Title is required and must be text';
const BODY_REQUIRED = 'Body is required and must be text';
const BOTH_BLANK = 'Title and body cannot both be blank';
const INVALID_JSON = 'The request is not valid JSON';

test.each<[string, unknown, string]>([
  ['no request body', undefined, TITLE_REQUIRED],
  ['a missing title', { body: 'text' }, TITLE_REQUIRED],
  ['a missing body', { title: 'text' }, BODY_REQUIRED],
  ['a non-string title', { title: 1, body: 'text' }, TITLE_REQUIRED],
  ['a null body', { title: 'text', body: null }, BODY_REQUIRED],
  ['an array', [], TITLE_REQUIRED],
  ['two empty fields', { title: '', body: '' }, BOTH_BLANK],
  ['two whitespace fields', { title: ' \t', body: '\n ' }, BOTH_BLANK],
  ['a long title', { title: 'a'.repeat(201), body: '' }, 'Title is limited to 200 characters'],
  ['a long body', { title: '', body: 'a'.repeat(50_001) }, 'Body is limited to 50,000 characters'],
  ['malformed JSON', '{"title": "text", ', INVALID_JSON],
  ['JSON that is not an object', 'null', INVALID_JSON],
])('%s is rejected and stores nothing', async (_name, input, error) => {
  const note = await create('original', 'text');

  expect(await send('POST', '', input)).toMatchObject({ status: 400, json: { error } });
  expect(await send('PUT', `/${note.id}`, input)).toMatchObject({ status: 400, json: { error } });

  expect(await listedIds()).toEqual([note.id]);
  expect((await send('GET', `/${note.id}`)).json).toEqual(note);
});

test('JSON sent with another content type is rejected', async () => {
  const response = await fetch(`${server.url}/api/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ title: 'text', body: '' }),
  });

  expect(response.status).toBe(400);
  expect(await listedIds()).toEqual([]);
});

test.each(['abc', '0', '-1', '1.5', '1abc', '01', '9007199254740993', '%E0%A4%A'])(
  'the malformed id %s returns 400',
  async (id) => {
    const expected = { status: 400, json: { error: expect.any(String) as string } };

    expect(await send('GET', `/${id}`)).toMatchObject(expected);
    expect(await send('PUT', `/${id}`, { title: 'text', body: '' })).toMatchObject(expected);
    expect(await send('DELETE', `/${id}`)).toMatchObject(expected);
  },
);

test.each([
  ['Latin', 'a'],
  ['non-Latin', '語'],
  ['emoji', '👋'],
])('fields at the length limit are accepted in %s text', async (_name, character) => {
  const title = character.repeat(200 / character.length);
  const body = character.repeat(50_000 / character.length);

  const note = await create(title, body);

  expect((await send('GET', `/${note.id}`)).json).toMatchObject({ title, body });
});

test('one blank field is accepted', async () => {
  expect(await create('', 'text')).toMatchObject({ title: '', body: 'text' });
  expect(await create('text', ' \n')).toMatchObject({ title: 'text', body: ' \n' });
});

test('a request over 1 MB returns 413', async () => {
  const response = await send('POST', '', { title: 'text', body: 'a'.repeat(1024 * 1024) });

  expect(response).toMatchObject({ status: 413, json: { error: 'The request is too large' } });
  expect(await listedIds()).toEqual([]);
});

test.each([
  ['quotes', `It's "quoted" \`text\``],
  ['SQL', `'); DROP TABLE notes; --`],
  ['HTML', '<script>alert("hi")</script> &amp;'],
  ['surrounding whitespace', '  \n\ttext\r\n  '],
])('text containing %s comes back unchanged', async (_name, text) => {
  const note = await create(text, text);

  expect(note).toMatchObject({ title: text, body: text });
  expect((await send('GET', `/${note.id}`)).json).toEqual(note);
  expect((await send('GET', '')).json).toMatchObject([{ title: text }]);
});

test('a saved note is returned as stored, with invalid Unicode replaced', async () => {
  const note = await create('a\ud800b');

  expect(note.title).not.toContain('\ud800');
  expect((await send('GET', `/${note.id}`)).json).toEqual(note);
});

test('an unexpected error returns 500 without internal details', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  db.close();

  const response = await send('GET', '');

  expect(response.status).toBe(500);
  expect(response.json).toEqual({ error: 'Something went wrong on the server' });
  expect(log).toHaveBeenCalledOnce();
});

test('responses have no CORS headers', async () => {
  const response = await fetch(`${server.url}/api/notes`, {
    headers: { Origin: 'http://example.com' },
  });

  expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
});

test('notes are still there after the server restarts', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'ai-notes-'));
  const path = join(directory, 'notes.db');

  async function restart() {
    await server.close();
    db.close();
    db = openDatabase(path);
    server = await startTestServer(db);
  }

  try {
    await restart();
    const note = await create('kept', 'body');
    await restart();

    expect((await send('GET', `/${note.id}`)).json).toEqual(note);
    expect(await listedIds()).toEqual([note.id]);
  } finally {
    db.close();
    rmSync(directory, { recursive: true });
  }
});
