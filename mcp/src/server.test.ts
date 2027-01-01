import { createServer as createHttpServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
// Only tests may import from server/: they run against the real API.
import { openDatabase } from '../../server/src/notes-store.ts';
import { startTestServer } from '../../server/src/test-server.ts';
import { createServer } from './server.ts';

const NOT_RUNNING = "The AI Notes API isn't running. Start it with `npm run dev`.";
const NO_RESPONSE = "The AI Notes API didn't respond.";
const UNEXPECTED = 'Unexpected response from the AI Notes API.';
const MAY_BE_SAVED = ' The note may have been saved. Search for it before trying again.';

let client: Client | undefined;

afterEach(async () => {
  await client?.close();
  client = undefined;
});

async function connect(apiUrl: string, timeoutMs = 5_000) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createServer({ apiUrl, timeoutMs }).connect(serverTransport);
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientTransport);
}

/** Calls a tool and returns the text of its only content item. */
async function call(name: string, args: Record<string, unknown>) {
  const result = await client!.callTool({ name, arguments: args });
  expect(result.content).toEqual([{ type: 'text', text: expect.any(String) as string }]);
  const [item] = result.content as { text: string }[];
  return { isError: result.isError ?? false, text: item!.text };
}

async function callJson(name: string, args: Record<string, unknown>) {
  const { isError, text } = await call(name, args);
  expect(isError, text).toBe(false);
  return JSON.parse(text) as unknown;
}

describe('with the real API', () => {
  let db: DatabaseSync;
  let api: Awaited<ReturnType<typeof startTestServer>>;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    api = await startTestServer(db);
    await connect(api.url);
  });

  afterEach(async () => {
    await api.close();
    db.close();
  });

  async function create(title: string, body = '') {
    return (await callJson('create_note', { title, body })) as { id: number };
  }

  test('there are exactly three tools, described for the agent', async () => {
    const { tools } = await client!.listTools();
    const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
    expect(Object.keys(byName).sort()).toEqual(['create_note', 'get_note', 'search_notes']);
    const { search_notes: search, get_note: get, create_note: createTool } = byName;

    expect(search?.description).toContain('every word of the query appears in its title or body');
    expect(search?.description).toContain('20 most recently updated');
    expect(search?.description).toContain('use get_note');
    expect(JSON.stringify(search?.inputSchema)).toContain('200 characters');
    expect(JSON.stringify(createTool?.inputSchema)).toContain('200 characters');
    expect(JSON.stringify(createTool?.inputSchema)).toContain('50,000 characters');

    expect(search?.annotations?.readOnlyHint).toBe(true);
    expect(get?.annotations?.readOnlyHint).toBe(true);
    expect(createTool?.annotations?.readOnlyHint).not.toBe(true);
    expect(get?._meta).toEqual({ 'anthropic/maxResultSizeChars': 200_000 });
  });

  test.each([
    ['Latin', 'Kickoff', 'Agenda:\n  "budget" & 100%', 'budg'],
    ['non-Latin', 'Сустрэча 日本語 👋', 'Парадак дня\n'.repeat(4_000), 'ПАРАДАК'],
  ])('a created note is found by its body and read back: %s', async (_name, title, body, query) => {
    const created = await callJson('create_note', { title, body });
    expect(created).toEqual({
      id: expect.any(Number) as number,
      title,
      updatedAt: expect.any(String) as string,
    });
    await create('another note');

    expect(await callJson('search_notes', { query })).toEqual({ total: 1, notes: [created] });

    const { id } = created as { id: number };
    const fromApi: unknown = await (await fetch(`${api.url}/api/notes/${id}`)).json();
    expect(fromApi).toMatchObject({ title, body });
    expect(await callJson('get_note', { id })).toEqual(fromApi);
  });

  test('search returns the newest 20 notes and the total', async () => {
    const ids: number[] = [];
    for (let i = 0; i < 21; i++) ids.unshift((await create('match')).id);
    const other = await create('other');

    const found = (await callJson('search_notes', { query: 'match' })) as SearchResult;
    expect(found.total).toBe(21);
    expect(found.notes.map((note) => note.id)).toEqual(ids.slice(0, 20));

    for (const args of [{}, { query: '' }, { query: ' \n' }]) {
      const newest = (await callJson('search_notes', args)) as SearchResult;
      expect(newest.total).toBe(22);
      expect(newest.notes.map((note) => note.id)).toEqual([other.id, ...ids.slice(0, 19)]);
    }
  });

  test('finding nothing is not an error', async () => {
    await create('note');
    expect(await callJson('search_notes', { query: 'missing' })).toEqual({ total: 0, notes: [] });
  });

  test('invalid Unicode in a query is not an error', async () => {
    expect(await callJson('search_notes', { query: '\ud800' })).toEqual({ total: 0, notes: [] });
  });

  test.each([
    ['get_note', { id: 1 }, 'This note no longer exists.'],
    ['search_notes', { query: 'a'.repeat(201) }, 'Search is limited to 200 characters'],
    ['create_note', { title: ' ', body: '' }, 'Title and body cannot both be blank'],
    ['create_note', { title: 'a'.repeat(201), body: '' }, 'Title is limited to 200 characters'],
  ])('%s passes on an error message from the API', async (name, args, text) => {
    expect(await call(name, args)).toEqual({ isError: true, text });
  });

  test('tools start working once the API is up', async () => {
    const port = Number(new URL(api.url).port);
    await api.close();

    expect((await client!.listTools()).tools).toHaveLength(3);
    const failure = { isError: true, text: NOT_RUNNING };
    expect(await call('search_notes', {})).toEqual(failure);
    expect(await call('get_note', { id: 1 })).toEqual(failure);
    expect(await call('create_note', { title: 'a', body: '' })).toEqual(failure);

    api = await startTestServer(db, port);
    const note = await create('works');
    expect(await callJson('search_notes', {})).toEqual({ total: 1, notes: [note] });
  });
});

interface SearchResult {
  total: number;
  notes: { id: number }[];
}

describe('with a stub API', () => {
  let stub: Server;
  let requests: number;
  let respond: RequestListener;

  beforeEach(async () => {
    requests = 0;
    stub = createHttpServer((req, res) => {
      requests++;
      respond(req, res);
    });
    await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve));
    await connect(`http://127.0.0.1:${(stub.address() as AddressInfo).port}`, 200);
  });

  afterEach(async () => {
    await new Promise((resolve) => {
      stub.close(resolve);
      stub.closeAllConnections();
    });
  });

  test.each<[string, string, RequestListener]>([
    ['no answer', NO_RESPONSE, () => {}],
    ['an answer that never ends', NO_RESPONSE, (_req, res) => void res.write('[')],
    ['a connection closed without an answer', NO_RESPONSE, (req) => void req.socket.destroy()],
    [
      'a connection closed during the answer',
      NO_RESPONSE,
      (req, res) => void res.write('[', () => req.socket.destroy()),
    ],
    ['an answer that is not JSON', UNEXPECTED, (_req, res) => void res.end('<html>')],
    ['an empty answer', UNEXPECTED, (_req, res) => void res.end()],
    ['JSON in another shape', UNEXPECTED, (_req, res) => void res.end('{"notes":1}')],
    [
      'an error that is not JSON',
      UNEXPECTED,
      (_req, res) => void res.writeHead(502).end('Bad gateway'),
    ],
    [
      'an error in another shape',
      UNEXPECTED,
      (_req, res) => void res.writeHead(500).end('{"message":"text"}'),
    ],
    [
      'a redirect, which is not followed',
      UNEXPECTED,
      (_req, res) => void res.writeHead(307, { Location: '/elsewhere' }).end(),
    ],
  ])('%s is reported', async (_name, text, listener) => {
    respond = listener;

    expect(await call('search_notes', {})).toEqual({ isError: true, text });
    expect(await call('get_note', { id: 1 })).toEqual({ isError: true, text });
    expect(requests).toBe(2);
    expect(await call('create_note', { title: 'a', body: '' })).toEqual({
      isError: true,
      text: text + MAY_BE_SAVED,
    });
    expect(requests).toBe(3);
  });

  test('an error from the API is not reported as possibly saved', async () => {
    respond = (_req, res) => void res.writeHead(500).end('{"error":"Something went wrong"}');

    expect(await call('create_note', { title: 'a', body: '' })).toEqual({
      isError: true,
      text: 'Something went wrong',
    });
  });

  test.each([
    ['search_notes', { query: 1 }],
    ['get_note', {}],
    ['get_note', { id: '1' }],
    ['get_note', { id: 0 }],
    ['get_note', { id: 1.5 }],
    ['create_note', { title: 'a' }],
    ['create_note', { title: 'a', body: null }],
  ])('%s rejects %j without calling the API', async (name, args) => {
    const result = await call(name, args);

    expect(result.isError).toBe(true);
    expect(result.text).toContain(`Invalid arguments for tool ${name}`);
    expect(requests).toBe(0);
  });
});
