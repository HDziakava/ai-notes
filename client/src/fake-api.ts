import { vi } from 'vitest';
import type { Note, NoteText } from './notes-api.ts';

const heldResponses = new Set<(response: Response) => void>();

/** Undoes `stubNotesApi`. Ends held requests, which could otherwise block loads in later tests. */
export async function resetNotesApi() {
  for (const resolve of heldResponses) resolve(new Response(null, { status: 503 }));
  heldResponses.clear();
  await new Promise((done) => setTimeout(done));
  vi.unstubAllGlobals();
}

/**
 * Replaces `fetch` with an in-memory notes API for tests. Requests are named like "PUT /api/notes/1".
 * It ignores abort signals, so tests also cover responses that arrive after an abort.
 */
export function stubNotesApi(...initialNotes: NoteText[]) {
  const notes = new Map<number, Note>();
  const overrides = new Map<string, (() => Promise<Response>)[]>();
  const requests: string[] = [];
  let lastId = 0;
  let writes = 0;

  function write(id: number, { title, body }: NoteText) {
    const updatedAt = new Date(Date.UTC(2027, 0, 1, 10, writes++)).toISOString();
    const note = { id, title, body, createdAt: notes.get(id)?.createdAt ?? updatedAt, updatedAt };
    notes.set(id, note);
    return note;
  }

  function respond(method: string, path: string, body: unknown): Response {
    if (path === '/api/notes' && method === 'GET') {
      const list = [...notes.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return Response.json(list.map(({ id, title, updatedAt }) => ({ id, title, updatedAt })));
    }
    if (path === '/api/notes' && method === 'POST') {
      return Response.json(write(++lastId, body as NoteText), { status: 201 });
    }
    const note = notes.get(Number(path.replace('/api/notes/', '')));
    if (!note) return Response.json({ error: 'Not found (fake API)' }, { status: 404 });
    if (method === 'GET') return Response.json(note);
    if (method === 'PUT') return Response.json(write(note.id, body as NoteText));
    if (method === 'DELETE') {
      notes.delete(note.id);
      return new Response(null, { status: 204 });
    }
    throw new Error(`The fake API doesn't support ${method} ${path}`);
  }

  function overrideNext(request: string, answer: () => Promise<Response>) {
    overrides.set(request, [...(overrides.get(request) ?? []), answer]);
  }

  vi.stubGlobal('fetch', (path: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const request = `${method} ${path}`;
    requests.push(request);
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const override = overrides.get(request)?.shift();
    return override ? override() : Promise.resolve(respond(method, path, body));
  });

  for (const text of initialNotes) write(++lastId, text);

  return {
    notes,
    requests,
    /** Fails the next such request with a response, or with a network error if there is none. */
    failNext(request: string, response?: Response) {
      overrideNext(request, () =>
        response ? Promise.resolve(response) : Promise.reject(new TypeError('network error')),
      );
    },
    /** Holds the next such request until the returned function is called with its response. */
    holdNext(request: string) {
      const { promise, resolve } = Promise.withResolvers<Response>();
      overrideNext(request, () => promise);
      heldResponses.add(resolve);
      return resolve;
    },
  };
}
