import { z } from 'zod';

const NoteSummary = z.object({ id: z.int(), title: z.string(), updatedAt: z.string() });
// Loose, so that the note is passed on as the API returns it.
const Note = z.looseObject({ ...NoteSummary.shape, body: z.string(), createdAt: z.string() });
const ErrorBody = z.object({ error: z.string() });

/** A failed API call, with a message for the agent. */
export class NotesApiError extends Error {
  /** True if the API may have done what was asked, even though the call failed. */
  readonly mayHaveSucceeded: boolean;

  constructor(message: string, mayHaveSucceeded = false) {
    super(message);
    this.mayHaveSucceeded = mayHaveSucceeded;
  }
}

/** Calls the notes API. Every method throws a NotesApiError if the call fails. */
export function createNotesApi(apiUrl: string, timeoutMs: number) {
  async function request<T>(
    schema: z.ZodType<T>,
    path: string,
    signal: AbortSignal,
    init?: RequestInit,
  ): Promise<T> {
    let ok: boolean;
    let text: string;
    try {
      const response = await fetch(new URL(path, apiUrl), {
        ...init,
        // A redirect could send a note to another address.
        redirect: 'manual',
        signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
      });
      ok = response.ok;
      text = await response.text();
    } catch (error) {
      if (isConnectionRefused(error)) {
        throw new NotesApiError("The AI Notes API isn't running. Start it with `npm run dev`.");
      }
      throw new NotesApiError("The AI Notes API didn't respond.", true);
    }

    const json = parseJson(text);
    if (ok) {
      const result = schema.safeParse(json);
      if (result.success) return result.data;
    } else {
      const result = ErrorBody.safeParse(json);
      if (result.success) throw new NotesApiError(result.data.error);
    }
    throw new NotesApiError('Unexpected response from the AI Notes API.', true);
  }

  return {
    /** Returns all matching notes, newest first. */
    search(query: string, signal: AbortSignal) {
      // Unlike encodeURIComponent, this doesn't throw on invalid Unicode.
      const params = new URLSearchParams({ q: query });
      return request(z.array(NoteSummary), `/api/notes?${params}`, signal);
    },
    get(id: number, signal: AbortSignal) {
      return request(Note, `/api/notes/${id}`, signal);
    },
    /** Returns the new note without its body. */
    create(note: { title: string; body: string }, signal: AbortSignal) {
      return request(NoteSummary, '/api/notes', signal, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(note),
      });
    },
  };
}

function isConnectionRefused(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error && 'code' in cause && cause.code === 'ECONNREFUSED';
}

/** Returns undefined, which no schema accepts, if the text isn't JSON. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
